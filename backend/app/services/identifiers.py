from datetime import datetime, timezone
from uuid import uuid4


def generate_uhid(db=None) -> str:
    # Random suffix avoids count-based races during simultaneous registrations.
    year = datetime.now(timezone.utc).year
    return f"NSH-{year}-{uuid4().hex[:8].upper()}"
