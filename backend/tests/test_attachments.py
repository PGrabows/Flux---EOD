"""Files of documents: storing, versions, deleting, preview, download, storage check."""

import errno
import hashlib
import io
import json
import os
import re
import time

import pytest
from sqlalchemy import select

from app.errors import NotFoundError
from app.extensions import db
from app.models.document import Document, DocumentStatus, DocumentVersion
from app.models.user import User
from app.models.workflow import AuditLog
from app.services import attachment_service, storage_service
from app.utils.file_names import clean_file_name
from tests.conftest import login

PDF = b"%PDF-1.4 test"
PNG = b"\x89PNG\r\n\x1a\n test"
JPEG = b"\xff\xd8\xff\xe0 test"
MB = 1024 * 1024


@pytest.fixture
def upload_dir(app, tmp_path):
    app.config["UPLOAD_FOLDER"] = str(tmp_path / "uploads")
    return tmp_path / "uploads"


@pytest.fixture
def owner(make_user, clock):
    return make_user("jan.kowalski", roles=("Author",))


@pytest.fixture
def document(owner, make_document):
    return make_document(owner)


class Api:
    def __init__(self, app, username, document_id):
        self.client = app.test_client()
        self.base = f"/api/documents/{document_id}"
        self.headers = {"X-CSRF-Token": login(self.client, username).get_json()["csrfToken"]}

    def upload(self, name="Faktura.pdf", content=PDF, mime=None, path="/attachments", count=1):
        parts = [(io.BytesIO(content), name, *([mime] if mime else [])) for _ in range(count)]
        return self.client.post(
            self.base + path, data={"file": parts}, content_type="multipart/form-data", headers=self.headers
        )

    def replace(self, attachment_id, *args, **kwargs):
        return self.upload(*args, path=f"/attachments/{attachment_id}/versions", **kwargs)

    def delete(self, attachment_id):
        return self.client.delete(f"{self.base}/attachments/{attachment_id}", headers=self.headers)

    def get(self, path="", **kwargs):
        return self.client.get(self.base + path, **kwargs)


@pytest.fixture
def api(app, document, upload_dir):
    return Api(app, "jan.kowalski", document.id)


def _files(upload_dir):
    return [path for path in upload_dir.rglob("*") if path.is_file()]


def _only_attachment(response):
    assert response.status_code == 201, response.get_json()
    (attachment,) = response.get_json()["attachments"]
    return attachment


# --- Upload and validation ----------------------------------------------------------------------


def test_file_is_stored_privately_under_a_random_name(api, upload_dir):
    attachment = _only_attachment(api.upload("../../etc/Żółta łódź – umowa.PDF"))

    (stored,) = _files(upload_dir)
    key = stored.relative_to(upload_dir).as_posix()
    assert re.fullmatch(r"([0-9a-f]{2})/\1[0-9a-f-]{34}\.pdf", key)
    assert stored.read_bytes() == PDF and stored.stat().st_mode & 0o777 == 0o600
    version = db.session.scalar(select(DocumentVersion))
    assert (version.storage_key, version.sha256) == (key, hashlib.sha256(PDF).hexdigest())
    assert attachment["fileName"] == "Żółta łódź – umowa.PDF" and attachment["uploadedBy"] == "Jan Kowalski"
    assert (attachment["version"], attachment["sizeBytes"], attachment["mimeType"]) == (1, 13, "application/pdf")


@pytest.mark.parametrize(
    "name, content, mime, stored_mime",
    [("a.png", PNG, "image/png", "image/png"), ("a.JPEG", JPEG, "image/jpeg", "image/jpeg"),
     ("a.jpg", JPEG, "application/octet-stream", "image/jpeg")],
)
def test_allowed_types(api, name, content, mime, stored_mime):
    assert _only_attachment(api.upload(name, content, mime))["mimeType"] == stored_mime


