export const DASHBOARD_WIDGETS = [
  "welcome",
  "capture",
  "recent",
  "libraries",
  "continue",
  "learning",
  "assistant",
] as const;

export type DashboardWidget = (typeof DASHBOARD_WIDGETS)[number];

export interface DashboardPrefs {
  layout_preferences: { density?: "comfortable" | "compact" };
  visible_widgets: DashboardWidget[];
  recent_views: Array<{ href: string; title: string; kind: string; at: string }>;
}

const KEY = "leo.dashboard";

export function readDashboardWidgets(): DashboardWidget[] {
  if (typeof window === "undefined") return [...DASHBOARD_WIDGETS];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as DashboardWidget[] | null;
    if (!Array.isArray(parsed) || parsed.length === 0) return [...DASHBOARD_WIDGETS];
    return DASHBOARD_WIDGETS.filter((item) => parsed.includes(item));
  } catch {
    return [...DASHBOARD_WIDGETS];
  }
}

export function writeDashboardWidgets(widgets: DashboardWidget[]) {
  window.localStorage.setItem(KEY, JSON.stringify(widgets));
}
