import { ApiError, apiFetch, clearTokens, getRefreshToken, isRequestTimeout, setTokens } from "@/lib/client";
import type { Locale } from "@/lib/types";
import { getDictionary } from "@/locales";
import { accountText, type AccountText } from "@/locales/account";

export type ReauthMethod = "password" | "google" | "email" | "telegram";

export interface AccountSecurity {
  email: string | null;
  has_password: boolean;
  methods: ReauthMethod[];
  google_confirmed: boolean;
}

export interface DeletionImpact {
  owned: { id: string; name: string; members: number; public: boolean }[];
  joined: { id: string; name: string; contributions: number }[];
}

/** An error kept as a key, so it follows a language change. */
export type AccountProblem = keyof AccountText["errors"] | "timeout" | "offline" | "blocked" | "email" | "short" | "mismatch" | "code" | "empty";

export function problemOf(error: unknown): AccountProblem {
  if (isRequestTimeout(error)) return "timeout";
  if (!(error instanceof ApiError)) return "offline";
  if (error.code === "blocked") return "blocked";
  if (error.code && error.code in accountText.en.errors) return error.code as AccountProblem;
  return "generic";
}

export function problemText(problem: AccountProblem, locale: Locale): string {
  const t = getDictionary(locale);
  const a = accountText[locale];
  switch (problem) {
    case "timeout":
      return t.app.requestTimeout;
    case "offline":
      return t.app.requestFailed;
    case "blocked":
      return t.admin.accountBlocked;
    case "email":
      return t.auth.emailInvalid;
    case "short":
      return t.auth.passwordShort;
    case "mismatch":
      return t.auth.passwordMismatch;
    case "empty":
      return a.errors.invalid_password;
    case "code":
      return a.codeInvalid;
    default:
      return a.errors[problem];
  }
}

export function checkNewPassword(password: string, confirm: string): AccountProblem | null {
  if (password.length < 8) return "short";
  if (password !== confirm) return "mismatch";
  return null;
}

function post<T>(path: string, body: unknown, timeoutMs?: number): Promise<T> {
  return apiFetch<T>(path, {
    method: "POST",
    body: JSON.stringify(body),
    credentials: "include",
    timeoutHandling: "local",
    timeoutMs,
  });
}

export const loadSecurity = () =>
  apiFetch<AccountSecurity>("/api/account/security", { credentials: "include", timeoutHandling: "local" });

export const loadImpact = () => apiFetch<DeletionImpact>("/api/account/deletion", { timeoutHandling: "local" });

export const requestReset = (email: string, language: Locale) => post("/api/auth/forgot-password", { email, language });

export const resetPassword = (token: string, password: string) => post("/api/auth/reset-password", { token, password });

export const sendCode = (method: "email" | "telegram", language: Locale) =>
  post("/api/account/reauth/code", { method, language });

export const startGoogleReauth = (action: "password" | "delete") =>
  post<{ url: string }>("/api/account/reauth/google", { action });

/** The server ends every session and returns a new one for this device. */
export async function savePassword(
  kind: "change" | "set",
  body: { current_password?: string; new_password: string; code?: string },
): Promise<void> {
  const tokens = await post<{ access_token: string; refresh_token: string }>(`/api/account/password/${kind}`, {
    ...body,
    refresh_token: getRefreshToken(),
  });
  setTokens(tokens.access_token, tokens.refresh_token, window.localStorage.getItem("leo.remember") !== "0");
}

export async function deleteAccount(body: { password?: string; code?: string; confirm_shared: boolean }): Promise<void> {
  await post<void>("/api/account/delete", body, 120_000);
  clearTokens();
  for (const key of ["leo.recent", "leo.dashboard", "leo.workspace.v1"]) window.localStorage.removeItem(key);
}
