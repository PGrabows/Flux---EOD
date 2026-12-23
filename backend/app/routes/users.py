from flask import Blueprint, g, jsonify, make_response, request

from app.services import user_service

users_bp = Blueprint("users", __name__)

# Every route needs a session (default deny in app/security/auth.py); permissions are checked
# in user_service before the body is parsed.


@users_bp.route("/", methods=["GET"], strict_slashes=False)
def list_users():
    return jsonify(user_service.list_users(g.current_user, request.args))


@users_bp.route("/", methods=["POST"], strict_slashes=False)
def create_user():
    user = user_service.create_local_user(
        request.get_json(silent=True), actor=g.current_user, ip_address=request.remote_addr
    )
    return jsonify(user_service.serialize_user(user)), 201


@users_bp.route("/<user_id>", methods=["GET"])
def get_user(user_id):
    return jsonify(user_service.get_user(g.current_user, user_id))


@users_bp.route("/<user_id>", methods=["PUT"])
def update_user(user_id):
    user = user_service.update_user(g.current_user, user_id, request.get_json(silent=True), request.remote_addr)
    return jsonify(user_service.serialize_user(user))


@users_bp.route("/<user_id>/roles", methods=["POST"])
def assign_role(user_id):
    user, _ = user_service.assign_role(
        request.get_json(silent=True), actor=g.current_user, user_id=user_id, ip_address=request.remote_addr
    )
    return jsonify(user_service.serialize_user(user))


@users_bp.route("/<user_id>/roles/<role>", methods=["DELETE"])
def remove_role(user_id, role):
    user = user_service.remove_role(g.current_user, user_id, role, request.remote_addr)
    return jsonify(user_service.serialize_user(user))


@users_bp.route("/<user_id>/unlock", methods=["POST"])
def unlock_user(user_id):
    user_service.unlock_account(actor=g.current_user, user_id=user_id, ip_address=request.remote_addr)
    return make_response("", 204)
