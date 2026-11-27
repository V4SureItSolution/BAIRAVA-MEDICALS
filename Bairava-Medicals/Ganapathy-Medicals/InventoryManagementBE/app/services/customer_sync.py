from datetime import datetime, timezone
from sqlalchemy import func
from app import db
from app.models.billing import Bill
from app.models.customer import Customer


def _utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _clean_str(val):
    return str(val).strip() if val is not None else ""


def _parse_age(raw_age):
    if raw_age in (None, "", 0, "0"):
        return None
    try:
        age = int(float(raw_age))
        return age if age > 0 else None
    except (TypeError, ValueError):
        return None


def find_existing_customer(customer_id=None, phone="", patient_name="", customer_name=""):
    """Find an existing Customer record by ID, phone, or patient/customer name."""
    if customer_id not in (None, ""):
        try:
            cust = db.session.get(Customer, int(customer_id))
            if cust is not None:
                return cust
        except (TypeError, ValueError):
            pass

    clean_phone = _clean_str(phone)
    if clean_phone:
        cust = Customer.query.filter(func.trim(Customer.phone) == clean_phone).first()
        if cust is not None:
            return cust

    lookup_name = _clean_str(patient_name)
    if not lookup_name:
        cn = _clean_str(customer_name)
        if cn and cn.lower() != "walk-in customer":
            lookup_name = cn

    if lookup_name:
        norm = lookup_name.lower()
        return Customer.query.filter(
            db.or_(Customer.phone.is_(None), func.trim(Customer.phone) == ""),
            db.or_(
                func.lower(func.trim(Customer.patient_name)) == norm,
                func.lower(func.trim(Customer.name)) == norm,
            ),
        ).first()

    return None


def upsert_customer_from_bill_data(data):
    """
    Create or update a Customer record from billing payload (patient + doctor + contact info).
    Returns the Customer instance, or None if no identifying customer/patient/doctor info was given.
    """
    if not isinstance(data, dict):
        return None

    customer_id = data.get("customerId") if "customerId" in data else data.get("customer_id")
    phone = _clean_str(data.get("customerPhone") or data.get("phone"))
    raw_customer_name = _clean_str(data.get("customerName") or data.get("name"))
    patient_name = _clean_str(data.get("patientName"))
    patient_age = _parse_age(data.get("patientAge"))
    patient_gender = _clean_str(data.get("patientGender"))
    email = _clean_str(data.get("customerEmail") or data.get("email"))
    gst = _clean_str(data.get("customerGST") or data.get("gst"))
    address = _clean_str(data.get("customerAddress") or data.get("address"))
    customer_type = _clean_str(data.get("customerType") or data.get("type")) or "regular"
    doctor_name = _clean_str(data.get("doctorName"))
    doctor_reg_no = _clean_str(data.get("doctorRegNo"))

    effective_name = ""
    if raw_customer_name and raw_customer_name.lower() != "walk-in customer":
        effective_name = raw_customer_name
    elif patient_name:
        effective_name = patient_name

    if not phone and not effective_name and not patient_name and not doctor_name:
        return None

    display_name = effective_name or patient_name or (f"Customer {phone}" if phone else doctor_name)
    effective_patient_name = patient_name or effective_name

    existing = find_existing_customer(
        customer_id=customer_id,
        phone=phone,
        patient_name=effective_patient_name,
        customer_name=display_name,
    )

    if existing is not None:
        if effective_name:
            existing.name = effective_name
        if effective_patient_name:
            existing.patient_name = effective_patient_name
        if patient_age is not None:
            existing.patient_age = patient_age
        if patient_gender:
            existing.patient_gender = patient_gender
        if phone:
            existing.phone = phone
        if email:
            existing.email = email
        if gst:
            existing.gst = gst
        if address:
            existing.address = address
        if customer_type:
            existing.customer_type = customer_type
        if doctor_name:
            existing.doctor_name = doctor_name
        if doctor_reg_no:
            existing.doctor_reg_no = doctor_reg_no
        if not existing.patient_id:
            existing.patient_id = f"PAT-{existing.id:04d}"
        existing.updated_at = _utcnow()
        return existing

    customer = Customer(
        name=display_name,
        patient_name=effective_patient_name or display_name,
        patient_age=patient_age,
        patient_gender=patient_gender or None,
        phone=phone or None,
        email=email or None,
        gst=gst or None,
        address=address or None,
        customer_type=customer_type,
        doctor_name=doctor_name or None,
        doctor_reg_no=doctor_reg_no or None,
    )
    db.session.add(customer)
    db.session.flush()
    customer.patient_id = f"PAT-{customer.id:04d}"
    return customer


def compute_customer_bill_stats(customer_ids):
    """Aggregate billCount, totalSpent, and lastBillDate grouped by Bill.customer_id."""
    if not customer_ids:
        return {}

    rows = (
        db.session.query(
            Bill.customer_id,
            func.count(Bill.id),
            func.sum(Bill.total),
            func.max(Bill.created_at),
        )
        .filter(Bill.customer_id.in_(customer_ids))
        .group_by(Bill.customer_id)
        .all()
    )

    stats = {}
    for cid, cnt, total_amt, max_dt in rows:
        stats[cid] = {
            "bill_count": int(cnt or 0),
            "total_spent": float(total_amt or 0.0),
            "last_bill_date": max_dt.isoformat() if max_dt else None,
        }
    return stats


def backfill_customers_from_bills():
    """One-time migration helper to populate Customer records from legacy unlinked bills."""
    legacy_bills = (
        Bill.query.filter(Bill.customer_id.is_(None))
        .order_by(Bill.created_at.asc())
        .all()
    )
    if not legacy_bills:
        return 0

    linked = 0
    for bill in legacy_bills:
        cust = upsert_customer_from_bill_data({
            "customerName": bill.customer_name,
            "customerPhone": bill.customer_phone,
            "customerEmail": bill.customer_email,
            "customerGST": bill.customer_gst,
            "customerAddress": bill.customer_address,
            "customerType": bill.customer_type,
            "patientName": bill.patient_name,
            "patientAge": bill.patient_age,
            "patientGender": bill.patient_gender,
            "doctorName": bill.doctor_name,
            "doctorRegNo": bill.doctor_reg_no,
        })
        if cust is not None:
            bill.customer_id = cust.id
            linked += 1

    if linked:
        db.session.commit()
    return linked
