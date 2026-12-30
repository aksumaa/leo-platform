import type { Locale } from "@/lib/types";

type Section = { title: string; body: string[] };
type Doc = { title: string; intro: string; sections: Section[] };
type LegalText = { draftLabel: string; draft: string; updated: string; nav: string; privacy: Doc; terms: Doc };

const en: LegalText = {
  draftLabel: "Draft",
  draft: "This is a draft for review. It is not final and may change before it takes effect.",
  updated: "Draft of 31 December 2026",
  nav: "Legal",
  privacy: {
    title: "Privacy policy",
    intro: "This draft explains what data LEO stores, why it is used and which services process it.",
    sections: [
      { title: "Who runs LEO", body: ["[To be filled in: operator name, address and contact email.]"] },
      {
        title: "Data we store",
        body: [
          "Account: name, email, a hash of your password, profile picture link, language, theme, purpose of use, plan, last activity and sign-in sessions. If you use Google or Telegram, we also store your Google or Telegram account ID.",
          "Content: notes, links, tags, libraries, uploaded files and the text extracted from them, voice recordings saved with notes, books and their versions, learning items, vocabulary, and your AI conversations.",
          "Search: a numeric representation (embedding) of each note, used for search and AI answers.",
          "Sharing: library members, invitations, blocks, likes, saved items and reports.",
          "Usage: which features you use, token counts, audio length and estimated cost. These records hold no note content. Error reports keep only the error type and where in the code it happened.",
          "Coins: balance, history, referral code and referral status. The person who invited you sees only totals.",
          "Telegram bot: your Telegram ID and bot settings, even before you create a LEO account.",
        ],
      },
      {
        title: "How we use it",
        body: ["To run your account, store and find your content, answer with AI, turn speech into text, apply plan limits, grant coins and Pro access, prevent abuse and handle reports. We do not sell your data or show ads."],
      },
      {
        title: "AI processing",
        body: [
          "When you save a note or search, its text is sent to OpenAI to build search data. When you ask the assistant or use AI book tools, your question and relevant content are sent to OpenAI. Voice recordings are sent to OpenAI for transcription.",
          "Notes are not end-to-end encrypted, because the server has to read them for search and AI. Avoid saving highly sensitive information.",
        ],
      },
      {
        title: "Service providers",
        body: [
          "Vercel (hosting), Neon (database), Cloudflare R2 (uploaded files and recordings), OpenAI (AI, search and transcription), Google (optional sign-in), Telegram (bot, Mini App and the Telegram script loaded on the site) and an email provider for password reset and confirmation codes [to be filled in: provider name].",
          "These providers may process data outside your country. [To be reviewed: data localization and cross-border transfer rules.]",
        ],
      },
      {
        title: "Who can see your content",
        body: [
          "New notes are private. If you share a library, its members see its content and your name. Any signed-in LEO user can find and read a public library. Members may use it in their AI answers, and a library owner can export notes you add to their library.",
          "The admin panel shows account details, usage, coins, referrals and reports, including the reason and the name of a reported public library. It does not show passwords or private note content.",
        ],
      },
      {
        title: "Browser storage and security",
        body: [
          "LEO keeps sign-in tokens, preferences, recently viewed items and a referral code in your browser. Short-lived cookies are used only for Google sign-in and identity confirmation. There are no advertising or analytics trackers.",
          "To limit repeated sign-in and reset attempts, we keep keyed hashes of email and IP addresses for a short time.",
        ],
      },
      {
        title: "Your choices and deletion",
        body: [
          "You can edit your profile, export a library, disconnect Telegram and delete your account in Settings.",
          "Deleting your account removes your content, files, coins and sessions. Notes other people added to your libraries stay with their authors. Copies already exported or quoted in other people's AI answers, and messages in your Telegram chat, remain.",
          "After deletion we keep keyed hashes of your email, Google and Telegram IDs so that welcome rewards are given only once, and admin log entries without a link to your account. Backups and provider logs may keep data for a limited time. [To be filled in: retention periods.]",
        ],
      },
      { title: "Children and changes", body: ["LEO does not check age. [To be filled in: minimum age and parental consent.] We will publish changes to this policy on this page."] },
    ],
  },
  terms: {
    title: "Terms of use",
    intro: "These draft terms describe the rules for using LEO on the web and in Telegram.",
    sections: [
      { title: "Operator", body: ["[To be filled in: operator name, address and contact email.]"] },
      { title: "The service", body: ["LEO helps you save notes, voice recordings and files, organize them in libraries, search them, get AI answers and prepare books. Features may change."] },
      { title: "Your account", body: ["Give accurate details and keep your password safe. [To be filled in: minimum age and parental consent.]"] },
      {
        title: "Your content",
        body: ["Your content remains yours. You allow LEO to store and process it only to provide the service. Upload and record only what you have the right to use, and respect other people's privacy when recording them."],
      },
      {
        title: "Sharing and acceptable use",
        body: [
          "You decide what to share. Do not publish unlawful, hateful or infringing content, spam, or other people's private data. Do not attack the service or get around its limits.",
          "Users can report public libraries. We may block accounts that break these rules.",
        ],
      },
      { title: "AI and transcription", body: ["AI answers and transcripts can be wrong. Check them before relying on them. They are not medical, legal or financial advice."] },
      {
        title: "Plans and coins",
        body: [
          "LEO currently takes no payments. Free and Pro have different limits, shown in the app.",
          "A new user gets 30 days of Pro and 5 coins once. You get 10 coins for each invited person who uses LEO on 3 different days. 50 coins give 7 days of Pro, up to twice a month.",
          "Coins have no cash value and cannot be sold or transferred. Rewards from fake or duplicate accounts can be refused or removed.",
        ],
      },
      { title: "Ending use", body: ["You can delete your account at any time in Settings. Export anything you want to keep first."] },
      { title: "Availability and liability", body: ["The service is provided as is and may be interrupted. Keep your own copies of important material. [To be filled in: liability limits, governing law and dispute resolution.]"] },
      { title: "Changes", body: ["We will publish changes to these terms on this page."] },
    ],
  },
};

