import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CalendarDays, Coffee, MapPin, NotebookPen, Pencil, Plus, Sunrise, Sunset, Trash2 } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import type { Itinerary, ItineraryDay } from "../lib/types";
import { EmptyState, ErrorState, FormError, PageLoader } from "../components/ui";

const slotIcons: Record<string, typeof Sunrise> = { Morning: Sunrise, Afternoon: Coffee, Evening: Sunset };

const formatSaved = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/* ------------------------------------------------------------------ */
/* List: /itineraries                                                  */
/* ------------------------------------------------------------------ */

export function ItinerariesPage() {
  const list = useQuery({
    queryKey: ["itineraries"],
    queryFn: () => api<{ itineraries: Itinerary[] }>("/itineraries"),
  });

  if (list.isLoading) return <PageLoader />;

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">My itineraries</h1>
          <p className="mt-2 text-ink-soft">Your saved trip plans. Share one with a guide when you request a booking.</p>
        </div>
        <Link to="/planner" className="btn-primary">
          <Plus className="size-4" aria-hidden="true" /> New plan
        </Link>
      </div>

      <div className="mt-8">
        {list.isError ? (
          <ErrorState message={errorMessage(list.error)} onRetry={() => list.refetch()} />
        ) : list.data!.itineraries.length === 0 ? (
          <div className="card">
            <EmptyState icon={<NotebookPen className="size-7" />} title="No saved plans yet">
              Create a day-by-day plan in the{" "}
              <Link to="/planner" className="font-bold text-sun-800 underline">Trip planner</Link> and save it here.
            </EmptyState>
          </div>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {list.data!.itineraries.map((it) => (
              <li key={it.id}>
                <Link
                  to={`/itineraries/${it.id}`}
                  className="card flex h-full flex-col gap-4 p-5 transition-shadow hover:shadow-[0_12px_32px_rgba(127,52,15,0.10)]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-heading text-lg font-extrabold leading-snug">{it.title}</h2>
                    <span className="chip shrink-0 bg-lemon-100 text-lemon-800">
                      {it.days} {it.days === 1 ? "day" : "days"}
                    </span>
                  </div>
                  <p className="flex items-center gap-1.5 text-sm text-ink-soft">
                    <MapPin className="size-4" aria-hidden="true" /> {it.city}
                  </p>
                  <p className="line-clamp-2 text-sm text-ink-soft">
                    {it.plan.flatMap((d) => d.slots.map((s) => s.title)).slice(0, 4).join(" · ")}
                  </p>
                  {it.interests.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {it.interests.map((i) => (
                        <span key={i} className="chip bg-sun-50 capitalize text-sun-800">{i}</span>
                      ))}
                    </div>
                  )}
                  <p className="mt-auto flex items-center justify-between border-t border-line pt-3 text-xs text-ink-soft">
                    Saved {formatSaved(it.updatedAt)}
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Detail + edit: /itineraries/:id                                     */
/* ------------------------------------------------------------------ */

function EditForm({ itinerary, onDone }: { itinerary: Itinerary; onDone: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState(itinerary.title);
  const [plan, setPlan] = useState<ItineraryDay[]>(itinerary.plan);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      api<{ itinerary: Itinerary }>(`/itineraries/${itinerary.id}`, {
        method: "PUT",
        body: { title, city: itinerary.city, interests: itinerary.interests, plan },
      }),
    onSuccess: ({ itinerary: updated }) => {
      qc.setQueryData(["itinerary", itinerary.id], { itinerary: updated, canEdit: true });
      qc.invalidateQueries({ queryKey: ["itineraries"] });
      onDone();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const updateSlot = (dayIndex: number, slotIndex: number, field: "title" | "detail", value: string) =>
    setPlan((days) =>
      days.map((d, di) =>
        di !== dayIndex ? d : { ...d, slots: d.slots.map((s, si) => (si !== slotIndex ? s : { ...s, [field]: value })) },
      ),
    );

  const removeDay = (dayIndex: number) =>
    setPlan((days) => days.filter((_, i) => i !== dayIndex).map((d, i) => ({ ...d, day: i + 1 })));

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    save.mutate();
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-5">
      <label className="card p-5">
        <span className="label">Title</span>
        <input className="input" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
      </label>

      {plan.map((day, di) => (
        <fieldset key={day.day} className="card p-5">
          <div className="flex items-center justify-between">
            <legend className="font-heading text-xl font-black">Day {day.day}</legend>
            {plan.length > 1 && (
              <button type="button" className="btn-ghost min-h-9 text-sm" onClick={() => removeDay(di)}>
                Remove day
              </button>
            )}
          </div>
          <div className="mt-3 flex flex-col gap-4">
            {day.slots.map((slot, si) => (
              <div key={si} className="grid gap-2 sm:grid-cols-[110px_1fr]">
                <span className="pt-2.5 text-sm font-bold text-ink-soft">{slot.slot}</span>
                <div className="flex flex-col gap-2">
                  <input
                    className="input"
                    aria-label={`Day ${day.day} ${slot.slot} activity`}
                    value={slot.title}
                    maxLength={120}
                    onChange={(e) => updateSlot(di, si, "title", e.target.value)}
                  />
                  <textarea
                    className="input min-h-16 py-2 text-sm"
                    aria-label={`Day ${day.day} ${slot.slot} notes`}
                    value={slot.detail}
                    maxLength={300}
                    onChange={(e) => updateSlot(di, si, "detail", e.target.value)}
                  />
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      ))}

      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save changes"}
        </button>
        <button type="button" className="btn-secondary" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

export function ItineraryDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const query = useQuery({
    queryKey: ["itinerary", id],
    queryFn: () => api<{ itinerary: Itinerary; canEdit: boolean }>(`/itineraries/${id}`),
  });

  const remove = useMutation({
    mutationFn: () => api(`/itineraries/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["itineraries"] });
      navigate("/itineraries");
    },
  });

  if (query.isLoading) return <PageLoader />;
  if (query.isError) {
    return (
      <div className="container-page py-16">
        <ErrorState message={errorMessage(query.error)} />
      </div>
    );
  }

  const { itinerary: it, canEdit } = query.data!;

  return (
    <div className="container-page max-w-3xl py-10">
      {canEdit && (
        <Link to="/itineraries" className="btn-ghost -ml-3">
          <ArrowLeft className="size-4" aria-hidden="true" /> My itineraries
        </Link>
      )}

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{it.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-soft">
            <span className="inline-flex items-center gap-1"><MapPin className="size-4" aria-hidden="true" /> {it.city}</span>
            <span className="inline-flex items-center gap-1"><CalendarDays className="size-4" aria-hidden="true" /> {it.days} {it.days === 1 ? "day" : "days"}</span>
          </p>
        </div>
        {canEdit && !editing && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={() => setEditing(true)}>
              <Pencil className="size-4" aria-hidden="true" /> Edit
            </button>
            {!confirmDelete ? (
              <button type="button" className="btn-danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="size-4" aria-hidden="true" /> Delete
              </button>
            ) : (
              <span className="flex flex-wrap items-center gap-2 rounded-xl bg-coral-100 px-3 py-1.5 text-sm font-semibold text-coral-700">
                Delete this plan?
                <button type="button" className="btn-danger min-h-9 px-3" disabled={remove.isPending} onClick={() => remove.mutate()}>Yes, delete</button>
                <button type="button" className="btn-ghost min-h-9" onClick={() => setConfirmDelete(false)}>Keep</button>
              </span>
            )}
          </div>
        )}
      </div>

      {!canEdit && (
        <p className="mt-4 rounded-2xl bg-sky-50 p-3 text-sm text-sky-900">
          This plan was shared with you through a booking. Only the traveler can edit it.
        </p>
      )}

      {editing ? (
        <EditForm itinerary={it} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="mt-6 flex flex-col gap-5">
            {it.plan.map((day) => (
              <section key={day.day} className="card p-6" aria-label={`Day ${day.day}`}>
                <h2 className="font-heading text-xl font-black">Day {day.day}</h2>
                <ol className="mt-4 flex flex-col gap-4">
                  {day.slots.map((slot, i) => {
                    const Icon = slotIcons[slot.slot] ?? Sunrise;
                    return (
                      <li key={i} className="flex gap-4">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sun-100 text-sun-700">
                          <Icon className="size-5" aria-hidden="true" />
                        </span>
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">{slot.slot}</p>
                          <p className="font-bold">{slot.title}</p>
                          {slot.detail && <p className="text-sm text-ink-soft">{slot.detail}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>

          {canEdit && (
            <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-3xl bg-sun-500 p-6 sm:flex-row sm:items-center">
              <p className="font-heading text-lg font-black">Ready to make it real with a local?</p>
              <Link to={`/guides?q=${encodeURIComponent(it.city)}`} className="btn bg-ink text-white hover:bg-ink/85">
                Find guides in {it.city} <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}