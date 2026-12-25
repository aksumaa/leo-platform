import type { Locale } from "@/lib/types";

const localeMap: Record<Locale, string> = {
  en: "en-US",
  ru: "ru-RU",
  uz: "uz-UZ",
};

export function formatDate(value: string, locale: Locale): string {
  return new Intl.DateTimeFormat(localeMap[locale], {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

export function formatRelative(value: string, locale: Locale): string {
  const delta = Date.now() - new Date(value).getTime();
  const minutes = Math.round(delta / 60000);
  const formatter = new Intl.RelativeTimeFormat(localeMap[locale], {
    numeric: "auto",
  });
  if (Math.abs(minutes) < 60) return formatter.format(-minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return formatter.format(-hours, "hour");
  const days = Math.round(hours / 24);
  return formatter.format(-days, "day");
}

function slavicForm(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function countLabel(count: number, locale: Locale, kind: "thoughts" | "chapters"): string {
  if (locale === "ru") {
    return kind === "thoughts"
      ? slavicForm(count, "мысль", "мысли", "мыслей")
      : slavicForm(count, "глава", "главы", "глав");
  }
  if (locale === "uz") return kind === "thoughts" ? "fikr" : "bob";
  if (kind === "thoughts") return count === 1 ? "thought" : "thoughts";
  return count === 1 ? "chapter" : "chapters";
}

export function greetingForHour(hour: number, locale: Locale): string {
  const pack = {
    en: { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" },
    ru: { morning: "Доброе утро", afternoon: "Добрый день", evening: "Добрый вечер" },
    uz: { morning: "Xayrli tong", afternoon: "Xayrli kun", evening: "Xayrli kech" },
  }[locale];
  if (hour < 12) return pack.morning;
  if (hour < 18) return pack.afternoon;
  return pack.evening;
}
