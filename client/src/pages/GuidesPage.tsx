import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Search, SearchX } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import type { GuideCard as Guide } from "../lib/types";
import { GuideCard } from "../components/GuideCard";
import { EmptyState, ErrorState } from "../components/ui";

const languages = ["English", "Indonesian", "Javanese", "Balinese", "Sundanese"];

export default function GuidesPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const language = params.get("language") ?? "";
  const sort = params.get("sort") ?? "rating";
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);

  const query = new URLSearchParams();
  if (q) query.set("q", q);
  if (language) query.set("language", language);
  query.set("sort", sort);

  const guides = useQuery({
    queryKey: ["guides", q, language, sort],
    queryFn: () => api<{ guides: Guide[] }>(`/guides?${query.toString()}`),
  });

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    update("q", text.trim());
  }

  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{q ? `Local guides for “${q}”` : "Find your local guide"}</h1>
      <p className="mt-2 text-ink-soft">Message any guide before you book. Full chat unlocks after they confirm.</p>

      <div className="mt-8 flex flex-col gap-3 md:flex-row md:items-end">
        <form role="search" onSubmit={onSubmit} className="flex flex-1 gap-2">
          <label className="flex-1">
            <span className="label">Destination or guide name</span>
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Ubud, Yogyakarta, Sari" />
          </label>
          <button type="submit" className="btn-primary self-end" aria-label="Search guides">
            <Search className="size-5" aria-hidden="true" />
            <span className="hidden sm:inline">Search</span>
          </button>
        </form>
        <div className="grid grid-cols-2 gap-3 md:w-96">
          <label>
            <span className="label">Language</span>
            <select className="input cursor-pointer" value={language} onChange={(e) => update("language", e.target.value)}>
              <option value="">Any language</option>
              {languages.map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
          <label>
            <span className="label">Sort by</span>
            <select className="input cursor-pointer" value={sort} onChange={(e) => update("sort", e.target.value)}>
              <option value="rating">Top rated</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
            </select>
          </label>
        </div>
      </div>

      <div className="mt-8">
        {guides.isLoading ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {Array.from({ length: 6 }, (_, i) => <div key={i} className="card h-64 animate-pulse bg-sun-50" />)}
          </div>
        ) : guides.isError ? (
          <ErrorState message={errorMessage(guides.error)} onRetry={() => guides.refetch()} />
        ) : guides.data!.guides.length === 0 ? (
          <div className="card">
            <EmptyState icon={<SearchX className="size-7" />} title="No guides found">
              Try another city such as Ubud, Yogyakarta or Labuan Bajo, or clear the language filter.
            </EmptyState>
          </div>
        ) : (
          <>
            <p className="mb-4 text-sm font-semibold text-ink-soft" aria-live="polite">
              {guides.data!.guides.length} guide{guides.data!.guides.length === 1 ? "" : "s"} found
            </p>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {guides.data!.guides.map((g) => <GuideCard key={g.id} guide={g} />)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
