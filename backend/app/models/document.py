"""Registry of documents. Files are attached to a document; every file keeps its versions.

Amounts are integer minor units (grosze/cents), never floats.
"""

from uuid import uuid4

from app.extensions import db
from app.models.types import UtcDateTime
from app.utils.clock import utcnow


def _id():
    return db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))


def _fk(target: str, *, nullable: bool = False, index: bool = True):
    return db.Column(db.String(36), db.ForeignKey(target), nullable=nullable, index=index)


class DocumentStatus(db.Model):
    __tablename__ = "document_statuses"

    id = _id()
    code = db.Column(db.String(50), unique=True, nullable=False)
    name = db.Column(db.String(100), nullable=False)


class DocumentType(db.Model):
    """Document type, or a subtype when ``parent_id`` is set."""

    __tablename__ = "document_types"

    id = _id()
    code = db.Column(db.String(50), unique=True, nullable=False)
    name = db.Column(db.String(100), nullable=False)
    parent_id = _fk("document_types.id", nullable=True)
    # Read only by document_catalog_service.initial_status; processes will replace it later.
    initial_status_id = _fk("document_statuses.id", nullable=True, index=False)

    parent = db.relationship("DocumentType", remote_side="DocumentType.id")
    initial_status = db.relationship("DocumentStatus")


class DocumentSequence(db.Model):
    """Last number given in a year; only document_number_service writes here."""

    __tablename__ = "document_sequences"

    year = db.Column(db.Integer, primary_key=True, autoincrement=False)
    last_value = db.Column(db.Integer, nullable=False)


class Document(db.Model):
    __tablename__ = "documents"
    __table_args__ = (
        db.CheckConstraint("net_minor >= 0", name="net_minor"),
        db.CheckConstraint("gross_minor >= 0", name="gross_minor"),
        db.CheckConstraint("po_amount_minor >= 0", name="po_amount_minor"),
        db.CheckConstraint("vat_rate BETWEEN 0 AND 100", name="vat_rate"),
        db.Index("ix_documents_deleted_at_updated_at", "deleted_at", "updated_at"),
    )

    id = _id()
    # DOC-YYYY-NNNNN, given by the server and never changed.
    number = db.Column(db.String(20), unique=True, nullable=False)
    title = db.Column(db.String(255), nullable=False)
    description = db.Column(db.Text)
    archive_number = db.Column(db.String(50))
    # The issuer's own number and date, e.g. FV/1/2026.
    external_number = db.Column(db.String(100))
    document_date = db.Column(db.Date)
    # Normalized title and numbers (app/utils/text.py); written only by document_service.
    search_text = db.Column(db.Text, nullable=False)

    type_id = _fk("document_types.id")
    subtype_id = _fk("document_types.id", nullable=True)
    status_id = _fk("document_statuses.id")
    registered_at = db.Column(db.Date, nullable=False, index=True)

    created_by = _fk("users.id")
    recipient_id = _fk("users.id", nullable=True)
    # The author's department at registration; moving a person does not move old documents.
    department_id = _fk("departments.id", nullable=True)

    currency = db.Column(db.String(3))
    net_minor = db.Column(db.BigInteger)
    vat_rate = db.Column(db.Integer)
    gross_minor = db.Column(db.BigInteger)
    payment_due_date = db.Column(db.Date)
    po_code = db.Column(db.String(20))
    po_amount_minor = db.Column(db.BigInteger)
    budget_code = db.Column(db.String(30))
    budget_note = db.Column(db.String(1000))

    created_at = db.Column(UtcDateTime, nullable=False, default=utcnow)
    updated_at = db.Column(UtcDateTime, nullable=False, default=utcnow, onupdate=utcnow)
    deleted_at = db.Column(UtcDateTime)
    deleted_by = _fk("users.id", nullable=True, index=False)
    # Incremented on every UPDATE; a concurrent change raises StaleDataError.
    row_version = db.Column(db.Integer, nullable=False)
    __mapper_args__ = {"version_id_col": row_version}

    type = db.relationship("DocumentType", foreign_keys=[type_id])
    subtype = db.relationship("DocumentType", foreign_keys=[subtype_id])
    status = db.relationship("DocumentStatus")
    author = db.relationship("User", foreign_keys=[created_by])
    recipient = db.relationship("User", foreign_keys=[recipient_id])
    department = db.relationship("Department")
    parties = db.relationship("DocumentParty", back_populates="document", cascade="all, delete-orphan")
    attachments = db.relationship(
        "DocumentAttachment", back_populates="document", order_by="DocumentAttachment.position"
    )
    ocr_jobs = db.relationship("OcrJob", back_populates="document")
    workflows = db.relationship("DocumentWorkflow", back_populates="document")


