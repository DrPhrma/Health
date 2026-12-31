"""Optional local-only demo data. Never run this against a production database."""
from app.db.session import Base, engine, SessionLocal
from app.models import User, PatientProfile, PatientRecord
from app.core.security import hash_password
from app.services.identifiers import generate_uhid
from app.services.audit import log_action


def main():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(User).filter(User.role == "patient").count():
            print("Patient accounts already exist; demo seed skipped.")
            return
        demo_password = "DemoPatient#2027"
        samples = [
            ("Aarav Demo", "aarav.demo@example.com", "+91 90000 00001", "General check-up"),
            ("Mira Sample", "mira.sample@example.com", "+91 90000 00002", "Follow-up consultation"),
            ("Kabir Example", "kabir.example@example.com", "+91 90000 00003", "Seasonal allergy consultation"),
        ]
        for name, email, phone, reason in samples:
            user = User(full_name=name, email=email, phone=phone, password_hash=hash_password(demo_password), role="patient")
            db.add(user); db.flush()
            profile = PatientProfile(user_id=user.id, uhid=generate_uhid(db), symptoms=reason,
                                     self_reported_condition="Demo-only patient information")
            db.add(profile)
            log_action(db, None, "demo_patient_seeded", "patient", user.id)
        db.commit()
        print(f"Created {len(samples)} demo accounts. Password for all: {demo_password}")
        print("Change or delete these sample accounts before deployment.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
