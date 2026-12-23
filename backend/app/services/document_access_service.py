"""Which documents a user may act on: permission key (RBAC) + scope (⊘ in the RBAC matrix).

A role grants a key for all documents, for the user's department, or for own documents only. The
recipient of a document may also read it, but not edit it or see its OCR text.
Several roles give the union, but only roles that hold the key count: a Viewer role never widens
what an Author may edit.
"""

from sqlalchemy import and_, false, or_, select
from sqlalchemy.sql import ColumnElement

from app.errors import NotFoundError, PermissionDeniedError
from app.extensions import db
from app.models.document import Document
from app.models.user import User
from app.services.authorization_service import get_roles_with_permission

VIEW = "documents:view"

ALL, DEPARTMENT = "all", "department"
_MANAGERS = {"SysAdmin": ALL, "DocManager": ALL}
_READERS = {**_MANAGERS, "Finance": ALL, "Controlling": ALL, "FinDirector": ALL, "HoD": DEPARTMENT}

# Permission key -> role -> scope. A role that holds the key but is not listed: own documents only.
_SCOPES: dict[str, dict[str, str]] = {
    VIEW: _READERS,
    "documents:preview": _READERS,
    "documents:download": _READERS,
    "workflow:history:view": _READERS,
    "documents:edit": _MANAGERS,
    "documents:delete": _MANAGERS,
    "ocr:status:view": _MANAGERS,
    "ocr:retry": _MANAGERS,
    "ocr:cancel": _MANAGERS,
}


# Keys that also apply to documents the user is the recipient of.
_RECIPIENT_KEYS = {VIEW, "documents:preview", "documents:download", "workflow:history:view"}


def scope_condition(user: User, key: str) -> ColumnElement[bool]:
    """SQL condition on Document for ``key``; 403 when no role of the user grants the key.
    Deleted documents never match."""
    roles = get_roles_with_permission(user, key)
    if not roles:
        raise PermissionDeniedError()
    scopes = {_SCOPES[key].get(role) for role in roles}
    if ALL in scopes:
        return Document.deleted_at.is_(None)
    in_department = false()
    if DEPARTMENT in scopes and user.department_id is not None:
        in_department = Document.department_id == user.department_id
    is_recipient = Document.recipient_id == user.id if key in _RECIPIENT_KEYS else false()
    return and_(Document.deleted_at.is_(None), or_(Document.created_by == user.id, is_recipient, in_department))


def get_document(user: User, key: str, document_id: str) -> Document:
    """The document if ``key`` applies to it. 403 without the key or for a document the user may
    only view; 404 when they may not even view it, so its existence is not revealed."""
    document = _find(document_id, scope_condition(user, key))
    if document is not None:
        return document
    if key != VIEW and _find(document_id, scope_condition(user, VIEW)) is not None:
        raise PermissionDeniedError()
    raise NotFoundError("Document not found.")


def applies_to(user: User, key: str, document: Document) -> bool:
    """Whether the user may use ``key`` on the document (for ``allowedActions`` in responses)."""
    try:
        return _find(document.id, scope_condition(user, key)) is not None
    except PermissionDeniedError:
        return False


def _find(document_id: str, condition: ColumnElement[bool]) -> Document | None:
    return db.session.scalar(select(Document).where(Document.id == document_id, condition))
