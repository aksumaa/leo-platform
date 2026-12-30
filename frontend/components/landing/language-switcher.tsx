"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useApp } from "@/components/providers/app-provider";
import type { Locale } from "@/lib/types";

const options: { code: Locale; label: string; name: string }[] = [
  { code: "uz", label: "UZ", name: "O‘zbekcha" },
  { code: "ru", label: "RU", name: "Русский" },
  { code: "en", label: "EN", name: "English" },
];

function Flag({ code }: { code: Locale }) {
  const clip = useId();
  return (
    <svg viewBox="0 0 24 16" width="18" height="12" aria-hidden="true" className="shrink-0 rounded-[2px] ring-1 ring-black/10">
      <clipPath id={clip}>
        <rect width="24" height="16" rx="2" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        {code === "uz" ? (
          <>
            <rect width="24" height="5" fill="#0099b5" />
            <rect y="5" width="24" height="6" fill="#ce1126" />
            <rect y="5.6" width="24" height="4.8" fill="#fff" />
            <rect y="11" width="24" height="5" fill="#1eb53a" />
            <circle cx="3.4" cy="2.5" r="1.7" fill="#fff" />
            <circle cx="4.1" cy="2.5" r="1.5" fill="#0099b5" />
            <g fill="#fff">
              <circle cx="6.4" cy="1.6" r="0.45" />
              <circle cx="7.8" cy="1.6" r="0.45" />
              <circle cx="6.4" cy="3.3" r="0.45" />
              <circle cx="7.8" cy="3.3" r="0.45" />
            </g>
          </>
        ) : null}
        {code === "ru" ? (
          <>
            <rect width="24" height="16" fill="#fff" />
            <rect y="5.33" width="24" height="5.34" fill="#0039a6" />
            <rect y="10.67" width="24" height="5.33" fill="#d52b1e" />
          </>
        ) : null}
        {code === "en" ? (
          <>
            <rect width="24" height="16" fill="#012169" />
            <path d="M0 0L24 16M24 0L0 16" stroke="#fff" strokeWidth="3.2" />
            <path d="M0 0L24 16M24 0L0 16" stroke="#c8102e" strokeWidth="1.2" />
            <path d="M12 0V16M0 8H24" stroke="#fff" strokeWidth="5" />
            <path d="M12 0V16M0 8H24" stroke="#c8102e" strokeWidth="3" />
          </>
        ) : null}
      </g>
    </svg>
  );
}

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useApp();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();
  const current = options.find((option) => option.code === locale) ?? options[2];

  useEffect(() => {
    if (!open) return;
    const index = options.findIndex((option) => option.code === locale);
    items.current[Math.max(index, 0)]?.focus();
    const onPointer = (event: globalThis.PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open, locale]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  const onMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = items.current.findIndex((item) => item === document.activeElement);
    const focusAt = (next: number) => {
      event.preventDefault();
      items.current[(next + options.length) % options.length]?.focus();
    };
    if (event.key === "ArrowDown") focusAt(index + 1);
    else if (event.key === "ArrowUp") focusAt(index - 1);
    else if (event.key === "Home") focusAt(0);
    else if (event.key === "End") focusAt(options.length - 1);
    else if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") setOpen(false);
  };

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${t.app.language}: ${current.label} (${current.name})`}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface px-2 text-ink"
      >
        <Flag code={current.code} />
        <span className="text-[11px] leading-none font-semibold tracking-wide">{current.label}</span>
        <ChevronDown size={11} aria-hidden="true" className="text-muted" />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={t.app.language}
          onKeyDown={onMenuKey}
          className="absolute right-0 z-50 mt-2 max-lg:right-auto max-lg:left-0 grid min-w-20 gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-[var(--shadow)]"
        >
          {options.map((option, index) => (
            <button
              key={option.code}
              ref={(node) => {
                items.current[index] = node;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={option.code === locale}
              aria-label={`${option.label} (${option.name})`}
              lang={option.code}
              tabIndex={-1}
              onClick={() => {
                setLocale(option.code);
                close();
              }}
              className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-ink hover:bg-accent-soft focus:bg-accent-soft ${option.code === locale ? "bg-accent-soft" : ""}`}
            >
              <Flag code={option.code} />
              <span className="text-[11px] leading-none font-semibold tracking-wide">{option.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
