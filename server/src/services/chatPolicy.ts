/**
 * Smart Chat permission rules — the single source of truth.
 * Used by the REST API and Socket.IO, so both always enforce the same rules.
 *
 *  No booking yet     -> PRE_BOOKING (10 messages per side, text only)
 *  Booking PENDING    -> PRE_BOOKING (limits still apply)
 *  Booking CONFIRMED  -> FULL        (no product quota)
 *  Booking REJECTED   -> READ_ONLY
 *  Booking CANCELLED  -> READ_ONLY   (history kept for reference and disputes)
 *  Booking COMPLETED  -> FULL for POST_TRIP_MESSAGE_DAYS after the trip ends (lost items,
 *                        follow-ups), then READ_ONLY
 *  Conversation CLOSED by an admin -> READ_ONLY
 */

export const PRE_BOOKING_MESSAGE_LIMIT = 10;
export const MAX_MESSAGE_LENGTH = 1000;
export const POST_TRIP_MESSAGE_DAYS = 3;

export type ChatMode = "PRE_BOOKING" | "FULL" | "READ_ONLY";

export type ChatLockReason =
  | "QUOTA_EXHAUSTED"
  | "BOOKING_REJECTED"
  | "BOOKING_CANCELLED"
  | "TRIP_COMPLETED"
  | "CONVERSATION_CLOSED";

export type Quota = { limit: number; used: number; remaining: number };

export type ChatAccess = {
  viewerRole: "CUSTOMER" | "GUIDE";
  mode: ChatMode;
  canSend: boolean;
  lockReason: ChatLockReason | null;
  /** The viewer's own pre-booking quota (null in FULL / READ_ONLY mode). */
  quota: Quota | null;
  /** The other participant's pre-booking quota (null in FULL / READ_ONLY mode). */
  otherQuota: Quota | null;
  attachmentsEnabled: false; // not implemented yet: never enabled
  locationSharingEnabled: false; // not implemented yet: never enabled
};

export type ConversationForPolicy = {
  customerId: string;
  guideId: string;
  status: "ACTIVE" | "CLOSED";
  customerPreBookingCount: number;
  guidePreBookingCount: number;
  booking: { status: "PENDING" | "CONFIRMED" | "REJECTED" | "CANCELLED" | "COMPLETED"; endDate: Date } | null;
};

const quota = (used: number): Quota => ({
  limit: PRE_BOOKING_MESSAGE_LIMIT,
  used,
  remaining: Math.max(0, PRE_BOOKING_MESSAGE_LIMIT - used),
});

/** Returns null when `userId` is not a participant of the conversation. */
export function getChatAccess(conv: ConversationForPolicy, userId: string, now = new Date()): ChatAccess | null {
  const isCustomer = conv.customerId === userId;
  const isGuide = conv.guideId === userId;
  if (!isCustomer && !isGuide) return null;

  const base = {
    viewerRole: isCustomer ? ("CUSTOMER" as const) : ("GUIDE" as const),
    attachmentsEnabled: false as const,
    locationSharingEnabled: false as const,
  };

  const readOnly = (lockReason: ChatLockReason): ChatAccess => ({
    ...base,
    mode: "READ_ONLY",
    canSend: false,
    lockReason,
    quota: null,
    otherQuota: null,
  });

  if (conv.status === "CLOSED") return readOnly("CONVERSATION_CLOSED");

  const bookingStatus = conv.booking?.status ?? null;

  if (bookingStatus === "CONFIRMED") {
    return { ...base, mode: "FULL", canSend: true, lockReason: null, quota: null, otherQuota: null };
  }

  if (bookingStatus === "COMPLETED") {
    const openUntil = new Date(conv.booking!.endDate);
    openUntil.setUTCDate(openUntil.getUTCDate() + POST_TRIP_MESSAGE_DAYS + 1); // end of the last allowed day
    if (now < openUntil) {
      return { ...base, mode: "FULL", canSend: true, lockReason: null, quota: null, otherQuota: null };
    }
    return readOnly("TRIP_COMPLETED");
  }

  if (bookingStatus === "REJECTED") return readOnly("BOOKING_REJECTED");
  if (bookingStatus === "CANCELLED") return readOnly("BOOKING_CANCELLED");

  // No booking, or booking PENDING: pre-booking limits apply.
  const mine = quota(isCustomer ? conv.customerPreBookingCount : conv.guidePreBookingCount);
  const other = quota(isCustomer ? conv.guidePreBookingCount : conv.customerPreBookingCount);
  const canSend = mine.remaining > 0;
  return {
    ...base,
    mode: "PRE_BOOKING",
    canSend,
    lockReason: canSend ? null : "QUOTA_EXHAUSTED",
    quota: mine,
    otherQuota: other,
  };
}

export const lockReasonMessages: Record<ChatLockReason, string> = {
  QUOTA_EXHAUSTED: `You have used all ${PRE_BOOKING_MESSAGE_LIMIT} pre-booking messages in this conversation.`,
  BOOKING_REJECTED: "This booking was declined, so new messages are disabled.",
  BOOKING_CANCELLED: "This booking was cancelled, so new messages are disabled.",
  TRIP_COMPLETED: "This trip is completed and the post-trip messaging window has closed.",
  CONVERSATION_CLOSED: "This conversation has been closed.",
};
