"""Records what happened to a document: the user-facing history (with values) and the audit log
(field names only)."""

from typing import Any

from sqlalchemy import select

from app.extensions import db
from app.models.document import Document, DocumentEvent
from app.models.user import User
from app.services import audit_service
from app.services.document_access_service import get_document
from app.utils.clock import get_clock


def record(
    doc: Document,
    actor: User,
    action: str,
    *,
    changes: dict[str, Any] | None = None,
    note: str | None = None,
    ip_address: str | None = None,
) -> None:
    """Add both entries to the current transaction; ``doc`` must be flushed (it needs an id)."""
    db.session.add(
        DocumentEvent(
            document_id=doc.id, at=get_clock()(), actor_id=actor.id, action=action, changes=changes, note=note
        )
    )
    audit_service.record(
        f"document.{action}",
        user_id=actor.id,
        resource_type="document",
        resource_id=doc.id,
        details={"fields": sorted(changes)} if changes else None,
        ip_address=ip_address,
    )


def list_history(actor: User, document_id: str) -> dict:
    doc = get_document(actor, "workflow:history:view", document_id)
    rows = db.session.execute(
        select(DocumentEvent, User.display_name)
        .join(User, User.id == DocumentEvent.actor_id)
        .where(DocumentEvent.document_id == doc.id)
        .order_by(DocumentEvent.at.desc(), DocumentEvent.id)
    )
    return {
        "items": [
            {
                "id": event.id,
                "at": event.at.isoformat(),
                "actor": actor_name,
                "action": event.action,
                "changes": event.changes,
                "note": event.note,
            }
            for event, actor_name in rows
        ]
    }
