"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { MiniAppSignIn } from "@/components/auth/mini-app-sign-in";
import { Logo } from "@/components/brand/logo";
import { PreferenceControls } from "@/components/layout/preference-controls";
import { LegalLinks } from "@/components/legal/legal-links";
import { useApp, type AuthFailure, type TokenResponse } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { LoadingState, Notice } from "@/components/ui/empty-state";
import { RetryNotice } from "@/components/ui/timeout-notice";
import { API_URL, ApiError, apiFetch } from "@/lib/client";
import { returnPath } from "@/lib/sharing";
import { accountText } from "@/locales/account";
import { isTelegramMiniApp, miniAppStateMessage } from "@/lib/telegram";

function subscribeMiniApp() {
  return () => {};
}

function googleErrorMessage(
  code: string | null,
  copy: {
    googleCancelled: string;
    googleStateInvalid: string;
    googleUnavailable: string;
    googleFailed: string;
  },
): string | null {
  if (!code) return null;
  if (code === "cancelled") return copy.googleCancelled;
  if (code === "invalid_state") return copy.googleStateInvalid;
  if (code === "unavailable" || code === "link_unavailable") return copy.googleUnavailable;
  return copy.googleFailed;
}

function passwordScore(password: string): number {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

export function AuthCard({ mode }: { mode: "login" | "signup" }) {
  const { ready, user, t, locale, login, signup, acceptAuthTokens, googleOAuthConfigured, miniApp, checkMiniApp, continueWithTelegram, error: workspaceError } = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [linkEmail, setLinkEmail] = useState<string | null>(null);
  const [linkPassword, setLinkPassword] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const inMiniApp = useSyncExternalStore(subscribeMiniApp, isTelegramMiniApp, () => false);
  const [busy, setBusy] = useState(false);
  const [useExisting, setUseExisting] = useState(false);
  const [linkTelegram, setLinkTelegram] = useState(true);
  const [checking, setChecking] = useState(false);
  const telegramReady = inMiniApp && (miniApp === "linked" || miniApp === "unlinked");
  const shouldLink = inMiniApp && miniApp === "unlinked" && linkTelegram;
  const miniAppMessage = inMiniApp && miniApp ? miniAppStateMessage(miniApp, t) : null;

  useEffect(() => {
    if (ready && !user && inMiniApp && miniApp === null) void checkMiniApp();
  }, [ready, user, inMiniApp, miniApp, checkMiniApp]);

  async function recheckMiniApp() {
    setChecking(true);
    await checkMiniApp();
    setChecking(false);
  }

  async function resumeTelegram() {
    setBusy(true);
    setError(null);
    try {
      await continueWithTelegram();
    } catch {
      setError(t.app.requestFailed);
    } finally {
      setBusy(false);
    }
  }

  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const score = useMemo(() => passwordScore(password), [password]);

  useEffect(() => {
    if (!ready || !user) return;
    router.replace(user.onboardingComplete ? returnPath() : "/onboarding");
  }, [ready, user, router]);

  const googleState = searchParams.get("google");
  const googleError = searchParams.get("google_error");
  const googleQueryError = googleErrorMessage(googleError, t.auth);
  const googleSessionStarted = useRef(false);
  const acceptAuthTokensRef = useRef(acceptAuthTokens);
  const routerRef = useRef(router);
  const tRef = useRef(t);
  useEffect(() => {
    acceptAuthTokensRef.current = acceptAuthTokens;
    routerRef.current = router;
    tRef.current = t;
  });

  useEffect(() => {
    if (googleState !== "complete" || googleSessionStarted.current) return;
    googleSessionStarted.current = true;
    setGoogleBusy(true);
    setError(null);
    apiFetch<TokenResponse>("/api/auth/google/session", {
      method: "POST",
      credentials: "include",
      timeoutHandling: "local",
    })
      .then((tokens) => {
        const signedIn = acceptAuthTokensRef.current(tokens);
        routerRef.current.replace(signedIn.onboarding_complete ? returnPath() : "/onboarding");
      })
      .catch((err) => {
        setError(err instanceof ApiError && err.status === 403 ? tRef.current.admin.accountBlocked : tRef.current.auth.googleFailed);
      })
      .finally(() => {
        setGoogleBusy(false);
      });
  }, [googleState]);

  useEffect(() => {
    if (googleState !== "link") return;
    let active = true;
    apiFetch<{ email: string }>("/api/auth/google/pending", {
      credentials: "include",
      timeoutHandling: "local",
    })
      .then((data) => {
        if (active) setLinkEmail(data.email);
      })
      .catch(() => {
        if (active) setError(t.auth.googleLinkExpired);
      });
    return () => {
      active = false;
    };
  }, [googleState, t]);

  async function onLinkSubmit(event: FormEvent) {
    event.preventDefault();
    if (linkBusy || !linkPassword) return;
    setLinkError(null);
    setLinkBusy(true);
    try {
      const tokens = await apiFetch<TokenResponse>("/api/auth/google/link", {
        method: "POST",
        credentials: "include",
        body: JSON.stringify({ password: linkPassword }),
        timeoutHandling: "local",
      });
      const signedIn = acceptAuthTokens(tokens);
      router.replace(signedIn.onboarding_complete ? returnPath() : "/onboarding");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setLinkError(err.message.toLowerCase().includes("expired") ? t.auth.googleLinkExpired : t.auth.googleInvalidPassword);
      } else if (err instanceof ApiError && err.status === 403) {
        setLinkError(t.admin.accountBlocked);
      } else if (err instanceof ApiError && err.status === 429) {
        setLinkError(accountText[locale].errors.rate_limited);
      } else {
        setLinkError(t.auth.googleFailed);
      }
    } finally {
      setLinkBusy(false);
    }
  }

  function startGoogle() {
    setError(null);
    if (googleOAuthConfigured === false) {
      setGoogleNotice(true);
      return;
    }
    setGoogleBusy(true);
    const startUrl = new URL("/api/auth/google/start", API_URL || window.location.origin).toString();
    window.location.assign(startUrl);
  }

  async function onSubmit(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    const retrying = failure !== null;
    setError(null);
    setFailure(null);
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
      const result = mode === "signup" ? await signup(name, email, password, retrying, shouldLink) : await login(email, password, remember, shouldLink);
      if (result === "timeout" || result === "unreachable") setFailure(result);
      else if (result === "exists") setError(t.auth.exists);
      else if (result === "passwordShort") setError(t.auth.passwordShort);
      else if (result === "invalid") setError(t.auth.invalid);
      else if (result === "blocked") setError(t.admin.accountBlocked);
      else if (result === "limited") setError(accountText[locale].errors.rate_limited);
      else {
        router.push(result.onboarding_complete ? returnPath() : "/onboarding");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.auth.invalid);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10 max-md:justify-start max-md:px-4 max-md:py-4">
      {inMiniApp ? (
        <div className="mb-8 flex items-center justify-between max-md:mb-4">
          <Logo />
          <PreferenceControls />
        </div>
      ) : (
        <PublicHeader mode={mode} />
      )}
      <div className="panel grid gap-5 p-7 max-md:p-5">
        {inMiniApp && (!ready || user || miniApp === null) ? (
          <LoadingState label={t.app.loading} />
        ) : telegramReady && !useExisting ? (
          <MiniAppSignIn linked={miniApp === "linked"} onExisting={() => setUseExisting(true)} />
        ) : (
        <>
        <div>
          <p className="text-xs tracking-[0.18em] text-accent uppercase">{t.tagline}</p>
          <h1 className="display mt-2 text-4xl text-navy">
            {mode === "login" ? t.auth.loginTitle : t.auth.signupTitle}
          </h1>
        </div>
        <Notice>{t.auth.localNotice}</Notice>
        {miniApp === "failed" && miniAppMessage ? (
          <RetryNotice message={miniAppMessage} retryLabel={t.app.retry} onRetry={() => void recheckMiniApp()} busy={checking} />
        ) : miniAppMessage ? (
          <p className="text-sm text-danger" role="alert">
            {miniAppMessage}
          </p>
        ) : null}
        {linkEmail ? (
          <form className="grid gap-4 rounded-xl border border-border bg-surface-muted p-4" onSubmit={(event) => void onLinkSubmit(event)}>
            <div>
              <h2 className="font-semibold text-navy">{t.auth.googleLinkTitle}</h2>
              <p className="mt-1 text-sm text-muted">
                {t.auth.googleLinkBody} ({linkEmail})
              </p>
            </div>
            <Field label={t.auth.password}>
              <Input
                type="password"
                value={linkPassword}
                onChange={(event) => setLinkPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </Field>
            {linkError ? <p className="text-sm text-danger">{linkError}</p> : null}
            <Button type="submit" disabled={linkBusy}>
              {linkBusy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : null}
              {t.auth.googleLinkSubmit}
            </Button>
          </form>
        ) : null}
        <form className="grid gap-4" onSubmit={(event) => void onSubmit(event)}>
          {mode === "signup" ? (
            <Field label={t.auth.fullName}>
              <Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required />
            </Field>
          ) : null}
          <Field label={t.auth.email}>
            <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required />
          </Field>
          <Field label={t.auth.password}>
              <div className="relative max-md:[&>input]:pr-12">
                <Input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  required
                />
                <button
                  type="button"
                  className="absolute right-3 top-2.5 text-muted max-md:top-1/2 max-md:right-0 max-md:grid max-md:size-11 max-md:-translate-y-1/2 max-md:place-items-center"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? t.auth.hidePassword : t.auth.showPassword}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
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
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
                {t.auth.remember}
              </label>
              <Link href="/forgot-password" className="text-accent hover:underline">
                {t.auth.forgot}
              </Link>
            </div>
          ) : null}
          {inMiniApp && miniApp === "unlinked" ? (
            <label className="flex items-start gap-2 text-sm text-muted">
              <input type="checkbox" checked={linkTelegram} onChange={(event) => setLinkTelegram(event.target.checked)} className="mt-1" />
              <span>{t.miniApp.linkOnLogin}</span>
            </label>
          ) : null}
          {error ?? googleQueryError ? <p className="text-sm text-danger">{error ?? googleQueryError}</p> : null}
          {failure ? (
            <RetryNotice
              message={failure === "timeout" ? t.app.requestTimeout : t.app.requestFailed}
              retryLabel={t.app.retry}
              onRetry={() => void onSubmit()}
              busy={busy}
            />
          ) : null}
          {!(error ?? googleQueryError) && workspaceError ? <Notice>{workspaceError}</Notice> : null}
          <Button type="submit" disabled={busy}>
            {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : null}
            {busy ? t.app.saving : mode === "login" ? t.auth.login : t.auth.signup}
          </Button>
        </form>
        {!inMiniApp ? (
          <>
            <Button type="button" variant="secondary" disabled={googleBusy} onClick={startGoogle}>
              {googleBusy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : null}
              {googleBusy ? t.auth.googleSigningIn : t.auth.google}
            </Button>
            {googleNotice ? <Notice>{t.auth.googleUnavailable}</Notice> : null}
          </>
        ) : null}
        {telegramReady ? (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => {
              if (miniApp === "linked") void resumeTelegram();
              else if (mode === "signup") router.push("/login");
              else {
                setError(null);
                setFailure(null);
                setUseExisting(false);
              }
            }}
          >
            {miniApp === "linked" ? t.miniApp.continue : t.miniApp.back}
          </Button>
        ) : null}
        <div className="flex flex-wrap gap-3 text-sm text-muted max-md:gap-y-0">
          {mode === "login" ? <Link href="/signup">{t.auth.noAccount}</Link> : <Link href="/login">{t.auth.hasAccount}</Link>}
          {inMiniApp ? null : <Link href="/">{t.auth.backHome}</Link>}
        </div>
        <LegalLinks newTab={!inMiniApp} />
        </>
        )}
      </div>
    </div>
  );
}