@pytest.mark.parametrize(
    "name, content, mime",
    [("script.sh", b"#!/bin/sh", None), ("x.pdf", b"#!/bin/sh", "application/pdf"), ("x.pdf", PNG, None),
     ("x.png", b"<script>alert(1)</script>", "image/png"), ("x.pdf", PDF, "text/html"), ("x.svg", b"<svg/>", None),
     ("x.pdf", b"", None), ("x.pdf", b" " + PDF, None), ("pdf", PDF, None), (".pdf", PDF, None),
     ("x.pdf\u202e.exe", PDF, None)],
)
def test_rejected_files_leave_nothing_behind(api, upload_dir, name, content, mime):
    response = api.upload(name, content, mime)

    assert response.status_code == 422
    assert [detail["field"] for detail in response.get_json()["error"]["details"]] == ["file"]
    assert _files(upload_dir) == []
    assert api.get().get_json()["rowVersion"] == 1


@pytest.mark.parametrize("count", [0, 2])
def test_exactly_one_file_per_request(api, count):
    assert api.upload(count=count).status_code == 422


def test_size_limit_is_per_file(api, upload_dir):
    exact = api.upload(content=PDF.ljust(16 * MB, b"x"))
    assert _only_attachment(exact)["sizeBytes"] == 16 * MB

    for size in (16 * MB + 1, 17 * MB):  # refused by the service and by MAX_CONTENT_LENGTH
        response = api.upload(content=PDF.ljust(size, b"x"))
        assert (response.status_code, response.get_json()["error"]["code"]) == (413, "request_entity_too_large")
    assert len(_files(upload_dir)) == 1


def test_uploads_stop_when_the_disk_is_nearly_full(app, api, upload_dir):
    app.config["STORAGE_MIN_FREE_MB"] = 10**9

    response = api.upload()

    assert (response.status_code, response.get_json()["error"]["code"]) == (507, "insufficient_storage")
    assert _files(upload_dir) == []


def test_full_disk_during_writing_is_507(api, upload_dir, monkeypatch):
    def no_space(descriptor):
        raise OSError(errno.ENOSPC, "No space left on device")

    monkeypatch.setattr(os, "fsync", no_space)

    assert api.upload().status_code == 507
    assert _files(upload_dir) == []


def test_file_is_removed_when_the_database_write_fails(api, upload_dir, monkeypatch):
    monkeypatch.setattr(db.session, "commit", lambda: (_ for _ in ()).throw(RuntimeError("db down")))

    assert api.upload().status_code == 500
    assert _files(upload_dir) == []


def test_document_changed_during_upload_is_409(api, upload_dir, monkeypatch):
    real = storage_service.save

    def changed_meanwhile(*args):
        with db.engine.begin() as other:
            other.execute(db.update(Document.__table__).values(row_version=99))
        return real(*args)

    monkeypatch.setattr(storage_service, "save", changed_meanwhile)
    response = api.upload()

    assert (response.status_code, response.get_json()["error"]["code"]) == (409, "stale_version")
    assert _files(upload_dir) == []


def test_number_of_files_is_limited(api, monkeypatch):
    monkeypatch.setattr(attachment_service, "MAX_ATTACHMENTS", 1)
    first = _only_attachment(api.upload())

    assert api.upload().status_code == 409
    assert api.replace(first["id"]).status_code == 201
    api.delete(first["id"])
    assert api.upload().status_code == 201


@pytest.mark.parametrize(
    "name, cleaned",
    [("C:\\Users\\Jan\\skan.pdf", "skan.pdf"), ("Z\u0307o\u0301łw.pdf", "Żółw.pdf"), ("a\u202efdp\n.\x00pdf", "afdp.pdf"),
     ("x" * 300 + ".pdf", "x" * 251 + ".pdf"), ("\U0001f110" * 300 + ".pdf", "\U0001f110" * 62 + ".pdf"), ("a\u3164b.pdf", "ab.pdf"), ("..", ""), ("umowa.pdf. ", "umowa.pdf")],
)
def test_clean_file_name(name, cleaned):
    assert clean_file_name(name) == cleaned


def test_old_versions_and_deleted_files_count_towards_the_limit(api, monkeypatch):
    monkeypatch.setattr(attachment_service, "MAX_STORED_FILES", 2)
    first = _only_attachment(api.upload())
    assert api.replace(first["id"]).status_code == 201
    assert api.replace(first["id"]).status_code == 409
    api.delete(first["id"])
    assert api.upload().status_code == 409


