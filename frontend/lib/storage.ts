import type { Workspace } from "@/lib/types";

const STORAGE_KEY = "leo.workspace.v1";

const listeners = new Set<() => void>();

const SERVER_WORKSPACE = emptyWorkspace();
let snapshot: Workspace = SERVER_WORKSPACE;
let hydrated = false;

export function emptyWorkspace(): Workspace {
  return {
    version: 1,
    users: [],
    sessionUserId: null,
    preferences: { theme: "light", locale: "en" },
    libraries: [],
    notes: [],
    vocab: [],
    goals: [],
    activity: [],
  };
}

export function loadWorkspace(): Workspace {
  if (typeof window === "undefined") return emptyWorkspace();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyWorkspace();
    const parsed = JSON.parse(raw) as Workspace;
    if (parsed.version !== 1) return emptyWorkspace();
    return { ...emptyWorkspace(), ...parsed };
  } catch {
    return emptyWorkspace();
  }
}

export function saveWorkspace(workspace: Workspace): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
}

export function subscribeWorkspace(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getWorkspaceSnapshot(): Workspace {
  return snapshot;
}

export function getServerWorkspaceSnapshot(): Workspace {
  return SERVER_WORKSPACE;
}

export function isWorkspaceHydrated(): boolean {
  return hydrated;
}

export function getServerHydratedSnapshot(): boolean {
  return false;
}

export function hydrateWorkspace(): void {
  if (hydrated || typeof window === "undefined") return;
  snapshot = loadWorkspace();
  hydrated = true;
  listeners.forEach((listener) => listener());
}

export function updateWorkspace(updater: (current: Workspace) => Workspace): void {
  snapshot = updater(hydrated ? snapshot : loadWorkspace());
  hydrated = true;
  saveWorkspace(snapshot);
  listeners.forEach((listener) => listener());
}
