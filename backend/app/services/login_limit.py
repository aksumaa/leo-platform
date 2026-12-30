"""Limits on failed password sign-ins, per email address and per client IP."""

from datetime import timedelta

from fastapi import HTTPException, Request
from sqlalchemy.orm import Session

from app.services import rate_limit

WINDOW = timedelta(minutes=15)
PER_EMAIL = 10
# Higher than PER_EMAIL, because many people can share one mobile or office address.
PER_IP = 50


def _email_key(email: str) -> str:
    return f"login-email:{email.lower()}"


def _ip_key(request: Request) -> str:
    return f"login-ip:{rate_limit.client_ip(request)}"


def check(db: Session, request: Request, email: str) -> None:
    """Count the attempt before the password is checked, so parallel guesses cannot slip through."""
    wait = rate_limit.hit(db, _ip_key(request), PER_IP, WINDOW) or rate_limit.hit(db, _email_key(email), PER_EMAIL, WINDOW)
    if wait:
        raise HTTPException(
            status_code=429, detail="Too many attempts. Try again later.", headers={"Retry-After": str(wait)}
        )


def succeeded(db: Session, request: Request, email: str) -> None:
    rate_limit.refund(db, _ip_key(request))
    clear(db, email)


def clear(db: Session, email: str | None) -> None:
    if email:
        rate_limit.clear(db, _email_key(email))
