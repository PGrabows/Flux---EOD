"""Registering, reading, editing and deleting documents."""

import json

import pytest
from sqlalchemy import event, select

from app.extensions import db
from app.models.document import Contractor, Document, DocumentEvent, DocumentStatus, OcrJob
from app.models.workflow import AuditLog
from app.services import document_service
from tests.conftest import login

FINANCE = {"currency": "PLN", "netAmount": 100.05, "vatRate": 23}


class Api:
    """A logged-in client with the CSRF header."""

    def __init__(self, app, username):
        self.client = app.test_client()
        self.headers = {"X-CSRF-Token": login(self.client, username).get_json()["csrfToken"]}

    def __call__(self, method, path="", **kwargs):
        return self.client.open(f"/api/documents{path}", method=method, headers=self.headers, **kwargs)


@pytest.fixture
def users(make_user, clock, catalog):
    return {
        "author": make_user("jan.kowalski", roles=("Author",)),
        "recipient": make_user("ewa.odbiorca", roles=("Viewer",)),
        "manager": make_user("doc.manager", roles=("DocManager",)),
    }


@pytest.fixture
def author(app, users):
    return Api(app, "jan.kowalski")


@pytest.fixture
def body(users):
    return {
        "type": "invoice",
        "subtype": "cost",
        "description": "Energia za grudzień",
        "recipientId": users["recipient"].id,
        "finance": FINANCE,
    }


@pytest.fixture
def contractors(users):
    rows = [Contractor(name=n, name_normalized=n.lower(), nip=nip, created_by=users["author"].id)
            for n, nip in (("Alfa", "5260250995"), ("Beta", None))]
    db.session.add_all(rows)
    db.session.commit()
    return rows


def _fields(response):
    assert response.status_code == 422, response.get_json()
    return {detail["field"] for detail in response.get_json()["error"]["details"]}


def _code(response):
    return response.status_code, response.get_json()["error"]["code"]


def _set_status(doc_id, code):
    doc = db.session.get(Document, doc_id)
    doc.status = db.session.scalar(select(DocumentStatus).where(DocumentStatus.code == code))
    db.session.commit()
    return doc.row_version


# --- Register -----------------------------------------------------------------------------------


def test_register_full_document(author, body, users, contractors):
    alfa, beta = contractors
    response = author("POST", json={
        **body,
        "externalNumber": "FV/1/2026",
        "documentDate": "2026-12-01",
        "archiveNumber": "A-7",
        "finance": {**FINANCE, "paymentDueDate": "2027-01-10", "poCode": "PO-2026-0312", "poAmount": 200,
                    "budgetCode": "IT-2026-01", "budgetNote": "Pilne"},
        "parties": [{"role": "buyer", "contractorId": beta.id}, {"role": "seller", "contractorId": alfa.id}],
    })

    assert response.status_code == 201
    doc = response.get_json()
    assert (doc["number"], doc["title"]) == ("DOC-2026-00001", "Faktura DOC-2026-00001")
    assert (doc["type"], doc["subtype"], doc["status"]) == ("invoice", "cost", "draft")
    assert doc["registeredAt"] == "2026-12-17" and doc["rowVersion"] == 1
    assert doc["author"]["id"] == users["author"].id and doc["recipient"]["id"] == users["recipient"].id
    # 100.05 * 1.23 = 123.0615
    assert doc["value"] == {"amount": 123.06, "currency": "PLN"}
    assert doc["finance"]["vatAmount"] == 23.01 and doc["finance"]["poAmount"] == 200
    assert doc["contractor"] == {"name": "Alfa", "nip": "5260250995"}
    assert [party["role"] for party in doc["parties"]] == ["seller", "buyer"]
    assert doc["allowedActions"] == ["edit"] and doc["attachments"] == []
    assert author("GET", f"/{doc['id']}").get_json() == doc


