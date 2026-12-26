import io
import uuid


def _register(client, name="Product User"):
    email = f"user-{uuid.uuid4().hex[:8]}@example.com"
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": "password123", "full_name": name},
    )
    assert response.status_code == 201, response.text
    token = response.json()["access_token"]
    return email, {"Authorization": f"Bearer {token}"}


def test_assistant_retrieves_only_own_thought(client):
    _, owner = _register(client, "Owner")
    _, other = _register(client, "Other")
    created = client.post(
        "/api/thoughts",
        headers=owner,
        json={"title": "River memory", "content": "The river walk belongs in Memories.", "content_type": "memory"},
    )
    assert created.status_code == 201, created.text

    asked = client.post("/api/assistant/ask", headers=owner, json={"message": "river walk"})
    assert asked.status_code == 200, asked.text
    assistant = asked.json()["messages"][-1]
    assert assistant["role"] == "assistant"
    assert assistant["kind"] in {"retrieved", "generated"}
    assert any(source["title"] == "River memory" for source in assistant["sources"])

    hidden = client.post("/api/assistant/ask", headers=other, json={"message": "river walk"})
    assert hidden.status_code == 200
    other_sources = hidden.json()["messages"][-1]["sources"]
    assert all(source["title"] != "River memory" for source in other_sources)


def test_search_outline_export_and_reset(client, monkeypatch):
    monkeypatch.setenv("EXPOSE_RESET_TOKEN_LOCALLY", "true")
    from app.core.config import get_settings

    get_settings.cache_clear()

    email, headers = _register(client)
    thought = client.post(
        "/api/thoughts",
        headers=headers,
        json={"title": "Quiet study", "content": "IELTS writing needs a clear thesis.", "tags": ["ielts"]},
    )
    thought_id = thought.json()["id"]

    upload = client.post(
        "/api/documents",
        headers=headers,
        files={"file": ("note.txt", io.BytesIO(b"A saved document about libraries."), "text/plain")},
        data={"title": "Library note"},
    )
    assert upload.status_code == 201, upload.text

    library = client.post("/api/libraries", headers=headers, json={"name": "IELTS", "icon": "book", "visibility": "private"})
    assert library.status_code == 201
    moved = client.post(
        "/api/materials/move",
        headers=headers,
        json={"thought_ids": [thought_id], "document_ids": [], "target_library_id": library.json()["id"]},
    )
    assert moved.status_code == 200

    search = client.get("/api/search?q=thesis&mode=hybrid", headers=headers)
    assert search.status_code == 200
    assert any(item["title"] == "Quiet study" for item in search.json()["items"])

    book = client.post("/api/books", headers=headers, json={"title": "Study Journal"})
    book_id = book.json()["id"]
    attached = client.post(f"/api/books/{book_id}/materials", headers=headers, json={"thought_id": thought_id})
    assert attached.status_code == 201, attached.text
    outline = client.post(f"/api/books/{book_id}/outline", headers=headers)
    assert outline.status_code == 200
    assert outline.json()["chapters"]

    chapter = client.post(f"/api/books/{book_id}/chapters", headers=headers, json={"title": "Opening", "content": "First draft"})
    chapter_id = chapter.json()["id"]
    saved = client.put(
        f"/api/books/{book_id}/chapters/{chapter_id}",
        headers=headers,
        json={"content": "Second draft"},
    )
    assert saved.status_code == 200
    versions = client.get(f"/api/books/{book_id}/chapters/{chapter_id}/versions", headers=headers)
    assert versions.status_code == 200
    assert versions.json()["items"]

    pdf = client.get(f"/api/books/{book_id}/export?format=pdf", headers=headers)
    docx = client.get(f"/api/books/{book_id}/export?format=docx", headers=headers)
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    assert docx.status_code == 200 and docx.content[:2] == b"PK"

    goal = client.post("/api/learning-items", headers=headers, json={"title": "Review 10 words", "category": "goal"})
    assert goal.status_code == 201

    forgot = client.post("/api/auth/forgot-password", json={"email": email})
    assert forgot.status_code == 200
    token = forgot.json().get("reset_token")
    assert token
    reset = client.post("/api/auth/reset-password", json={"token": token, "password": "newpass123"})
    assert reset.status_code == 200
    login = client.post("/api/auth/login", json={"email": email, "password": "newpass123"})
    assert login.status_code == 200
    again = client.get("/api/thoughts", headers={"Authorization": f"Bearer {login.json()['access_token']}"})
    assert any(item["id"] == thought_id for item in again.json()["items"])


def test_other_user_cannot_export_book(client):
    _, owner = _register(client)
    _, other = _register(client)
    book = client.post("/api/books", headers=owner, json={"title": "Private book"})
    blocked = client.get(f"/api/books/{book.json()['id']}/export?format=pdf", headers=other)
    assert blocked.status_code == 404
