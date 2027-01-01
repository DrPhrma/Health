from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import inspect, text
from app.core.config import settings
from app.db.session import Base, engine, SessionLocal
from app.models import Department, Doctor, User, PatientProfile
from app.core.security import hash_password
from app.services.identifiers import generate_uhid
from app.api import auth, public, patient, admin, files

app = FastAPI(title=settings.app_name, version="1.0.0", docs_url="/api/docs" if settings.app_env != "production" else None,
              redoc_url=None, openapi_url="/api/openapi.json" if settings.app_env != "production" else None)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                   allow_headers=["Content-Type", "X-Requested-With"])


@app.middleware("http")
async def request_safety_headers(request: Request, call_next):
    if request.url.path.startswith("/api/") and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        if request.headers.get("x-requested-with") != "XMLHttpRequest":
            return JSONResponse({"detail": "Request verification failed."}, status_code=403)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    if request.url.path == "/api/docs":
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
            "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
            "img-src 'self' data:; font-src 'self' data: https://cdn.jsdelivr.net; "
            "connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
        )
    else:
        response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'"
    return response


@app.on_event("startup")
def startup():
    if settings.app_env == "production":
        insecure_secret = (settings.secret_key == "development-only-change-this-secret-key"
                           or settings.secret_key.startswith("replace-with-") or len(settings.secret_key) < 32)
        insecure_origin = any("localhost" in origin or "127.0.0.1" in origin for origin in settings.cors_origins)
        if insecure_secret or not settings.cookie_secure or insecure_origin:
            raise RuntimeError("Production requires a unique SECRET_KEY (32+ characters), COOKIE_SECURE=true, and non-local FRONTEND_ORIGINS.")
    Base.metadata.create_all(bind=engine)
    # Small forward-compatible additive migration for existing installations.
    record_columns = {column["name"] for column in inspect(engine).get_columns("patient_records")}
    if "record_date" not in record_columns:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE patient_records ADD COLUMN record_date VARCHAR(10)"))
    db = SessionLocal()
    try:
        if settings.seed_demo_data and settings.app_env != "production" and db.query(Department).count() == 0:
            seed = [
                ("General Medicine", "Primary care, diagnosis and ongoing health management."),
                ("Cardiology", "Heart and cardiovascular care."),
                ("Neurology", "Brain, spine and nervous system care."),
                ("Orthopaedics", "Bone, joint and musculoskeletal care."),
                ("Dermatology", "Skin, hair and nail care."),
                ("ENT", "Ear, nose and throat care."),
                ("Paediatrics", "Healthcare for infants, children and adolescents."),
                ("Gynaecology", "Women's reproductive and related healthcare."),
                ("General Surgery", "Surgical consultation and follow-up."),
            ]
            for name, description in seed:
                db.add(Department(name=name, description=description, visiting_hours="By appointment"))
            db.commit()
        if settings.seed_demo_data and settings.app_env != "production" and db.query(Doctor).count() == 0:
            general = db.query(Department).filter(Department.name == "General Medicine").first()
            cardio = db.query(Department).filter(Department.name == "Cardiology").first()
            orth = db.query(Department).filter(Department.name == "Orthopaedics").first()
            for name, qual, specialty, dept, hours in [
                ("Dr. Aarav Mehta", "MBBS, MD", "General Medicine", general, "Mon–Sat · 10:00–14:00"),
                ("Dr. Kavya Sharma", "MBBS, MD, DM", "Cardiology", cardio, "Mon–Fri · 16:00–19:00"),
                ("Dr. Rohan Kapoor", "MBBS, MS", "Orthopaedics", orth, "Tue–Sat · 11:00–15:00"),
            ]:
                db.add(Doctor(full_name=name, qualification=qual, specialty=specialty,
                              department_id=dept.id if dept else None, visiting_hours=hours,
                              bio="Demo profile — replace with verified hospital information before launch."))
            db.commit()
        if settings.seed_demo_data and settings.app_env != "production" and db.query(User).filter(User.role == "patient").count() == 0:
            demo_password = "DemoPatient#2027"
            demo_patients = [
                ("Aarav Demo", "aarav.demo@example.com", "9000000001", "24", "Seasonal allergy consultation"),
                ("Mira Sample", "mira.sample@example.com", "9000000002", "31", "Routine general check-up"),
                ("Kabir Example", "kabir.example@example.com", "9000000003", "46", "Follow-up consultation"),
            ]
            for full_name, email, phone, age, reason in demo_patients:
                demo_user = User(full_name=full_name, email=email, phone=phone,
                                 password_hash=hash_password(demo_password), role="patient")
                db.add(demo_user)
                db.flush()
                db.add(PatientProfile(user_id=demo_user.id, uhid=generate_uhid(), age_years=age,
                                      symptoms=reason, self_reported_condition="Demo-only sample information"))
            db.commit()
    finally:
        db.close()


@app.get("/api/health")
def health():
    return {"status": "ok", "app": settings.app_name, "environment": settings.app_env}


app.include_router(auth.router)
app.include_router(public.router)
app.include_router(patient.router)
app.include_router(admin.router)
app.include_router(files.router)
