import type { Server } from "socket.io";

/**
 * Lets REST handlers push real-time events without importing the socket server directly.
 * In tests without Socket.IO, `io` stays null and emits are skipped.
 */
let io: Server | null = null;

export const rooms = {
  user: (userId: string) => `user:${userId}`,
  conversation: (conversationId: string) => `conversation:${conversationId}`,
};

export function setIO(server: Server | null) {
  io = server;
}

export function emitToConversation(conversationId: string, event: string, payload: unknown) {
  io?.to(rooms.conversation(conversationId)).emit(event, payload);
}

export function emitToUsers(userIds: string[], event: string, payload: unknown) {
  if (!io || userIds.length === 0) return;
  io.to(userIds.map(rooms.user)).emit(event, payload);
}
