from flask import Blueprint, g, jsonify, request

from app.services import department_service

departments_bp = Blueprint("departments", __name__)


@departments_bp.route("/", methods=["GET"], strict_slashes=False)
def list_departments():
    return jsonify(department_service.list_departments(g.current_user))


@departments_bp.route("/", methods=["POST"], strict_slashes=False)
def create_department():
    department = department_service.create_department(
        g.current_user, request.get_json(silent=True), request.remote_addr
    )
    return jsonify(department), 201


@departments_bp.route("/<department_id>", methods=["PUT"])
def rename_department(department_id):
    return jsonify(
        department_service.rename_department(
            g.current_user, department_id, request.get_json(silent=True), request.remote_addr
        )
    )
