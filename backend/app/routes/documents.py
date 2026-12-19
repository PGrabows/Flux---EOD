from flask import Blueprint, g, jsonify, request

from app.errors import ValidationFailedError
from app.services.document_service import DocumentService

documents_bp = Blueprint("documents", __name__)
document_service = DocumentService()


@documents_bp.route("/", methods=["GET"])
def list_documents():
    documents = document_service.list_documents()
    return jsonify(documents)


@documents_bp.route("/<doc_id>", methods=["GET"])
def get_document(doc_id):
    document = document_service.get_document(doc_id)
    if not document:
        return jsonify({"error": "Not found"}), 404
    return jsonify(document)


@documents_bp.route("/", methods=["POST"])
def upload_document():
    if "file" not in request.files:
        raise ValidationFailedError("file", "No file provided.")
    document = document_service.upload_document(request.files["file"], g.current_user.id)
    return jsonify(document), 201


@documents_bp.route("/<doc_id>", methods=["PUT"])
def update_document(doc_id):
    return jsonify(document_service.update_document(doc_id, request.get_json(silent=True)))


@documents_bp.route("/<doc_id>", methods=["DELETE"])
def delete_document(doc_id):
    success = document_service.delete_document(doc_id)
    if not success:
        return jsonify({"error": "Not found"}), 404
    return jsonify({"message": "Deleted"}), 200
