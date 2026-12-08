from datetime import datetime, timezone
from typing import Any, TYPE_CHECKING
from app import db


def _utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Customer(db.Model):
    __tablename__ = "customers"

    if TYPE_CHECKING:
        def __init__(self, **kwargs: Any) -> None: ...

    id = db.Column(db.Integer, primary_key=True)
    patient_id = db.Column(db.String(50), unique=True, nullable=True, index=True)

    # Patient & Customer Information
    name = db.Column(db.String(120), nullable=False)
    patient_name = db.Column(db.String(120), nullable=True)
    patient_age = db.Column(db.Integer, nullable=True)
    patient_gender = db.Column(db.String(20), nullable=True)
    phone = db.Column(db.String(20), nullable=True, index=True)
    email = db.Column(db.String(100), nullable=True)
    gst = db.Column(db.String(50), nullable=True)
    address = db.Column(db.String(255), nullable=True)
    customer_type = db.Column(db.String(50), default="regular")

    # Associated Doctor Information
    doctor_name = db.Column(db.String(120), nullable=True)
    doctor_reg_no = db.Column(db.String(50), nullable=True)
    notes = db.Column(db.Text, nullable=True)

    created_at = db.Column(db.DateTime, default=_utcnow)
    updated_at = db.Column(db.DateTime, default=_utcnow, onupdate=_utcnow)

    bills = db.relationship("Bill", backref="customer_record", lazy=True)

    def to_dict(self, stats=None):
        if stats is not None:
            bill_count = stats.get("bill_count", 0)
            total_spent = stats.get("total_spent", 0.0)
            last_bill_date = stats.get("last_bill_date")
        else:
            linked_bills = self.bills or []
            bill_count = len(linked_bills)
            total_spent = sum(float(b.total or 0.0) for b in linked_bills)
            dates = [b.created_at for b in linked_bills if b.created_at]
            last_bill_date = max(dates).isoformat() if dates else None

        display_patient_name = self.patient_name or self.name
        return {
            "id": self.id,
            "patientId": self.patient_id or f"PAT-{self.id:04d}",
            "name": self.name,
            "patientName": display_patient_name,
            "patientAge": self.patient_age,
            "patientGender": self.patient_gender or "",
            "phone": self.phone or "",
            "email": self.email or "",
            "gst": self.gst or "",
            "address": self.address or "",
            "customerType": self.customer_type or "regular",
            "doctorName": self.doctor_name or "",
            "doctorRegNo": self.doctor_reg_no or "",
            "notes": self.notes or "",
            "billCount": int(bill_count),
            "totalSpent": round(float(total_spent or 0.0), 2),
            "lastBillDate": last_bill_date or (self.updated_at.isoformat() if self.updated_at else None),
            "createdAt": self.created_at.isoformat() if self.created_at else None,
            "updatedAt": self.updated_at.isoformat() if self.updated_at else None,
        }
