"""/coins and /invite for the Telegram bot."""

from __future__ import annotations

from datetime import UTC, datetime

from app.api.coins import summary
from app.services import coins, telegram

TEXTS = {
    "en": {
        "balance": "Balance: {balance} coins",
        "pro_until": "Plan: Pro until {date}",
        "pro": "Plan: Pro",
        "free": "Plan: Free",
        "usage": "Left today:\nAI requests: {ai} of {ai_max}\nTranscriptions: {voice} of {voice_max}\nStorage: {used} of {total} used",
        "offer": "{cost} coins = {days} days of Pro. Used this month: {used} of {max}.",
        "history": "History:",
        "signup": "Welcome bonus",
        "referral": "Invited friend",
        "redeem_pro": "Pro for 7 days",
        "admin": "Adjustment",
        "get_pro": "Get Pro for {cost} coins",
        "done": "Done. 7 days of Pro added.",
        "insufficient_coins": "You need {cost} coins to get Pro. Invite friends with /invite.",
        "monthly_limit": "You have used both Pro redemptions this month.",
        "already_pro": "Pro is already active on your account.",
        "stale": "This button was already used. Send /coins again.",
        "invite": "Invite friends and get {bonus} coins for each one who uses LEO on {days} different days.",
        "web": "Website: {url}",
        "bot": "Telegram: {url}",
        "counts": "Invited: {pending} in progress, {rewarded} rewarded.",
        "invited": "You came by invitation. Create your LEO account with the button below, then connect Telegram in Settings.",
        "join": "Join LEO",
        "storage_full": "Your storage is full, so only the text was saved. See /coins.",
    },
    "ru": {
        "balance": "Баланс: {balance} монет",
        "pro_until": "Тариф: Pro до {date}",
        "pro": "Тариф: Pro",
        "free": "Тариф: Бесплатный",
        "usage": "Осталось сегодня:\nAI-запросы: {ai} из {ai_max}\nРасшифровки: {voice} из {voice_max}\nХранилище: занято {used} из {total}",
        "offer": "{cost} монет = {days} дней Pro. Использовано в этом месяце: {used} из {max}.",
        "history": "История:",
        "signup": "Приветственный бонус",
        "referral": "Приглашённый друг",
        "redeem_pro": "Pro на 7 дней",
        "admin": "Корректировка",
        "get_pro": "Получить Pro за {cost} монет",
        "done": "Готово. Добавлено 7 дней Pro.",
        "insufficient_coins": "Для Pro нужно {cost} монет. Пригласите друзей: /invite.",
        "monthly_limit": "В этом месяце вы уже дважды получили Pro.",
        "already_pro": "Pro уже активен в вашем аккаунте.",
        "stale": "Эта кнопка уже использована. Отправьте /coins ещё раз.",
        "invite": "Приглашайте друзей и получайте {bonus} монет за каждого, кто пользуется LEO в {days} разных дня.",
        "web": "Сайт: {url}",
        "bot": "Telegram: {url}",
        "counts": "Приглашено: в процессе {pending}, вознаграждено {rewarded}.",
        "invited": "Вы пришли по приглашению. Создайте аккаунт LEO по кнопке ниже, затем подключите Telegram в настройках.",
        "join": "Присоединиться к LEO",
        "storage_full": "Хранилище заполнено, поэтому сохранён только текст. Подробнее: /coins.",
    },
    "uz": {
        "balance": "Balans: {balance} coin",
        "pro_until": "Tarif: Pro, {date} gacha",
        "pro": "Tarif: Pro",
        "free": "Tarif: Bepul",
        "usage": "Bugun qoldi:\nAI so'rovlar: {ai_max} dan {ai}\nOvozni matnga aylantirish: {voice_max} dan {voice}\nXotira: {total} dan {used} band",
        "offer": "{cost} coin = {days} kun Pro. Bu oy ishlatildi: {max} dan {used}.",
        "history": "Tarix:",
        "signup": "Xush kelibsiz bonusi",
        "referral": "Taklif qilingan do'st",
        "redeem_pro": "7 kunlik Pro",
        "admin": "Tuzatish",
        "get_pro": "{cost} coinga Pro olish",
        "done": "Tayyor. 7 kunlik Pro qo'shildi.",
        "insufficient_coins": "Pro uchun {cost} coin kerak. Do'stlaringizni taklif qiling: /invite.",
        "monthly_limit": "Bu oy Pro'ni ikki marta olib bo'ldingiz.",
        "already_pro": "Hisobingizda Pro allaqachon faol.",
        "stale": "Bu tugma allaqachon ishlatilgan. /coins ni qayta yuboring.",
        "invite": "Do'stlaringizni taklif qiling. LEO'dan {days} xil kunda foydalangan har bir do'st uchun {bonus} coin olasiz.",
        "web": "Sayt: {url}",
        "bot": "Telegram: {url}",
        "counts": "Taklif qilinganlar: jarayonda {pending}, mukofotlangan {rewarded}.",
        "invited": "Siz taklif orqali keldingiz. Quyidagi tugma orqali LEO hisobini yarating, so'ng Sozlamalarda Telegram'ni ulang.",
        "join": "LEO'ga qo'shilish",
        "storage_full": "Xotira to'lgan, shuning uchun faqat matn saqlandi. Batafsil: /coins.",
    },
}


