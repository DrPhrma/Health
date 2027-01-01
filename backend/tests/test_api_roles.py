from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api import admin, auth, patient
from app.core.security import hash_password
from app.db.session import Base, get_db
from app.models import User, Appointment


def build_test_app():
    api_app = FastAPI()
    api_app.include_router(auth.router)
    api_app.include_router(patient.router)
    api_app.include_router(admin.router)

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    db = Session()
    db.add(User(full_name="Test Hospital Admin", email="manager@example.com", phone="",
                password_hash=hash_password("AdminPassword#2027"), role="admin", is_active=True))
    db.commit()
    db.close()

    def override_db():
        session = Session()
        try:
            yield session
        finally:
            session.close()

    api_app.dependency_overrides[get_db] = override_db
    return api_app, engine


def test_patient_and_admin_routes_are_role_separated():
    api_app, engine = build_test_app()
    try:
        with TestClient(api_app) as patient_client:
            response = patient_client.post("/api/auth/register", json={
                "full_name": "Test Patient", "email": "patient@example.com",
                "phone": "9000000000", "password": "PatientPassword#2027"
            })
            assert response.status_code == 201
            assert response.json()["role"] == "patient"
            assert patient_client.get("/api/patient/profile").status_code == 200
            assert patient_client.get("/api/admin/overview").status_code == 403

            with TestClient(api_app) as admin_client:
                login = admin_client.post("/api/auth/login", json={
                    "email": "manager@example.com", "password": "AdminPassword#2027"
                })
                assert login.status_code == 200
                assert login.json()["role"] == "admin"
                assert admin_client.get("/api/admin/overview").status_code == 200
                assert admin_client.get("/api/patient/profile").status_code == 403
    finally:
        api_app.dependency_overrides.clear()
        engine.dispose()



def test_patient_appointments_never_expose_internal_notes():
    api_app, engine = build_test_app()
    Session = sessionmaker(bind=engine)
    try:
        with TestClient(api_app) as patient_client:
            registered = patient_client.post("/api/auth/register", json={
                "full_name": "Appointment Patient", "email": "visit@example.com",
                "phone": "", "password": "PatientPassword#2027"
            })
            assert registered.status_code == 201
            patient_id = registered.json()["id"]

            db = Session()
            try:
                db.add(Appointment(
                    patient_id=patient_id,
                    starts_at=datetime(2027, 1, 5, 9, 30, tzinfo=timezone.utc),
                    duration_minutes=30,
                    appointment_type="OPD",
                    status="scheduled",
                    notes="INTERNAL STAFF NOTE - DO NOT EXPOSE"
                ))
                db.commit()
            finally:
                db.close()

            response = patient_client.get("/api/patient/appointments")
            assert response.status_code == 200
            assert len(response.json()) == 1
            assert "notes" not in response.json()[0]
            assert "INTERNAL STAFF NOTE" not in response.text
    finally:
        api_app.dependency_overrides.clear()
        engine.dispose()
