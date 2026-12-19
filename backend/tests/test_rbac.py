import re
from pathlib import Path

import pytest
from sqlalchemy import func, select

from app.errors import PermissionDeniedError
from app.extensions import db
from app.models.user import Permission, Role, RolePermission
from app.services import rbac_service
from app.services.authorization_service import get_permission_keys, get_role_names, require_permission

MATRIX = Path(__file__).resolve().parents[2] / "docs" / "RBAC_Permissions_Matrix.md"


def _counts():
    return tuple(db.session.scalar(select(func.count()).select_from(model)) for model in (Role, Permission, RolePermission))


def test_seed_is_idempotent(app):
    first = rbac_service.seed_rbac()
    db.session.commit()
    counts = _counts()
    second = rbac_service.seed_rbac()
    db.session.commit()

    assert first["roles"] == 10 and first["permissions"] == len(rbac_service.PERMISSION_ROLES)
    assert second == {"roles": 0, "permissions": 0, "links": 0}
    assert _counts() == counts


def test_role_codes_have_no_spaces(app):
    assert all(" " not in role for role in rbac_service.ALL_ROLES)
    assert "TeamCoordinator" in rbac_service.ALL_ROLES


@pytest.mark.skipif(not MATRIX.exists(), reason="RBAC matrix not available")
def test_permission_keys_match_matrix():
    text = MATRIX.read_text(encoding="utf-8")
    block = text.split("## Recommended Permission Keys", 1)[1].split("```")[1]
    keys = set(re.findall(r"^[a-z][a-z:-]+$", block, flags=re.MULTILINE))

    assert keys == set(rbac_service.PERMISSION_ROLES)


def test_user_and_role_administration_is_sysadmin_only():
    for key in ("users:view", "users:create", "users:edit", "users:delete", "roles:assign", "roles:manage"):
        assert rbac_service.PERMISSION_ROLES[key] == ("SysAdmin",)


def test_permissions_are_union_of_roles(make_user):
    user = make_user(roles=("Author", "HR"))

    keys = get_permission_keys(user)
    assert get_role_names(user) == ["Author", "HR"]
    assert "ocr:status:view" in keys  # Author
    assert "erp:settings:manage" in keys  # HR
    assert "users:view" not in keys
    assert keys == sorted(set(keys))


def test_require_permission(make_user):
    admin = make_user("anna.admin", roles=("SysAdmin",))
    viewer = make_user("jan.viewer", roles=("Viewer",))

    require_permission(admin, "users:edit")
    with pytest.raises(PermissionDeniedError):
        require_permission(viewer, "documents:upload")
    with pytest.raises(PermissionDeniedError):
        require_permission(None, "documents:view")


def test_inactive_user_has_no_permissions(make_user):
    admin = make_user("anna.admin", roles=("SysAdmin",), is_active=False)

    with pytest.raises(PermissionDeniedError):
        require_permission(admin, "users:edit")


def test_seed_rbac_cli(app):
    runner = app.test_cli_runner()

    first = runner.invoke(args=["auth", "seed-rbac"])
    second = runner.invoke(args=["auth", "seed-rbac"])

    assert first.exit_code == 0 and "10 roles" in first.output
    assert second.exit_code == 0 and "0 roles, 0 permissions, 0 role-permission links" in second.output
