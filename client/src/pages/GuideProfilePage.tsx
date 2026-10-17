import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarCheck, Clock, Globe, Languages, MapPin, MessageCircle, Sparkles, Star, Users } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../hooks/useAuth";
import { firstName, formatIDR } from "../lib/format";
import type { GuideProfile } from "../lib/types";
import { Avatar, ErrorState, FormError, PageLoader, Rating, VerifiedBadge } from "../components/ui";

export default function GuideProfilePage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [chatError, setChatError] = useState<string | null>(null);

  const guide = useQuery({
    queryKey: ["guide", slug],
    queryFn: () => api<{ guide: GuideProfile }>(`/guides/${slug}`),
  });

  const startChat = useMutation({
    mutationFn: () => api<{ conversationId: string }>("/conversations", { method: "POST", body: { guideSlug: slug } }),
    onSuccess: ({ conversationId }) => navigate(`/messages/${conversationId}`),
    onError: (err) => setChatError(errorMessage(err)),
  });

  if (guide.isLoading) return <PageLoader />;
  if (guide.isError) {
    return (
      <div className="container-page py-16">
        <ErrorState message={errorMessage(guide.error)} onRetry={() => guide.refetch()} />
      </div>
    );
  }

  const g = guide.data!.guide;
  const years = new Date().getFullYear() - g.guidingSince;
  const isOwnProfile = user?.id === g.userId;
  const isGuideViewer = user?.role === "GUIDE";

  function onMessage() {
    if (!user) return navigate(`/login?next=${encodeURIComponent(`/guides/${slug}`)}`);
    setChatError(null);
    startChat.mutate();
  }
  function onBook() {
    if (!user) return navigate(`/login?next=${encodeURIComponent(`/book/${slug}`)}`);
    navigate(`/book/${slug}`);
  }

  return (
    <div className="pb-10">
      {/* Cover */}
      <div className="h-36 bg-sun-200 sm:h-48" aria-hidden="true">
        <div className="container-page flex h-full items-end justify-end gap-3 pb-4 text-sun-800/40">
          <Sparkles className="size-16" />
        </div>
      </div>

      <div className="container-page grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          {/* Header */}
          <div className="-mt-14 flex flex-col gap-4 sm:-mt-16 sm:flex-row sm:items-end">
            <div className="rounded-full bg-cream p-1.5">
              <Avatar name={g.displayName} src={g.avatarUrl} size={120} />
            </div>
            <div className="min-w-0 pb-1">
              <h1 className="flex flex-wrap items-center gap-2 text-3xl font-black tracking-tight sm:text-4xl">
                {g.displayName} {g.isVerified && <VerifiedBadge />}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-soft">
                <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden="true" /> {g.city}, {g.province}</span>
                <Rating value={g.ratingAvg} count={g.ratingCount} size="md" />
              </p>
            </div>
          </div>

          <p className="mt-6 text-xl font-semibold leading-snug">{g.headline}</p>

          <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { Icon: Clock, label: "Guiding since", value: `${g.guidingSince} (${years}+ yrs)` },
              { Icon: CalendarCheck, label: "Trips completed", value: String(g.completedTrips) },
              { Icon: Users, label: "Group size", value: `Up to ${g.maxGroupSize}` },
              { Icon: Languages, label: "Languages", value: `${g.languages.length}` },
            ].map(({ Icon, label, value }) => (
              <div key={label} className="card p-4">
                <dt className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-ink-soft">
                  <Icon className="size-4 text-sun-600" aria-hidden="true" /> {label}
                </dt>
                <dd className="mt-1 font-heading text-lg font-extrabold">{value}</dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby="about" className="mt-10">
            <h2 id="about" className="text-2xl font-black">About {firstName(g.displayName)}</h2>
            <p className="mt-3 whitespace-pre-line text-[17px] leading-relaxed text-ink-soft">{g.bio}</p>
            <div className="mt-5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Globe className="size-4 text-ink-soft" aria-hidden="true" />
                <span className="sr-only">Languages:</span>
                {g.languages.map((l) => <span key={l} className="chip bg-sky-50 text-sky-800">{l}</span>)}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Star className="size-4 text-ink-soft" aria-hidden="true" />
                <span className="sr-only">Specialties:</span>
                {g.specialties.map((s) => <span key={s} className="chip bg-sun-50 text-sun-800">{s}</span>)}
              </div>
            </div>
          </section>

          {g.packages.length > 0 && (
            <section aria-labelledby="tours" className="mt-10">
              <h2 id="tours" className="text-2xl font-black">Tours by {firstName(g.displayName)}</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {g.packages.map((p) => (
                  <article key={p.id} className="card flex flex-col gap-2 p-5">
                    <h3 className="text-lg font-extrabold">{p.title}</h3>
                    <p className="text-[15px] leading-relaxed text-ink-soft">{p.description}</p>
                    <p className="mt-auto flex items-center justify-between pt-3 text-sm font-semibold">
                      <span className="inline-flex items-center gap-1 text-ink-soft"><Clock className="size-4" aria-hidden="true" /> {p.durationHours} hours</span>
                      <span className="font-heading text-base font-extrabold">{formatIDR(p.price)}</span>
                    </p>
                  </article>
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="reviews" className="mt-10">
            <h2 id="reviews" className="flex items-center gap-3 text-2xl font-black">
              Reviews <Rating value={g.ratingAvg} count={g.ratingCount} size="md" />
            </h2>
            {g.reviews.length === 0 ? (
              <p className="mt-3 text-ink-soft">No reviews yet.</p>
            ) : (
              <ul className="mt-4 flex flex-col gap-4">
                {g.reviews.map((r) => (
                  <li key={r.id} className="card flex gap-4 p-5">
                    <Avatar name={r.authorName} src={r.authorAvatarUrl} size={40} />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 font-bold">
                        {r.authorName}
                        <span className="inline-flex" aria-label={`${r.rating} out of 5`}>
                          {Array.from({ length: 5 }, (_, i) => (
                            <Star key={i} aria-hidden="true" className={`size-4 ${i < r.rating ? "fill-sun-500 text-sun-500" : "text-line"}`} />
                          ))}
                        </span>
                      </p>
                      <p className="text-xs text-ink-soft">
                        {new Date(r.createdAt).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
                      </p>
                      <p className="mt-2 leading-relaxed">{r.comment}</p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Booking card */}
        <aside className="lg:pt-8">
          <div className="card sticky top-24 flex flex-col gap-4 p-6 shadow-[0_18px_40px_rgba(127,52,15,0.08)]">
            <p>
              <span className="font-heading text-3xl font-black">{formatIDR(g.pricePerDay)}</span>
              <span className="text-ink-soft"> / day</span>
            </p>
            <p className="text-sm text-ink-soft">For your whole group of up to {g.maxGroupSize} travelers.</p>

            {isOwnProfile ? (
              <Link to="/bookings" className="btn-secondary">Go to your booking requests</Link>
            ) : isGuideViewer ? (
              <p className="rounded-xl bg-sun-50 p-3 text-sm font-semibold text-sun-800">Log in as a traveler to message or book this guide.</p>
            ) : (
              <>
                <button type="button" className="btn-primary w-full" onClick={onBook}>
                  <CalendarCheck className="size-5" aria-hidden="true" /> Request a booking
                </button>
                <button type="button" className="btn-secondary w-full" onClick={onMessage} disabled={startChat.isPending}>
                  <MessageCircle className="size-5" aria-hidden="true" />
                  {startChat.isPending ? "Opening chat…" : `Message ${firstName(g.displayName)}`}
                </button>
                <FormError message={chatError} />
                <p className="rounded-xl bg-lemon-100 p-3 text-sm leading-relaxed text-lemon-800">
                  <strong>Pre-booking chat:</strong> up to 10 messages each before booking. Full chat unlocks once{" "}
                  {firstName(g.displayName)} confirms your booking.
                </p>
              </>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
