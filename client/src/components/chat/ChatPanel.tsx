import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CalendarCheck,
  Check,
  CheckCheck,
  Clock,
  Info,
  Lock,
  LockOpen,
  RotateCw,
  SendHorizontal,
} from "lucide-react";
import { api, ApiError, errorMessage } from "../../lib/api";
import { emitWithAck, getSocket } from "../../lib/socket";
import { chatKeys, upsertMessage, type MessagesPage } from "../../hooks/useRealtime";
import { firstName, formatDaySeparator, formatRange, formatTime, newClientMessageId } from "../../lib/format";
import type { ChatAccess, ConversationDetail, Message } from "../../lib/types";
import { Avatar, ErrorState, Spinner, StatusBadge } from "../ui";
import { conversationBadge } from "./ConversationList";

const MAX_LENGTH = 1000;
type Pending = { clientMessageId: string; content: string; status: "sending" | "failed"; createdAt: string };
type SendResult = { message: Message; duplicate: boolean; access: ChatAccess };

/** Errors that will not go away by retrying: drop the pending bubble and explain. */
const PERMANENT_ERRORS = new Set(["QUOTA_EXCEEDED", "CHAT_LOCKED", "VALIDATION_ERROR", "NOT_FOUND", "UNAUTHORIZED"]);

/* ------------------------------------------------------------------ */
/* Status banner                                                       */
/* ------------------------------------------------------------------ */

