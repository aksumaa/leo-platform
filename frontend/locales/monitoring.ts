import type { Locale } from "@/lib/types";

const en = {
  tab: "Errors",
  day: "Errors in 24 hours",
  week: "Errors in 7 days",
  hint: "Only the error type and location are kept. Full details are in the Vercel logs.",
  none: "No errors in the last 7 days.",
  server: "Server",
  client: "Browser",
  refresh: "Refresh",
};

const ru: typeof en = {
  tab: "Ошибки",
  day: "Ошибки за 24 часа",
  week: "Ошибки за 7 дней",
  hint: "Сохраняются только тип и место ошибки. Подробности в журналах Vercel.",
  none: "За последние 7 дней ошибок нет.",
  server: "Сервер",
  client: "Браузер",
  refresh: "Обновить",
};

const uz: typeof en = {
  tab: "Xatolar",
  day: "24 soatdagi xatolar",
  week: "7 kundagi xatolar",
  hint: "Faqat xato turi va joyi saqlanadi. To‘liq tafsilotlar Vercel jurnallarida.",
  none: "So‘nggi 7 kunda xato yo‘q.",
  server: "Server",
  client: "Brauzer",
  refresh: "Yangilash",
};

export const monitoringText: Record<Locale, typeof en> = { en, ru, uz };
