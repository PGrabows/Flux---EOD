from sqlalchemy import select, update

from app.errors import InvalidStateError, NotFoundError
from app.extensions import db
from app.models.user import User
from app.models.workflow import ApprovalDecision, DocumentWorkflow, WorkflowStep
from app.schemas.workflow import DecisionRequest
from app.services import audit_service
from app.services.authorization_service import require_permission
from app.services.document_access_service import get_document


class WorkflowService:
    """Only the step's assignee decides. The full approval process is a later phase."""

    def get_pending_approvals(self, actor: User) -> list:
        require_permission(actor, "workflow:approve")
        query = (
            select(WorkflowStep)
            .where(WorkflowStep.status == "pending", WorkflowStep.assignee_id == actor.id)
            .order_by(WorkflowStep.created_at, WorkflowStep.id)
        )
        return [self._serialize_step(step) for step in db.session.scalars(query)]

    def approve_step(self, actor: User, step_id: str, data, ip_address: str | None = None) -> None:
        require_permission(actor, "workflow:approve")
        self._decide(actor, step_id, "approved", data, ip_address)

    def reject_step(self, actor: User, step_id: str, data, ip_address: str | None = None) -> None:
        require_permission(actor, "workflow:reject")
        self._decide(actor, step_id, "rejected", data, ip_address)

    def _decide(self, actor: User, step_id: str, decision: str, data, ip_address: str | None) -> None:
        request = DecisionRequest.model_validate(data if data is not None else {})
        step = db.session.get(WorkflowStep, step_id)
        if step is None or step.assignee_id != actor.id:
            raise NotFoundError("Workflow step not found.")
        earlier_open = select(WorkflowStep.id).where(
            WorkflowStep.workflow_id == step.workflow_id,
            WorkflowStep.step_number < step.step_number,
            WorkflowStep.status != "approved",
        )
        if db.session.scalar(earlier_open.limit(1)) is not None:
            raise InvalidStateError("An earlier step is not approved yet.")
        # Conditional update: of two simultaneous decisions only one succeeds.
        result = db.session.execute(
            update(WorkflowStep)
            .where(WorkflowStep.id == step.id, WorkflowStep.status == "pending")
            .values(status=decision)
        )
        if result.rowcount != 1:
            raise InvalidStateError("This step has already been decided.")
        db.session.add(
            ApprovalDecision(workflow_step_id=step.id, user_id=actor.id, decision=decision, comment=request.comment)
        )
        audit_service.record(
            f"workflow.step.{decision}",
            user_id=actor.id,
            resource_type="workflow_step",
            resource_id=step.id,
            ip_address=ip_address,
        )
        db.session.commit()

    def get_document_history(self, actor: User, doc_id: str) -> list:
        document = get_document(actor, "workflow:history:view", doc_id)
        query = (
            select(ApprovalDecision)
            .join(WorkflowStep, ApprovalDecision.workflow_step_id == WorkflowStep.id)
            .join(DocumentWorkflow, WorkflowStep.workflow_id == DocumentWorkflow.id)
            .where(DocumentWorkflow.document_id == document.id)
            .order_by(ApprovalDecision.created_at, ApprovalDecision.id)
        )
        return [self._serialize_decision(decision) for decision in db.session.scalars(query)]

    def _serialize_step(self, step: WorkflowStep) -> dict:
        return {
            "id": step.id,
            "workflow_id": step.workflow_id,
            "step_number": step.step_number,
            "assignee_id": step.assignee_id,
            "status": step.status,
            "created_at": step.created_at.isoformat() if step.created_at else None,
        }

    def _serialize_decision(self, decision: ApprovalDecision) -> dict:
        return {
            "id": decision.id,
            "workflow_step_id": decision.workflow_step_id,
            "user_id": decision.user_id,
            "decision": decision.decision,
            "comment": decision.comment,
            "created_at": decision.created_at.isoformat() if decision.created_at else None,
        }
