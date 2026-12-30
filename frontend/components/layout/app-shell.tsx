"use client";

import { isTelegramMiniApp } from "@/lib/telegram";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  Bell,
  BookOpen,
  Clock3,
  Coins,
  Compass,
  GraduationCap,
  Heart,
  Home,
  Library,
  Menu,
  MessageSquare,
  Mic,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Share2,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { MobileTabBar, ShelfChips } from "@/components/layout/mobile-shelves";
import { useDrawer } from "@/components/layout/mobile-drawer";
import { useApp } from "@/components/providers/app-provider";
import { inlineError } from "@/lib/client";
import { clearReturnPath, forgetMiniAppPath, rememberReturnPath } from "@/lib/sharing";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState, Notice } from "@/components/ui/empty-state";
import { formatLongDate, greetingForHour } from "@/lib/format";
import type { Locale } from "@/lib/types";
import { coinsText } from "@/locales/coins";

const icons = {
  dashboard: Home,
  thoughts: BookOpen,
  memories: Heart,
  libraries: Library,
  explore: Compass,
  books: NotebookPen,
  learning: GraduationCap,
  assistant: MessageSquare,
  coins: Coins,
  search: Search,
  connections: Share2,
  favorites: Sparkles,
  recent: Clock3,
};

export function AppShell({ children }: { children: ReactNode }) {
  const { ready, user, t, locale, notes, libraries, books, logout, theme, setTheme, setLocale, createNote, error, reloadWorkspace, sessionError, retrySession, workspaceLoading } =
    useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    () => window.localStorage.getItem("leo.sidebar") === "collapsed",
    () => false,
  );
  const [query, setQuery] = useState("");
  const [captureOpen, setCaptureOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [captureShelf, setCaptureShelf] = useState("");
  const [captureType, setCaptureType] = useState<"thought" | "idea" | "note" | "memory">("thought");
  const [saving, setSaving] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  useDrawer(open, () => setOpen(false));

  useEffect(() => {
    if (!ready || sessionError) return;
    if (!user || !user.onboardingComplete) rememberReturnPath(pathname);
    else clearReturnPath(pathname);
    if (!user) router.replace("/login");
    else if (!user.onboardingComplete) router.replace("/onboarding");
  }, [ready, user, router, sessionError, pathname]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const noteHits = notes
      .filter((note) => `${note.title} ${note.content} ${note.tags.join(" ")}`.toLowerCase().includes(q))
      .slice(0, 5)
      .map((note) => ({ href: `/thoughts/${note.id}`, label: note.title }));
    const libraryHits = libraries
      .filter((library) => library.title.toLowerCase().includes(q))
      .slice(0, 3)
      .map((library) => ({ href: `/libraries/${library.id}`, label: library.title }));
    const bookHits = books
      .filter((book) => book.title.toLowerCase().includes(q))
      .slice(0, 3)
      .map((book) => ({ href: `/books/${book.id}`, label: book.title }));
    return [...noteHits, ...libraryHits, ...bookHits];
  }, [query, notes, libraries, books]);

  if (ready && sessionError) {
    return (
      <div className="mx-auto grid min-h-screen max-w-lg content-center px-5">
        <EmptyState title={t.app.sessionUnavailable} body={sessionError} action={<Button onClick={retrySession}>{t.app.retry}</Button>} />
      </div>
    );
  }

  if (!ready || !user || !user.onboardingComplete) {
    return <LoadingState label={t.app.loading} />;
  }

  const mainItems = [
    { href: "/dashboard", key: "dashboard", label: t.nav.dashboard },
    { href: "/thoughts", key: "thoughts", label: t.nav.knowledge },
    { href: "/memories", key: "memories", label: t.nav.memories },
    { href: "/libraries", key: "libraries", label: t.nav.libraries },
    { href: "/explore", key: "explore", label: t.sharing.explore },
    { href: "/books", key: "books", label: t.nav.books },
    { href: "/learning", key: "learning", label: t.nav.learningSpace },
    { href: "/assistant", key: "assistant", label: t.nav.assistant },
    { href: "/coins", key: "coins", label: coinsText[locale].nav },
  ] as const;
  const extraItems = [
    { href: "/search", key: "search", label: t.nav.search },
    { href: "/connections", key: "connections", label: t.nav.connections },
    { href: "/favorites", key: "favorites", label: t.nav.favorites },
    { href: "/recent", key: "recent", label: t.nav.recent },
  ] as const;

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  async function saveCapture() {
    if (!draft.trim()) return;
    setSaving(true);
    setStatus(null);
    try {
      await createNote({ content: draft.trim(), type: captureType, title: draft.trim().slice(0, 48), libraryId: captureShelf || undefined });
      setDraft("");
      setCaptureShelf("");
      setCaptureOpen(false);
      setStatus(t.app.saved);
    } catch (err) {
      setStatus(inlineError(err, t.app.saveFailed));
    } finally {
      setSaving(false);
    }
  }

  function toggleCollapsed() {
    window.localStorage.setItem("leo.sidebar", collapsed ? "open" : "collapsed");
    window.dispatchEvent(new Event("leo:sidebar"));
  }

  return (
    <div className={`min-h-screen lg:grid ${collapsed ? "lg:grid-cols-[88px_1fr]" : "lg:grid-cols-[260px_1fr]"}`}>
      {open ? <div className="fixed inset-0 z-30 bg-[#12081f]/40 lg:hidden" aria-hidden="true" onClick={() => setOpen(false)} /> : null}
      <aside
        id="app-menu"
        data-mobile-drawer={open ? "" : undefined}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("a[href]")) setOpen(false);
        }}
        className={`mobile-drawer fixed inset-y-0 left-0 z-30 flex w-72 flex-col overflow-y-auto border-r border-line bg-surface/90 p-4 backdrop-blur-xl transition max-lg:max-w-[88vw] max-lg:bg-surface lg:static ${collapsed ? "lg:w-[88px]" : "lg:w-auto"} ${open ? "translate-x-0" : "-translate-x-full max-lg:invisible lg:translate-x-0"}`}
      >
        <div className="mb-6 flex items-center justify-between gap-2">
          <Logo href="/dashboard" compact={collapsed} />
          <button type="button" data-close="" className="grid size-11 place-items-center rounded-full lg:hidden" onClick={() => setOpen(false)} aria-label={t.landing.closeMenu}>
            <X size={20} />
          </button>
        </div>
        {open ? (
        <div className="mb-4 grid gap-3 border-b border-line pb-4 lg:hidden">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3.5 left-3 text-muted" size={16} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && query.trim()) {
                  router.push(`/search?q=${encodeURIComponent(query.trim())}`);
                  setQuery("");
                  setOpen(false);
                }
              }}
              placeholder={t.app.search}
              className="min-h-11 w-full rounded-full border border-line bg-bg py-2 pr-3 pl-9 text-sm text-ink outline-none"
            />
            {query ? (
              <div className="mt-2 grid rounded-2xl border border-line bg-bg p-1">
                {results.length === 0 ? (
                  <p className="px-3 py-2 text-sm text-muted">{t.app.searchEmpty}</p>
                ) : (
                  results.map((item) => (
                    <Link key={item.href} href={item.href} className="block rounded-xl px-3 py-2.5 text-sm hover:bg-accent-soft" onClick={() => setQuery("")}>
                      {item.label}
                    </Link>
                  ))
                )}
                <Link href={`/search?q=${encodeURIComponent(query)}`} className="block rounded-xl px-3 py-2.5 text-sm text-accent" onClick={() => setQuery("")}>
                  {t.nav.search}
                </Link>
              </div>
            ) : null}
          </div>
          <Button
            onClick={() => {
              setOpen(false);
              setCaptureOpen(true);
            }}
          >
            {t.app.quickCapture}
          </Button>
        </div>
        ) : null}
        <nav className="grid gap-1">
          {mainItems.map((item) => {
            const Icon = icons[item.key];
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                title={item.label}
                className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition ${active ? "bg-accent text-white shadow-[var(--shadow-soft)]" : "text-muted hover:bg-accent-soft hover:text-ink"}`}
              >
                <Icon size={16} />
                {collapsed ? <span className="lg:hidden">{item.label}</span> : item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-4 grid gap-1 border-t border-line pt-4">
          {extraItems.map((item) => {
            const Icon = icons[item.key];
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                title={item.label}
                className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm transition ${active ? "bg-accent text-white" : "text-muted hover:bg-accent-soft hover:text-ink"}`}
              >
                <Icon size={16} />
                {collapsed ? <span className="lg:hidden">{item.label}</span> : item.label}
              </Link>
            );
          })}
        </div>
        <div className="mt-auto grid gap-2 pt-6">
          {open ? (
          <div className="grid gap-2 lg:hidden">
            <button
              type="button"
              className="flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 text-left text-sm text-muted hover:bg-accent-soft"
              aria-expanded={noticeOpen}
              onClick={() => setNoticeOpen((value) => !value)}
            >
              <Bell size={16} />
              {t.app.notifications}
            </button>
            {noticeOpen ? <Notice>{t.app.notificationsEmpty}</Notice> : null}
            <label className="flex min-h-11 items-center justify-between gap-3 px-3 text-sm text-muted">
              {t.app.language}
              <select
                className="min-h-11 rounded-full border border-line bg-surface px-3 text-ink"
                value={locale}
                onChange={(event) => setLocale(event.target.value as Locale)}
              >
                <option value="en">EN</option>
                <option value="ru">RU</option>
                <option value="uz">UZ</option>
              </select>
            </label>
          </div>
          ) : null}
          <Link href="/settings" className="flex items-center gap-3 rounded-2xl px-3 py-2 text-sm text-muted hover:bg-accent-soft">
            <Settings size={16} />
            {collapsed ? <span className="lg:hidden">{t.nav.settings}</span> : t.nav.settings}
          </Link>
          <Link href="/settings" className="flex items-center gap-3 rounded-2xl px-3 py-2 text-sm text-muted hover:bg-accent-soft">
            <UserRound size={16} />
            {collapsed ? <span className="lg:hidden">{t.app.profile}</span> : t.app.profile}
          </Link>
          <button
            type="button"
            className="rounded-2xl border border-line px-3 py-2 text-left text-sm"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          >
            {collapsed ? (theme === "light" ? "◐" : "◑") : theme === "light" ? t.app.dark : t.app.light}
          </button>
          <button
            type="button"
            className="hidden rounded-2xl px-3 py-2 text-left text-sm text-muted hover:bg-accent-soft lg:flex lg:items-center lg:gap-2"
            onClick={toggleCollapsed}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            {collapsed ? null : t.app.collapse}
          </button>
          <button
            type="button"
            className="rounded-2xl px-3 py-2 text-left text-sm text-muted hover:bg-accent-soft"
            onClick={() => {
              forgetMiniAppPath();
              void logout().then(() => router.push(isTelegramMiniApp() ? "/login" : "/"));
            }}
          >
            {collapsed ? <span className="lg:hidden">{t.nav.logout}</span> : t.nav.logout}
          </button>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="mobile-header sticky top-0 z-20 border-b border-line bg-bg/80 px-4 py-3 backdrop-blur-xl max-lg:py-2 max-lg:[--header-pad:0.5rem]">
          <div className="flex items-center justify-between gap-3 lg:hidden">
            <Logo href="/dashboard" />
            <button
              type="button"
              className="grid size-11 place-items-center rounded-full"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-controls="app-menu"
              aria-label={t.landing.openMenu}
            >
              <Menu size={22} />
            </button>
          </div>
          <div className="grid min-w-0 gap-3 max-lg:hidden">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{greetingForHour(new Date().getHours(), locale)}, {user.name.split(" ")[0]}</p>
                <p className="truncate text-xs text-muted">
                  {formatLongDate(new Date(), locale)}
                </p>
              </div>
              <div className="relative hidden min-w-0 flex-[1.4] md:block">
                <Search className="pointer-events-none absolute left-3 top-2.5 text-muted" size={16} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && query.trim()) router.push(`/search?q=${encodeURIComponent(query.trim())}`);
                  }}
                  placeholder={t.app.search}
                  className="w-full rounded-full border border-line bg-surface py-2 pl-9 pr-3 text-sm text-ink outline-none"
                />
                {query ? (
                  <div className="absolute mt-2 w-full rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow)]">
                    {results.length === 0 ? (
                      <p className="px-3 py-2 text-sm text-muted">{t.app.searchEmpty}</p>
                    ) : (
                      results.map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          className="block rounded-xl px-3 py-2 text-sm hover:bg-accent-soft"
                          onClick={() => setQuery("")}
                        >
                          {item.label}
                        </Link>
                      ))
                    )}
                    <Link href={`/search?q=${encodeURIComponent(query)}`} className="block rounded-xl px-3 py-2 text-sm text-accent" onClick={() => setQuery("")}>
                      {t.nav.search}
                    </Link>
                  </div>
                ) : null}
              </div>
              <div className="hidden sm:block">
                <Button onClick={() => setCaptureOpen(true)}>{t.app.quickCapture}</Button>
              </div>
              <div className="relative">
                <button
                  type="button"
                  className="rounded-full border border-line p-2"
                  aria-label={t.app.notifications}
                  onClick={() => setNoticeOpen((value) => !value)}
                >
                  <Bell size={16} />
                </button>
                {noticeOpen ? (
                  <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-line bg-surface p-3 shadow-[var(--shadow)]">
                    <Notice>{t.app.notificationsEmpty}</Notice>
                  </div>
                ) : null}
              </div>
              <div className="relative">
                <button
                  type="button"
                  className="grid h-9 w-9 place-items-center rounded-full bg-accent text-xs font-medium text-white"
                  onClick={() => setProfileOpen((value) => !value)}
                  aria-label={t.app.profile}
                >
                  {initials}
                </button>
                {profileOpen ? (
                  <div className="absolute right-0 mt-2 w-48 rounded-2xl border border-line bg-surface p-2 shadow-[var(--shadow)]">
                    <Link href="/settings" className="block rounded-xl px-3 py-2 text-sm hover:bg-accent-soft" onClick={() => setProfileOpen(false)}>
                      {t.app.profile}
                    </Link>
                    <Link href="/coins" className="block rounded-xl px-3 py-2 text-sm hover:bg-accent-soft" onClick={() => setProfileOpen(false)}>
                      {coinsText[locale].nav}
                    </Link>
                    <button
                      type="button"
                      className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-accent-soft"
                      onClick={() => {
                        setProfileOpen(false);
                        forgetMiniAppPath();
              void logout().then(() => router.push(isTelegramMiniApp() ? "/login" : "/"));
                      }}
                    >
                      {t.nav.logout}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
          {status ? <p className="mt-2 text-sm text-muted">{status}</p> : null}
        </header>
        <main className="app-main px-4 py-6 max-md:py-4 md:px-8">
          {error ? (
            <div className="mb-4 grid gap-3">
              <Notice>{error}</Notice>
              <Button variant="secondary" onClick={() => void reloadWorkspace()}>
                {t.app.retryLoad}
              </Button>
            </div>
          ) : null}
          {workspaceLoading ? <LoadingState label={t.app.loading} /> : children}
        </main>
      </div>

      <MobileTabBar onCapture={() => setCaptureOpen(true)} />

      {captureOpen ? (
        <div className="mobile-sheet-overlay fixed inset-0 z-40 grid place-items-center bg-[color-mix(in_srgb,var(--navy)_30%,transparent)] px-4">
          <div role="dialog" aria-modal="true" aria-label={t.app.quickCapture} className="mobile-sheet panel w-full max-w-lg p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium">{t.app.quickCapture}</h2>
              <button type="button" data-close="" onClick={() => setCaptureOpen(false)} aria-label={t.app.cancel} className="max-md:grid max-md:place-items-center">
                <X size={16} />
              </button>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {(["thought", "idea", "note", "memory"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setCaptureType(type)}
                  className={`rounded-full px-3 py-1 text-xs ${captureType === type ? "bg-accent text-white" : "bg-accent-soft"}`}
                >
                  {type === "memory" ? t.nav.memories : t.types[type === "note" ? "note" : type]}
                </button>
              ))}
              <Link
                href="/thoughts/new?type=voice"
                onClick={() => setCaptureOpen(false)}
                className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-3 py-1 text-xs"
              >
                <Mic size={12} aria-hidden="true" />
                {t.voice.open}
              </Link>
            </div>
            <ShelfChips capture value={captureShelf} onChange={setCaptureShelf} />
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={t.app.capturePlaceholder}
              className="mt-4 min-h-32 w-full rounded-2xl border border-line bg-bg px-4 py-3 outline-none"
            />
            <div className="mobile-sheet-actions mt-4 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCaptureOpen(false)}>{t.app.cancel}</Button>
              <Button disabled={saving} onClick={() => void saveCapture()}>{saving ? t.app.saving : t.app.capture}</Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function subscribeSidebar(onChange: () => void) {
  window.addEventListener("leo:sidebar", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("leo:sidebar", onChange);
    window.removeEventListener("storage", onChange);
  };
}
