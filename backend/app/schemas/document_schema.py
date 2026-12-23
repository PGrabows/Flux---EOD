"""DTOs of /api/documents (camelCase). Limits equal frontend/src/features/documents/schemas.ts.

Amounts travel as decimal numbers and are stored as integer minor units.
"""

from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, field_validator
from pydantic.alias_generators import to_camel
from werkzeug.datastructures import MultiDict

from app.errors import ValidationFailedError
from app.utils.text import clean_line, clean_multiline

MAX_AMOUNT = 10**12


def _text(max_length: int, pattern: str | None = None, clean=clean_line):
    """Text without invisible characters; the limits apply to the cleaned value."""
    return Annotated[
        str, AfterValidator(clean), StringConstraints(min_length=1, max_length=max_length, pattern=pattern)
    ]


Code = _text(50)
Id = _text(36)
Currency = Literal["PLN", "EUR", "USD"]
Amount = Annotated[Decimal, Field(ge=0, le=MAX_AMOUNT, decimal_places=2)]


class _Request(BaseModel):
    model_config = ConfigDict(extra="forbid", alias_generator=to_camel, populate_by_name=False)


class FinanceInput(_Request):
    currency: Currency
    net_amount: Amount
    vat_rate: int = Field(ge=0, le=100)
    payment_due_date: date | None = None
    po_code: _text(20, r"^PO-\d{4}-\d{4}$") | None = None
    po_amount: Amount | None = None
    budget_code: _text(30, r"^[A-Z]{2,10}-\d{4}-\d{2}$") | None = None
    # Justification for exceeding the budget.
    budget_note: _text(1000, clean=clean_multiline) | None = None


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
    description: _text(2000, clean=clean_multiline)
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
    description: _text(2000, clean=clean_multiline) = None
    recipient_id: Id = None
    archive_number: _text(50) | None = None
    external_number: _text(100) | None = None
    document_date: date | None = None
    finance: FinanceInput | None = None
    parties: list[PartyInput] = None

    _check_parties = field_validator("parties")(_unique_roles)


class ListDocumentsQuery(_Request):
    """Query string of GET /api/documents. Unknown parameters are 422, because an ignored typo
    would silently show too many documents."""

    # Words of the title, number or issuer's number.
    q: _text(200) | None = None
    status: list[Code] = Field(default_factory=list, max_length=20)
    type: Code | None = None
    subtype: Code | None = None
    # Inclusive.
    registered_from: date | None = None
    registered_to: date | None = None
    recipient_id: Id | None = None
    # Part of the name or NIP of any party.
    contractor: _text(200) | None = None
    currency: Currency | None = None
    # Gross amount, inclusive; needs ``currency``.
    value_min: Amount | None = None
    value_max: Amount | None = None
    sort: Literal["modifiedAt", "registeredAt", "number"] = "modifiedAt"
    order: Literal["asc", "desc"] = "desc"
    # 0 = only the total.
    limit: int = Field(50, ge=0, le=100)
    offset: int = Field(0, ge=0, le=10**9)

    @classmethod
    def from_args(cls, args: MultiDict) -> "ListDocumentsQuery":
        """Empty values count as not sent. Only ``status`` may be repeated (else the first counts)."""
        values = {name: value for name, value in args.items() if value.strip()}
        if "status" in values:
            values["status"] = [code for code in args.getlist("status") if code.strip()]
        query = cls.model_validate(values)
        query._check_combinations()
        return query

    def _check_combinations(self) -> None:
        if self.subtype and not self.type:
            raise ValidationFailedError("subtype", "Choose the document type first.")
        if self.registered_from and self.registered_to and self.registered_from > self.registered_to:
            raise ValidationFailedError("registeredTo", "The end date is before the start date.")
        if self.currency is None and not (self.value_min is None and self.value_max is None):
            raise ValidationFailedError("currency", "An amount range needs a currency.")
        if self.value_min is not None and self.value_max is not None and self.value_min > self.value_max:
            raise ValidationFailedError("valueMax", "The maximum is lower than the minimum.")
