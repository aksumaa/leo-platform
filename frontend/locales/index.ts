export type { Dictionary } from "./en";
import type { Locale } from "@/lib/types";
import { en, type Dictionary } from "./en";
import { ru } from "./ru";
import { uz } from "./uz";

export const dictionaries: Record<Locale, Dictionary> = { en, ru, uz };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}
