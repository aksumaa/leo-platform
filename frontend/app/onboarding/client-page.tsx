"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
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

  useEffect(() => {
    if (!ready || sessionError) return;
    if (!user) router.replace("/login");
    else if (user.onboardingComplete) router.replace("/dashboard");
    else {
      setStep(user.onboardingStep || 1);
      const prefs = user.onboardingPreferences;
      if (Array.isArray(prefs.uses)) setUses(prefs.uses.filter((item): item is string => typeof item === "string"));
      if (Array.isArray(prefs.libraries)) {
        setLibraries(prefs.libraries.filter((item): item is string => typeof item === "string"));
      }
      if (prefs.density === "compact" || prefs.density === "comfortable") setDensity(prefs.density);
    }
  }, [ready, user, router, sessionError]);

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

  function fail(err: unknown, again: () => void) {
    setError(err instanceof Error ? err.message : t.app.saveFailed);
    setRetry(isRequestTimeout(err) ? () => again : null);
  }

  async function persist(nextStep: number) {
    setSaving(true);
    setError(null);
    setRetry(null);
    try {
      await saveOnboarding({ step: nextStep, preferences, language: locale, theme });
      setStep(nextStep);
    } catch (err) {
      fail(err, () => void persist(nextStep));
    } finally {
      setSaving(false);
    }
  }

  async function finish() {
    setSaving(true);
    setError(null);
    setRetry(null);
    try {
      await completeOnboarding({ libraries, preferences, language: locale, theme });
      router.push("/dashboard");
    } catch (err) {
      fail(err, () => void finish());
    } finally {
      setSaving(false);
    }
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
      <AnimatePresence mode="wait">
        <motion.section
          key={step}
          initial={reduce ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduce ? undefined : { opacity: 0, y: -12 }}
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
          {error && retry ? <RetryNotice message={t.app.requestTimeout} retryLabel={t.app.retry} onRetry={retry} busy={saving} /> : null}
          {error && !retry ? <p className="text-sm text-danger">{error}</p> : null}
          <div className="flex flex-wrap gap-2">
            {step > 1 ? (
              <Button variant="secondary" onClick={() => void persist(step - 1)} disabled={saving}>
                {t.onboarding.back}
              </Button>
            ) : null}
            {step < 5 ? (
              <Button onClick={() => void persist(step + 1)} disabled={saving}>
                {t.onboarding.next}
              </Button>
            ) : (
              <Button onClick={() => void finish()} disabled={saving}>
                {saving ? t.app.saving : t.onboarding.enter}
              </Button>
            )}
            {step > 1 && step < 5 ? (
              <Button variant="ghost" onClick={() => void persist(step + 1)} disabled={saving}>
                {t.onboarding.skip}
              </Button>
            ) : null}
          </div>
        </motion.section>
      </AnimatePresence>
    </div>
  );
}
