"""Documents registry: register, read, edit, delete.

Every function takes the acting user; permissions and scope: document_access_service. The server
sets the number, status, author, registration date and derived amounts.
"""

from decimal import Decimal
from typing import Any

from sqlalchemy import and_, func, select
from sqlalchemy.orm import joinedload, selectinload
from sqlalchemy.orm.attributes import flag_modified
from werkzeug.datastructures import MultiDict

from app.errors import InvalidStateError, StaleVersionError, ValidationFailedError
from app.extensions import db
from app.models.document import Contractor, Document, DocumentParty
from app.models.user import User
from app.schemas.document_schema import (
    MAX_AMOUNT,
    CreateDocumentRequest,
    FinanceInput,
    ListDocumentsQuery,
    PartyInput,
    UpdateDocumentRequest,
)
from app.services import (
    contractor_service,
    document_catalog_service,
    document_event_service,
    document_number_service,
    search_service,
)
from app.services.authorization_service import require_permission
from app.services.department_service import serialize_department
from app.services.document_access_service import VIEW, applies_to, get_document, scope_condition
from app.utils.clock import business_today, get_clock

# D5 of the plan; processes may later define their own editable statuses.
EDITABLE_STATUSES = {"draft", "rejected"}
# Types whose documents must have amounts.
FINANCE_REQUIRED_TYPES = {"invoice"}
# The party shown as "the contractor" in the list: the first role present.
_CONTRACTOR_ROLES = ("seller", "contractor", "lessor", "client", "buyer", "lessee")
# Copied one to one between the DTOs and the model.
_PLAIN_FIELDS = ("title", "description", "archive_number", "external_number", "document_date")


# --- Queries -------------------------------------------------------------------------------------


def list_documents(actor: User, query_args: MultiDict) -> dict:
    condition = scope_condition(actor, VIEW)
    query = ListDocumentsQuery.from_args(query_args)
    condition = and_(condition, *search_service.filter_conditions(query))
    total = db.session.scalar(select(func.count()).select_from(Document).where(condition))
    documents = db.session.scalars(
        select(Document)
        .where(condition)
        .options(
            joinedload(Document.type),
            joinedload(Document.subtype),
            joinedload(Document.status),
            joinedload(Document.department),
            joinedload(Document.author),
            joinedload(Document.recipient).joinedload(User.department),
            selectinload(Document.parties),
        )
        .order_by(*search_service.ordering(query))
        .limit(query.limit)
        .offset(query.offset)
    )
    return {
        "items": [serialize_summary(doc) for doc in documents],
        "total": total,
        "limit": query.limit,
        "offset": query.offset,
    }


def get_details(actor: User, document_id: str) -> dict:
    return serialize_details(actor, get_document(actor, VIEW, document_id))


def form_dictionaries(actor: User) -> dict:
    """Choices for the create/edit form. Only names and departments of active users."""
    require_permission(actor, "documents:upload")
    recipients = db.session.scalars(
        select(User).where(User.is_active.is_(True)).options(joinedload(User.department)).order_by(User.display_name, User.id)
    )
    return {
        "recipients": [_person(user, user.department) for user in recipients],
        "contractors": contractor_service.list_contractors(),
        "types": document_catalog_service.list_types(),
    }


# --- Commands ------------------------------------------------------------------------------------


def create_document(actor: User, data: Any, ip_address: str | None = None) -> dict:
    require_permission(actor, "documents:upload")
    request = CreateDocumentRequest.model_validate(data)
    document_type = document_catalog_service.find_type(request.type)
    subtype = document_catalog_service.find_subtype(request.subtype, document_type)
    recipient = _find_recipient(request.recipient_id)
    contractors = _find_contractors(request.parties)

    today, now = business_today(), get_clock()()
    number = document_number_service.next_number(today.year)
    doc = Document(
        number=number,
        type=document_type,
        subtype=subtype,
        status=document_catalog_service.initial_status(document_type),
        registered_at=today,
        author=actor,
        department=actor.department,
        recipient=recipient,
        created_at=now,
        updated_at=now,
        **{field: getattr(request, field) for field in _PLAIN_FIELDS},
    )
    doc.title = request.title or f"{document_type.name} {number}"
    _set_finance(doc, request.finance)
    _set_parties(doc, request.parties, contractors)
    _check_finance_present(doc)
    _refresh_search_text(doc)
    db.session.add(doc)
    db.session.flush()
    document_event_service.record(doc, actor, "created", note=doc.budget_note, ip_address=ip_address)
    db.session.commit()
    return serialize_details(actor, doc)


