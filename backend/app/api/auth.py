from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session
from app.api.deps import get_current_user
from app.core.config import settings
from app.core.security import SESSION_COOKIE, create_access_token, hash_password, verify_password
from app.db.session import get_db
from app.models import User, PatientProfile
from app.schemas.contracts import AuthIn, RegisterIn, UserOut, PasswordChangeIn
from app.services.audit import log_action
from app.services.identifiers import generate_uhid

router = APIRouter(prefix="/api/auth", tags=["authentication"])


def set_session(response: Response, user: User):
    response.set_cookie(
        key=SESSION_COOKIE,
        value=create_access_token(user.id, user.role),
        httponly=True,
        secure=settings.cookie_secure,
        samesite="none" if settings.cookie_secure else "lax",
        max_age=8 * 60 * 60,
        path="/",
    )


@router.post("/register", response_model=UserOut, status_code=201)
def register(payload: RegisterIn, response: Response, db: Session = Depends(get_db)):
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
    log_action(db, user.id, "patient_registered", "patient", user.id)
    db.commit()
    db.refresh(user)
    set_session(response, user)
    return user


@router.post("/login", response_model=UserOut)
def login(payload: AuthIn, response: Response, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if not user or not user.is_active or not verify_password(payload.password, user.password_hash):
        raise HTTPException(401, "Email or password is incorrect.")
    set_session(response, user)
    log_action(db, user.id, "login", "user", user.id)
    db.commit()
    return user


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"message": "Signed out."}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user


@router.post("/change-password")
def change_password(payload: PasswordChangeIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    current = payload.current_password
    new = payload.new_password
    if not verify_password(current, user.password_hash):
        raise HTTPException(400, "Current password is incorrect.")
    try:
        user.password_hash = hash_password(new)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    log_action(db, user.id, "password_changed", "user", user.id)
    db.commit()
    return {"message": "Password updated. Sign in again on other devices."}
