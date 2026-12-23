from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints


class DecisionRequest(BaseModel):
    """Body of POST /api/workflow/{step_id}/approve and /reject."""

    model_config = ConfigDict(extra="forbid")

    comment: Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)] | None = None