@pytest.mark.parametrize(
    "field, value",
    [("number", "DOC-2026-00077"), ("status", "approved"), ("registeredAt", "2020-01-01"), ("createdBy", "x"),
     ("type", "cost"), ("type", "nope"), ("subtype", "lease"), ("recipientId", "nope"), ("description", "  "),
     ("documentDate", "2026-02-30"), ("finance", None)],
)
def test_register_rejects_server_fields_and_bad_values(author, body, field, value):
    assert _fields(author("POST", json={**body, field: value})) == {field}
    assert db.session.scalar(select(Document)) is None


@pytest.mark.parametrize(
    "change, field",
    [({"netAmount": -1}, "netAmount"), ({"netAmount": 1.005}, "netAmount"), ({"netAmount": 1e13}, "netAmount"),
     ({"netAmount": 1e12}, "netAmount"), ({"vatRate": 101}, "vatRate"), ({"currency": "GBP"}, "currency"),
     ({"poAmount": 123.05}, "poAmount"), ({"poCode": "12"}, "poCode"), ({"grossAmount": 1}, "grossAmount")],
)
def test_finance_validation(author, body, change, field):
    assert _fields(author("POST", json={**body, "finance": {**FINANCE, **change}})) == {f"finance.{field}"}


@pytest.mark.parametrize("net, vat, gross", [(0.1, 5, 0.11), (0.5, 23, 0.62), (22693.5, 0, 22693.5), (8e11, 23, 9.84e11)])
def test_gross_is_rounded_half_up_to_the_grosz(author, body, net, vat, gross):
    response = author("POST", json={**body, "finance": {"currency": "PLN", "netAmount": net, "vatRate": vat}})

    assert response.get_json()["finance"]["grossAmount"] == gross


def test_finance_is_optional_for_other_types(author, body):
    response = author("POST", json={**body, "type": "regulation", "subtype": "work-rules", "finance": None})

    assert response.status_code == 201
    assert response.get_json()["finance"] is None and response.get_json()["value"] is None


def test_parties_need_known_contractors_and_unique_roles(author, body, contractors):
    alfa = {"role": "seller", "contractorId": contractors[0].id}

    unknown = author("POST", json={**body, "parties": [alfa, {"role": "buyer", "contractorId": "x"}]})
    assert _fields(unknown) == {"parties.1.contractorId"}
    assert _fields(author("POST", json={**body, "parties": [alfa, alfa]})) == {"parties"}


def test_inactive_user_cannot_be_the_recipient(author, body, make_user):
    inactive = make_user("byly.pracownik", is_active=False)

    assert _fields(author("POST", json={**body, "recipientId": inactive.id})) == {"recipientId"}


def test_failed_registration_does_not_use_up_a_number(author, body, monkeypatch):
    with monkeypatch.context() as patch:
        patch.setattr(db.session, "commit", lambda: (_ for _ in ()).throw(RuntimeError("db down")))
        assert author("POST", json=body).status_code == 500
    db.session.rollback()  # outside tests the session ends with the request

    assert author("POST", json=body).get_json()["number"] == "DOC-2026-00001"


# --- Read ---------------------------------------------------------------------------------------


def test_recipient_reads_but_cannot_edit(app, author, body):
    doc_id = author("POST", json=body).get_json()["id"]
    recipient = Api(app, "ewa.odbiorca")

    details = recipient("GET", f"/{doc_id}")
    assert details.status_code == 200 and details.get_json()["allowedActions"] == []
    assert recipient("GET").get_json()["total"] == 1
    assert _code(recipient("PATCH", f"/{doc_id}", json={"rowVersion": 1})) == (403, "permission_denied")
    assert recipient.client.get(f"/api/ocr/{doc_id}/result").status_code == 403


def test_list_is_paged_newest_change_first(author, body, clock):
    ids = []
    for _ in range(3):
        ids.append(author("POST", json=body).get_json()["id"])
        clock.advance(minutes=1)
    author("PATCH", f"/{ids[0]}", json={"rowVersion": 1, "title": "Zmieniony"})

    page = author("GET", "?limit=2").get_json()

    assert [item["id"] for item in page["items"]] == [ids[0], ids[2]]
    assert (page["total"], page["limit"], page["offset"]) == (3, 2, 0)
    assert _fields(author("GET", "?limit=101")) == {"limit"}


