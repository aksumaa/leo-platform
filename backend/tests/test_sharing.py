import io
import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.models import ContentSave, LibraryInvite, LibraryReport, Thought


def account(client, name="User"):
    response = client.post(
        "/api/auth/register",
        json={"email": f"share-{uuid.uuid4().hex[:10]}@example.com", "password": "password123", "full_name": name},
    )
    assert response.status_code == 201, response.text
    body = response.json()
    return {"Authorization": f"Bearer {body['access_token']}"}, body["user"]["id"]


class World:
    def __init__(self, client):
        self.client = client
        self.word = f"zephyr{uuid.uuid4().hex[:8]}"
        self.owner, self.owner_id = account(client, "Owner")
        self.viewer, self.viewer_id = account(client, "Viewer")
        self.editor, self.editor_id = account(client, "Editor")
        self.stranger, self.stranger_id = account(client, "Stranger")
        library = client.post("/api/libraries", headers=self.owner, json={"name": f"Lib {self.word}"})
        assert library.json()["visibility"] == "private"
        self.library = library.json()["id"]
        self.collection = client.post(f"/api/libraries/{self.library}/collections", headers=self.owner, json={"name": "C"}).json()["id"]
        self.document = client.post(
            "/api/documents",
            headers=self.owner,
            files={"file": ("a.txt", io.BytesIO(f"file {self.word}".encode()), "text/plain")},
            data={"title": f"Doc {self.word}", "library_id": self.library},
        ).json()["id"]
        self.note = client.post(
            "/api/thoughts",
            headers=self.owner,
            json={
                "title": f"Note {self.word}",
                "content": f"content {self.word}",
                "library_id": self.library,
                "collection_id": self.collection,
                "document_id": self.document,
            },
        ).json()["id"]

    def invite(self, role="viewer", hours=24):
        response = self.client.post(
            f"/api/libraries/{self.library}/invites", headers=self.owner, json={"role": role, "expires_in_hours": hours}
        )
        assert response.status_code == 201, response.text
        return response.json()

    def join(self, headers, role="viewer"):
        invite = self.invite(role)
        response = self.client.post(f"/api/invites/{invite['token']}/accept", headers=headers)
        assert response.status_code == 200, response.text
        return response.json()

    def visibility(self, value):
        response = self.client.put(
            f"/api/libraries/{self.library}", headers=self.owner, json={"visibility": value, "confirm_public": True}
        )
        assert response.status_code == 200, response.text

    def reads(self, headers):
        paths = [
            f"/api/libraries/{self.library}",
            f"/api/libraries/{self.library}/contents",
            f"/api/libraries/{self.library}/collections",
            f"/api/thoughts/{self.note}",
            f"/api/thoughts?library_id={self.library}",
            f"/api/thoughts?collection_id={self.collection}",
            f"/api/documents/{self.document}",
            f"/api/documents/{self.document}/file",
            f"/api/documents?library_id={self.library}",
        ]
        return {self.client.get(path, headers=headers).status_code for path in paths}

    def search_ids(self, headers):
        return {item["id"] for item in self.client.get(f"/api/search?q={self.word}", headers=headers).json()["items"]}

    def ai_ids(self, headers, **extra):
        response = self.client.post("/api/assistant/ask", headers=headers, json={"message": self.word, **extra})
        assert response.status_code == 200, response.text
        return {source["id"] for source in response.json()["messages"][-1]["sources"]}


@pytest.fixture
def world(client):
    return World(client)


def test_private_and_unlisted_stay_owner_only(world):
    assert world.reads(world.owner) == {200}
    for visibility in ("private", "unlisted"):
        world.visibility(visibility)
        assert world.reads(world.stranger) == {404}
        assert world.search_ids(world.stranger) == set()
        assert world.ai_ids(world.stranger) == set()
        assert world.client.post(
            "/api/assistant/ask", headers=world.stranger, json={"message": world.word, "library_id": world.library}
        ).status_code == 404
        explored = world.client.get(f"/api/explore?q={world.word}", headers=world.stranger).json()
        assert explored == []


