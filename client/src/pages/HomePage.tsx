import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BadgeCheck,
  Coffee,
  Landmark,
  Lock,
  LockOpen,
  MessageCircle,
  Mountain,
  Route,
  Sailboat,
  ShieldCheck,
  Sparkles,
  Sun,
  TreePalm,
  Waves,
} from "lucide-react";
import { api } from "../lib/api";
import type { Destination, GuideCard as Guide } from "../lib/types";
import { HeroSearch } from "../components/HeroSearch";
import { GuideCard } from "../components/GuideCard";
import { Spinner } from "../components/ui";

const tileStyles = [
  { className: "bg-sun-200 text-sun-900", Icon: Mountain },
  { className: "bg-lemon-200 text-lemon-800", Icon: Landmark },
  { className: "bg-sky-200 text-sky-900", Icon: Sailboat },
  { className: "bg-coral-200 text-coral-700", Icon: Waves },
  { className: "bg-violet-200 text-violet-900", Icon: Coffee },
  { className: "bg-sun-100 text-sun-800", Icon: TreePalm },
];

function SectionHeading({ id, eyebrow, title, action }: { id: string; eyebrow: string; title: string; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-extrabold uppercase tracking-wider text-sun-700">{eyebrow}</p>
        <h2 id={id} className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">{title}</h2>
      </div>
      {action}
    </div>
  );
}

