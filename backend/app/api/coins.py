from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session, aliased

from app.api.admin import require_admin
from app.core.config import get_settings
from app.core.database import get_db
from app.deps import get_current_user
from app.models import Referral, User, Wallet
from app.services import admin_auth, coins, telegram
from app.services.usage import PLAN_LIMITS, usage_summary

router = APIRouter(tags=["coins"])


class RedeemRequest(BaseModel):
    request_id: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    expected_redeemed: int = Field(ge=0)


class AdjustRequest(BaseModel):
    request_id: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    amount: int = Field(ge=-10_000, le=10_000)
    reason: str = Field(min_length=3, max_length=300)

    @field_validator("amount")
    @classmethod
    def nonzero(cls, value: int) -> int:
        if value == 0:
            raise ValueError("Amount cannot be zero")
        return value

    @field_validator("reason")
    @classmethod
    def meaningful(cls, value: str) -> str:
        if len(value.strip()) < 3:
            raise ValueError("Give a reason")
        return value.strip()


def invite_links(code: str) -> dict:
    bot = None
    if get_settings().telegram_configured:
        try:
            bot = f"https://t.me/{telegram.bot_username()}?start=ref_{code}"
        except telegram.TelegramError:
            bot = None
    return {"web": telegram.app_url(f"/?ref={code}"), "telegram": bot}


def plan_info(user: User, wallet: Wallet) -> dict:
    pro = coins.is_pro(user, wallet)
    return {
        "plan": "pro" if pro else "free",
        "pro_until": wallet.pro_until if pro and user.plan != "pro" else None,
        "unlimited_pro": user.plan == "pro",
    }


def summary(db: Session, user: User, history: int = 50) -> dict:
    wallet = coins.ensure_wallet(db, user)
    db.refresh(wallet)
    return {
        "balance": wallet.balance,
        **plan_info(user, wallet),
        "usage": usage_summary(db, user.id),
        "plans": PLAN_LIMITS,
        "rules": {
            "signup": coins.SIGNUP_BONUS,
            "referral": coins.REFERRAL_BONUS,
            "referral_days": coins.REFERRAL_DAYS,
            "redeem_cost": coins.REDEEM_COST,
            "redeem_days": coins.REDEEM_DAYS,
            "redeem_per_month": coins.REDEEM_PER_MONTH,
        },
        "redeemed_this_month": coins.redeemed_this_month(db, user.id),
        "referral_code": wallet.referral_code,
        "links": invite_links(wallet.referral_code),
        "referrals": coins.referral_counts(db, user.id),
        "history": coins.ledger(db, user.id, history),
    }


@router.get("/coins")
def get_coins(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    return summary(db, user)


@router.post("/coins/redeem")
def redeem(payload: RedeemRequest, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    coins.redeem(db, user, payload.request_id, payload.expected_redeemed)
    return summary(db, user)


def _user(db: Session, user_id: UUID) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    return user


def _referrals(db: Session, user_id: UUID | None = None) -> list[dict]:
    inviter, invitee = aliased(User), aliased(User)
    query = (
        select(
            Referral,
            func.coalesce(inviter.email, inviter.full_name),
            func.coalesce(invitee.email, invitee.full_name),
        )
        .join(inviter, inviter.id == Referral.inviter_id)
        .join(invitee, invitee.id == Referral.invitee_id)
        .order_by(Referral.created_at.desc())
        .limit(100)
    )
    if user_id is not None:
        query = query.where((Referral.inviter_id == user_id) | (Referral.invitee_id == user_id))
    return [
        {
            "id": row.id,
            "inviter_email": a,
            "invitee_email": b,
            "source": row.source,
            "status": row.status,
            "reject_reason": row.reject_reason,
            "active_days": row.active_days,
            "created_at": row.created_at,
            "rewarded_at": row.rewarded_at,
        }
        for row, a, b in db.execute(query)
    ]


def _admin_view(db: Session, user: User) -> dict:
    wallet = coins.ensure_wallet(db, user)
    db.refresh(wallet)
    return {
        "balance": wallet.balance,
        **plan_info(user, wallet),
        "usage": usage_summary(db, user.id),
        "history": coins.ledger(db, user.id, 100),
        "referrals": _referrals(db, user.id),
    }


@router.get("/admin/coins", dependencies=[Depends(require_admin)])
def admin_overview(db: Session = Depends(get_db)) -> dict:
    top = db.execute(
        select(User.id, User.email, User.full_name, Wallet.balance)
        .join(Wallet, Wallet.user_id == User.id)
        .order_by(Wallet.balance.desc(), User.created_at)
        .limit(50)
    ).all()
    return {
        "total_balance": int(db.scalar(select(func.coalesce(func.sum(Wallet.balance), 0)))),
        "holders": [{"id": i, "email": e, "full_name": n, "balance": b} for i, e, n, b in top],
        "referrals": _referrals(db),
    }


@router.get("/admin/users/{user_id}/coins", dependencies=[Depends(require_admin)])
def admin_user_coins(user_id: UUID, db: Session = Depends(get_db)) -> dict:
    return _admin_view(db, _user(db, user_id))


@router.post("/admin/users/{user_id}/coins", dependencies=[Depends(require_admin)])
def admin_adjust(user_id: UUID, payload: AdjustRequest, db: Session = Depends(get_db)) -> dict:
    user = _user(db, user_id)
    if coins.adjust(db, user, payload.amount, payload.reason, payload.request_id):
        admin_auth.audit(db, "adjust_coins", user.id)
    db.commit()
    return _admin_view(db, user)
