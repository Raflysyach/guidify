import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { asyncHandler } from "../lib/async";
import { notFound } from "../lib/errors";
import { asStringArray, toGuideCard } from "../services/dto";
import { guideCardSelect } from "../services/guideService";

const router = Router();

const ListQuery = z.object({
  q: z.string().trim().max(80).optional(),
  language: z.string().trim().max(40).optional(),
  sort: z.enum(["rating", "price_asc", "price_desc"]).default("rating"),
  limit: z.coerce.number().int().min(1).max(50).default(24),
});

/** GET /api/guides — public list of active guides. */
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { q, language, sort, limit } = ListQuery.parse(req.query);

    const rows = await prisma.tourGuideProfile.findMany({
      where: {
        isActive: true,
        ...(q
          ? {
              OR: [
                { city: { contains: q } },
                { province: { contains: q } },
                { headline: { contains: q } },
                { user: { displayName: { contains: q } } },
              ],
            }
          : {}),
      },
      select: guideCardSelect,
      orderBy:
        sort === "price_asc"
          ? { pricePerDay: "asc" }
          : sort === "price_desc"
            ? { pricePerDay: "desc" }
            : [{ ratingAvg: "desc" }, { ratingCount: "desc" }],
      take: 100,
    });

    let guides = rows.map(toGuideCard);
    if (language) {
      const wanted = language.toLowerCase();
      guides = guides.filter((g) => g.languages.some((l) => l.toLowerCase() === wanted));
    }
    res.json({ guides: guides.slice(0, limit) });
  }),
);

/** GET /api/guides/destinations — cities that have active guides. */
router.get(
  "/destinations",
  asyncHandler(async (_req, res) => {
    const groups = await prisma.tourGuideProfile.groupBy({
      by: ["city", "province"],
      where: { isActive: true },
      _count: { _all: true },
      orderBy: { _count: { id: "desc" } },
    });
    res.json({
      destinations: groups.map((g) => ({ city: g.city, province: g.province, guideCount: g._count._all })),
    });
  }),
);

/** GET /api/guides/:slug — full public profile. */
router.get(
  "/:slug",
  asyncHandler(async (req, res) => {
    const profile = await prisma.tourGuideProfile.findUnique({
      where: { slug: String(req.params.slug) },
      select: {
        ...guideCardSelect,
        bio: true,
        isActive: true,
        packages: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!profile || !profile.isActive) throw notFound("Guide not found.");

    const reviews = await prisma.review.findMany({
      where: { guideId: profile.user.id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        author: { select: { displayName: true, avatarUrl: true } },
      },
    });

    const completedTrips = await prisma.booking.count({
      where: { guideId: profile.user.id, status: "COMPLETED" },
    });

    res.json({
      guide: {
        ...toGuideCard(profile),
        bio: profile.bio,
        completedTrips,
        languages: asStringArray(profile.languages),
        packages: profile.packages.map((p) => ({
          id: p.id,
          title: p.title,
          description: p.description,
          durationHours: p.durationHours,
          price: p.price,
        })),
        reviews: reviews.map((r) => ({
          id: r.id,
          rating: r.rating,
          comment: r.comment,
          createdAt: r.createdAt.toISOString(),
          authorName: r.author.displayName,
          authorAvatarUrl: r.author.avatarUrl,
        })),
      },
    });
  }),
);

export default router;
