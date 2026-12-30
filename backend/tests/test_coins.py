import hashlib
import hmac
import os
import random
import subprocess
import sys
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi import HTTPException
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from app.api import assistant as assistant_api
from app.api import studio as studio_api
from app.core.config import get_settings
from app.models import (
    CoinEntry, Document, PendingReferral, Referral, RewardClaim, TranscriptionUsage, User, UserAuthAccount, Wallet,
)
from app.services import coins
from app.services.usage import MB, PLAN_LIMITS, DailyLimitReached, reserve_usage
from tests.conftest import TestingSession
from tests.test_admin import admin, configured  # noqa: F401
from tests.test_google_auth import _start_oauth, google_idp  # noqa: F401
from tests.test_telegram import TOKEN, _build_init_data, bot  # noqa: F401
from tests.test_telegram_shelves import chat_id, init


def signup(client, ref=None, email=None):
    email = email or f"c{uuid.uuid4().hex[:10]}@example.com"
    response = client.post(
        "/api/auth/register",
        headers={"X-Referral-Code": ref} if ref else {},
        json={"email": email, "password": "password123", "full_name": "Coin User"},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    return {"id": uuid.UUID(body["user"]["id"]), "email": email, "h": {"Authorization": f"Bearer {body['access_token']}"}}


def state(client, who):
    response = client.get("/api/coins", headers=who["h"])
    assert response.status_code == 200, response.text
    return response.json()


def give(db, who, amount):
    coins.adjust(db, db.get(User, who["id"]), amount, "test", uuid.uuid4().hex)
    db.commit()


def redeem(client, who, expected=0, key=None):
    return client.post("/api/coins/redeem", headers=who["h"], json={"request_id": key or uuid.uuid4().hex, "expected_redeemed": expected})


def referral_of(db, who):
    db.expire_all()
    return db.query(Referral).filter_by(invitee_id=who["id"]).one_or_none()


@pytest.fixture
def clock(monkeypatch):
    start = datetime.now(UTC)
    offset = {"days": 0}
    monkeypatch.setattr(coins, "now", lambda: start + timedelta(days=offset["days"]))
    return offset


def active_days(client, who, clock, days):
    for _ in range(days):
        clock["days"] += 1
        assert client.get("/api/auth/me", headers=who["h"]).status_code == 200


def test_signup_bonus_and_trial_once(client, db):
    who = signup(client)
    data = state(client, who)
    assert data["balance"] == 5 and data["plan"] == "pro"
    assert [e["reason"] for e in data["history"]] == ["signup"]
    left = datetime.fromisoformat(data["pro_until"]) - datetime.now(UTC)
    assert timedelta(days=29) < left <= timedelta(days=30)
    client.post("/api/auth/login", json={"email": who["email"], "password": "password123"})
    assert state(client, who)["balance"] == 5


def test_signup_bonus_not_repeated_for_same_identity(client, db):
    name = f"n{uuid.uuid4().hex[:8]}"
    first = signup(client, email=f"{name}@gmail.com")
    assert state(client, signup(client, email=f"{name[0]}.{name[1:]}+x@googlemail.com"))["balance"] == 0

    # Deleting and recreating the account earns nothing.
    db.query(User).filter_by(id=first["id"]).delete()
    db.commit()
    assert state(client, signup(client, email=f"{name}@gmail.com"))["balance"] == 0

    for field in ("telegram", "google"):
        subject = random.randint(10**9, 10**10)
        balances = []
        for _ in range(2):
            user = User(email=f"i{uuid.uuid4().hex[:8]}@example.com", full_name="I")
            if field == "telegram":
                user.telegram_id = subject
            db.add(user)
            db.flush()
            if field == "google":
                db.add(UserAuthAccount(user_id=user.id, provider="google", provider_user_id=str(subject)))
            db.commit()
            balances.append(coins.ensure_wallet(db, user).balance)
            db.query(User).filter_by(id=user.id).delete()
            db.commit()
        assert balances == [5, 0]


def test_referral_pays_once_after_three_distinct_days(client, db, clock):
    inviter = signup(client)
    code = state(client, inviter)["referral_code"]
    assert state(client, inviter)["links"]["web"].endswith(f"/?ref={code}")
    friend = signup(client, ref=code.lower())
    state(client, friend)
    active_days(client, friend, clock, 1)
    assert referral_of(db, friend).active_days == 2
    assert state(client, inviter)["balance"] == 5
    assert state(client, inviter)["referrals"] == {"pending": 1, "rewarded": 0}
    active_days(client, friend, clock, 3)
    data = state(client, inviter)
    assert data["balance"] == 15 and data["referrals"] == {"pending": 0, "rewarded": 1}
    assert [e["reason"] for e in data["history"]].count("referral") == 1


def test_self_referral_and_late_or_bad_codes(client, db):
    name = f"s{uuid.uuid4().hex[:8]}"
    inviter = signup(client, email=f"{name}@example.com")
    code = state(client, inviter)["referral_code"]
    client.get("/api/coins", headers={**inviter["h"], "X-Referral-Code": code})
    assert referral_of(db, inviter) is None

    alias = signup(client, ref=code, email=f"{name}+2@example.com")
    assert referral_of(db, alias).reject_reason == "self_referral"
    assert referral_of(db, signup(client, ref="NOSUCHCODE")) is None

    old = signup(client)
    db.query(User).filter_by(id=old["id"]).update({"created_at": datetime.now(UTC) - timedelta(days=5)})
    db.query(User).filter_by(id=inviter["id"]).update({"created_at": datetime.now(UTC) - timedelta(days=9)})
    db.commit()
    client.get("/api/coins", headers={**old["h"], "X-Referral-Code": code})
    assert referral_of(db, old) is None


def test_only_first_inviter_counts(client, db):
    a, b = signup(client), signup(client)
    friend = signup(client, ref=state(client, a)["referral_code"])
    client.get("/api/coins", headers={**friend["h"], "X-Referral-Code": state(client, b)["referral_code"]})
    assert referral_of(db, friend).inviter_id == a["id"]


@pytest.mark.parametrize("kind", ["email", "google", "telegram"])
def test_repeat_referral_for_same_identity(client, db, clock, kind):
    inviter = signup(client)
    code = state(client, inviter)["referral_code"]
    subject = random.randint(10**9, 10**10)

    def attach(who):
        if kind == "google":
            db.add(UserAuthAccount(user_id=who["id"], provider="google", provider_user_id=str(subject)))
        elif kind == "telegram":
            db.query(User).filter_by(id=who["id"]).update({"telegram_id": subject})
        db.commit()

    first = signup(client, ref=code)
    attach(first)
    active_days(client, first, clock, 2)
    assert state(client, inviter)["balance"] == 15
    db.query(User).filter_by(id=first["id"]).delete()
    db.commit()

    clock["days"] = 0
    again = signup(client, ref=code, email=first["email"] if kind == "email" else None)
    attach(again)
    active_days(client, again, clock, 3)
    assert referral_of(db, again).reject_reason == "repeat_identity"
    assert state(client, inviter)["balance"] == 15


def test_inviter_telegram_moved_to_friend_is_self_referral(client, db, clock, bot):
    inviter = signup(client)
    chat = bot.link(inviter["h"])
    client.delete("/api/telegram/link", headers=inviter["h"])
    friend = signup(client, ref=state(client, inviter)["referral_code"])
    bot.send(chat, f"/start {bot.link_code(friend['h'])}")
    active_days(client, friend, clock, 3)
    assert referral_of(db, friend).reject_reason == "self_referral"
    assert state(client, inviter)["balance"] == 5


def test_redemption_rules(client, db):
    who = signup(client)
    assert redeem(client, who).json()["code"] == "insufficient_coins"
    give(db, who, 145)
    before = db.get(Wallet, who["id"]).pro_until
    key = uuid.uuid4().hex
    first = redeem(client, who, 0, key).json()
    assert first["balance"] == 100 and first["redeemed_this_month"] == 1
    assert datetime.fromisoformat(first["pro_until"]) == before + timedelta(days=7)
    assert redeem(client, who, 0, key).json()["balance"] == 100  # replay
    assert redeem(client, who, 0).json()["code"] == "stale"  # double click with a new key
    assert redeem(client, who, 1).json()["balance"] == 50
    assert redeem(client, who, 2).json()["code"] == "monthly_limit"
    db.query(CoinEntry).filter_by(user_id=who["id"], reason="redeem_pro").update(
        {"created_at": datetime.now(UTC) - timedelta(days=40)}
    )
    db.commit()
    assert redeem(client, who, 0).json()["balance"] == 0


def test_concurrent_redemptions_charge_once(client, db):
    who = signup(client)
    give(db, who, 200)

    def attempt(key):
        with TestingSession() as session:
            try:
                coins.redeem(session, session.get(User, who["id"]), key, 0)
                return "ok"
            except coins.CoinError as exc:
                return exc.code

    with ThreadPoolExecutor(6) as pool:
        results = list(pool.map(attempt, [uuid.uuid4().hex for _ in range(6)]))
    assert results.count("ok") == 1
    assert state(client, who)["balance"] == 155


def test_concurrent_activity_rewards_once(client, db, clock):
    inviter = signup(client)
    friend = signup(client, ref=state(client, inviter)["referral_code"])
    active_days(client, friend, clock, 1)
    clock["days"] += 1

    def hit(_):
        with TestingSession() as session:
            coins.record_activity(session, session.get(User, friend["id"]))

    with ThreadPoolExecutor(5) as pool:
        list(pool.map(hit, range(5)))
    assert state(client, inviter)["balance"] == 15


def test_plan_limits_and_expiry_keeps_data(client, db, monkeypatch):
    assert PLAN_LIMITS["free"] == {"assistant": 3, "transcription": 3, "storage": 100 * MB}
    assert PLAN_LIMITS["pro"] == {"assistant": 20, "transcription": 30, "storage": 2048 * MB}
    settings = get_settings()
    monkeypatch.setattr(settings, "ai_api_key", "test-ai-key")
    monkeypatch.setattr(settings, "embedding_provider", "local")
    monkeypatch.setattr(assistant_api, "complete", lambda *a, **k: "answer")
    monkeypatch.setattr(studio_api, "complete", lambda *a, **k: "revised")
    who = signup(client)
    assert state(client, who)["usage"]["assistant"]["limit"] == 20
    client.post("/api/thoughts", headers=who["h"], json={"content": "kept"})
    db.add(Document(user_id=who["id"], title="big", original_filename="big.pdf", file_url="", file_type="application/pdf",
                    file_size=500 * MB, storage_key="k"))
    db.query(Wallet).filter_by(user_id=who["id"]).update({"pro_until": datetime.now(UTC) - timedelta(seconds=1)})
    db.commit()

    book = client.post("/api/books", headers=who["h"], json={"title": "B"}).json()["id"]
    chapter = client.post(f"/api/books/{book}/chapters", headers=who["h"], json={"title": "C", "content": "x"}).json()["id"]
    revise = f"/api/books/{book}/chapters/{chapter}/revise"

    def fail(*a, **k):
        raise HTTPException(status_code=502, detail="down")

    monkeypatch.setattr(studio_api, "complete", fail)
    assert client.post(revise, headers=who["h"], json={}).status_code == 502
    monkeypatch.setattr(studio_api, "complete", lambda *a, **k: "revised")
    assert client.post(revise, headers=who["h"], json={}).status_code == 200
    for _ in range(2):
        assert client.post("/api/assistant/ask", headers=who["h"], json={"message": "hi"}).status_code == 200
    assert client.post("/api/assistant/ask", headers=who["h"], json={"message": "hi"}).json()["code"] == "daily_limit"
    assert client.post(revise, headers=who["h"], json={}).json()["code"] == "daily_limit"

    for _ in range(3):
        reserve_usage(db, who["id"], "transcription")
    with pytest.raises(DailyLimitReached):
        reserve_usage(db, who["id"], "transcription")

    data = state(client, who)
    assert data["plan"] == "free" and data["usage"]["assistant"] == {"used": 3, "limit": 3, "remaining": 0}
    assert data["usage"]["storage"]["remaining"] == 0
    assert len(client.get("/api/documents", headers=who["h"]).json()) == 1
    assert len(client.get("/api/thoughts", headers=who["h"]).json()["items"]) == 1
    blocked = client.post("/api/documents", headers=who["h"], files={"file": ("a.txt", b"hello", "text/plain")})
    assert blocked.status_code == 413 and blocked.json()["code"] == "storage_limit"

    db.add_all(TranscriptionUsage(user_id=who["id"], feature="assistant") for _ in range(17))
    db.commit()
    give(db, who, 50)
    assert redeem(client, who).json()["usage"]["assistant"]["remaining"] == 0


def test_storage_limit_on_web_and_bot(client, db, monkeypatch, bot):
    who = signup(client)
    chat = bot.link(who["h"])
    upload = {"file": ("a.txt", b"hello", "text/plain")}
    assert client.post("/api/documents", headers=who["h"], files=upload).status_code == 201
    assert state(client, who)["usage"]["storage"]["used"] == 5
    monkeypatch.setitem(PLAN_LIMITS["pro"], "storage", 8)
    assert client.post("/api/documents", headers=who["h"], files=upload).json()["code"] == "storage_limit"
    voice = client.post("/api/thoughts/voice", headers=who["h"], data={"content": "x"},
                        files={"file": ("a.ogg", b"OggS" + b"\x00" * 32, "audio/ogg")})
    assert voice.json()["code"] == "storage_limit"
    replies = bot.send(chat, voice={"file_id": "f"})
    assert "storage is full" in replies[-1]["text"]
    assert db.query(Document).filter_by(user_id=who["id"]).count() == 1


def test_bot_and_mini_app(client, db, bot, clock):
    inviter = signup(client)
    chat = bot.link(inviter["h"])
    code = state(client, inviter)["referral_code"]
    text = bot.send(chat, "/coins")[0]["text"]
    assert "Balance: 5 coins" in text and "Welcome bonus" in text and "20 of 20" in text
    invite = bot.send(chat, "/invite")[0]["text"]
    assert f"start=ref_{code}" in invite and f"?ref={code}" in invite

    month = coins.now().strftime("%Y%m")
    assert "50 coins" in bot.press(chat, f"pro:{month}:0")[0]["text"]
    give(db, inviter, 100)
    assert "7 days" in bot.press(chat, f"pro:{month}:0")[0]["text"]
    assert "already used" in bot.press(chat, f"pro:{month}:0")[0]["text"]
    assert state(client, inviter)["balance"] == 55

    guest = random.randint(10**8, 10**12)
    reply = bot.send(guest, f"/start ref_{code}")[0]
    assert reply["reply_markup"]["inline_keyboard"][0][0]["web_app"]["url"].endswith(f"/signup?ref={code}")
    friend = signup(client)
    bot.send(guest, f"/start {bot.link_code(friend['h'])}")
    assert referral_of(db, friend).source == "telegram"
    for _ in range(2):
        clock["days"] += 1
        bot.send(guest, "hello")
    assert state(client, inviter)["balance"] == 65

    token = client.post("/api/auth/telegram", json={"init_data": _build_init_data(TOKEN, {"id": chat, "first_name": "A"})}).json()
    assert state(client, {"h": {"Authorization": f"Bearer {token['access_token']}"}})["balance"] == 65


def test_admin_coins(client, db, admin):
    inviter = signup(client)
    friend = signup(client, ref=state(client, inviter)["referral_code"])
    url = f"/api/admin/users/{inviter['id']}/coins"
    body = {"request_id": uuid.uuid4().hex, "amount": 20, "reason": "Contest prize"}
    assert client.get("/api/admin/coins", headers=inviter["h"]).status_code == 401
    assert client.post(url, headers=inviter["h"], json=body).status_code == 401
    assert client.post(url, headers=admin, json={**body, "reason": "   "}).status_code == 422
    assert client.post(url, headers=admin, json=body).json()["balance"] == 25
    view = client.post(url, headers=admin, json=body).json()
    assert view["balance"] == 25 and view["history"][0]["note"] == "Contest prize"
    assert view["referrals"][0]["invitee_email"] == friend["email"]
    assert client.post(url, headers=admin, json={**body, "request_id": uuid.uuid4().hex, "amount": -100}).status_code == 409
    overview = client.get("/api/admin/coins", headers=admin).json()
    assert overview["total_balance"] >= 25 and overview["referrals"]
    actions = [e["action"] for e in client.get("/api/admin/audit", headers=admin).json()["items"]]
    assert actions.count("adjust_coins") == 1
    rows = client.get("/api/admin/users", params={"q": inviter["email"]}, headers=admin).json()["items"]
    assert rows[0]["coins"] == 25


def _who(response):
    assert response.status_code == 200, response.text
    body = response.json()
    return {"id": uuid.UUID(body["user"]["id"]), "email": body["user"]["email"], "h": {"Authorization": f"Bearer {body['access_token']}"}}


def _tg(client, chat, ref=None):
    return _who(client.post("/api/telegram/webapp/register", json=init(chat), headers={"X-Referral-Code": ref} if ref else {}))


def _delete(db, who):
    db.query(User).filter_by(id=who["id"]).delete()
    db.commit()


def _email():
    return f"k{uuid.uuid4().hex[:10]}@example.com"


def _google(client, idp, sub, email):
    oauth_state, nonce = _start_oauth(client)
    idp.set_claims(sub=sub, email=email, nonce=nonce)
    client.get(f"/api/auth/google/callback?code=auth-code-123&state={oauth_state}", follow_redirects=False)


def _assert_rewards(client, who, granted):
    data = state(client, who)
    assert data["balance"] == (5 if granted else 0)
    assert data["plan"] == ("pro" if granted else "free")
    assert (data["pro_until"] is not None) == granted
    assert data["usage"]["assistant"]["limit"] == (20 if granted else 3)
    assert len(data["history"]) == (1 if granted else 0)


def _claimed_by(db, kind, value):
    db.expire_all()
    claim = db.get(RewardClaim, ("signup", coins.identity_hash(kind, str(value))))
    return claim.user_id if claim else None


@pytest.mark.parametrize("kind", ["email", "google", "telegram"])
def test_reregistered_identity_gets_no_trial_or_coins(client, db, bot, google_idp, kind):
    email, sub, chat = _email(), uuid.uuid4().hex, chat_id()

    def register(again=False):
        if kind == "email":
            return signup(client, email=email)
        if kind == "telegram":
            return _tg(client, chat)
        _google(client, google_idp, sub, f"x{email}" if again else email)
        return _who(client.post("/api/auth/google/session"))

    first = register()
    _assert_rewards(client, first, True)
    _delete(db, first)
    again = register(again=True)
    _assert_rewards(client, again, False)
    give(db, again, 50)
    assert redeem(client, again).json()["plan"] == "pro"


def test_claims_are_keyed_hashes(client, db, monkeypatch):
    who = signup(client)
    chat = chat_id()
    db.query(User).filter_by(id=who["id"]).update({"telegram_id": chat})
    db.commit()
    coins.claim_identities(db, db.get(User, who["id"]))
    db.commit()
    _delete(db, who)
    for kind, value in (("email", who["email"]), ("telegram", str(chat))):
        raw = f"{kind}:{value}".encode()
        key = hmac.new(get_settings().jwt_secret.encode(), b"leo:reward-claims:v1", hashlib.sha256).digest()
        expected = hmac.new(key, raw, hashlib.sha256).hexdigest()
        claim = db.get(RewardClaim, ("signup", expected))
        assert claim is not None and claim.user_id is None
        assert db.get(RewardClaim, ("signup", hashlib.sha256(raw).hexdigest())) is None
    monkeypatch.setattr(get_settings(), "jwt_secret", "another-secret")
    assert coins.identity_hash("telegram", str(chat)) != expected


def test_added_credentials_are_claimed_at_once(client, db, bot):
    who, email = _tg(client, chat_id()), _email()
    response = client.post("/api/auth/credentials", headers=who["h"], json={"email": email, "password": "password123"})
    assert response.status_code == 200, response.text
    assert _claimed_by(db, "email", email) == who["id"]
    _delete(db, who)
    _assert_rewards(client, signup(client, email=email), False)


@pytest.mark.parametrize("disconnect", [False, True])
def test_webapp_link_is_claimed_at_once(client, db, bot, disconnect):
    who, chat = signup(client), chat_id()
    assert client.post("/api/telegram/webapp/link", headers=who["h"], json=init(chat)).status_code == 200
    assert _claimed_by(db, "telegram", chat) == who["id"]
    if disconnect:
        assert client.delete("/api/telegram/link", headers=who["h"]).status_code == 204
    _delete(db, who)
    _assert_rewards(client, _tg(client, chat), False)


def test_bot_and_google_links_claim_in_the_same_transaction(client, db, bot, google_idp, monkeypatch):
    who, sub = signup(client), uuid.uuid4().hex
    # Without the later sync, only the claim written with the link remains.
    monkeypatch.setattr(coins, "sync", lambda db, user, **kw: db.get(Wallet, user.id))
    chat = bot.link(who["h"])
    assert _claimed_by(db, "telegram", chat) == who["id"]
    _google(client, google_idp, sub, who["email"])
    _who(client.post("/api/auth/google/link", json={"password": "password123"}))
    assert _claimed_by(db, "google", sub) == who["id"]


def test_bot_invite_follows_mini_app_signup_and_link(client, db, bot):
    inviter = signup(client)
    code = state(client, inviter)["referral_code"]
    chat = chat_id()
    bot.send(chat, f"/start ref_{code}")
    assert referral_of(db, _tg(client, chat)).source == "telegram"

    chat = chat_id()
    bot.send(chat, f"/start ref_{code}")
    friend = signup(client)
    client.post("/api/telegram/webapp/link", headers=friend["h"], json=init(chat))
    assert referral_of(db, friend).source == "telegram"

    # An invite that cannot apply to an older account leaves no raw Telegram id behind.
    old, chat = signup(client), chat_id()
    bot.send(chat, f"/start ref_{code}")
    client.post("/api/telegram/webapp/link", headers=old["h"], json=init(chat))
    db.expire_all()
    assert db.get(PendingReferral, chat) is None


def test_prelaunch_users_keep_trial_and_get_keyed_claims(monkeypatch):
    base = make_url(get_settings().test_database_url)
    schema = f"coins_{uuid.uuid4().hex[:8]}"
    engine = create_engine(base)
    with engine.begin() as connection:
        connection.execute(text(f"CREATE SCHEMA {schema}"))
    url = base.update_query_dict({"options": f"-csearch_path={schema},public"})
    secret = "migration-test-secret"
    env = {**os.environ, "JWT_SECRET": secret, "DATABASE_URL": url.render_as_string(hide_password=False)}
    for name in ("DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING", "VERCEL"):
        env.pop(name, None)

    def upgrade(target):
        result = subprocess.run([sys.executable, "-m", "alembic", "upgrade", target], cwd=Path(__file__).parents[1],
                                env=env, capture_output=True, text=True, timeout=120)
        assert result.returncode == 0, result.stderr

    scoped = create_engine(url)
    try:
        upgrade("a8e4f2c6b913")
        chat = chat_id()
        # Plain SQL, because the ORM models include columns that later migrations add.
        ids = [uuid.uuid4() for _ in range(3)]
        with scoped.begin() as connection:
            for user_id, (email, name, telegram_id) in zip(
                ids, [("old@gmail.com", "A", chat), ("o.ld@gmail.com", "B", None), (None, "C", chat + 1)]
            ):
                connection.execute(
                    text(
                        "INSERT INTO users (id, email, full_name, telegram_id, preferred_language, theme, "
                        "onboarding_complete) VALUES (:id, :email, :name, :telegram_id, 'en', 'light', false)"
                    ),
                    {"id": user_id, "email": email, "name": name, "telegram_id": telegram_id},
                )
            connection.execute(
                text(
                    "INSERT INTO user_auth_accounts (id, user_id, provider, provider_user_id) "
                    "VALUES (:id, :user_id, 'google', 'g1')"
                ),
                {"id": uuid.uuid4(), "user_id": ids[0]},
            )
        upgrade("head")
        monkeypatch.setattr(get_settings(), "jwt_secret", secret)
        with Session(scoped) as session:
            for user_id in ids:
                user = session.get(User, user_id)
                wallet = coins.sync(session, user, check_identities=True)
                assert wallet.balance == 5 and coins.is_pro(user, wallet)
                assert wallet.pro_until - datetime.now(UTC) > timedelta(days=29)
            stored = {row.identity_hash for row in session.query(RewardClaim)}
            assert stored == {coins.identity_hash(*pair) for pair in (
                ("email", "old@gmail.com"), ("telegram", str(chat)), ("telegram", str(chat + 1)), ("google", "g1"))}
    finally:
        scoped.dispose()
        with engine.begin() as connection:
            connection.execute(text(f"DROP SCHEMA {schema} CASCADE"))
        engine.dispose()
