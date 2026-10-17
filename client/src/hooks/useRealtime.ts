import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { connectSocket, disconnectSocket, getSocket } from "../lib/socket";
import type { Message } from "../lib/types";

export type MessagesPage = { messages: Message[]; hasMore: boolean };

export const chatKeys = {
  list: ["conversations"] as const,
  unread: ["unread"] as const,
  detail: (id: string) => ["conversation", id] as const,
  messages: (id: string) => ["messages", id] as const,
};

/** Adds a message to the cached history if it is not there yet (dedupes by id). */
export function upsertMessage(qc: QueryClient, message: Message) {
  qc.setQueryData<MessagesPage>(chatKeys.messages(message.conversationId), (page) => {
    if (!page) return page;
    if (page.messages.some((m) => m.id === message.id)) return page;
    const messages = [...page.messages, message].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { ...page, messages };
  });
}

/**
 * Keeps one Socket.IO connection open while logged in and turns server events into
 * cache updates. The server stays the source of truth: we only refetch or append what it sent.
 */
export function useRealtime(userId: string | null) {
  const qc = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    const socket = connectSocket();

    const onMessage = (message: Message) => {
      upsertMessage(qc, message);
      qc.invalidateQueries({ queryKey: chatKeys.list });
      qc.invalidateQueries({ queryKey: chatKeys.unread });
      if (message.type === "SYSTEM") qc.invalidateQueries({ queryKey: chatKeys.detail(message.conversationId) });
    };
    const onConversationUpdated = ({ conversationId }: { conversationId: string | null }) => {
      qc.invalidateQueries({ queryKey: chatKeys.list });
      qc.invalidateQueries({ queryKey: chatKeys.unread });
      if (conversationId) qc.invalidateQueries({ queryKey: chatKeys.detail(conversationId) });
    };
    const onRead = ({ conversationId }: { conversationId: string }) => {
      qc.invalidateQueries({ queryKey: chatKeys.detail(conversationId) });
    };
    const onBookingUpdated = () => {
      qc.invalidateQueries({ queryKey: ["bookings"] });
    };
    const onConnectError = (err: Error) => {
      if (err.message === "UNAUTHORIZED") qc.invalidateQueries({ queryKey: ["me"] });
    };

    socket.on("message:new", onMessage);
    socket.on("conversation:updated", onConversationUpdated);
    socket.on("conversation:read", onRead);
    socket.on("booking:updated", onBookingUpdated);
    socket.on("connect_error", onConnectError);

    return () => {
      socket.off("message:new", onMessage);
      socket.off("conversation:updated", onConversationUpdated);
      socket.off("conversation:read", onRead);
      socket.off("booking:updated", onBookingUpdated);
      socket.off("connect_error", onConnectError);
      disconnectSocket();
    };
  }, [userId, qc]);
}

export const isSocketConnected = () => getSocket().connected;
