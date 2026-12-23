import hashlib
import io
import re

import pytest

from app.extensions import db
from app.models.document import Document, DocumentEvent
from app.services import attachment_service
from tests.conftest import login


@pytest.fixture
def upload_dir(app, tmp_path):
    app.config["UPLOAD_FOLDER"] = str(tmp_path / "uploads")
    return tmp_path / "uploads"


@pytest.fixture
def upload(client, make_user, make_document, clock, upload_dir):
    doc = make_document(make_user("jan.kowalski", roles=("Author",)))
    headers = {"X-CSRF-Token": login(client).get_json()["csrfToken"]}

    def send(name="../../etc/Faktura 1.PDF", content=b"%PDF-1.4 test"):
        data = {"file": (io.BytesIO(content), name)} if name else {}
        return client.post(
            f"/api/documents/{doc.id}/attachments", data=data, content_type="multipart/form-data", headers=headers
        )

    send.document = doc
    return send


def test_file_is_stored_under_a_random_name(upload, upload_dir):
    response = upload()

    assert response.status_code == 201
    (stored,) = upload_dir.iterdir()
    assert re.fullmatch(r"[0-9a-f-]{36}\.pdf", stored.name)
    version = db.session.get(Document, upload.document.id).attachments[0].versions[0]
    assert version.storage_key == stored.name  # relative to UPLOAD_FOLDER
    assert version.sha256 == hashlib.sha256(b"%PDF-1.4 test").hexdigest()
    (attachment,) = response.get_json()["attachments"]
    assert attachment["fileName"] == "etc_Faktura_1.PDF" and attachment["uploadedBy"] == "Jan Kowalski"
    assert (attachment["version"], attachment["sizeBytes"], attachment["mimeType"]) == (1, 13, "application/pdf")
    assert db.session.query(DocumentEvent).one().action == "attachment.added"


def test_several_files_keep_order_and_raise_the_version(upload):
    versions = [upload(name).get_json()["rowVersion"] for name in ("a.pdf", "b.png")]

    names = [item["fileName"] for item in upload("c.jpg").get_json()["attachments"]]
    assert names == ["a.pdf", "b.png", "c.jpg"]
    assert versions == [2, 3]


@pytest.mark.parametrize("name", ["script.sh", None])
def test_wrong_or_missing_file(upload, upload_dir, name):
    response = upload(name)

    assert response.status_code == 422
    assert response.get_json()["error"]["details"][0]["field"] == "file"
    assert not upload_dir.exists()


def test_file_is_removed_when_the_database_write_fails(upload, upload_dir, monkeypatch):
    monkeypatch.setattr(db.session, "commit", lambda: (_ for _ in ()).throw(RuntimeError("db down")))

    assert upload().status_code == 500
    assert list(upload_dir.iterdir()) == []


def test_number_of_files_is_limited(upload, monkeypatch):
    monkeypatch.setattr(attachment_service, "MAX_ATTACHMENTS", 1)

    assert [upload().status_code, upload().status_code] == [201, 409]
