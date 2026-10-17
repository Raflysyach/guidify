import { randomBytes } from "node:crypto";
import { prisma } from "../lib/prisma";

export const guideCardSelect = {
  id: true,
  slug: true,
  headline: true,
  city: true,
  province: true,
  coverUrl: true,
  languages: true,
  specialties: true,
  pricePerDay: true,
  guidingSince: true,
  maxGroupSize: true,
  isVerified: true,
  ratingAvg: true,
  ratingCount: true,
  user: { select: { id: true, displayName: true, avatarUrl: true } },
} as const;

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

/** Creates a URL-friendly, unique slug such as "wayan-putra-ubud". */
export async function createUniqueSlug(text: string): Promise<string> {
  const base = slugify(text) || "guide";
  let candidate = base;
  for (let i = 0; i < 5; i++) {
    const exists = await prisma.tourGuideProfile.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!exists) return candidate;
    candidate = `${base}-${randomBytes(2).toString("hex")}`;
  }
  return `${base}-${randomBytes(4).toString("hex")}`;
}

/** Recalculates a guide's rating after a new review. */
export async function refreshGuideRating(guideUserId: string) {
  const agg = await prisma.review.aggregate({
    where: { guideId: guideUserId },
    _avg: { rating: true },
    _count: { _all: true },
  });
  await prisma.tourGuideProfile.update({
    where: { userId: guideUserId },
    data: {
      ratingAvg: Math.round((agg._avg.rating ?? 0) * 10) / 10,
      ratingCount: agg._count._all,
    },
  });
}
