import type { ReactNode } from "react";
import { AlertCircle, BadgeCheck, Loader2, Star } from "lucide-react";
import { initials } from "../lib/format";
import type { BookingStatus } from "../lib/types";

const avatarPalette = [
  "bg-sun-200 text-sun-900",
  "bg-lemon-200 text-lemon-800",
  "bg-coral-200 text-coral-700",
  "bg-sky-200 text-sky-900",
  "bg-violet-200 text-violet-900",
];

function colorFor(name: string) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return avatarPalette[hash % avatarPalette.length];
}

export function Avatar({ name, src, size = 44 }: { name: string; src?: string | null; size?: number }) {
  if (src) {
    return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-heading font-extrabold ${colorFor(name)}`}
      style={{ width: size, height: size, fontSize: Math.max(12, size * 0.36) }}
    >
      {initials(name)}
    </span>
  );
}

export function Rating({ value, count, size = "sm" }: { value: number; count?: number; size?: "sm" | "md" }) {
  if (!count) return <span className="text-sm font-semibold text-ink-soft">New guide</span>;
  return (
    <span className={`inline-flex items-center gap-1 font-bold ${size === "md" ? "text-base" : "text-sm"}`}>
      <Star className="size-4 fill-sun-500 text-sun-500" aria-hidden="true" />
      {value.toFixed(1)}
      {count !== undefined && <span className="font-semibold text-ink-soft">({count})</span>}
      <span className="sr-only">out of 5 from {count} reviews</span>
    </span>
  );
}

export function VerifiedBadge() {
  return (
    <span title="Verified guide" className="inline-flex items-center text-sky-600">
      <BadgeCheck className="size-5" aria-hidden="true" />
      <span className="sr-only">Verified guide</span>
    </span>
  );
}

const statusStyles: Record<BookingStatus | "PRE_BOOKING", { label: string; className: string }> = {
  PRE_BOOKING: { label: "Pre-booking", className: "bg-lemon-100 text-lemon-800" },
  PENDING: { label: "Pending", className: "bg-sun-100 text-sun-800" },
  CONFIRMED: { label: "Confirmed", className: "bg-sky-100 text-sky-800" },
  REJECTED: { label: "Declined", className: "bg-coral-100 text-coral-700" },
  CANCELLED: { label: "Cancelled", className: "bg-stone-100 text-stone-700" },
  COMPLETED: { label: "Completed", className: "bg-violet-100 text-violet-800" },
};

export function StatusBadge({ status }: { status: BookingStatus | "PRE_BOOKING" }) {
  const s = statusStyles[status];
  return <span className={`chip whitespace-nowrap ${s.className}`}>{s.label}</span>;
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-ink-soft">
      <Loader2 className="size-5 animate-spin" aria-hidden="true" />
      <span className="text-sm font-semibold">{label}…</span>
    </span>
  );
}

export function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner />
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="card flex flex-col items-center gap-3 p-8 text-center">
      <AlertCircle className="size-8 text-coral-400" aria-hidden="true" />
      <p className="font-semibold">{message}</p>
      {onRetry && (
        <button type="button" className="btn-secondary" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-sun-100 text-sun-700">{icon}</span>
      <h3 className="text-lg font-extrabold">{title}</h3>
      {children && <div className="max-w-sm text-ink-soft">{children}</div>}
    </div>
  );
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-coral-100 px-3 py-2.5 text-sm font-semibold text-coral-700">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}
