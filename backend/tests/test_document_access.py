"""Role x scope matrix (docs/RBAC_Permissions_Matrix.md) for documents, OCR and workflow."""

import json

import pytest
from sqlalchemy import select

from app.extensions import db
from app.models.document import Document, OcrJob
from app.models.user import Department
from app.models.workflow import ApprovalDecision, AuditLog, DocumentWorkflow, WorkflowStep
from app.services import document_access_service, ocr_service, rbac_service
from tests.conftest import login


@pytest.fixture
def world(app, make_user, make_document, clock, tmp_path):
    """Two departments and one document in each; the document in IT belongs to it.author."""
    app.config["UPLOAD_FOLDER"] = str(tmp_path / "uploads")
    it, hr = Department(name="IT", name_key="it"), Department(name="Kadry", name_key="kadry")
    db.session.add_all([it, hr])
    db.session.flush()
    it_author = make_user("it.author", roles=("Author",), department_id=it.id)
    hr_author = make_user("hr.author", roles=("Author",), department_id=hr.id)
    docs = {}
    for name, owner in (("it", it_author), ("hr", hr_author)):
        doc = make_document(owner, title=name)
        db.session.add(OcrJob(document_id=doc.id, status="completed", extracted_text=f"text {name}"))
        docs[name] = doc.id
    db.session.commit()

    def as_role(*roles, username="test.person", department=it):
        make_user(username, roles=roles, department_id=department.id if department else None)
        return as_user(username)

    def as_user(username):
        client = app.test_client()
        return client, {"X-CSRF-Token": login(client, username).get_json()["csrfToken"]}

    return type("World", (), {"docs": docs, "as_role": staticmethod(as_role), "as_user": staticmethod(as_user)})


def _visible(client, docs):
    ids = {doc["id"] for doc in client.get("/api/documents").get_json()["items"]}
    return {name for name, doc_id in docs.items() if doc_id in ids}


@pytest.mark.parametrize(
    "role, visible",
    [(role, {"it", "hr"}) for role in ("SysAdmin", "DocManager", "Finance", "Controlling", "FinDirector")]
    + [("HoD", {"it"})]
    + [(role, set()) for role in ("HR", "TeamCoordinator", "Author", "Viewer")],
)
def test_view_scope_is_the_same_in_list_and_details(world, role, visible):
    client, _ = world.as_role(role)

    assert _visible(client, world.docs) == visible
    for name, doc_id in world.docs.items():
        assert client.get(f"/api/documents/{doc_id}").status_code == (200 if name in visible else 404)


# role -> (PATCH on a foreign document in own department, DELETE, POST /ocr)
@pytest.mark.parametrize(
    "role, edit, delete",
    [
        ("SysAdmin", 200, 204),
        ("DocManager", 200, 204),
        ("Finance", 403, 403),
        ("Controlling", 403, 403),
        ("FinDirector", 403, 403),
        ("HoD", 403, 403),
        ("HR", 404, 403),
        ("TeamCoordinator", 403, 403),
        ("Author", 404, 403),
        ("Viewer", 403, 403),
    ],
)
def test_edit_and_delete_of_a_foreign_document(world, role, edit, delete):
    client, headers = world.as_role(role)
    url = f"/api/documents/{world.docs['it']}"

    assert client.patch(url, json={"title": "X", "rowVersion": 1}, headers=headers).status_code == edit
    assert client.delete(url, headers=headers).status_code == delete


def test_author_sees_and_edits_own_document_only(world):
    client, headers = world.as_user("it.author")

    assert _visible(client, world.docs) == {"it"}
    own = client.patch(f"/api/documents/{world.docs['it']}", json={"title": "X", "rowVersion": 1}, headers=headers)
    foreign = client.patch(f"/api/documents/{world.docs['hr']}", json={"title": "X", "rowVersion": 1}, headers=headers)
    assert (own.status_code, foreign.status_code) == (200, 404)


@pytest.mark.parametrize("role", sorted(rbac_service.ALL_ROLES))
def test_upload_needs_permission_and_copies_the_department(world, role):
    client, headers = world.as_role(role)

    recipient = db.session.scalar(select(Document.created_by).where(Document.id == world.docs["hr"]))
    body = {"type": "contract", "subtype": "nda", "description": "Opis", "recipientId": recipient}

    response = client.post("/api/documents", json=body, headers=headers)

    assert response.status_code == (403 if role == "Viewer" else 201)
    if role != "Viewer":
        assert response.get_json()["author"]["department"]["name"] == "IT"


def test_hod_without_department_sees_no_foreign_documents(world, make_user, make_document):
    make_document(make_user("no.department", roles=("Author",)))
    client, _ = world.as_role("HoD", department=None)

    assert client.get("/api/documents").get_json()["items"] == []


