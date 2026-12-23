"""departments: users.department_id and documents.department_id

Revision ID: a4c1d7e92b30
Revises: 789111011032
Create Date: 2026-12-22 12:00:00

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'a4c1d7e92b30'
down_revision = '789111011032'
branch_labels = None
depends_on = None

# Not batch mode: it would copy and DROP the table, and with PRAGMA foreign_keys=ON dropping
# `users` cascades to user_roles and user_sessions. ADD COLUMN keeps the table in place.
TABLES = ('users', 'documents')


def upgrade():
    op.create_table('departments',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('name', sa.String(length=100), nullable=False),
    sa.Column('name_key', sa.String(length=100), nullable=False),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_departments')),
    sa.UniqueConstraint('name_key', name=op.f('uq_departments_name_key'))
    )
    for table in TABLES:
        op.execute(
            f"ALTER TABLE {table} ADD COLUMN department_id VARCHAR(36) "
            f"CONSTRAINT fk_{table}_department_id_departments REFERENCES departments (id)"
        )
        op.create_index(op.f(f'ix_{table}_department_id'), table, ['department_id'], unique=False)


def downgrade():
    for table in TABLES:
        op.drop_index(op.f(f'ix_{table}_department_id'), table_name=table)
        op.execute(f"ALTER TABLE {table} DROP COLUMN department_id")
    op.drop_table('departments')
