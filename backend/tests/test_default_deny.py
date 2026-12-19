"""Default deny: every route except health, login and logout requires a session."""

import re

import pytest

from app import create_app
from app.security.auth import is_public_endpoint

_APP = create_app("testing")
PROTECTED = sorted(
    (method, re.sub(r"<[^>]+>", "x", rule.rule))
    for rule in _APP.url_map.iter_rules()
    if not is_public_endpoint(rule.endpoint)
    for method in rule.methods - {"HEAD", "OPTIONS"}
)


def test_public_endpoints_are_only_health_login_logout():
    public = {rule.endpoint for rule in _APP.url_map.iter_rules() if is_public_endpoint(rule.endpoint)}

    assert public == {"health.health", "auth.login", "auth.logout"}
    assert len(PROTECTED) > 10


@pytest.mark.parametrize("method, path", PROTECTED)
def test_protected_route_requires_session(client, method, path):
    # A state-changing request with a foreign Origin and no CSRF token still gets 401 first.
    response = client.open(path, method=method, json={}, headers={"Origin": "https://evil.example"})

    assert response.status_code == 401, (method, path)
    assert response.get_json()["error"]["code"] == "not_authenticated"


@pytest.mark.parametrize("method", ["GET", "POST", "DELETE"])
def test_unknown_url_is_404_not_csrf_or_401(client, method):
    response = client.open("/api/does-not-exist", method=method, headers={"Origin": "https://evil.example"})

    assert response.status_code == 404
    assert response.get_json()["error"]["code"] == "not_found"


def test_wrong_method_is_405_before_auth(client):
    response = client.delete("/api/auth/me", headers={"Origin": "https://evil.example"})

    assert response.status_code == 405
