"""Document types, subtypes and statuses. Codes equal the slugs in
frontend/src/features/documents/schemas.ts."""

from sqlalchemy import select

from app.errors import ValidationFailedError
from app.extensions import db
from app.models.document import DocumentStatus, DocumentType

DRAFT = "draft"

STATUSES = {
    DRAFT: "Wersja robocza",
    "in-approval": "W akceptacji",
    "approved": "Zaakceptowany",
    "rejected": "Odrzucony",
    "completed": "Zrealizowany",
}

# type code -> (name, {subtype code: name})
TYPES: dict[str, tuple[str, dict[str, str]]] = {
    "contract": (
        "Umowa",
        {
            "service-agreement": "O świadczenie usług",
            "lease": "Najmu",
            "specific-work": "O dzieło",
            "nda": "O zachowaniu poufności",
        },
    ),
    "invoice": (
        "Faktura",
        {"vat": "VAT", "cost": "Faktura kosztowa", "correction": "Korygująca", "proforma": "Proforma"},
    ),
    "regulation": (
        "Regulamin",
        {"work-rules": "Regulamin pracy", "remuneration": "Wynagradzania", "social-fund": "ZFŚS"},
    ),
    "annex": (
        "Aneks",
        {
            "price-change": "Zmiana ceny",
            "term-extension": "Przedłużenie terminu",
            "scope-change": "Zmiana zakresu",
        },
    ),
    "protocol": ("Protokół", {"acceptance": "Odbioru", "handover": "Przekazania", "meeting": "Ze spotkania"}),
}


def seed_catalog() -> dict[str, int]:
    """Create missing statuses and types; existing rows are never changed. The caller commits."""
    created = {"statuses": 0, "types": 0}
    statuses = {status.code: status for status in db.session.scalars(select(DocumentStatus))}
    for code, name in STATUSES.items():
        if code not in statuses:
            statuses[code] = DocumentStatus(code=code, name=name)
            db.session.add(statuses[code])
            created["statuses"] += 1
    db.session.flush()

    types = {row.code: row for row in db.session.scalars(select(DocumentType))}

    def ensure(code: str, name: str, **fields) -> DocumentType:
        if code not in types:
            types[code] = DocumentType(code=code, name=name, **fields)
            db.session.add(types[code])
            db.session.flush()
            created["types"] += 1
        return types[code]

    for code, (name, subtypes) in TYPES.items():
        parent = ensure(code, name, initial_status_id=statuses[DRAFT].id)
        for subtype_code, subtype_name in subtypes.items():
            ensure(subtype_code, subtype_name, parent_id=parent.id)
    return created


def find_type(code: str | None, field: str = "type") -> DocumentType:
    """A top-level type by code; 422 for an unknown code or a subtype."""
    row = db.session.scalar(
        select(DocumentType).where(DocumentType.code == code, DocumentType.parent_id.is_(None))
    )
    if row is None:
        raise ValidationFailedError(field, "Unknown document type.")
    return row


def find_subtype(code: str | None, document_type: DocumentType) -> DocumentType:
    row = db.session.scalar(
        select(DocumentType).where(DocumentType.code == code, DocumentType.parent_id == document_type.id)
    )
    if row is None:
        raise ValidationFailedError("subtype", "This subtype does not belong to the document type.")
    return row


def list_types() -> list[dict]:
    """Types with their subtypes, ordered by name."""
    rows = db.session.scalars(select(DocumentType).order_by(DocumentType.name)).all()
    return [
        {
            "code": row.code,
            "name": row.name,
            "subtypes": [{"code": sub.code, "name": sub.name} for sub in rows if sub.parent_id == row.id],
        }
        for row in rows
        if row.parent_id is None
    ]


def initial_status(document_type: DocumentType) -> DocumentStatus:
    """First status of a new document: the only place that decides it.

    Later: choose the process from the type and the predefined checks and return its first status.
    """
    if document_type.initial_status is None:
        raise RuntimeError(f"Document type {document_type.code} has no initial status.")
    return document_type.initial_status
