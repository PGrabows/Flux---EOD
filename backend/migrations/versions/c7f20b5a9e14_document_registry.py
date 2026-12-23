"""document registry: numbers, metadata, attachments with versions, parties, events

Replaces the first draft of the document tables. It was never used, so nothing is converted:
the migration stops without changing anything if one of the replaced tables has rows.

Revision ID: c7f20b5a9e14
Revises: a4c1d7e92b30
Create Date: 2026-12-22 15:00:00

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = 'c7f20b5a9e14'
down_revision = 'a4c1d7e92b30'
branch_labels = None
depends_on = None

# Tables that stay but reference `documents`.
REFERENCING_TABLES = ('ocr_jobs', 'document_workflows')


def _require_empty(*tables):
    connection = op.get_bind()
    used = [table for table in tables if connection.scalar(sa.text(f"SELECT 1 FROM {table} LIMIT 1"))]
    if used:
        raise RuntimeError(
            f"Migration {revision} stopped, nothing was changed: {', '.join(used)} not empty. "
            "It recreates the document tables without converting data; back up the database and decide "
            "what to do with these rows first."
        )


def _drop_references():
    for table in REFERENCING_TABLES:
        with op.batch_alter_table(table) as batch_op:
            batch_op.drop_constraint(f'fk_{table}_document_id_documents', type_='foreignkey')


def _create_references():
    for table in REFERENCING_TABLES:
        with op.batch_alter_table(table) as batch_op:
            batch_op.create_foreign_key(
                f'fk_{table}_document_id_documents', 'documents', ['document_id'], ['id']
            )


def upgrade():
    _require_empty('documents', 'document_versions', 'document_types', 'document_statuses')
    _drop_references()
    for table in ('document_versions', 'documents', 'document_types', 'document_statuses'):
        op.drop_table(table)

    op.create_table('document_sequences',
    sa.Column('year', sa.Integer(), autoincrement=False, nullable=False),
    sa.Column('last_value', sa.Integer(), nullable=False),
    sa.PrimaryKeyConstraint('year', name=op.f('pk_document_sequences'))
    )
    op.create_table('document_statuses',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('code', sa.String(length=50), nullable=False),
    sa.Column('name', sa.String(length=100), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_statuses')),
    sa.UniqueConstraint('code', name=op.f('uq_document_statuses_code'))
    )
    op.create_table('document_types',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('code', sa.String(length=50), nullable=False),
    sa.Column('name', sa.String(length=100), nullable=False),
    sa.Column('parent_id', sa.String(length=36), nullable=True),
    sa.Column('initial_status_id', sa.String(length=36), nullable=True),
    sa.ForeignKeyConstraint(['initial_status_id'], ['document_statuses.id'], name=op.f('fk_document_types_initial_status_id_document_statuses')),
    sa.ForeignKeyConstraint(['parent_id'], ['document_types.id'], name=op.f('fk_document_types_parent_id_document_types')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_types')),
    sa.UniqueConstraint('code', name=op.f('uq_document_types_code'))
    )
    with op.batch_alter_table('document_types', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_document_types_parent_id'), ['parent_id'], unique=False)

    op.create_table('contractors',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('name', sa.String(length=200), nullable=False),
    sa.Column('name_normalized', sa.String(length=200), nullable=False),
    sa.Column('nip', sa.String(length=10), nullable=True),
    sa.Column('created_by', sa.String(length=36), nullable=False),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.ForeignKeyConstraint(['created_by'], ['users.id'], name=op.f('fk_contractors_created_by_users')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_contractors')),
    sa.UniqueConstraint('nip', name=op.f('uq_contractors_nip'))
    )
    with op.batch_alter_table('contractors', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_contractors_name_normalized'), ['name_normalized'], unique=False)

    op.create_table('documents',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('number', sa.String(length=20), nullable=False),
    sa.Column('title', sa.String(length=255), nullable=False),
    sa.Column('description', sa.Text(), nullable=True),
    sa.Column('archive_number', sa.String(length=50), nullable=True),
    sa.Column('external_number', sa.String(length=100), nullable=True),
    sa.Column('document_date', sa.Date(), nullable=True),
    sa.Column('search_text', sa.Text(), nullable=False),
    sa.Column('type_id', sa.String(length=36), nullable=False),
    sa.Column('subtype_id', sa.String(length=36), nullable=True),
    sa.Column('status_id', sa.String(length=36), nullable=False),
    sa.Column('registered_at', sa.Date(), nullable=False),
    sa.Column('created_by', sa.String(length=36), nullable=False),
    sa.Column('recipient_id', sa.String(length=36), nullable=True),
    sa.Column('department_id', sa.String(length=36), nullable=True),
    sa.Column('currency', sa.String(length=3), nullable=True),
    sa.Column('net_minor', sa.BigInteger(), nullable=True),
    sa.Column('vat_rate', sa.Integer(), nullable=True),
    sa.Column('gross_minor', sa.BigInteger(), nullable=True),
    sa.Column('payment_due_date', sa.Date(), nullable=True),
    sa.Column('po_code', sa.String(length=20), nullable=True),
    sa.Column('po_amount_minor', sa.BigInteger(), nullable=True),
    sa.Column('budget_code', sa.String(length=30), nullable=True),
    sa.Column('budget_note', sa.String(length=1000), nullable=True),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.Column('updated_at', sa.DateTime(), nullable=False),
    sa.Column('deleted_at', sa.DateTime(), nullable=True),
    sa.Column('deleted_by', sa.String(length=36), nullable=True),
    sa.Column('row_version', sa.Integer(), nullable=False),
    sa.CheckConstraint('gross_minor >= 0', name=op.f('ck_documents_gross_minor')),
    sa.CheckConstraint('net_minor >= 0', name=op.f('ck_documents_net_minor')),
    sa.CheckConstraint('po_amount_minor >= 0', name=op.f('ck_documents_po_amount_minor')),
    sa.CheckConstraint('vat_rate BETWEEN 0 AND 100', name=op.f('ck_documents_vat_rate')),
    sa.ForeignKeyConstraint(['created_by'], ['users.id'], name=op.f('fk_documents_created_by_users')),
    sa.ForeignKeyConstraint(['deleted_by'], ['users.id'], name=op.f('fk_documents_deleted_by_users')),
    sa.ForeignKeyConstraint(['department_id'], ['departments.id'], name=op.f('fk_documents_department_id_departments')),
    sa.ForeignKeyConstraint(['recipient_id'], ['users.id'], name=op.f('fk_documents_recipient_id_users')),
    sa.ForeignKeyConstraint(['status_id'], ['document_statuses.id'], name=op.f('fk_documents_status_id_document_statuses')),
    sa.ForeignKeyConstraint(['subtype_id'], ['document_types.id'], name=op.f('fk_documents_subtype_id_document_types')),
    sa.ForeignKeyConstraint(['type_id'], ['document_types.id'], name=op.f('fk_documents_type_id_document_types')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_documents')),
    sa.UniqueConstraint('number', name=op.f('uq_documents_number'))
    )
    with op.batch_alter_table('documents', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_documents_created_by'), ['created_by'], unique=False)
        batch_op.create_index('ix_documents_deleted_at_updated_at', ['deleted_at', 'updated_at'], unique=False)
        batch_op.create_index(batch_op.f('ix_documents_department_id'), ['department_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_documents_recipient_id'), ['recipient_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_documents_registered_at'), ['registered_at'], unique=False)
        batch_op.create_index(batch_op.f('ix_documents_status_id'), ['status_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_documents_subtype_id'), ['subtype_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_documents_type_id'), ['type_id'], unique=False)

    op.create_table('document_attachments',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('document_id', sa.String(length=36), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('created_by', sa.String(length=36), nullable=False),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.Column('deleted_at', sa.DateTime(), nullable=True),
    sa.ForeignKeyConstraint(['created_by'], ['users.id'], name=op.f('fk_document_attachments_created_by_users')),
    sa.ForeignKeyConstraint(['document_id'], ['documents.id'], name=op.f('fk_document_attachments_document_id_documents')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_attachments'))
    )
    with op.batch_alter_table('document_attachments', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_document_attachments_document_id'), ['document_id'], unique=False)

    op.create_table('document_events',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('document_id', sa.String(length=36), nullable=False),
    sa.Column('at', sa.DateTime(), nullable=False),
    sa.Column('actor_id', sa.String(length=36), nullable=False),
    sa.Column('action', sa.String(length=50), nullable=False),
    sa.Column('changes', sa.JSON(), nullable=True),
    sa.Column('note', sa.String(length=1000), nullable=True),
    sa.ForeignKeyConstraint(['actor_id'], ['users.id'], name=op.f('fk_document_events_actor_id_users')),
    sa.ForeignKeyConstraint(['document_id'], ['documents.id'], name=op.f('fk_document_events_document_id_documents')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_events'))
    )
    with op.batch_alter_table('document_events', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_document_events_document_id'), ['document_id'], unique=False)

    op.create_table('document_parties',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('document_id', sa.String(length=36), nullable=False),
    sa.Column('role', sa.String(length=20), nullable=False),
    sa.Column('contractor_id', sa.String(length=36), nullable=False),
    sa.Column('name', sa.String(length=200), nullable=False),
    sa.Column('nip', sa.String(length=10), nullable=True),
    sa.ForeignKeyConstraint(['contractor_id'], ['contractors.id'], name=op.f('fk_document_parties_contractor_id_contractors')),
    sa.ForeignKeyConstraint(['document_id'], ['documents.id'], name=op.f('fk_document_parties_document_id_documents')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_parties')),
    sa.UniqueConstraint('document_id', 'role', name=op.f('uq_document_parties_document_id_role'))
    )
    with op.batch_alter_table('document_parties', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_document_parties_contractor_id'), ['contractor_id'], unique=False)

    op.create_table('document_versions',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('attachment_id', sa.String(length=36), nullable=False),
    sa.Column('version_number', sa.Integer(), nullable=False),
    sa.Column('storage_key', sa.String(length=255), nullable=False),
    sa.Column('file_name', sa.String(length=255), nullable=False),
    sa.Column('mime_type', sa.String(length=100), nullable=False),
    sa.Column('size_bytes', sa.Integer(), nullable=False),
    sa.Column('sha256', sa.String(length=64), nullable=False),
    sa.Column('uploaded_by', sa.String(length=36), nullable=False),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.ForeignKeyConstraint(['attachment_id'], ['document_attachments.id'], name=op.f('fk_document_versions_attachment_id_document_attachments')),
    sa.ForeignKeyConstraint(['uploaded_by'], ['users.id'], name=op.f('fk_document_versions_uploaded_by_users')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_versions')),
    sa.UniqueConstraint('attachment_id', 'version_number', name=op.f('uq_document_versions_attachment_id_version_number')),
    sa.UniqueConstraint('storage_key', name=op.f('uq_document_versions_storage_key'))
    )

    _create_references()


def downgrade():
    # Types and statuses are only seeded, so they may be dropped with rows.
    _require_empty('documents', 'contractors')
    _drop_references()
    for table in (
        'document_versions', 'document_parties', 'document_events', 'document_attachments',
        'documents', 'contractors', 'document_types', 'document_statuses', 'document_sequences',
    ):
        op.drop_table(table)

    op.create_table('document_statuses',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('name', sa.String(length=50), nullable=False),
    sa.Column('description', sa.String(length=255), nullable=True),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_statuses')),
    sa.UniqueConstraint('name', name=op.f('uq_document_statuses_name'))
    )
    op.create_table('document_types',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('name', sa.String(length=100), nullable=False),
    sa.Column('description', sa.String(length=255), nullable=True),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_types')),
    sa.UniqueConstraint('name', name=op.f('uq_document_types_name'))
    )
    op.create_table('documents',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('filename', sa.String(length=255), nullable=False),
    sa.Column('storage_path', sa.String(length=500), nullable=False),
    sa.Column('file_size', sa.Integer(), nullable=True),
    sa.Column('mime_type', sa.String(length=100), nullable=True),
    sa.Column('uploaded_by', sa.String(length=36), nullable=False),
    sa.Column('status_id', sa.String(length=36), nullable=True),
    sa.Column('type_id', sa.String(length=36), nullable=True),
    sa.Column('created_at', sa.DateTime(), nullable=True),
    sa.Column('updated_at', sa.DateTime(), nullable=True),
    sa.Column('document_number', sa.String(length=100), nullable=True),
    sa.Column('document_date', sa.Date(), nullable=True),
    sa.Column('seller', sa.String(length=255), nullable=True),
    sa.Column('amount', sa.Float(), nullable=True),
    sa.ForeignKeyConstraint(['status_id'], ['document_statuses.id'], name=op.f('fk_documents_status_id_document_statuses')),
    sa.ForeignKeyConstraint(['type_id'], ['document_types.id'], name=op.f('fk_documents_type_id_document_types')),
    sa.ForeignKeyConstraint(['uploaded_by'], ['users.id'], name=op.f('fk_documents_uploaded_by_users')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_documents'))
    )
    # Column-level constraint, as in a4c1d7e92b30: SQLite could not drop the column otherwise.
    op.execute(
        "ALTER TABLE documents ADD COLUMN department_id VARCHAR(36) "
        "CONSTRAINT fk_documents_department_id_departments REFERENCES departments (id)"
    )
    op.create_index(op.f('ix_documents_department_id'), 'documents', ['department_id'], unique=False)
    op.create_table('document_versions',
    sa.Column('id', sa.String(length=36), nullable=False),
    sa.Column('document_id', sa.String(length=36), nullable=False),
    sa.Column('version_number', sa.Integer(), nullable=False),
    sa.Column('storage_path', sa.String(length=500), nullable=False),
    sa.Column('created_at', sa.DateTime(), nullable=True),
    sa.ForeignKeyConstraint(['document_id'], ['documents.id'], name=op.f('fk_document_versions_document_id_documents')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_document_versions'))
    )

    _create_references()
