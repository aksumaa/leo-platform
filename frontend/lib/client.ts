import type { Locale } from "@/lib/types";
import { clearReferral, referralCode } from "@/lib/referral";
import { getDictionary } from "@/locales";
import { coinsText } from "@/locales/coins";

function resolveApiUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") return "";
  return "http://localhost:8000";
}

export const API_URL = resolveApiUrl();

const ACCESS_KEY = "leo.access";
const REFRESH_KEY = "leo.refresh";
const REMEMBER_KEY = "leo.remember";

export class ApiError extends Error {
  status: number;
  code?: string;
  retryAfter?: number;

  constructor(status: number, message: string, code?: string, retryAfter?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export class RequestTimeoutError extends ApiError {
  constructor() {
    super(0, getDictionary(currentLocale).app.requestTimeout);
    this.name = "RequestTimeoutError";
  }
}

export function isRequestTimeout(error: unknown): error is RequestTimeoutError {
  return error instanceof RequestTimeoutError;
}

function stores(): Storage[] {
  if (typeof window === "undefined") return [];
  return [window.localStorage, window.sessionStorage];
}

function readToken(key: string): string | null {
  for (const store of stores()) {
    const value = store.getItem(key);
    if (value) return value;
  }
  return null;
}

export function getAccessToken(): string | null {
  return readToken(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  return readToken(REFRESH_KEY);
}

export function setTokens(access: string, refresh: string, remember = true): void {
  const primary = remember ? window.localStorage : window.sessionStorage;
  const secondary = remember ? window.sessionStorage : window.localStorage;
  secondary.removeItem(ACCESS_KEY);
  secondary.removeItem(REFRESH_KEY);
  primary.setItem(ACCESS_KEY, access);
  primary.setItem(REFRESH_KEY, refresh);
  window.localStorage.setItem(REMEMBER_KEY, remember ? "1" : "0");
}

export function clearTokens(): void {
  clearReferral();
  for (const store of stores()) {
    store.removeItem(ACCESS_KEY);
    store.removeItem(REFRESH_KEY);
  }
}

export const REQUEST_TIMEOUT_MS = 30_000;
export const LONG_REQUEST_TIMEOUT_MS = 120_000;

const LONG_REQUEST = /\/api\/(assistant\/ask|transcriptions)|\/(analyze|outline|draft|revise|export|file)(\?|$)/;

/**
 * notify: show the shared timeout banner with a retry action.
 * local: the caller renders its own timeout error and retry.
 * silent: optional background work; only reject.
 */
export type TimeoutHandling = "notify" | "local" | "silent";

export interface ApiRequestInit extends RequestInit {
  timeoutMs?: number;
  timeoutHandling?: TimeoutHandling;
  onRetry?: RetryAction;
  /** Called with the uploaded share of the request body, from 0 to 1. */
  onUploadProgress?: (progress: number) => void;
}

/** Returns false when the original control is gone and the page should reload instead. */
export type RetryAction = () => boolean | void;

export interface TimeoutNotice {
  id: number;
  path: string;
  retry: RetryAction | null;
}

let currentLocale: Locale = "en";
let noticeId = 0;
let notice: TimeoutNotice | null = null;
const noticeListeners = new Set<() => void>();
let activation: RetryAction | null = null;

export function setApiLocale(locale: Locale): void {
  currentLocale = locale;
}

export function getTimeoutNotice(): TimeoutNotice | null {
  return notice;
}

export function subscribeTimeoutNotice(listener: () => void): () => void {
  noticeListeners.add(listener);
  return () => {
    noticeListeners.delete(listener);
  };
}

export function dismissTimeoutNotice(): void {
  if (!notice) return;
  notice = null;
  noticeListeners.forEach((listener) => listener());
}

/** Remembers the control the user just used so a timed-out request can be retried. */
export function trackActivation(replay: RetryAction): void {
  activation = replay;
  window.setTimeout(() => {
    if (activation === replay) activation = null;
  }, 0);
}

/** Returns the retry action for the control the user just used, if any. */
export function currentRetryAction(): RetryAction | undefined {
  return activation ?? undefined;
}

function timeoutFor(path: string, init: RequestInit): number {
  if (typeof FormData !== "undefined" && init.body instanceof FormData) return LONG_REQUEST_TIMEOUT_MS;
  return LONG_REQUEST.test(path) ? LONG_REQUEST_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
}

const METERED = /\/api\/(assistant\/ask|transcriptions|documents|thoughts)|\/(analyze|outline|draft|revise)$/;

async function parseError(response: Response, path = ""): Promise<ApiError> {
  let message = response.statusText || "Request failed";
  let code: string | undefined;
  try {
    const body = (await response.json()) as { detail?: string | { msg?: string }[]; code?: string };
    if (typeof body.detail === "string") message = body.detail;
    else if (Array.isArray(body.detail) && body.detail[0]?.msg) message = body.detail[0].msg;
    if (typeof body.code === "string") code = body.code;
  } catch {
    // Fall through to status text.
  }
  if (code === "storage_limit") message = coinsText[currentLocale].storageLimit;
  if (code === "daily_limit") {
    message = path.includes("/transcriptions")
      ? getDictionary(currentLocale).voice.errors.dailyLimit
      : coinsText[currentLocale].dailyLimit;
  }
  const retryAfter = Number(response.headers.get("Retry-After"));
  return new ApiError(response.status, message, code, retryAfter > 0 ? retryAfter : undefined);
}

/** fetch cannot report upload progress, so uploads that need it go through XMLHttpRequest. */
function uploadWithProgress(url: string, init: RequestInit, onProgress: (progress: number) => void): Promise<Response> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const signal = init.signal;
    const abort = () => xhr.abort();
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    signal?.addEventListener("abort", abort, { once: true });
    xhr.open(init.method ?? "POST", url);
    new Headers(init.headers).forEach((value, key) => xhr.setRequestHeader(key, value));
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(Math.min(1, event.loaded / event.total));
    };
    xhr.upload.onload = () => onProgress(1);
    xhr.onloadend = () => signal?.removeEventListener("abort", abort);
    xhr.onload = () => {
      const headers = new Headers();
      for (const line of xhr.getAllResponseHeaders().trim().split(/\r?\n/)) {
        const index = line.indexOf(":");
        if (index > 0) headers.append(line.slice(0, index).trim(), line.slice(index + 1).trim());
      }
      const empty = xhr.status === 204 || xhr.status === 205 || xhr.status === 304;
      resolve(new Response(empty ? null : xhr.responseText, { status: xhr.status, statusText: xhr.statusText, headers }));
    };
    xhr.onerror = () => reject(new TypeError("Failed to fetch"));
    xhr.onabort = () => reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    xhr.send(init.body as XMLHttpRequestBodyInit);
  });
}

