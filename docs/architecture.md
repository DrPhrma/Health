# v1 Architecture & Data Contract

## Product boundary

The v1 product has exactly two application roles:

- **Patient** — can self-register, sign in, maintain their own health intake, view appointments assigned by the hospital and read only records explicitly approved for patient viewing.
- **Admin / Hospital Manager** — one permanent super-admin account, created/reset only from the backend host using CLI scripts. It manages the complete patient register, departments, public doctor profiles, appointments and patient records.

There are no doctor or receptionist accounts or workspaces. Doctor names are directory data only; they cannot authenticate.

## Runtime shape

```mermaid
flowchart LR
  Browser[React + Vite + Tailwind]
  API[FastAPI route groups]
  Auth[Cookie session + RBAC]
  Services[UHID / booking / audit services]
  ORM[SQLAlchemy repositories / ORM]
  DB[(SQLite development DB)]
  Files[(Private report storage)]
  Browser -->|SameSite HttpOnly cookie| API
  API --> Auth
  API --> Services
  API --> ORM
  ORM --> DB
  API -->|Authenticated file response| Files
```

The database URL is configurable. The SQLAlchemy model and route/service separation allows PostgreSQL to replace SQLite without rewriting the UI. Before a production deployment, add Alembic migrations and move to a managed database with encrypted backups.

## Data model

| Entity | Key fields | Relationships / purpose |
|---|---|---|
| `users` | `id`, `email` (unique), `full_name`, `phone`, `password_hash`, `role`, `is_active`, `created_at` | Authentication identity. Roles in this MVP are only `patient` and `admin`; a partial unique database index restricts the `admin` role to one account. |
| `patient_profiles` | `id`, `user_id` (unique FK), `uhid` (unique), DOB, age, sex, height, weight, symptoms, self-reported condition, allergies, existing conditions, current medicines, history, emergency contact, submitted/updated/archive timestamps | One profile per patient. UHID is generated server-side with a random suffix. |
| `departments` | `id`, `name` (unique), description, visiting hours, `is_active` | Public hospital directory. Archived rather than hard-deleted. |
| `doctors` | `id`, name, qualifications, specialty, `department_id`, visiting hours, bio, `is_active` | Public doctor directory only; no doctor login. |
| `appointments` | `id`, `patient_id`, `doctor_id`, `department_id`, `starts_at` (UTC), duration, type, status, notes, created timestamp | Created and rescheduled by Admin. Booking service checks patient and doctor interval conflicts. |
| `patient_records` | `id`, `patient_id`, `created_by`, type (`note`/`prescription`/`report`), title, body, `patient_visible`, `is_archived`, private file path/name, created timestamp | Admin-authored record. Only visible + non-archived records appear in the patient portal. |
| `audit_logs` | `id`, `actor_id`, action, entity type/id, changed-field metadata, timestamp | Records account, profile, appointment, directory and patient-record actions. Avoids storing duplicate medical text in ordinary log details. |

```mermaid
erDiagram
  USERS ||--o| PATIENT_PROFILES : has
  USERS ||--o{ APPOINTMENTS : attends
  USERS ||--o{ PATIENT_RECORDS : receives
  USERS ||--o{ PATIENT_RECORDS : creates
  USERS ||--o{ AUDIT_LOGS : acts
  DEPARTMENTS ||--o{ DOCTORS : includes
  DEPARTMENTS ||--o{ APPOINTMENTS : categorizes
  DOCTORS ||--o{ APPOINTMENTS : assigned_to
```

## Access matrix

| Capability | Public | Patient | Admin |
|---|---:|---:|---:|
| View active departments and doctor profiles | Yes | Yes | Yes |
| Register a patient account | Yes | — | — |
| Read/update own health intake | No | Own record only | All patients |
| Search all patients / view UHID | No | No | Yes |
| Read other patients' records | No | No | Yes |
| View admin-approved prescriptions/reports | No | Own records only | Yes |
| Create/edit/archive patient accounts and records | No | No | Yes |
| Create/reschedule/cancel appointments | No | No | Yes |
| Manage departments and doctor directory | No | No | Yes |
| Review audit log | No | No | Yes |

## API contract

All API paths are under `/api`. State-changing browser requests must include `X-Requested-With: XMLHttpRequest`; browser sessions are stored in HttpOnly cookies and are not exposed to client JavaScript.

### Authentication

- `POST /auth/register` — public patient registration; never accepts a role field.
- `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password`.
- Admin account creation and password reset are CLI-only: `python -m app.scripts_create_admin` and `python -m app.scripts_reset_admin_password`.

### Public and patient

- `GET /public/departments`, `GET /public/doctors`.
- `GET/PUT /patient/profile` — authenticated patient's own intake.
- `GET /patient/appointments` — own appointments only.
- `GET /patient/records` — own patient-visible, non-archived records only.
- `GET /files/{record_id}` — private file download; server verifies the owner or admin role.

### Admin-only

- `GET /admin/overview`.
- `GET /admin/patients`, `POST /admin/patients/search`, `POST /admin/patients`, `GET/PATCH /admin/patients/{patient_id}`, `PATCH /admin/patients/{patient_id}/profile`, `POST /admin/patients/{patient_id}/archive`.
- `GET/POST /admin/departments`, `PATCH /admin/departments/{id}`, `POST /admin/departments/{id}/archive`.
- `GET/POST /admin/doctors`, `PATCH /admin/doctors/{id}`, `POST /admin/doctors/{id}/archive`.
- `GET/POST /admin/appointments`, `PATCH /admin/appointments/{id}`, `PATCH /admin/appointments/{id}/status`.
- `GET/POST /admin/patients/{patient_id}/records`, `PATCH /admin/patients/{patient_id}/records/{record_id}`, `POST /admin/patients/{patient_id}/records/{record_id}/archive`, `POST /admin/patients/{patient_id}/records/upload`, `GET /admin/files/{record_id}`.
- `GET /admin/audit`.

Patient search terms are submitted in a POST body rather than placed in URLs. Internal numeric identifiers in resource routes are not names, contact details or other patient-entered PII.

## Important deployment work not included in v1

This code is a demonstrator/MVP. Before a hospital uses real data, add and independently verify: threat modelling and penetration testing; formal consent and privacy notices; legal review of applicable Indian requirements; database/file encryption at rest and key management; Alembic migrations; encrypted off-site backups and tested restores; monitoring; login rate limiting and lockout; account recovery; admin session revocation/MFA; device/session controls; retention and deletion policy; secure file malware scanning; infrastructure/network hardening; incident response; accessibility testing; and clinical workflow approval. Do not deploy sample doctor profiles, sample patients or placeholder emergency contact information.