def test_list_uses_a_constant_number_of_queries(author, body, contractors):
    body["parties"] = [{"role": "seller", "contractorId": contractors[0].id}]
    statements = []

    def measure():
        statements.clear()
        db.session.expire_all()
        author("GET")
        return len(statements)

    event.listen(db.engine, "before_cursor_execute", lambda *args: statements.append(1))
    author("POST", json=body)
    one = measure()
    for _ in range(4):
        author("POST", json=body)
    assert measure() == one


def test_form_dictionaries(app, author, users, contractors, make_user):
    make_user("byly.pracownik", is_active=False)

    data = author("GET", "/form-dictionaries").get_json()

    assert {person["name"] for person in data["recipients"]} == {"Jan Kowalski", "Ewa Odbiorca", "Doc Manager"}
    assert set(data["recipients"][0]) == {"id", "name", "department"}
    assert [row["name"] for row in data["contractors"]] == ["Alfa", "Beta"]
    invoice = next(row for row in data["types"] if row["code"] == "invoice")
    assert {sub["code"] for sub in invoice["subtypes"]} == {"vat", "cost", "correction", "proforma"}
    assert Api(app, "ewa.odbiorca")("GET", "/form-dictionaries").status_code == 403


# --- Edit ---------------------------------------------------------------------------------------


def test_edit_changes_only_sent_fields_and_is_recorded(app, author, body):
    doc = author("POST", json={**body, "externalNumber": "FV/1"}).get_json()

    response = author("PATCH", f"/{doc['id']}", json={"rowVersion": 1, "title": "Prąd", "externalNumber": None})

    edited = response.get_json()
    assert response.status_code == 200 and edited["rowVersion"] == 2
    assert (edited["title"], edited["externalNumber"], edited["finance"]) == ("Prąd", None, doc["finance"])
    assert db.session.get(Document, doc["id"]).search_text == "prad doc-2026-00001"
    history = author("GET", f"/{doc['id']}/history").get_json()["items"]
    assert sorted(item["action"] for item in history) == ["created", "updated"]
    updated = next(item for item in history if item["action"] == "updated")
    assert updated["actor"] == "Jan Kowalski"
    assert updated["changes"] == {
        "title": {"old": "Faktura DOC-2026-00001", "new": "Prąd"},
        "externalNumber": {"old": "FV/1", "new": None},
    }
    audit = db.session.scalar(select(AuditLog).where(AuditLog.action == "document.updated"))
    assert json.loads(audit.details) == {"fields": ["externalNumber", "title"]}


def test_edit_with_old_version_is_409_and_changes_nothing(author, body):
    doc_id = author("POST", json=body).get_json()["id"]
    assert author("PATCH", f"/{doc_id}", json={"rowVersion": 1, "title": "Pierwszy"}).status_code == 200

    assert _code(author("PATCH", f"/{doc_id}", json={"rowVersion": 1, "title": "Drugi"})) == (409, "stale_version")
    assert author("GET", f"/{doc_id}").get_json()["title"] == "Pierwszy"


def test_change_between_read_and_write_is_409(author, body, monkeypatch):
    doc_id = author("POST", json=body).get_json()["id"]
    real = document_service._snapshot

    def changed_meanwhile(doc):
        with db.engine.begin() as other:
            other.execute(db.update(Document.__table__).values(row_version=99))
        return real(doc)

    monkeypatch.setattr(document_service, "_snapshot", changed_meanwhile)

    assert _code(author("PATCH", f"/{doc_id}", json={"rowVersion": 1, "title": "X"})) == (409, "stale_version")


def test_edit_without_changes_records_nothing(author, body):
    doc = author("POST", json=body).get_json()

    same = author("PATCH", f"/{doc['id']}", json={"rowVersion": 1, "title": doc["title"], "finance": FINANCE})

    assert same.get_json()["rowVersion"] == 1
    assert db.session.query(DocumentEvent).count() == 1


