import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarCheck, Compass, LogOut, Map, Menu, MessageCircle, NotebookPen, Search, X } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { chatKeys, useRealtime } from "../hooks/useRealtime";
import { api } from "../lib/api";
import { Avatar } from "./ui";

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <span className="flex size-9 items-center justify-center rounded-xl bg-sun-500 text-ink">
        <Compass className="size-5" aria-hidden="true" />
      </span>
      <span className={`font-heading text-[22px] font-black tracking-tight ${dark ? "text-white" : "text-ink"}`}>Guidify</span>
    </span>
  );
}

function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-coral-400 px-1.5 text-xs font-bold text-ink">
      {count > 99 ? "99+" : count}
      <span className="sr-only"> unread messages</span>
    </span>
  );
}

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-11 items-center gap-2 rounded-xl px-3 text-[15px] font-bold transition-colors ${
    isActive ? "bg-sun-100 text-ink" : "text-ink-soft hover:bg-sun-50 hover:text-ink"
  }`;

function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const unread = useQuery({
    queryKey: chatKeys.unread,
    queryFn: () => api<{ unread: number }>("/conversations/unread-count"),
    enabled: !!user,
    refetchInterval: 60_000,
  });
  const unreadCount = unread.data?.unread ?? 0;

  const links = (
    <>
      <NavLink to="/guides" className={navLinkClass} onClick={() => setOpen(false)}>
        <Search className="size-4" aria-hidden="true" /> Find guides
      </NavLink>
      <NavLink to="/planner" className={navLinkClass} onClick={() => setOpen(false)}>
        <Map className="size-4" aria-hidden="true" /> Trip planner
      </NavLink>
      {user && (
        <>
          <NavLink to="/messages" className={navLinkClass} onClick={() => setOpen(false)}>
            <MessageCircle className="size-4" aria-hidden="true" /> Messages
            <UnreadBadge count={unreadCount} />
          </NavLink>
          {user.role === "CUSTOMER" && (
            <NavLink to="/itineraries" className={navLinkClass} onClick={() => setOpen(false)}>
              <NotebookPen className="size-4" aria-hidden="true" /> My plans
            </NavLink>
          )}
          <NavLink to="/bookings" className={navLinkClass} onClick={() => setOpen(false)}>
            <CalendarCheck className="size-4" aria-hidden="true" /> {user.role === "GUIDE" ? "Booking requests" : "My trips"}
          </NavLink>
        </>
      )}
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-cream/95 backdrop-blur">
      <nav aria-label="Main" className="container-page flex h-16 items-center justify-between gap-4">
        <Link to="/" aria-label="Guidify home" onClick={() => setOpen(false)}>
          <Logo />
        </Link>

        <div className="hidden items-center gap-1 lg:flex">{links}</div>

        <div className="hidden items-center gap-2 lg:flex">
          {user ? (
            <>
              <span className="flex items-center gap-2 pr-1 text-sm font-bold">
                <Avatar name={user.displayName} src={user.avatarUrl} size={32} />
                {user.displayName}
              </span>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => logout.mutate(undefined, { onSettled: () => navigate("/") })}
              >
                <LogOut className="size-4" aria-hidden="true" /> Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost">Log in</Link>
              <Link to="/register" className="btn-primary">Sign up</Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="btn-ghost lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-6" /> : <Menu className="size-6" />}
          {!open && unreadCount > 0 && <span className="size-2.5 rounded-full bg-coral-400" aria-hidden="true" />}
        </button>
      </nav>

      {open && (
        <div id="mobile-menu" className="border-t border-line bg-cream lg:hidden">
          <div className="container-page flex flex-col gap-1 py-3">
            {links}
            <div className="mt-2 border-t border-line pt-3">
              {user ? (
                <button
                  type="button"
                  className="btn-secondary w-full"
                  onClick={() => {
                    setOpen(false);
                    logout.mutate(undefined, { onSettled: () => navigate("/") });
                  }}
                >
                  <LogOut className="size-4" aria-hidden="true" /> Log out ({user.displayName})
                </button>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login" className="btn-secondary" onClick={() => setOpen(false)}>Log in</Link>
                  <Link to="/register" className="btn-primary" onClick={() => setOpen(false)}>Sign up</Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

function Footer() {
  return (
    <footer className="mt-20 bg-ink text-white/75">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-3">
          <Logo dark />
          <p className="text-sm leading-relaxed">Plan the trip, then meet the local who makes it real.</p>
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <span className="font-bold text-white">Explore</span>
          <Link to="/guides" className="hover:text-white">Find a guide</Link>
          <Link to="/planner" className="hover:text-white">Trip planner</Link>
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <span className="font-bold text-white">For guides</span>
          <Link to="/register?role=guide" className="hover:text-white">Become a guide</Link>
          <Link to="/bookings" className="hover:text-white">Booking requests</Link>
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <span className="font-bold text-white">Safety</span>
          <span>Bookings and payments stay on Guidify, never in chat.</span>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="container-page py-5 text-xs">© {new Date().getFullYear()} Guidify. Student project.</p>
      </div>
    </footer>
  );
}

export function Layout() {
  const { user } = useAuth();
  useRealtime(user?.id ?? null);
  const { pathname } = useLocation();
  const fullHeight = pathname.startsWith("/messages");

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
        Skip to content
      </a>
      <Navbar />
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      {!fullHeight && <Footer />}
    </div>
  );
}
