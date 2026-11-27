# app/models/storage.py
from app import db
from datetime import datetime
from typing import Any, TYPE_CHECKING


class StorageFile(db.Model):
    __tablename__ = "storage_files"

    if TYPE_CHECKING:
        def __init__(self, **kwargs: Any) -> None: ...

    id = db.Column(db.Integer, primary_key=True)

    # File Information
    original_filename = db.Column(db.String(255), nullable=False)
    stored_filename = db.Column(db.String(255), nullable=False, unique=True)  # UUID-based name on disk
    file_path = db.Column(db.String(500), nullable=False)
    file_size = db.Column(db.BigInteger, default=0)        
    mime_type = db.Column(db.String(100))
    file_extension = db.Column(db.String(20))
    category = db.Column(db.String(50))                    

    # Metadata
    description = db.Column(db.Text)
    tags = db.Column(db.String(500))                       

    # Upload info
    uploaded_by = db.Column(db.Integer, nullable=True)     # User ID
    uploaded_by_name = db.Column(db.String(100), nullable=True)

    # Timestamps
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def file_size_display(self):
        """Return human-readable file size"""
        size = self.file_size or 0
        if size < 1024:
            return f"{size} B"
        elif size < 1024 ** 2:
            return f"{size / 1024:.1f} KB"
        elif size < 1024 ** 3:
            return f"{size / (1024 ** 2):.1f} MB"
        return f"{size / (1024 ** 3):.1f} GB"

    def to_dict(self):
        return {
            "id": self.id,
            "originalFilename": self.original_filename,
            "storedFilename": self.stored_filename,
            "fileSize": self.file_size,
            "fileSizeDisplay": self.file_size_display(),
            "mimeType": self.mime_type,
            "fileExtension": self.file_extension,
            "category": self.category,
            "description": self.description,
            "tags": self.tags,
            "uploadedBy": self.uploaded_by,
            "uploadedByName": self.uploaded_by_name,
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "updatedAt": self.updated_at.isoformat() if self.updated_at else None,
        }