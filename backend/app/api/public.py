from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models import Department, Doctor

router = APIRouter(prefix="/api/public", tags=["public information"])


@router.get("/departments")
def departments(db: Session = Depends(get_db)):
    rows = db.query(Department).filter(Department.is_active.is_(True)).order_by(Department.name).all()
    return [{"id": d.id, "name": d.name, "description": d.description, "visiting_hours": d.visiting_hours} for d in rows]


@router.get("/doctors")
def doctors(db: Session = Depends(get_db)):
    rows = db.query(Doctor).filter(Doctor.is_active.is_(True)).order_by(Doctor.full_name).all()
    return [{"id": d.id, "full_name": d.full_name, "qualification": d.qualification,
             "specialty": d.specialty, "department_id": d.department_id,
             "department": d.department.name if d.department else "General",
             "visiting_hours": d.visiting_hours, "bio": d.bio} for d in rows]