@pytest.mark.parametrize(
    "change", [{"title": None}, {"type": None}, {"recipientId": None}, {"parties": None}, {"number": "DOC-2026-00009"},
               {"status": "approved"}, {"type": "contract"}, {"finance": None}, {"subtype": "nda"}],
)
def test_edit_rejects_bad_values(author, body, change):
    doc_id = author("POST", json=body).get_json()["id"]
    expected = {"type": "subtype"} if change == {"type": "contract"} else {}  # the old subtype no longer fits
    (field,) = change

    assert _fields(author("PATCH", f"/{doc_id}", json={"rowVersion": 1, **change})) == {expected.get(field, field)}
    assert _fields(author("PATCH", f"/{doc_id}", json={"title": "X"})) == {"rowVersion"}


def test_edit_type_and_replace_parties(author, body, contractors):
    alfa, beta = contractors
    seller = {"role": "seller", "contractorId": alfa.id}
    doc_id = author("POST", json={**body, "parties": [seller, {"role": "buyer", "contractorId": beta.id}]}).get_json()["id"]

    swapped = [{"role": "seller", "contractorId": beta.id}, {"role": "client", "contractorId": alfa.id}]
    edited = author("PATCH", f"/{doc_id}", json={
        "rowVersion": 1, "type": "contract", "subtype": "lease", "finance": None, "parties": swapped}).get_json()

    assert (edited["type"], edited["subtype"], edited["finance"]) == ("contract", "lease", None)
    assert {(p["role"], p["name"]) for p in edited["parties"]} == {("seller", "Beta"), ("client", "Alfa")}
    # Only parties change: still a new version.
    assert author("PATCH", f"/{doc_id}", json={"rowVersion": 2, "parties": []}).get_json()["rowVersion"] == 3


def test_party_keeps_the_name_it_was_registered_with(author, body, contractors):
    parties = [{"role": "seller", "contractorId": contractors[0].id}]
    doc_id = author("POST", json={**body, "parties": parties}).get_json()["id"]
    contractors[0].name = "Alfa po zmianie nazwy"
    db.session.commit()

    edited = author("PATCH", f"/{doc_id}", json={"rowVersion": 1, "title": "X", "parties": parties}).get_json()

    assert edited["contractor"]["name"] == "Alfa"


def test_only_draft_and_rejected_can_be_edited(app, author, body):
    doc_id = author("POST", json=body).get_json()["id"]
    for status, expected in (("in-approval", 409), ("approved", 409), ("completed", 409), ("rejected", 200)):
        version = _set_status(doc_id, status)
        assert ("edit" in author("GET", f"/{doc_id}").get_json()["allowedActions"]) == (expected == 200)
        for client in (author, Api(app, "doc.manager")):
            response = client("PATCH", f"/{doc_id}", json={"rowVersion": version, "title": status})
            assert response.status_code == expected
            version = db.session.get(Document, doc_id, populate_existing=True).row_version


def test_unknown_document_is_404(author):
    assert _code(author("PATCH", "/nope", json={"rowVersion": 1})) == (404, "not_found")


# --- Delete -------------------------------------------------------------------------------------


def test_delete_is_soft_and_works_with_ocr_jobs(app, author, body):
    doc_id = author("POST", json=body).get_json()["id"]
    db.session.add(OcrJob(document_id=doc_id, status="completed"))
    db.session.commit()
    manager = Api(app, "doc.manager")
    assert manager("GET", f"/{doc_id}").get_json()["allowedActions"] == ["edit", "delete"]

    assert author("DELETE", f"/{doc_id}").status_code == 403
    assert manager("DELETE", f"/{doc_id}").status_code == 204

    assert manager("GET", f"/{doc_id}").status_code == 404
    assert manager("GET").get_json()["items"] == []
    assert manager.client.get(f"/api/ocr/{doc_id}/status").status_code == 404
    assert db.session.get(Document, doc_id).deleted_at is not None
    assert author("POST", json=body).get_json()["number"] == "DOC-2026-00002"
