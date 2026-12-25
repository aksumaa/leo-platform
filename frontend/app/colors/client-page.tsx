"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Logo } from "@/components/brand/logo";
import { PreferenceControls } from "@/components/layout/preference-controls";
import { useApp } from "@/components/providers/app-provider";
import { PALETTES, PALETTE_STORAGE_KEY, isPaletteId, type PaletteConcept, type PaletteId } from "@/lib/palettes";

function paletteVars(palette: PaletteConcept): CSSProperties {
  return {
    ["--p-bg" as string]: palette.background,
    ["--p-surface" as string]: palette.surface,
    ["--p-text" as string]: palette.text,
    ["--p-muted" as string]: palette.muted,
    ["--p-line" as string]: palette.line,
    ["--p-primary" as string]: palette.primary,
    ["--p-secondary" as string]: palette.secondary,
    ["--p-accent" as string]: palette.accent,
    ["--p-button" as string]: palette.button,
    ["--p-button-text" as string]: palette.buttonText,
    ["--p-button-2" as string]: palette.buttonSecondary,
    ["--p-button-2-text" as string]: palette.buttonSecondaryText,
    ["--p-card" as string]: palette.card,
    ["--p-card-border" as string]: palette.cardBorder,
    ["--p-glow" as string]: palette.glow,
  };
}

function Swatch({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-2">
      <span className="h-12 rounded-2xl border border-black/5" style={{ background: value }} />
      <p className="text-xs font-medium">{label}</p>
      <p className="text-[11px] uppercase tracking-wide opacity-70">{value}</p>
    </div>
  );
}

