"""Roles and permission keys from docs/RBAC_Permissions_Matrix.md and an idempotent seed.

Both ✓ and ⊘ in the matrix grant the key; ownership/department/team scoping (⊘) is a
resource-level check in the services that use the key, not part of RBAC data.

Role names are codes without spaces (the matrix's "Team Coordinator" is ``TeamCoordinator``);
the frontend maps them to labels.
"""

from sqlalchemy import select

from app.extensions import db
from app.models.user import Permission, Role, RolePermission

ALL_ROLES = (
    "SysAdmin",
    "DocManager",
    "Finance",
    "Controlling",
    "FinDirector",
    "HoD",
    "HR",
    "TeamCoordinator",
    "Author",
    "Viewer",
)

ROLE_DESCRIPTIONS = {
    "SysAdmin": "Full system administration: users, roles, integrations, audit logs, system settings",
    "DocManager": "Document operations manager: document types, statuses, workflows, OCR, notifications",
    "Finance": "Finance department: creates, reviews and processes financial documents",
    "Controlling": "Controlling department: reviews and validates financial data",
    "FinDirector": "Finance Director: final financial approver",
    "HoD": "Head of Department: departmental approver",
    "HR": "HR department: full access to the ERP section",
    "TeamCoordinator": "Team-level coordinator for leave/illness requests and work hours",
    "Author": "Document creator: creates, uploads and edits own documents",
    "Viewer": "Read-only access to authorized documents",
}


def _all_except(*excluded: str) -> tuple[str, ...]:
    return tuple(role for role in ALL_ROLES if role not in excluded)


_FINANCE_APPROVERS = ("SysAdmin", "DocManager", "Finance", "Controlling", "FinDirector", "HoD", "HR", "TeamCoordinator")

# Permission key -> roles granted (✓ or ⊘) in docs/RBAC_Permissions_Matrix.md.
PERMISSION_ROLES: dict[str, tuple[str, ...]] = {
    # Document management
    "documents:view": ALL_ROLES,
    "documents:upload": _all_except("Viewer"),
    "documents:edit": _all_except("TeamCoordinator", "Viewer"),
    "documents:delete": ("SysAdmin", "DocManager"),
    "documents:download": ALL_ROLES,
    "documents:preview": ALL_ROLES,
    "document-types:manage": ("SysAdmin", "DocManager"),
    "document-statuses:manage": ("SysAdmin", "DocManager"),
    # Workflow & approvals
    "workflow:submit": _all_except("Viewer"),
    "workflow:approve": _FINANCE_APPROVERS,
    "workflow:reject": _FINANCE_APPROVERS,
    "workflow:history:view": _all_except("Viewer"),
    "workflow:steps:configure": ("SysAdmin", "DocManager"),
    "workflow:tasks:reassign": ("SysAdmin", "DocManager", "FinDirector"),
    # User & role administration
    "users:view": ("SysAdmin",),
    "users:create": ("SysAdmin",),
    "users:edit": ("SysAdmin",),
    "users:delete": ("SysAdmin",),
    "roles:assign": ("SysAdmin",),
    "roles:manage": ("SysAdmin",),
    "permissions:manage": ("SysAdmin",),
    "profile:edit": ALL_ROLES,
    # OCR & background jobs
    "ocr:status:view": ("SysAdmin", "DocManager", "Author"),
    "ocr:retry": ("SysAdmin", "DocManager"),
    "ocr:cancel": ("SysAdmin", "DocManager"),
    "ocr:settings:manage": ("SysAdmin",),
    # Integrations
    "integrations:view": ("SysAdmin",),
    "integrations:configure": ("SysAdmin",),
    "integrations:sync": ("SysAdmin",),
    # Audit & system
    "audit:view": ("SysAdmin", "DocManager", "FinDirector"),
    "audit:export": ("SysAdmin",),
    "dashboard:view": _all_except("Viewer"),
    "settings:manage": ("SysAdmin",),
    "notifications:manage": ("SysAdmin", "DocManager"),
    # ERP (the matrix lists only HR and Team Coordinator)
    "erp:leave:view": ("HR", "TeamCoordinator"),
    "erp:leave:approve": ("HR", "TeamCoordinator"),
    "erp:leave:reject": ("HR", "TeamCoordinator"),
    "erp:illness:view": ("HR", "TeamCoordinator"),
    "erp:illness:approve": ("HR", "TeamCoordinator"),
    "erp:illness:reject": ("HR", "TeamCoordinator"),
    "erp:work-hours:view": ("HR", "TeamCoordinator"),
    "erp:work-hours:edit": ("HR", "TeamCoordinator"),
    "erp:work-hours:approve": ("HR", "TeamCoordinator"),
    "erp:requests:escalate": ("HR",),
    "erp:dashboard:view": ("HR", "TeamCoordinator"),
    "erp:settings:manage": ("HR",),
}


def seed_rbac() -> dict[str, int]:
    """Create missing roles, permissions and role-permission links. Never removes anything.

    Returns the number of created rows per kind. The caller commits.
    """
    created = {"roles": 0, "permissions": 0, "links": 0}

    roles = {role.name: role for role in db.session.scalars(select(Role))}
    for name in ALL_ROLES:
        if name not in roles:
            roles[name] = Role(name=name, description=ROLE_DESCRIPTIONS[name])
            db.session.add(roles[name])
            created["roles"] += 1

    permissions = {permission.name: permission for permission in db.session.scalars(select(Permission))}
    for key in PERMISSION_ROLES:
        if key not in permissions:
            permissions[key] = Permission(name=key)
            db.session.add(permissions[key])
            created["permissions"] += 1
    db.session.flush()

    existing_links = {
        tuple(row) for row in db.session.execute(select(RolePermission.role_id, RolePermission.permission_id))
    }
    for key, role_names in PERMISSION_ROLES.items():
        for role_name in role_names:
            link = (roles[role_name].id, permissions[key].id)
            if link not in existing_links:
                db.session.add(RolePermission(role_id=link[0], permission_id=link[1]))
                existing_links.add(link)
                created["links"] += 1
    db.session.flush()
    return created
