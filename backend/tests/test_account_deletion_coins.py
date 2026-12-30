"""Account deletion and security flows together with coins and Telegram-only accounts."""

import re
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import or_, text

from app.models import (
    AIConversation,
    AIMessage,
    CoinEntry,
    DashboardPreference,
    Library,
    LibraryMember,
    PendingReferral,
    RateLimitEvent,
    Referral,
    RewardClaim,
    TelegramChat,
    TelegramShelfMove,
    User,
    Wallet,
)
from app.services import coins, rate_limit, storage
from tests.test_account import _forgot, _login, _reset, _token, clean_limits, smtp  # noqa: F401
from tests.test_coins import (  # noqa: F401
    _assert_rewards,
    _email,
    _google,
    _tg,
    _who,
    active_days,
    clock,
    give,
    redeem,
    referral_of,
    signup,
    state,
)
from tests.test_google_auth import google_idp  # noqa: F401
from tests.test_telegram import bot, notes  # noqa: F401
from tests.test_telegram_shelves import cb, chat_id, init, press


def remove(client, who, **body):
    response = client.post("/api/account/delete", headers=who["h"], json=body or {"password": "password123"})
    assert response.status_code == 204, response.text


def bot_code(client, bot, who):
    response = client.post("/api/account/reauth/code", headers=who["h"], json={"method": "telegram", "language": "uz"})
    assert response.status_code == 200, response.text
    return re.search(r"\d{6}", bot.messages()[-1]["text"]).group(0)


def add_credentials(client, who):
    email = _email()
    response = client.post("/api/auth/credentials", headers=who["h"], json={"email": email, "password": "password123"})
    assert response.status_code == 200, response.text
    return email


def link(client, who, chat):
    assert client.post("/api/telegram/webapp/link", headers=who["h"], json=init(chat)).status_code == 200


def google_user(client, idp, sub, email):
    _google(client, idp, sub, email)
    return _who(client.post("/api/auth/google/session"))


def google_confirm(client, idp, who, sub, email):
    url = client.post("/api/account/reauth/google", headers=who["h"], json={"action": "delete"}).json()["url"]
    query = parse_qs(urlparse(url).query)
    idp.set_claims(sub=sub, email=email, nonce=query["nonce"][0])
    response = client.get(f"/api/auth/google/callback?code=auth-code-123&state={query['state'][0]}", follow_redirects=False)
    assert "reauth=ok" in response.headers["location"]


def test_migration_follows_coins():
    root = Path(__file__).resolve().parents[1]
    config = Config(str(root / "alembic.ini"))
    config.set_main_option("script_location", str(root / "alembic"))
    script = ScriptDirectory.from_config(config)
    assert len(script.get_heads()) == 1
    assert script.get_revision("b5d1e7a3c948").down_revision == "c4e9a1b7d260"


def test_no_foreign_key_blocks_deletion(db):
    blocking = db.execute(
        text("SELECT conrelid::regclass::text FROM pg_constraint WHERE contype = 'f' AND confdeltype NOT IN ('c', 'n')")
    ).all()
    assert blocking == []


