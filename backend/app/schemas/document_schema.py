"""DTOs of /api/documents (camelCase). Limits equal frontend/src/features/documents/schemas.ts.

Amounts travel as decimal numbers and are stored as integer minor units.
"""

from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator
from pydantic.alias_generators import to_camel

MAX_AMOUNT = 10**12


def _text(max_length: int, pattern: str | None = None):
    return Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=max_length, pattern=pattern)
    ]


Code = _text(50)
Id = _text(36)
Amount = Annotated[Decimal, Field(ge=0, le=MAX_AMOUNT, decimal_places=2)]


class _Request(BaseModel):
    model_config = ConfigDict(extra="forbid", alias_generator=to_camel, populate_by_name=False)


class FinanceInput(_Request):
    currency: Literal["PLN", "EUR", "USD"]
    net_amount: Amount
    vat_rate: int = Field(ge=0, le=100)
    payment_due_date: date | None = None
    po_code: _text(20, r"^PO-\d{4}-\d{4}$") | None = None
    po_amount: Amount | None = None
    budget_code: _text(30, r"^[A-Z]{2,10}-\d{4}-\d{2}$") | None = None
    # Justification for exceeding the budget.
    budget_note: _text(1000) | None = None


class PartyInput(_Request):
    role: Literal["seller", "buyer", "contractor", "client", "lessor", "lessee"]
    contractor_id: Id


def _unique_roles(parties: list[PartyInput]) -> list[PartyInput]:
    if len({party.role for party in parties}) != len(parties):
        raise ValueError("Each role may appear only once.")
    return parties


class CreateDocumentRequest(_Request):
    """The number, status, author and registration date are set by the server (422 if sent)."""

    type: Code
    subtype: Code
    # Default: "<type name> <number>".
    title: _text(255) | None = None
    description: _text(2000)
    recipient_id: Id
    archive_number: _text(50) | None = None
    external_number: _text(100) | None = None
    document_date: date | None = None
    finance: FinanceInput | None = None
    parties: list[PartyInput] = Field(default_factory=list)

    _check_parties = field_validator("parties")(_unique_roles)


class UpdateDocumentRequest(_Request):
    """Only sent fields change; ``finance`` and ``parties`` are replaced as a whole. Fields with a
    ``None`` default but no ``| None`` type cannot be cleared (explicit null is 422)."""

    row_version: int = Field(ge=1)
    type: Code = None
    subtype: Code = None
    title: _text(255) = None
    description: _text(2000) = None
    recipient_id: Id = None
    archive_number: _text(50) | None = None
    external_number: _text(100) | None = None
    document_date: date | None = None
    finance: FinanceInput | None = None
    parties: list[PartyInput] = None

    _check_parties = field_validator("parties")(_unique_roles)


class ListDocumentsQuery(BaseModel):
    model_config = ConfigDict(extra="ignore")

    limit: int = Field(50, ge=1, le=100)
    offset: int = Field(0, ge=0)
