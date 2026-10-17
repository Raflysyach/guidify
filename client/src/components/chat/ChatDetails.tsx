import { Link } from "react-router-dom";
import { CalendarDays, Languages, MapPin, NotebookPen, Users, X } from "lucide-react";
import { formatIDR, formatRange, tripDays } from "../../lib/format";
import type { ConversationDetail } from "../../lib/types";
import { Avatar, Rating, StatusBadge, VerifiedBadge } from "../ui";

/** Right-hand panel: booking summary + guide / traveler info. */
export function ChatDetails({ conversation: c, onClose }: { conversation: ConversationDetail; onClose?: () => void }) {
  const isCustomer = c.access.viewerRole === "CUSTOMER";
  const b = c.booking;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto">
      <div className="flex items-center justify-between border-b border-line p-4">
        <h2 className="font-heading text-lg font-black">Trip details</h2>
        {onClose && (
          <button type="button" className="btn-ghost" onClick={onClose} aria-label="Close details">
            <X className="size-5" />
          </button>
        )}
      </div>

      <div className="flex flex-col gap-5 p-4">
        <section aria-label="Booking" className="rounded-2xl bg-cream p-4 ring-1 ring-line">
          <div className="flex items-center justify-between gap-2">
            <p className="font-heading font-extrabold">Booking</p>
            <StatusBadge status={b ? b.status : "PRE_BOOKING"} />
          </div>
          {b ? (
            <dl className="mt-3 flex flex-col gap-2 text-sm">
              <div className="flex items-center gap-2"><CalendarDays className="size-4 text-sun-600" aria-hidden="true" /><dt className="sr-only">Dates</dt><dd>{formatRange(b.startDate, b.endDate)} ({tripDays(b.startDate, b.endDate)} {tripDays(b.startDate, b.endDate) === 1 ? "day" : "days"})</dd></div>
              <div className="flex items-center gap-2"><MapPin className="size-4 text-sun-600" aria-hidden="true" /><dt className="sr-only">Area</dt><dd>{b.destination}</dd></div>
              <div className="flex items-center gap-2"><Users className="size-4 text-sun-600" aria-hidden="true" /><dt className="sr-only">Travelers</dt><dd>{b.travelers} traveler{b.travelers > 1 ? "s" : ""}</dd></div>
              <div className="mt-1 flex justify-between border-t border-line pt-2 font-bold"><dt>Total</dt><dd>{formatIDR(b.totalPrice)}</dd></div>
              {b.itinerary && (
                <Link to={`/itineraries/${b.itinerary.id}`} className="mt-1 flex items-center gap-2 rounded-xl bg-lemon-100 p-2.5 font-semibold text-lemon-800 hover:underline">
                  <NotebookPen className="size-4 shrink-0" aria-hidden="true" /> {b.itinerary.title}
                </Link>
              )}
              {b.notes && <p className="mt-1 rounded-xl bg-white p-2.5 text-ink-soft ring-1 ring-line">“{b.notes}”</p>}
              <Link to="/bookings" className="btn-secondary mt-2 min-h-10 text-sm">View booking</Link>
            </dl>
          ) : (
            <div className="mt-2 text-sm text-ink-soft">
              <p>No booking yet. This is a pre-booking chat with up to 10 messages each.</p>
              {isCustomer && c.guide && (
                <Link to={`/book/${c.guide.slug}?conversation=${c.id}`} className="btn-primary mt-3 w-full min-h-10 text-sm">
                  Book {c.guide.displayName.split(" ")[0]}
                </Link>
              )}
            </div>
          )}
        </section>

        {isCustomer && c.guide ? (
          <section aria-label="Your guide" className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <Avatar name={c.guide.displayName} src={c.guide.avatarUrl} size={52} />
              <div className="min-w-0">
                <p className="flex items-center gap-1 font-heading font-extrabold">{c.guide.displayName} {c.guide.isVerified && <VerifiedBadge />}</p>
                <Rating value={c.guide.ratingAvg} count={c.guide.ratingCount} />
              </div>
            </div>
            <p className="text-sm text-ink-soft">{c.guide.headline}</p>
            <p className="flex items-center gap-2 text-sm"><MapPin className="size-4 text-sun-600" aria-hidden="true" /> {c.guide.city}, {c.guide.province}</p>
            <p className="flex items-center gap-2 text-sm"><Languages className="size-4 text-sun-600" aria-hidden="true" /> {c.guide.languages.join(", ")}</p>
            <p className="text-sm"><strong>{formatIDR(c.guide.pricePerDay)}</strong> / day</p>
            <Link to={`/guides/${c.guide.slug}`} className="btn-secondary min-h-10 text-sm">View full profile</Link>
          </section>
        ) : (
          <section aria-label="Traveler" className="flex items-center gap-3">
            <Avatar name={c.otherUser.displayName} src={c.otherUser.avatarUrl} size={52} />
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">Traveler</p>
              <p className="font-heading font-extrabold">{c.otherUser.displayName}</p>
            </div>
          </section>
        )}

        <p className="rounded-2xl bg-sky-50 p-3 text-xs leading-relaxed text-sky-900">
          For your safety, keep payments and bookings on Guidify. Never share card details or passwords in chat.
        </p>
      </div>
    </div>
  );
}