export default function HomePage() {
  const destinations = useQuery({
    queryKey: ["destinations"],
    queryFn: () => api<{ destinations: Destination[] }>("/guides/destinations"),
  });
  const featured = useQuery({
    queryKey: ["guides", "featured"],
    queryFn: () => api<{ guides: Guide[] }>("/guides?limit=3"),
  });

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-lemon-200/70" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-20 top-40 size-56 rounded-full bg-coral-100" />
        <div className="container-page relative flex flex-col items-center pb-16 pt-14 text-center sm:pt-20">
          <span className="chip bg-white text-sun-800 shadow-sm ring-1 ring-line">
            <Sun className="size-4 text-sun-500" aria-hidden="true" /> Verified local guides across Indonesia
          </span>
          <h1 className="mt-6 max-w-4xl text-[40px] font-black leading-[1.05] tracking-tight sm:text-6xl">
            Plan the trip. <span className="text-sun-600">Meet the local</span> who makes it real.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-ink-soft">
            Get a day-by-day plan in seconds, chat with a local guide before you book, and travel with someone who knows
            every hidden corner.
          </p>

          <div className="mt-10 w-full max-w-4xl">
            <HeroSearch />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm font-semibold text-ink-soft">
            <Link to="/planner" className="inline-flex min-h-11 items-center gap-1.5 font-bold text-sun-800 hover:underline">
              <Sparkles className="size-4" aria-hidden="true" /> Or start with a trip plan
            </Link>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="size-4 text-sky-600" aria-hidden="true" /> Bookings stay on Guidify
            </span>
          </div>
        </div>
      </section>

      {/* Destinations */}
      <section aria-labelledby="dest-heading" className="container-page pt-10">
        <SectionHeading id="dest-heading" eyebrow="Popular destinations" title="Where travelers are heading" />
        {destinations.isLoading ? (
          <Spinner />
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {destinations.data?.destinations.slice(0, 6).map((d, i) => {
              const { className, Icon } = tileStyles[i % tileStyles.length];
              return (
                <Link
                  key={`${d.city}-${d.province}`}
                  to={`/guides?q=${encodeURIComponent(d.city)}`}
                  className={`group flex min-h-40 flex-col justify-between rounded-3xl p-5 transition-transform hover:-translate-y-0.5 ${className}`}
                >
                  <Icon className="size-8" aria-hidden="true" />
                  <div>
                    <p className="font-heading text-xl font-black">{d.city}</p>
                    <p className="flex items-center justify-between text-sm font-semibold opacity-80">
                      {d.province} · {d.guideCount} guide{d.guideCount === 1 ? "" : "s"}
                      <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* How it works */}
      <section aria-labelledby="how-heading" className="container-page pt-24">
        <SectionHeading id="how-heading" eyebrow="How it works" title="From idea to a guide by your side" />
        <ol className="grid gap-5 md:grid-cols-3">
          {[
            { Icon: Route, title: "Plan your days", text: "Pick a destination and your interests. Get a simple day-by-day plan you can change anytime." },
            { Icon: MessageCircle, title: "Chat before you book", text: "Ask a guide anything first. Every pre-booking chat includes up to 10 messages each way." },
            { Icon: LockOpen, title: "Book and unlock full chat", text: "Once your guide confirms, chat opens fully to agree on meeting points and times." },
          ].map(({ Icon, title, text }, i) => (
            <li key={title} className="card flex flex-col gap-4 p-7">
              <div className="flex items-center justify-between">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-sun-100 text-sun-700">
                  <Icon className="size-6" aria-hidden="true" />
                </span>
                <span className="font-heading text-4xl font-black text-sun-200">0{i + 1}</span>
              </div>
              <h3 className="text-xl font-extrabold">{title}</h3>
              <p className="leading-relaxed text-ink-soft">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Featured guides */}
      <section aria-labelledby="featured-heading" className="container-page pt-24">
        <SectionHeading
          id="featured-heading"
          eyebrow="Featured guides"
          title="Locals travelers love"
          action={
            <Link to="/guides" className="inline-flex min-h-11 items-center gap-1 font-bold text-sun-800 hover:underline">
              Browse all guides <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          }
        />
        {featured.isLoading ? (
          <Spinner />
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {featured.data?.guides.map((g) => <GuideCard key={g.id} guide={g} />)}
          </div>
        )}
      </section>

      {/* Smart chat */}
      <section aria-labelledby="chat-heading" className="container-page pt-24">
        <div className="grid items-center gap-10 rounded-[2rem] bg-sun-500 p-7 text-ink sm:p-12 lg:grid-cols-2">
          <div className="flex flex-col gap-5">
            <p className="text-sm font-extrabold uppercase tracking-wider">Guidify Smart Chat</p>
            <h2 id="chat-heading" className="text-3xl font-black tracking-tight sm:text-4xl">
              Talk first. Plan everything after you book.
            </h2>
            <ul className="flex flex-col gap-3 text-[17px] font-semibold">
              <li className="flex gap-3"><Lock className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> Before booking: up to 10 text messages each way</li>
              <li className="flex gap-3"><LockOpen className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> After your guide confirms: unlimited chat</li>
              <li className="flex gap-3"><BadgeCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> Private: only you and your guide can read it</li>
            </ul>
          </div>
          <div aria-hidden="true" className="rounded-3xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <span className="font-heading font-extrabold">Sari Rahayu</span>
              <span className="chip bg-sky-100 text-sky-800">Confirmed</span>
            </div>
            <div className="flex flex-col gap-3 pt-4 text-[15px]">
              <p className="mx-auto rounded-full bg-sun-50 px-3 py-1 text-xs font-bold text-sun-800">Booking confirmed · Full chat unlocked</p>
              <p className="max-w-[80%] self-start rounded-2xl rounded-bl-md bg-cream px-4 py-2.5 ring-1 ring-line">Let's meet at the east gate at 04:30 for sunrise.</p>
              <p className="max-w-[80%] self-end rounded-2xl rounded-br-md bg-sun-200 px-4 py-2.5">Perfect! Should we bring anything?</p>
              <p className="max-w-[80%] self-start rounded-2xl rounded-bl-md bg-cream px-4 py-2.5 ring-1 ring-line">A light jacket. It's cool before dawn.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Become a guide */}
      <section aria-labelledby="guide-cta" className="container-page pt-24">
        <div className="card flex flex-col items-start justify-between gap-6 p-8 sm:p-10 md:flex-row md:items-center">
          <div>
            <h2 id="guide-cta" className="text-2xl font-black sm:text-3xl">Know your city better than anyone?</h2>
            <p className="mt-2 max-w-xl text-ink-soft">Become a Guidify guide. Set your own rate, share your favorite places and meet travelers from around the world.</p>
          </div>
          <Link to="/register?role=guide" className="btn-primary shrink-0">
            Become a guide <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}
