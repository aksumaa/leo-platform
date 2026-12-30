"use client";

import { useEffect, useState, type FormEvent } from "react";
import { NewPasswordFields, Problem } from "@/components/auth/password-reset";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/field";
import { RetryNotice } from "@/components/ui/timeout-notice";
import { toast } from "@/components/ui/toast";
import {
  checkNewPassword,
  deleteAccount,
  loadImpact,
  loadSecurity,
  problemOf,
  problemText,
  savePassword,
  sendCode,
  startGoogleReauth,
  type AccountProblem,
  type AccountSecurity,
  type DeletionImpact,
} from "@/lib/account";
import { isTelegramMiniApp } from "@/lib/telegram";
import { accountText } from "@/locales/account";

type Action = "password" | "delete";
type CodeMethod = "email" | "telegram";
interface GoogleReturn {
  result: string;
  action: Action;
}

function fill(text: string, count: number) {
  return text.replace("{count}", String(count));
}

/** Tracks re-authentication for an account without a password. */
function useReauth(security: AccountSecurity, action: Action, google: GoogleReturn | null) {
  const mine = google?.action === action ? google.result : null;
  const [confirmed, setConfirmed] = useState(security.google_confirmed && (mine === "ok" || (!google && action === "password")));
  const [sent, setSent] = useState<CodeMethod | null>(null);
  const [code, setCode] = useState("");
  // Google blocks sign-in inside embedded browsers such as Telegram.
  const methods = security.methods.filter((method) => !(method === "google" && isTelegramMiniApp()));
  const ready = confirmed || sent !== null;

  function check(): AccountProblem | null {
    if (confirmed) return null;
    if (!sent) return "reauth_required";
    return /^\d{6}$/.test(code) ? null : "code";
  }

  function failed(problem: AccountProblem) {
    if (problem === "reauth_required") setConfirmed(false);
  }

  return { action, mine, confirmed, setConfirmed, sent, setSent, code, setCode, methods, ready, check, failed, proof: confirmed ? undefined : code };
}

function Reauth({ security, state }: { security: AccountSecurity; state: ReturnType<typeof useReauth> }) {
  const { locale } = useApp();
  const a = accountText[locale];
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AccountProblem | null>(null);

  if (state.confirmed) return <Notice>{a.googleDone}</Notice>;
  if (state.methods.length === 0) return <Notice>{a.noMethod}</Notice>;

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem(problemOf(error));
    } finally {
      setBusy(false);
    }
  }

  const send = (method: CodeMethod) =>
    run(async () => {
      await sendCode(method, locale);
      state.setCode("");
      state.setSent(method);
    });

  const google = () =>
    run(async () => {
      const { url } = await startGoogleReauth(state.action);
      window.location.assign(url);
    });

  return (
    <div className="grid gap-3">
      {state.mine && state.mine !== "ok" ? (
        <p className="text-sm text-danger" role="alert">
          {state.mine === "mismatch" ? a.googleMismatch : a.googleFailed}
        </p>
      ) : null}
      {state.sent ? (
        <>
          <Notice>{state.sent === "email" ? a.codeSentEmail.replace("{email}", security.email ?? "") : a.codeSentTelegram}</Notice>
          <Field label={a.codeLabel}>
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={state.code}
              onChange={(e) => state.setCode(e.target.value.replace(/\D/g, ""))}
            />
          </Field>
          <Button variant="ghost" disabled={busy} onClick={() => state.sent && void send(state.sent)}>
            {busy ? a.sending : a.resendCode}
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">{a.reauthTitle}</p>
          {state.methods.includes("google") ? (
            <Button variant="secondary" disabled={busy} onClick={() => void google()}>
              {a.withGoogle}
            </Button>
          ) : null}
          {state.methods.includes("email") ? (
            <Button variant="secondary" disabled={busy} onClick={() => void send("email")}>
              {busy ? a.sending : a.codeEmail}
            </Button>
          ) : null}
          {state.methods.includes("telegram") ? (
            <Button variant="secondary" disabled={busy} onClick={() => void send("telegram")}>
              {busy ? a.sending : a.codeTelegram}
            </Button>
          ) : null}
        </>
      )}
      <Problem problem={problem} />
    </div>
  );
}

