import os
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import User, PatientRecord

router = APIRouter(prefix="/api/files", tags=["private files"])


@router.get("/{record_id}")
def patient_download_file(record_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    record = db.get(PatientRecord, record_id)
    if not record or record.is_archived or not record.file_path or not os.path.isfile(record.file_path): raise HTTPException(404, "File not found.")
    if user.role != "admin" and (record.patient_id != user.id or not record.patient_visible):
        raise HTTPException(404, "File not found.")
    return FileResponse(record.file_path, filename=record.original_filename, content_disposition_type="attachment")
