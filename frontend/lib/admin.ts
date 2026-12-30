import { API_URL, ApiError, REQUEST_TIMEOUT_MS } from "@/lib/client";

const TOKEN_KEY = "leo.admin";

export interface AdminUsage {
  voice_minutes: number;
  ai_cost_usd: number;
  unpriced_calls: number;
}

export interface AdminActivity {
  feature: string;
  count: number;
  tokens: number;
  ai_cost_usd: number;
}

export interface AdminOverview {
  users: { total: number; new_7d: number; active_7d: number; pro: number; blocked: number };
  usage: AdminUsage;
  usage_30d: AdminUsage;
  uploads: number;
  upload_bytes: number;
  content: Record<string, number>;
  activity: AdminActivity[];
  metered_since: string | null;
}

export interface AdminUser extends AdminUsage {
  id: string;
  email: string | null;
  full_name: string;
  language: string;
  telegram_linked: boolean;
  created_at: string;
  last_active_at: string | null;
  plan: "free" | "pro";
  coins: number;
  blocked: boolean;
  notes: number;
  uploads: number;
  upload_bytes: number;
}

export interface AdminUserDetail extends AdminUser {
  usage_30d: AdminUsage;
  content: Record<string, number>;
  activity: AdminActivity[];
}

export interface AdminUserPage {
  items: AdminUser[];
  total: number;
  page: number;
  page_size: number;
}

export interface AdminReportPerson {
  id: string;
  label: string;
  blocked: boolean;
}

export interface AdminReportPage {
  items: {
    id: string;
    reason: string;
    created_at: string;
    library_id: string;
    library_name: string | null;
    library_reports: number;
    owner: AdminReportPerson;
    reporter: AdminReportPerson;
  }[];
  total: number;
  page: number;
  page_size: number;
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  target_email: string | null;
  created_at: string;
}

export function getAdminToken(): string | null {
  return window.sessionStorage.getItem(TOKEN_KEY);
}

export function setAdminToken(token: string | null): void {
  if (token) window.sessionStorage.setItem(TOKEN_KEY, token);
  else window.sessionStorage.removeItem(TOKEN_KEY);
}

/** Separate from apiFetch so the admin session never mixes with a user session. */
export async function adminFetch<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  // The server requires this header with the session cookie, which blocks cross-site requests.
  const headers: Record<string, string> = { "X-LEO-Admin": "1" };
  const token = getAdminToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${API_URL}/api/admin${path}`, {
    method,
    headers,
    credentials: "include",
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new ApiError(response.status, "Admin request failed", payload?.code);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const ADMIN_GOOGLE_URL = `${API_URL}/api/admin/google/start`;

export function formatCost(value: number): string {
  return `$${value > 0 && value < 1 ? value.toFixed(4) : value.toFixed(2)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

/** 160 random bits in base32, made locally. */
export function generateTotpSecret(): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => alphabet[byte & 31]).join("");
}
