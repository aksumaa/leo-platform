"""Outgoing account email over SMTP with STARTTLS."""

import html
import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, formatdate, make_msgid, parseaddr

from app.core.config import get_settings
from app.core.providers import clean_value

logger = logging.getLogger("leo.mail")

SMTP_TIMEOUT_SECONDS = 15
GMAIL_HOSTS = {"smtp.gmail.com", "smtp.googlemail.com"}

TEXTS = {
    "en": {
        "reset_subject": "Reset your LEO password",
        "reset_body": "We received a request to reset the password for your LEO account. The link works once and expires in 30 minutes.",
        "reset_action": "Choose a new password",
        "code_subject": "Your LEO confirmation code",
        "code_body": "Use this code to confirm it is you in LEO. It expires in 10 minutes. Never share it with anyone.",
        "ignore": "If you did not request this, you can ignore this email.",
    },
    "ru": {
        "reset_subject": "Сброс пароля LEO",
        "reset_body": "Мы получили запрос на сброс пароля вашего аккаунта LEO. Ссылка одноразовая и действует 30 минут.",
        "reset_action": "Задать новый пароль",
        "code_subject": "Код подтверждения LEO",
        "code_body": "Введите этот код в LEO, чтобы подтвердить, что это вы. Код действует 10 минут. Никому его не сообщайте.",
        "ignore": "Если вы этого не запрашивали, просто проигнорируйте это письмо.",
    },
    "uz": {
        "reset_subject": "LEO parolini tiklash",
        "reset_body": "LEO hisobingiz parolini tiklash so‘rovi keldi. Havola bir marta ishlaydi va 30 daqiqa amal qiladi.",
        "reset_action": "Yangi parol o‘rnatish",
        "code_subject": "LEO tasdiqlash kodi",
        "code_body": "LEO’da bu siz ekaningizni tasdiqlash uchun shu kodni kiriting. Kod 10 daqiqa amal qiladi. Uni hech kimga bermang.",
        "ignore": "Agar buni siz so‘ramagan bo‘lsangiz, xatga e’tibor bermang.",
    },
}


class MailError(RuntimeError):
    pass


def texts(language: str | None) -> dict[str, str]:
    return TEXTS.get(language or "", TEXTS["en"])


def configured() -> bool:
    settings = get_settings()
    return bool(clean_value(settings.smtp_host) and (clean_value(settings.smtp_from) or clean_value(settings.smtp_username)))


def _sender() -> tuple[str, str]:
    settings = get_settings()
    name, address = parseaddr(clean_value(settings.smtp_from))
    if "@" not in address:
        # SMTP_FROM may hold only a display name; fall back to the login address.
        name, address = clean_value(settings.smtp_from), clean_value(settings.smtp_username)
    if "@" not in address:
        raise MailError("SMTP_FROM has no email address")
    return formataddr((name or "LEO", address)), address.rsplit("@", 1)[1]


def send(to: str, subject: str, body: str, html_body: str | None = None) -> None:
    settings = get_settings()
    host = clean_value(settings.smtp_host)
    username = clean_value(settings.smtp_username)
    password = settings.smtp_password
    if host.lower() in GMAIL_HOSTS:
        # Google shows app passwords in groups of four letters.
        password = "".join(clean_value(password).split())
    sender, domain = _sender()
    message = EmailMessage()
    message["From"] = sender
    message["To"] = to
    message["Subject"] = subject
    message["Date"] = formatdate(localtime=False)
    message["Message-ID"] = make_msgid(domain=domain)
    message.set_content(body)
    if html_body:
        message.add_alternative(html_body, subtype="html")

    context = ssl.create_default_context()
    try:
        if settings.smtp_port == 465:
            server = smtplib.SMTP_SSL(host, 465, timeout=SMTP_TIMEOUT_SECONDS, context=context)
        else:
            server = smtplib.SMTP(host, settings.smtp_port, timeout=SMTP_TIMEOUT_SECONDS)
        with server:
            if settings.smtp_port != 465:
                # Raises when the server offers no STARTTLS, so nothing is sent in clear text.
                server.starttls(context=context)
            if username:
                server.login(username, password)
            server.send_message(message)
    except (smtplib.SMTPException, OSError) as exc:
        code = getattr(exc, "smtp_code", "")
        raise MailError(f"SMTP delivery failed: {type(exc).__name__} {code}".strip()) from None


def send_reset(to: str, link: str, language: str | None) -> None:
    t = texts(language)
    body = f"{t['reset_body']}\n\n{t['reset_action']}:\n{link}\n\n{t['ignore']}\n"
    html_body = (
        f"<p>{html.escape(t['reset_body'])}</p>"
        f'<p><a href="{html.escape(link)}">{html.escape(t["reset_action"])}</a></p>'
        f"<p>{html.escape(t['ignore'])}</p>"
    )
    send(to, t["reset_subject"], body, html_body)


def send_code(to: str, code: str, language: str | None) -> None:
    t = texts(language)
    body = f"{t['code_body']}\n\n{code}\n\n{t['ignore']}\n"
    html_body = (
        f"<p>{html.escape(t['code_body'])}</p>"
        f'<p style="font-size:28px;font-weight:bold;letter-spacing:4px">{code}</p>'
        f"<p>{html.escape(t['ignore'])}</p>"
    )
    send(to, t["code_subject"], body, html_body)
