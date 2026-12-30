import { ApiError, apiFetch, isRequestTimeout } from "@/lib/client";
import type { Locale } from "@/lib/types";
import type { Dictionary } from "@/locales";

export interface TelegramWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: {
      id?: number;
      first_name?: string;
      username?: string;
      language_code?: string;
    };
  };
  ready?: () => void;
  expand?: () => void;
  openTelegramLink?: (url: string) => void;
  openLink?: (url: string) => void;
  onEvent?: (event: string, handler: () => void) => void;
  offEvent?: (event: string, handler: () => void) => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function getTelegramWebApp(): TelegramWebApp | null {
  if (typeof window === "undefined") return null;
  return window.Telegram?.WebApp ?? null;
}

export function getTelegramInitData(): string {
  return getTelegramWebApp()?.initData?.trim() ?? "";
}

export function isTelegramMiniApp(): boolean {
  return Boolean(getTelegramInitData());
}

export function initTelegramWebApp(): void {
  const webApp = getTelegramWebApp();
  if (!webApp || !getTelegramInitData()) return;
  webApp.ready?.();
  webApp.expand?.();
}

export function openTelegramDeepLink(url: string): boolean {
  const webApp = getTelegramWebApp();
  if (!webApp || !getTelegramInitData() || typeof webApp.openTelegramLink !== "function") {
    return false;
  }
  webApp.openTelegramLink(url);
  return true;
}

export type MiniAppState = "linked" | "unlinked" | "invalid" | "expired" | "unavailable" | "blocked" | "failed";

export interface WebAppStatus {
  linked: boolean;
  language: string;
}

export function webAppRequest<T>(action: "status" | "register" | "link", extra: { language?: Locale } = {}, silent = false) {
  return apiFetch<T>(`/api/telegram/webapp/${action}`, {
    method: "POST",
    body: JSON.stringify({ init_data: getTelegramInitData(), ...extra }),
    timeoutHandling: silent ? "silent" : "local",
  });
}

export function miniAppErrorState(error: unknown): MiniAppState {
  if (isRequestTimeout(error) || !(error instanceof ApiError)) return "failed";
  if (error.code === "expired_init_data") return "expired";
  if (error.code === "invalid_init_data" || error.status === 422) return "invalid";
  // A 404 without a code comes from a backend that predates these routes.
  if (error.code === "not_configured" || error.status === 404 || error.status === 405) return "unavailable";
  if (error.status === 403) return "blocked";
  return "failed";
}

export function miniAppStateMessage(state: MiniAppState, t: Dictionary): string | null {
  switch (state) {
    case "invalid":
      return t.miniApp.invalid;
    case "expired":
      return t.miniApp.expired;
    case "unavailable":
      return t.miniApp.notConfigured;
    case "blocked":
      return t.admin.accountBlocked;
    case "failed":
      return t.app.requestFailed;
    default:
      return null;
  }
}

/** Localized message for a failed Telegram connection request. */
export function telegramErrorMessage(error: unknown, t: Dictionary, fallback: string): string {
  if (isRequestTimeout(error)) return t.app.requestTimeout;
  if (!(error instanceof ApiError)) return t.app.requestFailed;
  switch (error.code) {
    case "telegram_taken":
      return t.miniApp.taken;
    case "already_connected":
      return t.miniApp.alreadyConnected;
    case "credentials_required":
      return t.miniApp.credentialsRequired;
    case "invalid_init_data":
      return t.miniApp.invalid;
    case "expired_init_data":
      return t.miniApp.expired;
    case "not_configured":
      return t.miniApp.notConfigured;
  }
  if (error.status === 403) return t.admin.accountBlocked;
  if (error.status === 409) return t.miniApp.alreadyConnected;
  if (error.status === 502) return t.miniApp.unreachable;
  if (error.status === 503 && error.message.includes("Telegram")) return t.miniApp.notConfigured;
  return fallback;
}
