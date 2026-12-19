import contextlib
import os
from uuid import uuid4

from flask import current_app
from werkzeug.utils import secure_filename

from app.errors import NotFoundError, ValidationFailedError
from app.extensions import db
from app.models.document import Document
from app.schemas.document_schema import DocumentUpdateSchema
from app.utils.file_handling import allowed_file, get_file_extension


class DocumentService:
    ALLOWED_EXTENSIONS = {"pdf", "png", "jpg", "jpeg"}

    def list_documents(self) -> list:
        documents = Document.query.all()
        return [self._serialize(doc) for doc in documents]

    def get_document(self, doc_id: str) -> dict | None:
        doc = db.session.get(Document, doc_id)
        if not doc:
            return None
        return self._serialize(doc)

    def upload_document(self, file, user_id: str) -> dict:
        """Stores the file under a random name (never the client's filename) in UPLOAD_FOLDER.

        The original name is kept only as sanitized metadata. If the database insert fails, the
        stored file is removed again.
        """
        if not file or not allowed_file(file.filename, self.ALLOWED_EXTENSIONS):
            raise ValidationFailedError("file", "Allowed file types: PDF, PNG, JPEG.")

        extension = get_file_extension(file.filename)
        upload_folder = current_app.config["UPLOAD_FOLDER"]
        os.makedirs(upload_folder, exist_ok=True)
        storage_path = os.path.join(upload_folder, f"{uuid4()}.{extension}")
        file.save(storage_path)
        try:
            doc = Document(
                filename=secure_filename(file.filename)[:255] or f"document.{extension}",
                storage_path=storage_path,
                file_size=os.path.getsize(storage_path),
                uploaded_by=user_id,
            )
            db.session.add(doc)
            db.session.commit()
        except BaseException:
            db.session.rollback()
            with contextlib.suppress(OSError):
                os.remove(storage_path)
            raise
        return self._serialize(doc)

    def update_document(self, doc_id: str, data) -> dict:
        doc = db.session.get(Document, doc_id)
        if not doc:
            raise NotFoundError("Document not found.")
        changes = DocumentUpdateSchema.model_validate(data).model_dump(exclude_unset=True)
        for key, value in changes.items():
            setattr(doc, key, value)
        db.session.commit()
        return self._serialize(doc)

    def delete_document(self, doc_id: str) -> bool:
        doc = db.session.get(Document, doc_id)
        if not doc:
            return False
        db.session.delete(doc)
        db.session.commit()
        return True

    def _serialize(self, doc: Document) -> dict:
        return {
            "id": doc.id,
            "filename": doc.filename,
            "file_size": doc.file_size,
            "mime_type": doc.mime_type,
            "uploaded_by": doc.uploaded_by,
            "document_number": doc.document_number,
            "document_date": doc.document_date.isoformat() if doc.document_date else None,
            "seller": doc.seller,
            "amount": doc.amount,
            "created_at": doc.created_at.isoformat() if doc.created_at else None,
        }
