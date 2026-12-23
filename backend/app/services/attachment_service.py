"""Files of documents. Validation by content, replacing, deleting and downloading files come with
step 4 of docs/DOCUMENTS_BACKEND_PLAN.md."""

import contextlib
import hashlib
import os
from uuid import uuid4

from flask import current_app
from werkzeug.utils import secure_filename

from app.errors import InvalidStateError, NotFoundError, ValidationFailedError
from app.extensions import db
from app.models.document import Document, DocumentAttachment, DocumentVersion
from app.models.user import User
from app.services import document_event_service, document_service
from app.utils.clock import get_clock
from app.utils.file_handling import allowed_file, get_file_extension

MIME_TYPES = {"pdf": "application/pdf", "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg"}
MAX_ATTACHMENTS = 50


def first_file_path(doc: Document) -> str:
    """Current version of the first file that is not deleted."""
    attachment = next((item for item in doc.attachments if item.deleted_at is None), None)
    if attachment is None:
        raise NotFoundError("The document has no file.")
    return os.path.join(current_app.config["UPLOAD_FOLDER"], attachment.versions[-1].storage_key)


def add_attachment(actor: User, document_id: str, file, ip_address: str | None = None) -> dict:
    """Stores the file under a random name (never the client's filename); the original name is
    only sanitized metadata. If the database write fails, the file is removed again.
    Returns the document details (with the new rowVersion)."""
    doc = document_service.get_editable_document(actor, document_id)
    if not file or not allowed_file(file.filename, set(MIME_TYPES)):
        raise ValidationFailedError("file", "Allowed file types: PDF, PNG, JPEG.")
    if sum(item.deleted_at is None for item in doc.attachments) >= MAX_ATTACHMENTS:
        raise InvalidStateError(f"A document can have at most {MAX_ATTACHMENTS} files.")

    extension = get_file_extension(file.filename)
    storage_key = f"{uuid4()}.{extension}"
    upload_folder = current_app.config["UPLOAD_FOLDER"]
    os.makedirs(upload_folder, exist_ok=True)
    path = os.path.join(upload_folder, storage_key)
    try:
        file.save(path)
        with open(path, "rb") as stored:
            sha256 = hashlib.file_digest(stored, "sha256").hexdigest()
        now = get_clock()()
        version = DocumentVersion(
            version_number=1,
            storage_key=storage_key,
            file_name=secure_filename(file.filename)[:255] or f"document.{extension}",
            mime_type=MIME_TYPES[extension],
            size_bytes=os.path.getsize(path),
            sha256=sha256,
            uploaded_by=actor.id,
            created_at=now,
        )
        position = max((item.position for item in doc.attachments), default=0) + 1
        doc.attachments.append(
            DocumentAttachment(position=position, created_by=actor.id, created_at=now, versions=[version])
        )
        document_service.touch(doc)
        document_event_service.record(doc, actor, "attachment.added", ip_address=ip_address)
        db.session.commit()
    except BaseException:
        db.session.rollback()
        with contextlib.suppress(OSError):
            os.remove(path)
        raise
    return document_service.serialize_details(actor, doc)
