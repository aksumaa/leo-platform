import logging

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.api import auth
from app.main import app
from app.models import AdminAuditLog
from app.services import monitoring
from tests.test_admin import admin, configured  # noqa: F401


@pytest.fixture(autouse=True)
def clean(db):
    db.execute(text("DELETE FROM rate_limit_events"))
    db.query(AdminAuditLog).delete()
    db.commit()


def stored(db):
    db.expire_all()
    return [row.detail for row in db.query(AdminAuditLog).filter(AdminAuditLog.action.in_(monitoring.ACTIONS.values()))]


def test_server_errors_keep_location_but_no_content(client, auth_headers, db, monkeypatch):
    def boom(_user):
        raise ValueError("private note text")

    monkeypatch.setattr(auth, "user_out", boom)
    response = TestClient(app, raise_server_exceptions=False).get("/api/auth/me?q=secret", headers=auth_headers)
    assert response.status_code == 500
    [detail] = stored(db)
    assert detail.startswith("ValueError GET ") and "/auth/me" in detail and "api/auth.py:" in detail
    assert "private" not in detail and "secret" not in detail


def test_handled_errors_are_kept(db):
    logging.getLogger("leo.telegram").error("Telegram update failed: %s", "KeyError")
    logging.getLogger("leo.account").error("Password reset email failed: %s", "someone@example.com refused")
    assert sorted(stored(db)) == ["leo.account: Password reset email failed", "leo.telegram: Telegram update failed KeyError"]


def test_client_errors_are_sanitized_and_capped(client, db):
    body = {"kind": "TypeError", "page": "knowledge", "frame": "abc.js:1:20"}
    assert client.post("/api/client-errors", json=body).status_code == 204
    assert client.post("/api/client-errors", json={"kind": "my secret", "page": "my secret"}).status_code == 204
    assert client.post("/api/client-errors", json={**body, "frame": "free text"}).status_code == 422
    assert sorted(stored(db)) == ["Error /other", "TypeError /knowledge abc.js:1:20"]
    for _ in range(12):
        client.post("/api/client-errors", json=body)
    assert len(stored(db)) == 10


def test_admin_sees_grouped_errors_apart_from_audit(client, admin, monkeypatch):  # noqa: F811
    monkeypatch.setattr(monitoring, "PER_HOUR", 2)
    for _ in range(3):
        monitoring.record("server", "KeyError GET /x")
    body = client.get("/api/admin/errors", headers=admin).json()
    assert body["last_day"] == body["last_week"] == 2
    assert body["items"][0]["count"] == 2 and body["items"][0]["source"] == "server"
    assert all(not item["action"].startswith("error_") for item in client.get("/api/admin/audit", headers=admin).json()["items"])


def test_monitoring_failure_is_silent(monkeypatch):
    monkeypatch.setattr(monitoring, "engine", object())
    monitoring.record("server", "x")


def test_ready(client):
    assert client.get("/api/health/ready").json() == {"status": "ok", "database": True}
