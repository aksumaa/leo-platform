import uuid

from app.api import search
from app.models import Thought
from app.services.embeddings import DIM


def _note(client, headers, title, content):
    response = client.post("/api/thoughts", headers=headers, json={"title": title, "content": content})
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _find(client, headers, q, mode="hybrid"):
    response = client.get("/api/search", headers=headers, params={"q": q, "mode": mode, "types": "thought"})
    assert response.status_code == 200, response.text
    return [item["id"] for item in response.json()["items"]]


def test_search_drops_unrelated_notes(client, auth_headers):
    body = _note(client, auth_headers, "Diary", "Worked on the thesis today")
    title = _note(client, auth_headers, "Thesis plan", "Chapters")
    _note(client, auth_headers, "Groceries", "Buy apples")
    for mode in ("hybrid", "semantic"):
        assert _find(client, auth_headers, "xqzvbnm", mode) == []
        assert _find(client, auth_headers, "thesis", mode) == [title, body]
        assert _find(client, auth_headers, "plan thesis", mode)[0] == title
    assert _find(client, auth_headers, "%") == []
    assert _find(client, auth_headers, "   ") == []


def test_semantic_search_uses_threshold(client, auth_headers, db, monkeypatch):
    def vector(x, y):
        return [x, y] + [0.0] * (DIM - 2)

    near = _note(client, auth_headers, "One", "alpha")
    far = _note(client, auth_headers, "Two", "beta")
    for note_id, value in ((near, vector(1.0, 0.1)), (far, vector(0.1, 1.0))):
        row = db.get(Thought, uuid.UUID(note_id))
        row.embedding, row.embedding_kind = value, "provider"
    db.commit()
    monkeypatch.setattr(search, "embed_text", lambda _text: (vector(1.0, 0.0), "provider"))
    assert _find(client, auth_headers, "gamma") == [near]
