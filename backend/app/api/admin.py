import json
import os
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload
from app.api.deps import require_admin, get_current_user
from app.core.config import settings
from app.core.security import hash_password
from app.db.session import get_db
from app.models import User, PatientProfile, Department, Doctor, Appointment, PatientRecord, AuditLog
from app.schemas.contracts import PatientCreateIn, DepartmentIn, DoctorIn, AppointmentIn, AppointmentStatusIn, RecordIn, AdminPatientPatch, ProfileIn
from app.services.audit import log_action
from app.services.booking import ensure_no_booking_conflict, BookingConflict
from app.services.identifiers import generate_uhid

router = APIRouter(prefix="/api/admin", tags=["admin console"])


def patient_summary(user: User):
    p = user.patient_profile
    return {"id": user.id, "full_name": user.full_name, "email": user.email, "phone": user.phone,
            "uhid": p.uhid if p else "", "intake_submitted_at": p.intake_submitted_at if p else None,
            "archived": bool(p and p.archived_at), "created_at": user.created_at, "last_updated": p.updated_at if p else user.created_at}


@router.get("/overview")
def overview(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    total = db.query(User).filter(User.role == "patient").count()
    active = db.query(User).join(PatientProfile).filter(User.role == "patient", User.is_active.is_(True), PatientProfile.archived_at.is_(None)).count()
    submitted = db.query(PatientProfile).filter(PatientProfile.intake_submitted_at.is_not(None)).count()
    active_submitted = db.query(PatientProfile).join(User).filter(
        User.role == "patient", User.is_active.is_(True), PatientProfile.archived_at.is_(None),
        PatientProfile.intake_submitted_at.is_not(None)
    ).count()
    pending_intake = max(0, active - active_submitted)
    total_records = db.query(PatientRecord).filter(PatientRecord.is_archived.is_(False)).count()
    diagnosis_records = db.query(PatientRecord).filter(PatientRecord.is_archived.is_(False), PatientRecord.record_type == "diagnosis").count()
    treatment_records = db.query(PatientRecord).filter(PatientRecord.is_archived.is_(False), PatientRecord.record_type == "treatment").count()
    month_labels = []
    month_counts = {}
    current = datetime.now(timezone.utc).date().replace(day=1)
    for offset in range(5, -1, -1):
        month_number = current.month - offset
        year = current.year
        while month_number <= 0:
            month_number += 12
            year -= 1
        key = f"{year:04d}-{month_number:02d}"
        month_labels.append(key)
        month_counts[key] = 0
    cutoff_date = datetime.strptime(month_labels[0] + "-01", "%Y-%m-%d").replace(tzinfo=timezone.utc)
    patient_dates = db.query(User.created_at).filter(
        User.role == "patient", User.created_at >= cutoff_date
    ).all()
    for (created_at,) in patient_dates:
        if created_at:
            key = created_at.strftime("%Y-%m")
            if key in month_counts:
                month_counts[key] += 1
    registrations_by_month = [{"month": key, "count": month_counts[key]} for key in month_labels]
    recent_patients = db.query(User).options(joinedload(User.patient_profile)).filter(
        User.role == "patient"
    ).order_by(User.created_at.desc()).limit(6).all()
    activities = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(8).all()
    return {
        "stats": {"total_patients": total, "active_patients": active, "intake_submissions": submitted,
                  "active_intake_submissions": active_submitted, "pending_intake": pending_intake,
                  "total_records": total_records, "diagnosis_records": diagnosis_records, "treatment_records": treatment_records},
        "registrations_by_month": registrations_by_month,
        "recent_patients": [patient_summary(u) for u in recent_patients],
        "recent_activity": [{"id": x.id, "action": x.action, "entity_type": x.entity_type,
                             "created_at": x.created_at} for x in activities],
    }


@router.get("/patients")
def list_patients(status: str = "all", include_archived: bool | None = None,
                  admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    if status not in {"all", "active", "archived"}:
        raise HTTPException(422, "Status must be all, active or archived.")
    query = db.query(User).options(joinedload(User.patient_profile)).join(PatientProfile).filter(User.role == "patient")
    if status == "active" or (include_archived is False and status == "all"):
        query = query.filter(PatientProfile.archived_at.is_(None))
    elif status == "archived":
        query = query.filter(PatientProfile.archived_at.is_not(None))
    rows = query.order_by(User.created_at.desc()).limit(1000).all()
    return [patient_summary(u) for u in rows]


@router.post("/patients/search")
def search_patients(payload: dict, status: str = "all",
                    admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    if status not in {"all", "active", "archived"}:
        raise HTTPException(422, "Status must be all, active or archived.")
    term = str(payload.get("query", "")).strip()
    if not term:
        return []
    like = f"%{term[:100]}%"
    query = db.query(User).options(joinedload(User.patient_profile)).join(PatientProfile).outerjoin(
        PatientRecord, PatientRecord.patient_id == User.id
    ).filter(
        User.role == "patient",
        or_(
            User.full_name.ilike(like), User.email.ilike(like), User.phone.ilike(like),
            PatientProfile.uhid.ilike(like), PatientProfile.self_reported_condition.ilike(like),
            PatientProfile.existing_conditions.ilike(like), PatientProfile.symptoms.ilike(like),
            PatientRecord.title.ilike(like), PatientRecord.body.ilike(like)
        )
    )
    if status == "active":
        query = query.filter(PatientProfile.archived_at.is_(None))
    elif status == "archived":
        query = query.filter(PatientProfile.archived_at.is_not(None))
    rows = query.distinct().order_by(User.created_at.desc()).limit(250).all()
    return [patient_summary(u) for u in rows]


@router.post("/patients", status_code=201)
def create_patient(payload: PatientCreateIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    email = payload.email.lower().strip()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(409, "An account with this email already exists.")
    try:
        hashed = hash_password(payload.password)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    user = User(email=email, full_name=payload.full_name.strip(), phone=payload.phone.strip(), password_hash=hashed, role="patient")
    db.add(user)
    db.flush()
    profile = PatientProfile(user_id=user.id, uhid=generate_uhid(db))
    db.add(profile)
    log_action(db, admin.id, "patient_account_created", "patient", user.id)
    db.commit()
    db.refresh(user)
    return patient_summary(user)


@router.get("/patients/{patient_id}")
def get_patient(patient_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == patient_id, User.role == "patient").first()
    if not user or not user.patient_profile:
        raise HTTPException(404, "Patient not found.")
    return {"user": {"id": user.id, "full_name": user.full_name, "email": user.email, "phone": user.phone,
                      "created_at": user.created_at}, "profile": user.patient_profile}


@router.patch("/patients/{patient_id}")
def update_patient(patient_id: int, payload: AdminPatientPatch, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == patient_id, User.role == "patient").first()
    if not user:
        raise HTTPException(404, "Patient not found.")
    updates = payload.model_dump(exclude_unset=True)
    if updates.get("email") is not None:
        updates["email"] = str(updates["email"]).lower().strip()
        existing = db.query(User).filter(User.email == updates["email"], User.id != user.id).first()
        if existing:
            raise HTTPException(409, "That email address is already in use.")
    for key, value in updates.items():
        setattr(user, key, value.strip() if isinstance(value, str) else value)
    if user.patient_profile:
        user.patient_profile.updated_at = datetime.now(timezone.utc)
    log_action(db, admin.id, "patient_account_updated", "patient", patient_id, {"changed_fields": list(updates.keys())})
    db.commit()
    return patient_summary(user)


@router.patch("/patients/{patient_id}/profile")
def update_patient_profile(patient_id: int, payload: ProfileIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    patient = db.query(User).filter(User.id == patient_id, User.role == "patient").first()
    if not patient or not patient.patient_profile:
        raise HTTPException(404, "Patient not found.")
    updates = payload.model_dump()
    for key, value in updates.items():
        setattr(patient.patient_profile, key, value.strip() if isinstance(value, str) else value)
    log_action(db, admin.id, "patient_profile_admin_updated", "patient_profile", patient.patient_profile.id,
               {"changed_fields": list(updates.keys())})
    db.commit()
    db.refresh(patient.patient_profile)
    return patient.patient_profile


@router.post("/patients/{patient_id}/archive")
def archive_patient(patient_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == patient_id, User.role == "patient").first()
    if not user or not user.patient_profile:
        raise HTTPException(404, "Patient not found.")
    if user.patient_profile.archived_at is None:
        user.patient_profile.archived_at = datetime.now(timezone.utc)
        user.is_active = False
        log_action(db, admin.id, "patient_archived", "patient", patient_id)
        db.commit()
    return {"message": "Patient archived. Historical records have been retained."}


@router.post("/patients/{patient_id}/unarchive")
def unarchive_patient(patient_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == patient_id, User.role == "patient").first()
    if not user or not user.patient_profile:
        raise HTTPException(404, "Patient not found.")
    if user.patient_profile.archived_at is not None:
        user.patient_profile.archived_at = None
        user.is_active = True
        log_action(db, admin.id, "patient_unarchived", "patient", patient_id)
        db.commit()
    return {"message": "Patient account restored and can sign in again."}


@router.get("/departments")
def list_departments(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return [{"id": d.id, "name": d.name, "description": d.description, "visiting_hours": d.visiting_hours, "is_active": d.is_active}
            for d in db.query(Department).order_by(Department.name).all()]


@router.post("/departments", status_code=201)
def create_department(payload: DepartmentIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    if db.query(Department).filter(func.lower(Department.name) == payload.name.lower()).first():
        raise HTTPException(409, "Department already exists.")
    item = Department(**payload.model_dump())
    db.add(item)
    db.flush()
    log_action(db, admin.id, "department_created", "department", item.id)
    db.commit()
    return {"id": item.id, **payload.model_dump(), "is_active": True}


@router.patch("/departments/{department_id}")
def update_department(department_id: int, payload: DepartmentIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    item = db.get(Department, department_id)
    if not item:
        raise HTTPException(404, "Department not found.")
    for key, value in payload.model_dump().items(): setattr(item, key, value)
    log_action(db, admin.id, "department_updated", "department", item.id)
    db.commit()
    return {"id": item.id, "name": item.name, "description": item.description, "visiting_hours": item.visiting_hours, "is_active": item.is_active}


@router.post("/departments/{department_id}/archive")
def archive_department(department_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    item = db.get(Department, department_id)
    if not item: raise HTTPException(404, "Department not found.")
    item.is_active = False
    log_action(db, admin.id, "department_archived", "department", item.id)
    db.commit()
    return {"message": "Department archived."}


@router.get("/doctors")
def list_doctors(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(Doctor).options(joinedload(Doctor.department)).order_by(Doctor.full_name).all()
    return [{"id": d.id, "full_name": d.full_name, "qualification": d.qualification, "specialty": d.specialty,
             "department_id": d.department_id, "department": d.department.name if d.department else "General",
             "visiting_hours": d.visiting_hours, "bio": d.bio, "is_active": d.is_active} for d in rows]


@router.post("/doctors", status_code=201)
def create_doctor(payload: DoctorIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    if payload.department_id and not db.get(Department, payload.department_id):
        raise HTTPException(422, "Selected department does not exist.")
    item = Doctor(**payload.model_dump())
    db.add(item); db.flush()
    log_action(db, admin.id, "doctor_created", "doctor", item.id)
    db.commit()
    return {"id": item.id, **payload.model_dump(), "is_active": True}


@router.patch("/doctors/{doctor_id}")
def update_doctor(doctor_id: int, payload: DoctorIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    item = db.get(Doctor, doctor_id)
    if not item: raise HTTPException(404, "Doctor not found.")
    if payload.department_id and not db.get(Department, payload.department_id):
        raise HTTPException(422, "Selected department does not exist.")
    for key, value in payload.model_dump().items(): setattr(item, key, value)
    log_action(db, admin.id, "doctor_updated", "doctor", item.id)
    db.commit()
    return {"id": item.id, **payload.model_dump(), "is_active": item.is_active}


@router.post("/doctors/{doctor_id}/archive")
def archive_doctor(doctor_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    item = db.get(Doctor, doctor_id)
    if not item: raise HTTPException(404, "Doctor not found.")
    item.is_active = False
    log_action(db, admin.id, "doctor_archived", "doctor", item.id)
    db.commit()
    return {"message": "Doctor archived."}


@router.get("/appointments")
def list_appointments(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(Appointment).options(
        joinedload(Appointment.patient), joinedload(Appointment.doctor), joinedload(Appointment.department)
    ).order_by(Appointment.starts_at.desc()).limit(500).all()
    return [{"id": a.id, "patient_id": a.patient_id, "patient_name": a.patient.full_name,
             "doctor_id": a.doctor_id, "doctor": a.doctor.full_name if a.doctor else "Unassigned",
             "department_id": a.department_id, "department": a.department.name if a.department else "Unassigned",
             "starts_at": (a.starts_at.replace(tzinfo=timezone.utc) if a.starts_at.tzinfo is None else a.starts_at).isoformat(), "duration_minutes": a.duration_minutes, "appointment_type": a.appointment_type,
             "status": a.status, "notes": a.notes} for a in rows]


@router.post("/appointments", status_code=201)
def create_appointment(payload: AppointmentIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    patient = db.query(User).filter(User.id == payload.patient_id, User.role == "patient", User.is_active.is_(True)).first()
    if not patient: raise HTTPException(404, "Active patient not found.")
    if payload.doctor_id and not db.query(Doctor).filter(Doctor.id == payload.doctor_id, Doctor.is_active.is_(True)).first(): raise HTTPException(422, "Active doctor not found.")
    if payload.department_id and not db.query(Department).filter(Department.id == payload.department_id, Department.is_active.is_(True)).first(): raise HTTPException(422, "Active department not found.")
    starts = payload.starts_at.astimezone(timezone.utc)
    try:
        ensure_no_booking_conflict(db, starts, payload.duration_minutes, payload.doctor_id, payload.patient_id)
    except BookingConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    item = Appointment(**{**payload.model_dump(exclude={"starts_at"}), "starts_at": starts})
    db.add(item); db.flush()
    log_action(db, admin.id, "appointment_created", "appointment", item.id)
    db.commit()
    return {"id": item.id, "patient_id": item.patient_id, "starts_at": (item.starts_at.replace(tzinfo=timezone.utc) if item.starts_at.tzinfo is None else item.starts_at).isoformat(), "status": item.status}


@router.patch("/appointments/{appointment_id}/status")
def update_appointment_status(appointment_id: int, payload: AppointmentStatusIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    allowed = {"scheduled", "confirmed", "completed", "cancelled", "no_show"}
    if payload.status not in allowed: raise HTTPException(422, "Invalid appointment status.")
    item = db.get(Appointment, appointment_id)
    if not item: raise HTTPException(404, "Appointment not found.")
    item.status = payload.status
    log_action(db, admin.id, "appointment_status_changed", "appointment", item.id, {"status": payload.status})
    db.commit()
    return {"id": item.id, "status": item.status}


@router.patch("/appointments/{appointment_id}")
def reschedule_appointment(appointment_id: int, payload: AppointmentIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    item = db.get(Appointment, appointment_id)
    if not item:
        raise HTTPException(404, "Appointment not found.")
    if item.status in {"completed", "cancelled", "no_show"}:
        raise HTTPException(409, "Closed appointments cannot be rescheduled.")
    patient = db.query(User).filter(User.id == payload.patient_id, User.role == "patient", User.is_active.is_(True)).first()
    if not patient:
        raise HTTPException(404, "Active patient not found.")
    if payload.doctor_id and not db.query(Doctor).filter(Doctor.id == payload.doctor_id, Doctor.is_active.is_(True)).first():
        raise HTTPException(422, "Active doctor not found.")
    if payload.department_id and not db.query(Department).filter(Department.id == payload.department_id, Department.is_active.is_(True)).first():
        raise HTTPException(422, "Active department not found.")
    starts = payload.starts_at.astimezone(timezone.utc)
    try:
        ensure_no_booking_conflict(db, starts, payload.duration_minutes, payload.doctor_id, payload.patient_id, exclude_appointment_id=item.id)
    except BookingConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    for key, value in payload.model_dump(exclude={"starts_at"}).items():
        setattr(item, key, value)
    item.starts_at = starts
    log_action(db, admin.id, "appointment_rescheduled", "appointment", item.id)
    db.commit()
    return {"id": item.id, "patient_id": item.patient_id, "starts_at": (item.starts_at.replace(tzinfo=timezone.utc) if item.starts_at.tzinfo is None else item.starts_at).isoformat(), "status": item.status}


@router.get("/patients/{patient_id}/records")
def list_patient_records(patient_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    if not db.query(User).filter(User.id == patient_id, User.role == "patient").first(): raise HTTPException(404, "Patient not found.")
    rows = db.query(PatientRecord).filter(PatientRecord.patient_id == patient_id, PatientRecord.is_archived.is_(False)).order_by(PatientRecord.created_at.desc()).all()
    return [{"id": r.id, "record_type": r.record_type, "title": r.title, "body": r.body,
             "patient_visible": r.patient_visible, "is_archived": r.is_archived, "has_file": bool(r.file_path), "original_filename": r.original_filename,
             "record_date": r.record_date or r.created_at.date().isoformat(), "created_at": r.created_at} for r in rows]


@router.post("/patients/{patient_id}/records", status_code=201)
def create_patient_record(patient_id: int, payload: RecordIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    patient = db.query(User).filter(User.id == patient_id, User.role == "patient").first()
    if not patient: raise HTTPException(404, "Patient not found.")
    if payload.record_type in {"prescription", "report"} and not payload.patient_visible:
        # Visibility is explicit; this branch documents that sensitive documents are private by default.
        pass
    record_data = payload.model_dump()
    record_data["record_date"] = record_data["record_date"] or date.today().isoformat()
    item = PatientRecord(patient_id=patient_id, created_by=admin.id, **record_data)
    db.add(item); db.flush()
    log_action(db, admin.id, "patient_record_created", "patient_record", item.id,
               {"record_type": item.record_type, "patient_visible": item.patient_visible})
    db.commit()
    return {"id": item.id, "record_type": item.record_type, "title": item.title, "patient_visible": item.patient_visible}


@router.patch("/patients/{patient_id}/records/{record_id}")
def update_patient_record(patient_id: int, record_id: int, payload: RecordIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    item = db.query(PatientRecord).filter(PatientRecord.id == record_id, PatientRecord.patient_id == patient_id, PatientRecord.is_archived.is_(False)).first()
    if not item:
        raise HTTPException(404, "Patient record not found.")
    updates = payload.model_dump()
    updates["record_date"] = updates["record_date"] or date.today().isoformat()
    for key, value in updates.items():
        setattr(item, key, value)
    log_action(db, admin.id, "patient_record_updated", "patient_record", item.id,
               {"record_type": item.record_type, "patient_visible": item.patient_visible})
    db.commit()
    return {"id": item.id, "record_type": item.record_type, "title": item.title, "patient_visible": item.patient_visible}


@router.post("/patients/{patient_id}/records/{record_id}/archive")
def archive_patient_record(patient_id: int, record_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    item = db.query(PatientRecord).filter(PatientRecord.id == record_id, PatientRecord.patient_id == patient_id, PatientRecord.is_archived.is_(False)).first()
    if not item:
        raise HTTPException(404, "Patient record not found.")
    item.is_archived = True
    item.patient_visible = False
    log_action(db, admin.id, "patient_record_archived", "patient_record", item.id)
    db.commit()
    return {"message": "Patient record archived."}


@router.post("/patients/{patient_id}/records/upload", status_code=201)
async def upload_patient_record(patient_id: int, record_type: str = Form(...), title: str = Form(...),
                                patient_visible: bool = Form(False), body: str = Form(""), record_date: str = Form(""),
                                file: UploadFile = File(...), admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    if record_type not in {"diagnosis", "treatment", "report", "prescription", "note"}: raise HTTPException(422, "Invalid record type.")
    if not db.query(User).filter(User.id == patient_id, User.role == "patient").first(): raise HTTPException(404, "Patient not found.")
    try:
        parsed_record_date = date.fromisoformat(record_date) if record_date else date.today()
    except ValueError as exc:
        raise HTTPException(422, "Record date must be YYYY-MM-DD.") from exc
    allowed = {"application/pdf": {".pdf"}, "image/jpeg": {".jpg", ".jpeg"}, "image/png": {".png"}}
    suffix = Path(file.filename or "").suffix.lower()
    if file.content_type not in allowed or suffix not in allowed.get(file.content_type, set()):
        raise HTTPException(415, "Only PDF, JPG and PNG files are accepted.")
    content = await file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if len(content) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"File must be {settings.max_upload_mb} MB or smaller.")
    signatures = {".pdf": content.startswith(b"%PDF-"), ".jpg": content.startswith(b"\xff\xd8\xff"),
                  ".jpeg": content.startswith(b"\xff\xd8\xff"), ".png": content.startswith(b"\x89PNG\r\n\x1a\n")}
    if not signatures.get(suffix, False):
        raise HTTPException(415, "The uploaded file contents do not match the selected file type.")
    os.makedirs(settings.upload_dir, exist_ok=True)
    stored_name = f"{uuid.uuid4().hex}{suffix}"
    path = os.path.join(settings.upload_dir, stored_name)
    with open(path, "wb") as target: target.write(content)
    item = PatientRecord(patient_id=patient_id, created_by=admin.id, record_type=record_type,
                         title=title[:160], body=body[:10000], patient_visible=patient_visible,
                         record_date=parsed_record_date.isoformat(), file_path=path, original_filename="".join(ch for ch in Path(file.filename or "document").name if ch.isprintable())[:180])
    db.add(item); db.flush()
    log_action(db, admin.id, "patient_record_uploaded", "patient_record", item.id,
               {"record_type": record_type, "patient_visible": patient_visible})
    db.commit()
    return {"id": item.id, "title": item.title, "record_type": item.record_type, "patient_visible": item.patient_visible}


@router.get("/audit")
def audit_history(limit: int = 100, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(min(max(limit, 1), 250)).all()
    return [{"id": r.id, "actor_id": r.actor_id, "action": r.action, "entity_type": r.entity_type,
             "entity_id": r.entity_id, "details": r.details, "created_at": r.created_at} for r in rows]


@router.get("/files/{record_id}")
def admin_download_file(record_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    record = db.get(PatientRecord, record_id)
    if not record or record.is_archived or not record.file_path or not os.path.isfile(record.file_path): raise HTTPException(404, "File not found.")
    return FileResponse(record.file_path, filename=record.original_filename, content_disposition_type="attachment")
