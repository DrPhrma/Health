from getpass import getpass
from app.db.session import Base, engine, SessionLocal
from app.models import User
from app.core.security import hash_password


def main():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        admins = db.query(User).filter(User.role == "admin").all()
        if len(admins) != 1:
            print(f"Expected exactly one administrator account; found {len(admins)}.")
            return
        password = getpass("New administrator password (minimum 12 characters): ")
        confirm = getpass("Confirm new password: ")
        if password != confirm:
            print("Passwords do not match.")
            return
        admins[0].password_hash = hash_password(password)
        db.commit()
        print("Administrator password updated.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
