LANGUAGES = ("uz", "ru", "en")
LANGUAGE_NAMES = {"uz": "O‘zbekcha", "ru": "Русский", "en": "English"}

COMMANDS = {
    "en": [
        ("start", "Open the main menu"),
        ("ask", "Ask the AI assistant about your notes"),
        ("settings", "Change the language"),
        ("coins", "Coins, plan and limits"),
        ("invite", "Invite a friend"),
        ("help", "How to use LEO"),
    ],
    "ru": [
        ("start", "Открыть главное меню"),
        ("ask", "Спросить AI-помощника о ваших заметках"),
        ("settings", "Сменить язык"),
        ("coins", "Монеты, тариф и лимиты"),
        ("invite", "Пригласить друга"),
        ("help", "Как пользоваться LEO"),
    ],
    "uz": [
        ("start", "Asosiy menyuni ochish"),
        ("ask", "AI yordamchidan yozuvlaringiz haqida so'rash"),
        ("settings", "Tilni o'zgartirish"),
        ("coins", "Coinlar, tarif va limitlar"),
        ("invite", "Do'stni taklif qilish"),
        ("help", "LEO'dan qanday foydalanish"),
    ],
}

TEXTS = {
    "uz": {
        "start": (
            "Salom, {first_name}! 👋\n"
            "LEO'ga xush kelibsiz. Fikr va bilimlaringizni saqlang, keyin so'rab toping.\n"
            "📱 LEO'ni ochish: asosiy ilova\n"
            "🧠 AI yordamchi: yozganlaringizdan javob topadi\n"
            "🎙 Ovozli xabar: matnga aylantirib saqlaydi\n"
            "📩 Yordam / ⚙️ Sozlamalar"
        ),
        "open": "LEO'ni ochish",
        "assistant": "AI yordamchi",
        "help_button": "Yordam",
        "settings_button": "Sozlamalar",
        "help": (
            "LEO botidan foydalanish:\n\n"
            "📝 Matn yuboring: u yozuv sifatida saqlanadi.\n"
            "🎙 Ovozli xabar yuboring: matnga aylantirilib saqlanadi.\n"
            "🧠 /ask yoki «AI yordamchi»: yozuvlaringiz haqida savol bering.\n"
            "⚙️ /settings: tilni o'zgartiring.\n"
            "🏠 /start: asosiy menyu."
        ),
        "settings": "Tilni tanlang:",
        "language_saved": "Til o'zbek tiliga o'zgartirildi.",
        "link_needed": (
            "Avval LEO hisobingizni ulang.\n"
            "1. LEO'ni oching va tizimga kiring.\n"
            "2. Sozlamalar sahifasida «Telegramni ulash» tugmasini bosing.\n"
            "3. Ochilgan havola orqali botga qayting.\n\n"
            "{url}"
        ),
        "linked": "Telegram LEO hisobingizga ulandi ✅ Endi matn yoki ovozli xabar yuborishingiz mumkin.",
        "link_invalid": "Bu ulash havolasi yaroqsiz yoki muddati tugagan. LEO sozlamalaridan yangisini oling.",
        "link_taken": "Bu Telegram hisobi boshqa LEO hisobiga ulangan. Avval o'sha hisob sozlamalarida uni uzing.",
        "link_other": "Bu LEO hisobi boshqa Telegram hisobiga ulangan. Avval LEO sozlamalarida uni uzing.",
        "saved": "Yozuv saqlandi ✅",
        "ask_prompt": "Yozuvlaringiz haqida savolingizni yozing.",
        "no_results": "Yozuvlaringizdan bu savolga javob topilmadi.",
        "sources": "Manbalar:",
        "ai_unavailable": "AI yordamchi hozircha sozlanmagan. Mos yozuvlar:",
        "ai_failed": "AI yordamchi hozir javob bera olmadi. Keyinroq urinib ko'ring.",
        "assistant_limit": "Bugungi AI yordamchi limiti tugadi ({limit} ta so'rov). Limit 00:00 UTC da yangilanadi.",
        "transcription_limit": "Bugungi ovozli xabar limiti tugadi ({limit} ta). Limit 00:00 UTC da yangilanadi.",
        "rate_limited": "Ovozli xabarlar juda ko'p yuborildi. Birozdan keyin urinib ko'ring.",
        "voice_unavailable": "Ovozni matnga aylantirish hozircha mavjud emas.",
        "voice_too_large": "Ovozli xabar juda katta. Qisqaroq xabar yuboring.",
        "voice_empty": "Ovozli xabarda nutq topilmadi.",
        "voice_failed": "Ovozli xabarni matnga aylantirib bo'lmadi. Keyinroq urinib ko'ring.",
        "voice_saved": "Ovozli xabar yozuv sifatida saqlandi ✅",
        "unsupported": "Matn yoki ovozli xabar yuboring. Buyruqlar uchun /help ni bosing.",
        "error": "Xatolik yuz berdi. Keyinroq urinib ko'ring.",
        "blocked": "Hisobingiz bloklangan.",
    },
    "ru": {
        "start": (
            "Привет, {first_name}! 👋\n"
            "Добро пожаловать в LEO. Сохраняйте мысли и знания, а потом находите их вопросом.\n"
            "📱 Открыть LEO: основное приложение\n"
            "🧠 AI-помощник: находит ответы в ваших записях\n"
            "🎙 Голосовое сообщение: переводит в текст и сохраняет\n"
            "📩 Помощь / ⚙️ Настройки"
        ),
        "open": "Открыть LEO",
        "assistant": "AI-помощник",
        "help_button": "Помощь",
        "settings_button": "Настройки",
        "help": (
            "Как пользоваться ботом LEO:\n\n"
            "📝 Отправьте текст: он сохранится как заметка.\n"
            "🎙 Отправьте голосовое сообщение: оно будет переведено в текст и сохранено.\n"
            "🧠 /ask или «AI-помощник»: задайте вопрос о своих заметках.\n"
            "⚙️ /settings: сменить язык.\n"
            "🏠 /start: главное меню."
        ),
        "settings": "Выберите язык:",
        "language_saved": "Язык изменён на русский.",
        "link_needed": (
            "Сначала подключите аккаунт LEO.\n"
            "1. Откройте LEO и войдите.\n"
            "2. На странице настроек нажмите «Подключить Telegram».\n"
            "3. Вернитесь в бот по открывшейся ссылке.\n\n"
            "{url}"
        ),
        "linked": "Telegram подключён к вашему аккаунту LEO ✅ Теперь можно отправлять текст или голосовые сообщения.",
        "link_invalid": "Ссылка для подключения недействительна или устарела. Получите новую в настройках LEO.",
        "link_taken": "Этот Telegram уже подключён к другому аккаунту LEO. Сначала отключите его в настройках того аккаунта.",
        "link_other": "Этот аккаунт LEO уже подключён к другому Telegram. Сначала отключите его в настройках LEO.",
        "saved": "Заметка сохранена ✅",
        "ask_prompt": "Напишите вопрос о своих заметках.",
        "no_results": "В ваших заметках не нашлось ответа на этот вопрос.",
        "sources": "Источники:",
        "ai_unavailable": "AI-помощник пока не настроен. Подходящие заметки:",
        "ai_failed": "AI-помощник сейчас не смог ответить. Попробуйте позже.",
        "assistant_limit": "Дневной лимит AI-помощника исчерпан ({limit} запросов). Он обновится в 00:00 UTC.",
        "transcription_limit": "Дневной лимит голосовых сообщений исчерпан ({limit}). Он обновится в 00:00 UTC.",
        "rate_limited": "Слишком много голосовых сообщений. Попробуйте чуть позже.",
        "voice_unavailable": "Перевод голоса в текст сейчас недоступен.",
        "voice_too_large": "Голосовое сообщение слишком большое. Отправьте запись покороче.",
        "voice_empty": "В голосовом сообщении не найдена речь.",
        "voice_failed": "Не удалось перевести голосовое сообщение в текст. Попробуйте позже.",
        "voice_saved": "Голосовое сообщение сохранено как заметка ✅",
        "unsupported": "Отправьте текст или голосовое сообщение. Список команд: /help.",
        "error": "Произошла ошибка. Попробуйте позже.",
        "blocked": "Ваш аккаунт заблокирован.",
    },
    "en": {
        "start": (
            "Hi, {first_name}! 👋\n"
            "Welcome to LEO. Save your thoughts and knowledge, then find them by asking.\n"
            "📱 Open LEO: the main app\n"
            "🧠 AI assistant: finds answers in your notes\n"
            "🎙 Voice message: turns it into text and saves it\n"
            "📩 Help / ⚙️ Settings"
        ),
        "open": "Open LEO",
        "assistant": "AI assistant",
        "help_button": "Help",
        "settings_button": "Settings",
        "help": (
            "How to use the LEO bot:\n\n"
            "📝 Send text: it is saved as a note.\n"
            "🎙 Send a voice message: it is turned into text and saved.\n"
            "🧠 /ask or \"AI assistant\": ask a question about your notes.\n"
            "⚙️ /settings: change the language.\n"
            "🏠 /start: the main menu."
        ),
        "settings": "Choose a language:",
        "language_saved": "The language is now English.",
        "link_needed": (
            "Connect your LEO account first.\n"
            "1. Open LEO and sign in.\n"
            "2. On the Settings page, press \"Connect Telegram\".\n"
            "3. Return to the bot through the link that opens.\n\n"
            "{url}"
        ),
        "linked": "Telegram is connected to your LEO account ✅ You can now send text or voice messages.",
        "link_invalid": "This connection link is invalid or has expired. Get a new one in LEO Settings.",
        "link_taken": "This Telegram account is connected to another LEO account. Disconnect it in that account's Settings first.",
        "link_other": "This LEO account is connected to another Telegram account. Disconnect it in LEO Settings first.",
        "saved": "Note saved ✅",
        "ask_prompt": "Write your question about your notes.",
        "no_results": "I couldn't find an answer to this question in your notes.",
        "sources": "Sources:",
        "ai_unavailable": "The AI assistant is not set up yet. Matching notes:",
        "ai_failed": "The AI assistant couldn't answer right now. Try again later.",
        "assistant_limit": "You have reached today's AI assistant limit ({limit} requests). It resets at 00:00 UTC.",
        "transcription_limit": "You have reached today's voice message limit ({limit}). It resets at 00:00 UTC.",
        "rate_limited": "Too many voice messages. Try again a little later.",
        "voice_unavailable": "Voice-to-text is not available right now.",
        "voice_too_large": "This voice message is too large. Send a shorter one.",
        "voice_empty": "No speech was found in this voice message.",
        "voice_failed": "The voice message couldn't be turned into text. Try again later.",
        "voice_saved": "Voice message saved as a note ✅",
        "unsupported": "Send text or a voice message. Use /help to see the commands.",
        "error": "Something went wrong. Try again later.",
        "blocked": "Your account has been blocked.",
    },
}