function StatusBanner({ c }: { c: ConversationDetail }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { access, booking } = c;
  const isCustomer = access.viewerRole === "CUSTOMER";
  const guideFirst = c.guide ? firstName(c.guide.displayName) : "your guide";

  const newChat = useMutation({
    mutationFn: () => api<{ conversationId: string }>("/conversations", { method: "POST", body: { guideSlug: c.guide?.slug } }),
    onSuccess: ({ conversationId }) => {
      qc.invalidateQueries({ queryKey: chatKeys.list });
      navigate(`/messages/${conversationId}`);
    },
  });

  if (access.mode === "PRE_BOOKING") {
    const q = access.quota!;
    return (
      <div className="flex flex-col gap-2 border-b border-line bg-lemon-100 px-4 py-3 text-sm text-lemon-800 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            <strong>Pre-booking chat.</strong>{" "}
            <span aria-live="polite">
              You have {q.remaining} of {q.limit} {isCustomer ? "messages" : "replies"} remaining.
            </span>{" "}
            {booking?.status === "PENDING" &&
              (isCustomer
                ? `Booking request sent. Full chat unlocks when ${guideFirst} confirms.`
                : `${firstName(c.otherUser.displayName)} requested ${formatRange(booking.startDate, booking.endDate)}.`)}
          </span>
        </p>
        {isCustomer && !booking && c.guide && (
          <Link to={`/book/${c.guide.slug}?conversation=${c.id}`} className="btn-primary min-h-10 shrink-0 px-4 text-sm">
            <CalendarCheck className="size-4" aria-hidden="true" /> Book to unlock full chat
          </Link>
        )}
        {!isCustomer && booking?.status === "PENDING" && (
          <Link to="/bookings" className="btn-primary min-h-10 shrink-0 px-4 text-sm">Review request</Link>
        )}
      </div>
    );
  }

  if (access.mode === "FULL" && booking) {
    return (
      <div className="flex flex-col gap-2 border-b border-line bg-sky-50 px-4 py-3 text-sm text-sky-900 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2">
          <LockOpen className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            {booking.status === "COMPLETED" ? (
              <><strong>Trip completed.</strong> Chat stays open for 3 days after your trip.</>
            ) : (
              <><strong>Booking confirmed.</strong> {formatRange(booking.startDate, booking.endDate)} · {booking.destination}</>
            )}
          </span>
        </p>
        <Link to="/bookings" className="btn-secondary min-h-10 shrink-0 px-4 text-sm">View booking</Link>
      </div>
    );
  }

  const reasons: Record<string, string> = {
    BOOKING_REJECTED: "This booking was declined. The conversation is kept for reference.",
    BOOKING_CANCELLED: "This booking was cancelled. The conversation is kept for reference.",
    TRIP_COMPLETED: "This trip is over and the post-trip chat window has closed.",
    CONVERSATION_CLOSED: "This conversation has been closed.",
  };
  return (
    <div className="flex flex-col gap-2 border-b border-line bg-stone-100 px-4 py-3 text-sm text-stone-800 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span><strong>Read-only.</strong> {reasons[access.lockReason ?? "CONVERSATION_CLOSED"]}</span>
      </p>
      {isCustomer && c.guide && access.lockReason !== "CONVERSATION_CLOSED" && (
        <button type="button" className="btn-secondary min-h-10 shrink-0 px-4 text-sm" onClick={() => newChat.mutate()} disabled={newChat.isPending}>
          Start a new chat with {guideFirst}
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Composer                                                            */
/* ------------------------------------------------------------------ */

function Composer({ c, onSend, error }: { c: ConversationDetail; onSend: (text: string) => void; error: string | null }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const { access } = c;
  const isCustomer = access.viewerRole === "CUSTOMER";

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  if (access.lockReason === "QUOTA_EXHAUSTED") {
    return (
      <div className="border-t border-line bg-white p-4">
        <div className="flex flex-col gap-3 rounded-2xl bg-sun-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink">
            <strong>You've used all {access.quota?.limit} pre-booking {isCustomer ? "messages" : "replies"}.</strong>{" "}
            {isCustomer
              ? "Book this guide to keep chatting without limits."
              : "Chat unlocks fully if the traveler books and you accept."}
          </p>
          {isCustomer && c.guide && !c.booking && (
            <Link to={`/book/${c.guide.slug}?conversation=${c.id}`} className="btn-primary shrink-0">Continue to booking</Link>
          )}
        </div>
      </div>
    );
  }

  if (!access.canSend) return null; // read-only: the banner explains why

  function submit() {
    const value = text.trim();
    if (!value || value.length > MAX_LENGTH) return;
    onSend(value);
    setText("");
    ref.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  const tooLong = text.length > MAX_LENGTH;
  return (
    <div className="border-t border-line bg-white p-3 sm:p-4">
      {error && (
        <p role="alert" className="mb-2 flex items-center gap-2 text-sm font-semibold text-coral-700">
          <AlertCircle className="size-4" aria-hidden="true" /> {error}
        </p>
      )}
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="min-w-0 flex-1">
          <span className="sr-only">Write a message</span>
          <textarea
            ref={ref}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={access.mode === "PRE_BOOKING" ? `Ask ${firstName(c.otherUser.displayName)} a question…` : "Write a message…"}
            className="input max-h-40 resize-none py-2.5 leading-normal"
            aria-describedby="composer-hint"
          />
        </label>
        <button type="submit" className="btn-primary size-11 shrink-0 p-0" disabled={!text.trim() || tooLong} aria-label="Send message">
          <SendHorizontal className="size-5" aria-hidden="true" />
        </button>
      </form>
      <p id="composer-hint" className={`mt-1.5 flex justify-between text-xs ${tooLong ? "font-bold text-coral-700" : "text-ink-soft"}`}>
        <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line</span>
        {text.length > MAX_LENGTH - 200 && <span>{text.length}/{MAX_LENGTH}</span>}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

export function ChatPanel({
  conversationId,
  myId,
  onBack,
  onShowDetails,
}: {
  conversationId: string;
  myId: string;
  onBack: () => void;
  onShowDetails: () => void;
}) {
  const qc = useQueryClient();
  const [pending, setPending] = useState<Pending[]>([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);

  const detail = useQuery({
    queryKey: chatKeys.detail(conversationId),
    queryFn: () => api<{ conversation: ConversationDetail }>(`/conversations/${conversationId}`),
  });
  const history = useQuery({
    queryKey: chatKeys.messages(conversationId),
    queryFn: () => api<MessagesPage>(`/conversations/${conversationId}/messages?limit=30`),
    staleTime: Infinity, // live updates come from Socket.IO
    refetchOnMount: "always", // but always catch up when the chat is opened
  });
  const c = detail.data?.conversation;
  const messages = history.data?.messages ?? [];

  // Reset local state when switching conversations.
  useEffect(() => {
    setPending([]);
    setSendError(null);
    stickToBottom.current = true;
  }, [conversationId]);

  // Join the Socket.IO room (and re-join + catch up after reconnecting).
  useEffect(() => {
    const socket = getSocket();
    const join = () => {
      socket.emit("conversation:join", { conversationId });
      qc.invalidateQueries({ queryKey: chatKeys.messages(conversationId) });
      qc.invalidateQueries({ queryKey: chatKeys.detail(conversationId) });
    };
    if (socket.connected) socket.emit("conversation:join", { conversationId });
    socket.on("connect", join);
    return () => {
      socket.off("connect", join);
      if (socket.connected) socket.emit("conversation:leave", { conversationId });
    };
  }, [conversationId, qc]);

  // Mark as read when there is a newer message from the other person.
  const lastFromOther = useMemo(() => [...messages].reverse().find((m) => m.senderId !== myId), [messages, myId]);
  const myLastReadAt = c?.myLastReadAt ?? null;
  useEffect(() => {
    if (!lastFromOther || !c) return;
    if (myLastReadAt && new Date(lastFromOther.createdAt) <= new Date(myLastReadAt)) return;
    const markRead = () => {
      if (document.visibilityState !== "visible") return;
      api(`/conversations/${conversationId}/read`, { method: "PATCH" })
        .then(() => {
          qc.invalidateQueries({ queryKey: chatKeys.list });
          qc.invalidateQueries({ queryKey: chatKeys.unread });
          qc.invalidateQueries({ queryKey: chatKeys.detail(conversationId) });
        })
        .catch(() => {});
    };
    markRead();
    document.addEventListener("visibilitychange", markRead);
    return () => document.removeEventListener("visibilitychange", markRead);
  }, [lastFromOther?.id, myLastReadAt, conversationId, qc, c]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll to the newest message when the user is already near the bottom.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending.length, conversationId, history.isSuccess, detail.isSuccess]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  const deliver = useCallback(
    async (content: string, clientMessageId: string) => {
      setPending((p) => p.map((m) => (m.clientMessageId === clientMessageId ? { ...m, status: "sending" } : m)));
      try {
        let result: SendResult;
        const socket = getSocket();
        if (socket.connected) {
          const ack = await emitWithAck<SendResult>("message:send", { conversationId, content, clientMessageId });
          if (!ack.ok) throw new ApiError(400, ack.error.code, ack.error.message, ack.error.details);
          result = ack.data;
        } else {
          result = await api<SendResult>(`/conversations/${conversationId}/messages`, {
            method: "POST",
            body: { content, clientMessageId },
          });
        }
        upsertMessage(qc, result.message);
        setPending((p) => p.filter((m) => m.clientMessageId !== clientMessageId));
        // Show the new quota straight away.
        qc.setQueryData<{ conversation: ConversationDetail }>(chatKeys.detail(conversationId), (d) =>
          d ? { conversation: { ...d.conversation, access: result.access } } : d,
        );
        qc.invalidateQueries({ queryKey: chatKeys.list });
      } catch (err) {
        if (err instanceof ApiError && PERMANENT_ERRORS.has(err.code)) {
          setPending((p) => p.filter((m) => m.clientMessageId !== clientMessageId));
          setSendError(errorMessage(err));
          qc.invalidateQueries({ queryKey: chatKeys.detail(conversationId) });
        } else {
          setPending((p) => p.map((m) => (m.clientMessageId === clientMessageId ? { ...m, status: "failed" } : m)));
        }
      }
    },
    [conversationId, qc],
  );

  function send(content: string) {
    setSendError(null);
    stickToBottom.current = true;
    const clientMessageId = newClientMessageId();
    setPending((p) => [...p, { clientMessageId, content, status: "sending", createdAt: new Date().toISOString() }]);
    void deliver(content, clientMessageId);
  }

  async function loadOlder() {
    const oldest = messages[0];
    if (!oldest) return;
    setLoadingOlder(true);
    stickToBottom.current = false;
    try {
      const older = await api<MessagesPage>(
        `/conversations/${conversationId}/messages?limit=30&before=${encodeURIComponent(oldest.createdAt)}`,
      );
      qc.setQueryData<MessagesPage>(chatKeys.messages(conversationId), (page) =>
        page ? { hasMore: older.hasMore, messages: [...older.messages, ...page.messages] } : page,
      );
    } finally {
      setLoadingOlder(false);
    }
  }

  if (detail.isLoading || history.isLoading) {
    return <div className="flex h-full items-center justify-center"><Spinner label="Loading chat" /></div>;
  }
  if (detail.isError || history.isError || !c) {
    return (
      <div className="flex h-full flex-col p-4">
        <button type="button" className="btn-ghost self-start lg:hidden" onClick={onBack}><ArrowLeft className="size-4" /> Inbox</button>
        <div className="m-auto w-full max-w-md">
          <ErrorState message={errorMessage(detail.error ?? history.error)} onRetry={() => { detail.refetch(); history.refetch(); }} />
        </div>
      </div>
    );
  }

  const myLastSent = [...messages].reverse().find((m) => m.senderId === myId && m.type === "TEXT");
  const seen = myLastSent && c.otherLastReadAt && new Date(c.otherLastReadAt) >= new Date(myLastSent.createdAt);
  const pendingClientIds = new Set(messages.map((m) => m.clientMessageId).filter(Boolean));
  const visiblePending = pending.filter((p) => !pendingClientIds.has(p.clientMessageId));

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-line bg-white px-3 py-2.5 sm:px-4">
        <button type="button" className="btn-ghost -ml-1 px-2 lg:hidden" onClick={onBack} aria-label="Back to inbox">
          <ArrowLeft className="size-5" />
        </button>
        <Avatar name={c.otherUser.displayName} src={c.otherUser.avatarUrl} size={42} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-heading text-lg font-extrabold">
            {c.otherUser.guideSlug ? (
              <Link to={`/guides/${c.otherUser.guideSlug}`} className="hover:underline">{c.otherUser.displayName}</Link>
            ) : (
              c.otherUser.displayName
            )}
          </h2>
          <p className="truncate text-xs text-ink-soft">
            {c.access.viewerRole === "CUSTOMER" ? `Guide · ${c.guide?.city ?? ""}` : "Traveler"}
          </p>
        </div>
        <StatusBadge status={conversationBadge(c)} />
        <button type="button" className="btn-ghost px-2 xl:hidden" onClick={onShowDetails} aria-label="Show trip details">
          <Info className="size-5" />
        </button>
      </div>

      <StatusBanner c={c} />

      {/* Messages */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="min-h-0 flex-1 overflow-y-auto bg-cream px-3 py-4 sm:px-6"
        role="log"
        aria-live="polite"
        aria-label={`Conversation with ${c.otherUser.displayName}`}
      >
        {history.data?.hasMore && (
          <div className="mb-4 flex justify-center">
            <button type="button" className="btn-secondary min-h-9 text-sm" onClick={loadOlder} disabled={loadingOlder}>
              {loadingOlder ? "Loading…" : "Load earlier messages"}
            </button>
          </div>
        )}

        {messages.length === 0 && visiblePending.length === 0 && (
          <div className="mx-auto mt-10 max-w-sm text-center text-ink-soft">
            <p className="font-heading text-lg font-extrabold text-ink">Say hello to {firstName(c.otherUser.displayName)}!</p>
            <p className="mt-1 text-sm">
              {c.access.mode === "PRE_BOOKING"
                ? "Ask about dates, routes and what's included. Ready to plan your trip together? Book to unlock full chat."
                : "Coordinate meeting points, times and plans here."}
            </p>
          </div>
        )}

        <ol className="flex flex-col gap-1.5">
          {messages.map((m, i) => {
            const prev = messages[i - 1];
            const newDay = !prev || new Date(prev.createdAt).toDateString() !== new Date(m.createdAt).toDateString();
            const mine = m.senderId === myId;
            const groupedWithPrev = prev && prev.senderId === m.senderId && prev.type === m.type && !newDay;
            return (
              <Fragment key={m.id}>
                {newDay && (
                  <li className="my-3 flex justify-center" aria-hidden="false">
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-ink-soft ring-1 ring-line">{formatDaySeparator(m.createdAt)}</span>
                  </li>
                )}
                {m.type === "SYSTEM" ? (
                  <li className="my-2 flex justify-center">
                    <p className="max-w-md rounded-2xl bg-sun-100 px-4 py-2 text-center text-sm font-semibold text-sun-900">
                      {m.content}
                      <time className="ml-2 text-xs font-normal opacity-70" dateTime={m.createdAt}>{formatTime(m.createdAt)}</time>
                    </p>
                  </li>
                ) : (
                  <li className={`flex flex-col ${mine ? "items-end" : "items-start"} ${groupedWithPrev ? "" : "mt-2"}`}>
                    <span className="sr-only">{mine ? "You" : c.otherUser.displayName}:</span>
                    <p
                      className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed sm:max-w-[70%] ${
                        mine ? "rounded-br-md bg-sun-200 text-ink" : "rounded-bl-md bg-white text-ink ring-1 ring-line"
                      }`}
                    >
                      {m.content}
                    </p>
                    <span className="mt-0.5 flex items-center gap-1 px-1 text-[11px] text-ink-soft">
                      <time dateTime={m.createdAt}>{formatTime(m.createdAt)}</time>
                      {mine && m.id === myLastSent?.id && (
                        seen ? (
                          <span className="inline-flex items-center gap-0.5 text-sky-700"><CheckCheck className="size-3.5" aria-hidden="true" /> Read</span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5"><Check className="size-3.5" aria-hidden="true" /> Sent</span>
                        )
                      )}
                    </span>
                  </li>
                )}
              </Fragment>
            );
          })}

          {visiblePending.map((p) => (
            <li key={p.clientMessageId} className="mt-2 flex flex-col items-end">
              <p className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md px-4 py-2.5 text-[15px] leading-relaxed sm:max-w-[70%] ${p.status === "failed" ? "bg-coral-100 text-ink ring-1 ring-coral-200" : "bg-sun-100 text-ink/70"}`}>
                {p.content}
              </p>
              {p.status === "sending" ? (
                <span className="mt-0.5 flex items-center gap-1 px-1 text-[11px] text-ink-soft"><Clock className="size-3.5" aria-hidden="true" /> Sending…</span>
              ) : (
                <span className="mt-1 flex items-center gap-2 px-1 text-xs font-semibold text-coral-700">
                  <AlertCircle className="size-3.5" aria-hidden="true" /> Not sent
                  <button type="button" className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 underline hover:bg-coral-100" onClick={() => deliver(p.content, p.clientMessageId)}>
                    <RotateCw className="size-3.5" aria-hidden="true" /> Retry
                  </button>
                  <button type="button" className="min-h-8 rounded-lg px-2 underline hover:bg-coral-100" onClick={() => setPending((all) => all.filter((x) => x.clientMessageId !== p.clientMessageId))}>
                    Discard
                  </button>
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>

      <Composer c={c} onSend={send} error={sendError} />
    </div>
  );
}
