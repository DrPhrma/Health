from datetime import timedelta, timezone
from sqlalchemy.orm import Session
from app.models import Appointment

ACTIVE_STATUSES = ("scheduled", "confirmed")


class BookingConflict(ValueError):
    pass


def ensure_no_booking_conflict(db: Session, starts_at, duration_minutes: int, doctor_id: int | None, patient_id: int, exclude_appointment_id: int | None = None):
    if starts_at.tzinfo is None:
        raise ValueError("Appointment time must include a timezone.")
    starts_at = starts_at.astimezone(timezone.utc)
    ends_at = starts_at + timedelta(minutes=duration_minutes)
    query = db.query(Appointment).filter(
        Appointment.status.in_(ACTIVE_STATUSES),
        Appointment.starts_at >= starts_at - timedelta(minutes=240),
        Appointment.starts_at < ends_at,
    )
    # Use the appointment's stored duration to check interval overlap.
    for existing in query.all():
        if exclude_appointment_id is not None and existing.id == exclude_appointment_id:
            continue
        existing_start = existing.starts_at
        if existing_start.tzinfo is None:
            existing_start = existing_start.replace(tzinfo=timezone.utc)
        existing_end = existing_start + timedelta(minutes=existing.duration_minutes)
        if starts_at < existing_end and existing_start < ends_at:
            if existing.patient_id == patient_id:
                raise BookingConflict("This patient already has an overlapping appointment.")
            if doctor_id is not None and existing.doctor_id == doctor_id:
                raise BookingConflict("This doctor already has an overlapping appointment.")
