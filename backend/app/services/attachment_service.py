"""Files of documents. Replacing a file adds a version and deleting hides it; stored files stay.

Uploads arrive as a function, so the request body is read only after the access checks.
"""

import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import timedelta
from pathlib import Path

from flask import current_app
from sqlalchemy import func, select
from werkzeug.datastructures import FileStorage

from app.errors import InvalidStateError, NotFoundError, UploadLimitError, ValidationFailedError
from app.extensions import db
from app.models.document import Document, DocumentAttachment, DocumentVersion
from app.models.user import User
from app.services import audit_service, document_event_service, document_service, storage_service
from app.services.document_access_service import get_document
from app.utils.clock import get_clock
from app.utils.file_names import clean_file_name, file_extension

MAX_ATTACHMENTS = 50
# All stored files of a document, including replaced and deleted ones.
MAX_STORED_FILES = 200
ReadFiles = Callable[[], list[FileStorage]]
logger = logging.getLogger("fluxis.attachments")


@dataclass(frozen=True)
class FileContent:
    path: Path
    file_name: str
    mime_type: str


def first_file_path(doc: Document) -> str:
    """Current version of the first file that is not deleted (for OCR)."""
    attachment = next(iter(_active(doc)), None)
    if attachment is None:
        raise NotFoundError("The document has no file.")
    return str(storage_service.path_of(attachment.versions[-1].storage_key))


def add_attachment(actor: User, document_id: str, read_files: ReadFiles, ip_address: str | None = None) -> dict:
    """Returns the document details (with the new rowVersion). 409 ``stale_version`` when the
    document changed during the upload."""
    doc = document_service.get_editable_document(actor, document_id)
    if len(_active(doc)) >= MAX_ATTACHMENTS:
        raise InvalidStateError(f"A document can have at most {MAX_ATTACHMENTS} files.")
    position = max((item.position for item in doc.attachments), default=0) + 1
    attachment = DocumentAttachment(position=position, created_by=actor.id, created_at=get_clock()())
    return _store_version(actor, doc, attachment, read_files, "attachment.added", ip_address)


def replace_attachment(
    actor: User, document_id: str, attachment_id: str, read_files: ReadFiles, ip_address: str | None = None
) -> dict:
    """Adds a new version; the previous one stays in storage."""
    doc = document_service.get_editable_document(actor, document_id)
    attachment = _find(doc, attachment_id)
    return _store_version(actor, doc, attachment, read_files, "attachment.replaced", ip_address)


def delete_attachment(actor: User, document_id: str, attachment_id: str, ip_address: str | None = None) -> dict:
    """Soft delete: rows and stored files stay."""
    doc = document_service.get_editable_document(actor, document_id)
    attachment = _find(doc, attachment_id)
    attachment.deleted_at = get_clock()()
    document_service.touch(doc)
    changes = {"file": {"old": attachment.versions[-1].file_name, "new": None}}
    document_event_service.record(doc, actor, "attachment.deleted", changes=changes, ip_address=ip_address)
    db.session.commit()
    return document_service.serialize_details(actor, doc)


def get_preview(actor: User, document_id: str, attachment_id: str) -> FileContent:
    return _get_content(get_document(actor, "documents:preview", document_id), attachment_id)


def get_download(actor: User, document_id: str, attachment_id: str, ip_address: str | None = None) -> FileContent:
    doc = get_document(actor, "documents:download", document_id)
    content = _get_content(doc, attachment_id)
    audit_service.record(
        "document.downloaded",
        user_id=actor.id,
        resource_type="document",
        resource_id=doc.id,
        details={"attachment": attachment_id},
        ip_address=ip_address,
    )
    db.session.commit()
    return content


def check_storage(*, checksums: bool = False) -> tuple[list[str], list[str], list[str]]:
    """Missing files, damaged files, and files without a database row."""
    rows = db.session.execute(
        select(DocumentVersion.storage_key, DocumentVersion.size_bytes, DocumentVersion.sha256)
    ).all()
    return storage_service.check((tuple(row) for row in rows), checksums=checksums)


def _active(doc: Document) -> list[DocumentAttachment]:
    return [item for item in doc.attachments if item.deleted_at is None]


def _find(doc: Document, attachment_id: str) -> DocumentAttachment:
    attachment = next((item for item in _active(doc) if item.id == attachment_id), None)
    if attachment is None:
        raise NotFoundError("File not found.")
    return attachment


def _get_content(doc: Document, attachment_id: str) -> FileContent:
    version = _find(doc, attachment_id).versions[-1]
    path = storage_service.path_of(version.storage_key)
    if not path.is_file():
        logger.error("Stored file is missing: %s", version.storage_key)
        raise NotFoundError("The file is missing from storage. Contact an administrator.")
    return FileContent(path, version.file_name, version.mime_type)


def _check_daily_limit(actor: User) -> None:
    """Counts files saved so far, so the last one may go slightly over the limit."""
    since = get_clock()() - timedelta(days=1)
    used = db.session.scalar(
        select(func.coalesce(func.sum(DocumentVersion.size_bytes), 0)).where(
            DocumentVersion.uploaded_by == actor.id, DocumentVersion.created_at > since
        )
    )
    if used >= current_app.config["UPLOAD_DAILY_LIMIT_MB"] * 1024 * 1024:
        raise UploadLimitError()


def _store_version(
    actor: User, doc: Document, attachment: DocumentAttachment, read_files: ReadFiles, action: str, ip_address: str | None
) -> dict:
    if sum(len(item.versions) for item in doc.attachments) >= MAX_STORED_FILES:
        raise InvalidStateError(f"A document can have at most {MAX_STORED_FILES} stored files, including old versions.")
    _check_daily_limit(actor)
    files = read_files()
    if len(files) != 1 or not files[0].filename:
        raise ValidationFailedError("file", "Send exactly one file.")
    file = files[0]
    previous = attachment.versions[-1] if attachment.versions else None
    file_name = clean_file_name(file.filename)
    extension = file_extension(file_name)
    stored = storage_service.save(file.stream, extension, file.mimetype)
    try:
        attachment.versions.append(
            DocumentVersion(
                version_number=previous.version_number + 1 if previous else 1,
                storage_key=stored.key,
                file_name=file_name,
                mime_type=stored.mime_type,
                size_bytes=stored.size_bytes,
                sha256=stored.sha256,
                uploaded_by=actor.id,
                created_at=get_clock()(),
            )
        )
        if previous is None:
            doc.attachments.append(attachment)
        document_service.touch(doc)
        changes = {"file": {"old": previous.file_name if previous else None, "new": file_name}}
        document_event_service.record(doc, actor, action, changes=changes, ip_address=ip_address)
        db.session.commit()
    except BaseException:
        db.session.rollback()
        storage_service.discard(stored.key)
        raise
    return document_service.serialize_details(actor, doc)