def test_deletion_with_coins_referrals_and_shelves(client, db, bot, clock):
    first = signup(client)
    middle = signup(client, ref=state(client, first)["referral_code"])
    code = state(client, middle)["referral_code"]
    friend, waiting = signup(client, ref=code), signup(client, ref=code)
    active_days(client, middle, clock, 2)
    active_days(client, friend, clock, 2)
    assert state(client, first)["balance"] == state(client, middle)["balance"] == 15
    give(db, middle, 50)
    assert redeem(client, middle).status_code == 200
    coins.remember_bot_referral(db, chat_id(), code)

    middle_chat, friend_chat = bot.link(middle["h"]), bot.link(friend["h"])
    shared = Library(user_id=middle["id"], name="Shared", visibility="selected")
    db.add(shared)
    db.flush()
    shared_id = shared.id
    db.add(LibraryMember(library_id=shared_id, user_id=friend["id"], role="editor"))
    db.commit()
    bot.send(friend_chat, "friend note")
    note = uuid.UUID(notes(client, friend["h"])[0]["id"])
    press(bot, friend_chat, cb("m", note, shared_id))
    press(bot, friend_chat, cb("d", note, shared_id))
    db.expire_all()
    assert db.get(TelegramChat, friend_chat).default_library_id == shared_id
    assert db.get(TelegramShelfMove, note) is not None

    remove(client, middle, password="password123", confirm_shared=True)
    db.expire_all()
    uid = middle["id"]
    assert db.get(Wallet, uid) is None
    assert db.query(CoinEntry).filter_by(user_id=uid).count() == 0
    assert db.query(Referral).filter(or_(Referral.inviter_id == uid, Referral.invitee_id == uid)).count() == 0
    assert db.query(PendingReferral).filter_by(inviter_id=uid).count() == 0
    assert db.get(TelegramChat, friend_chat).default_library_id is None
    assert db.get(TelegramChat, middle_chat) is None
    assert db.query(CoinEntry).filter(CoinEntry.idempotency_key.contains(str(uid))).count() == 0

    assert state(client, first)["balance"] == 15
    assert state(client, friend)["balance"] == 5
    active_days(client, waiting, clock, 3)
    assert bot.send(friend_chat, "after deletion")
    assert bot.send(middle_chat, "/coins")


def test_only_keyed_hashes_remain(client, db, smtp, bot):
    inviter = signup(client)
    who = signup(client, ref=state(client, inviter)["referral_code"])
    chat = chat_id()
    link(client, who, chat)
    db.add(PendingReferral(telegram_id=chat, inviter_id=inviter["id"], created_at=datetime.now(UTC) - timedelta(hours=1)))
    library = Library(user_id=who["id"], name="Public", visibility="public")
    db.add(library)
    db.flush()
    href = f"/libraries/{library.id}"
    own_view = {"href": "/thoughts", "title": "Mine", "kind": "page"}
    db.get(DashboardPreference, inviter["id"]).recent_views = [{"href": href, "title": "Public"}, own_view]
    conversation = AIConversation(user_id=inviter["id"])
    db.add(conversation)
    db.flush()
    own_source = {"type": "thought", "id": str(uuid.uuid4()), "href": "/thoughts"}
    message = AIMessage(
        conversation_id=conversation.id,
        role="assistant",
        content="answer",
        sources=[{"type": "library", "id": str(library.id), "href": href}, own_source],
    )
    db.add(message)
    db.commit()
    message_id = message.id

    _forgot(client, who["email"])
    rate_limit.hit(db, f"code:{who['id']}", 5, timedelta(hours=1))
    remove(client, who, password="password123", confirm_shared=True)

    db.expire_all()
    keys = [f"reauth:{who['id']}", f"reauth-day:{who['id']}", f"code:{who['id']}", f"forgot-email:{who['email']}"]
    assert db.query(RateLimitEvent).filter(RateLimitEvent.key_hash.in_([rate_limit._hash(k) for k in keys])).count() == 0
    assert db.get(PendingReferral, chat) is None
    assert db.get(TelegramChat, chat) is None
    assert db.get(DashboardPreference, inviter["id"]).recent_views == [own_view]
    assert db.get(AIMessage, message_id).sources == [own_source]
    for kind in ("signup", "referral"):
        for identity in (("email", who["email"]), ("telegram", str(chat))):
            claim = db.get(RewardClaim, (kind, coins.identity_hash(*identity)))
            assert claim is not None and claim.user_id is None


def test_failed_deletion_keeps_everything(client, db, monkeypatch):
    who = signup(client)
    monkeypatch.setattr(storage, "delete_user_files", lambda *a: (_ for _ in ()).throw(OSError("down")))
    assert client.post("/api/account/delete", headers=who["h"], json={"password": "password123"}).status_code == 502
    _assert_rewards(client, who, True)