class DocumentAttachment(db.Model):
    """A file of a document; replacing the file adds a version."""

    __tablename__ = "document_attachments"

    id = _id()
    document_id = _fk("documents.id")
    position = db.Column(db.Integer, nullable=False)
    created_by = _fk("users.id", index=False)
    created_at = db.Column(UtcDateTime, nullable=False, default=utcnow)
    deleted_at = db.Column(UtcDateTime)

    document = db.relationship("Document", back_populates="attachments")
    versions = db.relationship(
        "DocumentVersion", back_populates="attachment", order_by="DocumentVersion.version_number"
    )


class DocumentVersion(db.Model):
    """One stored file. Rows and files are never changed after they are written."""

    __tablename__ = "document_versions"
    __table_args__ = (db.UniqueConstraint("attachment_id", "version_number"),)

    id = _id()
    # The unique index on (attachment_id, version_number) also serves lookups by attachment_id.
    attachment_id = _fk("document_attachments.id", index=False)
    version_number = db.Column(db.Integer, nullable=False)
    # Relative to UPLOAD_FOLDER.
    storage_key = db.Column(db.String(255), unique=True, nullable=False)
    file_name = db.Column(db.String(255), nullable=False)
    mime_type = db.Column(db.String(100), nullable=False)
    size_bytes = db.Column(db.Integer, nullable=False)
    sha256 = db.Column(db.String(64), nullable=False)
    uploaded_by = _fk("users.id", index=False)
    created_at = db.Column(UtcDateTime, nullable=False, default=utcnow)

    attachment = db.relationship("DocumentAttachment", back_populates="versions")
    uploader = db.relationship("User")


class Contractor(db.Model):
    __tablename__ = "contractors"

    id = _id()
    name = db.Column(db.String(200), nullable=False)
    name_normalized = db.Column(db.String(200), nullable=False, index=True)
    nip = db.Column(db.String(10), unique=True)
    created_by = _fk("users.id", index=False)
    created_at = db.Column(UtcDateTime, nullable=False, default=utcnow)


class DocumentParty(db.Model):
    """A contractor in a role (seller, buyer...). Name and NIP are copied, so later edits of the
    contractor do not rewrite old documents."""

    __tablename__ = "document_parties"
    __table_args__ = (db.UniqueConstraint("document_id", "role"),)

    id = _id()
    # The unique index on (document_id, role) also serves lookups by document_id.
    document_id = _fk("documents.id", index=False)
    role = db.Column(db.String(20), nullable=False)
    contractor_id = _fk("contractors.id")
    name = db.Column(db.String(200), nullable=False)
    nip = db.Column(db.String(10))

    document = db.relationship("Document", back_populates="parties")
    contractor = db.relationship("Contractor")


class DocumentEvent(db.Model):
    """User-facing history. Unlike the audit log it may hold old and new values."""

    __tablename__ = "document_events"

    id = _id()
    document_id = _fk("documents.id")
    at = db.Column(UtcDateTime, nullable=False, default=utcnow)
    actor_id = _fk("users.id", index=False)
    action = db.Column(db.String(50), nullable=False)
    changes = db.Column(db.JSON)
    note = db.Column(db.String(1000))


class OcrJob(db.Model):
    __tablename__ = "ocr_jobs"

    id = db.Column(db.String(36), primary_key=True, default=lambda: str(uuid4()))
    document_id = db.Column(db.String(36), db.ForeignKey("documents.id"), nullable=False)
    status = db.Column(db.String(20), nullable=False, default="pending")  # pending, processing, completed, failed
    extracted_text = db.Column(db.Text)
    error_message = db.Column(db.String(500))
    created_at = db.Column(UtcDateTime, default=utcnow)
    completed_at = db.Column(UtcDateTime)

    document = db.relationship("Document", back_populates="ocr_jobs")
