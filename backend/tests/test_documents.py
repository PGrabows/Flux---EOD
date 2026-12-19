import io
import re

import pytest

from app.extensions import db
from app.models.document import Document
from app.models.user import User
from tests.conftest import login


@pytest.fixture
def upload_dir(app, tmp_path):
    app.config["UPLOAD_FOLDER"] = str(tmp_path / "uploads")
    return tmp_path / "uploads"


@pytest.fixture
def csrf(client, make_user, clock):
    make_user("jan.kowalski", roles=("Author",))
    return {"X-CSRF-Token": login(client).get_json()["csrfToken"]}


def _upload(client, csrf, name="../../etc/Faktura 1.PDF"):
    return client.post(
        "/api/documents/",
        data={"file": (io.BytesIO(b"%PDF-1.4 test"), name)},
        content_type="multipart/form-data",
        headers=csrf,
    )


def test_upload_stores_file_under_random_name_and_current_user(client, csrf, upload_dir):
    response = _upload(client, csrf)

    assert response.status_code == 201
    body = response.get_json()
    files = list(upload_dir.iterdir())
    assert len(files) == 1
    assert re.fullmatch(r"[0-9a-f-]{36}\.pdf", files[0].name)
    doc = db.session.get(Document, body["id"])
    assert doc.storage_path == str(files[0])
    assert doc.filename == "etc_Faktura_1.PDF"


def test_uploaded_by_is_the_logged_in_user(client, csrf, upload_dir):
    body = _upload(client, csrf).get_json()

    user = db.session.scalar(db.select(User).where(User.username == "jan.kowalski"))
    assert body["uploaded_by"] == user.id


def test_rejected_file_type_and_missing_file(client, csrf, upload_dir):
    bad = _upload(client, csrf, name="script.sh")
    missing = client.post("/api/documents/", data={}, content_type="multipart/form-data", headers=csrf)

    for response in (bad, missing):
        assert response.status_code == 422
        assert response.get_json()["error"]["details"][0]["field"] == "file"
    assert not upload_dir.exists() or not list(upload_dir.iterdir())


def test_file_is_removed_when_insert_fails(client, csrf, upload_dir, monkeypatch):
    def failing_commit():
        raise RuntimeError("db down")

    monkeypatch.setattr(db.session, "commit", failing_commit)

    response = _upload(client, csrf)

    assert response.status_code == 500
    assert list(upload_dir.iterdir()) == []


def test_update_allows_only_metadata_fields(client, csrf, upload_dir):
    doc_id = _upload(client, csrf).get_json()["id"]
    original_path = db.session.get(Document, doc_id).storage_path

    rejected = client.put(
        f"/api/documents/{doc_id}", json={"storage_path": "/etc/passwd", "uploaded_by": "x"}, headers=csrf
    )
    accepted = client.put(
        f"/api/documents/{doc_id}",
        json={"document_number": "FV/1/2026", "document_date": "2026-12-01", "amount": 12.5},
        headers=csrf,
    )

    assert rejected.status_code == 422
    assert {d["field"] for d in rejected.get_json()["error"]["details"]} == {"storage_path", "uploaded_by"}
    assert accepted.status_code == 200
    assert accepted.get_json()["document_date"] == "2026-12-01"
    doc = db.session.get(Document, doc_id)
    assert doc.storage_path == original_path and doc.document_number == "FV/1/2026"


def test_update_unknown_document_is_404(client, csrf):
    response = client.put("/api/documents/nope", json={"seller": "X"}, headers=csrf)

    assert response.status_code == 404 and response.get_json()["error"]["code"] == "not_found"
