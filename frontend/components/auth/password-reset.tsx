"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { PreferenceControls } from "@/components/layout/preference-controls";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/field";
import { checkNewPassword, problemOf, problemText, requestReset, resetPassword, type AccountProblem } from "@/lib/account";
import { accountText } from "@/locales/account";

export function Problem({ problem }: { problem: AccountProblem | null }) {
  const { locale } = useApp();
  if (!problem) return null;
  return (
    <p className="text-sm text-danger" role="alert">
      {problemText(problem, locale)}
    </p>
  );
}

export function NewPasswordFields({
  password,
  confirm,
  onPassword,
  onConfirm,
}: {
  password: string;
  confirm: string;
  onPassword: (value: string) => void;
  onConfirm: (value: string) => void;
}) {
  const { locale } = useApp();
  const a = accountText[locale];
  return (
    <>
      <Field label={a.newPassword}>
        <Input type="password" maxLength={128} value={password} onChange={(e) => onPassword(e.target.value)} autoComplete="new-password" />
      </Field>
      <Field label={a.confirmNew}>
        <Input type="password" maxLength={128} value={confirm} onChange={(e) => onConfirm(e.target.value)} autoComplete="new-password" />
      </Field>
    </>
  );
}

function Frame({ title, children }: { title: string; children: ReactNode }) {
  const { locale } = useApp();
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex items-center justify-between">
        <Logo />
        <PreferenceControls />
      </div>
      <div className="panel grid gap-4 p-7">
        <h1 className="display text-4xl text-navy">{title}</h1>
        {children}
        <Link href="/login" className="text-sm text-muted">
          {accountText[locale].backToLogin}
        </Link>
      </div>
    </div>
  );
}

export function ForgotPassword() {
  const { t, locale } = useApp();
  const a = accountText[locale];
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<AccountProblem | null>(null);

  // Next keeps visited pages alive; start fresh when the user comes back.
  useLayoutEffect(
    () => () => {
      setSent(false);
      setProblem(null);
    },
    [],
  );

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return setProblem("email");
    setProblem(null);
    setBusy(true);
    try {
      await requestReset(address, locale);
      setSent(true);
    } catch (error) {
      const found = problemOf(error);
      setProblem(found === "generic" && (error as { status?: number }).status === 422 ? "email" : found);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Frame title={t.auth.forgotTitle}>
      {sent ? (
        <>
          <div role="status">
            <Notice>{a.forgotSent}</Notice>
          </div>
          <Button variant="secondary" onClick={() => setSent(false)}>
            {a.sendAgain}
          </Button>
        </>
      ) : (
        <form className="grid gap-4" noValidate onSubmit={(event) => void onSubmit(event)}>
          <p className="text-sm text-muted">{a.forgotBody}</p>
          <Field label={t.auth.email}>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          </Field>
          <Problem problem={problem} />
          <Button type="submit" disabled={busy}>
            {busy ? a.sending : a.forgotSubmit}
          </Button>
        </form>
      )}
    </Frame>
  );
}

export function ResetPassword() {
  const { t, locale, ready, user, logout, setLocale } = useApp();
  const a = accountText[locale];
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<AccountProblem | null>(null);
  const read = useRef(false);

  useEffect(() => {
    if (!ready) return;
    function readLink() {
      const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
      const lang = params.get("lang");
      if (!user && (lang === "en" || lang === "ru" || lang === "uz") && lang !== locale) setLocale(lang);
      // Keep the token out of the address bar and history.
      if (window.location.hash || window.location.search) window.history.replaceState(null, "", window.location.pathname);
      setDone(false);
      setProblem(null);
      setToken(params.get("token") ?? "");
    }
    if (!read.current) {
      read.current = true;
      readLink();
    }
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, [ready, user, locale, setLocale]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy || !token) return;
    const invalid = checkNewPassword(password, confirm);
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      await resetPassword(token, password);
      setDone(true);
      if (user) await logout();
    } catch (error) {
      setProblem((error as { status?: number }).status === 422 ? "invalid_token" : problemOf(error));
    } finally {
      setBusy(false);
    }
  }

  const dead = token === "" || problem === "invalid_token";

  return (
    <Frame title={t.app.resetTitle}>
      {token === null ? null : done ? (
        <div role="status">
          <Notice>{t.app.resetDone}</Notice>
        </div>
      ) : dead ? (
        <>
          <Problem problem="invalid_token" />
          <Link href="/forgot-password" className="text-sm font-medium text-accent underline">
            {a.requestNew}
          </Link>
        </>
      ) : (
        <form className="grid gap-4" noValidate onSubmit={(event) => void onSubmit(event)}>
          <p className="text-sm text-muted">{a.resetHint}</p>
          <NewPasswordFields password={password} confirm={confirm} onPassword={setPassword} onConfirm={setConfirm} />
          <Problem problem={problem} />
          <Button type="submit" disabled={busy}>
            {busy ? t.app.saving : t.app.resetSubmit}
          </Button>
        </form>
      )}
    </Frame>
  );
}
