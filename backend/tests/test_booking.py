from datetime import datetime, timedelta, timezone
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from app.db.session import Base
from app.models import User, Appointment
from app.services.booking import ensure_no_booking_conflict, BookingConflict


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    session = Session()
    yield session
    session.close()
    Base.metadata.drop_all(engine)


def create_user(db, name):
    user = User(full_name=name, email=f"{name.lower()}@example.test", phone="", password_hash="not-used", role="patient")
    db.add(user); db.flush()
    return user


def test_prevents_patient_overlap(db):
    patient = create_user(db, "patient")
    start = datetime(2027, 1, 4, 10, 0, tzinfo=timezone.utc)
    db.add(Appointment(patient_id=patient.id, starts_at=start.replace(tzinfo=None), duration_minutes=30, status="scheduled"))
    db.commit()
    with pytest.raises(BookingConflict, match="patient"):
        ensure_no_booking_conflict(db, start + timedelta(minutes=15), 30, None, patient.id)


def test_prevents_doctor_overlap(db):
    first = create_user(db, "first")
    second = create_user(db, "second")
    start = datetime(2027, 1, 4, 10, 0, tzinfo=timezone.utc)
    db.add(Appointment(patient_id=first.id, doctor_id=7, starts_at=start.replace(tzinfo=None), duration_minutes=30, status="confirmed"))
    db.commit()
    with pytest.raises(BookingConflict, match="doctor"):
        ensure_no_booking_conflict(db, start + timedelta(minutes=10), 20, 7, second.id)


def test_allows_non_overlapping_appointments(db):
    patient = create_user(db, "patient")
    start = datetime(2027, 1, 4, 10, 0, tzinfo=timezone.utc)
    db.add(Appointment(patient_id=patient.id, doctor_id=7, starts_at=start.replace(tzinfo=None), duration_minutes=30, status="scheduled"))
    db.commit()
    ensure_no_booking_conflict(db, start + timedelta(minutes=30), 30, 7, patient.id + 1)


def test_rescheduling_excludes_the_appointment_being_moved(db):
    patient = create_user(db, "patient")
    start = datetime(2027, 1, 4, 10, 0, tzinfo=timezone.utc)
    appointment = Appointment(patient_id=patient.id, doctor_id=7, starts_at=start.replace(tzinfo=None),
                              duration_minutes=30, status="scheduled")
    db.add(appointment)
    db.commit()
    ensure_no_booking_conflict(db, start + timedelta(hours=1), 30, 7, patient.id,
                               exclude_appointment_id=appointment.id)
