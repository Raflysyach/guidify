import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bookmark } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useAuth } from "../hooks/useAuth";
import type { Itinerary, ItineraryDay } from "../lib/types";
import { FormError } from "./ui";

/** "Save to My itineraries" box shown under the Trip planner result. */
export function SaveItineraryCard({
  city,
  cityLabel,
  interests,
  plan,
}: {
  city: string;
  cityLabel: string;
  interests: string[];
  plan: ItineraryDay[];
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const defaultTitle = `${plan.length}-day trip to ${cityLabel}`;
  const [title, setTitle] = useState(defaultTitle);
  const [error, setError] = useState<string | null>(null);

  // Suggest a fresh title whenever the destination or number of days changes.
  useEffect(() => setTitle(defaultTitle), [defaultTitle]);

  const save = useMutation({
    mutationFn: () =>
      api<{ itinerary: Itinerary }>("/itineraries", { method: "POST", body: { title, city, interests, plan } }),
    onSuccess: ({ itinerary }) => {
      qc.invalidateQueries({ queryKey: ["itineraries"] });
      navigate(`/itineraries/${itinerary.id}`);
    },
    onError: (err) => setError(errorMessage(err)),
  });

  if (user?.role === "GUIDE") return null;

  if (!user) {
    return (
      <div className="card flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-semibold">Like this plan? Log in to save it to My itineraries.</p>
        <Link to="/login?next=/planner" className="btn-secondary shrink-0">
          <Bookmark className="size-4" aria-hidden="true" /> Log in to save
        </Link>
      </div>
    );
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    save.mutate();
  }

  return (
    <form onSubmit={onSubmit} className="card flex flex-col gap-3 p-6">
      <label>
        <span className="label">Save this plan as</span>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input className="input" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
          <button type="submit" className="btn-primary shrink-0" disabled={save.isPending}>
            <Bookmark className="size-4" aria-hidden="true" /> {save.isPending ? "Saving…" : "Save itinerary"}
          </button>
        </div>
      </label>
      <FormError message={error} />
      <p className="text-sm text-ink-soft">You can edit the activities later and share the plan with your guide when you book.</p>
    </form>
  );
}