def t(session, key: str, **values) -> str:
    return TEXTS[session.language][key].format(**values)


def _size(value: int) -> str:
    mb = value / (1024 * 1024)
    return f"{mb / 1024:.1f} GB" if mb >= 1024 else f"{mb:.1f} MB"


def _date(value: datetime) -> str:
    return value.astimezone(UTC).strftime("%d.%m.%Y")


def show_coins(session) -> None:
    user = session._require_user()
    if user is None:
        return
    data = summary(session.db, user, history=5)
    usage, rules = data["usage"], data["rules"]
    plan = t(session, "pro_until", date=_date(data["pro_until"])) if data["pro_until"] else t(session, data["plan"])
    parts = [
        f"{t(session, 'balance', balance=data['balance'])}\n{plan}",
        t(
            session,
            "usage",
            ai=usage["assistant"]["remaining"],
            ai_max=usage["assistant"]["limit"],
            voice=usage["transcription"]["remaining"],
            voice_max=usage["transcription"]["limit"],
            used=_size(usage["storage"]["used"]),
            total=_size(usage["storage"]["limit"]),
        ),
        t(session, "offer", cost=rules["redeem_cost"], days=rules["redeem_days"],
          used=data["redeemed_this_month"], max=rules["redeem_per_month"]),
    ]
    if data["history"]:
        lines = [t(session, "history")]
        for entry in data["history"]:
            label = TEXTS[session.language].get(entry["reason"], entry["reason"])
            note = f" ({entry['note']})" if entry["note"] else ""
            lines.append(f"{_date(entry['created_at'])}  {entry['amount']:+d}  {label}{note}")
        parts.append("\n".join(lines))
    keyboard = []
    if not data["unlimited_pro"]:
        month = coins.now().strftime("%Y%m")
        keyboard.append([{
            "text": t(session, "get_pro", cost=rules["redeem_cost"]),
            "callback_data": f"pro:{month}:{data['redeemed_this_month']}",
        }])
    keyboard.append([session._open_button("/coins")])
    session.reply("\n\n".join(parts), keyboard)


def redeem(session, data: str) -> None:
    user = session._require_user()
    if user is None:
        return
    _, month, count = (data.split(":") + ["", ""])[:3]
    if month != coins.now().strftime("%Y%m") or not count.isdigit():
        session.reply(t(session, "stale"))
        return
    expected = int(count)
    if coins.redeemed_this_month(session.db, user.id) != expected:
        session.reply(t(session, "stale"))
        return
    try:
        coins.redeem(session.db, user, f"bot-{month}-{expected}", expected)
    except coins.CoinError as exc:
        session.reply(t(session, exc.code, cost=coins.REDEEM_COST))
        return
    session.reply(t(session, "done"))
    show_coins(session)


def show_invite(session) -> None:
    user = session._require_user()
    if user is None:
        return
    data = summary(session.db, user, history=0)
    lines = [t(session, "invite", bonus=coins.REFERRAL_BONUS, days=coins.REFERRAL_DAYS), ""]
    if data["links"]["telegram"]:
        lines.append(t(session, "bot", url=data["links"]["telegram"]))
    lines += [t(session, "web", url=data["links"]["web"]), "", t(session, "counts", **data["referrals"])]
    session.reply("\n".join(lines))


def start_with_referral(session, code: str) -> bool:
    """Handle /start ref_CODE. Returns False when the normal /start flow should run."""
    if session.user is not None:
        return False
    active = coins.remember_bot_referral(session.db, session.telegram_id, code)
    if active is None:
        return False
    url = telegram.app_url(f"/signup?ref={active}")
    button = {"text": t(session, "join")}
    button.update({"web_app": {"url": url}} if url.startswith("https://") else {"url": url})
    session.reply(t(session, "invited"), [[button]])
    return True
