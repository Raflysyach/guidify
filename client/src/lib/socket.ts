import { io, type Socket } from "socket.io-client";

/**
 * One shared Socket.IO connection.
 *
 * - Local development: VITE_SOCKET_URL is empty, so the socket uses this site's own address
 *   and the Vite dev server forwards /socket.io to the backend.
 * - Online (Vercel + Render): VITE_SOCKET_URL points at the backend, e.g.
 *   https://guidify-api.onrender.com. The login cookie belongs to the Vercel domain and is not
 *   sent there, so the socket logs in with a short-lived token from /api/auth/socket-token.
 */
const SOCKET_URL: string | undefined = import.meta.env.VITE_SOCKET_URL || undefined;

let socket: Socket | null = null;

async function fetchSocketToken(): Promise<string | null> {
  try {
    const res = await fetch("/api/auth/socket-token", { credentials: "include" });
    if (!res.ok) return null;
    const data = (await res.json()) as { token?: string };
    return data.token ?? null;
  } catch {
    return null;
  }
}

export function getSocket(): Socket {
  socket ??= io(SOCKET_URL, {
    autoConnect: false,
    withCredentials: true,
    transports: ["websocket", "polling"],
    // Called before every (re)connect, so an expired token is replaced automatically.
    auth: (cb) => {
      fetchSocketToken().then((token) => cb(token ? { token } : {}));
    },
  });
  return socket;
}

export function connectSocket() {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}

export function disconnectSocket() {
  socket?.disconnect();
}

export type AckResponse<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; details?: unknown } };

/** Emits an event and waits for the server's acknowledgement (rejects on timeout). */
export function emitWithAck<T>(event: string, payload: unknown, timeoutMs = 8000): Promise<AckResponse<T>> {
  const s = getSocket();
  return new Promise((resolve, reject) => {
    s.timeout(timeoutMs).emit(event, payload, (err: Error | null, response: AckResponse<T>) => {
      if (err) reject(err);
      else resolve(response);
    });
  });
}