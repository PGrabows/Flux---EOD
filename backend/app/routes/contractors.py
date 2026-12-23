from flask import Blueprint, g, jsonify, request

from app.services import contractor_service

contractors_bp = Blueprint("contractors", __name__)


@contractors_bp.route("/", methods=["POST"], strict_slashes=False)
def create_contractor():
    contractor = contractor_service.create_contractor(
        g.current_user, request.get_json(silent=True), request.remote_addr
    )
    return jsonify(contractor), 201
