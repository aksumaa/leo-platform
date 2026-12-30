"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { formatSize, loadCoins, signed, USAGE_EVENT, type CoinEntry, type Feature, type Meter, type PlanState } from "@/lib/coins";
import { formatDate } from "@/lib/format";
import { fill } from "@/lib/voice";
import { coinsLabel, coinsText, type CoinsDictionary } from "@/locales/coins";
import type { Locale } from "@/lib/types";

export function meterText(c: CoinsDictionary, feature: Feature, meter: Meter): string {
  const show = (value: number) => (feature === "storage" ? formatSize(value) : value);
  return fill(c.left, { left: show(meter.remaining), limit: show(meter.limit) });
}

export function planText(c: CoinsDictionary, state: PlanState, locale: Locale): string {
  if (state.unlimited_pro) return c.proForever;
  if (state.pro_until) return fill(c.proUntil, { date: formatDate(state.pro_until, locale) });
  return c[state.plan];
}

/** Compact remaining quota next to the feature that spends it. */
export function UsageHint({ feature }: { feature: Feature }) {
  const c = coinsText[useApp().locale];
  const [meter, setMeter] = useState<Meter | null>(null);

  useEffect(() => {
    let live = true;
    const load = () => {
      loadCoins(true)
        .then((data) => {
          if (live) setMeter(data.usage?.[feature] ?? null);
        })
        .catch(() => undefined);
    };
    load();
    window.addEventListener(USAGE_EVENT, load);
    return () => {
      live = false;
      window.removeEventListener(USAGE_EVENT, load);
    };
  }, [feature]);

  if (!meter) return null;
  return (
    <p data-testid={`usage-${feature}`} className="mt-1 text-sm text-muted">
      {c[feature]}: <span className={meter.remaining === 0 ? "text-danger" : "text-ink"}>{meterText(c, feature, meter)}</span>
      {" · "}
      <Link href="/coins" className="text-accent underline-offset-2 hover:underline">
        {c.details}
      </Link>
    </p>
  );
}

export function UsageMeters({ usage }: { usage: PlanState["usage"] }) {
  const c = coinsText[useApp().locale];
  const features: Feature[] = ["assistant", "transcription", "storage"];
  return (
    <div className="grid gap-4">
      {features.map((feature) => {
        const meter = usage[feature];
        const share = meter.limit > 0 ? Math.min(100, (meter.used / meter.limit) * 100) : 100;
        return (
          <div key={feature} className="grid gap-1.5" data-testid={`meter-${feature}`}>
            <div className="flex flex-wrap justify-between gap-x-3 text-sm">
              <span className="font-medium">{c[feature]}</span>
              <span className={meter.remaining === 0 ? "text-danger" : "text-muted"}>{meterText(c, feature, meter)}</span>
            </div>
            <div
              role="progressbar"
              aria-label={c[feature]}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(share)}
              className="h-2 overflow-hidden rounded-full bg-accent-soft"
            >
              <div className={`h-full rounded-full ${meter.remaining === 0 ? "bg-danger" : "bg-accent"}`} style={{ width: `${share}%` }} />
            </div>
            {feature === "storage" ? (
              <p className="text-xs text-muted">{fill(c.used, { used: formatSize(meter.used), limit: formatSize(meter.limit) })}</p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function CoinHistory({ entries }: { entries: CoinEntry[] }) {
  const { locale } = useApp();
  const c = coinsText[locale];
  if (entries.length === 0) return <p className="text-sm text-muted">{c.empty}</p>;
  return (
    <ul className="grid gap-2 text-sm" aria-label={c.history}>
      {entries.map((entry) => (
        <li key={entry.id} className="flex justify-between gap-3 border-b border-line pb-2 last:border-0">
          <div className="min-w-0">
            <p className="font-medium">{coinsLabel(c, `r_${entry.reason}`, entry.reason)}</p>
            {entry.note ? <p className="break-words">{entry.note}</p> : null}
            <p className="text-xs text-muted">{formatDate(entry.created_at, locale)}</p>
          </div>
          <div className="shrink-0 text-right">
            <p className={`font-semibold ${entry.amount < 0 ? "text-danger" : "text-accent"}`}>{signed(entry.amount)}</p>
            <p className="text-xs text-muted">{fill(c.after, { count: entry.balance_after })}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
