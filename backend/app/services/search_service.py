"""Filtering of the documents list. All search SQL lives here.

The index is ``Document.search_text``: normalized title and numbers, kept by document_service.
``reindex`` rebuilds it after a change of the normalization or a manual change of the data.
"""

from sqlalchemy import func, or_, select, update
from sqlalchemy.sql import ColumnElement

from app.errors import ValidationFailedError
from app.extensions import db
from app.models.document import Contractor, Document, DocumentParty, DocumentStatus
from app.models.user import User
from app.schemas.document_schema import ListDocumentsQuery
from app.services import document_catalog_service
from app.services.document_access_service import VIEW, scope_condition
from app.utils.nip import normalize_nip
from app.utils.text import normalize_for_search

_SORT_COLUMNS = {
    "modifiedAt": Document.updated_at,
    "registeredAt": Document.registered_at,
    "number": Document.number,
}
_REINDEX_BATCH = 500


def build_search_text(title: str, number: str, external_number: str | None) -> str:
    return normalize_for_search(" ".join(filter(None, (title, number, external_number))))


def filter_conditions(query: ListDocumentsQuery) -> list[ColumnElement[bool]]:
    """Conditions to combine with AND (and always with the access scope)."""
    # Every word must occur, in any order; contains() escapes LIKE wildcards.
    conditions = [
        Document.search_text.contains(word, autoescape=True) for word in normalize_for_search(query.q or "").split()
    ]
    if query.status:
        conditions.append(Document.status_id.in_(_status_ids(query.status)))
    if query.type:
        document_type = document_catalog_service.find_type(query.type)
        conditions.append(Document.type_id == document_type.id)
        if query.subtype:
            subtype = document_catalog_service.find_subtype(query.subtype, document_type)
            conditions.append(Document.subtype_id == subtype.id)
    if query.registered_from:
        conditions.append(Document.registered_at >= query.registered_from)
    if query.registered_to:
        conditions.append(Document.registered_at <= query.registered_to)
    if query.recipient_id:
        conditions.append(Document.recipient_id == query.recipient_id)
    if query.currency:
        conditions.append(Document.currency == query.currency)
    if query.value_min is not None:
        conditions.append(Document.gross_minor >= int(query.value_min * 100))
    if query.value_max is not None:
        conditions.append(Document.gross_minor <= int(query.value_max * 100))
    contractor = normalize_for_search(query.contractor or "")
    if contractor:
        conditions.append(_has_contractor(contractor))
    return conditions


def ordering(query: ListDocumentsQuery) -> tuple:
    column = _SORT_COLUMNS[query.sort]
    return (column.asc() if query.order == "asc" else column.desc(), Document.id)


def facets(actor: User) -> dict:
    """Numbers and choices for the filter panel, from all documents the user may view."""
    condition = scope_condition(actor, VIEW)
    counts = dict(
        db.session.execute(
            select(Document.status_id, func.count()).where(condition).group_by(Document.status_id)
        ).all()
    )
    statuses = db.session.scalars(select(DocumentStatus)).all()
    recipients = db.session.execute(
        select(User.id, User.display_name).where(User.id.in_(select(Document.recipient_id).where(condition)))
    ).all()
    return {
        "total": sum(counts.values()),
        "statuses": {status.code: counts.get(status.id, 0) for status in statuses},
        "recipients": [
            {"id": row.id, "name": row.display_name}
            for row in sorted(recipients, key=lambda row: (normalize_for_search(row.display_name), row.id))
        ],
    }


def reindex() -> dict[str, int]:
    """Rebuild normalized texts of all documents and contractors; commits in batches. Returns the
    number of changed rows. Does not count as an edit: modification time and row_version stay.
    A row edited meanwhile is skipped, because the edit has already written a new text."""
    documents = [
        update(Document)
        .where(Document.id == row.id, Document.row_version == row.row_version)
        .values(search_text=text, updated_at=Document.updated_at)
        for row in db.session.execute(
            select(
                Document.id, Document.row_version, Document.search_text,
                Document.title, Document.number, Document.external_number,
            )
        ).all()
        if (text := build_search_text(row.title, row.number, row.external_number)) != row.search_text
    ]
    contractors = [
        update(Contractor)
        .where(Contractor.id == row.id, Contractor.name == row.name)
        .values(name_normalized=text)
        for row in db.session.execute(select(Contractor.id, Contractor.name, Contractor.name_normalized)).all()
        if (text := normalize_for_search(row.name)) != row.name_normalized
    ]
    statements = documents + contractors
    for start in range(0, len(statements), _REINDEX_BATCH):
        for statement in statements[start : start + _REINDEX_BATCH]:
            db.session.execute(statement, execution_options={"synchronize_session": False})
        db.session.commit()
    return {"documents": len(documents), "contractors": len(contractors)}


def _status_ids(codes: list[str]) -> list[str]:
    rows = dict(db.session.execute(select(DocumentStatus.code, DocumentStatus.id)).all())
    if not set(codes) <= rows.keys():
        raise ValidationFailedError("status", "Unknown document status.")
    return [rows[code] for code in codes]


def _has_contractor(phrase: str) -> ColumnElement[bool]:
    """Any party of the document whose name contains the phrase or whose NIP contains its digits."""
    matches = Contractor.name_normalized.contains(phrase, autoescape=True)
    digits = normalize_nip(phrase)
    if digits.isascii() and digits.isdigit():
        matches = or_(matches, Contractor.nip.contains(digits, autoescape=True))
    return Document.id.in_(
        select(DocumentParty.document_id).join(Contractor, Contractor.id == DocumentParty.contractor_id).where(matches)
    )
