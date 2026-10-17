import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { SaveItineraryCard } from "../components/SaveItineraryCard";
import { ArrowRight, Coffee, Landmark, Leaf, Mountain, Sparkles, Sunrise, Sunset, Utensils } from "lucide-react";

/**
 * A simple, template-based trip planner (runs in the browser, no AI service needed).
 * Each destination has activities tagged by interest; we pick a morning, afternoon and
 * evening activity per day, preferring the interests the traveler selected.
 */

type Interest = "culture" | "nature" | "food" | "adventure";
type Activity = { title: string; detail: string; interests: Interest[] };
type Plan = { morning: Activity[]; afternoon: Activity[]; evening: Activity[] };

const plans: Record<string, { label: string; plan: Plan }> = {
  Ubud: {
    label: "Ubud, Bali",
    plan: {
      morning: [
        { title: "Mount Batur sunrise trek", detail: "Early pickup, crater-rim sunrise and a volcanic-steam breakfast.", interests: ["adventure", "nature"] },
        { title: "Tegallalang rice terraces", detail: "Walk the terraces before the crowds arrive.", interests: ["nature"] },
        { title: "Tirta Empul water temple", detail: "Join the purification ritual with a sarong and sash.", interests: ["culture"] },
      ],
      afternoon: [
        { title: "Balinese cooking class", detail: "Market visit, then cook five classic dishes.", interests: ["food", "culture"] },
        { title: "Campuhan Ridge walk", detail: "An easy ridge trail with valley views.", interests: ["nature"] },
        { title: "Ayung river rafting", detail: "Class II–III rapids through the jungle gorge.", interests: ["adventure"] },
      ],
      evening: [
        { title: "Legong dance at Ubud Palace", detail: "A traditional performance in the palace courtyard.", interests: ["culture"] },
        { title: "Warung dinner crawl", detail: "Babi guling, sate lilit and fresh juices.", interests: ["food"] },
      ],
    },
  },
  Yogyakarta: {
    label: "Yogyakarta",
    plan: {
      morning: [
        { title: "Borobudur at sunrise", detail: "Watch the mist lift over the world's largest Buddhist temple.", interests: ["culture", "nature"] },
        { title: "Merapi lava tour by jeep", detail: "Off-road drive through the 2010 eruption zone.", interests: ["adventure", "nature"] },
        { title: "Kraton & Taman Sari", detail: "The Sultan's palace and the old water castle.", interests: ["culture"] },
      ],
      afternoon: [
        { title: "Batik workshop", detail: "Draw and dye your own piece with a local artisan.", interests: ["culture"] },
        { title: "Gudeg tasting tour", detail: "Yogya's sweet jackfruit stew, three ways.", interests: ["food"] },
        { title: "Jomblang cave descent", detail: "Rope down to the famous 'light from heaven'.", interests: ["adventure"] },
      ],
      evening: [
        { title: "Prambanan at sunset", detail: "Hindu temple silhouettes, then the Ramayana ballet.", interests: ["culture"] },
        { title: "Malioboro street food", detail: "Angkringan stalls and kopi joss by the railway.", interests: ["food"] },
      ],
    },
  },
  "Labuan Bajo": {
    label: "Labuan Bajo, Flores",
    plan: {
      morning: [
        { title: "Padar Island viewpoint hike", detail: "A short climb to the three-bay panorama.", interests: ["nature", "adventure"] },
        { title: "Komodo dragon trek", detail: "Ranger-led walk on Komodo or Rinca island.", interests: ["nature", "adventure"] },
      ],
      afternoon: [
        { title: "Snorkel at Manta Point", detail: "Swim with manta rays in season.", interests: ["adventure", "nature"] },
        { title: "Pink Beach", detail: "Swim and relax on the rose-tinted sand.", interests: ["nature"] },
        { title: "Village visit at Komodo Island", detail: "Meet the community that lives beside the dragons.", interests: ["culture"] },
      ],
      evening: [
        { title: "Sunset at Kalong Island", detail: "Thousands of flying foxes leave the mangroves.", interests: ["nature"] },
        { title: "Seafood night market", detail: "Pick your fish and have it grilled on the harbor.", interests: ["food"] },
      ],
    },
  },
  Samosir: {
    label: "Lake Toba, Samosir",
    plan: {
      morning: [
        { title: "Tomok & King Sidabutar's tomb", detail: "Batak history and carved stone sarcophagi.", interests: ["culture"] },
        { title: "Holbung hill hike", detail: "Grassy ridges with huge lake views.", interests: ["nature", "adventure"] },
      ],
      afternoon: [
        { title: "Huta Siallagan stone chairs", detail: "Where Batak kings once held court.", interests: ["culture"] },
        { title: "Swim and kayak in Lake Toba", detail: "Calm water in the world's largest volcanic lake.", interests: ["nature", "adventure"] },
        { title: "Batak lunch", detail: "Arsik fish and andaliman pepper dishes.", interests: ["food"] },
      ],
      evening: [
        { title: "Sigale-gale puppet dance", detail: "A traditional wooden puppet performance.", interests: ["culture"] },
        { title: "Lakeside dinner", detail: "Grilled fish as the sun drops behind the caldera.", interests: ["food", "nature"] },
      ],
    },
  },
  Bandung: {
    label: "Bandung",
    plan: {
      morning: [
        { title: "Kawah Putih crater lake", detail: "The milky-white volcanic lake in Ciwidey.", interests: ["nature"] },
        { title: "Tangkuban Perahu", detail: "Walk the rim of an active volcano.", interests: ["nature", "adventure"] },
      ],
      afternoon: [
        { title: "Rancabali tea plantation", detail: "Rolling tea fields and fresh-brewed tea.", interests: ["nature", "food"] },
        { title: "Braga street walk", detail: "Art deco buildings and galleries.", interests: ["culture"] },
        { title: "Coffee roastery tour", detail: "Java Preanger beans from farm to cup.", interests: ["food"] },
      ],
      evening: [
        { title: "Saung Angklung Udjo", detail: "Play bamboo angklung with the whole audience.", interests: ["culture"] },
        { title: "Street food at Cibadak", detail: "Batagor, seblak and surabi.", interests: ["food"] },
      ],
    },
  },
  Mataram: {
    label: "Lombok",
    plan: {
      morning: [
        { title: "Tiu Kelep waterfall hike", detail: "Jungle trail to a wide curtain waterfall.", interests: ["nature", "adventure"] },
        { title: "Sade Sasak village", detail: "Traditional homes and weaving demonstrations.", interests: ["culture"] },
      ],
      afternoon: [
        { title: "Gili islands snorkeling", detail: "Turtles and coral off Gili Air and Meno.", interests: ["adventure", "nature"] },
        { title: "Kuta Lombok beaches", detail: "Tanjung Aan and Bukit Merese viewpoint.", interests: ["nature"] },
      ],
      evening: [
        { title: "Ayam taliwang dinner", detail: "Lombok's spicy grilled chicken.", interests: ["food"] },
        { title: "Sunset at Senggigi", detail: "Watch the sun set behind Bali's Mount Agung.", interests: ["nature"] },
      ],
    },
  },
};

