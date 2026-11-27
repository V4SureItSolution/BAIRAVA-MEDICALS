# app/models/additional_info.py
from app import db
from datetime import datetime
from typing import Any, TYPE_CHECKING


class AdditionalInfoNote(db.Model):
    __tablename__ = "additional_info_notes"

    if TYPE_CHECKING:
        def __init__(self, **kwargs: Any) -> None: ...

    id = db.Column(db.Integer, primary_key=True)

    # Note Content and Classification
    title = db.Column(db.String(255), nullable=False)
    category = db.Column(db.String(100), nullable=False, default="General")
    # Categories: 'Software Guide', 'SOP & Procedures', 'Credentials & Config', 'Troubleshooting', 'Policies & Compliance', 'General'
    
    content = db.Column(db.Text, nullable=False)
    priority = db.Column(db.String(50), nullable=False, default="Normal")
    # Priority: 'Low', 'Normal', 'High', 'Urgent'

    is_pinned = db.Column(db.Boolean, default=False, nullable=False)
    tags = db.Column(db.String(500), nullable=True)  # Comma-separated tags, e.g. "billing, thermal-printer, gst"

    # User Tracking
    created_by = db.Column(db.Integer, nullable=True)
    created_by_name = db.Column(db.String(100), nullable=True, default="Admin")
    updated_by_name = db.Column(db.String(100), nullable=True)

    # Timestamps
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_dict(self):
        return {
            "id": self.id,
            "title": self.title,
            "category": self.category,
            "content": self.content,
            "priority": self.priority,
            "isPinned": bool(self.is_pinned),
            "tags": [t.strip() for t in self.tags.split(",") if t.strip()] if self.tags else [],
            "tagsRaw": self.tags or "",
            "createdBy": self.created_by,
            "createdByName": self.created_by_name or "System",
            "updatedByName": self.updated_by_name or self.created_by_name or "System",
            "createdAt": self.created_at.strftime("%Y-%m-%d %H:%M:%S") if self.created_at else None,
            "updatedAt": self.updated_at.strftime("%Y-%m-%d %H:%M:%S") if self.updated_at else None,
            "createdAtIso": self.created_at.isoformat() if self.created_at else None,
            "updatedAtIso": self.updated_at.isoformat() if self.updated_at else None,
        }
