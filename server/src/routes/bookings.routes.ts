import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { asyncHandler, isUniqueViolation } from "../lib/async";
import { AppError, badRequest, conflict, forbidden, notFound } from "../lib/errors";
import { authUser, requireAuth, requireRole } from "../middleware/auth";
import { toBookingDto, type MessageDto } from "../services/dto";
import { postSystemMessage, preBookingKey } from "../services/chatService";
import { refreshGuideRating } from "../services/guideService";
import { emitToUsers } from "../realtime/bus";
import type { BookingStatus } from "../generated/prisma/enums";
import type { AuthUser } from "../types/express";

const router = Router();
router.use(requireAuth);

const MAX_TRIP_DAYS = 30;
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD.");

const CreateBookingSchema = z.object({
  guideSlug: z.string().trim().min(1).max(120),
  conversationId: z.string().trim().min(1).max(64).optional(),
  itineraryId: z.string().trim().min(1).max(64).optional(),
  destination: z.string().trim().min(2).max(120),
  startDate: dateString,
  endDate: dateString,
  travelers: z.number().int().min(1).max(50),
  notes: z.string().trim().max(1000).optional(),
});

const toUtcDate = (s: string) => new Date(`${s}T00:00:00.000Z`);
const todayUtc = () => toUtcDate(new Date().toISOString().slice(0, 10));
const formatDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function broadcastBookingChange(
  conversationId: string | null,
  userIds: string[],
  bookingId: string,
  message: MessageDto | null,
) {
  if (message) emitToUsers(userIds, "message:new", message);
  emitToUsers(userIds, "conversation:updated", { conversationId });
  emitToUsers(userIds, "booking:updated", { bookingId });
}

/* ------------------------------------------------------------------ */
/* Create                                                              */
/* ------------------------------------------------------------------ */

router.post(
  "/",
  requireRole("CUSTOMER"),
  asyncHandler(async (req, res) => {
    const me = authUser(req);
    const input = CreateBookingSchema.parse(req.body);

    const start = toUtcDate(input.startDate);
    const end = toUtcDate(input.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw badRequest("Invalid dates.");
    if (start < todayUtc()) throw badRequest("The trip cannot start in the past.");
    if (end < start) throw badRequest("The end date must be on or after the start date.");
    const days = Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
    if (days > MAX_TRIP_DAYS) throw badRequest(`Trips can be at most ${MAX_TRIP_DAYS} days.`);

    const guide = await prisma.tourGuideProfile.findUnique({
      where: { slug: input.guideSlug },
      select: { userId: true, isActive: true, pricePerDay: true, maxGroupSize: true, user: { select: { displayName: true } } },
    });
    if (!guide || !guide.isActive) throw notFound("Guide not found.");
    if (guide.userId === me.id) throw badRequest("You cannot book yourself.");
    if (input.travelers > guide.maxGroupSize) {
      throw badRequest(`This guide takes groups of up to ${guide.maxGroupSize} travelers.`);
    }
        // A shared itinerary must belong to the traveler making the booking.
    if (input.itineraryId) {
      const itinerary = await prisma.itinerary.findUnique({ where: { id: input.itineraryId }, select: { ownerId: true } });
      if (!itinerary || itinerary.ownerId !== me.id) throw notFound("Itinerary not found.");
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        // Find the pre-booking conversation to attach this booking to.
        let conversation = input.conversationId
          ? await tx.conversation.findUnique({ where: { id: input.conversationId } })
          : await tx.conversation.findUnique({ where: { preBookingKey: preBookingKey(me.id, guide.userId) } });

        if (input.conversationId) {
          if (!conversation || conversation.customerId !== me.id || conversation.guideId !== guide.userId) {
            throw notFound("Conversation not found.");
          }
          if (conversation.bookingId) {
            throw conflict("This chat is already linked to another booking. Start a new chat for a new trip.");
          }
        }

        const booking = await tx.booking.create({
          data: {
            customerId: me.id,
            guideId: guide.userId,
            destination: input.destination,
            startDate: start,
            endDate: end,
            travelers: input.travelers,
            notes: input.notes || null,
            itineraryId: input.itineraryId ?? null,
            totalPrice: guide.pricePerDay * days, // calculated on the server, never trusted from the client
          },
        });

        if (conversation) {
          // Unique bookingId means a conversation can only ever be linked to one booking.
          const { count } = await tx.conversation.updateMany({
            where: { id: conversation.id, bookingId: null },
            data: { bookingId: booking.id, preBookingKey: null },
          });
          if (count === 0) {
            throw conflict("This chat was just linked to another booking. Please refresh and try again.");
          }
        } else {
          conversation = await tx.conversation.create({
            data: {
              customerId: me.id,
              guideId: guide.userId,
              bookingId: booking.id,
              participants: { create: [{ userId: me.id }, { userId: guide.userId }] },
            },
          });
        }

        const message = await postSystemMessage(
          tx,
          conversation.id,
          me.id,
          `Booking request sent for ${days === 1 ? formatDate(start) : `${formatDate(start)} – ${formatDate(end)}`} (${input.travelers} traveler${
            input.travelers > 1 ? "s" : ""
          }). Waiting for ${guide.user.displayName} to confirm.`,
        );

        return { booking, conversationId: conversation.id, message };
      });

      broadcastBookingChange(result.conversationId, [me.id, guide.userId], result.booking.id, result.message);
      res.status(201).json({ booking: toBookingDto(result.booking), conversationId: result.conversationId });
    } catch (err) {
      if (isUniqueViolation(err) || (err as { code?: string })?.code === "P2025") {
        throw conflict("This chat was just linked to another booking. Please refresh and try again.");
      }
      throw err;
    }
  }),
);

