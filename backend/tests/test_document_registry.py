"""Catalog, numbering, search text and concurrency of the document registry."""

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import pytest
import sqlalchemy as sa
from sqlalchemy.orm.exc import StaleDataError

from app.extensions import db
from app.models.document import Document, DocumentStatus, DocumentType
from app.services import document_catalog_service as catalog_service
from app.services import document_number_service
from app.utils.clock import business_today
from app.utils.text import normalize_for_search


def test_seed_is_idempotent_and_keeps_changes(app):
    runner = app.test_cli_runner()
    assert "5 statuses, 22 types" in runner.invoke(args=["documents", "seed"]).output
    invoice = catalog_service.find_type("invoice")
    invoice.name = "Faktura (zmieniona)"
    invoice.initial_status = db.session.scalar(sa.select(DocumentStatus).where(DocumentStatus.code == "in-approval"))
    db.session.commit()

    assert "0 statuses, 0 types" in runner.invoke(args=["documents", "seed"]).output
    db.session.expire_all()
    assert catalog_service.find_type("invoice").name == "Faktura (zmieniona)"
    assert catalog_service.initial_status(catalog_service.find_type("invoice")).code == "in-approval"


def test_every_type_starts_as_draft_and_subtypes_have_parents(catalog):
    types = db.session.scalars(sa.select(DocumentType).where(DocumentType.parent_id.is_(None))).all()

    assert {row.code for row in types} == set(catalog_service.TYPES)
    assert {catalog_service.initial_status(row).code for row in types} == {"draft"}
    cost = db.session.scalar(sa.select(DocumentType).where(DocumentType.code == "cost"))
    assert cost.parent.code == "invoice"


def test_numbers_are_separate_per_year(app):
    numbers = [document_number_service.next_number(year) for year in (2026, 2026, 2027)]

    assert numbers == ["DOC-2026-00001", "DOC-2026-00002", "DOC-2027-00001"]


def test_parallel_registrations_get_unique_numbers(app):
    def take(_):
        with app.app_context():
            number = document_number_service.next_number(2026)
            db.session.commit()
            return number

    with ThreadPoolExecutor(8) as pool:
        numbers = list(pool.map(take, range(40)))

    assert sorted(numbers) == [f"DOC-2026-{n:05d}" for n in range(1, 41)]


def test_year_follows_polish_time(clock):
    clock.now = datetime(2026, 12, 31, 23, 30, tzinfo=timezone.utc)  # 00:30 on 1 January in Warsaw

    assert business_today().isoformat() == "2027-01-01"


@pytest.mark.parametrize(
    "value, expected",
    [("Żółta  Łódź – umowa", "zolta lodz - umowa"), ("FV/1/2026", "fv/1/2026"), (" A\u00a0B ", "a b")],
)
def test_normalize_for_search(value, expected):
    assert normalize_for_search(value) == expected


def test_concurrent_edit_is_detected(make_user, make_document):
    doc = make_document(make_user("it.author", roles=("Author",)))
    assert doc.row_version == 1
    with db.engine.begin() as other:
        other.execute(sa.update(Document.__table__).values(row_version=2))

    doc.title = "Zmiana"
    with pytest.raises(StaleDataError):
        db.session.commit()


@pytest.mark.parametrize("field, value", [("gross_minor", -1), ("vat_rate", 101)])
def test_amounts_are_constrained(make_user, make_document, field, value):
    with pytest.raises(sa.exc.IntegrityError):
        make_document(make_user("it.author", roles=("Author",)), **{field: value})