def test_selected_library_roles(world):
    c = world.client
    assert world.join(world.viewer, "viewer")["role"] == "viewer"
    assert world.join(world.editor, "editor")["role"] == "editor"
    assert c.get(f"/api/libraries/{world.library}", headers=world.owner).json()["visibility"] == "selected"

    assert world.reads(world.viewer) == {200}
    assert world.reads(world.editor) == {200}
    assert world.reads(world.stranger) == {404}
    assert c.get(f"/api/explore?q={world.word}", headers=world.stranger).json() == []

    for member in (world.viewer, world.editor):
        assert {world.note, world.document, world.library} <= world.search_ids(member)
        assert world.note in world.ai_ids(member)
        assert [item["id"] for item in c.get("/api/shared/libraries", headers=member).json()] == [world.library]
        assert world.library not in {item["id"] for item in c.get("/api/libraries", headers=member).json()}

    payload = {"title": "Added", "content": "from member", "library_id": world.library}
    assert c.post("/api/thoughts", headers=world.viewer, json=payload).status_code == 403
    assert c.post("/api/thoughts", headers=world.viewer, json={"content": "x", "collection_id": world.collection}).status_code == 403
    assert c.post("/api/thoughts/voice", headers=world.viewer, data={"content": "x", "library_id": world.library}).status_code == 403
    upload = c.post(
        "/api/documents",
        headers=world.viewer,
        files={"file": ("b.txt", io.BytesIO(b"x"), "text/plain")},
        data={"library_id": world.library},
    )
    assert upload.status_code == 403

    added = c.post("/api/thoughts", headers=world.editor, json=payload)
    assert added.status_code == 201
    added_id = added.json()["id"]
    assert added.json()["user_id"] == world.editor_id
    assert c.get(f"/api/thoughts/{added_id}", headers=world.owner).status_code == 200
    assert c.get(f"/api/thoughts/{added_id}", headers=world.viewer).status_code == 200
    assert c.get(f"/api/thoughts/{added_id}", headers=world.stranger).status_code == 404
    assert c.put(f"/api/thoughts/{added_id}", headers=world.editor, json={"content": "edited"}).status_code == 200

    for member in (world.viewer, world.editor):
        forbidden = [
            c.delete(f"/api/libraries/{world.library}", headers=member),
            c.put(f"/api/libraries/{world.library}", headers=member, json={"visibility": "public", "confirm_public": True}),
            c.get(f"/api/libraries/{world.library}/sharing", headers=member),
            c.post(f"/api/libraries/{world.library}/invites", headers=member, json={"role": "editor"}),
            c.delete(f"/api/libraries/{world.library}/members/{world.viewer_id}", headers=member),
            c.put(f"/api/libraries/{world.library}/members/{world.viewer_id}", headers=member, json={"role": "editor"}),
            c.post(f"/api/libraries/{world.library}/members/{world.viewer_id}/block", headers=member),
            c.get(f"/api/libraries/{world.library}/export", headers=member),
            c.put(f"/api/thoughts/{world.note}", headers=member, json={"content": "hacked"}),
            c.delete(f"/api/thoughts/{world.note}", headers=member),
            c.delete(f"/api/documents/{world.document}", headers=member),
            c.post(f"/api/libraries/{world.library}/collections", headers=member, json={"name": "x"}),
            c.delete(f"/api/collections/{world.collection}", headers=member),
        ]
        assert [response.status_code for response in forbidden] == [403] * len(forbidden)

    assert c.delete(f"/api/thoughts/{added_id}", headers=world.owner).status_code == 204


def test_public_library_requires_confirmation_and_login(world):
    c = world.client
    assert c.put(f"/api/libraries/{world.library}", headers=world.owner, json={"visibility": "public"}).status_code == 400
    assert c.post("/api/libraries", headers=world.owner, json={"name": "x", "visibility": "public"}).status_code == 400
    world.visibility("public")

    assert c.get("/api/explore").status_code == 401
    assert c.get(f"/api/libraries/{world.library}").status_code == 401
    assert c.get(f"/api/documents/{world.document}/file").status_code == 401

    explored = c.get(f"/api/explore?q={world.word}", headers=world.stranger).json()
    assert [item["id"] for item in explored] == [world.library]
    assert explored[0]["role"] == "reader"
    assert explored[0]["owner_name"] == "Owner"
    assert world.reads(world.stranger) == {200}
    assert c.post("/api/thoughts", headers=world.stranger, json={"content": "x", "library_id": world.library}).status_code == 403
    assert world.note in world.ai_ids(world.stranger, library_id=world.library)
    assert world.search_ids(world.stranger) == set()


def test_invites_expire_and_can_be_revoked(world, db):
    c = world.client
    invite = world.invite("editor")
    assert c.get(f"/api/invites/{invite['token']}").status_code == 401
    preview = c.get(f"/api/invites/{invite['token']}", headers=world.viewer).json()
    assert preview["role"] == "editor" and preview["current_role"] is None
    stored = db.get(LibraryInvite, uuid.UUID(invite["id"]))
    assert stored.token_hash != invite["token"]

    assert c.delete(f"/api/libraries/{world.library}/invites/{invite['id']}", headers=world.owner).status_code == 204
    assert c.post(f"/api/invites/{invite['token']}/accept", headers=world.viewer).status_code == 404

    expired = world.invite()
    row = db.get(LibraryInvite, uuid.UUID(expired["id"]))
    row.expires_at = datetime.now(UTC) - timedelta(minutes=1)
    db.commit()
    assert c.post(f"/api/invites/{expired['token']}/accept", headers=world.viewer).status_code == 404
    assert c.post("/api/invites/not-a-token/accept", headers=world.viewer).status_code == 404
    assert c.post(f"/api/libraries/{world.library}/invites", headers=world.owner, json={"role": "owner"}).status_code == 422
    assert c.post(f"/api/libraries/{world.library}/invites", headers=world.owner, json={"expires_in_hours": 0}).status_code == 422

    pending = world.invite()
    world.visibility("private")
    world.visibility("selected")
    assert c.post(f"/api/invites/{pending['token']}/accept", headers=world.viewer).status_code == 404


