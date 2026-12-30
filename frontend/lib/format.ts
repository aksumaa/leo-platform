import type { Locale } from "@/lib/types";

const localeMap: Record<Locale, string> = {
  en: "en-US",
  ru: "ru-RU",
  uz: "uz-UZ",
};

// Chrome ships without Uzbek date data, so Uzbek dates are built by hand.
const UZ_MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const UZ_WEEKDAYS = ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"];

function uzRelative(amount: number, unit: string): string {
  return amount >= 0 ? `${amount} ${unit} oldin` : `${-amount} ${unit}dan keyin`;
}

export function formatLongDate(date: Date, locale: Locale): string {
  if (locale === "uz") return `${date.getDate()}-${UZ_MONTHS[date.getMonth()]}, ${UZ_WEEKDAYS[date.getDay()]}`;
  return new Intl.DateTimeFormat(localeMap[locale], { weekday: "long", month: "long", day: "numeric" }).format(date);
}

export function formatDateTime(value: string, locale: Locale): string {
  const date = new Date(value);
  if (locale !== "uz") return date.toLocaleString(localeMap[locale]);
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  return `${formatDate(value, locale)}, ${time}`;
}

export function formatDate(value: string, locale: Locale): string {
  if (locale === "uz") {
    const date = new Date(value);
    return `${date.getDate()}-${UZ_MONTHS[date.getMonth()]}, ${date.getFullYear()}`;
  }
  return new Intl.DateTimeFormat(localeMap[locale], {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

export function formatRelative(value: string, locale: Locale): string {
  const delta = Date.now() - new Date(value).getTime();
  const minutes = Math.round(delta / 60000);
  if (locale === "uz") {
    if (minutes === 0) return "hozirgina";
    if (Math.abs(minutes) < 60) return uzRelative(minutes, "daqiqa");
    const hours = Math.round(minutes / 60);
    if (Math.abs(hours) < 24) return uzRelative(hours, "soat");
    const days = Math.round(hours / 24);
    if (days === 1) return "kecha";
    if (days === -1) return "ertaga";
    return uzRelative(days, "kun");
  }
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
