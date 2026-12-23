from flask import Blueprint, g, jsonify, make_response, request

from app.services import attachment_service, document_event_service, document_service

documents_bp = Blueprint("documents", __name__)


@documents_bp.route("/", methods=["GET"], strict_slashes=False)
def list_documents():
    return jsonify(document_service.list_documents(g.current_user, request.args))


@documents_bp.route("/", methods=["POST"], strict_slashes=False)
def create_document():
    document = document_service.create_document(g.current_user, request.get_json(silent=True), request.remote_addr)
    return jsonify(document), 201


@documents_bp.route("/form-dictionaries", methods=["GET"])
def form_dictionaries():
    return jsonify(document_service.form_dictionaries(g.current_user))


@documents_bp.route("/<document_id>", methods=["GET"])
def get_document(document_id):
    return jsonify(document_service.get_details(g.current_user, document_id))


@documents_bp.route("/<document_id>", methods=["PATCH"])
def update_document(document_id):
    return jsonify(
        document_service.update_document(
            g.current_user, document_id, request.get_json(silent=True), request.remote_addr
        )
    )


@documents_bp.route("/<document_id>", methods=["DELETE"])
def delete_document(document_id):
    document_service.delete_document(g.current_user, document_id, request.remote_addr)
    return make_response("", 204)


@documents_bp.route("/<document_id>/history", methods=["GET"])
def document_history(document_id):
    return jsonify(document_event_service.list_history(g.current_user, document_id))


@documents_bp.route("/<document_id>/attachments", methods=["POST"])
def add_attachment(document_id):
    document = attachment_service.add_attachment(
        g.current_user, document_id, request.files.get("file"), request.remote_addr
    )
    return jsonify(document), 201
