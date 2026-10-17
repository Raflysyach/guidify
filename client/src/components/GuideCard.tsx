import { Link } from "react-router-dom";
import { MapPin, Users } from "lucide-react";
import type { GuideCard as Guide } from "../lib/types";
import { formatIDR } from "../lib/format";
import { Avatar, Rating, VerifiedBadge } from "./ui";

export function GuideCard({ guide }: { guide: Guide }) {
  return (
    <article className="card group flex min-w-0 flex-col gap-4 p-5 transition-shadow hover:shadow-[0_12px_32px_rgba(127,52,15,0.10)]">
      <div className="flex items-center gap-3.5">
        <Avatar name={guide.displayName} src={guide.avatarUrl} size={60} />
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 text-lg font-extrabold">
            <span className="truncate">{guide.displayName}</span>
            {guide.isVerified && <VerifiedBadge />}
          </h3>
          <p className="flex items-center gap-1 text-sm text-ink-soft">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{guide.city}, {guide.province}</span>
          </p>
        </div>
        <span className="shrink-0 self-start">
          <Rating value={guide.ratingAvg} count={guide.ratingCount} />
        </span>
      </div>

      <p className="line-clamp-2 text-[15px] leading-relaxed text-ink-soft">{guide.headline}</p>

      <div className="flex flex-wrap gap-2">
        {guide.specialties.slice(0, 3).map((s) => (
          <span key={s} className="chip bg-sun-50 text-sun-800">{s}</span>
        ))}
        <span className="chip bg-sky-50 text-sky-800">{guide.languages.slice(0, 2).join(" · ")}</span>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-4">
        <div className="min-w-0 text-sm text-ink-soft">
          <span className="font-heading text-lg font-extrabold whitespace-nowrap text-ink">{formatIDR(guide.pricePerDay)}</span>
          <span className="whitespace-nowrap"> / day</span>
          <span className="flex items-center gap-1 text-xs font-semibold">
            <Users className="size-3.5" aria-hidden="true" /> Groups up to {guide.maxGroupSize}
          </span>
        </div>
        <Link to={`/guides/${guide.slug}`} className="btn-secondary shrink-0 whitespace-nowrap px-4">
          View profile
          <span className="sr-only"> of {guide.displayName}</span>
        </Link>
      </div>
    </article>
  );
}
