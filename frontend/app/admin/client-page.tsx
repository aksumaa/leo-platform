"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CoinHistory, planText, UsageMeters } from "@/components/coins/usage";
import { Logo } from "@/components/brand/logo";
import { PreferenceControls } from "@/components/layout/preference-controls";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/confirm";
import { LoadingState, Notice } from "@/components/ui/empty-state";
import { Field, Input, Select } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import {
  adminFetch,
  formatBytes,
  formatCost,
  generateTotpSecret,
  getAdminToken,
  setAdminToken,
  type AdminActivity,
  type AdminAuditEntry,
  type AdminErrors,
  type AdminOverview,
  type AdminReportPage,
  type AdminReportPerson,
  type AdminUsage,
  type AdminUser,
  type AdminUserDetail,
  type AdminUserPage,
} from "@/lib/admin";
import { ApiError } from "@/lib/client";
import { signed, type AdminCoins, type AdminCoinsOverview, type AdminReferral } from "@/lib/coins";
import { createId } from "@/lib/ids";
import { coinsLabel, coinsText } from "@/locales/coins";
import { formatDate, formatDateTime, formatRelative } from "@/lib/format";
import { fill } from "@/lib/voice";
import { monitoringText } from "@/locales/monitoring";
import type { AdminDictionary } from "@/locales/admin";

type Key = keyof AdminDictionary;
type Tab = "overview" | "users" | "coins" | "reports" | "errors" | "audit";
type Screen = "loading" | "error" | "setup" | "login" | "panel";

function label(a: AdminDictionary, key: string, fallback: string): string {
  return (a as Record<string, string>)[key] ?? fallback;
}

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm text-danger">
      {children}
    </p>
  );
}

export default function AdminPage() {
  const { t } = useApp();
  const a = t.admin;
  const [screen, setScreen] = useState<Screen>("loading");
  const [attempt, setAttempt] = useState(0);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    let live = true;
    adminFetch<{ configured: boolean }>("/status")
      .then(({ configured }) => {
        if (live) setScreen(!configured ? "setup" : getAdminToken() ? "panel" : "login");
      })
      .catch(() => {
        if (live) setScreen("error");
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  const endSession = useCallback((wasExpired: boolean) => {
    setAdminToken(null);
    setExpired(wasExpired);
    setScreen("login");
  }, []);
  const onExpired = useCallback(() => endSession(true), [endSession]);

  async function signOut() {
    await adminFetch("/logout", "POST").catch(() => undefined);
    endSession(false);
  }

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <div className="flex flex-wrap items-center gap-2">
          <PreferenceControls />
          {screen === "panel" ? (
            <Button variant="secondary" onClick={signOut}>
              {a.signOut}
            </Button>
          ) : null}
        </div>
      </header>
      <main className="grid min-w-0 gap-6">
        <h1 className="display text-3xl text-navy sm:text-4xl">{a.title}</h1>
        {screen === "loading" ? <LoadingState label={a.loading} /> : null}
        {screen === "error" ? (
          <Failure
            onRetry={() => {
              setScreen("loading");
              setAttempt((value) => value + 1);
            }}
          />
        ) : null}
        {screen === "setup" ? <Setup /> : null}
        {screen === "login" ? (
          <Login
            expired={expired}
            onDone={(token) => {
              setAdminToken(token);
              setExpired(false);
              setScreen("panel");
            }}
          />
        ) : null}
        {screen === "panel" ? <Panel onExpired={onExpired} /> : null}
      </main>
    </div>
  );
}

function Failure({ onRetry }: { onRetry: () => void }) {
  const a = useApp().t.admin;
  return (
    <div className="panel grid justify-items-start gap-3 p-5">
      <ErrorText>{a.failed}</ErrorText>
      <Button variant="secondary" onClick={onRetry}>
        {a.retry}
      </Button>
    </div>
  );
}

function Setup() {
  const a = useApp().t.admin;
  const [secret, setSecret] = useState("");
  return (
    <section className="panel grid max-w-xl justify-items-start gap-4 p-6">
      <h2 className="text-lg font-semibold text-navy">{a.setupTitle}</h2>
      <p className="text-sm leading-6 break-words text-muted">{a.setupBody}</p>
      {secret ? (
        <div className="grid w-full gap-3">
          <p className="text-sm leading-6 text-muted">{a.generated}</p>
          <code className="rounded-2xl border border-line bg-accent-soft px-4 py-3 text-sm break-all">{secret}</code>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              onClick={() =>
                navigator.clipboard.writeText(secret).then(
                  () => toast(a.copied),
                  () => toast(a.failed, { tone: "danger" }),
                )
              }
            >
              {a.copy}
            </Button>
            <a className="text-sm text-accent underline" href={`otpauth://totp/LEO:admin?secret=${secret}&issuer=LEO`}>
              {a.openApp}
            </a>
          </div>
        </div>
      ) : (
        <Button onClick={() => setSecret(generateTotpSecret())}>{a.generate}</Button>
      )}
    </section>
  );
}

function Login({ expired, onDone }: { expired: boolean; onDone: (token: string) => void }) {
  const a = useApp().t.admin;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await adminFetch<{ token: string }>("/login", "POST", { email, password, code });
      onDone(result.token);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setError(status === 401 ? "invalid" : status === 429 ? "locked" : "failed");
      setCode("");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel grid w-full max-w-md gap-4 p-6">
      <p className="text-sm leading-6 text-muted">{a.loginBody}</p>
      {expired ? <Notice>{a.expired}</Notice> : null}
      <Field label={a.email}>
        <Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label={a.password}>
        <Input
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Field label={a.code}>
        <Input
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        />
      </Field>
      {error ? <ErrorText>{a[error]}</ErrorText> : null}
      <Button type="submit" disabled={busy}>
        {busy ? a.signingIn : a.signIn}
      </Button>
    </form>
  );
}

