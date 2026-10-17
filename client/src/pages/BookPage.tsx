import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Info } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../hooks/useAuth";
import { firstName, formatIDR, todayISO, tripDays } from "../lib/format";
import type { GuideProfile, Itinerary } from "../lib/types";
import { Avatar, ErrorState, FormError, PageLoader, Rating } from "../components/ui";

export default function BookPage() {
  const { slug = "" } = useParams();
  const [params] = useSearchParams();
  const conversationId = params.get("conversation") ?? undefined;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();

  const guide = useQuery({ queryKey: ["guide", slug], queryFn: () => api<{ guide: GuideProfile }>(`/guides/${slug}`) });

  const [startDate, setStartDate] = useState(params.get("date") ?? "");
  const [endDate, setEndDate] = useState(params.get("date") ?? "");
  const [travelers, setTravelers] = useState(params.get("travelers") ?? "2");
  const [destination, setDestination] = useState("");
  const [notes, setNotes] = useState("");
  const [itineraryId, setItineraryId] = useState("");
  const myItineraries = useQuery({
    queryKey: ["itineraries"],
    queryFn: () => api<{ itineraries: Itinerary[] }>("/itineraries"),
    enabled: user?.role === "CUSTOMER",
  });
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: (body: unknown) => api<{ conversationId: string }>("/bookings", { method: "POST", body }),
    onSuccess: ({ conversationId: id }) => {
      qc.invalidateQueries({ queryKey: ["bookings"] });
      qc.invalidateQueries({ queryKey: ["conversations"] });
      navigate(`/messages/${id}`);
    },
    onError: (err) => setError(errorMessage(err)),
  });

  if (guide.isLoading) return <PageLoader />;
  if (guide.isError) return <div className="container-page py-16"><ErrorState message={errorMessage(guide.error)} /></div>;
  const g = guide.data!.guide;

  if (user?.role !== "CUSTOMER") {
    return (
      <div className="container-page py-16">
        <ErrorState message="Only traveler accounts can request bookings." />
      </div>
    );
  }

  const days = startDate && endDate && endDate >= startDate ? tripDays(startDate, endDate) : 0;
  const maxTravelers = g.maxGroupSize;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!startDate || !endDate) return setError("Please choose your trip dates.");
    if (endDate < startDate) return setError("The end date must be on or after the start date.");
    create.mutate({
      guideSlug: slug,
      conversationId,
      destination: destination.trim() || `${g.city}, ${g.province}`,
      startDate,
      endDate,
      travelers: Number(travelers),
      notes: notes.trim() || undefined,
      itineraryId: itineraryId || undefined,
    });
  }

  return (
    <div className="container-page max-w-4xl py-10">
      <Link to={`/guides/${slug}`} className="btn-ghost -ml-3">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to profile
      </Link>
      <h1 className="mt-3 text-3xl font-black tracking-tight">Request a booking with {firstName(g.displayName)}</h1>

      <div className="mt-8 grid gap-8 md:grid-cols-[1fr_300px]">
        <form onSubmit={onSubmit} className="card flex flex-col gap-5 p-6" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="label">Start date</span>
              <input
                className="input"
                type="date"
                required
                min={todayISO()}
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (!endDate || endDate < e.target.value) setEndDate(e.target.value);
                }}
              />
            </label>
            <label>
              <span className="label">End date</span>
              <input className="input" type="date" required min={startDate || todayISO()} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="label">Travelers</span>
              <select className="input cursor-pointer" value={travelers} onChange={(e) => setTravelers(e.target.value)}>
                {Array.from({ length: maxTravelers }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <label>
              <span className="label">Area</span>
              <input className="input" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder={`${g.city}, ${g.province}`} />
            </label>
          </div>
          <label>
            <span className="label">Share a saved itinerary (optional)</span>
            <select className="input cursor-pointer" value={itineraryId} onChange={(e) => setItineraryId(e.target.value)}>
              <option value="">No itinerary</option>
              {myItineraries.data?.itineraries.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.title} ({it.days} {it.days === 1 ? "day" : "days"})
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-ink-soft">
              Your guide can view it (read-only). <Link to="/planner" className="font-bold text-sun-800 underline">Create a plan</Link>
            </span>
          </label>
          <label>
            <span className="label">Notes for your guide (optional)</span>
            <textarea className="input min-h-28 py-2.5" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Interests, pace, pickup area, dietary needs…" />
          </label>
          <FormError message={error} />
          <button type="submit" className="btn-primary" disabled={create.isPending}>
            {create.isPending ? "Sending request…" : "Send booking request"}
          </button>
          <p className="flex gap-2 text-sm text-ink-soft">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Your chat stays in pre-booking mode until {firstName(g.displayName)} confirms. No payment is taken in chat.
          </p>
        </form>

        <aside className="card flex h-fit flex-col gap-4 p-6">
          <div className="flex items-center gap-3">
            <Avatar name={g.displayName} src={g.avatarUrl} size={48} />
            <div>
              <p className="font-heading font-extrabold">{g.displayName}</p>
              <Rating value={g.ratingAvg} count={g.ratingCount} />
            </div>
          </div>
          <dl className="flex flex-col gap-2 border-t border-line pt-4 text-[15px]">
            <div className="flex justify-between"><dt className="text-ink-soft">Price per day</dt><dd className="font-bold">{formatIDR(g.pricePerDay)}</dd></div>
            <div className="flex justify-between"><dt className="text-ink-soft">Days</dt><dd className="font-bold">{days || "–"}</dd></div>
            <div className="flex justify-between border-t border-line pt-3 text-lg">
              <dt className="font-bold">Estimated total</dt>
              <dd className="font-heading font-black">{days ? formatIDR(days * g.pricePerDay) : "–"}</dd>
            </div>
          </dl>
          <p className="text-xs text-ink-soft">The final price is calculated by Guidify when you send the request.</p>
        </aside>
      </div>
    </div>
  );
}
