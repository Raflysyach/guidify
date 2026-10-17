import type http from "node:http";
import { Server, type Socket } from "socket.io";
import { z, ZodError } from "zod";
import { env } from "../config/env";
import { AUTH_COOKIE, loadAuthUser, readCookie, verifyToken } from "../lib/auth";
import { AppError } from "../lib/errors";
import { assertParticipant, markRead, sendMessage } from "../services/chatService";
import { rooms, setIO } from "./bus";
import type { AuthUser } from "../types/express";

/**
 * Socket.IO events
 *  client -> server: conversation:join, conversation:leave, message:send, conversation:read
 *  server -> client: message:new, message:error, conversation:read, conversation:updated, booking:updated
 *
 * Every event goes through the same services as the REST API, so the rules are identical.
 */

type SocketData = { user: AuthUser; tokenExp: number | undefined };
type Ack = (response: { ok: true; data?: unknown } | { ok: false; error: { code: string; message: string } }) => void;

const ConversationPayload = z.object({ conversationId: z.string().min(1).max(64) });
const SendPayload = z.object({
  conversationId: z.string().min(1).max(64),
  content: z.unknown(),
  clientMessageId: z.unknown().optional(),
});

/** Same limit as the REST message limiter: 10 messages per 10 seconds per user. */
const RATE_WINDOW_MS = 10_000;
const RATE_MAX = 10;

function toErrorPayload(err: unknown) {
  if (err instanceof AppError) return { code: err.code, message: err.message, details: err.details };
  if (err instanceof ZodError) return { code: "VALIDATION_ERROR", message: err.issues[0]?.message ?? "Invalid data." };
  console.error(err);
  return { code: "INTERNAL_ERROR", message: "Something went wrong." };
}

export function createSocketServer(httpServer: http.Server) {
  const io = new Server(httpServer, {
    cors: { origin: env.CLIENT_URL, credentials: true },
    maxHttpBufferSize: 16 * 1024, // messages are small text; reject huge payloads
  });

  // Authentication: the same httpOnly cookie as the REST API (or a token in `auth.token`).
  io.use(async (socket, next) => {
    try {
      const token =
        readCookie(socket.handshake.headers.cookie, AUTH_COOKIE) ??
        (typeof socket.handshake.auth?.token === "string" ? socket.handshake.auth.token : undefined);
      const payload = verifyToken(token);
      if (!payload) return next(new Error("UNAUTHORIZED"));
      const user = await loadAuthUser(payload.sub);
      if (!user) return next(new Error("UNAUTHORIZED"));
      (socket.data as SocketData) = { user, tokenExp: payload.exp };
      next();
    } catch {
      next(new Error("UNAUTHORIZED"));
    }
  });

  io.on("connection", (socket: Socket) => {
    const data = socket.data as SocketData;
    const user = data.user;
    socket.join(rooms.user(user.id));

    // Disconnect when the login expires.
    if (data.tokenExp) {
      const ms = data.tokenExp * 1000 - Date.now();
      const timer = setTimeout(() => socket.disconnect(true), Math.max(0, Math.min(ms, 2_147_000_000)));
      socket.on("disconnect", () => clearTimeout(timer));
    }

    const sentAt: number[] = [];
    const isSessionValid = () => !data.tokenExp || data.tokenExp * 1000 > Date.now();

    /** Wraps a handler with session check, validation and a uniform ack. */
    const handle =
      (fn: (payload: unknown) => Promise<unknown>) =>
      async (payload: unknown, ack?: Ack) => {
        const reply: Ack = typeof ack === "function" ? ack : () => {};
        if (!isSessionValid()) {
          reply({ ok: false, error: { code: "UNAUTHORIZED", message: "Your session has expired." } });
          socket.disconnect(true);
          return;
        }
        try {
          const result = await fn(payload);
          reply({ ok: true, data: result });
        } catch (err) {
          reply({ ok: false, error: toErrorPayload(err) });
        }
      };

    socket.on(
      "conversation:join",
      handle(async (payload) => {
        const { conversationId } = ConversationPayload.parse(payload);
        await assertParticipant(conversationId, user.id); // never join a room you do not belong to
        await socket.join(rooms.conversation(conversationId));
        return { conversationId };
      }),
    );

    socket.on(
      "conversation:leave",
      handle(async (payload) => {
        const { conversationId } = ConversationPayload.parse(payload);
        await socket.leave(rooms.conversation(conversationId));
        return { conversationId };
      }),
    );

    socket.on("message:send", async (payload: unknown, ack?: Ack) => {
      const reply: Ack = typeof ack === "function" ? ack : () => {};
      const now = Date.now();
      while (sentAt.length && now - sentAt[0] > RATE_WINDOW_MS) sentAt.shift();
      if (sentAt.length >= RATE_MAX) {
        const error = { code: "RATE_LIMITED", message: "You are sending messages too quickly. Please slow down." };
        socket.emit("message:error", { ...error, conversationId: (payload as { conversationId?: string })?.conversationId });
        reply({ ok: false, error });
        return;
      }
      sentAt.push(now);

      await handle(async (p) => {
        const { conversationId, content, clientMessageId } = SendPayload.parse(p);
        try {
          // Permissions and quota are re-checked from the database on every message,
          // so a booking cancelled a second ago blocks this socket immediately.
          return await sendMessage(conversationId, user.id, { content, clientMessageId });
        } catch (err) {
          socket.emit("message:error", { ...toErrorPayload(err), conversationId, clientMessageId });
          throw err;
        }
      })(payload, reply);
    });

    socket.on(
      "conversation:read",
      handle(async (payload) => {
        const { conversationId } = ConversationPayload.parse(payload);
        return markRead(conversationId, user.id);
      }),
    );
  });

  setIO(io);
  return io;
}
