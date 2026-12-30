"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Home, Library as ShelfIcon, Plus, Search } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { countLabel } from "@/lib/format";
import { isPrivateLibrary } from "@/lib/sharing";
import type { Library, Locale } from "@/lib/types";
import { mobileText } from "@/locales/mobile";

function shelfName(library: Library, locale: Locale) {
  if (library.kind === "inbox") return mobileText[locale].inbox;
  return library.visibility === "private" ? library.title : `👥 ${library.title}`;
}

function ordered(libraries: Library[]) {
  return [...libraries].sort(
    (a, b) => Number(b.kind === "inbox") - Number(a.kind === "inbox") || b.lastOpenedAt.localeCompare(a.lastOpenedAt),
  );
}

const strip = "-mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]";

export function MobileTabBar({ onCapture }: { onCapture: () => void }) {
  const { t, locale } = useApp();
  const pathname = usePathname();
  const m = mobileText[locale];
  // The note editor keeps its own Save bar at the bottom.
  if (pathname.startsWith("/thoughts/")) return null;
  const tab = (href: string, label: string, Icon: typeof Home) => {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-medium ${active ? "text-accent" : "text-muted"}`}
      >
        <Icon size={22} aria-hidden="true" />
        <span className="max-w-full truncate">{label}</span>
      </Link>
    );
  };
  return (
    <nav aria-label={m.tabs} data-testid="mobile-tabs" className="mobile-tabs fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface lg:hidden">
      {tab("/dashboard", m.home, Home)}
      {tab("/thoughts", m.notes, BookOpen)}
      <button type="button" aria-label={t.app.quickCapture} onClick={onCapture} className="grid place-items-center">
        <span className="grid size-12 place-items-center rounded-full bg-accent text-accent-ink">
          <Plus size={24} aria-hidden="true" />
        </span>
      </button>
      {tab("/libraries", m.shelves, ShelfIcon)}
      {tab("/search", m.search, Search)}
    </nav>
  );
}

export function MobileShelves() {
  const { t, locale, libraries, notes } = useApp();
  const m = mobileText[locale];
  if (libraries.length === 0) return null;
  return (
    <section aria-label={m.shelves} className="grid gap-2 lg:hidden">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-medium">{m.shelves}</h2>
        <Link href="/libraries" className="flex min-h-11 items-center text-sm text-accent">{t.app.all}</Link>
      </div>
      <div className={`${strip} snap-x scroll-px-4`}>
        {ordered(libraries).map((library) => {
          const count = notes.filter((note) => note.libraryId === library.id).length;
          return (
            <Link
              key={library.id}
              href={`/libraries/${library.id}`}
              className="panel mobile-shelf grid w-36 shrink-0 snap-start content-between gap-3 p-3"
              style={{ "--shelf": library.color } as CSSProperties}
            >
              <span className="line-clamp-2 text-sm font-medium">{shelfName(library, locale)}</span>
              <span className="text-xs text-muted">{count} {countLabel(count, locale, "thoughts")}</span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

/** One-tap shelf choice. With `capture`, Inbox comes first and shared shelves last. */
export function ShelfChips({ value, onChange, capture = false }: { value: string; onChange: (id: string) => void; capture?: boolean }) {
  const { user, locale, libraries } = useApp();
  const m = mobileText[locale];
  const shelves = ordered(libraries);
  if (capture) shelves.sort((a, b) => Number(!isPrivateLibrary(a, user?.id)) - Number(!isPrivateLibrary(b, user?.id)));
  const options = shelves.map((library) => ({ id: library.id, name: shelfName(library, locale) }));
  if (!capture) options.unshift({ id: "all", name: m.allShelves });
  const selected = value || options[0]?.id;
  return (
    <div role="group" aria-label={m.chooseShelf} className={`${strip} lg:hidden ${capture ? "mt-3" : ""}`}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={selected === option.id}
          onClick={() => onChange(option.id)}
          className={`min-h-11 max-w-48 shrink-0 truncate rounded-full px-4 text-sm ${selected === option.id ? "bg-accent text-accent-ink" : "bg-accent-soft text-ink"}`}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}
