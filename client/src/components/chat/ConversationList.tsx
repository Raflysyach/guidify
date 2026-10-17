import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { MessageCircle, Search } from "lucide-react";
import { formatListTime } from "../../lib/format";
import type { BookingStatus, ConversationListItem } from "../../lib/types";
import { Avatar, EmptyState, StatusBadge } from "../ui";

export function conversationBadge(c: { booking: { status: BookingStatus } | null }): BookingStatus | "PRE_BOOKING" {
  return c.booking ? c.booking.status : "PRE_BOOKING";
}

export function ConversationList({
  conversations,
  activeId,
  myId,
  isGuide,
}: {
  conversations: ConversationListItem[];
  activeId: string | undefined;
  myId: string;
  isGuide: boolean;
}) {
  const [search, setSearch] = useState("");
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) => c.otherUser.displayName.toLowerCase().includes(q) || c.booking?.destination.toLowerCase().includes(q),
    );
  }, [conversations, search]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-line p-4">
        <h1 className="font-heading text-2xl font-black">Messages</h1>
        <label className="relative mt-3 block">
          <span className="sr-only">Search conversations</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
          <input className="input pl-9" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
      </div>

      {conversations.length === 0 ? (
        <EmptyState icon={<MessageCircle className="size-7" />} title="No conversations yet">
          {isGuide ? (
            "When travelers message you, their chats appear here."
          ) : (
            <>
              Find a guide and tap “Message” to ask anything before you book.{" "}
              <Link to="/guides" className="font-bold text-sun-800 underline">Browse guides</Link>
            </>
          )}
        </EmptyState>
      ) : filtered.length === 0 ? (
        <p className="p-6 text-center text-sm text-ink-soft">No conversations match “{search}”.</p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto p-2" aria-label="Conversations">
          {filtered.map((c) => {
            const active = c.id === activeId;
            const last = c.lastMessage;
            const preview = last
              ? last.type === "SYSTEM"
                ? last.content
                : `${last.senderId === myId ? "You: " : ""}${last.content}`
              : "No messages yet. Say hello!";
            return (
              <li key={c.id}>
                <Link
                  to={`/messages/${c.id}`}
                  aria-current={active ? "page" : undefined}
                  className={`flex gap-3 rounded-2xl p-3 transition-colors ${active ? "bg-sun-100" : "hover:bg-sun-50"}`}
                >
                  <Avatar name={c.otherUser.displayName} src={c.otherUser.avatarUrl} size={48} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`truncate ${c.unreadCount > 0 ? "font-extrabold" : "font-bold"}`}>{c.otherUser.displayName}</span>
                      {last && <time className="shrink-0 text-xs text-ink-soft" dateTime={last.createdAt}>{formatListTime(last.createdAt)}</time>}
                    </div>
                    <p className={`truncate text-sm ${c.unreadCount > 0 ? "font-semibold text-ink" : "text-ink-soft"} ${last?.type === "SYSTEM" ? "italic" : ""}`}>
                      {preview}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <StatusBadge status={conversationBadge(c)} />
                      {c.unreadCount > 0 && (
                        <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-coral-400 px-1.5 text-xs font-bold text-ink">
                          {c.unreadCount}
                          <span className="sr-only"> unread</span>
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
