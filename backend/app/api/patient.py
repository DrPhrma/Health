from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload
from app.api.deps import require_patient
from app.db.session import get_db
from app.models import User, PatientProfile, Appointment, PatientRecord
from app.schemas.contracts import ProfileIn
from app.services.audit import log_action

router = APIRouter(prefix="/api/patient", tags=["patient portal"])


@router.get("/profile")
def get_profile(user: User = Depends(require_patient), db: Session = Depends(get_db)):
    profile = db.query(PatientProfile).filter(PatientProfile.user_id == user.id).first()
    if not profile:
        raise HTTPException(404, "Patient profile not found.")
    return {"user": {"id": user.id, "full_name": user.full_name, "email": user.email, "phone": user.phone}, "profile": profile}


@router.put("/profile")
def update_profile(payload: ProfileIn, user: User = Depends(require_patient), db: Session = Depends(get_db)):
    profile = db.query(PatientProfile).filter(PatientProfile.user_id == user.id).first()
    if not profile:
        raise HTTPException(404, "Patient profile not found.")
    changes = payload.model_dump()
    for key, value in changes.items():
        setattr(profile, key, value.strip() if isinstance(value, str) else value)
    profile.intake_submitted_at = datetime.now(timezone.utc)
    log_action(db, user.id, "patient_intake_updated", "patient_profile", profile.id,
               {"changed_fields": list(changes.keys())})
    db.commit()
    db.refresh(profile)
    return profile


@router.get("/appointments")
def my_appointments(user: User = Depends(require_patient), db: Session = Depends(get_db)):
    rows = db.query(Appointment).options(
        joinedload(Appointment.doctor), joinedload(Appointment.department)
    ).filter(Appointment.patient_id == user.id).order_by(Appointment.starts_at.desc()).all()
    return [{"id": a.id, "starts_at": (a.starts_at.replace(tzinfo=timezone.utc) if a.starts_at.tzinfo is None else a.starts_at).isoformat(), "duration_minutes": a.duration_minutes,
             "appointment_type": a.appointment_type, "status": a.status,
             "doctor": a.doctor.full_name if a.doctor else None,
             "department": a.department.name if a.department else None} for a in rows]


@router.get("/records")
def my_records(user: User = Depends(require_patient), db: Session = Depends(get_db)):
    rows = db.query(PatientRecord).filter(
        PatientRecord.patient_id == user.id, PatientRecord.patient_visible.is_(True), PatientRecord.is_archived.is_(False)
    ).order_by(PatientRecord.created_at.desc()).all()
    return [{"id": r.id, "record_type": r.record_type, "title": r.title, "body": r.body,
             "has_file": bool(r.file_path), "original_filename": r.original_filename,
             "record_date": r.record_date or r.created_at.date().isoformat(), "created_at": r.created_at} for r in rows]