def test_daily_upload_limit_per_user(app, api, clock):
    app.config["UPLOAD_DAILY_LIMIT_MB"] = 1
    assert api.upload(content=PDF.ljust(MB, b"x")).status_code == 201

    response = api.upload()
    assert (response.status_code, response.get_json()["error"]["code"]) == (429, "upload_limit_reached")

    clock.advance(minutes=24 * 60 + 1)
    assert Api(app, "jan.kowalski", api.base.rsplit("/", 1)[1]).upload().status_code == 201


def test_files_are_not_read_before_the_access_check(app, document, make_user):
    make_user("obcy.autor", roles=("Author",))
    stranger = db.session.scalar(select(User).where(User.username == "obcy.autor"))

    with pytest.raises(NotFoundError):
        attachment_service.add_attachment(stranger, document.id, lambda: pytest.fail("the body was read"))


def test_audit_log_has_only_saved_entries(api, monkeypatch, caplog):
    caplog.set_level("INFO", logger="fluxis.audit")
    with monkeypatch.context() as patch:
        patch.setattr(db.session, "commit", lambda: (_ for _ in ()).throw(RuntimeError("db down")))
        assert api.upload().status_code == 500
    assert "document.attachment.added" not in caplog.text

    api.upload()
    assert caplog.text.count("document.attachment.added") == 1


# --- Versions, delete, history ------------------------------------------------------------------


def test_replacing_keeps_the_previous_file(api, upload_dir):
    first = _only_attachment(api.upload("umowa.pdf"))
    response = api.replace(first["id"], "skan.png", PNG)

    replaced = _only_attachment(response)
    assert (replaced["id"], replaced["version"], replaced["fileName"]) == (first["id"], 2, "skan.png")
    assert response.get_json()["rowVersion"] == 3
    assert api.get(f"/attachments/{first['id']}/download").data == PNG
    assert {path.read_bytes() for path in _files(upload_dir)} == {PDF, PNG}


def test_failed_replacement_keeps_the_current_file(api, upload_dir):
    first = _only_attachment(api.upload())

    assert api.replace(first["id"], "x.pdf", b"nope").status_code == 422
    assert api.get(f"/attachments/{first['id']}/download").data == PDF


def test_deleted_file_is_hidden_but_stays_in_storage(api, upload_dir):
    first = _only_attachment(api.upload("a.pdf"))
    second = api.upload("b.pdf").get_json()["attachments"][1]

    response = api.delete(first["id"])

    assert response.status_code == 200 and response.get_json()["rowVersion"] == 4
    assert [item["id"] for item in response.get_json()["attachments"]] == [second["id"]]
    assert len(_files(upload_dir)) == 2
    for call in (api.delete, api.replace):
        assert call(first["id"]).status_code == 404
    for kind in ("preview", "download"):
        assert api.get(f"/attachments/{first['id']}/{kind}").status_code == 404


def test_history_has_file_names_but_audit_does_not(api):
    first = _only_attachment(api.upload("a.pdf"))
    api.replace(first["id"], "tajne.pdf")
    api.delete(first["id"])
    api.get(f"/attachments/{first['id']}/download")

    items = {item["action"]: item["changes"] for item in api.get("/history").get_json()["items"]}
    assert items == {
        "attachment.added": {"file": {"old": None, "new": "a.pdf"}},
        "attachment.replaced": {"file": {"old": "a.pdf", "new": "tajne.pdf"}},
        "attachment.deleted": {"file": {"old": "tajne.pdf", "new": None}},
    }
    assert not any("tajne" in (entry.details or "") for entry in db.session.scalars(select(AuditLog)))


def test_files_follow_the_status_and_owner_of_the_document(app, api, document, make_user):
    first = _only_attachment(api.upload())
    make_user("a.finance", roles=("Finance",))
    reader = Api(app, "a.finance", document.id)
    assert reader.get(f"/attachments/{first['id']}/preview").status_code == 200
    assert [reader.upload().status_code, reader.replace(first["id"]).status_code] == [403, 403]
    assert reader.delete(first["id"]).status_code == 403

    document.status = db.session.scalar(select(DocumentStatus).where(DocumentStatus.code == "approved"))
    db.session.commit()

    assert [api.upload().status_code, api.replace(first["id"]).status_code] == [409, 409]
    assert api.delete(first["id"]).status_code == 409
    assert api.get(f"/attachments/{first['id']}/download").status_code == 200


# --- Preview and download -----------------------------------------------------------------------


