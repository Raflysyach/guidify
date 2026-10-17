import { z } from "zod";
import { prisma } from "../lib/prisma";
import { AppError, badRequest, forbidden, notFound } from "../lib/errors";
import { isUniqueViolation } from "../lib/async";
import {
  getChatAccess,
  lockReasonMessages,
  MAX_MESSAGE_LENGTH,
  type ChatAccess,
} from "./chatPolicy";
import { asStringArray, toBookingDto, toMessageDto, type MessageDto } from "./dto";
import { emitToConversation, emitToUsers } from "../realtime/bus";
import type { Prisma } from "../generated/prisma/client";

/* ------------------------------------------------------------------ */
/* Shared loading                                                      */
/* ------------------------------------------------------------------ */

const conversationInclude = {
  booking: { include: { itinerary: { select: { id: true, title: true, city: true, days: true } } } },
  customer: { select: { id: true, displayName: true, avatarUrl: true } },
  guide: {
    select: {
      id: true,
      displayName: true,
      avatarUrl: true,
      guideProfile: {
        select: {
          slug: true,
          headline: true,
          city: true,
          province: true,
          pricePerDay: true,
          languages: true,
          isVerified: true,
          ratingAvg: true,
          ratingCount: true,
        },
      },
    },
  },
  participants: { select: { userId: true, lastReadAt: true } },
} satisfies Prisma.ConversationInclude;

type LoadedConversation = Prisma.ConversationGetPayload<{ include: typeof conversationInclude }>;

/**
 * Loads a conversation the user participates in.
 * Non-participants get the same 404 as a missing conversation, so ids cannot be probed.
 */
export async function getConversationForUser(conversationId: string, userId: string) {
  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: conversationInclude,
  });
  if (!conv) throw notFound("Conversation not found.");
  const access = getChatAccess(conv, userId);
  if (!access) throw notFound("Conversation not found.");
  return { conv, access };
}

/** Throws unless the user is a participant. Used before joining Socket.IO rooms. */
export async function assertParticipant(conversationId: string, userId: string) {
  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { customerId: true, guideId: true },
  });
  if (!conv || (conv.customerId !== userId && conv.guideId !== userId)) {
    throw notFound("Conversation not found.");
  }
}

/* ------------------------------------------------------------------ */
/* DTOs                                                                */
/* ------------------------------------------------------------------ */

function otherUserOf(conv: LoadedConversation, userId: string) {
  if (conv.customerId === userId) {
    const p = conv.guide.guideProfile;
    return {
      id: conv.guide.id,
      displayName: conv.guide.displayName,
      avatarUrl: conv.guide.avatarUrl,
      role: "GUIDE" as const,
      guideSlug: p?.slug ?? null,
    };
  }
  return {
    id: conv.customer.id,
    displayName: conv.customer.displayName,
    avatarUrl: conv.customer.avatarUrl,
    role: "CUSTOMER" as const,
    guideSlug: null,
  };
}

function guideSummary(conv: LoadedConversation) {
  const p = conv.guide.guideProfile;
  if (!p) return null;
  return {
    userId: conv.guide.id,
    displayName: conv.guide.displayName,
    avatarUrl: conv.guide.avatarUrl,
    slug: p.slug,
    headline: p.headline,
    city: p.city,
    province: p.province,
    pricePerDay: p.pricePerDay,
    languages: asStringArray(p.languages),
    isVerified: p.isVerified,
    ratingAvg: Number(p.ratingAvg),
    ratingCount: p.ratingCount,
  };
}

export function toConversationDetail(conv: LoadedConversation, userId: string, access: ChatAccess) {
  const other = otherUserOf(conv, userId);
  const otherParticipant = conv.participants.find((p) => p.userId === other.id);
  const me = conv.participants.find((p) => p.userId === userId);
  return {
    id: conv.id,
    status: conv.status,
    otherUser: other,
    guide: guideSummary(conv),
    booking: conv.booking ? { ...toBookingDto(conv.booking), itinerary: conv.booking.itinerary } : null,
    access,
    myLastReadAt: me?.lastReadAt?.toISOString() ?? null,
    otherLastReadAt: otherParticipant?.lastReadAt?.toISOString() ?? null,
    lastMessageAt: conv.lastMessageAt?.toISOString() ?? null,
    createdAt: conv.createdAt.toISOString(),
  };
}