@pytest.mark.parametrize("kind", ["email", "google", "telegram"])
def test_reregistering_gives_no_coins_or_trial(client, bot, google_idp, kind):
    email, sub, chat = _email(), uuid.uuid4().hex, chat_id()

    def register(address):
        if kind == "email":
            return signup(client, email=address)
        if kind == "telegram":
            return _tg(client, chat)
        return google_user(client, google_idp, sub, address)

    who = register(email)
    _assert_rewards(client, who, True)
    if kind == "email":
        remove(client, who)
    elif kind == "telegram":
        remove(client, who, code=bot_code(client, bot, who))
    else:
        google_confirm(client, google_idp, who, sub, email)
        assert client.post("/api/account/delete", headers=who["h"], json={}).status_code == 204
    again = register(f"x{email}" if kind == "google" else email)
    assert again["id"] != who["id"]
    _assert_rewards(client, again, False)


def test_identity_missed_earlier_is_claimed_on_deletion(client, db, bot):
    who = signup(client)
    chat = chat_id()
    db.get(User, who["id"]).telegram_id = chat
    db.query(RewardClaim).filter_by(user_id=who["id"]).delete()
    db.commit()
    remove(client, who)
    _assert_rewards(client, signup(client, email=who["email"]), False)
    _assert_rewards(client, _tg(client, chat), False)


def test_added_identities_earn_nothing_after_deletion(client, bot):
    who = _tg(client, chat_id())
    email = add_credentials(client, who)
    remove(client, who)
    _assert_rewards(client, signup(client, email=email), False)

    for disconnect in (False, True):
        other, chat = signup(client), chat_id()
        link(client, other, chat)
        if disconnect:
            assert client.delete("/api/telegram/link", headers=other["h"]).status_code == 204
        remove(client, other)
        _assert_rewards(client, _tg(client, chat), False)


def test_referral_cannot_be_farmed_by_reregistering(client, db, bot, clock):
    inviter = signup(client)
    code = state(client, inviter)["referral_code"]
    chat = chat_id()
    bot.send(chat, f"/start ref_{code}")
    friend = _tg(client, chat)
    assert referral_of(db, friend).status == "pending"
    active_days(client, friend, clock, 2)
    assert state(client, inviter)["balance"] == 15
    email = add_credentials(client, friend)
    remove(client, friend)

    clock["days"] = 0
    bot.send(chat, f"/start ref_{code}")
    again = _tg(client, chat)
    by_email = signup(client, ref=code, email=email)
    for who in (again, by_email):
        _assert_rewards(client, who, False)
        referral = referral_of(db, who)
        assert referral is None or referral.status == "rejected"
    active_days(client, by_email, clock, 3)
    assert state(client, inviter)["balance"] == 15


def test_password_flows_keep_the_wallet(client, db, smtp, bot):
    chat = chat_id()
    who = _tg(client, chat)
    give(db, who, 7)
    assert client.get("/api/account/security", headers=who["h"]).json()["methods"] == ["telegram"]
    refused = client.post("/api/account/password/set", headers=who["h"], json={"new_password": "newpassword1"})
    assert refused.json()["code"] == "no_email"

    email = add_credentials(client, who)
    assert client.get("/api/account/security", headers=who["h"]).json()["methods"] == ["password"]
    changed = _who(
        client.post(
            "/api/account/password/change",
            headers=who["h"],
            json={"current_password": "password123", "new_password": "newpassword0"},
        )
    )
    assert client.get("/api/coins", headers=who["h"]).status_code == 401
    assert state(client, changed)["balance"] == 12

    _forgot(client, email)
    assert _reset(client, _token(smtp.sent[-1])).status_code == 200
    assert client.get("/api/coins", headers=changed["h"]).status_code == 401
    assert state(client, _who(_login(client, email, "newpassword1")))["balance"] == 12
    assert state(client, _who(client.post("/api/auth/telegram", json=init(chat))))["balance"] == 12


def test_setting_a_password_keeps_the_wallet(client, db, google_idp):
    sub, email = uuid.uuid4().hex, _email()
    who = google_user(client, google_idp, sub, email)
    give(db, who, 7)
    google_confirm(client, google_idp, who, sub, email)
    after = _who(client.post("/api/account/password/set", headers=who["h"], json={"new_password": "newpassword1"}))
    assert state(client, after)["balance"] == 12
