from flask import Blueprint, g, jsonify, make_response, request

from app.schemas.auth import AuthSessionResponse, ChangePasswordRequest, LoginRequest
from app.security.auth import clear_session_cookie, ensure_authenticated, login_required, set_session_cookie
from app.services import auth_service

auth_bp = Blueprint("auth", __name__)


def _session_body(session) -> dict:
    context = auth_service.get_current_user_context(session)
    return AuthSessionResponse.model_validate(context).model_dump(mode="json", by_alias=True)


@auth_bp.route("/login", methods=["POST"])
def login():
    payload = LoginRequest.model_validate(request.get_json(silent=True))
    raw_token, session = auth_service.login(
        payload.username,
        payload.password,
        request.remote_addr,
        request.user_agent.string,
        previous_session=g.current_session,
    )
    response = jsonify(_session_body(session))
    set_session_cookie(response, raw_token)
    return response


@auth_bp.route("/logout", methods=["POST"])
def logout():
    # Without a valid session: 401, and the stale cookie is cleared by the after_request hook.
    ensure_authenticated()
    auth_service.logout(g.current_session, request.remote_addr)
    response = make_response("", 204)
    clear_session_cookie(response)
    return response


@auth_bp.route("/me", methods=["GET"])
@login_required
def me():
    return jsonify(_session_body(g.current_session))


@auth_bp.route("/password", methods=["POST"])
@login_required
def change_password():
    payload = ChangePasswordRequest.model_validate(request.get_json(silent=True))
    raw_token, session = auth_service.change_password(
        g.current_session,
        payload.current_password,
        payload.new_password,
        request.remote_addr,
        request.user_agent.string,
    )
    # All sessions were revoked; this browser continues with a new session (new CSRF token).
    response = jsonify(_session_body(session))
    set_session_cookie(response, raw_token)
    return response
