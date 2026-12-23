from flask import Blueprint, g, jsonify, make_response, request, send_file

from app.services import attachment_service, document_event_service, document_service, search_service

documents_bp = Blueprint("documents", __name__)


@documents_bp.route("/", methods=["GET"], strict_slashes=False)
def list_documents():
    return jsonify(document_service.list_documents(g.current_user, request.args))


@documents_bp.route("/", methods=["POST"], strict_slashes=False)
def create_document():
    document = document_service.create_document(g.current_user, request.get_json(silent=True), request.remote_addr)
    return jsonify(document), 201


@documents_bp.route("/facets", methods=["GET"])
def facets():
    return jsonify(search_service.facets(g.current_user))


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
        g.current_user, document_id, _read_files, request.remote_addr
    )
    return jsonify(document), 201


@documents_bp.route("/<document_id>/attachments/<attachment_id>/versions", methods=["POST"])
def replace_attachment(document_id, attachment_id):
    document = attachment_service.replace_attachment(
        g.current_user, document_id, attachment_id, _read_files, request.remote_addr
    )
    return jsonify(document), 201


@documents_bp.route("/<document_id>/attachments/<attachment_id>", methods=["DELETE"])
def delete_attachment(document_id, attachment_id):
    return jsonify(
        attachment_service.delete_attachment(g.current_user, document_id, attachment_id, request.remote_addr)
    )


@documents_bp.route("/<document_id>/attachments/<attachment_id>/preview", methods=["GET"])
def preview_attachment(document_id, attachment_id):
    return _send(attachment_service.get_preview(g.current_user, document_id, attachment_id), as_attachment=False)


@documents_bp.route("/<document_id>/attachments/<attachment_id>/download", methods=["GET"])
def download_attachment(document_id, attachment_id):
    content = attachment_service.get_download(g.current_user, document_id, attachment_id, request.remote_addr)
    return _send(content, as_attachment=True)


def _read_files():
    return request.files.getlist("file")


def _send(content: attachment_service.FileContent, *, as_attachment: bool):
    response = send_file(
        content.path, mimetype=content.mime_type, as_attachment=as_attachment, download_name=content.file_name
    )
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response
