import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, CalendarX, MapPin, MessageCircle, NotebookPen, Star, Users } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../hooks/useAuth";
import { formatIDR, formatRange } from "../lib/format";
import type { BookingStatus, BookingView } from "../lib/types";
import { Avatar, EmptyState, ErrorState, FormError, PageLoader, StatusBadge } from "../components/ui";

const tabs: { key: string; label: string; statuses: BookingStatus[] | null }[] = [
  { key: "all", label: "All", statuses: null },
  { key: "pending", label: "Pending", statuses: ["PENDING"] },
  { key: "confirmed", label: "Confirmed", statuses: ["CONFIRMED"] },
  { key: "completed", label: "Completed", statuses: ["COMPLETED"] },
  { key: "closed", label: "Cancelled & declined", statuses: ["CANCELLED", "REJECTED"] },
];

type Action = "accept" | "reject" | "cancel" | "complete";

function ReviewForm({ booking }: { booking: BookingView }) {
  const qc = useQueryClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = useMutation({
    mutationFn: () => api(`/bookings/${booking.id}/review`, { method: "POST", body: { rating, comment } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bookings"] }),
    onError: (err) => setError(errorMessage(err)),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    submit.mutate();
  }

  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3 rounded-2xl bg-sun-50 p-4">
      <fieldset>
        <legend className="label">Rate your trip with {booking.guide.displayName}</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer p-1">
              <input type="radio" name={`rating-${booking.id}`} value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
              <Star aria-hidden="true" className={`size-7 ${n <= rating ? "fill-sun-500 text-sun-500" : "text-sun-200"}`} />
              <span className="sr-only">{n} star{n > 1 ? "s" : ""}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        <span className="label">Your review</span>
        <textarea className="input min-h-20 py-2" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} />
      </label>
      <FormError message={error} />
      <button type="submit" className="btn-primary self-start" disabled={submit.isPending}>
        {submit.isPending ? "Posting…" : "Post review"}
      </button>
    </form>
  );
}

function BookingCard({ booking, viewerRole }: { booking: BookingView; viewerRole: "GUIDE" | "CUSTOMER" }) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const act = useMutation({
    mutationFn: (action: Action) => api(`/bookings/${booking.id}/${action}`, { method: "POST" }),
    onSuccess: () => {
      setConfirmCancel(false);
      qc.invalidateQueries({ queryKey: ["bookings"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      if (booking.conversationId) qc.invalidateQueries({ queryKey: ["conversation", booking.conversationId] });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const other = viewerRole === "GUIDE" ? booking.customer : booking.guide;
  const isGuide = viewerRole === "GUIDE";
  const canCancel = booking.status === "PENDING" || booking.status === "CONFIRMED";
  const tripStarted = booking.startDate <= new Date().toISOString().slice(0, 10);

  return (
    <article className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar name={other.displayName} src={other.avatarUrl} size={48} />
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">{isGuide ? "Traveler" : "Guide"}</p>
            <h3 className="font-heading text-lg font-extrabold">
              {!isGuide && booking.guide.slug ? (
                <Link to={`/guides/${booking.guide.slug}`} className="hover:underline">{other.displayName}</Link>
              ) : (
                other.displayName
              )}
            </h3>
          </div>
        </div>
        <StatusBadge status={booking.status} />
      </div>
      
      <dl className="mt-4 grid gap-2 text-[15px] sm:grid-cols-3">
        <div className="flex items-center gap-2"><CalendarDays className="size-4 text-sun-600" aria-hidden="true" /><dt className="sr-only">Dates</dt><dd>{formatRange(booking.startDate, booking.endDate)}</dd></div>
        <div className="flex items-center gap-2"><MapPin className="size-4 text-sun-600" aria-hidden="true" /><dt className="sr-only">Area</dt><dd>{booking.destination}</dd></div>
        <div className="flex items-center gap-2"><Users className="size-4 text-sun-600" aria-hidden="true" /><dt className="sr-only">Travelers</dt><dd>{booking.travelers} traveler{booking.travelers > 1 ? "s" : ""} · {formatIDR(booking.totalPrice)}</dd></div>
      </dl>
      {booking.itinerary && (
        <Link
          to={`/itineraries/${booking.itinerary.id}`}
          className="mt-3 flex items-center gap-2 rounded-xl bg-lemon-100 px-3 py-2.5 text-sm font-semibold text-lemon-800 hover:underline"
        >
          <NotebookPen className="size-4 shrink-0" aria-hidden="true" />
          Itinerary: {booking.itinerary.title} ({booking.itinerary.days} {booking.itinerary.days === 1 ? "day" : "days"})
        </Link>
      )}
      {booking.notes && <p className="mt-3 rounded-xl bg-cream p-3 text-sm text-ink-soft ring-1 ring-line">“{booking.notes}”</p>}

      <div className="mt-5 flex flex-wrap gap-2 empty:hidden">
        {booking.conversationId && (
          <Link to={`/messages/${booking.conversationId}`} className="btn-secondary">
            <MessageCircle className="size-4" aria-hidden="true" /> Open chat
          </Link>
        )}
        {isGuide && booking.status === "PENDING" && (
          <>
            <button type="button" className="btn-primary" disabled={act.isPending} onClick={() => act.mutate("accept")}>Accept booking</button>
            <button type="button" className="btn-danger" disabled={act.isPending} onClick={() => act.mutate("reject")}>Decline</button>
          </>
        )}
        {isGuide && booking.status === "CONFIRMED" && tripStarted && (
          <button type="button" className="btn-primary" disabled={act.isPending} onClick={() => act.mutate("complete")}>Mark trip completed</button>
        )}
        {canCancel && !confirmCancel && (
          <button type="button" className="btn-ghost" onClick={() => setConfirmCancel(true)}>Cancel booking</button>
        )}
        {canCancel && confirmCancel && (
          <span className="flex flex-wrap items-center gap-2 rounded-xl bg-coral-100 px-3 py-1.5 text-sm font-semibold text-coral-700">
            Cancel this booking? Chat will become read-only.
            <button type="button" className="btn-danger min-h-9 px-3" disabled={act.isPending} onClick={() => act.mutate("cancel")}>Yes, cancel</button>
            <button type="button" className="btn-ghost min-h-9" onClick={() => setConfirmCancel(false)}>Keep it</button>
          </span>
        )}
      </div>
      {error && <div className="mt-3"><FormError message={error} /></div>}

      {!isGuide && booking.status === "COMPLETED" && !booking.review && <ReviewForm booking={booking} />}
      {!isGuide && booking.review && (
        <p className="mt-4 text-sm font-semibold text-ink-soft">You rated this trip {booking.review.rating}/5. Thank you!</p>
      )}
    </article>
  );
}

export default function BookingsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState("all");
  const bookings = useQuery({ queryKey: ["bookings"], queryFn: () => api<{ bookings: BookingView[] }>("/bookings") });

  if (bookings.isLoading) return <PageLoader />;
  const isGuide = user?.role === "GUIDE";
  const active = tabs.find((t) => t.key === tab)!;
  const list = (bookings.data?.bookings ?? []).filter((b) => !active.statuses || active.statuses.includes(b.status));
  const pendingCount = bookings.data?.bookings.filter((b) => b.status === "PENDING").length ?? 0;

  return (
    <div className="container-page max-w-4xl py-10">
      <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{isGuide ? "Booking requests" : "My trips"}</h1>
      <p className="mt-2 text-ink-soft">
        {isGuide
          ? pendingCount > 0
            ? `You have ${pendingCount} request${pendingCount > 1 ? "s" : ""} waiting for your answer.`
            : "Accepting a booking unlocks full chat with that traveler."
          : "Full chat with your guide unlocks as soon as they confirm."}
      </p>

      <div role="tablist" aria-label="Filter bookings" className="mt-6 flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`chip min-h-10 shrink-0 cursor-pointer px-4 text-sm ${tab === t.key ? "bg-ink text-white" : "bg-white text-ink-soft ring-1 ring-line hover:bg-sun-50"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6 flex flex-col gap-4">
        {bookings.isError ? (
          <ErrorState message={errorMessage(bookings.error)} onRetry={() => bookings.refetch()} />
        ) : list.length === 0 ? (
          <div className="card">
            <EmptyState icon={<CalendarX className="size-7" />} title="Nothing here yet">
              {isGuide ? "New booking requests will show up here." : <>Find a guide and send your first booking request. <Link className="font-bold text-sun-800 underline" to="/guides">Browse guides</Link></>}
            </EmptyState>
          </div>
        ) : (
          list.map((b) => <BookingCard key={b.id} booking={b} viewerRole={isGuide ? "GUIDE" : "CUSTOMER"} />)
        )}
      </div>
    </div>
  );
}