/* ------------------------------------------------------------------ */
/* Read                                                                */
/* ------------------------------------------------------------------ */

const bookingInclude = {
  customer: { select: { id: true, displayName: true, avatarUrl: true } },
  guide: {
    select: {
      id: true,
      displayName: true,
      avatarUrl: true,
      guideProfile: { select: { slug: true, city: true, province: true } },
    },
  },
  conversation: { select: { id: true } },
  review: { select: { id: true, rating: true } },
  itinerary: { select: { id: true, title: true, city: true, days: true } },
} as const;

type BookingWithRelations = Awaited<ReturnType<typeof loadBooking>>;

function loadBooking(id: string) {
  return prisma.booking.findUnique({ where: { id }, include: bookingInclude });
}

function bookingView(b: NonNullable<BookingWithRelations>) {
  return {
    ...toBookingDto(b),
    customer: b.customer,
    guide: {
      id: b.guide.id,
      displayName: b.guide.displayName,
      avatarUrl: b.guide.avatarUrl,
      slug: b.guide.guideProfile?.slug ?? null,
      city: b.guide.guideProfile?.city ?? null,
    },
    conversationId: b.conversation?.id ?? null,
    review: b.review,
    itinerary: b.itinerary,
  };
}

const ListQuery = z.object({
  status: z.enum(["PENDING", "CONFIRMED", "REJECTED", "CANCELLED", "COMPLETED"]).optional(),
});

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const me = authUser(req);
    const { status } = ListQuery.parse(req.query);
    const bookings = await prisma.booking.findMany({
      where: {
        ...(me.role === "GUIDE" ? { guideId: me.id } : { customerId: me.id }),
        ...(status ? { status } : {}),
      },
      include: bookingInclude,
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
      take: 100,
    });
    res.json({ bookings: bookings.map(bookingView) });
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const me = authUser(req);
    const booking = await loadBooking(String(req.params.id));
    if (!booking || (booking.customerId !== me.id && booking.guideId !== me.id)) throw notFound("Booking not found.");
    res.json({ booking: bookingView(booking) });
  }),
);

/* ------------------------------------------------------------------ */
/* Status changes                                                      */
/* ------------------------------------------------------------------ */

type Transition = {
  who: "GUIDE" | "CUSTOMER" | "EITHER";
  from: BookingStatus[];
  to: BookingStatus;
  verb: string;
  extraData?: () => Record<string, Date>;
  check?: (b: NonNullable<BookingWithRelations>) => void;
  message: (b: NonNullable<BookingWithRelations>, actor: AuthUser) => string;
};

