"""Search, filters, sorting, facets and the search index."""

from datetime import date

import pytest
from sqlalchemy import select

from app.extensions import db
from app.models.document import Contractor, Document, DocumentParty, DocumentStatus
from app.services import document_access_service, rbac_service, search_service
from tests.conftest import login


def _client(app, username):
    client = app.test_client()
    assert login(client, username).status_code == 200
    return client


@pytest.fixture
def docs(app, make_user, make_document, clock):
    """Three documents of one author; keys a, b, c in registration order."""
    author = make_user("jan.kowalski", roles=("Author",))
    ewa = make_user("ewa.odbiorca", roles=("Viewer",), display_name="Ewa Łąka")
    adam = make_user("adam.odbiorca", roles=("Viewer",), display_name="Adam Zych")
    made = {
        "a": make_document(author, title="Żółta łódź – umowa", recipient_id=ewa.id),
        "b": make_document(
            author, title="Faktura 100% za prąd", type="invoice", subtype="cost", external_number="FV/12_7/2026",
            recipient_id=adam.id, currency="PLN", net_minor=10000, vat_rate=23, gross_minor=12300,
        ),
        "c": make_document(
            author, title="Faktura za wodę", type="invoice", subtype="vat", recipient_id=ewa.id,
            currency="EUR", net_minor=10000, vat_rate=0, gross_minor=10000,
        ),
    }
    alfa = Contractor(name="Łódzka Spółka S.A.", name_normalized="lodzka spolka s.a.", nip="5260250995", created_by=author.id)
    beta = Contractor(name="Beta", name_normalized="beta", created_by=author.id)
    db.session.add_all([alfa, beta])
    db.session.flush()
    for key, role, row in (("a", "seller", beta), ("a", "buyer", alfa), ("b", "seller", beta)):
        db.session.add(DocumentParty(document_id=made[key].id, role=role, contractor_id=row.id, name=row.name, nip=row.nip))
    for day, key in enumerate("abc", start=1):
        made[key].registered_at = date(2026, 12, day)
        made[key].updated_at = clock.now
        clock.advance(minutes=1)
    made["c"].status = db.session.scalar(select(DocumentStatus).where(DocumentStatus.code == "approved"))
    db.session.commit()
    search_service.reindex()
    return {key: doc.id for key, doc in made.items()}


@pytest.fixture
def found(app, docs):
    client = _client(app, "jan.kowalski")
    names = {doc_id: key for key, doc_id in docs.items()}

    def search(**params):
        response = client.get("/api/documents", query_string=params)
        assert response.status_code == 200, response.get_json()
        body = response.get_json()
        assert body["total"] == len(body["items"])
        return "".join(names[item["id"]] for item in body["items"])

    search.client = client
    return search


@pytest.mark.parametrize(
    "q, expected",
    [("zolta lodz", "a"), ("ŁÓDŹ żółta", "a"), ("łódź - umowa", "a"), ("ódź", "a"), ("faktura", "cb"), ("faktura woda", ""),
     ("faktura wod", "c"), ("DOC-2026-00002", "b"), ("00003", "c"), ("fv/12", "b"), ("%", "b"), ("_", "b"),
     ("12_7", "b"), ("12x7", ""), ("\\", ""), ("'; DROP TABLE documents; --", ""), ("   ", "cba"), ("Beta", "")],
)
def test_search_by_title_and_numbers(found, q, expected):
    assert found(q=q) == expected


@pytest.mark.parametrize(
    "params, expected",
    [({"status": "draft"}, "ba"), ({"status": ["draft", "approved"]}, "cba"), ({"status": "rejected"}, ""),
     ({"type": "invoice"}, "cb"), ({"type": "invoice", "subtype": "cost"}, "b"),
     ({"registeredFrom": "2026-12-02"}, "cb"), ({"registeredTo": "2026-12-02"}, "ba"),
     ({"registeredFrom": "2026-12-02", "registeredTo": "2026-12-02"}, "b"),
     ({"currency": "EUR"}, "c"), ({"currency": "PLN", "valueMin": "123", "valueMax": "123.00"}, "b"),
     ({"currency": "PLN", "valueMin": "123.01"}, ""), ({"currency": "EUR", "valueMax": "100"}, "c"),
     ({"contractor": "beta"}, "ba"), ({"contractor": "łodzka spolka"}, "a"), ({"contractor": "PL 526-025"}, "a"),
     ({"contractor": "%"}, ""), ({"contractor": "9999"}, ""), ({"q": "", "status": "", "type": ""}, "cba"),
     ({"type": "invoice", "status": "draft", "q": "faktura", "contractor": "beta"}, "b")],
)
def test_filters_are_combined_with_and(found, params, expected):
    assert found(**params) == expected


def test_recipient_filter(found, docs):
    recipient_id = db.session.get(Document, docs["a"]).recipient_id

    assert found(recipientId=recipient_id) == "ca"
    assert found(recipientId="unknown") == ""


