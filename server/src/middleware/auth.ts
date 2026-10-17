import type { NextFunction, Request, RequestHandler, Response } from "express";
import { AUTH_COOKIE, loadAuthUser, verifyToken } from "../lib/auth";
import { forbidden, unauthorized } from "../lib/errors";
import type { Role } from "../generated/prisma/enums";

function extractToken(req: Request): string | undefined {
  const fromCookie = req.cookies?.[AUTH_COOKIE] as string | undefined;
  if (fromCookie) return fromCookie;
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);
  return undefined;
}

/** Rejects the request unless a valid login token is present. Sets `req.user`. */
export const requireAuth: RequestHandler = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const payload = verifyToken(extractToken(req));
    if (!payload) return next(unauthorized());
    const user = await loadAuthUser(payload.sub);
    if (!user) return next(unauthorized());
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

/** Use after `requireAuth`. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
}

/** Helper for handlers that run after `requireAuth`. */
export function authUser(req: Request) {
  if (!req.user) throw unauthorized();
  return req.user;
}
