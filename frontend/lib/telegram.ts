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