def test_likes_and_saves(world, db):
    c = world.client
    world.join(world.viewer)
    for kind, item in (("libraries", world.library), ("thoughts", world.note)):
        assert c.put(f"/api/{kind}/{item}/like", headers=world.stranger).status_code == 404
        assert c.put(f"/api/{kind}/{item}/save", headers=world.stranger).status_code == 404
        c.put(f"/api/{kind}/{item}/like", headers=world.viewer)
        liked = c.put(f"/api/{kind}/{item}/like", headers=world.viewer).json()
        assert liked["like_count"] == 1 and liked["liked"] is True
        assert c.get(f"/api/{kind}/{item}/reactions", headers=world.owner).json()["like_count"] == 1
        unliked = c.delete(f"/api/{kind}/{item}/like", headers=world.viewer).json()
        assert unliked["like_count"] == 0 and unliked["liked"] is False
        assert c.put(f"/api/{kind}/{item}/save", headers=world.viewer).json()["saved"] is True

    saved = c.get("/api/saved", headers=world.viewer).json()
    assert [item["id"] for item in saved["libraries"]] == [world.library]
    assert [item["id"] for item in saved["thoughts"]] == [world.note]
    assert db.query(Thought).filter(Thought.user_id == uuid.UUID(world.viewer_id)).count() == 0

    c.put(f"/api/thoughts/{world.note}", headers=world.owner, json={"content": "updated"})
    assert c.get("/api/saved", headers=world.viewer).json()["thoughts"][0]["content"] == "updated"

    assert c.delete(f"/api/libraries/{world.library}/members/{world.viewer_id}", headers=world.owner).status_code == 204
    assert c.get("/api/saved", headers=world.viewer).json() == {"libraries": [], "thoughts": []}
    assert db.query(ContentSave).filter(ContentSave.user_id == uuid.UUID(world.viewer_id)).count() == 0
    assert world.reads(world.viewer) == {404}
    assert world.search_ids(world.viewer) == set()
    assert world.ai_ids(world.viewer) == set()


def test_saved_items_follow_visibility_and_moves(world):
    c = world.client
    world.visibility("public")
    c.put(f"/api/libraries/{world.library}/save", headers=world.stranger)
    c.put(f"/api/thoughts/{world.note}/save", headers=world.stranger)
    inbox = next(item for item in c.get("/api/libraries", headers=world.owner).json() if item["kind"] == "inbox")
    c.post("/api/materials/move", headers=world.owner, json={"thought_ids": [world.note], "target_library_id": inbox["id"]})
    saved = c.get("/api/saved", headers=world.stranger).json()
    assert saved["thoughts"] == [] and len(saved["libraries"]) == 1
    world.visibility("private")
    assert c.get("/api/saved", headers=world.stranger).json() == {"libraries": [], "thoughts": []}


def test_block_and_report(world, db):
    c = world.client
    assert c.post(f"/api/libraries/{world.library}/report", headers=world.stranger, json={"reason": "spam"}).status_code == 404
    invite = world.invite()
    c.post(f"/api/invites/{invite['token']}/accept", headers=world.viewer)
    assert c.post(f"/api/libraries/{world.library}/report", headers=world.viewer, json={"reason": "spam"}).status_code == 400
    world.visibility("public")
    c.put(f"/api/libraries/{world.library}/save", headers=world.viewer)

    assert c.post(f"/api/libraries/{world.library}/report", headers=world.stranger, json={"reason": "spam"}).status_code == 201
    assert c.post(f"/api/libraries/{world.library}/report", headers=world.stranger, json={"reason": "abuse"}).status_code == 201
    assert db.query(LibraryReport).filter(LibraryReport.library_id == uuid.UUID(world.library)).count() == 1

    assert c.post(f"/api/libraries/{world.library}/members/{world.viewer_id}/block", headers=world.owner).status_code == 204
    assert world.reads(world.viewer) == {404}
    assert c.get(f"/api/explore?q={world.word}", headers=world.viewer).json() == []
    assert c.post(f"/api/invites/{invite['token']}/accept", headers=world.viewer).status_code == 404
    assert c.get("/api/saved", headers=world.viewer).json()["libraries"] == []
    state = c.get(f"/api/libraries/{world.library}/sharing", headers=world.owner).json()
    assert state["members"] == [] and state["blocked"][0]["user_id"] == world.viewer_id

    assert c.delete(f"/api/libraries/{world.library}/blocks/{world.viewer_id}", headers=world.owner).status_code == 204
    assert c.get(f"/api/libraries/{world.library}", headers=world.viewer).json()["role"] == "reader"


