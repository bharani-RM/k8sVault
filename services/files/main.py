import uuid
from pathlib import Path
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
import boto3
from common.config import get_settings
from common.database import Base, engine, get_db
from common.models import Folder, FileRecord, AuditEvent
from common.security import current_user

settings = get_settings()
s3 = boto3.client("s3", region_name=settings["AWS_REGION"])
BUCKET = settings["S3_BUCKET"]
Base.metadata.create_all(bind=engine)
app = FastAPI(title="Files Service", version="1.0")

class FolderBody(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    parent_id: int | None = None

def log(db, user_id, action, detail):
    db.add(AuditEvent(user_id=user_id, action=action, detail=detail))
    db.commit()

@app.get("/health")
def health():
    return {"status": "healthy", "service": "files"}

@app.get("/folders")
def list_folders(parent_id: int | None = None, user=Depends(current_user), db: Session=Depends(get_db)):
    q = db.query(Folder).filter(Folder.user_id == user.id)
    q = q.filter(Folder.parent_id == parent_id)
    return [{"id": f.id, "name": f.name, "parent_id": f.parent_id} for f in q.order_by(Folder.name).all()]

@app.post("/folders")
def create_folder(body: FolderBody, user=Depends(current_user), db: Session=Depends(get_db)):
    if body.parent_id is not None:
        parent = db.query(Folder).filter(Folder.id == body.parent_id, Folder.user_id == user.id).first()
        if not parent:
            raise HTTPException(404, "Parent folder not found")
    folder = Folder(user_id=user.id, parent_id=body.parent_id, name=body.name.strip())
    db.add(folder); db.commit(); db.refresh(folder)
    log(db, user.id, "folder_created", folder.name)
    return {"id": folder.id, "name": folder.name, "parent_id": folder.parent_id}

@app.delete("/folders/{folder_id}")
def delete_folder(folder_id: int, user=Depends(current_user), db: Session=Depends(get_db)):
    folder = db.query(Folder).filter(Folder.id == folder_id, Folder.user_id == user.id).first()
    if not folder: raise HTTPException(404, "Folder not found")
    if db.query(Folder).filter(Folder.parent_id == folder_id).first() or db.query(FileRecord).filter(FileRecord.folder_id == folder_id).first():
        raise HTTPException(409, "Folder must be empty before it can be deleted")
    db.delete(folder); db.commit()
    log(db, user.id, "folder_deleted", str(folder_id))
    return {"message": "Folder deleted"}

@app.get("/items")
def list_items(folder_id: int | None = None, user=Depends(current_user), db: Session=Depends(get_db)):
    if folder_id is not None and not db.query(Folder).filter(Folder.id == folder_id, Folder.user_id == user.id).first():
        raise HTTPException(404, "Folder not found")
    folders = db.query(Folder).filter(Folder.user_id == user.id, Folder.parent_id == folder_id).all()
    files = db.query(FileRecord).filter(FileRecord.user_id == user.id, FileRecord.folder_id == folder_id).all()
    return {"folders": [{"id": f.id, "name": f.name, "created_at": f.created_at} for f in folders],
            "files": [{"id": f.id, "name": f.original_name, "size": f.size_bytes,
                       "content_type": f.content_type, "created_at": f.created_at} for f in files]}

@app.post("/upload")
async def upload_file(folder_id: int | None = None, file: UploadFile = File(...),
                      user=Depends(current_user), db: Session=Depends(get_db)):
    if folder_id is not None and not db.query(Folder).filter(Folder.id == folder_id, Folder.user_id == user.id).first():
        raise HTTPException(404, "Folder not found")
    safe_name = Path(file.filename or "upload.bin").name
    key = f"users/{user.id}/{uuid.uuid4().hex}/{safe_name}"
    data = await file.read()
    if not data: raise HTTPException(400, "Empty files are not allowed")
    if len(data) > 50 * 1024 * 1024: raise HTTPException(413, "Maximum upload size is 50 MB")
    s3.put_object(Bucket=BUCKET, Key=key, Body=data,
                  ContentType=file.content_type or "application/octet-stream",
                  ServerSideEncryption="AES256")
    record = FileRecord(user_id=user.id, folder_id=folder_id, original_name=safe_name,
                        object_key=key, content_type=file.content_type, size_bytes=len(data))
    db.add(record); db.commit(); db.refresh(record)
    log(db, user.id, "file_uploaded", safe_name)
    return {"id": record.id, "name": record.original_name, "size": record.size_bytes}

@app.get("/download/{file_id}")
def download_file(file_id: int, user=Depends(current_user), db: Session=Depends(get_db)):
    record = db.query(FileRecord).filter(FileRecord.id == file_id, FileRecord.user_id == user.id).first()
    if not record: raise HTTPException(404, "File not found")
    try:
        obj = s3.get_object(Bucket=BUCKET, Key=record.object_key)
    except s3.exceptions.NoSuchKey:
        raise HTTPException(404, "Stored object not found")
    log(db, user.id, "file_downloaded", record.original_name)
    return StreamingResponse(obj["Body"], media_type=record.content_type or "application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{record.original_name}"'})

@app.delete("/{file_id}")
def delete_file(file_id: int, user=Depends(current_user), db: Session=Depends(get_db)):
    record = db.query(FileRecord).filter(FileRecord.id == file_id, FileRecord.user_id == user.id).first()
    if not record: raise HTTPException(404, "File not found")
    s3.delete_object(Bucket=BUCKET, Key=record.object_key)
    name = record.original_name
    db.delete(record); db.commit()
    log(db, user.id, "file_deleted", name)
    return {"message": "File deleted"}
