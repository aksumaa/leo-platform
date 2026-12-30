"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/empty-state";
import { RetryNotice } from "@/components/ui/timeout-notice";
import { isRequestTimeout } from "@/lib/client";
import { isTelegramMiniApp } from "@/lib/telegram";

function subscribe() {
  return () => {};
}

/** The bot opens "/", so inside Telegram go straight to the workspace. */
export function MiniAppEntry({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { t } = useApp();
  const inMiniApp = useSyncExternalStore(subscribe, isTelegramMiniApp, () => false);
  useEffect(() => {
    if (inMiniApp) router.replace("/dashboard");
  }, [inMiniApp, router]);
  return inMiniApp ? <LoadingState label={t.app.loading} /> : children;
}

export function MiniAppSignIn({ linked, onExisting }: { linked: boolean; onExisting: () => void }) {
  const { t, continueWithTelegram } = useApp();
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  async function onSubmit(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    setError(null);
    setFailure(null);
    if (!linked && !terms) {
      setError(t.auth.termsRequired);
      return;
    }
    setBusy(true);
    try {
      // AuthCard redirects once the user is set.
      await continueWithTelegram();
    } catch (err) {
      setFailure(isRequestTimeout(err) ? t.app.requestTimeout : t.app.requestFailed);
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-4" data-testid="mini-app-sign-in" onSubmit={(event) => void onSubmit(event)}>
      <div>
        <p className="text-xs tracking-[0.18em] text-accent uppercase">{t.tagline}</p>
        <h1 className="display mt-2 text-4xl text-navy">{t.miniApp.title}</h1>
        {linked ? null : <p className="mt-3 text-sm leading-6 text-muted">{t.miniApp.body}</p>}
      </div>
      {linked ? null : (
        <label className="flex items-start gap-2 text-sm text-muted">
          <input type="checkbox" checked={terms} onChange={(event) => setTerms(event.target.checked)} className="mt-1" />
          <span>{t.auth.terms}</span>
        </label>
      )}
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {failure ? <RetryNotice message={failure} retryLabel={t.app.retry} onRetry={() => void onSubmit()} busy={busy} /> : null}
      <Button type="submit" disabled={busy}>
        {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : null}
        {t.miniApp.continue}
      </Button>
      <Button variant="secondary" disabled={busy} onClick={onExisting}>
        {t.miniApp.haveAccount}
      </Button>
    </form>
  );
}
