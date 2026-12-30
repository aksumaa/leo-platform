"use client";

import { Fragment, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  dismissTimeoutNotice,
  getTimeoutNotice,
  subscribeTimeoutNotice,
  trackActivation,
  type RetryAction,
} from "@/lib/client";

function replayFor(event: Event): RetryAction | null {
  const target = event.target;
  if (!(target instanceof HTMLElement) || target.closest("[data-timeout-notice]")) return null;

  if (event.type === "submit" && target instanceof HTMLFormElement) {
    return () => {
      if (!target.isConnected) return false;
      target.requestSubmit();
    };
  }

  if (event.type === "change") {
    if (target instanceof HTMLSelectElement) {
      const value = target.value;
      return () => {
        if (!target.isConnected) return false;
        target.value = value;
        target.dispatchEvent(new Event("change", { bubbles: true }));
      };
    }
    if (target instanceof HTMLInputElement && target.type === "checkbox") {
      return () => {
        if (!target.isConnected) return false;
        target.click();
      };
    }
    if (target instanceof HTMLInputElement && target.type === "file") {
      return () => {
        if (!target.isConnected) return false;
        target.dispatchEvent(new Event("change", { bubbles: true }));
      };
    }
    return null;
  }

  const button = target.closest("button");
  if (!button || button.closest("a") || (button.type === "submit" && button.form)) return null;
  return () => {
    if (!button.isConnected || button.disabled) return false;
    button.click();
  };
}

export function RetryNotice({
  message,
  retryLabel,
  onRetry,
  busy = false,
}: {
  message: string;
  retryLabel: string;
  onRetry: () => void;
  busy?: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-accent-soft px-4 py-3 text-left text-sm leading-6 text-ink"
    >
      <p className="min-w-0 flex-1">{message}</p>
      <Button variant="secondary" onClick={onRetry} disabled={busy}>
        {retryLabel}
      </Button>
    </div>
  );
}

export function TimeoutNoticeHost({
  children,
  message,
  retryLabel,
  dismissLabel,
}: {
  children: ReactNode;
  message: string;
  retryLabel: string;
  dismissLabel: string;
}) {
  const notice = useSyncExternalStore(subscribeTimeoutNotice, getTimeoutNotice, () => null);
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const onEvent = (event: Event) => {
      const replay = replayFor(event);
      if (replay) trackActivation(replay);
      const current = getTimeoutNotice();
      if (current && current.path !== window.location.pathname) dismissTimeoutNotice();
    };
    const types = ["click", "submit", "change"] as const;
    types.forEach((type) => document.addEventListener(type, onEvent, true));
    return () => types.forEach((type) => document.removeEventListener(type, onEvent, true));
  }, []);

  function retry() {
    const action = notice?.retry;
    dismissTimeoutNotice();
    if (!action || action() === false) setGeneration((value) => value + 1);
  }

  return (
    <>
      <Fragment key={generation}>{children}</Fragment>
      {notice ? (
        <div
          data-timeout-notice=""
          role="alert"
          className="mobile-toast fixed inset-x-0 bottom-4 z-[60] mx-auto flex w-[calc(100%-2rem)] max-w-lg flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-sm leading-6 text-ink shadow-[var(--shadow)]"
        >
          <p className="min-w-0 flex-1">{message}</p>
          <div className="flex gap-2">
            <Button onClick={retry}>{retryLabel}</Button>
            <Button variant="ghost" onClick={dismissTimeoutNotice}>
              {dismissLabel}
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
