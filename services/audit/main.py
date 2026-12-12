from fastapi import FastAPI, Depends
from sqlalchemy.orm import Session
from common.database import Base, engine, get_db
from common.models import AuditEvent
from common.security import current_user

Base.metadata.create_all(bind=engine)
app = FastAPI(title="Audit Service", version="1.0")

@app.get("/health")
def health():
    return {"status": "healthy", "service": "audit"}

@app.get("/")
def get_activity(user=Depends(current_user), db: Session=Depends(get_db)):
    rows = db.query(AuditEvent).filter(AuditEvent.user_id == user.id).order_by(AuditEvent.created_at.desc()).limit(100).all()
    return [{"id": r.id, "action": r.action, "detail": r.detail, "created_at": r.created_at} for r in rows]
