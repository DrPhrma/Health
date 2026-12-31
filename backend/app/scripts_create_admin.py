from getpass import getpass
from sqlalchemy.orm import Session
from pydantic import TypeAdapter, EmailStr, ValidationError
from app.db.session import Base, engine, SessionLocal
from app.models import User
from app.core.security import hash_password


def main():
    Base.metadata.create_all(bind=engine)
    db: Session = SessionLocal()
    try:
        if db.query(User).filter(User.role == "admin").count() >= 1:
            print("An administrator already exists. This setup command cannot create another admin.")
            return
        name = input("Administrator full name: ").strip()
        email = input("Administrator email: ").strip().lower()
        password = getpass("Password (minimum 12 characters): ")
        confirm = getpass("Confirm password: ")
        if not name or not email or password != confirm:
            print("Name/email is required and passwords must match.")
            return
        try:
            email = str(TypeAdapter(EmailStr).validate_python(email))
        except ValidationError:
            print("Enter a valid administrator email address.")
            return
        if db.query(User).filter(User.email == email).first():
            print("That email is already in use.")
            return
        user = User(full_name=name, email=email, password_hash=hash_password(password), role="admin", is_active=True)
        db.add(user)
        db.commit()
        print("Administrator created. Sign in at the website using this account.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
