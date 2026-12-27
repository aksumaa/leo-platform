"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useApp } from "@/components/providers/app-provider";

export function useDrawer(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) closeRef.current();
    };
    const desktop = window.matchMedia("(min-width: 1024px)");
    const onResize = () => {
      if (desktop.matches) closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    desktop.addEventListener("change", onResize);
    return () => {
      root.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", onResize);
    };
  }, [open]);
}

export function MobileMenu({ children, brand }: { children: ReactNode; brand: ReactNode }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useDrawer(open, () => {
    setOpen(false);
    trigger.current?.focus();
  });

  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>("[data-close]")?.focus();
  }, [open]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="grid size-11 shrink-0 place-items-center rounded-full text-ink lg:hidden"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={t.landing.openMenu}
      >
        <Menu size={22} aria-hidden="true" />
      </button>
      {open ? createPortal(
        <div className="fixed inset-0 z-50 lg:hidden" data-mobile-drawer="">
          <div className="absolute inset-0 bg-[#12081f]/40" aria-hidden="true" onClick={close} />
          <div
            ref={panel}
            id={id}
            role="dialog"
            aria-modal="true"
            aria-label={t.landing.mainNav}
            className="mobile-drawer absolute inset-y-0 right-0 flex w-[min(20rem,88vw)] flex-col gap-4 overflow-y-auto border-l border-line bg-surface p-4 text-ink shadow-[var(--shadow)]"
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("a[href]")) close();
            }}
          >
            <div className="flex items-center justify-between gap-2">
              {brand}
              <button
                type="button"
                data-close=""
                className="grid size-11 shrink-0 place-items-center rounded-full text-ink"
                onClick={() => {
                  close();
                  trigger.current?.focus();
                }}
                aria-label={t.landing.closeMenu}
              >
                <X size={22} aria-hidden="true" />
              </button>
            </div>
            {children}
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