function PasswordPanel({
  security,
  google,
  saved,
  onSaved,
}: {
  security: AccountSecurity;
  google: GoogleReturn | null;
  saved: "changed" | "passwordSet" | null;
  onSaved: (kind: "changed" | "passwordSet") => void;
}) {
  const { t, locale } = useApp();
  const a = accountText[locale];
  const reauth = useReauth(security, "password", google);
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AccountProblem | null>(null);
  const changing = security.has_password;
  const title = changing ? a.changeTitle : a.setTitle;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const invalid = (changing ? (current ? null : "empty") : reauth.check()) ?? checkNewPassword(password, confirm);
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      if (changing) await savePassword("change", { current_password: current, new_password: password });
      else await savePassword("set", { new_password: password, code: reauth.proof });
      setCurrent("");
      setPassword("");
      setConfirm("");
      onSaved(changing ? "changed" : "passwordSet");
    } catch (error) {
      const found = problemOf(error);
      reauth.failed(found);
      setProblem(found);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="panel grid gap-3 p-5" data-testid="password-settings" aria-label={title} noValidate onSubmit={(e) => void onSubmit(e)}>
      <h2 className="text-sm text-muted">{title}</h2>
      <p className="text-sm text-muted">{changing ? a.changeBody : a.setBody}</p>
      {saved ? (
        <div role="status">
          <Notice>{a[saved]}</Notice>
        </div>
      ) : null}
      {changing ? (
        <Field label={a.currentPassword}>
          <Input type="password" maxLength={128} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
        </Field>
      ) : (
        <Reauth security={security} state={reauth} />
      )}
      {changing || reauth.ready ? (
        <>
          <NewPasswordFields password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm} />
          <Problem problem={problem} />
          <Button type="submit" disabled={busy}>
            {busy ? t.app.saving : changing ? a.changeSubmit : a.setSubmit}
          </Button>
        </>
      ) : (
        <Problem problem={problem} />
      )}
    </form>
  );
}

