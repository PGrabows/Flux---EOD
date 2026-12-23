"""Registry numbers DOC-YYYY-NNNNN. Given only by the server; numbers are never reused."""

from sqlalchemy import text

from app.extensions import db

# One atomic statement: parallel registrations cannot read the same value.
_NEXT = text(
    "INSERT INTO document_sequences (year, last_value) VALUES (:year, 1) "
    "ON CONFLICT (year) DO UPDATE SET last_value = document_sequences.last_value + 1 "
    "RETURNING last_value"
)


def next_number(year: int) -> str:
    """Next number of the year, in the current transaction (a rollback gives it back)."""
    value = db.session.execute(_NEXT, {"year": year}).scalar_one()
    return f"DOC-{year}-{value:05d}"
