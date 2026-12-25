def test_thought_library_book_journey(client, auth_headers):
    libraries = client.get("/api/libraries", headers=auth_headers)
    assert libraries.status_code == 200
    inbox = next(item for item in libraries.json() if item["kind"] == "inbox")

    thought = client.post(
        "/api/thoughts",
        headers=auth_headers,
        json={
            "title": "Quiet capture",
            "content": "A private thought about learning.",
            "content_type": "thought",
            "library_id": inbox["id"],
            "tags": ["learning", "private"],
        },
    )
    assert thought.status_code == 201, thought.text
    thought_id = thought.json()["id"]
    assert "learning" in thought.json()["tags"]

    listed = client.get("/api/thoughts?q=private&tag=learning", headers=auth_headers)
    assert listed.status_code == 200
    assert listed.json()["total"] >= 1

    library = client.post(
        "/api/libraries",
        headers=auth_headers,
        json={"name": "IELTS", "description": "Study notes", "color": "#1e4d8c"},
    )
    assert library.status_code == 201
    library_id = library.json()["id"]

    collection = client.post(
        f"/api/libraries/{library_id}/collections",
        headers=auth_headers,
        json={"name": "Writing", "description": "Task 2"},
    )
    assert collection.status_code == 201

    moved = client.post(
        "/api/materials/move",
        headers=auth_headers,
        json={"thought_ids": [thought_id], "target_library_id": library_id, "target_collection_id": collection.json()["id"]},
    )
    assert moved.status_code == 200

    fetched = client.get(f"/api/thoughts/{thought_id}", headers=auth_headers)
    assert fetched.json()["library_id"] == library_id

    book = client.post(
        "/api/books",
        headers=auth_headers,
        json={"title": "Study journal", "description": "From notes"},
    )
    assert book.status_code == 201
    book_id = book.json()["id"]

    chapter = client.post(
        f"/api/books/{book_id}/chapters",
        headers=auth_headers,
        json={"title": "Opening", "content": "Draft"},
    )
    assert chapter.status_code == 201
    chapter_id = chapter.json()["id"]

    second = client.post(
        f"/api/books/{book_id}/chapters",
        headers=auth_headers,
        json={"title": "Notes", "content": ""},
    )
    assert second.status_code == 201

    autosave = client.put(
        f"/api/books/{book_id}/chapters/{chapter_id}/autosave",
        headers=auth_headers,
        json={"content": "Autosaved chapter"},
    )
    assert autosave.status_code == 200
    assert autosave.json()["content"] == "Autosaved chapter"

    reorder = client.post(
        f"/api/books/{book_id}/chapters/reorder",
        headers=auth_headers,
        json={"chapter_ids": [second.json()["id"], chapter_id]},
    )
    assert reorder.status_code == 200
    assert reorder.json()[0]["id"] == second.json()["id"]

    attached = client.post(
        f"/api/books/{book_id}/materials",
        headers=auth_headers,
        json={"thought_id": thought_id},
    )
    assert attached.status_code == 201

    book_detail = client.get(f"/api/books/{book_id}", headers=auth_headers)
    assert book_detail.status_code == 200
    assert len(book_detail.json()["chapters"]) == 2
    assert book_detail.json()["materials"][0]["thought_id"] == thought_id


def test_user_isolation(client, auth_headers):
    thought = client.post(
        "/api/thoughts",
        headers=auth_headers,
        json={"title": "Mine", "content": "secret"},
    )
    other = client.post(
        "/api/auth/register",
        json={"email": "other@example.com", "password": "password123", "full_name": "Other"},
    )
    other_headers = {"Authorization": f"Bearer {other.json()['access_token']}"}
    hidden = client.get(f"/api/thoughts/{thought.json()['id']}", headers=other_headers)
    assert hidden.status_code == 404
