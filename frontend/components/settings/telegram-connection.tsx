"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/empty-state";
import { apiFetch, inlineError } from "@/lib/client";
import { isTelegramMiniApp, openTelegramDeepLink } from "@/lib/telegram";

interface TelegramStatus {
  configured: boolean;
  connected: boolean;
}

interface TelegramLink {
  url: string;
  expires_at: string;
}

const POLL_MS = 3000;

export function TelegramConnection() {
  const { t } = useApp();
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [link, setLink] = useState<TelegramLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<TelegramStatus>("/api/telegram/status", { timeoutHandling: "silent" })
      .then((value) => {
        if (active) setStatus(value);
      })
      .catch((err: unknown) => {
        if (active) setError(inlineError(err, t.telegram.failed) ?? t.telegram.failed);
      });
    return () => {
      active = false;
    };
    // Load the connection state once when Settings opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!link) return;
    let active = true;
    const expires = Date.parse(link.expires_at);
    const timer = window.setInterval(() => {
      if (Date.now() > expires) {
        setLink(null);
        return;
      }
      apiFetch<TelegramStatus>("/api/telegram/status", { timeoutHandling: "silent" })
        .then((value) => {
          if (!active || !value.connected) return;
          setStatus(value);
          setLink(null);
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [link]);

  async function connect() {
    setBusy(true);
    setError(null);
    const inMiniApp = isTelegramMiniApp();
    // Open the tab during the click in regular browsers so popups are not blocked;
    // inside Telegram Mini App WebView, window.open fails so use openTelegramLink instead.
    const tab = inMiniApp ? null : window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const created = await apiFetch<TelegramLink>("/api/telegram/link", { method: "POST", timeoutHandling: "local" });
      setLink(created);
      if (inMiniApp) {
        if (!openTelegramDeepLink(created.url)) {
          window.location.href = created.url;
        }
      } else if (tab) {
        tab.location.href = created.url;
      }
    } catch (err) {
      tab?.close();
      setError(inlineError(err, t.telegram.failed) ?? t.telegram.failed);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError(null);
    try {
      await apiFetch<void>("/api/telegram/link", { method: "DELETE", timeoutHandling: "local" });
      setStatus((value) => (value ? { ...value, connected: false } : value));
    } catch (err) {
      setError(inlineError(err, t.app.saveFailed) ?? t.app.saveFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel grid gap-3 p-5" data-testid="telegram-connection" aria-label={t.telegram.title}>
      <p className="text-sm text-muted">{t.telegram.title}</p>
      {status?.connected ? null : <p className="text-sm text-muted">{t.telegram.description}</p>}
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      {status?.connected ? (
        <>
          <Notice>{t.telegram.connected}</Notice>
          <Button variant="secondary" disabled={busy} onClick={() => void disconnect()}>
            {t.telegram.disconnect}
          </Button>
        </>
      ) : status && !status.configured ? (
        <>
          <p className="text-sm text-muted">{t.telegram.unavailable}</p>
          <Button disabled>{t.telegram.connect}</Button>
        </>
      ) : (
        <>
          {link ? (
            <Notice>
              {t.telegram.pending}{" "}
              <a
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-accent underline"
                onClick={(event) => {
                  if (isTelegramMiniApp() && openTelegramDeepLink(link.url)) {
                    event.preventDefault();
                  }
                }}
              >
                {t.telegram.open}
              </a>
            </Notice>
          ) : null}
          <Button disabled={busy || !status} onClick={() => void connect()}>
            {busy ? t.telegram.connecting : t.telegram.connect}
          </Button>
        </>
      )}
    </section>
  );
}