/* ------------------------------------------------------------------ */
/* Listing                                                             */
/* ------------------------------------------------------------------ */

export async function listConversations(userId: string) {
  const conversations = await prisma.conversation.findMany({
    where: { OR: [{ customerId: userId }, { guideId: userId }] },
    include: {
      ...conversationInclude,
      messages: { orderBy: { createdAt: "desc" }, take: 1 },
    },
    orderBy: [{ lastMessageAt: "desc" }, { createdAt: "desc" }],
    take: 100,
  });

  return Promise.all(
    conversations.map(async (conv) => {
      const access = getChatAccess(conv, userId)!;
      const myLastReadAt = conv.participants.find((p) => p.userId === userId)?.lastReadAt ?? null;
      const unreadCount = await prisma.message.count({
        where: {
          conversationId: conv.id,
          senderId: { not: userId },
          ...(myLastReadAt ? { createdAt: { gt: myLastReadAt } } : {}),
        },
      });
      const last = conv.messages[0];
      return {
        ...toConversationDetail(conv, userId, access),
        lastMessage: last ? toMessageDto(last) : null,
        unreadCount,
      };
    }),
  );
}

export async function getUnreadTotal(userId: string) {
  const parts = await prisma.conversationParticipant.findMany({
    where: { userId },
    select: { conversationId: true, lastReadAt: true },
  });
  const counts = await Promise.all(
    parts.map((p) =>
      prisma.message.count({
        where: {
          conversationId: p.conversationId,
          senderId: { not: userId },
          ...(p.lastReadAt ? { createdAt: { gt: p.lastReadAt } } : {}),
        },
      }),
    ),
  );
  return counts.reduce((a, b) => a + b, 0);
}

