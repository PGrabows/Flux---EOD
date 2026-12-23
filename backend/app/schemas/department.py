from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints


class DepartmentRequest(BaseModel):
    """Body of POST /api/departments and PUT /api/departments/{id}."""

    model_config = ConfigDict(extra="forbid")

    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class DepartmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