type Outcome<T> = { unauthorized: true; message: string } | { unauthorized: false; value: T };

async function send<T>(
  path: string,
  init: RequestInit,
  timeoutMs: number,
  read: (response: Response) => Promise<T>,
  onUploadProgress?: (progress: number) => void,
): Promise<Outcome<T>> {
  const controller = new AbortController();
  const callerSignal = init.signal;
  const forwardAbort = () => controller.abort(callerSignal?.reason);
  if (callerSignal?.aborted) forwardAbort();
  else callerSignal?.addEventListener("abort", forwardAbort, { once: true });

  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new RequestTimeoutError());
      controller.abort();
    }, timeoutMs);
  });

  const work = (async (): Promise<Outcome<T>> => {
    const requestInit = { ...init, signal: controller.signal };
    const response = onUploadProgress
      ? await uploadWithProgress(`${API_URL}${path}`, requestInit, onUploadProgress)
      : await fetch(`${API_URL}${path}`, requestInit);
    if (response.status === 401) return { unauthorized: true, message: (await parseError(response)).message };
    if (init.method && init.method !== "GET" && METERED.test(path)) window.dispatchEvent(new Event("leo:usage"));
    if (!response.ok) throw await parseError(response, path);
    return { unauthorized: false, value: await read(response) };
  })();
  // The aborted request settles after the deadline; its rejection is expected.
  work.catch(() => undefined);

  try {
    return await Promise.race([work, deadline]);
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener("abort", forwardAbort);
  }
}

let refreshPromise: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = rotateRefreshToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

async function rotateRefreshToken(): Promise<boolean> {
  const refresh = getRefreshToken();
  if (!refresh) return false;
  try {
    const outcome = await send(
      "/api/auth/refresh",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refresh }),
      },
      REQUEST_TIMEOUT_MS,
      (response) => response.json() as Promise<{ access_token: string; refresh_token: string }>,
    );
    if (outcome.unauthorized) {
      clearTokens();
      return false;
    }
    const remember = window.localStorage.getItem(REMEMBER_KEY) !== "0";
    setTokens(outcome.value.access_token, outcome.value.refresh_token, remember);
    return true;
  } catch (error) {
    if (error instanceof ApiError && !isRequestTimeout(error)) {
      clearTokens();
      return false;
    }
    throw error;
  }
}

async function request<T>(
  path: string,
  init: ApiRequestInit,
  retryAuth: boolean,
  read: (response: Response) => Promise<T>,
): Promise<T> {
  const { timeoutMs: requestedTimeout, timeoutHandling = "notify", onRetry, onUploadProgress, ...requestInit } = init;
  const replay = onRetry ?? activation;
  const timeoutMs = requestedTimeout ?? timeoutFor(path, requestInit);

  const attempt = () => {
    const headers = new Headers(requestInit.headers);
    const token = getAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const referral = referralCode(Boolean(token));
    if (referral) headers.set("X-Referral-Code", referral);
    if (requestInit.body && !(requestInit.body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return send(path, { ...requestInit, headers }, timeoutMs, read, onUploadProgress);
  };

  try {
    let outcome = await attempt();
    if (outcome.unauthorized && retryAuth && getRefreshToken() && (await refreshAccessToken())) {
      outcome = await attempt();
    }
    if (outcome.unauthorized) throw new ApiError(401, outcome.message);
    return outcome.value;
  } catch (error) {
    if (isRequestTimeout(error) && timeoutHandling === "notify") {
      notice = { id: ++noticeId, path: window.location.pathname, retry: replay };
      noticeListeners.forEach((listener) => listener());
    }
    throw error;
  }
}

export function apiFetch<T>(path: string, init: ApiRequestInit = {}, retry = true): Promise<T> {
  return request(path, init, retry, async (response) =>
    response.status === 204 ? (undefined as T) : ((await response.json()) as T),
  );
}

export function apiBlob(path: string, init: ApiRequestInit = {}): Promise<Blob> {
  return request(path, init, true, (response) => response.blob());
}

/** Message for an inline error slot. Timeouts are shown by the shared timeout banner. */
export function inlineError(error: unknown, fallback: string): string | null {
  if (isRequestTimeout(error)) return null;
  return error instanceof Error ? error.message : fallback;
}