def test_preview_and_download_headers(api):
    attachment = _only_attachment(api.upload("Umowa; łódź.pdf"))
    for kind, disposition in (("preview", "inline"), ("download", "attachment")):
        response = api.get(f"/attachments/{attachment['id']}/{kind}")

        assert response.status_code == 200 and response.data == PDF
        assert response.mimetype == "application/pdf"
        assert response.headers["Cache-Control"] == "private, no-store"
        assert response.headers["X-Content-Type-Options"] == "nosniff"
        header = response.headers["Content-Disposition"]
        assert header.startswith(disposition) and "filename*=UTF-8''Umowa%3B%20%C5%82%C3%B3d%C5%BA.pdf" in header


def test_download_is_audited_but_preview_is_not(api, document):
    attachment = _only_attachment(api.upload())
    api.get(f"/attachments/{attachment['id']}/preview")
    api.get(f"/attachments/{attachment['id']}/download")

    (entry,) = db.session.scalars(select(AuditLog).where(AuditLog.action == "document.downloaded"))
    assert entry.resource_id == document.id and json.loads(entry.details) == {"attachment": attachment["id"]}


@pytest.mark.parametrize("kind", ["preview", "download"])
def test_strangers_and_other_documents_get_404(app, api, make_user, make_document, kind):
    attachment = _only_attachment(api.upload())
    stranger = make_user("obcy.autor", roles=("Author",))
    path = f"/attachments/{attachment['id']}/{kind}"

    assert Api(app, "obcy.autor", api.base.rsplit("/", 1)[1]).get(path).status_code == 404
    # The attachment id does not work through another document the user may see.
    assert Api(app, "obcy.autor", make_document(stranger).id).get(path).status_code == 404
    assert app.test_client().get(api.base + path).status_code == 401


def test_deleted_document_hides_its_files(app, api, make_user):
    attachment = _only_attachment(api.upload())
    make_user("doc.manager", roles=("DocManager",))
    manager = Api(app, "doc.manager", api.base.rsplit("/", 1)[1])
    assert manager.client.delete(api.base, headers=manager.headers).status_code == 204

    assert api.get(f"/attachments/{attachment['id']}/download").status_code == 404


def test_missing_file_is_404_with_a_clear_message(api, upload_dir):
    attachment = _only_attachment(api.upload())
    _files(upload_dir)[0].unlink()

    response = api.get(f"/attachments/{attachment['id']}/download")

    assert response.status_code == 404 and "missing from storage" in response.get_json()["error"]["message"]


# --- Storage ------------------------------------------------------------------------------------


@pytest.mark.parametrize("key", ["../secret", "/etc/passwd", "", "a/../../x"])
def test_keys_cannot_leave_the_upload_folder(app, upload_dir, key):
    with pytest.raises(ValueError):
        storage_service.path_of(key)


def test_check_storage_reports_and_deletes_nothing(app, api, upload_dir):
    runner = app.test_cli_runner()
    api.upload()
    api.upload()
    stored = _files(upload_dir)
    orphan, recent = upload_dir / "old.pdf", upload_dir / "recent.pdf"
    for path in (orphan, recent):
        path.write_bytes(PDF)
    os.utime(orphan, (time.time() - 7200,) * 2)

    healthy = runner.invoke(args=["ops", "check-storage"])
    assert healthy.exit_code == 0
    assert "no database row: old.pdf" in healthy.output and "recent.pdf" not in healthy.output

    stored[0].unlink()
    stored[1].write_bytes(b"cut")
    broken = runner.invoke(args=["ops", "check-storage"])
    assert broken.exit_code == 1 and "1 missing, 1 damaged, 1 without a row" in broken.output
    assert orphan.exists() and recent.exists()


def test_check_storage_checksums_find_changed_content(app, api, upload_dir):
    runner = app.test_cli_runner()
    api.upload()
    stored = _files(upload_dir)[0]
    assert runner.invoke(args=["ops", "check-storage", "--checksums"]).exit_code == 0

    stored.write_bytes(PDF[:-1] + b"X")  # same size

    assert runner.invoke(args=["ops", "check-storage"]).exit_code == 0
    result = runner.invoke(args=["ops", "check-storage", "--checksums"])
    assert result.exit_code == 1 and f"damaged: {stored.relative_to(upload_dir).as_posix()}" in result.output