const transitions: Record<string, Transition> = {
  accept: {
    who: "GUIDE",
    from: ["PENDING"],
    to: "CONFIRMED",
    verb: "accepted",
    extraData: () => ({ respondedAt: new Date() }),
    message: (b) => `Booking confirmed! Full chat is now unlocked. See you on ${formatDate(b.startDate)}.`,
  },
  reject: {
    who: "GUIDE",
    from: ["PENDING"],
    to: "REJECTED",
    verb: "declined",
    extraData: () => ({ respondedAt: new Date() }),
    message: () => "The guide declined this booking request. This chat is now read-only.",
  },
  cancel: {
    who: "EITHER",
    from: ["PENDING", "CONFIRMED"],
    to: "CANCELLED",
    verb: "cancelled",
    extraData: () => ({ cancelledAt: new Date() }),
    message: (_b, actor) => `Booking cancelled by ${actor.displayName}. This chat is now read-only.`,
  },
  complete: {
    who: "GUIDE",
    from: ["CONFIRMED"],
    to: "COMPLETED",
    verb: "completed",
    check: (b) => {
      if (b.startDate > todayUtc()) throw badRequest("A trip can only be completed once it has started.");
    },
    message: () => "Trip marked as completed. You can still message each other for 3 days.",
  },
};

router.post(
  "/:id/:action(accept|reject|cancel|complete)",
  asyncHandler(async (req, res) => {
    const me = authUser(req);
    const t = transitions[String(req.params.action)];
    const booking = await loadBooking(String(req.params.id));
    if (!booking || (booking.customerId !== me.id && booking.guideId !== me.id)) throw notFound("Booking not found.");

    const isGuide = booking.guideId === me.id;
    if (t.who === "GUIDE" && !isGuide) throw forbidden("Only the guide can do this.");
    if (t.who === "CUSTOMER" && isGuide) throw forbidden("Only the customer can do this.");
    t.check?.(booking);

    const result = await prisma.$transaction(async (tx) => {
      // Conditional update: if two requests race, only the first one changes the status.
      const { count } = await tx.booking.updateMany({
        where: { id: booking.id, status: { in: t.from } },
        data: { status: t.to, ...(t.extraData?.() ?? {}) },
      });
      if (count === 0) {
        const current = await tx.booking.findUnique({ where: { id: booking.id }, select: { status: true } });
        throw new AppError(
          409,
          "INVALID_STATUS",
          `This booking cannot be ${t.verb} because it is ${current?.status.toLowerCase() ?? "unavailable"}.`,
        );
      }
      const message = booking.conversation
        ? await postSystemMessage(tx, booking.conversation.id, me.id, t.message(booking, me))
        : null;
      return { message };
    });

    broadcastBookingChange(
      booking.conversation?.id ?? null,
      [booking.customerId, booking.guideId],
      booking.id,
      result.message,
    );
    const updated = await loadBooking(booking.id);
    res.json({ booking: bookingView(updated!) });
  }),
);

/* ------------------------------------------------------------------ */
/* Review                                                              */
/* ------------------------------------------------------------------ */

const ReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10, "Please write at least 10 characters.").max(1000),
});

router.post(
  "/:id/review",
  asyncHandler(async (req, res) => {
    const me = authUser(req);
    const input = ReviewSchema.parse(req.body);
    const booking = await prisma.booking.findUnique({ where: { id: String(req.params.id) }, include: { review: true } });
    if (!booking || booking.customerId !== me.id) throw notFound("Booking not found.");
    if (booking.status !== "COMPLETED") throw badRequest("You can review a guide after the trip is completed.");
    if (booking.review) throw conflict("You already reviewed this trip.");

    try {
      const review = await prisma.review.create({
        data: { bookingId: booking.id, authorId: me.id, guideId: booking.guideId, ...input },
      });
      await refreshGuideRating(booking.guideId);
      res.status(201).json({ review: { id: review.id, rating: review.rating, comment: review.comment } });
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict("You already reviewed this trip.");
      throw err;
    }
  }),
);

export default router;