function useAdminData<T>(path: string, onExpired: () => void) {
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<{ key: string; data?: T; failed?: boolean }>({ key: "" });
  const key = `${version}:${path}`;

  useEffect(() => {
    let live = true;
    adminFetch<T>(path)
      .then((data) => {
        if (live) setState({ key, data });
      })
      .catch((err) => {
        if (!live) return;
        if (err instanceof ApiError && err.status === 401) onExpired();
        else setState({ key, failed: true });
      });
    return () => {
      live = false;
    };
  }, [key, path, onExpired]);

  const current = state.key === key ? state : null;
  return {
    data: current?.data,
    failed: Boolean(current?.failed),
    reload: () => setVersion((value) => value + 1),
    replace: (data: T) => setState({ key, data }),
  };
}

function Panel({ onExpired }: { onExpired: () => void }) {
  const { t, locale } = useApp();
  const a = t.admin;
  const [tab, setTab] = useState<Tab>("overview");
  const tabs: [Tab, string][] = [
    ["overview", a.tabOverview],
    ["users", a.tabUsers],
    ["coins", coinsText[locale].adminTab],
    ["reports", a.tabReports],
    ["errors", monitoringText[locale].tab],
    ["audit", a.tabAudit],
  ];
  return (
    <>
      <div role="tablist" className="flex flex-wrap gap-2">
        {tabs.map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-full px-4 py-2 text-sm font-medium ${tab === id ? "bg-accent text-accent-ink" : "bg-accent-soft text-ink"}`}
          >
            {name}
          </button>
        ))}
      </div>
      {tab === "overview" ? <Overview onExpired={onExpired} /> : null}
      {tab === "users" ? <Users onExpired={onExpired} /> : null}
      {tab === "coins" ? <CoinsOverview onExpired={onExpired} /> : null}
      {tab === "reports" ? <Reports onExpired={onExpired} /> : null}
      {tab === "errors" ? <Errors onExpired={onExpired} /> : null}
      {tab === "audit" ? <Audit onExpired={onExpired} /> : null}
    </>
  );
}

function Stat({ name, value, hint }: { name: string; value: ReactNode; hint?: string }) {
  return (
    <div className="panel grid content-start gap-1 p-4">
      <p className="text-xs text-muted">{name}</p>
      <p className="text-2xl font-semibold text-navy">{value}</p>
      {hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel grid content-start gap-3 p-5">
      <h2 className="font-semibold text-navy">{title}</h2>
      {children}
    </section>
  );
}

function UsageStats({ usage, recent, uploads, bytes }: { usage: AdminUsage; recent: AdminUsage; uploads: number; bytes: number }) {
  const a = useApp().t.admin;
  return (
    <>
      <Stat name={a.voice} value={usage.voice_minutes} hint={fill(a.last30, { value: recent.voice_minutes })} />
      <Stat name={a.uploads} value={uploads} hint={formatBytes(bytes)} />
      <Stat name={a.cost} value={formatCost(usage.ai_cost_usd)} hint={fill(a.last30, { value: formatCost(recent.ai_cost_usd) })} />
    </>
  );
}

function Breakdown({ content, activity, unpriced }: { content: Record<string, number>; activity: AdminActivity[]; unpriced: number }) {
  const a = useApp().t.admin;
  return (
    <>
      {unpriced > 0 ? <Notice>{fill(a.unpriced, { count: unpriced })}</Notice> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <Section title={a.content}>
          <dl className="grid gap-2 text-sm">
            {Object.entries(content).map(([key, count]) => (
              <div key={key} className="flex justify-between gap-3 border-b border-line pb-2 last:border-0">
                <dt className="text-muted">{label(a, key, key)}</dt>
                <dd className="font-medium">{count}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted">{a.privacy}</p>
        </Section>
        <Section title={a.activity}>
          {activity.length === 0 ? <p className="text-sm text-muted">{a.noActivity}</p> : null}
          <ul className="grid gap-2 text-sm">
            {activity.map((item) => (
              <li key={item.feature} className="flex justify-between gap-3 border-b border-line pb-2 last:border-0">
                <div>
                  <p>{label(a, `f_${item.feature}`, item.feature)}</p>
                  {item.tokens > 0 ? <p className="text-xs text-muted">{fill(a.tokens, { count: item.tokens.toLocaleString() })}</p> : null}
                </div>
                <div className="text-right">
                  <p className="font-medium">{item.count}</p>
                  {item.ai_cost_usd > 0 ? <p className="text-xs text-muted">{formatCost(item.ai_cost_usd)}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </>
  );
}

function Overview({ onExpired }: { onExpired: () => void }) {
  const { t, locale } = useApp();
  const a = t.admin;
  const { data, failed, reload } = useAdminData<AdminOverview>("/overview", onExpired);
  if (failed) return <Failure onRetry={reload} />;
  if (!data) return <LoadingState label={a.loading} />;
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat name={a.totalUsers} value={data.users.total} />
        <Stat name={a.new7} value={data.users.new_7d} />
        <Stat name={a.active7} value={data.users.active_7d} />
        <Stat name={a.proUsers} value={data.users.pro} />
        <Stat name={a.blockedUsers} value={data.users.blocked} />
        <UsageStats usage={data.usage} recent={data.usage_30d} uploads={data.uploads} bytes={data.upload_bytes} />
      </div>
      <p className="text-sm text-muted">
        {data.metered_since ? fill(a.since, { date: formatDate(data.metered_since, locale) }) : a.notSince}
      </p>
      <Breakdown content={data.content} activity={data.activity} unpriced={data.usage.unpriced_calls} />
      <div>
        <Button variant="secondary" onClick={reload}>
          {a.refresh}
        </Button>
      </div>
    </div>
  );
}

function Badges({ user }: { user: AdminUser }) {
  const { t, locale } = useApp();
  const a = t.admin;
  return (
    <span className="flex flex-wrap gap-1.5 text-xs font-medium">
      <span className={`rounded-full px-2.5 py-0.5 ${user.plan === "pro" ? "bg-accent text-accent-ink" : "border border-line text-muted"}`}>
        {user.plan === "pro" ? a.pro : a.free}
      </span>
      <span className="rounded-full bg-accent-soft px-2.5 py-0.5">{fill(coinsText[locale].coins, { count: user.coins })}</span>
      {user.blocked ? <span className="rounded-full border border-current px-2.5 py-0.5 text-danger">{a.blocked}</span> : null}
    </span>
  );
}

function Fact({ name, value }: { name: string; value: ReactNode }) {
  return (
    <span className="grid content-start gap-0.5">
      <span className="text-xs text-muted">{name}</span>
      <span className="text-sm">{value}</span>
    </span>
  );
}

function Users({ onExpired }: { onExpired: () => void }) {
  const { t, locale } = useApp();
  const a = t.admin;
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [show, setShow] = useState("all");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(input.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [input]);

  const params = new URLSearchParams({ q: query, show, sort, page: String(page) });
  const { data, failed, reload } = useAdminData<AdminUserPage>(`/users?${params}`, onExpired);

  if (selected) {
    return (
      <UserDetail
        id={selected}
        onExpired={onExpired}
        onBack={() => {
          setSelected(null);
          reload();
        }}
      />
    );
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  return (
    <div className="grid min-w-0 gap-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem_14rem]">
        <Field label={a.search}>
          <Input type="search" maxLength={200} value={input} onChange={(e) => setInput(e.target.value)} />
        </Field>
        <Field label={a.filter}>
          <Select
            value={show}
            onChange={(e) => {
              setShow(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">{a.all}</option>
            <option value="pro">{a.proUsers}</option>
            <option value="blocked">{a.blockedUsers}</option>
          </Select>
        </Field>
        <Field label={a.sort}>
          <Select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="newest">{a.newest}</option>
            <option value="active">{a.active}</option>
            <option value="cost">{a.byCost}</option>
          </Select>
        </Field>
      </div>
      {failed ? <Failure onRetry={reload} /> : null}
      {!data && !failed ? <LoadingState label={a.loading} /> : null}
      {data ? (
        <>
          <p className="text-sm text-muted">{data.total ? fill(a.found, { count: data.total }) : a.noUsers}</p>
          <ul className="grid gap-3">
            {data.items.map((user) => (
              <li key={user.id}>
                <button
                  type="button"
                  onClick={() => setSelected(user.id)}
                  className="panel grid w-full grid-cols-2 gap-3 p-4 text-left transition hover:border-accent sm:grid-cols-3 lg:grid-cols-[minmax(0,2.2fr)_repeat(5,minmax(0,1fr))]"
                >
                  <span className="col-span-2 grid min-w-0 gap-1 sm:col-span-3 lg:col-span-1">
                    <span className="truncate font-medium text-navy">{user.full_name}</span>
                    <span className="truncate text-sm text-muted">{user.email ?? t.miniApp.noEmail}</span>
                    <Badges user={user} />
                  </span>
                  <Fact name={a.registered} value={formatDate(user.created_at, locale)} />
                  <Fact name={a.lastActive} value={user.last_active_at ? formatRelative(user.last_active_at, locale) : a.never} />
                  <Fact name={a.voice} value={user.voice_minutes} />
                  <Fact name={a.uploads} value={user.uploads} />
                  <Fact name={a.cost} value={formatCost(user.ai_cost_usd)} />
                </button>
              </li>
            ))}
          </ul>
          {pages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                {a.prev}
              </Button>
              <span className="text-sm text-muted">{fill(a.pageOf, { page, pages })}</span>
              <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                {a.next}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function UserDetail({ id, onBack, onExpired }: { id: string; onBack: () => void; onExpired: () => void }) {
  const { t, locale } = useApp();
  const a = t.admin;
  const { data, failed, reload, replace } = useAdminData<AdminUserDetail>(`/users/${id}`, onExpired);
  const [busy, setBusy] = useState(false);

  async function change(action: string, body: string, path: string, payload: unknown) {
    if (!data) return;
    const ok = await confirmAction({
      title: action,
      body: fill(body, { email: data.email ?? data.full_name }),
      confirmLabel: action,
      cancelLabel: a.cancel,
    });
    if (!ok) return;
    setBusy(true);
    try {
      replace(await adminFetch<AdminUserDetail>(`/users/${id}/${path}`, "PUT", payload));
      toast(a.saved);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else toast(a.failed, { tone: "danger" });
    } finally {
      setBusy(false);
    }
  }

  const pro = data?.plan === "pro";
  return (
    <div className="grid min-w-0 gap-4">
      <div>
        <Button variant="ghost" onClick={onBack}>
          ← {a.back}
        </Button>
      </div>
      {failed ? <Failure onRetry={reload} /> : null}
      {!data && !failed ? <LoadingState label={a.loading} /> : null}
      {data ? (
        <>
          <section className="panel grid gap-4 p-5">
            <div className="grid gap-1">
              <h2 className="text-xl font-semibold break-words text-navy">{data.full_name}</h2>
              <p className="text-sm break-all text-muted">{data.email ?? t.miniApp.noEmail}</p>
              <Badges user={data} />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Fact name={a.registered} value={formatDate(data.created_at, locale)} />
              <Fact name={a.lastActive} value={data.last_active_at ? formatRelative(data.last_active_at, locale) : a.never} />
              <Fact name={a.language} value={data.language.toUpperCase()} />
              <Fact name={a.telegram} value={data.telegram_linked ? a.linked : a.notLinked} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={pro ? "secondary" : "primary"}
                disabled={busy}
                onClick={() => change(pro ? a.remove : a.grant, pro ? a.removeBody : a.grantBody, "plan", { plan: pro ? "free" : "pro" })}
              >
                {pro ? a.remove : a.grant}
              </Button>
              <Button
                variant={data.blocked ? "secondary" : "danger"}
                disabled={busy}
                onClick={() =>
                  change(data.blocked ? a.unblock : a.block, data.blocked ? a.unblockBody : a.blockBody, "block", {
                    blocked: !data.blocked,
                  })
                }
              >
                {data.blocked ? a.unblock : a.block}
              </Button>
            </div>
            <p className="text-xs text-muted">{a.planNote}</p>
          </section>
          <div className="grid gap-3 sm:grid-cols-3">
            <UsageStats usage={data} recent={data.usage_30d} uploads={data.uploads} bytes={data.upload_bytes} />
          </div>
          <Breakdown content={data.content} activity={data.activity} unpriced={data.unpriced_calls} />
          <UserCoins
            key={data.plan}
            id={id}
            onExpired={onExpired}
            onBalance={(coins) => replace({ ...data, coins })}
          />
        </>
      ) : null}
    </div>
  );
}

function Reports({ onExpired }: { onExpired: () => void }) {
  const { t, locale } = useApp();
  const a = t.admin;
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [state, setState] = useState<"open" | "resolved">("open");
  const [busy, setBusy] = useState<string | null>(null);
  const { data, failed, reload } = useAdminData<AdminReportPage>(`/reports?page=${page}&state=${state}`, onExpired);

  async function resolve(id: string) {
    setBusy(id);
    try {
      await adminFetch(`/reports/${id}/resolve`, "POST");
      toast(a.reportResolved);
      if (page > 1 && data?.items.length === 1) setPage(page - 1);
      else reload();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else toast(a.failed, { tone: "danger" });
    } finally {
      setBusy(null);
    }
  }

  if (selected) {
    return (
      <UserDetail
        id={selected}
        onExpired={onExpired}
        onBack={() => {
          setSelected(null);
          reload();
        }}
      />
    );
  }
  if (failed) return <Failure onRetry={reload} />;
  if (!data) return <LoadingState label={a.loading} />;
  const pages = Math.max(1, Math.ceil(data.total / data.page_size));
  const person = (name: string, who: AdminReportPerson) => (
    <Fact
      name={name}
      value={
        <button type="button" className="text-left break-all text-accent underline" onClick={() => setSelected(who.id)}>
          {who.label}
          {who.blocked ? ` · ${a.blocked}` : ""}
        </button>
      }
    />
  );
  return (
    <Section title={a.tabReports}>
      <div className="flex flex-wrap gap-2">
        {(["open", "resolved"] as const).map((value) => (
          <Button
            key={value}
            variant={state === value ? "primary" : "secondary"}
            aria-pressed={state === value}
            onClick={() => {
              setState(value);
              setPage(1);
            }}
          >
            {value === "open" ? a.reportsOpen : a.reportsResolved}
          </Button>
        ))}
      </div>
      {data.items.length === 0 ? <p className="text-sm text-muted">{state === "open" ? a.noReports : a.noResolved}</p> : null}
      <ul className="grid gap-3 text-sm">
        {data.items.map((item) => (
          <li key={item.id} className="grid min-w-0 gap-2 border-b border-line pb-3 last:border-0">
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
              <span className="min-w-0 font-medium break-words text-navy">{item.library_name ?? a.reportHidden}</span>
              <span className="text-muted" title={formatDateTime(item.created_at, locale)}>
                {formatDate(item.created_at, locale)}, {formatRelative(item.created_at, locale)}
              </span>
            </div>
            <p className="break-words whitespace-pre-wrap">{item.reason}</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {person(a.reportOwner, item.owner)}
              {person(a.reportBy, item.reporter)}
              <span className="self-end text-muted">{fill(a.reportCount, { count: item.library_reports })}</span>
            </div>
            {item.resolved_at ? (
              <p className="text-muted">
                {a.a_resolve_report}: {formatDateTime(item.resolved_at, locale)}
              </p>
            ) : (
              <div>
                <Button variant="secondary" disabled={busy !== null} onClick={() => void resolve(item.id)}>
                  {a.resolve}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {pages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            {a.prev}
          </Button>
          <span className="text-sm text-muted">{fill(a.pageOf, { page, pages })}</span>
          <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            {a.next}
          </Button>
        </div>
      ) : null}
    </Section>
  );
}

function Errors({ onExpired }: { onExpired: () => void }) {
  const { t, locale } = useApp();
  const m = monitoringText[locale];
  const { data, failed, reload } = useAdminData<AdminErrors>("/errors", onExpired);
  if (failed) return <Failure onRetry={reload} />;
  if (!data) return <LoadingState label={t.admin.loading} />;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Stat name={m.day} value={data.last_day} />
        <Stat name={m.week} value={data.last_week} />
      </div>
      <Section title={m.tab}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{m.hint}</p>
          <Button variant="secondary" onClick={reload}>
            {m.refresh}
          </Button>
        </div>
        {data.items.length === 0 ? <p className="text-sm text-muted">{m.none}</p> : null}
        <ul className="grid gap-2 text-sm">
          {data.items.map((item) => (
            <li key={`${item.source}:${item.detail}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-line pb-2 last:border-0">
              <span className="min-w-0 break-all">
                <span className="font-medium text-danger">{m[item.source]}</span> · <code>{item.detail}</code>
                {item.count > 1 ? <span className="text-muted"> ×{item.count}</span> : null}
              </span>
              <span className="text-muted" title={formatDateTime(item.last_seen, locale)}>
                {formatDate(item.last_seen, locale)}, {formatRelative(item.last_seen, locale)}
              </span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

function Audit({ onExpired }: { onExpired: () => void }) {
  const { t, locale } = useApp();
  const a = t.admin;
  const { data, failed, reload } = useAdminData<{ items: AdminAuditEntry[] }>("/audit", onExpired);
  if (failed) return <Failure onRetry={reload} />;
  if (!data) return <LoadingState label={a.loading} />;
  return (
    <Section title={a.tabAudit}>
      {data.items.length === 0 ? <p className="text-sm text-muted">{a.noAudit}</p> : null}
      <ul className="grid gap-2 text-sm">
        {data.items.map((entry) => (
          <li key={entry.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-line pb-2 last:border-0">
            <span className="min-w-0 break-all">
              <span className={entry.action.startsWith("login_") ? "text-danger" : "font-medium"}>
                {label(a, `a_${entry.action}`, entry.action)}
              </span>
              {entry.target_email ? <span className="text-muted"> · {entry.target_email}</span> : null}
            </span>
            <span className="text-muted" title={formatDateTime(entry.created_at, locale)}>
              {formatDate(entry.created_at, locale)}, {formatRelative(entry.created_at, locale)}
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Referrals({ items }: { items: AdminReferral[] }) {
  const { locale } = useApp();
  const c = coinsText[locale];
  if (items.length === 0) return <p className="text-sm text-muted">{c.noReferrals}</p>;
  return (
    <ul className="grid gap-2 text-sm" aria-label={c.referrals}>
      {items.map((item) => (
        <li key={item.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-line pb-2 last:border-0">
          <div className="min-w-0">
            <p className="break-all">
              {item.inviter_email} → {item.invitee_email}
            </p>
            <p className="text-xs text-muted">
              {formatDate(item.created_at, locale)} · {item.source === "telegram" ? "Telegram" : "Web"} ·{" "}
              {fill(c.days, { count: item.active_days })}
            </p>
          </div>
          <div className="text-right">
            <p className={item.status === "rejected" ? "text-danger" : "font-medium"}>{coinsLabel(c, `s_${item.status}`, item.status)}</p>
            {item.reject_reason ? <p className="text-xs text-muted">{coinsLabel(c, `j_${item.reject_reason}`, item.reject_reason)}</p> : null}
            {item.rewarded_at ? <p className="text-xs text-muted">{formatDate(item.rewarded_at, locale)}</p> : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

function CoinsOverview({ onExpired }: { onExpired: () => void }) {
  const { t, locale } = useApp();
  const c = coinsText[locale];
  const [selected, setSelected] = useState<string | null>(null);
  const { data, failed, reload } = useAdminData<AdminCoinsOverview>("/coins", onExpired);
  if (selected) {
    return (
      <UserDetail
        id={selected}
        onExpired={onExpired}
        onBack={() => {
          setSelected(null);
          reload();
        }}
      />
    );
  }
  if (failed) return <Failure onRetry={reload} />;
  if (!data) return <LoadingState label={t.admin.loading} />;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <Stat name={c.total} value={data.total_balance} />
      <Section title={c.holders}>
        {data.holders.length === 0 ? <p className="text-sm text-muted">{t.admin.noUsers}</p> : null}
        <ul className="grid max-h-96 gap-1 overflow-y-auto text-sm">
          {data.holders.map((holder) => (
            <li key={holder.id}>
              <button
                type="button"
                onClick={() => setSelected(holder.id)}
                className="flex w-full justify-between gap-3 rounded-xl px-2 py-2 text-left hover:bg-accent-soft"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{holder.full_name}</span>
                  <span className="block truncate text-xs text-muted">{holder.email ?? t.miniApp.noEmail}</span>
                </span>
                <span className="shrink-0 font-semibold">{holder.balance}</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={c.referrals}>
        <Referrals items={data.referrals} />
      </Section>
    </div>
  );
}

function UserCoins({ id, onExpired, onBalance }: { id: string; onExpired: () => void; onBalance: (coins: number) => void }) {
  const { t, locale } = useApp();
  const a = t.admin;
  const c = coinsText[locale];
  const path = `/users/${id}/coins`;
  const { data, failed, reload, replace } = useAdminData<AdminCoins>(path, onExpired);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  const value = Number(amount);
  const valid = Number.isInteger(value) && value !== 0 && Math.abs(value) <= 10_000 && reason.trim().length >= 3;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || busy) return;
    const ok = await confirmAction({
      title: c.adjust,
      body: fill(c.adjustBody, { amount: signed(value), reason: reason.trim() }),
      confirmLabel: c.apply,
      cancelLabel: a.cancel,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    requestId.current ??= createId("adj");
    try {
      const next = await adminFetch<AdminCoins>(path, "POST", { request_id: requestId.current, amount: value, reason: reason.trim() });
      requestId.current = null;
      replace(next);
      onBalance(next.balance);
      setAmount("");
      setReason("");
      toast(a.saved);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else setError(err instanceof ApiError && err.code ? coinsLabel(c, `e_${err.code}`, a.failed) : a.failed);
    } finally {
      setBusy(false);
    }
  }

  if (failed) return <Failure onRetry={reload} />;
  if (!data) return <LoadingState label={a.loading} />;
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2" data-testid="admin-coins">
      <Section title={c.adminTab}>
        <div className="grid grid-cols-2 gap-3">
          <Fact name={c.balance} value={<span data-testid="admin-balance">{data.balance}</span>} />
          <Fact name={c.plan} value={planText(c, data, locale)} />
        </div>
        <form className="grid gap-3" onSubmit={(event) => void submit(event)}>
          <Field label={c.amount}>
            <Input
              type="number"
              step={1}
              min={-10000}
              max={10000}
              required
              value={amount}
              onChange={(e) => {
                requestId.current = null;
                setAmount(e.target.value);
              }}
            />
          </Field>
          <Field label={c.reason}>
            <Input
              required
              minLength={3}
              maxLength={300}
              value={reason}
              onChange={(e) => {
                requestId.current = null;
                setReason(e.target.value);
              }}
            />
          </Field>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <div>
            <Button type="submit" disabled={!valid || busy}>
              {c.adjust}
            </Button>
          </div>
        </form>
      </Section>
      <Section title={c.usage}>
        <UsageMeters usage={data.usage} />
      </Section>
      <Section title={c.ledger}>
        <CoinHistory entries={data.history} />
      </Section>
      <Section title={c.referrals}>
        <Referrals items={data.referrals} />
      </Section>
    </div>
  );
}