def update_document(actor: User, document_id: str, data: Any, ip_address: str | None = None) -> dict:
    """409 ``stale_version`` when ``rowVersion`` is not the current one, so nobody's change is lost."""
    doc = get_editable_document(actor, document_id)
    request = UpdateDocumentRequest.model_validate(data)
    if request.row_version != doc.row_version:
        raise StaleVersionError()
    sent = request.model_fields_set
    before = _snapshot(doc)

    # Autoflush would write a half-changed document while looking up related rows.
    with db.session.no_autoflush:
        if "type" in sent or "subtype" in sent:
            _set_type(doc, request, sent)
        if "recipient_id" in sent and request.recipient_id != doc.recipient_id:
            doc.recipient = _find_recipient(request.recipient_id)
        for field in _PLAIN_FIELDS:
            if field in sent:
                setattr(doc, field, getattr(request, field))
        if "finance" in sent:
            _set_finance(doc, request.finance)
        if "parties" in sent:
            _set_parties(doc, request.parties, _find_contractors(request.parties))
        _check_finance_present(doc)
        after = _snapshot(doc)

    changes = {key: {"old": before[key], "new": after[key]} for key in after if before[key] != after[key]}
    if changes:
        _refresh_search_text(doc)
        touch(doc)
        document_event_service.record(doc, actor, "updated", changes=changes, ip_address=ip_address)
    db.session.commit()
    return serialize_details(actor, doc)


def delete_document(actor: User, document_id: str, ip_address: str | None = None) -> None:
    """Soft delete: the row, its number and its files stay."""
    doc = get_document(actor, "documents:delete", document_id)
    doc.deleted_at = get_clock()()
    doc.deleted_by = actor.id
    document_event_service.record(doc, actor, "deleted", ip_address=ip_address)
    db.session.commit()


def get_editable_document(actor: User, document_id: str) -> Document:
    doc = get_document(actor, "documents:edit", document_id)
    if doc.status.code not in EDITABLE_STATUSES:
        raise InvalidStateError("The document cannot be edited in its current status.")
    return doc


def touch(doc: Document) -> None:
    """Marks the row as changed, also when only parties or files changed: new modification time
    and row_version."""
    doc.updated_at = get_clock()()
    flag_modified(doc, "updated_at")


# --- Helpers -------------------------------------------------------------------------------------


def _find_recipient(user_id: str) -> User:
    user = db.session.get(User, user_id)
    if user is None or not user.is_active:
        raise ValidationFailedError("recipientId", "Unknown or inactive user.")
    return user


def _find_contractors(parties: list[PartyInput]) -> dict[str, Contractor]:
    ids = {party.contractor_id for party in parties}
    found = {row.id: row for row in db.session.scalars(select(Contractor).where(Contractor.id.in_(ids)))}
    for index, party in enumerate(parties):
        if party.contractor_id not in found:
            raise ValidationFailedError(f"parties.{index}.contractorId", "Unknown contractor.")
    return found


def _set_type(doc: Document, request: UpdateDocumentRequest, sent: set[str]) -> None:
    document_type = document_catalog_service.find_type(request.type) if "type" in sent else doc.type
    subtype_code = request.subtype if "subtype" in sent else (doc.subtype.code if doc.subtype else None)
    subtype = document_catalog_service.find_subtype(subtype_code, document_type)
    if document_type is not doc.type:
        # A document that has not moved yet follows the process of its new type.
        if doc.status is document_catalog_service.initial_status(doc.type):
            doc.status = document_catalog_service.initial_status(document_type)
        doc.type = document_type
    doc.subtype = subtype


def _set_finance(doc: Document, finance: FinanceInput | None) -> None:
    if finance is None:
        doc.currency = doc.net_minor = doc.vat_rate = doc.gross_minor = None
        doc.payment_due_date = doc.po_code = doc.po_amount_minor = doc.budget_code = doc.budget_note = None
        return
    net = _to_minor(finance.net_amount)
    gross = (net * (100 + finance.vat_rate) + 50) // 100  # half up, in integers
    if gross > MAX_AMOUNT * 100:
        raise ValidationFailedError("finance.netAmount", "The gross amount is too large.")
    po_amount = _to_minor(finance.po_amount) if finance.po_amount is not None else None
    if po_amount is not None and po_amount < gross:
        raise ValidationFailedError("finance.poAmount", "The PO amount cannot be lower than the gross amount.")
    doc.currency, doc.net_minor, doc.vat_rate, doc.gross_minor = finance.currency, net, finance.vat_rate, gross
    doc.payment_due_date, doc.po_code, doc.po_amount_minor = finance.payment_due_date, finance.po_code, po_amount
    doc.budget_code, doc.budget_note = finance.budget_code, finance.budget_note


def _check_finance_present(doc: Document) -> None:
    if doc.type.code in FINANCE_REQUIRED_TYPES and doc.net_minor is None:
        raise ValidationFailedError("finance", "Financial data is required for this document type.")


def _set_parties(doc: Document, parties: list[PartyInput], contractors: dict[str, Contractor]) -> None:
    """Changes rows in place per role: an insert would run before the delete and break the unique
    (document, role). An unchanged contractor keeps the name and NIP copied earlier."""
    current = {party.role: party for party in doc.parties}
    wanted = {party.role: contractors[party.contractor_id] for party in parties}
    for role, row in current.items():
        if role not in wanted:
            doc.parties.remove(row)
    for role, contractor in wanted.items():
        row = current.get(role)
        if row is None:
            row = DocumentParty(role=role)
            doc.parties.append(row)
        elif row.contractor_id == contractor.id:
            continue
        row.contractor, row.contractor_id = contractor, contractor.id
        row.name, row.nip = contractor.name, contractor.nip


