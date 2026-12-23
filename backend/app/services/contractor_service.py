"""Dictionary of external companies used as parties of documents."""

from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.errors import AlreadyExistsError
from app.extensions import db
from app.models.document import Contractor
from app.models.user import User
from app.schemas.contractor import ContractorResponse, CreateContractorRequest
from app.services import audit_service
from app.services.authorization_service import require_permission
from app.utils.text import normalize_for_search


def serialize_contractor(contractor: Contractor) -> dict:
    return ContractorResponse.model_validate(contractor).model_dump()


def list_contractors() -> list[dict]:
    """For the form dictionaries; the caller checks permissions."""
    rows = db.session.scalars(select(Contractor).order_by(Contractor.name_normalized, Contractor.id))
    return [serialize_contractor(row) for row in rows]


def create_contractor(actor: User, data: Any, ip_address: str | None = None) -> dict:
    """409 when the NIP is taken, or for the same name when neither entry has a NIP."""
    require_permission(actor, "documents:upload")
    request = CreateContractorRequest.model_validate(data)
    name = " ".join(request.name.split())
    name_normalized = normalize_for_search(name)
    if request.nip is not None:
        duplicate = Contractor.nip == request.nip
    else:
        duplicate = Contractor.nip.is_(None) & (Contractor.name_normalized == name_normalized)
    if db.session.scalar(select(Contractor.id).where(duplicate).limit(1)) is not None:
        raise AlreadyExistsError("This contractor already exists.")
    contractor = Contractor(name=name, name_normalized=name_normalized, nip=request.nip, created_by=actor.id)
    db.session.add(contractor)
    try:
        db.session.flush()
    except IntegrityError:  # the same NIP added at the same moment
        db.session.rollback()
        raise AlreadyExistsError("This contractor already exists.") from None
    audit_service.record(
        "contractor.created",
        user_id=actor.id,
        resource_type="contractor",
        resource_id=contractor.id,
        ip_address=ip_address,
    )
    db.session.commit()
    return serialize_contractor(contractor)