def test_scope_comes_only_from_roles_that_hold_the_permission(world):
    # HoD sees the department, but editing stays limited to own documents.
    client, headers = world.as_role("HoD", "Author")

    assert _visible(client, world.docs) == {"it"}
    assert client.patch(f"/api/documents/{world.docs['it']}", json={"title": "X", "rowVersion": 1}, headers=headers).status_code == 403


def test_user_without_roles_gets_403(world):
    client, _ = world.as_role()

    assert client.get("/api/documents/").status_code == 403


def test_every_scoped_key_and_role_exists_in_the_matrix():
    for key, scopes in document_access_service._SCOPES.items():
        assert set(scopes) <= set(rbac_service.PERMISSION_ROLES[key]), key


def test_audit_has_field_names_but_no_values(world):
    client, headers = world.as_user("it.author")
    client.patch(f"/api/documents/{world.docs['it']}", json={"title": "Tajna Firma", "rowVersion": 1}, headers=headers)

    entry = db.session.scalar(select(AuditLog).where(AuditLog.action == "document.updated"))
    assert entry.resource_id == world.docs["it"]
    assert json.loads(entry.details) == {"fields": ["title"]}


# --- OCR ----------------------------------------------------------------------------------------


@pytest.mark.parametrize("path", ["status", "result"])
def test_ocr_text_is_limited_to_managers_and_the_owner(world, path):
    url = f"/api/ocr/{world.docs['it']}/{path}"

    assert world.as_user("it.author")[0].get(url).status_code == 200
    assert world.as_user("hr.author")[0].get(url).status_code == 404
    assert world.as_role("DocManager", username="doc.manager")[0].get(url).status_code == 200
    for role, username in (("Viewer", "a.viewer"), ("Finance", "a.finance"), ("HoD", "a.hod")):
        assert world.as_role(role, username=username)[0].get(url).status_code == 403


def test_starting_ocr_needs_ocr_retry(world, monkeypatch):
    calls = []
    monkeypatch.setattr(ocr_service, "first_file_path", lambda doc: "/x")
    monkeypatch.setattr(ocr_service.OcrService, "_call_gemini", lambda self, path: calls.append(path) or "text")
    url = f"/api/ocr/{world.docs['it']}"
    author, headers = world.as_user("it.author")
    assert author.post(url, headers=headers).status_code == 403
    assert calls == []

    manager, headers = world.as_role("DocManager")
    assert manager.post(url, headers=headers).status_code == 202
    assert calls == ["/x"]


# --- Workflow -----------------------------------------------------------------------------------


@pytest.fixture
def steps(world, make_user):
    first = make_user("first.approver", roles=("HoD",))
    second = make_user("second.approver", roles=("Finance",))
    workflow = DocumentWorkflow(document_id=world.docs["it"])
    db.session.add(workflow)
    db.session.flush()
    rows = [
        WorkflowStep(workflow_id=workflow.id, step_number=number, assignee_id=user.id)
        for number, user in ((1, first), (2, second))
    ]
    db.session.add_all(rows)
    db.session.commit()
    return [row.id for row in rows]


def test_only_the_assignee_decides_once_and_in_order(world, steps):
    first, first_headers = world.as_user("first.approver")
    second, second_headers = world.as_user("second.approver")
    admin, admin_headers = world.as_role("SysAdmin")
    approve = [f"/api/workflow/{step}/approve" for step in steps]

    assert admin.post(approve[0], headers=admin_headers).status_code == 404
    early = second.post(approve[1], headers=second_headers)
    assert early.status_code == 409 and early.get_json()["error"]["code"] == "invalid_state"
    assert first.post(approve[0], json={"comment": "ok"}, headers=first_headers).status_code == 200
    assert first.post(approve[0], headers=first_headers).status_code == 409
    assert second.post(f"/api/workflow/{steps[1]}/reject", json={}, headers=second_headers).status_code == 200

    decisions = db.session.scalars(select(ApprovalDecision).order_by(ApprovalDecision.decision)).all()
    assert [(d.decision, d.comment) for d in decisions] == [("approved", "ok"), ("rejected", None)]
    assert all(d.user_id for d in decisions)


def test_pending_lists_only_own_steps(world, steps):
    client, _ = world.as_user("first.approver")
    assert [step["id"] for step in client.get("/api/workflow/pending").get_json()] == [steps[0]]

    author, _ = world.as_user("it.author")
    assert author.get("/api/workflow/pending").status_code == 403


def test_workflow_history_follows_document_scope(world, steps):
    url = f"/api/workflow/document/{world.docs['it']}"

    assert world.as_user("it.author")[0].get(url).status_code == 200
    assert world.as_user("hr.author")[0].get(url).status_code == 404
    assert world.as_role("Viewer")[0].get(url).status_code == 403