@pytest.mark.parametrize(
    "params, expected",
    [({}, "cba"), ({"order": "asc"}, "abc"), ({"sort": "number", "order": "asc"}, "abc"),
     ({"sort": "registeredAt"}, "cba")],
)
def test_sorting(found, params, expected):
    assert found(**params) == expected


def test_equal_values_are_paged_without_gaps(app, found, docs):
    db.session.execute(db.update(Document).values(registered_at=date(2026, 12, 1)))
    db.session.commit()

    pages = [found.client.get(f"/api/documents?sort=registeredAt&limit=1&offset={n}").get_json() for n in range(3)]

    assert {page["items"][0]["id"] for page in pages} == set(docs.values())
    assert {page["total"] for page in pages} == {3}


def test_limit_zero_returns_only_the_total(found):
    body = found.client.get("/api/documents?q=faktura&limit=0").get_json()

    assert (body["items"], body["total"]) == ([], 2)


@pytest.mark.parametrize(
    "params, field",
    [({"stauts": "draft"}, "stauts"), ({"status": "nope"}, "status"), ({"type": "cost"}, "type"), ({"subtype": "cost"}, "subtype"),
     ({"type": "contract", "subtype": "cost"}, "subtype"), ({"registeredFrom": "2026-02-30"}, "registeredFrom"),
     ({"registeredFrom": "2026-12-02", "registeredTo": "2026-12-01"}, "registeredTo"), ({"valueMin": "5"}, "currency"),
     ({"currency": "PLN", "valueMin": "5", "valueMax": "4"}, "valueMax"), ({"currency": "PLN", "valueMin": "-1"}, "valueMin"),
     ({"currency": "PLN", "valueMin": "NaN"}, "valueMin"), ({"currency": "GBP"}, "currency"), ({"sort": "title"}, "sort"),
     ({"order": "up"}, "order"), ({"limit": "101"}, "limit"), ({"offset": "-1"}, "offset"), ({"q": "x" * 201}, "q")],
)
def test_wrong_parameters_are_422(found, params, field):
    response = found.client.get("/api/documents", query_string=params)

    assert response.status_code == 422
    assert [detail["field"].split(".")[0] for detail in response.get_json()["error"]["details"]] == [field]


# --- Facets and scope ---------------------------------------------------------------------------


def test_facets(found):
    facets = found.client.get("/api/documents/facets").get_json()

    assert facets["total"] == 3
    assert facets["statuses"] == {"draft": 2, "in-approval": 0, "approved": 1, "rejected": 0, "completed": 0}
    assert [person["name"] for person in facets["recipients"]] == ["Adam Zych", "Ewa Łąka"]


@pytest.mark.parametrize("role", sorted(rbac_service.ALL_ROLES))
def test_no_result_count_or_recipient_leaks_outside_the_scope(app, docs, make_user, role):
    make_user("obcy.user", roles=(role,))
    client = _client(app, "obcy.user")
    sees_all = document_access_service._SCOPES["documents:view"].get(role) == "all"

    for params in ("", "?q=faktura", "?contractor=beta", "?status=draft&status=approved", "?currency=EUR&valueMin=1", "?limit=0"):
        assert (client.get(f"/api/documents{params}").get_json()["total"] > 0) == sees_all, params
    facets = client.get("/api/documents/facets").get_json()
    assert (facets["total"], len(facets["recipients"])) == ((3, 2) if sees_all else (0, 0))


def test_recipient_sees_only_received_documents(app, docs):
    client = _client(app, "ewa.odbiorca")

    assert client.get("/api/documents?q=faktura").get_json()["total"] == 1
    facets = client.get("/api/documents/facets").get_json()
    assert (facets["total"], [person["name"] for person in facets["recipients"]]) == (2, ["Ewa Łąka"])


def test_deleted_documents_are_not_found_or_counted(found, docs, clock):
    db.session.get(Document, docs["b"]).deleted_at = clock.now
    db.session.commit()

    assert found(q="faktura") == "c"
    assert found.client.get("/api/documents/facets").get_json()["total"] == 2


def test_facets_need_the_view_permission(app, make_user, clock):
    make_user("bez.roli", roles=())

    assert _client(app, "bez.roli").get("/api/documents/facets").status_code == 403


# --- Index --------------------------------------------------------------------------------------


def test_reindex_repairs_texts_without_counting_as_an_edit(app, docs):
    db.session.execute(db.update(Document.__table__).values(search_text="stare"))
    db.session.execute(db.update(Contractor.__table__).values(name_normalized="stare"))
    db.session.commit()
    before = db.session.execute(select(Document.id, Document.updated_at, Document.row_version)).all()
    runner = app.test_cli_runner()

    assert "3 documents, 2 contractors updated" in runner.invoke(args=["documents", "reindex"]).output
    assert "0 documents, 0 contractors updated" in runner.invoke(args=["documents", "reindex"]).output

    db.session.expire_all()
    assert db.session.get(Document, docs["a"]).search_text == "zolta lodz - umowa doc-2026-00001"
    assert db.session.execute(select(Document.id, Document.updated_at, Document.row_version)).all() == before
