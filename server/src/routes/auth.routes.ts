import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { asyncHandler, isUniqueViolation } from "../lib/async";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { AUTH_COOKIE, authCookieOptions, signToken, verifyToken } from "../lib/auth";
import { authUser, requireAuth } from "../middleware/auth";
import { AppError, conflict } from "../lib/errors";
import { authLimiter } from "../middleware/rateLimit";
import { toPublicUser } from "../services/dto";
import { createUniqueSlug } from "../services/guideService";

const router = Router();

const stringList = z
  .array(z.string().trim().min(1).max(40))
  .min(1)
  .max(10);

const RegisterSchema = z.discriminatedUnion("role", [
  z.object({
    role: z.literal("CUSTOMER"),
    email: z.string().trim().toLowerCase().email().max(191),
    password: z.string().min(8, "Password must be at least 8 characters").max(100),
    displayName: z.string().trim().min(2).max(80),
  }),
  z.object({
    role: z.literal("GUIDE"),
    email: z.string().trim().toLowerCase().email().max(191),
    password: z.string().min(8, "Password must be at least 8 characters").max(100),
    displayName: z.string().trim().min(2).max(80),
    guide: z.object({
      headline: z.string().trim().min(10).max(160),
      bio: z.string().trim().min(30).max(3000),
      city: z.string().trim().min(2).max(80),
      province: z.string().trim().min(2).max(80),
      languages: stringList,
      specialties: stringList,
      pricePerDay: z.number().int().min(50_000).max(50_000_000),
      guidingSince: z.number().int().min(1960).max(new Date().getFullYear()),
    }),
  }),
]);

const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

router.post(
  "/register",
  authLimiter,
  asyncHandler(async (req, res) => {
    const input = RegisterSchema.parse(req.body);
    const passwordHash = await bcrypt.hash(input.password, 10);

    try {
      const user = await prisma.user.create({
        data: {
          email: input.email,
          passwordHash,
          displayName: input.displayName,
          role: input.role,
          ...(input.role === "GUIDE"
            ? {
                guideProfile: {
                  create: {
                    ...input.guide,
                    slug: await createUniqueSlug(`${input.displayName} ${input.guide.city}`),
                    // New guides start unverified; an admin verifies them later.
                    isVerified: false,
                  },
                },
              }
            : {}),
        },
        select: { id: true, email: true, displayName: true, role: true, avatarUrl: true },
      });

      res.cookie(AUTH_COOKIE, signToken(user.id), authCookieOptions());
      res.status(201).json({ user: toPublicUser(user) });
    } catch (err) {
      if (isUniqueViolation(err)) throw conflict("An account with this email already exists.");
      throw err;
    }
  }),
);

router.post(
  "/login",
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email, password } = LoginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });
    // Same message for unknown email and wrong password, so emails cannot be probed.
    const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !ok) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
    }
    res.cookie(AUTH_COOKIE, signToken(user.id), authCookieOptions());
    res.json({ user: toPublicUser(user) });
  }),
);

router.post("/logout", (_req, res) => {
  res.clearCookie(AUTH_COOKIE, { ...authCookieOptions(), maxAge: undefined });
  res.json({ ok: true });
});

/** GET /api/auth/me — the logged-in user, or `{ user: null }` for visitors (no 401 noise). */
router.get(
  "/me",
  asyncHandler(async (req, res) => {
    const payload = verifyToken(req.cookies?.[AUTH_COOKIE]);
    const user = payload
      ? await prisma.user.findUnique({
          where: { id: payload.sub },
          select: {
            id: true,
            email: true,
            displayName: true,
            role: true,
            avatarUrl: true,
            guideProfile: { select: { slug: true } },
          },
        })
      : null;
    if (!user) {
      res.json({ user: null });
      return;
    }
    res.json({ user: { ...toPublicUser(user), email: user.email, guideSlug: user.guideProfile?.slug ?? null } });
  }),
);

/**
 * GET /api/auth/socket-token — a short-lived token for the Socket.IO connection.
 * Needed when the frontend (Vercel) and the backend (Render) live on different domains:
 * the browser cannot send the login cookie to the backend domain, so the socket
 * authenticates with this token instead. It expires after 1 hour.
 */
router.get(
  "/socket-token",
  requireAuth,
  asyncHandler(async (req, res) => {
    const token = jwt.sign({ sub: authUser(req).id }, env.JWT_SECRET, { expiresIn: "1h" });
    res.json({ token });
  }),
);

export default router;