function LandingPreview({ palette }: { palette: PaletteConcept }) {
  return (
    <div className="overflow-hidden rounded-[28px] border" style={{ background: "var(--p-bg)", borderColor: "var(--p-line)", color: "var(--p-text)" }}>
      <div className="flex items-center justify-between px-5 py-4">
        <p className="text-sm font-semibold tracking-[0.18em]">LEO</p>
        <span className="rounded-full px-3 py-1 text-xs font-medium" style={{ background: "var(--p-button)", color: "var(--p-button-text)" }}>
          Get Started
        </span>
      </div>
      <div className="grid gap-5 px-5 pb-5 md:grid-cols-[1.05fr_0.95fr]">
        <div className="grid content-center gap-3">
          <p className="text-xs font-medium uppercase tracking-[0.16em]" style={{ color: "var(--p-primary)" }}>
            Personal knowledge
          </p>
          <h3 className="display text-3xl leading-none md:text-4xl">Everything you think. One place.</h3>
          <p className="text-sm leading-6" style={{ color: "var(--p-muted)" }}>
            Capture a thought, keep it in a private library, and return when you are ready to write or learn.
          </p>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full px-4 py-2 text-sm font-medium" style={{ background: "var(--p-button)", color: "var(--p-button-text)" }}>
              Create your space
            </span>
            <span className="rounded-full px-4 py-2 text-sm font-medium" style={{ background: "var(--p-button-2)", color: "var(--p-button-2-text)" }}>
              Explore LEO
            </span>
          </div>
        </div>
        <div className="relative min-h-52 overflow-hidden rounded-[22px]">
          <Image src="/landing/journal-hands.jpg" alt="Hands writing a personal note in an open journal" fill className="object-cover" sizes="(max-width: 768px) 100vw, 40vw" />
          <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, transparent, ${palette.secondary}99)` }} />
          <p className="absolute bottom-4 left-4 right-4 text-sm text-white">A quiet desk, a notebook, and the first sentence of a personal archive.</p>
        </div>
      </div>
    </div>
  );
}

function DashboardPreview({ palette }: { palette: PaletteConcept }) {
  return (
    <div className="overflow-hidden rounded-[28px] border" style={{ background: "var(--p-bg)", borderColor: "var(--p-line)", color: "var(--p-text)" }}>
      <div className="grid md:grid-cols-[150px_1fr]">
        <aside className="hidden gap-2 border-r p-4 md:grid" style={{ borderColor: "var(--p-line)", background: "var(--p-surface)" }}>
          {["Home", "Thoughts", "Libraries", "Books"].map((item, index) => (
            <span
              key={item}
              className="rounded-2xl px-3 py-2 text-xs font-medium"
              style={index === 0 ? { background: "var(--p-button)", color: "var(--p-button-text)" } : { color: "var(--p-muted)" }}
            >
              {item}
            </span>
          ))}
        </aside>
        <div className="grid gap-3 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs" style={{ color: "var(--p-muted)" }}>Good afternoon</p>
              <p className="display text-2xl">Amina</p>
            </div>
            <span className="rounded-full px-3 py-1 text-xs font-medium" style={{ background: "var(--p-accent)", color: palette.id === "fresh-modern" ? "#0F2A2A" : "#FFFFFF" }}>
              Quick Capture
            </span>
          </div>
          <div className="rounded-[22px] border p-4" style={{ background: "var(--p-card)", borderColor: "var(--p-card-border)" }}>
            <p className="text-sm" style={{ color: "var(--p-muted)" }}>Write a thought and save it to Inbox</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[22px] border p-4" style={{ background: "var(--p-card)", borderColor: "var(--p-card-border)" }}>
              <p className="text-sm font-medium">Recent thought</p>
              <p className="mt-2 text-sm" style={{ color: "var(--p-muted)" }}>The river walk belongs in Memories.</p>
            </div>
            <div className="rounded-[22px] border p-4" style={{ background: "var(--p-card)", borderColor: "var(--p-card-border)" }}>
              <p className="text-sm font-medium">Library</p>
              <p className="mt-2 text-sm" style={{ color: "var(--p-muted)" }}>Life Lessons · 4 notes</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function subscribePalette(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("leo-palette", onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("leo-palette", onStoreChange);
  };
}

function readStoredPalette(): PaletteId | null {
  const stored = window.localStorage.getItem(PALETTE_STORAGE_KEY);
  return isPaletteId(stored) ? stored : null;
}

export default function ColorsPage() {
  const { t } = useApp();
  const selected = useSyncExternalStore(subscribePalette, readStoredPalette, () => null);
  const [preview, setPreview] = useState<PaletteId | null>(null);
  const active = preview ?? selected ?? "electric-blue";
  const palette = useMemo(() => PALETTES.find((item) => item.id === active) ?? PALETTES[0], [active]);

  function choose(id: PaletteId) {
    window.localStorage.setItem(PALETTE_STORAGE_KEY, id);
    window.dispatchEvent(new Event("leo-palette"));
    setPreview(id);
  }

  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-4">
          <Logo />
          <div className="flex items-center gap-3">
            <PreferenceControls />
            <Link href="/" className="text-sm text-muted hover:text-ink">
              {t.palette.back}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-10">
        <div className="grid max-w-3xl gap-3">
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-accent">{t.palette.eyebrow}</p>
          <h1 className="display text-4xl text-navy md:text-6xl">{t.palette.title}</h1>
          <p className="text-lg leading-8 text-muted">{t.palette.body}</p>
        </div>

        {selected ? (
          <div className="panel p-4 text-sm">
            {t.palette.saved} <strong>{PALETTES.find((item) => item.id === selected)?.name}</strong>. {t.palette.savedBody}
          </div>
        ) : null}

        <div className="grid gap-3 md:grid-cols-4">
          {PALETTES.map((item) => {
            const current = item.id === active;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setPreview(item.id)}
                className={`rounded-[24px] border p-4 text-left transition ${current ? "border-accent shadow-[var(--shadow-soft)]" : "border-line bg-surface"}`}
              >
                <div className="mb-3 flex gap-1">
                  {[item.primary, item.secondary, item.accent, item.background].map((color) => (
                    <span key={color} className="h-6 flex-1 rounded-full" style={{ background: color }} />
                  ))}
                </div>
                <p className="text-xs text-muted">{item.letter}</p>
                <p className="font-medium">{item.name}</p>
              </button>
            );
          })}
        </div>

        <section className="grid gap-6" style={paletteVars(palette)}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-muted">
                {palette.letter} · {palette.name}
              </p>
              <h2 className="display text-3xl text-navy">{palette.mood}</h2>
            </div>
            <button
              type="button"
              onClick={() => choose(palette.id)}
              className="rounded-full px-5 py-2.5 text-sm font-medium text-white"
              style={{ background: palette.button }}
            >
              {selected === palette.id ? t.palette.selected : t.palette.select}
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-5">
            <Swatch label={t.palette.primary} value={palette.primary} />
            <Swatch label={t.palette.secondary} value={palette.secondary} />
            <Swatch label={t.palette.accent} value={palette.accent} />
            <Swatch label={t.palette.background} value={palette.background} />
            <Swatch label={t.palette.text} value={palette.text} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="panel grid gap-3 p-5">
              <p className="text-sm text-muted">{t.palette.buttons}</p>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full px-4 py-2 text-sm font-medium" style={{ background: palette.button, color: palette.buttonText }}>
                  {t.palette.primaryButton}
                </span>
                <span className="rounded-full px-4 py-2 text-sm font-medium" style={{ background: palette.buttonSecondary, color: palette.buttonSecondaryText }}>
                  {t.palette.secondaryButton}
                </span>
              </div>
            </div>
            <div className="rounded-[22px] border p-5" style={{ background: palette.card, borderColor: palette.cardBorder, color: palette.text }}>
              <p className="text-sm" style={{ color: palette.muted }}>{t.palette.cards}</p>
              <p className="mt-2 font-medium">{t.palette.cardTitle}</p>
              <p className="mt-1 text-sm" style={{ color: palette.muted }}>{t.palette.cardBody}</p>
            </div>
          </div>

          <div className="grid gap-4">
            <p className="text-sm text-muted">{t.palette.landingPreview}</p>
            <LandingPreview palette={palette} />
            <p className="text-sm text-muted">{t.palette.dashboardPreview}</p>
            <DashboardPreview palette={palette} />
          </div>
        </section>
      </main>
    </div>
  );
}
