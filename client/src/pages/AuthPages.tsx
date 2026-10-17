import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Compass, Map } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { errorMessage } from "../lib/api";
import { FormError, PageLoader } from "../components/ui";

/** Only allow redirects inside this app. */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

function AuthShell({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="container-page flex justify-center py-12">
      <div className="card w-full max-w-lg p-6 sm:p-9">
        <h1 className="text-3xl font-black tracking-tight">{title}</h1>
        <p className="mt-2 text-ink-soft">{subtitle}</p>
        <div className="mt-7">{children}</div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (user) return <Navigate to={next} replace />;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    login.mutate({ email, password }, { onSuccess: () => navigate(next, { replace: true }), onError: (err) => setError(errorMessage(err)) });
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle={<>New to Guidify? <Link to={`/register${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-bold text-sun-800 underline">Create an account</Link></>}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <label>
          <span className="label">Email</span>
          <input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          <span className="label">Password</span>
          <input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <FormError message={error} />
        <button type="submit" className="btn-primary w-full" disabled={login.isPending}>
          {login.isPending ? "Logging in…" : "Log in"}
        </button>
      </form>
      <div className="mt-6 rounded-2xl bg-sun-50 p-4 text-sm leading-relaxed text-ink-soft">
        <p className="font-bold text-ink">Demo accounts (password: Password123!)</p>
        <p>Traveler: alice@guidify.test</p>
        <p>Guide: wayan@guidify.test</p>
      </div>
    </AuthShell>
  );
}

const splitList = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

export function RegisterPage() {
  const { register, user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [role, setRole] = useState<"CUSTOMER" | "GUIDE">(params.get("role") === "guide" ? "GUIDE" : "CUSTOMER");
  const [form, setForm] = useState({
    displayName: "",
    email: "",
    password: "",
    city: "",
    province: "",
    headline: "",
    bio: "",
    languages: "English, Indonesian",
    specialties: "",
    pricePerDay: "500000",
    guidingSince: String(new Date().getFullYear() - 2),
  });
  const [error, setError] = useState<string | null>(null);

  if (user) return <Navigate to={next} replace />;

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const base = { role, email: form.email, password: form.password, displayName: form.displayName };
    const body =
      role === "GUIDE"
        ? {
            ...base,
            guide: {
              city: form.city,
              province: form.province,
              headline: form.headline,
              bio: form.bio,
              languages: splitList(form.languages),
              specialties: splitList(form.specialties),
              pricePerDay: Number(form.pricePerDay),
              guidingSince: Number(form.guidingSince),
            },
          }
        : base;
    register.mutate(body, {
      onSuccess: () => navigate(role === "GUIDE" ? "/bookings" : next, { replace: true }),
      onError: (err) => setError(errorMessage(err)),
    });
  }

  return (
    <AuthShell title="Create your account" subtitle={<>Already have one? <Link to="/login" className="font-bold text-sun-800 underline">Log in</Link></>}>
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <fieldset>
          <legend className="label">I want to</legend>
          <div className="grid grid-cols-2 gap-2">
            {([
              { value: "CUSTOMER", label: "Travel", Icon: Map },
              { value: "GUIDE", label: "Be a guide", Icon: Compass },
            ] as const).map(({ value, label, Icon }) => (
              <label
                key={value}
                className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 font-bold transition-colors ${
                  role === value ? "border-sun-500 bg-sun-50" : "border-line bg-white hover:border-sun-300"
                }`}
              >
                <input type="radio" name="role" value={value} checked={role === value} onChange={() => setRole(value)} className="sr-only" />
                <Icon className="size-5" aria-hidden="true" /> {label}
              </label>
            ))}
          </div>
        </fieldset>

        <label>
          <span className="label">Full name</span>
          <input className="input" autoComplete="name" required value={form.displayName} onChange={set("displayName")} />
        </label>
        <label>
          <span className="label">Email</span>
          <input className="input" type="email" autoComplete="email" required value={form.email} onChange={set("email")} />
        </label>
        <label>
          <span className="label">Password</span>
          <input className="input" type="password" autoComplete="new-password" minLength={8} required value={form.password} onChange={set("password")} />
          <span className="mt-1 block text-xs text-ink-soft">At least 8 characters.</span>
        </label>

        {role === "GUIDE" && (
          <div className="flex flex-col gap-4 rounded-2xl bg-sun-50 p-4">
            <p className="font-heading font-extrabold">Your guide profile</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                <span className="label">City</span>
                <input className="input" required value={form.city} onChange={set("city")} placeholder="Ubud" />
              </label>
              <label>
                <span className="label">Province</span>
                <input className="input" required value={form.province} onChange={set("province")} placeholder="Bali" />
              </label>
            </div>
            <label>
              <span className="label">Headline</span>
              <input className="input" required value={form.headline} onChange={set("headline")} placeholder="Sunrise treks and temple stories in Ubud" />
            </label>
            <label>
              <span className="label">About you</span>
              <textarea className="input min-h-28 py-2.5" required value={form.bio} onChange={set("bio")} placeholder="Tell travelers who you are and what a day with you looks like." />
              <span className="mt-1 block text-xs text-ink-soft">At least 30 characters.</span>
            </label>
            <label>
              <span className="label">Languages (comma separated)</span>
              <input className="input" required value={form.languages} onChange={set("languages")} />
            </label>
            <label>
              <span className="label">Specialties (comma separated)</span>
              <input className="input" required value={form.specialties} onChange={set("specialties")} placeholder="Culture, Food, Trekking" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label>
                <span className="label">Price per day (IDR)</span>
                <input className="input" type="number" min={50000} step={10000} required value={form.pricePerDay} onChange={set("pricePerDay")} />
              </label>
              <label>
                <span className="label">Guiding since (year)</span>
                <input className="input" type="number" min={1960} max={new Date().getFullYear()} required value={form.guidingSince} onChange={set("guidingSince")} />
              </label>
            </div>
          </div>
        )}

        <FormError message={error} />
        <button type="submit" className="btn-primary w-full" disabled={register.isPending}>
          {register.isPending ? "Creating account…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}

/** Wrap routes that need a logged-in user. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (isLoading) return <PageLoader />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <>{children}</>;
}