const interestOptions: { value: Interest; label: string; Icon: typeof Landmark }[] = [
  { value: "culture", label: "Culture", Icon: Landmark },
  { value: "nature", label: "Nature", Icon: Leaf },
  { value: "food", label: "Food", Icon: Utensils },
  { value: "adventure", label: "Adventure", Icon: Mountain },
];

function pick(list: Activity[], interests: Interest[], day: number) {
  const ranked = [...list].sort(
    (a, b) => b.interests.filter((i) => interests.includes(i)).length - a.interests.filter((i) => interests.includes(i)).length,
  );
  return ranked[day % ranked.length];
}

export default function PlannerPage() {
  const [city, setCity] = useState("Ubud");
  const [days, setDays] = useState(3);
  const [interests, setInterests] = useState<Interest[]>(["culture", "food"]);

  const itinerary = useMemo(() => {
    const p = plans[city].plan;
    return Array.from({ length: days }, (_, d) => ({
      morning: pick(p.morning, interests, d),
      afternoon: pick(p.afternoon, interests, d),
      evening: pick(p.evening, interests, d),
    }));
  }, [city, days, interests]);

    // Same plan in the shape the API stores.
  const planForSave = itinerary.map((day, i) => ({
    day: i + 1,
    slots: [
      { slot: "Morning", title: day.morning.title, detail: day.morning.detail },
      { slot: "Afternoon", title: day.afternoon.title, detail: day.afternoon.detail },
      { slot: "Evening", title: day.evening.title, detail: day.evening.detail },
    ],
  }));

  const toggle = (i: Interest) =>
    setInterests((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]));

  return (
    <div className="container-page py-10">
      <p className="chip bg-lemon-100 text-lemon-800"><Sparkles className="size-4" aria-hidden="true" /> Trip planner</p>
      <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Plan your days in a few taps</h1>
      <p className="mt-2 max-w-2xl text-ink-soft">
        Pick a destination and what you love. We suggest a simple day-by-day plan you can bring to a local guide.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[320px_1fr]">
        <form className="card flex h-fit flex-col gap-5 p-6" onSubmit={(e) => e.preventDefault()}>
          <label>
            <span className="label">Destination</span>
            <select className="input cursor-pointer" value={city} onChange={(e) => setCity(e.target.value)}>
              {Object.entries(plans).map(([key, v]) => <option key={key} value={key}>{v.label}</option>)}
            </select>
          </label>
          <label>
            <span className="label">Number of days: {days}</span>
            <input type="range" min={1} max={5} value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-full accent-sun-500" />
          </label>
          <fieldset>
            <legend className="label">Interests</legend>
            <div className="grid grid-cols-2 gap-2">
              {interestOptions.map(({ value, label, Icon }) => {
                const on = interests.includes(value);
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(value)}
                    className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 text-sm font-bold transition-colors ${
                      on ? "border-sun-500 bg-sun-50" : "border-line bg-white hover:border-sun-300"
                    }`}
                  >
                    <Icon className="size-4" aria-hidden="true" /> {label}
                  </button>
                );
              })}
            </div>
          </fieldset>
        </form>

        <div className="flex flex-col gap-5" aria-live="polite">
          {itinerary.map((day, i) => (
            <section key={i} className="card p-6" aria-label={`Day ${i + 1}`}>
              <h2 className="font-heading text-xl font-black">Day {i + 1}</h2>
              <ol className="mt-4 flex flex-col gap-4">
                {[
                  { slot: "Morning", Icon: Sunrise, a: day.morning },
                  { slot: "Afternoon", Icon: Coffee, a: day.afternoon },
                  { slot: "Evening", Icon: Sunset, a: day.evening },
                ].map(({ slot, Icon, a }) => (
                  <li key={slot} className="flex gap-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sun-100 text-sun-700">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-ink-soft">{slot}</p>
                      <p className="font-bold">{a.title}</p>
                      <p className="text-sm text-ink-soft">{a.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
          <SaveItineraryCard city={city} cityLabel={plans[city].label} interests={interests} plan={planForSave} />
          <div className="flex flex-col items-start justify-between gap-4 rounded-3xl bg-sun-500 p-6 sm:flex-row sm:items-center">
            <p className="font-heading text-lg font-black">Want a local to make this plan real?</p>
            <Link to={`/guides?q=${encodeURIComponent(city)}`} className="btn bg-ink text-white hover:bg-ink/85">
              Find guides in {plans[city].label} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
