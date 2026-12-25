export interface RecentItem {
  href: string;
  title: string;
  kind: string;
  at: string;
}

const KEY = "leo.recent";

export function readRecent(): RecentItem[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as RecentItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function rememberRecent(item: Omit<RecentItem, "at">) {
  const next = [{ ...item, at: new Date().toISOString() }, ...readRecent().filter((entry) => entry.href !== item.href)].slice(0, 8);
  window.localStorage.setItem(KEY, JSON.stringify(next));
}
