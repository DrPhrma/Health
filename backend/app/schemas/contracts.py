from datetime import datetime, date
from decimal import Decimal, InvalidOperation
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    phone: str
    role: str
    model_config = ConfigDict(from_attributes=True)


class AuthIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)


class PasswordChangeIn(BaseModel):
    current_password: str = Field(min_length=12, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)


class RegisterIn(AuthIn):
    full_name: str = Field(min_length=2, max_length=120)
    phone: str = Field(default="", max_length=24)


class ProfileIn(BaseModel):
    date_of_birth: str = Field(default="", max_length=10)
    age_years: str = Field(default="", max_length=3)
    sex: str = Field(default="", max_length=30)
    height_cm: str = Field(default="", max_length=12)
    weight_kg: str = Field(default="", max_length=12)
    symptoms: str = Field(default="", max_length=5000)
    self_reported_condition: str = Field(default="", max_length=3000)
    allergies: str = Field(default="", max_length=2000)
    existing_conditions: str = Field(default="", max_length=3000)
    current_medications: str = Field(default="", max_length=3000)
    medical_history: str = Field(default="", max_length=5000)
    emergency_contact: str = Field(default="", max_length=40)

    @field_validator("date_of_birth")
    @classmethod
    def validate_date_of_birth(cls, value: str):
        if value:
            try:
                parsed = date.fromisoformat(value)
            except ValueError as exc:
                raise ValueError("Date of birth must be a valid YYYY-MM-DD date.") from exc
            if parsed > date.today():
                raise ValueError("Date of birth cannot be in the future.")
        return value

    @field_validator("age_years")
    @classmethod
    def validate_age(cls, value: str):
        if value:
            if not value.isdigit() or not 0 <= int(value) <= 120:
                raise ValueError("Age must be a whole number from 0 to 120.")
        return value

    @field_validator("height_cm", "weight_kg")
    @classmethod
    def validate_measurement(cls, value: str, info):
        if value:
            try:
                number = Decimal(value)
            except InvalidOperation as exc:
                raise ValueError("Enter a valid numeric measurement.") from exc
            low, high = (Decimal("30"), Decimal("260")) if info.field_name == "height_cm" else (Decimal("1"), Decimal("500"))
            if not number.is_finite() or not low <= number <= high:
                raise ValueError(f"{info.field_name} is outside the accepted range.")
        return value


class ProfileOut(ProfileIn):
    id: int
    user_id: int
    uhid: str
    intake_submitted_at: datetime | None = None
    updated_at: datetime
    model_config = ConfigDict(from_attributes=True)


class PatientCreateIn(RegisterIn):
    pass


class DepartmentIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    description: str = Field(default="", max_length=3000)
    visiting_hours: str = Field(default="By appointment", max_length=120)


class DoctorIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    qualification: str = Field(default="", max_length=120)
    specialty: str = Field(default="", max_length=100)
    department_id: int | None = None
    visiting_hours: str = Field(default="By appointment", max_length=120)
    bio: str = Field(default="", max_length=3000)


class AppointmentIn(BaseModel):
    patient_id: int
    doctor_id: int | None = None
    department_id: int | None = None
    starts_at: datetime
    duration_minutes: int = Field(default=30, ge=10, le=240)
    appointment_type: str = Field(default="OPD", max_length=40)
    notes: str = Field(default="", max_length=2000)

    @field_validator("starts_at")
    @classmethod
    def require_timezone(cls, value: datetime):
        if value.tzinfo is None:
            raise ValueError("Appointment time must include a timezone.")
        return value


class AppointmentStatusIn(BaseModel):
    status: str


class RecordIn(BaseModel):
    record_type: str = Field(pattern="^(note|diagnosis|treatment|prescription|report)$")
    title: str = Field(min_length=2, max_length=160)
    body: str = Field(default="", max_length=10000)
    record_date: str = Field(default="", max_length=10)
    patient_visible: bool = False

    @field_validator("record_date")
    @classmethod
    def validate_record_date(cls, value: str):
        if value:
            try:
                date.fromisoformat(value)
            except ValueError as exc:
                raise ValueError("Record date must be a valid YYYY-MM-DD date.") from exc
        return value


class AdminPatientPatch(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=24)

