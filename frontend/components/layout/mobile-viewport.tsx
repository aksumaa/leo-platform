"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Insets = { top?: number; bottom?: number; left?: number; right?: number };

interface TelegramWebApp {
  platform?: string;
  initData?: string;
  viewportHeight?: number;
  viewportStableHeight?: number;
  safeAreaInset?: Insets;
  contentSafeAreaInset?: Insets;
  ready: () => void;
  expand: () => void;
  disableVerticalSwipes?: () => void;
  isVersionAtLeast?: (version: string) => boolean;
  onEvent: (event: string, handler: () => void) => void;
  offEvent: (event: string, handler: () => void) => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (handler: () => void) => void;
    offClick: (handler: () => void) => void;
  };
}

type TelegramWindow = Window & {
  Telegram?: { WebApp?: TelegramWebApp };
  TelegramWebviewProxy?: unknown;
};

const ROOT_PATHS = new Set(["/", "/dashboard", "/login", "/onboarding"]);

function launchedFromTelegram() {
  const w = window as TelegramWindow;
  if (w.Telegram?.WebApp || w.TelegramWebviewProxy) return true;
  if (window.location.hash.includes("tgWebApp")) return true;
  try {
    return Boolean(window.sessionStorage.getItem("__telegram__initParams"));
  } catch {
    return false;
  }
}

function loadTelegram(): Promise<TelegramWebApp | null> {
  const w = window as TelegramWindow;
  if (w.Telegram?.WebApp) return Promise.resolve(w.Telegram.WebApp);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://telegram.org/js/telegram-web-app.js";
    script.async = true;
    script.onload = () => resolve(w.Telegram?.WebApp ?? null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
}

function supports(app: TelegramWebApp, version: string) {
  try {
    return app.isVersionAtLeast ? app.isVersionAtLeast(version) : true;
  } catch {
    return false;
  }
}

export function MobileViewport() {
  const pathname = usePathname();
  const router = useRouter();
  const [telegram, setTelegram] = useState<TelegramWebApp | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const style = document.documentElement.style;
    const update = () => {
      if (viewport.scale > 1.01) return;
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      style.setProperty("--vv-height", `${Math.round(viewport.height)}px`);
      style.setProperty("--vv-top", `${Math.round(viewport.offsetTop)}px`);
      style.setProperty("--keyboard-inset", `${inset > 80 ? Math.round(inset) : 0}px`);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  useEffect(() => {
    if (!launchedFromTelegram()) return;
    let cancelled = false;
    let cleanup = () => {};
    void loadTelegram().then((app) => {
      if (cancelled || !app) return;
      if (app.platform === "unknown" && !app.initData) return;
      const root = document.documentElement;
      const sync = () => {
        const height = app.viewportStableHeight || app.viewportHeight;
        if (height) root.style.setProperty("--app-height", `${Math.round(height)}px`);
        for (const side of ["top", "bottom", "left", "right"] as const) {
          const inset = (app.safeAreaInset?.[side] ?? 0) + (app.contentSafeAreaInset?.[side] ?? 0);
          root.style.setProperty(`--tg-inset-${side}`, `${inset}px`);
        }
      };
      const events = ["viewportChanged", "safeAreaChanged", "contentSafeAreaChanged"];
      try {
        app.ready();
        app.expand();
        if (supports(app, "7.7")) app.disableVerticalSwipes?.();
        root.dataset.telegram = "true";
        sync();
        events.forEach((event) => app.onEvent(event, sync));
        cleanup = () => events.forEach((event) => app.offEvent(event, sync));
        setTelegram(app);
      } catch {
        delete root.dataset.telegram;
      }
    });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  useEffect(() => {
    const back = telegram?.BackButton;
    if (!telegram || !back || !supports(telegram, "6.1")) return;
    if (ROOT_PATHS.has(pathname)) {
      back.hide();
      return;
    }
    const onBack = () => {
      const overlay = document.querySelector<HTMLElement>("[data-mobile-drawer] [data-close], .mobile-sheet [data-close], .mobile-sheet [data-close-host] button, dialog[open] button[aria-label]");
      if (overlay) {
        overlay.click();
        return;
      }
      if (window.history.length > 1) router.back();
      else router.push("/dashboard");
    };
    back.onClick(onBack);
    back.show();
    return () => {
      back.offClick(onBack);
      back.hide();
    };
  }, [telegram, pathname, router]);

  return null;
}
