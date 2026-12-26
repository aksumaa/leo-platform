def test_register_login_me_refresh_logout(client):
    register = client.post(
        "/api/auth/register",
        json={"email": "user@example.com", "password": "password123", "full_name": "Test User"},
    )
    assert register.status_code == 201
    body = register.json()
    assert body["user"]["email"] == "user@example.com"
    assert "password" not in body["user"]

    duplicate = client.post(
        "/api/auth/register",
        json={"email": "user@example.com", "password": "password123", "full_name": "Test User"},
    )
    assert duplicate.status_code == 409

    bad = client.post("/api/auth/login", json={"email": "user@example.com", "password": "wrong-password"})
    assert bad.status_code == 401

    login = client.post("/api/auth/login", json={"email": "user@example.com", "password": "password123"})
    assert login.status_code == 200
    tokens = login.json()

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"})
    assert me.status_code == 200
    assert me.json()["full_name"] == "Test User"

    refreshed = client.post("/api/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert refreshed.status_code == 200
    new_tokens = refreshed.json()

    logout = client.post(
        "/api/auth/logout",
        json={"refresh_token": new_tokens["refresh_token"]},
        headers={"Authorization": f"Bearer {new_tokens['access_token']}"},
    )
    assert logout.status_code == 204

    reused = client.post("/api/auth/refresh", json={"refresh_token": new_tokens["refresh_token"]})
    assert reused.status_code == 401


def test_protected_route_requires_auth(client):
    response = client.get("/api/thoughts")
    assert response.status_code == 401
    dashboard = client.get("/api/dashboard")
    assert dashboard.status_code == 401


def test_onboarding_and_dashboard_preferences(client):
    register = client.post(
        "/api/auth/register",
        json={"email": "onboard@example.com", "password": "password123", "full_name": "New User"},
    )
    assert register.status_code == 201
    body = register.json()["user"]
    assert body["onboarding_complete"] is False
    assert body["display_name"] == "New User"
    headers = {"Authorization": f"Bearer {register.json()['access_token']}"}

    saved = client.patch(
        "/api/auth/me",
        json={
            "onboarding_step": 3,
            "onboarding_preferences": {"uses": ["books", "ielts"]},
            "preferred_language": "ru",
            "theme": "dark",
        },
        headers=headers,
    )
    assert saved.status_code == 200
    assert saved.json()["onboarding_step"] == 3
    assert saved.json()["preferred_language"] == "ru"

    done = client.post(
        "/api/auth/onboarding/complete",
        json={"preferred_language": "ru", "theme": "dark", "libraries": ["Personal Thoughts"], "onboarding_preferences": {"uses": ["books"]}},
        headers=headers,
    )
    assert done.status_code == 200
    assert done.json()["onboarding_complete"] is True

    dashboard = client.get("/api/dashboard", headers=headers)
    assert dashboard.status_code == 200
    updated = client.patch(
        "/api/dashboard",
        json={"visible_widgets": ["welcome", "capture", "recent"], "layout_preferences": {"density": "compact"}},
        headers=headers,
    )
    assert updated.status_code == 200
    assert updated.json()["visible_widgets"] == ["welcome", "capture", "recent"]

    recent = client.post(
        "/api/dashboard/recent",
        json={"href": "/thoughts/demo", "title": "Morning thought", "kind": "thought"},
        headers=headers,
    )
    assert recent.status_code == 200
    assert recent.json()["recent_views"][0]["title"] == "Morning thought"

    forgot = client.post("/api/auth/forgot-password", json={"email": "onboard@example.com"})
    assert forgot.status_code == 200
    assert "reset_token" not in forgot.json()


def test_forgot_password_reset_token_only_when_explicitly_enabled(client, monkeypatch):
    monkeypatch.setenv("EXPOSE_RESET_TOKEN_LOCALLY", "true")
    from app.core.config import get_settings

    get_settings.cache_clear()

    register = client.post(
        "/api/auth/register",
        json={"email": "reset@example.com", "password": "password123", "full_name": "Reset User"},
    )
    assert register.status_code == 201

    forgot = client.post("/api/auth/forgot-password", json={"email": "reset@example.com"})
    assert forgot.status_code == 200
    body = forgot.json()
    assert "reset_token" in body
    assert body["reset_path"].startswith("/reset-password?token=")

    get_settings.cache_clear()


def test_forgot_password_never_exposes_token_on_vercel(client, monkeypatch):
    monkeypatch.setenv("EXPOSE_RESET_TOKEN_LOCALLY", "true")
    monkeypatch.setenv("VERCEL", "1")
    from app.core.config import get_settings

    get_settings.cache_clear()

    register = client.post(
        "/api/auth/register",
        json={"email": "hosted@example.com", "password": "password123", "full_name": "Hosted User"},
    )
    assert register.status_code == 201

    forgot = client.post("/api/auth/forgot-password", json={"email": "hosted@example.com"})
    assert forgot.status_code == 200
    assert "reset_token" not in forgot.json()

    monkeypatch.delenv("VERCEL", raising=False)
    get_settings.cache_clear()
