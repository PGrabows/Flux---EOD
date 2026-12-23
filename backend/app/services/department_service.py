"""Departments (organizational units). They drive the department scope of documents (HoD)."""

from typing import Any

from sqlalchemy import select

from app.errors import NotFoundError, ValidationFailedError
from app.extensions import db
from app.models.user import Department, User
from app.schemas.department import DepartmentRequest, DepartmentResponse
from app.services import audit_service
from app.services.authorization_service import require_permission


def serialize_department(department: Department) -> dict:
    return DepartmentResponse.model_validate(department).model_dump()


def find_department(department_id: str, field: str = "departmentId") -> Department:
    department = db.session.get(Department, department_id)
    if department is None:
        raise ValidationFailedError(field, "Unknown department.")
    return department


def list_departments(actor: User) -> dict:
    require_permission(actor, "users:view")
    departments = db.session.scalars(select(Department).order_by(Department.name_key))
    return {"items": [serialize_department(department) for department in departments]}


def create_department(actor: User, data: Any, ip_address: str | None = None) -> dict:
    require_permission(actor, "users:edit")
    name, name_key = _free_name(data)
    department = Department(name=name, name_key=name_key)
    db.session.add(department)
    db.session.flush()
    _audit("department.created", actor, department, ip_address)
    db.session.commit()
    return serialize_department(department)


def rename_department(actor: User, department_id: str, data: Any, ip_address: str | None = None) -> dict:
    require_permission(actor, "users:edit")
    department = db.session.get(Department, department_id)
    if department is None:
        raise NotFoundError("Department not found.")
    name, name_key = _free_name(data, except_id=department.id)
    if name != department.name:
        department.name, department.name_key = name, name_key
        _audit("department.renamed", actor, department, ip_address)
    db.session.commit()
    return serialize_department(department)


def _free_name(data: Any, except_id: str | None = None) -> tuple[str, str]:
    """Name with collapsed whitespace and its case-insensitive key; 422 when taken."""
    name = " ".join(DepartmentRequest.model_validate(data).name.split())
    name_key = name.lower()
    existing = db.session.scalar(select(Department.id).where(Department.name_key == name_key))
    if existing is not None and existing != except_id:
        raise ValidationFailedError("name", "A department with this name already exists.")
    return name, name_key


def _audit(action: str, actor: User, department: Department, ip_address: str | None) -> None:
    audit_service.record(
        action,
        user_id=actor.id,
        resource_type="department",
        resource_id=department.id,
        details={"name": department.name},
        ip_address=ip_address,
    )
