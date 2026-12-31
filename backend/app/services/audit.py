import json
from sqlalchemy.orm import Session
from app.models import AuditLog


def log_action(db: Session, actor_id: int | None, action: str, entity_type: str, entity_id: str | int = "", details: dict | None = None):
    db.add(AuditLog(actor_id=actor_id, action=action, entity_type=entity_type,
                    entity_id=str(entity_id), details=json.dumps(details or {}, ensure_ascii=False)))
