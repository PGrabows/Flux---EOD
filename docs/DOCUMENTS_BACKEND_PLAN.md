# Fluxis EOD: Documents Module Implementation Plan (v1, draft)

> Scope: registering, storing, indexing/searching and editing documents (Phase 3 in `docs/.ARCHITECTURE.md` §10).
> Aligned with `docs/.AGENTS.md`, `docs/.ARCHITECTURE.md` (§4, §5, §7) and `docs/RBAC_Permissions_Matrix.md`. If this plan conflicts with them, they win.
> Status: D1-D4 confirmed by the product owner on 2026-12-22; D5-D7 use the defaults. Steps 1-8 are implemented on `backend/documentIndexing`.

**Out of scope:** the OCR worker and Gemini calls (Phase 4), approval workflow (Phase 5), budgets and purchase orders as modules, comments, management UI for document types, ERP documents. §10 lists what this module prepares for them.

## 1. Decisions

D1-D4 are confirmed. D5-D7 are defaults that can still change.

| ID | Question | Decision / default | Alternative or note |
|---|---|---|---|
| D1 | What is indexed? | **Confirmed:** title and number only (the `DOC-...` number and the issuer's number). No file content | Content search can be added in the OCR phase |
| D2 | Who assigns `DOC-YYYY-NNNNN`? | **Confirmed:** the server, at registration. Users can never edit it. The issuer's own number (e.g. `FV/1/2026`) is a separate field | |
| D3 | Status after registration | **Confirmed:** the first status of the process the document belongs to. The process follows from the document type (e.g. invoice, PO) and predefined checks, **to be implemented later** | Until then every type starts in `draft`; see §3, point 6 |
| D4 | Department visibility (HoD) | **Confirmed:** `departments` table; one department per user, assigned by SysAdmin | Done in step 1 |
| D5 | When can metadata and files be edited? | Only in `draft` and `rejected`; processes may later define their own editable statuses | DocManager may also correct approved documents |
| D6 | Deleting | Soft delete; files stay on disk | Physical deletion after a retention period the company must define |
| D7 | HR / TeamCoordinator / Viewer scope | Documents they created or are the recipient of. "ERP-related documents" has no data model yet | Explicit sharing: new table and UI |

## 2. State before step 1

Checked on `backend/documentIndexing` (49ea224), Dec 2026. Items marked **(tested)** were reproduced on a temporary database.

| Area | State |
|---|---|
| Authorization | **None beyond being logged in.** A `Viewer` can list, upload, edit and delete every document **(tested)**. OCR and workflow routes have no permission checks either: a `Viewer` can read any document's OCR text **(tested)**. Approving a step fails with 500 for everyone, because the decision is saved with an empty user id **(tested)** |
| File validation | Extension only: a shell script named `x.pdf` is accepted, `mime_type` stays empty **(tested)** |
| File names | `secure_filename` damages Polish names: `Żółta łódź – umowa.pdf` becomes `Zota_odz_umowa.pdf` **(tested)** |
| Size limit | 16 MB applies to the whole request, so a file of exactly 16 MB gets 413 **(tested)**, although the UI allows it. Several files in one request share the limit |
| Delete | Removes the row and leaves the file behind **(tested)**. A document with an OCR job or workflow cannot be deleted: 500 **(tested)** |
| Download / preview | No endpoints |
| List | Returns everything: no paging, filters or search |
| Model | One file per document. No title, type data, parties, currency or department; `amount` is a float; `storage_path` is absolute |
| `User` | No department, while the UI shows one for authors and recipients |
| OCR | Runs inside the request and calls `genai.upload_file`, which does not exist in the installed `google-genai` 0.5.0, so every job ends as `failed` |
| Frontend | List, filters, details and the create form are ready but run on mocks. There is **no edit view** |

## 3. Main design choices

1. **A document is a registry entry; files are attached to it.** This matches the UI (0-50 attachments). A file can be replaced; every replacement is a new version and old versions are kept.
2. **Create first, then upload files one by one.** Metadata goes as JSON, each file in its own request. This gives per-file progress and retry, and avoids the shared request limit. If an upload fails, the document stays a draft and the UI offers a retry.
3. **Search uses a normalized text column (`documents.search_text`: title and numbers) and `LIKE`, not SQLite FTS5.** It is portable to PostgreSQL, matches the UI's current behaviour (every word, any substring, no diacritics), and is fast enough:

   | Documents | Text per document | `LIKE` | FTS5 trigram |
   |---|---|---|---|
   | 10,000 | 40 words (metadata) | 3 ms | < 1 ms |
   | 50,000 | 40 words (metadata) | 18 ms | < 1 ms |

   Measured on a developer Mac with synthetic text; expect a small VPS to be slower. FTS5's own `remove_diacritics` does not fold `ł`, so normalization in Python is needed either way. All search SQL lives in `search_service`, so switching later touches one file. With content (600 words per document) the same query took 48 ms for 10,000 documents, so FTS5 is worth revisiting only together with content search.
4. **Money is stored as integer minor units** (grosze), not float.
5. **The server decides** number, author, timestamps, gross amount and status. The client never sends them.
6. **The initial status has one source:** `initial_status(document_type)`. It reads `document_types.initial_status_id`, seeded as `draft` for every type. When processes exist, only this function changes: it picks the process from the type and checks, and returns its first status.

## 4. Data model

**Implemented in step 2.** One reviewed migration, plus an idempotent seed `flask documents seed` (types and statuses) run by the entrypoint after `seed-rbac`.

**New tables**

| Table | Columns |
|---|---|
| `departments` | **Done in step 1:** `id`, `name`, `name_key` (unique, lower case), `created_at` |
| `contractors` | `id`, `name`, `name_normalized` (index), `nip` (unique, nullable), `created_by`, `created_at` |
| `document_parties` | `id`, `document_id`, `role`, `contractor_id`, `name`, `nip`. Name and NIP are copied so that later edits of a contractor do not rewrite old documents. Unique `(document_id, role)` |
| `document_attachments` | `id`, `document_id`, `position`, `created_by`, `created_at`, `deleted_at` |
| `document_sequences` | `year` (PK), `last_value` |
| `document_events` | `id`, `document_id`, `at`, `actor_id`, `action`, `changes` (JSON old/new), `note`. User-facing history; the audit log keeps field names only |

**Changed tables**

- `users`: `department_id` (nullable FK). **Done in step 1.**
- `document_types`: add `code` (unique) and `parent_id` (subtypes) and `initial_status_id`. `document_statuses`: add `code` (unique). Codes equal the frontend slugs (`invoice`, `cost`, `in-approval`, ...).
- `document_versions`: becomes versions of a file. `attachment_id` replaces `document_id`; add `file_name`, `mime_type`, `size_bytes`, `sha256`, `uploaded_by`; `storage_path` becomes the relative `storage_key`. Unique `(attachment_id, version_number)`.
- `documents`:
  - add `number` (unique), `title`, `search_text`, `description`, `archive_number`, `type_id`/`subtype_id`, `registered_at`, `recipient_id`, `currency`, `net_minor`, `vat_rate`, `gross_minor`, `payment_due_date`, `po_code`, `po_amount_minor`, `budget_code`, `budget_note`, `row_version`, `deleted_at`, `deleted_by`;
  - rename `uploaded_by` to `created_by` and `document_number` to `external_number`; keep `document_date`;
  - move `filename`, `storage_path`, `file_size`, `mime_type` to attachments/versions, `seller` to parties, `amount` to `gross_minor`.
- Indexes on `documents`: `(deleted_at, updated_at)`, `registered_at`, `status_id`, `type_id`, `created_by`, `recipient_id`, `department_id`; also `document_parties(contractor_id)`.

`documents.department_id` (**done in step 1**) is copied from the author at registration, so moving a person does not move old documents.

**Migrating `users` and other referenced tables.** Do not use Alembic batch mode on them: it drops the table, and with `PRAGMA foreign_keys=ON` that cascades to roles and sessions. Use plain `ALTER TABLE ... ADD COLUMN`, or switch foreign keys off for the migration and run `PRAGMA foreign_key_check` afterwards. This matters most for `documents` in step 2.

**Existing data (decided 2026-12-22).** The database holds only an admin account, so migration `c7f20b5a9e14` recreates the document tables without converting rows. It first checks that they are empty and otherwise stops without changing anything. Accounts, roles and sessions are kept.

## 5. Permissions and visibility

Every service method checks the permission key first and then the scope. A document the user may not view returns **404**, so its existence is not revealed; one they may view but not edit or delete returns **403**. List, facets and counts use the same scope condition in SQL.

| Role | View / preview / download | Edit metadata and files |
|---|---|---|
| SysAdmin, DocManager | all | all |
| Finance, Controlling, FinDirector | all | created by them |
| HoD | own department, created by them, or recipient | created by them |
| HR, TeamCoordinator, Author | created by them or recipient | created by them (not TeamCoordinator) |
| Viewer | recipient only | none |

- Implemented in `document_access_service.py`. The recipient may view, preview, download and read the history (history not for Viewer, as in the matrix), but not edit or see OCR text.
- Scope comes only from roles that hold the permission being checked; several roles give the union.
- Editing also requires an editable status (D5), otherwise 409 `invalid_state`.
- Delete: `documents:delete` (SysAdmin, DocManager).
- OCR and workflow routes are closed in step 1 with `ocr:*` / `workflow:*` keys plus document scope. Workflow decisions also require being the step's assignee.
- Recipient visibility and the HoD edit scope are interpretations of `⊘`. The matrix describes them as defaults waiting for confirmation.

## 6. API

JSON is camelCase, like the auth and users API. Errors use the common format. **Breaking:** response fields change and `PUT /api/documents/{id}` becomes `PATCH`; the frontend does not call these endpoints yet.

| Method and path | Purpose | Success | Specific errors |
|---|---|---|---|
| `GET /api/documents` | List `{items, total, limit, offset}` | 200 | 422 |
| `GET /api/documents/facets` | `{total, statuses: {code: count}, recipients: [{id, name}]}` for everything in scope, independent of filters | 200 | 403 |
| `GET /api/documents/form-dictionaries` | Active recipients `{id, name, department}`, contractors, types | 200 | 403 |
| `POST /api/documents` | Register (JSON) | 201 | 403, 422 |
| `GET /api/documents/{id}` | Details, attachments, `allowedActions` | 200 | 404 |
| `PATCH /api/documents/{id}` | Edit; body contains `rowVersion` | 200 | 404, 409 `stale_version`, 409 `invalid_state`, 422 |
| `DELETE /api/documents/{id}` | Soft delete | 204 | 403, 404 |
| `GET /api/documents/{id}/history` | Events (`workflow:history:view`) | 200 | 403, 404 |
| `POST /api/documents/{id}/attachments` | Add one file (multipart) | 201 | 409, 413, 422, 507 |
| `POST /api/documents/{id}/attachments/{attId}/versions` | Replace the file | 201 | as above |
| `DELETE /api/documents/{id}/attachments/{attId}` | Soft delete a file; returns the details with the new `rowVersion` | 200 | 404, 409 |
| `GET /api/documents/{id}/attachments/{attId}/preview` | Inline (`documents:preview`) | 200 | 404 |
| `GET /api/documents/{id}/attachments/{attId}/download` | As attachment (`documents:download`) | 200 | 404 |
| `POST /api/contractors` | Add to the dictionary (`documents:upload`) | 201 | 409 (NIP taken), 422 |
| `GET`, `POST /api/departments`, `PUT /api/departments/{id}` | List / add / rename (`users:view` / `users:edit`). **Done in step 1** | 200, 201 | 403, 404, 422 |

Also done in step 1: `POST` and `PUT /api/users` accept `departmentId`, and `DELETE /api/users/{id}/roles/{role}` removes a role. The last active SysAdmin can neither lose the role nor be deactivated (409 `invalid_state`).

**List parameters:** `q`, `status` (repeatable), `type`, `subtype` (needs `type`), `registeredFrom`, `registeredTo`, `recipientId`, `contractor` (name or NIP of any party), `currency`, `valueMin`, `valueMax` (gross; need `currency`), `sort` (`modifiedAt`, `registeredAt`, `number`), `order`, `limit` (max 100; 0 returns only `total`, for "Pokaż wyniki (N)"), `offset`. Ranges are inclusive, ties sort by `id`, LIKE wildcards in user input are escaped, empty values count as not sent, unknown parameters are 422.

Differences from the current mock list: `q` matches words in any order (the mock needs the exact phrase) and also the issuer's number; `contractor` matches every party, not only the one shown; `currency` alone narrows the list, so the frontend must send it only with an amount.

**Validation**

- Unknown fields are rejected (`extra="forbid"`). Limits equal `frontend/src/features/documents/schemas.ts`.
- The subtype must belong to the type; the recipient must be an active user; NIP must have a valid checksum. The NIPs in the frontend mocks pass it since step 7.
- Finance data is required for `invoice` and optional otherwise. Gross is computed on the server.
- `poCode` and `budgetCode` are stored but not checked, because those modules have no backend yet.

## 7. Storage

- **Location:** `UPLOAD_FOLDER/<first 2 chars of uuid>/<uuid>.<ext>`. Only the relative key is stored; it is resolved and checked to stay inside `UPLOAD_FOLDER`.
- **Write order:** temporary file in the same volume, validate, compute SHA-256, `fsync`, `os.replace`, then database commit. If the commit fails, the file is removed.
- **Validation:** extension, declared type and file signature must agree (PDF `%PDF-`, PNG, JPEG), size 1 byte to 16 MB, at most 50 attachments and 200 stored files (including old versions and deleted files) per document, 1 GB per user in 24 hours (`UPLOAD_DAILY_LIMIT_MB`, 429 `upload_limit_reached`). No new dependency.
- **File names** are metadata only: base name, Unicode NFC, no control or invisible formatting characters, at most 255 bytes, Polish letters kept.
- **Serving:** through Flask after the permission check, with `nosniff`, `Cache-Control: private, no-store` and an encoded `Content-Disposition`. Images are shown in the page. PDFs open in a new tab, because the nginx CSP blocks embedding them.
- **Limits to change together:**
  - per-file limit stays 16 MB, enforced in the service;
  - `MAX_CONTENT_LENGTH` and nginx `client_max_body_size` for attachments are 17 MB to leave room for multipart overhead (1 MB for other API requests);
  - the frontend container's `/tmp` is 128 MB with a 192 MB memory limit, because nginx buffers uploads and downloads there. It holds about 7 full-size transfers at once, so nginx checks the session before reading a body and allows 4 parallel uploads per session. Many slow downloads by logged-in users can still fill it;
  - the TLS proxy on the VPS host needs `client_max_body_size 17m` too (changed by hand, `infrastructure/README.md` §5).
- **Disk:** uploads return 507 when free space falls below `STORAGE_MIN_FREE_MB` (default 500), because the database may share the disk.
- **Consistency:** `flask ops check-storage` reports missing, damaged and orphaned files and never deletes them; `--checksums` also compares the content.
- **Backup:** daily with `infrastructure/scripts/backup.sh` (`infrastructure/README.md` §7-§8). Files are never changed or removed, so it copies the database first, then only new files.
- **Not covered:** antivirus scanning. ClamAV needs more memory than the current container limits; accept the risk or decide separately.

## 8. Concurrency and consistency

- **Numbering:** one atomic upsert with `RETURNING` on `document_sequences`, in the same transaction as the insert. Numbers of deleted documents are not reused.
- **Editing:** `UPDATE ... WHERE id = ? AND row_version = ?`; no matching row gives 409 `stale_version`. Adding or replacing files also increments it.
- **One transaction** covers the document (with `search_text`), parties, event and audit entry. `flask documents reindex` rebuilds the index.
- **Audit actions:** `document.created`, `.updated` (field names only), `.deleted`, `.attachment.added`, `.attachment.replaced`, `.attachment.deleted`, `.downloaded`. No values, file names or content.

## 9. Implementation steps

Each step is one reviewable PR with tests and an updated `backend/openapi.yaml`. Sprint 4's retro points to long PR chains as a problem, so merge each before starting the next.

| # | Step | Main files | Done when |
|---|---|---|---|
| 1 | **Roles and division (done)**: permissions and scope on documents, OCR and workflow; departments; role removal | `document_access_service.py`, `department_service.py`, `user_service.py`, migration `a4c1d7e92b30` | Role x operation tests pass |
| 2 | **Schema (done)**: models, migration, seed of types and statuses, server-side numbering, initial status, soft delete, `stale_version` (409) | `models/`, `migrations/versions/`, `cli.py`, `user_service.py`, `backend-entrypoint.sh` | Migration keeps accounts and refuses to run when documents exist |
| 3 | **Register, read, edit (done)**: numbering, parties, contractors, row version, events, soft delete | `document_service.py`, `contractor_service.py`, `schemas/`, routes | Parallel registrations give unique numbers; a stale edit gives 409 |
| 4 | **Files (done)**: storage service, validation, versions, preview, download, limits | `storage_service.py`, `attachment_service.py`, `nginx.conf`, `compose.yaml` | Spoofed type, path traversal, 16 MB file and failed commit are tested; upload works through nginx |
| 5 | **Index and list (done)**: search, filters, facets, reindex | `search_service.py`, `utils/text.py` | `zolta lodz` finds `Żółta łódź`; no result or count leaks outside the scope |
| 6 | **Frontend: list and details (done)** on the API | `features/documents/api/`, `schemas.ts`, `useDocumentList.ts` | Filters run on the server; 403/404 show "Nie znaleziono dokumentu" |
| 7 | **Frontend: create and edit (done)**, attachments with progress and retry | `documentCreate.ts`, `DocumentCreateForm.vue`, new edit view and route | Full path works in the browser; a 409 keeps the user's input |
| 8 | **Hardening (done)**: storage check, backup docs, security review, matrix update | `cli.py`, `infrastructure/README.md`, `docs/` | Backup and restore of database and files rehearsed |

**State after step 8.** All steps are done. The backend API in §6 is complete and the frontend uses it for the list, details, history, files, registration and editing.

Step 8 details:

- `infrastructure/scripts/backup.sh` copies the database and then new files out of Docker, also from another machine (`DOCKER_HOST=ssh://...`). It replaces the daily full archive, which would have filled the disk.
- Rehearsed on 2026-12-23 on a separate local stack: all volumes removed, then restored with the commands from `infrastructure/README.md` §8. Documents, history and file checksums were identical. Not rehearsed on the VPS yet.
- `flask ops check-storage --checksums` compares the content of every file with its SHA-256; the plain check sees only presence and size.
- Security review: all ten roles against another person's document, attachment ids of other documents, missing session, CSRF token or wrong origin, server-set fields, spoofed and oversized files, malformed input, all through nginx. No access outside the scope was found.
- Fixed: deeply nested JSON gave 500; invisible characters were accepted in names, titles and numbers; search phrases were written to the access logs; a failed OCR job showed the raw exception.
- Vulnerable Python dependencies found by the review were upgraded separately on 2026-12-23: Flask 3.0.3 → 3.1.3, Flask-CORS 5.0.1 → 6.0.5, python-dotenv 1.0.1 → 1.2.4, google-genai 0.5.0 → 3.12.0 (it no longer installs Pillow) and pydantic 2.9.2 → 2.12.5 (the lowest version google-genai 3.12.0 accepts). OSV then listed nothing for any installed Python package. The remaining `npm audit` findings concern build and test tools only.
- For the OCR phase: `genai.upload_file` does not exist in google-genai 3.12.0 either, so OCR still always fails. Since 3.0.0 the client uses the Gemini API `v1` by default instead of `v1beta`; `-latest` aliases and some preview models are not available on `v1`.
- Accepted: previews are not audited although they show the whole file; no antivirus; no limit on the number of documents or companies one user may add.

Step 7 details:

- The form no longer asks for the number and registration date. It adds an optional title, the issuer's number and the issue date.
- Required for every type: type, subtype, archive number, recipient, description. Invoices also need amounts, PO, payment date and both parties, as in the original design. The server is less strict (it requires only the amounts), so this can be relaxed in `getRequiredFields`.
- Budgets have no backend, so outside demo mode the budget is an optional code and the justification is optional.
- Party roles follow the type: lessor/lessee for a lease, contractor/client for other contracts, seller/buyer otherwise. An edited document keeps its roles until its type changes.
- Companies can be added to the dictionary from the form. It is shared by everyone and has no editing or merging screen yet.
- Data is saved first, then files one after another. Failed files can be retried without registering again. After a lost connection the form checks whether the file was already saved.
- Editing sends only changed fields. On 409 `stale_version` the user's input stays, untouched fields get the current values, and fields changed by both people are listed.
- Files can be added, replaced and removed in the edit form. Deleting a document has an API but no button.
- "Zapisz wersję roboczą" is shown only in demo mode, because the server has no incomplete drafts.
- Mock documents are no longer part of the production bundle. Budgets and "Moje centrum" still use mocks.

Step 6 details:

- The main "Pobierz" button downloads the only file, or opens the attachments tab when there are several.
- Budget name and remaining amount are not shown for real documents, because budgets have no backend.
- Links from budgets and "Moje centrum" still point to mock documents, so outside demo mode they show "Nie znaleziono dokumentu". The sidebar counters are mock values too.
- The history tab lists the names of changed fields; the old and new values are in the API but not shown.

Measured in step 5 with 50,000 documents on a developer Mac (list with total): 3 ms without filters, up to 130 ms for search, contractor, deep pages and facets. `flask documents reindex` took under 4 s. The number sorts as text, so a year with more than 99,999 documents would sort wrongly.

Details:

- A document is registered as JSON, files are added afterwards. Adding a file returns the document details and raises `rowVersion`.
- `subtype`, `description` and `recipientId` are required, as in the frontend form. Without a title the server uses "<type name> <number>".
- Exactly one file per request. Parallel uploads to the same document give 409 `stale_version`, so the frontend must send files one after another.
- Only the current version of a file can be read through the API; older versions stay in storage.
- Downloads are audited, previews are not.
- Parties keep the contractor's name and NIP from the moment they were added.
- Changing the type of a document that is still in its first status moves it to the first status of the new type.
- History stores old and new values; the audit log stores only field names.
- The budget limit is not checked by the server, because budgets have no backend yet; a gross amount above the PO amount is rejected.
- The registration date and the year in the number follow Polish time (`Europe/Warsaw`).

**Open:** the catalog has no "PO" (purchase order) document type, because the frontend has none. Add it when the processes per type are defined (D3).

Frontend changes (done in steps 6 and 7):

- document ids are UUIDs (`doc-NNNNN` only in demo mode);
- `workflow` may be empty and departments may be missing;
- the number field is gone from the form (D2);
- approve, reject and comment stay hidden outside demo mode until their backend exists;
- `build:demo` keeps using mocks, because the public demo has no backend.

**Checks for every step:** `python -m pytest` in `backend/`; `npm run lint`, `format:check`, `type-check`, `test`, `build` in `frontend/`; `docker compose config` when infrastructure changes. Add the new paths to `FULLY_DOCUMENTED_PREFIXES` in `test_openapi.py`.

## 10. Prepared for later phases

- **OCR:** the worker reads a file version by `storage_key`, and proposes `external_number`, `document_date`, seller and amount. The user confirms them.
- **Workflow:** maps document type and checks to a process, supplies the first status (D3) and owns later transitions; `document_events` already feeds the history tab.
- **PostgreSQL:** no SQLite-only features in models or queries.

## 11. Risks

| Risk | Mitigation |
|---|---|
| The API on `main` lets any logged-in user read, change and delete all documents | Merge step 1 before enabling `BACKEND_DEPLOY_ENABLED` for real documents |
| Schema migration on a database that does hold documents | The migration refuses to run; decide on a conversion then |
| Until departments are assigned, HoD sees only own and received documents | Assign departments right after deploying step 1 |
| Personal data in documents and history | Soft delete is not erasure; the retention and erasure rules (D6) need an owner |
| Disk filling up on the VPS | Free-space guard and per-file limits; monitor the volume |
