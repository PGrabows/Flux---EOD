from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, StringConstraints, field_validator

from app.utils.nip import is_valid_nip, normalize_nip
from app.utils.text import clean_line


class CreateContractorRequest(BaseModel):
    """Body of POST /api/contractors. ``nip`` may contain separators and the PL prefix."""

    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, AfterValidator(clean_line), StringConstraints(min_length=1, max_length=200)]
    nip: Annotated[str, StringConstraints(max_length=30)] | None = None

    @field_validator("nip")
    @classmethod
    def _check_nip(cls, value: str | None) -> str | None:
        if value is None:
            return None
        nip = normalize_nip(value)
        if not is_valid_nip(nip):
            raise ValueError("Invalid NIP.")
        return nip


class ContractorResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    nip: str | None
