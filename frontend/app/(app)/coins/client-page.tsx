"use client";

import { Coins, Copy, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CoinHistory, planText, UsageMeters } from "@/components/coins/usage";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState, Notice } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import { ApiError } from "@/lib/client";
import { formatSize, loadCoins, redeemPro, type CoinsState, type Plan } from "@/lib/coins";
import { createId } from "@/lib/ids";
import { openTelegramDeepLink } from "@/lib/telegram";
import { fill } from "@/lib/voice";
import { coinsLabel, coinsText } from "@/locales/coins";

function InviteLink({ label, url }: { label: string; url: string }) {
  const c = coinsText[useApp().locale];

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast(c.copied);
    } catch {
      toast(c.copyFailed, { tone: "danger" });
    }
  }

  function share() {
    const target = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(c.shareText)}`;
    if (!openTelegramDeepLink(target)) window.open(target, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="grid gap-2 text-sm" role="group" aria-label={label}>
      <span className="text-muted">{label}</span>
      <Input readOnly value={url} aria-label={label} onFocus={(event) => event.target.select()} />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void copy()}>
          <Copy size={14} aria-hidden="true" />
          {c.copy}
        </Button>
        <Button variant="ghost" onClick={share}>
          <Send size={14} aria-hidden="true" />
          {c.share}
        </Button>
      </div>
    </div>
  );
}

export default function CoinsPage() {
  const { t, locale } = useApp();
  const c = coinsText[locale];
  const [data, setData] = useState<CoinsState | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  // Kept after an unclear failure so a retry cannot charge twice.
  const requestId = useRef<string | null>(null);

  useEffect(() => {
    let live = true;
    loadCoins()
      .then((value) => {
        if (live) setData(value);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  async function getPro() {
    if (!data || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    requestId.current ??= createId("pro");
    try {
      setData(await redeemPro(requestId.current, data.redeemed_this_month));
      requestId.current = null;
      toast(fill(c.done, { days: data.rules.redeem_days }));
    } catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      setError(code ? coinsLabel(c, `e_${code}`, c.failed) : c.failed);
      if (code) {
        requestId.current = null;
        await loadCoins(true).then(setData).catch(() => undefined);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (failed) {
    return (
      <EmptyState
        title={c.title}
        body={c.loadFailed}
        action={
          <Button
            onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            {t.app.retry}
          </Button>
        }
      />
    );
  }
  if (!data) return <LoadingState label={t.app.loading} />;

  const { rules, usage } = data;
  const missing = rules.redeem_cost - data.balance;
  const exhausted = data.redeemed_this_month >= rules.redeem_per_month;
  const blocker = exhausted ? c.e_monthly_limit : missing > 0 ? fill(c.need, { count: missing }) : null;
  const resetTime = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }).format(new Date(usage.resets_at));

  return (
    <div className="mx-auto grid max-w-3xl grid-cols-1 gap-5">
      <div>
        <h1 className="display text-4xl">{c.title}</h1>
        <p className="mt-2 text-muted">{c.intro}</p>
      </div>

      <section className="panel grid gap-4 p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted">{c.balance}</p>
            <p className="flex items-center gap-2 text-3xl font-semibold text-navy" data-testid="coin-balance">
              <Coins className="text-accent" aria-hidden="true" />
              {fill(c.coins, { count: data.balance })}
            </p>
          </div>
          <div>
            <p className="text-sm text-muted">{c.plan}</p>
            <p className="font-medium" data-testid="coin-plan">{planText(c, data, locale)}</p>
          </div>
        </div>
        {data.unlimited_pro ? null : (
          <div className="grid gap-3 border-t border-line pt-4">
            <div>
              <p className="font-medium">{fill(c.offer, { cost: rules.redeem_cost, days: rules.redeem_days })}</p>
              <p className="mt-1 text-sm text-muted">
                {fill(c.offerNote, { max: rules.redeem_per_month, used: data.redeemed_this_month })}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button disabled={busy || blocker !== null} onClick={() => void getPro()}>
                {busy ? c.getting : c.getPro}
              </Button>
              {blocker ? <p className="text-sm text-muted">{blocker}</p> : null}
            </div>
            {error && error !== blocker ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          </div>
        )}
      </section>

      <section className="panel grid gap-4 p-5">
        <h2 className="font-semibold text-navy">{c.usage}</h2>
        <UsageMeters usage={usage} />
        {usage.storage.used > usage.storage.limit ? <Notice>{c.over}</Notice> : null}
        <p className="text-xs leading-5 text-muted">
          {fill(c.resets, { time: resetTime })} {c.kept}
        </p>
      </section>

      <section className="panel grid grid-cols-1 gap-4 p-5">
        <div>
          <h2 className="font-semibold text-navy">{c.invite}</h2>
          <p className="mt-1 text-sm text-muted">{fill(c.inviteBody, { bonus: rules.referral, days: rules.referral_days })}</p>
        </div>
        <InviteLink label={c.webLink} url={data.links.web} />
        {data.links.telegram ? <InviteLink label={c.botLink} url={data.links.telegram} /> : null}
        <p className="text-sm">{fill(c.counts, data.referrals)}</p>
      </section>

      <section className="panel grid gap-4 p-5">
        <h2 className="font-semibold text-navy">{c.plans}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {(["free", "pro"] as Plan[]).map((plan) => (
            <div key={plan} className={`grid gap-1 rounded-2xl border p-4 text-sm ${data.plan === plan ? "border-accent" : "border-line"}`}>
              <p className="mb-1 flex items-center justify-between font-semibold">
                {c[plan]}
                {data.plan === plan ? <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs text-accent-ink">{c.current}</span> : null}
              </p>
              <p>{fill(c.perDayAi, { count: data.plans[plan].assistant })}</p>
              <p>{fill(c.perDayVoice, { count: data.plans[plan].transcription })}</p>
              <p>{fill(c.storageOf, { size: formatSize(data.plans[plan].storage) })}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="panel grid gap-4 p-5">
        <h2 className="font-semibold text-navy">{c.history}</h2>
        <CoinHistory entries={data.history} />
      </section>
    </div>
  );
}
