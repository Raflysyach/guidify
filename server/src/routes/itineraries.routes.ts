import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { asyncHandler } from "../lib/async";
import { notFound } from "../lib/errors";
import { authUser, requireAuth, requireRole } from "../middleware/auth";
import { asStringArray } from "../services/dto";

const router = Router();
router.use(requireAuth);

const MAX_DAYS = 14;

const SlotSchema = z.object({
  slot: z.string().trim().min(1).max(30),
  title: z.string().trim().min(1, "Activity title is required.").max(120),
  detail: z.string().trim().max(300).default(""),
});

const DaySchema = z.object({
  day: z.number().int().min(1).max(MAX_DAYS),
  slots: z.array(SlotSchema).min(1).max(6),
});

const ItinerarySchema = z
  .object({
    title: z.string().trim().min(3, "Title must be at least 3 characters.").max(80),
    city: z.string().trim().min(2).max(80),
    interests: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
    plan: z.array(DaySchema).min(1).max(MAX_DAYS),
  })
  // Days are always numbered 1..n in order, so the stored plan stays consistent.
  .transform((v) => ({ ...v, plan: v.plan.map((d, i) => ({ ...d, day: i + 1 })), days: v.plan.length }));

type ItineraryRow = {
  id: string;
  ownerId: string;
  title: string;
  city: string;
  days: number;
  interests: unknown;
  plan: unknown;
  createdAt: Date;
  updatedAt: Date;
};

function toItineraryDto(i: ItineraryRow) {
  return {
    id: i.id,
    ownerId: i.ownerId,
    title: i.title,
    city: i.city,
    days: i.days,
    interests: asStringArray(i.interests),
    plan: Array.isArray(i.plan) ? i.plan : [],
    createdAt: i.createdAt.toISOString(),
    updatedAt: i.updatedAt.toISOString(),
  };
}

/** Owner, or a guide who received a booking with this itinerary attached. */
async function findReadableItinerary(id: string, userId: string) {
  const itinerary = await prisma.itinerary.findUnique({ where: { id } });
  if (!itinerary) return null;
  if (itinerary.ownerId === userId) return itinerary;
  const shared = await prisma.booking.count({ where: { itineraryId: id, guideId: userId } });
  return shared > 0 ? itinerary : null;
}

/** Only the owner can change or delete. Others get a 404 so ids cannot be probed. */
async function findOwnedItinerary(id: string, userId: string) {
  const itinerary = await prisma.itinerary.findUnique({ where: { id } });
  if (!itinerary || itinerary.ownerId !== userId) throw notFound("Itinerary not found.");
  return itinerary;
}

/** GET /api/itineraries — the traveler's saved plans, newest first. */
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const rows = await prisma.itinerary.findMany({
      where: { ownerId: authUser(req).id },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
    res.json({ itineraries: rows.map(toItineraryDto) });
  }),
);

/** POST /api/itineraries — save a plan (travelers only). */
router.post(
  "/",
  requireRole("CUSTOMER"),
  asyncHandler(async (req, res) => {
    const input = ItinerarySchema.parse(req.body);
    const created = await prisma.itinerary.create({ data: { ...input, ownerId: authUser(req).id } });
    res.status(201).json({ itinerary: toItineraryDto(created) });
  }),
);

/** GET /api/itineraries/:id — owner, or a guide it was shared with through a booking. */
router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const me = authUser(req);
    const itinerary = await findReadableItinerary(String(req.params.id), me.id);
    if (!itinerary) throw notFound("Itinerary not found.");
    res.json({ itinerary: toItineraryDto(itinerary), canEdit: itinerary.ownerId === me.id });
  }),
);

/** PUT /api/itineraries/:id — replace title, city, interests and plan. */
router.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const me = authUser(req);
    await findOwnedItinerary(String(req.params.id), me.id);
    const input = ItinerarySchema.parse(req.body);
    const updated = await prisma.itinerary.update({ where: { id: String(req.params.id) }, data: input });
    res.json({ itinerary: toItineraryDto(updated) });
  }),
);

/** DELETE /api/itineraries/:id — bookings keep working; their link is set to null. */
router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const me = authUser(req);
    await findOwnedItinerary(String(req.params.id), me.id);
    await prisma.itinerary.delete({ where: { id: String(req.params.id) } });
    res.json({ ok: true });
  }),
);

export default router;