export async function listMessages(conversationId: string, userId: string, before?: Date, limit = 30) {
  await assertParticipant(conversationId, userId);
  const rows = await prisma.message.findMany({
    where: { conversationId, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit).reverse(); // chronological order
  return { messages: page.map(toMessageDto), hasMore };
}

/* ------------------------------------------------------------------ */
/* Starting a pre-booking conversation                                 */
/* ------------------------------------------------------------------ */

export const preBookingKey = (customerId: string, guideId: string) => `${customerId}:${guideId}`;

export async function startPreBookingConversation(customerId: string, guideSlug: string) {
  const profile = await prisma.tourGuideProfile.findUnique({
    where: { slug: guideSlug },
    select: { userId: true, isActive: true },
  });
  if (!profile || !profile.isActive) throw notFound("Guide not found.");
  if (profile.userId === customerId) throw badRequest("You cannot message yourself.");

  const key = preBookingKey(customerId, profile.userId);
  const existing = await prisma.conversation.findUnique({ where: { preBookingKey: key }, select: { id: true } });
  if (existing) return { conversationId: existing.id, created: false };

  try {
    const conv = await prisma.conversation.create({
      data: {
        customerId,
        guideId: profile.userId,
        preBookingKey: key,
        participants: { create: [{ userId: customerId }, { userId: profile.userId }] },
      },
      select: { id: true },
    });
    emitToUsers([profile.userId], "conversation:updated", { conversationId: conv.id });
    return { conversationId: conv.id, created: true };
  } catch (err) {
    // Two clicks at the same time: the unique key let only one through, return that one.
    if (isUniqueViolation(err)) {
      const again = await prisma.conversation.findUnique({ where: { preBookingKey: key }, select: { id: true } });
      if (again) return { conversationId: again.id, created: false };
    }
    throw err;
  }
}

/* ------------------------------------------------------------------ */
/* Sending messages (REST and Socket.IO both call this)                */
/* ------------------------------------------------------------------ */

export const SendMessageSchema = z.object({
  content: z
    .string({ required_error: "Message is required." })
    .transform((s) => s.trim())
    .pipe(
      z
        .string()
        .min(1, "Message cannot be empty.")
        .max(MAX_MESSAGE_LENGTH, `Message cannot be longer than ${MAX_MESSAGE_LENGTH} characters.`),
    ),
  clientMessageId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{8,64}$/, "Invalid clientMessageId.")
    .optional(),
});

export type SendMessageInput = z.infer<typeof SendMessageSchema>;

function lockedError(access: ChatAccess) {
  const reason = access.lockReason ?? "CONVERSATION_CLOSED";
  if (reason === "QUOTA_EXHAUSTED") {
    return new AppError(403, "QUOTA_EXCEEDED", lockReasonMessages.QUOTA_EXHAUSTED, { access });
  }
  return new AppError(403, "CHAT_LOCKED", lockReasonMessages[reason], { access });
}

/**
 * Persists a message after checking membership, booking status and quota.
 *
 * Concurrency: the conversation row is locked with SELECT ... FOR UPDATE, so two
 * simultaneous sends are processed one after the other and the quota can never be exceeded.
 * Everything runs in one transaction: if anything fails, nothing is saved and no quota is used.
 */
export async function sendMessage(conversationId: string, senderId: string, raw: unknown) {
  const input = SendMessageSchema.parse(raw);

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM Conversation WHERE id = ${conversationId} FOR UPDATE`;

    const conv = await tx.conversation.findUnique({
      where: { id: conversationId },
      include: { booking: { select: { status: true, endDate: true } } },
    });
    if (!conv) throw notFound("Conversation not found.");

    const access = getChatAccess(conv, senderId);
    if (!access) throw notFound("Conversation not found.");

    // Retry of a message that was already saved: return it, do not save or count it again.
    if (input.clientMessageId) {
      const existing = await tx.message.findUnique({
        where: {
          conversationId_senderId_clientMessageId: {
            conversationId,
            senderId,
            clientMessageId: input.clientMessageId,
          },
        },
      });
      if (existing) return { message: existing, duplicate: true, access, conv };
    }

    if (!access.canSend) throw lockedError(access);

    const message = await tx.message.create({
      data: {
        conversationId,
        senderId,
        content: input.content,
        type: "TEXT",
        clientMessageId: input.clientMessageId ?? null,
      },
    });

    const counterField = access.viewerRole === "CUSTOMER" ? "customerPreBookingCount" : "guidePreBookingCount";
    await tx.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageAt: message.createdAt,
        ...(access.mode === "PRE_BOOKING" ? { [counterField]: { increment: 1 } } : {}),
      },
    });

    // The sender has obviously read everything up to their own message.
    await tx.conversationParticipant.updateMany({
      where: { conversationId, userId: senderId },
      data: { lastReadAt: message.createdAt },
    });

    const newAccess =
      access.mode === "PRE_BOOKING"
        ? getChatAccess({ ...conv, [counterField]: conv[counterField] + 1 }, senderId)!
        : access;

    return { message, duplicate: false, access: newAccess, conv };
  });

  const dto = toMessageDto(result.message);
  if (!result.duplicate) {
    // Sent to both participants' personal rooms, so they get it on any page of the app.
    emitToUsers([result.conv.customerId, result.conv.guideId], "message:new", dto);
    emitToUsers([result.conv.customerId, result.conv.guideId], "conversation:updated", { conversationId });
  }
  return { message: dto, duplicate: result.duplicate, access: result.access };
}

/** Server-generated notice (booking confirmed, cancelled, ...). Never counts toward quota. */
export async function postSystemMessage(
  tx: Prisma.TransactionClient,
  conversationId: string,
  actorId: string,
  content: string,
): Promise<MessageDto> {
  const message = await tx.message.create({
    data: { conversationId, senderId: actorId, content, type: "SYSTEM" },
  });
  await tx.conversation.update({ where: { id: conversationId }, data: { lastMessageAt: message.createdAt } });
  return toMessageDto(message);
}

/* ------------------------------------------------------------------ */
/* Read position                                                       */
/* ------------------------------------------------------------------ */

export async function markRead(conversationId: string, userId: string) {
  await assertParticipant(conversationId, userId);
  const now = new Date();
  await prisma.conversationParticipant.upsert({
    where: { conversationId_userId: { conversationId, userId } },
    update: { lastReadAt: now },
    create: { conversationId, userId, lastReadAt: now },
  });
  const payload = { conversationId, userId, lastReadAt: now.toISOString() };
  emitToConversation(conversationId, "conversation:read", payload);
  emitToUsers([userId], "conversation:updated", { conversationId });
  return payload;
}

export function ensureCanAct(condition: boolean, message = "You cannot do this.") {
  if (!condition) throw forbidden(message);
}
