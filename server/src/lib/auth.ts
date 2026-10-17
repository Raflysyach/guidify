import jwt from "jsonwebtoken";
import type { CookieOptions } from "express";
import { env, isProduction } from "../config/env";
import { prisma } from "./prisma";
import type { AuthUser } from "../types/express";

export const AUTH_COOKIE = "guidify_token";

type TokenPayload = { sub: string; exp?: number };

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

/** Returns the payload, or null when the token is missing, invalid or expired. */
export function verifyToken(token: string | undefined | null): TokenPayload | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (typeof payload === "string" || typeof payload.sub !== "string") return null;
    return { sub: payload.sub, exp: payload.exp };
  } catch {
    return null;
  }
}

export function authCookieOptions(): CookieOptions {
  return {
    httpOnly: true, // JavaScript in the browser can never read the token
    sameSite: "lax",
    secure: isProduction,
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

/** Loads the user for a verified token. Returns null if the account no longer exists. */
export async function loadAuthUser(userId: string): Promise<AuthUser | null> {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, displayName: true, role: true },
  });
}

/** Minimal cookie header parser (used for Socket.IO handshakes). */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}