def test_swapped_ids_cannot_reach_other_content(world):
    c = world.client
    world.join(world.editor, "editor")
    mine = c.post("/api/libraries", headers=world.editor, json={"name": "Mine"}).json()["id"]
    my_note = c.post("/api/thoughts", headers=world.editor, json={"content": "mine", "library_id": mine}).json()["id"]
    invite = world.invite()

    assert c.delete(f"/api/libraries/{mine}/invites/{invite['id']}", headers=world.editor).status_code == 404
    assert c.delete(f"/api/libraries/{mine}/members/{world.editor_id}", headers=world.editor).status_code == 404
    assert c.post(f"/api/libraries/{mine}/members/{world.owner_id}/block", headers=world.editor).status_code == 404
    assert c.post("/api/materials/move", headers=world.editor, json={"thought_ids": [world.note], "target_library_id": mine}).status_code == 403
    assert c.post(f"/api/libraries/{mine}/materials", headers=world.editor, json={"document_ids": [world.document]}).status_code == 403
    assert c.put(f"/api/thoughts/{my_note}", headers=world.editor, json={"document_id": world.document}).status_code == 403
    assert c.post("/api/thoughts", headers=world.editor, json={"content": "x", "library_id": mine, "collection_id": world.collection}).status_code == 400

    book = c.post("/api/books", headers=world.editor, json={"title": "B"}).json()["id"]
    assert c.post(f"/api/books/{book}/materials", headers=world.editor, json={"thought_id": world.note}).status_code == 403
    assert c.post(
        "/api/graph/links",
        headers=world.editor,
        json={"source_type": "thought", "source_id": my_note, "target_type": "thought", "target_id": world.note},
    ).status_code == 404

    owner_book = c.post("/api/books", headers=world.owner, json={"title": "Private"}).json()["id"]
    assert c.get(f"/api/books/{owner_book}/export", headers=world.editor).status_code == 404
    assert c.get(f"/api/libraries/{world.library}/export", headers=world.stranger).status_code == 404
    exported = c.get(f"/api/libraries/{world.library}/export", headers=world.owner)
    assert exported.status_code == 200 and world.word in exported.text

    # A private file attached to a shared note stays private.
    private_doc = c.post(
        "/api/documents", headers=world.owner, files={"file": ("p.txt", io.BytesIO(b"secret"), "text/plain")}
    ).json()["id"]
    c.put(f"/api/thoughts/{world.note}", headers=world.owner, json={"document_id": private_doc})
    assert c.get(f"/api/thoughts/{world.note}", headers=world.editor).json()["document_id"] is None
    assert c.get(f"/api/documents/{private_doc}/file", headers=world.editor).status_code == 404

    # Other private libraries of the same owner stay hidden.
    other = c.post("/api/libraries", headers=world.owner, json={"name": f"Hidden {world.word}"}).json()["id"]
    hidden = c.post("/api/thoughts", headers=world.owner, json={"content": world.word, "library_id": other}).json()["id"]
    assert hidden not in world.search_ids(world.editor) and other not in world.search_ids(world.editor)
    assert hidden not in world.ai_ids(world.editor)


def test_history_forgets_revoked_content(world):
    c = world.client
    world.join(world.viewer)
    assert world.note in world.ai_ids(world.viewer)
    c.post("/api/dashboard/recent", headers=world.viewer, json={"href": f"/libraries/{world.library}", "title": "Lib", "kind": "library"})
    c.delete(f"/api/libraries/{world.library}/members/{world.viewer_id}", headers=world.owner)
    conversations = c.get("/api/conversations", headers=world.viewer).json()
    assert all(source["id"] != world.note for message in conversations[0]["messages"] for source in message["sources"])
    assert c.get("/api/dashboard", headers=world.viewer).json()["recent_views"] == []


def test_inbox_is_not_shareable(world):
    c = world.client
    inbox = next(item for item in c.get("/api/libraries", headers=world.owner).json() if item["kind"] == "inbox")
    assert c.post(f"/api/libraries/{inbox['id']}/invites", headers=world.owner, json={}).status_code == 400
    assert c.put(f"/api/libraries/{inbox['id']}", headers=world.owner, json={"visibility": "selected"}).status_code == 400
