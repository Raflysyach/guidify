import rateLimit from "express-rate-limit";
import { env } from "../config/env";

const skipInTests = () => env.NODE_ENV === "test";

const limitResponse = (message: string) => ({
  error: { code: "RATE_LIMITED", message },
});

/** Login / register: slows down password guessing. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: skipInTests,
    // Behind proxies (Vercel -> Render) many users can share one IP, so also key by email.
  keyGenerator: (req) => `${req.ip}:${String(req.body?.email ?? "").toLowerCase()}`,
  message: limitResponse("Too many attempts. Please try again in a few minutes."),
});

/** Sending messages over REST. Socket.IO has its own limiter with the same numbers. */
export const messageLimiter = rateLimit({
  windowMs: 10 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  skip: skipInTests,
  keyGenerator: (req) => req.user?.id ?? req.ip ?? "anonymous",
  message: limitResponse("You are sending messages too quickly. Please slow down."),
});
