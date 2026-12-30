import { isTelegramMiniApp } from "@/lib/telegram";
import { ApiError, apiFetch } from "@/lib/client";

export type Visibility = "private" | "unlisted" | "selected" | "public";
export type MemberRole = "viewer" | "editor";
export type LibraryRole = "owner" | MemberRole | "reader";

export interface Reactions {
  like_count: number;
  liked: boolean;
  saved: boolean;
}

export interface SharedLibrary extends Reactions {
  id: string;
  user_id: string;
  name: string;
  description: string;
  color: string;
  kind: string;
  visibility: Visibility;
  role: LibraryRole;
  owner_name: string | null;
  note_count: number;
}

export interface SharedNote extends Partial<Reactions> {
  id: string;
  user_id: string;
  library_id: string | null;
  document_id: string | null;
  title: string;
  content: string;
  content_type: string;
  url: string | null;
  tags: string[];
  updated_at: string;
  author_name?: string | null;
}

export interface SharedFile {
  id: string;
  user_id: string;
  title: string;
  original_filename: string;
  file_type: string;
  file_size: number;
}

export interface LibraryContents {
  library: SharedLibrary;
  thoughts: SharedNote[];
  documents: SharedFile[];
}

export interface Invite {
  id: string;
  role: MemberRole;
  expires_at: string;
  created_at: string;
}

export interface SharingState {
  visibility: Visibility;
  members: Array<{ user_id: string; name: string; role: MemberRole }>;
  blocked: Array<{ user_id: string; name: string }>;
  invites: Invite[];
}

export function sharingFetch<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  return apiFetch<T>(path, {
    method,
    timeoutHandling: "local",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export function isUnavailable(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 422 || error.status === 403);
}

/** Implicit targets for new notes: only the user's own private libraries. */
export function isPrivateLibrary(library: { visibility: string; ownerId: string }, userId?: string): boolean {
  return library.visibility === "private" && (!userId || library.ownerId === userId);
}

export function visibilityOf(value: string): Visibility {
  return value === "unlisted" || value === "selected" || value === "public" ? value : "private";
}

const RETURN_KEY = "leo.returnTo";
const RETURN_PATH = /^\/invite\/[A-Za-z0-9_-]+$/;
// Pages the bot opens inside the Mini App.
const MINI_APP_PATH = /^\/(settings|coins|thoughts\/[0-9a-f-]{36})$/;

let loggedOut = false;

function canReturn(path: string): boolean {
  return RETURN_PATH.test(path) || (!loggedOut && MINI_APP_PATH.test(path) && isTelegramMiniApp());
}

/** After a deliberate logout, the next sign-in starts from the dashboard. */
export function forgetMiniAppPath(): void {
  loggedOut = true;
  if (MINI_APP_PATH.test(window.sessionStorage.getItem(RETURN_KEY) ?? "")) window.sessionStorage.removeItem(RETURN_KEY);
}

/** Remember a shared link so it reopens after sign-in or onboarding. */
export function rememberReturnPath(path: string): void {
  if (canReturn(path)) window.sessionStorage.setItem(RETURN_KEY, path);
}

export function returnPath(): string {
  const stored = window.sessionStorage.getItem(RETURN_KEY);
  return stored && canReturn(stored) ? stored : "/dashboard";
}

export function clearReturnPath(path: string): void {
  if (window.sessionStorage.getItem(RETURN_KEY) === path) window.sessionStorage.removeItem(RETURN_KEY);
}