const ru: LegalText = {
  draftLabel: "Черновик",
  draft: "Это черновик для проверки. Текст не окончательный и может измениться до вступления в силу.",
  updated: "Черновик от 31 декабря 2026 г.",
  nav: "Правовая информация",
  privacy: {
    title: "Политика конфиденциальности",
    intro: "Этот черновик объясняет, какие данные хранит LEO, зачем они нужны и какие сервисы их обрабатывают.",
    sections: [
      { title: "Кто управляет LEO", body: ["[Нужно заполнить: название оператора, адрес и контактный email.]"] },
      {
        title: "Какие данные мы храним",
        body: [
          "Аккаунт: имя, email, хеш пароля, ссылка на фото профиля, язык, тема, цель использования, тариф, последняя активность и сеансы входа. При входе через Google или Telegram мы также храним ID этого аккаунта.",
          "Контент: заметки, ссылки, теги, библиотеки, загруженные файлы и извлечённый из них текст, голосовые записи, сохранённые с заметками, книги и их версии, учебные материалы, словарь и диалоги с ИИ.",
          "Поиск: числовое представление (эмбеддинг) каждой заметки для поиска и ответов ИИ.",
          "Общий доступ: участники библиотек, приглашения, блокировки, лайки, сохранённое и жалобы.",
          "Использование: какие функции вы используете, число токенов, длительность аудио и примерная стоимость. Текста заметок в этих записях нет. Отчёты об ошибках хранят только тип ошибки и место в коде.",
          "Монеты: баланс, история, код приглашения и статус приглашений. Пригласивший вас видит только общие числа.",
          "Telegram-бот: ваш Telegram ID и настройки бота, даже до создания аккаунта LEO.",
        ],
      },
      {
        title: "Как мы их используем",
        body: ["Чтобы вести аккаунт, хранить и находить контент, отвечать с помощью ИИ, переводить речь в текст, применять лимиты, начислять монеты и Pro, предотвращать злоупотребления и рассматривать жалобы. Мы не продаём данные и не показываем рекламу."],
      },
      {
        title: "Обработка с помощью ИИ",
        body: [
          "Когда вы сохраняете заметку или ищете, текст отправляется в OpenAI для построения поисковых данных. Когда вы спрашиваете ассистента или используете ИИ-инструменты для книг, ваш запрос и подходящий контент отправляются в OpenAI. Голосовые записи отправляются в OpenAI для расшифровки.",
          "Заметки не защищены сквозным шифрованием, так как серверу нужно читать их для поиска и ИИ. Не сохраняйте особо чувствительные сведения.",
        ],
      },
      {
        title: "Поставщики услуг",
        body: [
          "Vercel (хостинг), Neon (база данных), Cloudflare R2 (файлы и записи), OpenAI (ИИ, поиск и расшифровка), Google (вход по желанию), Telegram (бот, Mini App и скрипт Telegram на сайте) и почтовый сервис для сброса пароля и кодов подтверждения [нужно заполнить: название сервиса].",
          "Эти поставщики могут обрабатывать данные за пределами вашей страны. [Нужно проверить: правила локализации и трансграничной передачи данных.]",
        ],
      },
      {
        title: "Кто видит ваш контент",
        body: [
          "Новые заметки приватны. Если вы открываете доступ к библиотеке, участники видят её содержимое и ваше имя. Публичную библиотеку может найти и прочитать любой вошедший пользователь LEO. Участники могут использовать его в ответах ИИ, а владелец библиотеки может экспортировать заметки, которые вы в неё добавили.",
          "Админ-панель показывает данные аккаунта, использование, монеты, приглашения и жалобы, включая причину и название публичной библиотеки. Пароли и содержимое приватных заметок она не показывает.",
        ],
      },
      {
        title: "Хранилище браузера и безопасность",
        body: [
          "LEO хранит в браузере токены входа, настройки, недавно открытые материалы и код приглашения. Краткосрочные cookie используются только для входа через Google и подтверждения личности. Рекламных и аналитических трекеров нет.",
          "Чтобы ограничить повторные попытки входа и сброса пароля, мы ненадолго храним хеши email и IP-адресов с секретным ключом.",
        ],
      },
      {
        title: "Ваши права и удаление",
        body: [
          "Вы можете изменить профиль, экспортировать библиотеку, отключить Telegram и удалить аккаунт в настройках.",
          "При удалении аккаунта удаляются ваш контент, файлы, монеты и сеансы. Заметки, добавленные другими в ваши библиотеки, остаются у авторов. Уже экспортированные копии, цитаты в чужих ответах ИИ и сообщения в вашем чате Telegram сохраняются.",
          "После удаления мы храним хеши email, Google ID и Telegram ID с секретным ключом, чтобы приветственные награды выдавались один раз, и записи журнала администратора без связи с аккаунтом. Резервные копии и журналы поставщиков могут хранить данные ограниченное время. [Нужно заполнить: сроки хранения.]",
        ],
      },
      { title: "Дети и изменения", body: ["LEO не проверяет возраст. [Нужно заполнить: минимальный возраст и согласие родителей.] Изменения этой политики мы опубликуем на этой странице."] },
    ],
  },
  terms: {
    title: "Условия использования",
    intro: "Этот черновик описывает правила использования LEO на сайте и в Telegram.",
    sections: [
      { title: "Оператор", body: ["[Нужно заполнить: название оператора, адрес и контактный email.]"] },
      { title: "Сервис", body: ["LEO помогает сохранять заметки, голосовые записи и файлы, раскладывать их по библиотекам, искать, получать ответы ИИ и готовить книги. Функции могут меняться."] },
      { title: "Ваш аккаунт", body: ["Указывайте верные данные и берегите пароль. [Нужно заполнить: минимальный возраст и согласие родителей.]"] },
      {
        title: "Ваш контент",
        body: ["Контент остаётся вашим. Вы разрешаете LEO хранить и обрабатывать его только для работы сервиса. Загружайте и записывайте только то, что вправе использовать, и уважайте частную жизнь людей, которых записываете."],
      },
      {
        title: "Общий доступ и правила",
        body: [
          "Вы сами решаете, чем делиться. Не публикуйте незаконный, разжигающий ненависть или нарушающий чужие права контент, спам и чужие личные данные. Не атакуйте сервис и не обходите лимиты.",
          "Пользователи могут жаловаться на публичные библиотеки. Мы можем блокировать аккаунты, нарушающие эти правила.",
        ],
      },
      { title: "ИИ и расшифровка", body: ["Ответы ИИ и расшифровки могут содержать ошибки. Проверяйте их. Это не медицинская, юридическая или финансовая консультация."] },
      {
        title: "Тарифы и монеты",
        body: [
          "Сейчас LEO не принимает оплату. У Free и Pro разные лимиты, они указаны в приложении.",
          "Новый пользователь один раз получает 30 дней Pro и 5 монет. За каждого приглашённого, который пользовался LEO в 3 разных дня, вы получаете 10 монет. 50 монет дают 7 дней Pro, не чаще двух раз в месяц.",
          "Монеты не имеют денежной стоимости, их нельзя продать или передать. Награды за поддельные или повторные аккаунты могут быть отклонены или сняты.",
        ],
      },
      { title: "Прекращение использования", body: ["Вы можете удалить аккаунт в настройках в любое время. Сначала экспортируйте то, что хотите сохранить."] },
      { title: "Доступность и ответственность", body: ["Сервис предоставляется «как есть» и может работать с перебоями. Храните собственные копии важных материалов. [Нужно заполнить: ограничение ответственности, применимое право и порядок разрешения споров.]"] },
      { title: "Изменения", body: ["Изменения этих условий мы опубликуем на этой странице."] },
    ],
  },
};

