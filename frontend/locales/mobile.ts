import type { Locale } from "@/lib/types";

const en = {
  tabs: "Main sections",
  home: "Home",
  notes: "Thoughts",
  shelves: "Shelves",
  search: "Search",
  inbox: "Inbox",
  chooseShelf: "Shelf",
  allShelves: "All shelves",
};

export const mobileText: Record<Locale, Record<keyof typeof en, string>> = {
  en,
  ru: {
    tabs: "Основные разделы",
    home: "Главная",
    notes: "Мысли",
    shelves: "Полки",
    search: "Поиск",
    inbox: "Входящие",
    chooseShelf: "Полка",
    allShelves: "Все полки",
  },
  uz: {
    tabs: "Asosiy bo‘limlar",
    home: "Asosiy",
    notes: "Fikrlar",
    shelves: "Javonlar",
    search: "Qidiruv",
    inbox: "Kiruvchi",
    chooseShelf: "Javon",
    allShelves: "Barcha javonlar",
  },
};
