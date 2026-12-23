from flask import Blueprint, g, jsonify

from app.services.ocr_service import OcrService

ocr_bp = Blueprint("ocr", __name__)
ocr_service = OcrService()


@ocr_bp.route("/<doc_id>", methods=["POST"])
def start_ocr(doc_id):
    return jsonify(ocr_service.start_ocr(g.current_user, doc_id)), 202


@ocr_bp.route("/<doc_id>/status", methods=["GET"])
def ocr_status(doc_id):
    return jsonify(ocr_service.get_ocr_status(g.current_user, doc_id))


@ocr_bp.route("/<doc_id>/result", methods=["GET"])
def ocr_result(doc_id):
    return jsonify(ocr_service.get_ocr_result(g.current_user, doc_id))