def _refresh_search_text(doc: Document) -> None:
    doc.search_text = search_service.build_search_text(doc.title, doc.number, doc.external_number)


def _to_minor(amount: Decimal) -> int:
    return int(amount * 100)


def _to_amount(minor: int | None) -> float | None:
    """Exact to the grosz for all allowed amounts (below 2**53 minor units)."""
    return None if minor is None else minor / 100


def _snapshot(doc: Document) -> dict[str, Any]:
    """Editable values as shown in the history."""
    return {
        "type": doc.type.code,
        "subtype": doc.subtype.code if doc.subtype else None,
        "title": doc.title,
        "description": doc.description,
        "archiveNumber": doc.archive_number,
        "externalNumber": doc.external_number,
        "documentDate": _iso(doc.document_date),
        "recipient": doc.recipient.display_name if doc.recipient else None,
        "parties": {party.role: party.name for party in doc.parties},
        "currency": doc.currency,
        "netAmount": _to_amount(doc.net_minor),
        "vatRate": doc.vat_rate,
        "grossAmount": _to_amount(doc.gross_minor),
        "paymentDueDate": _iso(doc.payment_due_date),
        "poCode": doc.po_code,
        "poAmount": _to_amount(doc.po_amount_minor),
        "budgetCode": doc.budget_code,
        "budgetNote": doc.budget_note,
    }


def _iso(value) -> str | None:
    return value.isoformat() if value is not None else None


def _person(user: User | None, department) -> dict | None:
    if user is None:
        return None
    return {
        "id": user.id,
        "name": user.display_name,
        "department": serialize_department(department) if department else None,
    }


def _contractor(doc: Document) -> dict | None:
    by_role = {party.role: party for party in doc.parties}
    party = next((by_role[role] for role in _CONTRACTOR_ROLES if role in by_role), None)
    return {"name": party.name, "nip": party.nip} if party else None


def serialize_summary(doc: Document) -> dict:
    """A row of the list."""
    return {
        "id": doc.id,
        "number": doc.number,
        "title": doc.title,
        "type": doc.type.code,
        "subtype": doc.subtype.code if doc.subtype else None,
        "status": doc.status.code,
        "author": _person(doc.author, doc.department),
        "recipient": _person(doc.recipient, doc.recipient.department if doc.recipient else None),
        "contractor": _contractor(doc),
        "value": {"amount": _to_amount(doc.gross_minor), "currency": doc.currency} if doc.currency else None,
        "registeredAt": _iso(doc.registered_at),
        "modifiedAt": _iso(doc.updated_at),
    }


def _serialize_finance(doc: Document) -> dict | None:
    if doc.currency is None:
        return None
    return {
        "currency": doc.currency,
        "netAmount": _to_amount(doc.net_minor),
        "vatRate": doc.vat_rate,
        "vatAmount": _to_amount(doc.gross_minor - doc.net_minor),
        "grossAmount": _to_amount(doc.gross_minor),
        "paymentDueDate": _iso(doc.payment_due_date),
        "poCode": doc.po_code,
        "poAmount": _to_amount(doc.po_amount_minor),
        "budgetCode": doc.budget_code,
        "budgetNote": doc.budget_note,
    }


def serialize_details(actor: User, doc: Document) -> dict:
    editable = doc.status.code in EDITABLE_STATUSES and applies_to(actor, "documents:edit", doc)
    allowed = {"edit": editable, "delete": applies_to(actor, "documents:delete", doc)}
    return {
        **serialize_summary(doc),
        "createdAt": _iso(doc.created_at),
        "description": doc.description,
        "archiveNumber": doc.archive_number,
        "externalNumber": doc.external_number,
        "documentDate": _iso(doc.document_date),
        "finance": _serialize_finance(doc),
        "parties": [
            {"role": party.role, "contractorId": party.contractor_id, "name": party.name, "nip": party.nip}
            for party in sorted(doc.parties, key=lambda party: _CONTRACTOR_ROLES.index(party.role))
        ],
        "attachments": [_serialize_attachment(item) for item in doc.attachments if item.deleted_at is None],
        "rowVersion": doc.row_version,
        "allowedActions": [action for action, is_allowed in allowed.items() if is_allowed],
    }


def _serialize_attachment(attachment) -> dict:
    version = attachment.versions[-1]
    return {
        "id": attachment.id,
        "fileName": version.file_name,
        "mimeType": version.mime_type,
        "sizeBytes": version.size_bytes,
        "version": version.version_number,
        "uploadedBy": version.uploader.display_name,
        "uploadedAt": _iso(version.created_at),
    }
