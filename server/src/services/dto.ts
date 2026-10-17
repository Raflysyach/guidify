/**
 * Shapes of the data the API sends to the browser.
 * Keep private fields (password hash, emails of other users) out of these.
 */

export function toPublicUser(u: { id: string; displayName: string; role: string; avatarUrl?: string | null }) {
  return { id: u.id, displayName: u.displayName, role: u.role, avatarUrl: u.avatarUrl ?? null };
}

export function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

type GuideProfileRow = {
  id: string;
  slug: string;
  headline: string;
  city: string;
  province: string;
  coverUrl: string | null;
  languages: unknown;
  specialties: unknown;
  pricePerDay: number;
  guidingSince: number;
  maxGroupSize: number;
  isVerified: boolean;
  ratingAvg: unknown; // Prisma Decimal
  ratingCount: number;
  user: { id: string; displayName: string; avatarUrl: string | null };
};

export function toGuideCard(p: GuideProfileRow) {
  return {
    id: p.id,
    userId: p.user.id,
    slug: p.slug,
    displayName: p.user.displayName,
    avatarUrl: p.user.avatarUrl,
    headline: p.headline,
    city: p.city,
    province: p.province,
    coverUrl: p.coverUrl,
    languages: asStringArray(p.languages),
    specialties: asStringArray(p.specialties),
    pricePerDay: p.pricePerDay,
    guidingSince: p.guidingSince,
    maxGroupSize: p.maxGroupSize,
    isVerified: p.isVerified,
    ratingAvg: Number(p.ratingAvg),
    ratingCount: p.ratingCount,
  };
}

export function toBookingDto(b: {
  id: string;
  customerId: string;
  guideId: string;
  destination: string;
  startDate: Date;
  endDate: Date;
  travelers: number;
  notes: string | null;
  totalPrice: number;
  status: string;
  createdAt: Date;
  respondedAt: Date | null;
  cancelledAt: Date | null;
}) {
  return {
    id: b.id,
    customerId: b.customerId,
    guideId: b.guideId,
    destination: b.destination,
    startDate: b.startDate.toISOString().slice(0, 10),
    endDate: b.endDate.toISOString().slice(0, 10),
    travelers: b.travelers,
    notes: b.notes,
    totalPrice: b.totalPrice,
    status: b.status,
    createdAt: b.createdAt.toISOString(),
    respondedAt: b.respondedAt?.toISOString() ?? null,
    cancelledAt: b.cancelledAt?.toISOString() ?? null,
  };
}

export function toMessageDto(m: {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  type: string;
  clientMessageId: string | null;
  createdAt: Date;
}) {
  return {
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    content: m.content,
    type: m.type,
    clientMessageId: m.clientMessageId,
    createdAt: m.createdAt.toISOString(),
  };
}

export type MessageDto = ReturnType<typeof toMessageDto>;
