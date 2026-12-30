import type { Locale } from "@/lib/types";

const en = {
  helpTitle: "How LEO helps",
  helpBody: "Ideas, lectures and voice messages get lost across chats and notebooks. LEO keeps them together and makes them useful again.",
  help: [
    { title: "Capture in seconds", body: "Type a note, speak it, or send it to the LEO bot in Telegram." },
    { title: "Keep order", body: "Sort notes and files into libraries and share them when you want." },
    { title: "Find it again", body: "Search by meaning, even when you don't remember the exact words." },
    { title: "Get answers", body: "Ask the assistant and see which notes the answer comes from." },
  ],
  pricingTitle: "Free and Pro plans",
  pricingBody: "Final prices are coming soon. You can start using LEO today at no cost.",
  soon: "Coming soon",
  free: ["Notes, libraries, search and sharing", "3 AI requests a day", "3 voice transcriptions a day", "100 MB for files"],
  pro: ["Everything in Free", "20 AI requests a day", "30 voice transcriptions a day", "2 GB for files"],
  proNote: "New users get 30 days of Pro. More days can be earned with coins.",
};

const ru: typeof en = {
  helpTitle: "Чем помогает LEO",
  helpBody: "Идеи, лекции и голосовые сообщения теряются в чатах и блокнотах. LEO хранит их вместе и снова делает полезными.",
  help: [
    { title: "Сохраняйте за секунды", body: "Напишите заметку, надиктуйте её или отправьте боту LEO в Telegram." },
    { title: "Наводите порядок", body: "Раскладывайте заметки и файлы по библиотекам и делитесь ими, когда захотите." },
    { title: "Находите снова", body: "Ищите по смыслу, даже если не помните точных слов." },
    { title: "Получайте ответы", body: "Спросите ассистента и посмотрите, из каких заметок взят ответ." },
  ],
  pricingTitle: "Тарифы Free и Pro",
  pricingBody: "Окончательные цены появятся скоро. Начать пользоваться LEO можно уже сегодня бесплатно.",
  soon: "Скоро",
  free: ["Заметки, библиотеки, поиск и общий доступ", "3 запроса к ИИ в день", "3 расшифровки голоса в день", "100 МБ для файлов"],
  pro: ["Всё из тарифа Free", "20 запросов к ИИ в день", "30 расшифровок голоса в день", "2 ГБ для файлов"],
  proNote: "Новые пользователи получают 30 дней Pro. Дополнительные дни можно получить за монеты.",
};

const uz: typeof en = {
  helpTitle: "LEO qanday yordam beradi",
  helpBody: "G‘oyalar, ma’ruzalar va ovozli xabarlar chat va daftarlarga tarqalib yo‘qoladi. LEO ularni bir joyda saqlaydi va yana foydali qiladi.",
  help: [
    { title: "Bir zumda saqlang", body: "Eslatmani yozing, ovoz bilan ayting yoki Telegram’dagi LEO botiga yuboring." },
    { title: "Tartibga soling", body: "Eslatma va fayllarni kutubxonalarga joylang, xohlasangiz ulashing." },
    { title: "Yana toping", body: "Aniq so‘zlar esingizda bo‘lmasa ham, ma’nosi bo‘yicha qidiring." },
    { title: "Javob oling", body: "Yordamchidan so‘rang va javob qaysi eslatmalardan olinganini ko‘ring." },
  ],
  pricingTitle: "Free va Pro tariflari",
  pricingBody: "Yakuniy narxlar tez orada e’lon qilinadi. LEO’dan bugunoq bepul foydalanishni boshlashingiz mumkin.",
  soon: "Tez orada",
  free: ["Eslatmalar, kutubxonalar, qidiruv va ulashish", "Kuniga 3 ta AI so‘rov", "Kuniga 3 ta ovozdan matnga", "Fayllar uchun 100 MB"],
  pro: ["Free’dagi barcha imkoniyatlar", "Kuniga 20 ta AI so‘rov", "Kuniga 30 ta ovozdan matnga", "Fayllar uchun 2 GB"],
  proNote: "Yangi foydalanuvchilar 30 kunlik Pro oladi. Qo‘shimcha kunlarni coinlarga olish mumkin.",
};

export const landingExtra: Record<Locale, typeof en> = { en, ru, uz };
