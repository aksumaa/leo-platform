"use client";

import { returnPath } from "@/lib/sharing";
import { LoaderCircle } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState } from "@/components/ui/empty-state";
import { RetryNotice } from "@/components/ui/timeout-notice";
import { isRequestTimeout } from "@/lib/client";
import type { Locale, Theme } from "@/lib/types";

const USES = ["thoughts", "moments", "knowledge", "books", "languages", "ielts", "assistant", "documents"] as const;
const LIBRARIES = ["Personal Thoughts", "Memories", "Life Lessons", "IELTS", "Startup Ideas", "Books"] as const;

export default function OnboardingPage() {
  const { ready, user, t, locale, theme, setLocale, setTheme, saveOnboarding, completeOnboarding, sessionError, retrySession } = useApp();
  const router = useRouter();
  const reduce = useReducedMotion();
  const [step, setStep] = useState(1);
  const [uses, setUses] = useState<string[]>([]);
  const [libraries, setLibraries] = useState<string[]>(["Personal Thoughts"]);
  const [density, setDensity] = useState<"comfortable" | "compact">("comfortable");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const [pending, setPending] = useState<"next" | "back" | "skip" | "finish" | null>(null);
  const inFlight = useRef(false);
  const [restoredFor, setRestoredFor] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || sessionError) return;
    if (!user) router.replace("/login");
    else if (user.onboardingComplete) router.replace(returnPath());
  }, [ready, user, router, sessionError]);

  if (ready && !sessionError && user && !user.onboardingComplete && restoredFor !== user.id) {
    setRestoredFor(user.id);
    setStep(user.onboardingStep || 1);
    const prefs = user.onboardingPreferences;
    if (Array.isArray(prefs.uses)) setUses(prefs.uses.filter((item): item is string => typeof item === "string"));
    if (Array.isArray(prefs.libraries)) {
      setLibraries(prefs.libraries.filter((item): item is string => typeof item === "string"));
    }
    if (prefs.density === "compact" || prefs.density === "comfortable") setDensity(prefs.density);
  }

  const preferences = useMemo(
    () => ({ uses, libraries, density }),
    [uses, libraries, density],
  );

  if (ready && sessionError) {
    return (
      <div className="mx-auto grid min-h-screen max-w-lg content-center px-5">
        <EmptyState title={t.app.sessionUnavailable} body={sessionError} action={<Button onClick={retrySession}>{t.app.retry}</Button>} />
      </div>
    );
  }

  if (!ready || !user || user.onboardingComplete) return <LoadingState label={t.app.loading} />;

  async function run(kind: "next" | "back" | "skip" | "finish", action: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setPending(kind);
    setError(null);
    setRetry(null);
    try {
      await action();
    } catch (err) {
      setError(isRequestTimeout(err) ? t.app.requestTimeout : t.app.saveFailed);
      setRetry(() => () => void run(kind, action));
    } finally {
      inFlight.current = false;
      setSaving(false);
      setPending(null);
    }
  }

  function persist(nextStep: number, kind: "next" | "back" | "skip") {
    return run(kind, async () => {
      await saveOnboarding({ step: nextStep, preferences, language: locale, theme });
      setStep(nextStep);
    });
  }

  function finish() {
    return run("finish", async () => {
      await completeOnboarding({ libraries, preferences, language: locale, theme });
      router.push(returnPath());
    });
  }

  function label(kind: "next" | "back" | "skip" | "finish", text: string) {
    if (pending !== kind) return text;
    return (
      <>
        <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
        {t.app.saving}
      </>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-2xl flex-col px-5 py-10">
      <div className="flex items-center justify-between">
        <Logo />
        <p className="text-sm text-muted">
          {step} / 5
        </p>
      </div>
      <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-accent-soft">
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(step / 5) * 100}%` }} />
      </div>
      <motion.section
        key={step}
        aria-busy={saving}
        initial={reduce ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="panel mt-8 grid gap-5 p-6 md:p-8"
      >
        {step === 1 ? (
          <>
            <h1 className="display text-4xl text-navy">{t.onboarding.welcomeTitle}</h1>
            <p className="text-lg leading-8 text-muted">{t.onboarding.welcomeBody}</p>
          </>
        ) : null}
        {step === 2 ? (
          <>
            <h1 className="display text-4xl text-navy">{t.onboarding.usesTitle}</h1>
            <p className="text-muted">{t.onboarding.usesBody}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {USES.map((item) => {
                const active = uses.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setUses((current) => (active ? current.filter((value) => value !== item) : [...current, item]))}
                    className={`rounded-2xl border px-4 py-3 text-left text-sm ${active ? "border-accent bg-accent-soft" : "border-line bg-surface"}`}
                  >
                    {t.onboarding[`use_${item}` as keyof typeof t.onboarding]}
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
        {step === 3 ? (
          <>
            <h1 className="display text-4xl text-navy">{t.onboarding.languageTitle}</h1>
            <div className="grid gap-2">
              {([
                ["en", "English"],
                ["ru", "Русский"],
                ["uz", "O‘zbekcha"],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setLocale(value as Locale)}
                  className={`rounded-2xl border px-4 py-3 text-left ${locale === value ? "border-accent bg-accent-soft" : "border-line"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        ) : null}
        {step === 4 ? (
          <>
            <h1 className="display text-4xl text-navy">{t.onboarding.personalizeTitle}</h1>
            <div className="flex gap-2">
              {(["light", "dark"] as Theme[]).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setTheme(value)}
                  className={`rounded-full border px-4 py-2 text-sm ${theme === value ? "border-accent bg-accent-soft" : "border-line"}`}
                >
                  {value === "light" ? t.app.light : t.app.dark}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              {(["comfortable", "compact"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDensity(value)}
                  className={`rounded-full border px-4 py-2 text-sm ${density === value ? "border-accent bg-accent-soft" : "border-line"}`}
                >
                  {value === "comfortable" ? t.onboarding.layoutComfortable : t.onboarding.layoutCompact}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {LIBRARIES.map((item) => {
                const active = libraries.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setLibraries((current) => (active ? current.filter((value) => value !== item) : [...current, item]))}
                    className={`rounded-full border px-3 py-1.5 text-sm ${active ? "border-accent bg-accent-soft" : "border-line"}`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
        {step === 5 ? (
          <>
            <h1 className="display text-4xl text-navy">{t.onboarding.readyTitle}</h1>
            <p className="text-lg leading-8 text-muted">{t.onboarding.readyBody}</p>
          </>
        ) : null}
        {error && retry ? <RetryNotice message={error} retryLabel={t.app.retry} onRetry={retry} busy={saving} /> : null}
        <div className="flex flex-wrap gap-2">
          {step > 1 ? (
            <Button variant="secondary" onClick={() => void persist(step - 1, "back")} disabled={saving}>
              {label("back", t.onboarding.back)}
            </Button>
          ) : null}
          {step < 5 ? (
            <Button onClick={() => void persist(step + 1, "next")} disabled={saving}>
              {label("next", t.onboarding.next)}
            </Button>
          ) : (
            <Button onClick={() => void finish()} disabled={saving}>
              {label("finish", t.onboarding.enter)}
            </Button>
          )}
          {step > 1 && step < 5 ? (
            <Button variant="ghost" onClick={() => void persist(step + 1, "skip")} disabled={saving}>
              {label("skip", t.onboarding.skip)}
            </Button>
          ) : null}
        </div>
      </motion.section>
    </div>
  );
}
