from flask import Blueprint, g, jsonify, request

from app.services.workflow_service import WorkflowService

workflow_bp = Blueprint("workflow", __name__)
workflow_service = WorkflowService()


@workflow_bp.route("/pending", methods=["GET"])
def pending_approvals():
    return jsonify(workflow_service.get_pending_approvals(g.current_user))


@workflow_bp.route("/<step_id>/approve", methods=["POST"])
def approve(step_id):
    workflow_service.approve_step(g.current_user, step_id, request.get_json(silent=True), request.remote_addr)
    return jsonify({"message": "Approved"}), 200


@workflow_bp.route("/<step_id>/reject", methods=["POST"])
def reject(step_id):
    workflow_service.reject_step(g.current_user, step_id, request.get_json(silent=True), request.remote_addr)
    return jsonify({"message": "Rejected"}), 200


@workflow_bp.route("/document/<doc_id>", methods=["GET"])
def document_history(doc_id):
    return jsonify(workflow_service.get_document_history(g.current_user, doc_id))