const uz: LegalText = {
  draftLabel: "Qoralama",
  draft: "Bu ko‘rib chiqish uchun qoralama. Matn yakuniy emas va kuchga kirishidan oldin o‘zgarishi mumkin.",
  updated: "2026-yil 31-dekabr qoralamasi",
  nav: "Huquqiy ma’lumot",
  privacy: {
    title: "Maxfiylik siyosati",
    intro: "Bu qoralama LEO qanday ma’lumotlarni saqlashi, ulardan nima uchun foydalanishi va ularni qaysi xizmatlar qayta ishlashini tushuntiradi.",
    sections: [
      { title: "LEO’ni kim boshqaradi", body: ["[To‘ldirilishi kerak: operator nomi, manzili va aloqa uchun email.]"] },
      {
        title: "Qanday ma’lumotlarni saqlaymiz",
        body: [
          "Hisob: ism, email, parol xeshi, profil rasmi havolasi, til, mavzu, foydalanish maqsadi, tarif, oxirgi faollik va kirish seanslari. Google yoki Telegram orqali kirsangiz, o‘sha hisob ID raqamini ham saqlaymiz.",
          "Kontent: qaydlar, havolalar, teglar, kutubxonalar, yuklangan fayllar va ulardan olingan matn, qayd bilan saqlangan ovozli yozuvlar, kitoblar va ularning versiyalari, o‘quv materiallari, lug‘at hamda AI bilan suhbatlar.",
          "Qidiruv: qidiruv va AI javoblari uchun har bir qaydning raqamli ifodasi (embedding).",
          "Ulashish: kutubxona a’zolari, takliflar, bloklashlar, layklar, saqlanganlar va shikoyatlar.",
          "Foydalanish: qaysi funksiyalardan foydalanishingiz, tokenlar soni, audio davomiyligi va taxminiy xarajat. Bu yozuvlarda qayd matni bo‘lmaydi. Xato hisobotlarida faqat xato turi va koddagi joyi saqlanadi.",
          "Coinlar: balans, tarix, taklif kodi va takliflar holati. Sizni taklif qilgan odam faqat umumiy sonlarni ko‘radi.",
          "Telegram bot: Telegram ID raqamingiz va bot sozlamalari, hatto LEO hisobini yaratishdan oldin ham.",
        ],
      },
      {
        title: "Ulardan qanday foydalanamiz",
        body: ["Hisobni yuritish, kontentni saqlash va topish, AI orqali javob berish, nutqni matnga aylantirish, tarif cheklovlarini qo‘llash, coin va Pro berish, suiiste’molning oldini olish va shikoyatlarni ko‘rib chiqish uchun. Ma’lumotlaringizni sotmaymiz va reklama ko‘rsatmaymiz."],
      },
      {
        title: "AI orqali qayta ishlash",
        body: [
          "Qayd saqlaganingizda yoki qidirganingizda matn qidiruv ma’lumotlarini tuzish uchun OpenAI’ga yuboriladi. Yordamchiga savol berganingizda yoki kitob uchun AI vositalaridan foydalanganingizda so‘rovingiz va tegishli kontent OpenAI’ga yuboriladi. Ovozli yozuvlar matnga aylantirish uchun OpenAI’ga yuboriladi.",
          "Qaydlar uchdan-uchgacha shifrlanmagan, chunki server ularni qidiruv va AI uchun o‘qishi kerak. O‘ta maxfiy ma’lumotlarni saqlamang.",
        ],
      },
      {
        title: "Xizmat ko‘rsatuvchilar",
        body: [
          "Vercel (hosting), Neon (ma’lumotlar bazasi), Cloudflare R2 (fayllar va yozuvlar), OpenAI (AI, qidiruv va transkripsiya), Google (ixtiyoriy kirish), Telegram (bot, Mini App va saytdagi Telegram skripti) hamda parolni tiklash va tasdiqlash kodlari uchun pochta xizmati [to‘ldirilishi kerak: xizmat nomi].",
          "Bu xizmatlar ma’lumotlarni mamlakatingizdan tashqarida qayta ishlashi mumkin. [Tekshirilishi kerak: ma’lumotlarni mahalliylashtirish va chet elga uzatish qoidalari.]",
        ],
      },
      {
        title: "Kontentingizni kim ko‘radi",
        body: [
          "Yangi qaydlar shaxsiy bo‘ladi. Kutubxonani ulashsangiz, a’zolar uning mazmuni va ismingizni ko‘radi. Ommaviy kutubxonani LEO’ga kirgan har qanday foydalanuvchi topib o‘qiy oladi. A’zolar undan AI javoblarida foydalanishi, kutubxona egasi esa siz uning kutubxonasiga qo‘shgan qaydlarni eksport qilishi mumkin.",
          "Admin paneli hisob ma’lumotlari, foydalanish, coinlar, takliflar va shikoyatlarni, jumladan sabab va ommaviy kutubxona nomini ko‘rsatadi. Parollar va shaxsiy qaydlar mazmunini ko‘rsatmaydi.",
        ],
      },
      {
        title: "Brauzer xotirasi va xavfsizlik",
        body: [
          "LEO brauzeringizda kirish tokenlari, sozlamalar, yaqinda ochilganlar va taklif kodini saqlaydi. Qisqa muddatli cookie faqat Google orqali kirish va shaxsni tasdiqlash uchun ishlatiladi. Reklama yoki tahlil trekerlari yo‘q.",
          "Takroriy kirish va tiklash urinishlarini cheklash uchun email va IP manzillarning maxfiy kalitli xeshlarini qisqa muddat saqlaymiz.",
        ],
      },
      {
        title: "Huquqlaringiz va o‘chirish",
        body: [
          "Profilni tahrirlash, kutubxonani eksport qilish, Telegram’ni uzish va sozlamalarda hisobni o‘chirish mumkin.",
          "Hisob o‘chirilganda kontentingiz, fayllar, coinlar va seanslar o‘chadi. Boshqalar kutubxonalaringizga qo‘shgan qaydlar mualliflarida qoladi. Oldin eksport qilingan nusxalar, boshqalarning AI javoblaridagi iqtiboslar va Telegram chatingizdagi xabarlar saqlanib qoladi.",
          "O‘chirishdan keyin boshlang‘ich mukofotlar faqat bir marta berilishi uchun email, Google va Telegram ID’larining maxfiy kalitli xeshlarini hamda hisobga bog‘lanmagan admin jurnali yozuvlarini saqlaymiz. Zaxira nusxalar va xizmat ko‘rsatuvchilar jurnallarida ma’lumotlar cheklangan muddat qolishi mumkin. [To‘ldirilishi kerak: saqlash muddatlari.]",
        ],
      },
      { title: "Bolalar va o‘zgarishlar", body: ["LEO yoshni tekshirmaydi. [To‘ldirilishi kerak: eng kichik yosh va ota-ona roziligi.] Bu siyosatdagi o‘zgarishlarni shu sahifada e’lon qilamiz."] },
    ],
  },
  terms: {
    title: "Foydalanish shartlari",
    intro: "Bu qoralama LEO’dan saytda va Telegram’da foydalanish qoidalarini bayon qiladi.",
    sections: [
      { title: "Operator", body: ["[To‘ldirilishi kerak: operator nomi, manzili va aloqa uchun email.]"] },
      { title: "Xizmat", body: ["LEO qaydlar, ovozli yozuvlar va fayllarni saqlash, ularni kutubxonalarga joylash, qidirish, AI javoblarini olish va kitob tayyorlashga yordam beradi. Funksiyalar o‘zgarishi mumkin."] },
      { title: "Hisobingiz", body: ["To‘g‘ri ma’lumot kiriting va parolingizni asrang. [To‘ldirilishi kerak: eng kichik yosh va ota-ona roziligi.]"] },
      {
        title: "Kontentingiz",
        body: ["Kontent o‘zingizniki bo‘lib qoladi. LEO’ga uni faqat xizmat ko‘rsatish uchun saqlash va qayta ishlashga ruxsat berasiz. Faqat foydalanishga haqqingiz bor narsalarni yuklang va yozib oling, boshqalarni yozib olayotganda ularning shaxsiy hayotini hurmat qiling."],
      },
      {
        title: "Ulashish va foydalanish qoidalari",
        body: [
          "Nimani ulashishni o‘zingiz hal qilasiz. Noqonuniy, nafrat uyg‘otuvchi yoki boshqalar huquqini buzuvchi kontent, spam va begona shaxsiy ma’lumotlarni joylamang. Xizmatga hujum qilmang va cheklovlarni aylanib o‘tmang.",
          "Foydalanuvchilar ommaviy kutubxonalar ustidan shikoyat qila oladi. Qoidalarni buzgan hisoblarni bloklashimiz mumkin.",
        ],
      },
      { title: "AI va transkripsiya", body: ["AI javoblari va transkripsiyalarda xato bo‘lishi mumkin. Ularga tayanishdan oldin tekshiring. Ular tibbiy, huquqiy yoki moliyaviy maslahat emas."] },
      {
        title: "Tariflar va coinlar",
        body: [
          "Hozircha LEO to‘lov qabul qilmaydi. Free va Pro cheklovlari har xil va ilovada ko‘rsatilgan.",
          "Yangi foydalanuvchi bir marta 30 kunlik Pro va 5 coin oladi. LEO’dan 3 xil kunda foydalangan har bir taklif qilingan odam uchun 10 coin olasiz. 50 coin 7 kunlik Pro beradi, oyiga ko‘pi bilan ikki marta.",
          "Coinlar pul qiymatiga ega emas, ularni sotish yoki boshqaga o‘tkazish mumkin emas. Soxta yoki takroriy hisoblar uchun mukofotlar rad etilishi yoki olib tashlanishi mumkin.",
        ],
      },
      { title: "Foydalanishni to‘xtatish", body: ["Hisobni istalgan vaqtda sozlamalarda o‘chirishingiz mumkin. Avval kerakli narsalarni eksport qiling."] },
      { title: "Ishlash va javobgarlik", body: ["Xizmat «boricha» taqdim etiladi va uzilishlar bo‘lishi mumkin. Muhim materiallarning o‘z nusxasini saqlang. [To‘ldirilishi kerak: javobgarlik chegarasi, qo‘llaniladigan qonun va nizolarni hal qilish tartibi.]"] },
      { title: "O‘zgarishlar", body: ["Bu shartlardagi o‘zgarishlarni shu sahifada e’lon qilamiz."] },
    ],
  },
};

export const legalText: Record<Locale, LegalText> = { en, ru, uz };