function Check({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-1" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function DeleteForm({
  security,
  google,
  onCancel,
}: {
  security: AccountSecurity;
  google: GoogleReturn | null;
  onCancel: () => void;
}) {
  const { t, locale, logout } = useApp();
  const a = accountText[locale];
  const reauth = useReauth(security, "delete", google);
  const [impact, setImpact] = useState<DeletionImpact | null>(null);
  const [loadProblem, setLoadProblem] = useState<AccountProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [password, setPassword] = useState("");
  const [ack, setAck] = useState(false);
  const [sharedAck, setSharedAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<AccountProblem | null>(null);
  const shared = Boolean(impact && (impact.owned.length || impact.joined.length));

  useEffect(() => {
    let active = true;
    loadImpact().then(
      (value) => active && setImpact(value),
      (error) => active && setLoadProblem(problemOf(error)),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const invalid = security.has_password ? (password ? null : "empty") : reauth.check();
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      await deleteAccount({
        ...(security.has_password ? { password } : { code: reauth.proof }),
        confirm_shared: shared && sharedAck,
      });
    } catch (error) {
      const found = problemOf(error);
      reauth.failed(found);
      if (found === "confirm_shared") {
        setSharedAck(false);
        setAttempt((value) => value + 1);
      }
      setProblem(found);
      setBusy(false);
      return;
    }
    toast(a.deleted, { duration: 8000 });
    await logout();
  }

  if (loadProblem) {
    return (
      <RetryNotice
        message={problemText(loadProblem, locale)}
        retryLabel={t.app.retry}
        onRetry={() => {
          setLoadProblem(null);
          setAttempt((value) => value + 1);
        }}
      />
    );
  }
  if (!impact) return <p className="text-sm text-muted">{t.app.loading}</p>;

  const canSubmit = ack && (!shared || sharedAck) && (security.has_password || reauth.ready);

  return (
    <form className="grid gap-3" noValidate onSubmit={(e) => void onSubmit(e)}>
      {shared ? (
        <div className="grid gap-2 rounded-2xl border border-danger p-4 text-sm" data-testid="shared-warning">
          <p className="font-semibold text-danger">{a.sharedTitle}</p>
          {impact.owned.length ? (
            <>
              <p>{a.ownedBody}</p>
              <ul className="list-disc pl-5">
                {impact.owned.map((item) => (
                  <li key={item.id} className="break-words">
                    <strong>{item.name}</strong> · {item.public ? `${a.isPublic} · ` : ""}
                    {fill(a.members, item.members)}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {impact.joined.length ? (
            <>
              <p>{a.joinedBody}</p>
              <ul className="list-disc pl-5">
                {impact.joined.map((item) => (
                  <li key={item.id} className="break-words">
                    <strong>{item.name}</strong> · {fill(a.contributions, item.contributions)}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          <Check checked={sharedAck} onChange={setSharedAck} label={a.sharedAck} />
        </div>
      ) : null}
      {security.has_password ? (
        <Field label={t.auth.password}>
          <Input type="password" maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </Field>
      ) : (
        <Reauth security={security} state={reauth} />
      )}
      <Check checked={ack} onChange={setAck} label={a.deleteAck} />
      <Problem problem={problem} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" disabled={busy} onClick={onCancel}>
          {t.app.cancel}
        </Button>
        <Button type="submit" variant="danger" className="border border-danger" disabled={busy || !canSubmit}>
          {busy ? a.deleting : a.deleteSubmit}
        </Button>
      </div>
    </form>
  );
}

export function AccountSecuritySettings() {
  const { t, locale, user } = useApp();
  const a = accountText[locale];
  // Reload when an email is added elsewhere on the page.
  const email = user?.email ?? null;
  const [security, setSecurity] = useState<AccountSecurity | null>(null);
  const [google, setGoogle] = useState<GoogleReturn | null>(null);
  const [loadProblem, setLoadProblem] = useState<AccountProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState<"changed" | "passwordSet" | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    loadSecurity().then(
      (value) => {
        if (!active) return;
        const params = new URLSearchParams(window.location.search);
        const result = params.get("reauth");
        if (result) {
          const action: Action = params.get("for") === "delete" ? "delete" : "password";
          setGoogle({ result, action });
          if (action === "delete") setDeleting(true);
          window.history.replaceState(null, "", window.location.pathname);
        }
        setSecurity(value);
      },
      (error) => active && setLoadProblem(problemOf(error)),
    );
    return () => {
      active = false;
    };
  }, [attempt, email]);;

  if (loadProblem) {
    return (
      <RetryNotice
        message={problemText(loadProblem, locale)}
        retryLabel={t.app.retry}
        onRetry={() => {
          setLoadProblem(null);
          setAttempt((value) => value + 1);
        }}
      />
    );
  }
  if (!security) return null;

  return (
    <>
      {security.email ? (
        <PasswordPanel
          security={security}
          google={google}
          saved={saved}
          onSaved={(kind) => {
            setSaved(kind);
            setGoogle(null);
            setSecurity({ ...security, has_password: true, methods: ["password"], google_confirmed: false });
          }}
        />
      ) : null}
      <section className="panel grid gap-3 p-5" data-testid="delete-account" aria-label={a.deleteTitle}>
        <h2 className="text-sm text-danger">{a.deleteTitle}</h2>
        <p className="text-sm text-muted">{a.deleteBody}</p>
        {deleting ? (
          <DeleteForm
            security={security}
            google={google}
            onCancel={() => {
              setDeleting(false);
              setGoogle(null);
            }}
          />
        ) : (
          <Button variant="danger" className="border border-danger" onClick={() => setDeleting(true)}>
            {a.deleteStart}
          </Button>
        )}
      </section>
    </>
  );
}
