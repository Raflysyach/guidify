import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MessagesSquare } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../hooks/useAuth";
import { chatKeys } from "../hooks/useRealtime";
import type { ConversationDetail, ConversationListItem } from "../lib/types";
import { ConversationList } from "../components/chat/ConversationList";
import { ChatPanel } from "../components/chat/ChatPanel";
import { ChatDetails } from "../components/chat/ChatDetails";
import { EmptyState, ErrorState, Spinner } from "../components/ui";

/**
 * Inbox layout
 *  desktop (xl): list | chat | trip details
 *  laptop (lg):  list | chat   (details open as a drawer)
 *  phone:        list OR chat  (back button returns to the list; details as a drawer)
 */
export default function MessagesPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => setShowDetails(false), [conversationId]);
  useEffect(() => {
    if (!showDetails) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setShowDetails(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showDetails]);

  const list = useQuery({
    queryKey: chatKeys.list,
    queryFn: () => api<{ conversations: ConversationListItem[] }>("/conversations"),
  });
  const detail = useQuery({
    queryKey: chatKeys.detail(conversationId ?? ""),
    queryFn: () => api<{ conversation: ConversationDetail }>(`/conversations/${conversationId}`),
    enabled: !!conversationId,
  });

  if (!user) return null;
  const hasActive = !!conversationId;

  return (
    <div className="flex h-[calc(100dvh-4rem)] min-h-0 overflow-hidden bg-white">
      {/* Conversation list */}
      <aside
        aria-label="Inbox"
        className={`${hasActive ? "hidden lg:flex" : "flex"} w-full min-w-0 flex-col border-r border-line lg:w-[340px] lg:shrink-0`}
      >
        {list.isLoading ? (
          <div className="flex flex-1 items-center justify-center"><Spinner /></div>
        ) : list.isError ? (
          <div className="p-4"><ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} /></div>
        ) : (
          <ConversationList conversations={list.data!.conversations} activeId={conversationId} myId={user.id} isGuide={user.role === "GUIDE"} />
        )}
      </aside>

      {/* Active chat */}
      <section aria-label="Chat" className={`${hasActive ? "flex" : "hidden lg:flex"} min-w-0 flex-1 flex-col`}>
        {conversationId ? (
          <ChatPanel
            key={conversationId}
            conversationId={conversationId}
            myId={user.id}
            onBack={() => navigate("/messages")}
            onShowDetails={() => setShowDetails(true)}
          />
        ) : (
          <div className="m-auto">
            <EmptyState icon={<MessagesSquare className="size-7" />} title="Select a conversation">
              Pick a chat on the left to see your messages.
            </EmptyState>
          </div>
        )}
      </section>

      {/* Details: fixed column on wide screens */}
      {detail.data && (
        <aside aria-label="Trip details" className="hidden w-[320px] shrink-0 border-l border-line xl:block">
          <ChatDetails conversation={detail.data.conversation} />
        </aside>
      )}

      {/* Details: drawer on smaller screens */}
      {detail.data && showDetails && (
        <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true" aria-label="Trip details">
          <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Close details" onClick={() => setShowDetails(false)} />
          <div className="absolute inset-y-0 right-0 w-full max-w-sm bg-white shadow-2xl">
            <ChatDetails conversation={detail.data.conversation} onClose={() => setShowDetails(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
