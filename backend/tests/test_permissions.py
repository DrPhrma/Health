import pytest
from fastapi import HTTPException
from app.models import User
from app.api.deps import require_admin, require_patient


def test_patient_cannot_use_admin_dependency():
    patient = User(id=11, role="patient")
    with pytest.raises(HTTPException) as exc:
        require_admin(patient)
    assert exc.value.status_code == 403


def test_admin_cannot_use_patient_dependency():
    admin = User(id=1, role="admin")
    with pytest.raises(HTTPException) as exc:
        require_patient(admin)
    assert exc.value.status_code == 403


def test_correct_roles_are_accepted():
    admin = User(id=1, role="admin")
    patient = User(id=11, role="patient")
    assert require_admin(admin) is admin
    assert require_patient(patient) is patient


def test_database_allows_only_one_admin_account():
    from sqlalchemy import create_engine
    from sqlalchemy.exc import IntegrityError
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool
    from app.db.session import Base

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)
    db = Session()
    try:
        db.add(User(full_name="First Admin", email="first-admin@example.com", phone="", password_hash="x", role="admin"))
        db.commit()
        db.add(User(full_name="Second Admin", email="second-admin@example.com", phone="", password_hash="x", role="admin"))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
    finally:
        db.close()
        engine.dispose()
