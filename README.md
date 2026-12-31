# Northstar Hospital Portal — v1 MVP

A modular, two-interface hospital patient portal built with **React + Vite + Tailwind CSS** and **FastAPI + SQLAlchemy + SQLite**.

> **Important:** This repository is a development MVP, not a clinically validated or production-hardened hospital information system. Do not enter real patient data or expose it to the public internet until the hospital has completed a security review, privacy/compliance review, backup and recovery plan, deployment hardening, and clinical workflow approval. Replace all demo hospital/doctor information and emergency contacts before launch.

## v1 scope

### Patient interface
- Public hospital landing page with searchable departments, doctor profiles, visiting hours and an emergency-contact placeholder.
- Patient self-registration and login.
- Unique UHID assigned at registration.
- Editable health intake form: DOB/age, sex, height, weight, symptoms, self-reported reason/condition, allergies, existing conditions, medicines, medical history and emergency contact.
- View appointments scheduled by the administrator.
- View only admin-approved prescriptions/reports/notes and securely download attached PDF/JPG/PNG files.

### Single administrator interface
- One super-admin account created through a private CLI setup command; there is no public admin registration endpoint.
- Command-centre metrics, patient register/search, account creation and archival.
- Review patient-submitted health details; add admin notes, prescriptions and reports; choose whether a record is visible to the patient.
- Manually schedule appointments, change appointment status, and prevent overlapping bookings for a patient or doctor.
- Create/edit/archive departments and doctor profiles.
- Activity/audit events for record and account changes.

### Explicitly out of scope for v1
- Doctor and receptionist logins/workspaces.
- Patient self-booking/rescheduling.
- Beds/wards, admissions, billing/invoices and medicine inventory.
- Rooms and pharmacy workflows.

## Repository structure

```text
hospital-management-v1/
├── backend/
│   ├── app/
│   │   ├── api/              # Route groups: auth, public, patient, admin, files
│   │   ├── core/             # Configuration and password/session security
│   │   ├── db/               # SQLAlchemy engine/session
│   │   ├── models/           # Database entities
│   │   ├── schemas/          # Request/response validation contracts
│   │   ├── services/         # UHID generation, booking conflicts, audit events
│   │   └── main.py
│   ├── tests/                # Booking conflict and role permission tests
│   ├── .env.example
│   ├── requirements.txt
│   └── seed_demo.py          # Optional local-only fake patient data
└── frontend/
    ├── src/
    │   ├── api/              # Credentialed API client
    │   ├── auth/             # Session-aware auth provider and route guards
    │   ├── components/       # Shared layouts and UI primitives
    │   └── pages/            # Landing, login, patient and admin screens
    └── package.json
```

## Local setup

### 1) Backend

Requirements: Python 3.11+.

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env   # Windows
# cp .env.example .env   # macOS/Linux
```

Edit `.env` and set a unique, long `SECRET_KEY` (generate one with `python -c "import secrets; print(secrets.token_urlsafe(48))"`). Keep `APP_ENV=development` for local work.

Create the one administrator account:

```bash
python -m app.scripts_create_admin
```

To securely reset the single administrator password from the backend host:

```bash
python -m app.scripts_reset_admin_password
```

Run the API:

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

API health check: `http://127.0.0.1:8000/api/health`  
Development API docs: `http://127.0.0.1:8000/api/docs`

The first API startup creates the SQLite tables and, only when `APP_ENV` is not `production` and `SEED_DEMO_DATA=true`, seeds sample departments, clearly-labelled demo doctor profiles and three demo patient accounts. In production, the hospital starts with an empty directory for the administrator to populate. No admin account is created automatically. Demo patient password: `DemoPatient#2027`. Set `SEED_DEMO_DATA=false` to disable development patient seeding. These sample accounts must never be deployed into a production dataset.

Optional fake patient data (local development database only, if automatic seeding is disabled):

```bash
python seed_demo.py
```

The demo password is printed by the script. Do not run this against a production database.

### 2) Frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Visit `http://localhost:5173`.

For a different API address, create `frontend/.env` with:

```env
VITE_API_BASE=http://localhost:8000
```

### 3) Tests

From `backend/` with the virtual environment active:

```bash
pytest -q
```

### 4) Production build check

From `frontend/`:

```bash
npm run build
```

## Important configuration before any deployment

- Set `APP_ENV=production`, a strong random `SECRET_KEY`, `COOKIE_SECURE=true`, a restrictive `FRONTEND_ORIGINS`, and a persistent private `UPLOAD_DIR`.
- Prefer PostgreSQL for a real multi-user deployment by setting `DATABASE_URL`; SQLAlchemy models/services keep database access separated. SQLite is intended for local development and small demos.
- Put frontend and API behind HTTPS. Prefer same-site hosting and a reverse proxy; do not expose the development server.
- Add database migrations (Alembic), automated encrypted backups, tested restore procedures, monitoring, rate limiting, login lockout/brute-force protection, password reset and admin recovery workflows before real use.
- Review applicable Indian health-data, privacy, consent, retention and breach-response requirements with the hospital's qualified legal/security team.
- Verify staff identities, department/doctor information, emergency numbers, visiting hours and all clinical content with the hospital.
- Restrict server/file-system access; uploaded reports live outside the public frontend directory and are served only after an authorization check.
- Do not treat patient-entered symptoms or self-reported conditions as a medical diagnosis. Only the hospital's authorized clinical process should determine diagnoses and treatment.

The full database/entity map, access matrix, architecture flow and detailed API contract are in [`docs/architecture.md`](docs/architecture.md).

## API route outline

| Route | Access | Purpose |
|---|---|---|
| `POST /api/auth/register` | Public | Patient self-registration |
| `POST /api/auth/login` | Public | Patient/admin login |
| `POST /api/auth/logout` | Authenticated | Clear session cookie |
| `GET /api/auth/me` | Authenticated | Current session identity |
| `GET /api/public/departments` | Public | Active departments |
| `GET /api/public/doctors` | Public | Active doctor profiles |
| `GET/PUT /api/patient/profile` | Patient | Read/update own health intake |
| `GET /api/patient/appointments` | Patient | Own appointments |
| `GET /api/patient/records` | Patient | Own patient-visible records |
| `GET /api/admin/overview` | Admin | Dashboard metrics and activity |
| `GET /api/admin/patients` | Admin | Patient list |
| `POST /api/admin/patients/search` | Admin | Search patient register without PII in query strings |
| `POST /api/admin/patients` | Admin | Create patient account |
| `GET/PATCH /api/admin/patients/{id}` | Admin | Read/update patient account details |
| `GET/PATCH /api/admin/patients/{id}/profile` | Admin | Read/update patient-submitted health profile |
| `POST /api/admin/patients/{id}/archive` | Admin | Archive account, retain history |
| `/api/admin/departments`, `/api/admin/doctors` | Admin | Manage directory entries |
| `/api/admin/appointments` | Admin | Create/list appointments and update status; `PATCH /api/admin/appointments/{id}` reschedules |
| `/api/admin/patients/{id}/records` | Admin | Add/edit/archive patient-facing or private notes, prescriptions, reports |
| `/api/files/{record_id}` | Record owner or admin | Authorized private file download |
| `GET /api/admin/audit` | Admin | Review activity events |

All state-changing API requests require the custom `X-Requested-With: XMLHttpRequest` header, and browser sessions use HttpOnly cookies. This is a baseline measure, not a replacement for a full security assessment.
