from datetime import date

from pydantic import BaseModel, ConfigDict, Field


class DocumentUploadSchema(BaseModel):
    filename: str = Field(..., max_length=255)
    file_size: int = Field(..., gt=0, le=16777216)  # 16 MB max


class DocumentUpdateSchema(BaseModel):
    """The only fields a client may change; anything else (storage_path, uploaded_by, id...) is 422."""

    model_config = ConfigDict(extra="forbid")

    document_number: str | None = Field(None, max_length=100)
    document_date: date | None = None  # ISO 8601 date
    seller: str | None = Field(None, max_length=255)
    amount: float | None = None
