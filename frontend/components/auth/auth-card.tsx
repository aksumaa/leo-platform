"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { PreferenceControls } from "@/components/layout/preference-controls";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/empty-state";
import { ApiError, apiFetch } from "@/lib/client";

function passwordScore(password: string): number {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

export function AuthCard({ mode }: { mode: "login" | "signup" | "forgot" }) {
  const { t, login, signup, error: workspaceError } = useApp();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState(false);
  const [forgotNotice, setForgotNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const score = useMemo(() => passwordScore(password), [password]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (mode === "forgot") {
      setBusy(true);
      try {
        const result = await apiFetch<{ detail: string; reset_path?: string }>("/api/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        if (result.reset_path) {
          router.push(result.reset_path);
          return;
        }
        setForgotNotice(result.detail || t.auth.forgotBody);
      } catch (err) {
        setForgotNotice(err instanceof Error ? err.message : t.auth.forgotBody);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(t.auth.emailInvalid);
      return;
    }
    if (mode === "signup") {
      if (!name.trim()) {
        setError(t.auth.nameRequired);
        return;
      }
      if (password.length < 8) {
        setError(t.auth.passwordShort);
        return;
      }
      if (password !== confirm) {
        setError(t.auth.passwordMismatch);
        return;
      }
      if (!terms) {
        setError(t.auth.termsRequired);
        return;
      }
    }
    setBusy(true);
    try {
      const result = mode === "signup" ? await signup(name, email, password) : await login(email, password, remember);
      if (result === "exists") setError(t.auth.exists);
      else if (result === "passwordShort") setError(t.auth.passwordShort);
      else if (result === "invalid") setError(t.auth.invalid);
      else {
        router.push(result.onboarding_complete ? "/dashboard" : "/onboarding");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.auth.invalid);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex items-center justify-between">
        <Logo />
        <PreferenceControls />
      </div>
      <div className="panel grid gap-5 p-7">
        <div>
          <p className="text-xs tracking-[0.18em] text-accent uppercase">{t.tagline}</p>
          <h1 className="display mt-2 text-4xl text-navy">
            {mode === "login" ? t.auth.loginTitle : mode === "signup" ? t.auth.signupTitle : t.auth.forgotTitle}
          </h1>
        </div>
        <Notice>{t.auth.localNotice}</Notice>
        <form className="grid gap-4" onSubmit={(event) => void onSubmit(event)}>
          {mode === "signup" ? (
            <Field label={t.auth.fullName}>
              <Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
            </Field>
          ) : null}
          <Field label={t.auth.email}>
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
          </Field>
          {mode !== "forgot" ? (
            <Field label={t.auth.password}>
              <div className="relative">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  required
                />
                <button
                  type="button"
                  className="absolute right-3 top-2.5 text-muted"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
          ) : null}
          {mode === "signup" ? (
            <>
              <div className="grid gap-2">
                <div className="flex gap-1">
                  {[1, 2, 3, 4].map((level) => (
                    <span
                      key={level}
                      className={`h-1.5 flex-1 rounded-full ${score >= level ? "bg-accent" : "bg-accent-soft"}`}
                    />
                  ))}
                </div>
                <p className="text-xs text-muted">
                  {score <= 1 ? t.auth.strengthWeak : score === 2 ? t.auth.strengthFair : score === 3 ? t.auth.strengthGood : t.auth.strengthStrong}
                </p>
              </div>
              <Field label={t.auth.confirmPassword}>
                <Input
                  type={showPassword ? "text" : "password"}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  autoComplete="new-password"
                  required
                />
              </Field>
              <label className="flex items-start gap-2 text-sm text-muted">
                <input type="checkbox" checked={terms} onChange={(event) => setTerms(event.target.checked)} className="mt-1" />
                <span>{t.auth.terms}</span>
              </label>
            </>
          ) : null}
          {mode === "login" ? (
            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              {t.auth.remember}
            </label>
          ) : null}
          {error ? <p className="text-sm text-danger">{error}</p> : null}
          {!error && workspaceError ? <Notice>{workspaceError}</Notice> : null}
          {forgotNotice ? <Notice>{forgotNotice}</Notice> : null}
          <Button type="submit" disabled={busy}>
            {busy ? t.app.saving : mode === "login" ? t.auth.login : mode === "signup" ? t.auth.signup : t.auth.reset}
          </Button>
        </form>
        {mode !== "forgot" ? (
          <>
            <Button type="button" variant="secondary" onClick={() => setGoogleNotice(true)}>
              {t.auth.google}
            </Button>
            {googleNotice ? <Notice>{t.auth.googleUnavailable}</Notice> : null}
          </>
        ) : null}
        <div className="flex flex-wrap gap-3 text-sm text-muted">
          {mode === "login" ? (
            <>
              <Link href="/signup">{t.auth.noAccount}</Link>
              <Link href="/forgot-password">{t.auth.forgot}</Link>
            </>
          ) : (
            <Link href="/login">{t.auth.hasAccount}</Link>
          )}
          <Link href="/">{t.auth.backHome}</Link>
        </div>
      </div>
    </div>
  );
}
