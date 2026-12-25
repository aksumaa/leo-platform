"use client";

import { useApp } from "@/components/providers/app-provider";
import type { Locale } from "@/lib/types";

export function PreferenceControls() {
  const { theme, locale, setTheme, setLocale, t } = useApp();

  return (
    <div className="flex items-center gap-2">
      <select
        aria-label={t.app.language}
        className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm"
        value={locale}
        onChange={(event) => setLocale(event.target.value as Locale)}
      >
        <option value="en">EN</option>
        <option value="ru">RU</option>
        <option value="uz">UZ</option>
      </select>
      <button
        type="button"
        className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm"
        onClick={() => setTheme(theme === "light" ? "dark" : "light")}
      >
        {theme === "light" ? t.app.dark : t.app.light}
      </button>
    </div>
  );
}
