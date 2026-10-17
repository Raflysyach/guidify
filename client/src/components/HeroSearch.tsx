import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, MapPin, Search, Users } from "lucide-react";
import { api } from "../lib/api";
import { todayISO } from "../lib/format";
import type { Destination } from "../lib/types";

/**
 * One-row search on desktop (Destination | Date | Travelers | Search),
 * stacked fields on phones. All fields have visible labels.
 */
export function HeroSearch() {
  const navigate = useNavigate();
  const [destination, setDestination] = useState("");
  const [date, setDate] = useState("");
  const [travelers, setTravelers] = useState("2");
  const destinations = useQuery({
    queryKey: ["destinations"],
    queryFn: () => api<{ destinations: Destination[] }>("/guides/destinations"),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (destination.trim()) params.set("q", destination.trim());
    if (date) params.set("date", date);
    if (travelers) params.set("travelers", travelers);
    navigate(`/guides?${params.toString()}`);
  }

  const fieldClass =
    "flex min-w-0 flex-col justify-center gap-0.5 rounded-2xl px-4 py-2.5 transition-colors focus-within:bg-sun-50 hover:bg-sun-50";
  const inputClass = "w-full bg-transparent text-[15px] text-ink placeholder:text-ink-soft/80 focus:outline-none";

  return (
    <form
      role="search"
      aria-label="Find a local guide"
      onSubmit={onSubmit}
      className="grid w-full gap-1 rounded-3xl border-2 border-line bg-white p-2 shadow-[0_18px_40px_rgba(127,52,15,0.10)] md:grid-cols-[1.6fr_1fr_1fr_auto] md:items-stretch md:divide-x md:divide-line"
    >
      <label className={fieldClass}>
        <span className="flex items-center gap-1.5 text-[13px] font-extrabold">
          <MapPin className="size-4 text-sun-600" aria-hidden="true" /> Destination
        </span>
        <input
          className={inputClass}
          list="destination-options"
          placeholder="Where are you going?"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          autoComplete="off"
        />
        <datalist id="destination-options">
          {destinations.data?.destinations.map((d) => (
            <option key={`${d.city}-${d.province}`} value={d.city}>{d.province}</option>
          ))}
        </datalist>
      </label>

      <label className={fieldClass}>
        <span className="flex items-center gap-1.5 text-[13px] font-extrabold">
          <CalendarDays className="size-4 text-sun-600" aria-hidden="true" /> Date
        </span>
        <input type="date" className={inputClass} min={todayISO()} value={date} onChange={(e) => setDate(e.target.value)} />
      </label>

      <label className={fieldClass}>
        <span className="flex items-center gap-1.5 text-[13px] font-extrabold">
          <Users className="size-4 text-sun-600" aria-hidden="true" /> Travelers
        </span>
        <select className={`${inputClass} cursor-pointer`} value={travelers} onChange={(e) => setTravelers(e.target.value)}>
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>{n} {n === 1 ? "traveler" : "travelers"}</option>
          ))}
        </select>
      </label>

      <div className="flex items-stretch md:!border-l-0 md:pl-1">
        <button type="submit" className="btn-primary min-h-14 w-full rounded-2xl px-7 text-base md:w-auto">
          <Search className="size-5" aria-hidden="true" /> Search
        </button>
      </div>
    </form>
  );
}
