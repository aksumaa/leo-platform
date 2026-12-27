import pytest


def _libraries(client, headers):
    return {item["name"]: item for item in client.get("/api/libraries", headers=headers).json()}


def test_purpose_defaults_to_both(client, auth_headers):
    assert client.get("/api/auth/me", headers=auth_headers).json()["purpose"] == "both"
    client.post("/api/auth/onboarding/complete", headers=auth_headers, json={"libraries": []})
    assert client.get("/api/auth/me", headers=auth_headers).json()["purpose"] == "both"


@pytest.mark.parametrize(
    ("purpose", "expected"),
    [
        ("memories", {"Memories": "personal"}),
        ("study", {"Study group": "learning"}),
        ("both", {"Memories": "personal", "Study group": "learning"}),
    ],
)
def test_onboarding_purpose_creates_private_libraries(client, auth_headers, purpose, expected):
    response = client.post(
        "/api/auth/onboarding/complete",
        headers=auth_headers,
        json={"purpose": purpose, "libraries": ["Personal Thoughts", "Memories"] if purpose == "both" else ["Personal Thoughts"]},
    )
    assert response.status_code == 200, response.text
    assert response.json()["purpose"] == purpose
    libraries = _libraries(client, auth_headers)
    assert set(libraries) == {"Inbox", "Personal Thoughts", *expected}
    for name, kind in expected.items():
        assert libraries[name]["visibility"] == "private"
        assert libraries[name]["kind"] == kind
    assert client.get("/api/auth/me", headers=auth_headers).json()["purpose"] == purpose


def test_changing_purpose_keeps_data_and_sharing(client, auth_headers):
    client.post("/api/auth/onboarding/complete", headers=auth_headers, json={"purpose": "study"})
    study = _libraries(client, auth_headers)["Study group"]
    client.post(f"/api/libraries/{study['id']}/invites", headers=auth_headers, json={"role": "viewer"})
    note = client.post("/api/thoughts", headers=auth_headers, json={"content": "keep me", "library_id": study["id"]}).json()
    before = {name: (item["id"], item["visibility"]) for name, item in _libraries(client, auth_headers).items()}

    for purpose in ("memories", "both", "study"):
        changed = client.patch("/api/auth/me", headers=auth_headers, json={"purpose": purpose})
        assert changed.json()["purpose"] == purpose
        assert {name: (item["id"], item["visibility"]) for name, item in _libraries(client, auth_headers).items()} == before
        assert client.get(f"/api/thoughts/{note['id']}", headers=auth_headers).json()["library_id"] == study["id"]

    client.post("/api/auth/onboarding/complete", headers=auth_headers, json={"purpose": "memories"})
    assert {name: (item["id"], item["visibility"]) for name, item in _libraries(client, auth_headers).items()} == before
    assert client.patch("/api/auth/me", headers=auth_headers, json={"purpose": "work"}).status_code == 422
    assert client.patch("/api/auth/me", headers=auth_headers, json={"purpose": None}).json()["purpose"] == "memories"
