from datetime import datetime, timezone
from flask import Blueprint, request, jsonify
from sqlalchemy import func
from app import db
from app.models.billing import Bill
from app.models.customer import Customer
from app.services.customer_sync import compute_customer_bill_stats

customer_bp = Blueprint("customer_bp", __name__)


def _utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _clean_str(val):
    return str(val).strip() if val is not None else ""


def _parse_age(raw_age):
    if raw_age in (None, "", 0, "0"):
        return None
    age = int(float(raw_age))
    if age < 0:
        raise ValueError("Patient age cannot be negative")
    return age


@customer_bp.route("/customers", methods=["GET"])
def get_customers():
    """List all customers with optional search, type filter, pagination, and billing stats."""
    try:
        page = max(1, request.args.get("page", 1, type=int) or 1)
        per_page = max(1, min(500, request.args.get("per_page", 50, type=int) or 50))
        search = _clean_str(request.args.get("search"))
        customer_type = _clean_str(request.args.get("customer_type"))

        query = Customer.query

        if customer_type and customer_type != "all":
            query = query.filter(Customer.customer_type == customer_type)

        if search:
            pattern = f"%{search}%"
            query = query.filter(
                db.or_(
                    Customer.name.ilike(pattern),
                    Customer.patient_name.ilike(pattern),
                    Customer.phone.ilike(pattern),
                    Customer.patient_id.ilike(pattern),
                    Customer.email.ilike(pattern),
                    Customer.gst.ilike(pattern),
                    Customer.doctor_name.ilike(pattern),
                    Customer.doctor_reg_no.ilike(pattern),
                    Customer.address.ilike(pattern),
                )
            )

        query = query.order_by(Customer.updated_at.desc(), Customer.id.desc())
        pagination = query.paginate(page=page, per_page=per_page, error_out=False)

        page_ids = [c.id for c in pagination.items]
        stats_map = compute_customer_bill_stats(page_ids)

        # Global KPI summary across all customers
        total_customers = Customer.query.count()
        with_doctor_count = Customer.query.filter(
            Customer.doctor_name.isnot(None),
            func.trim(Customer.doctor_name) != "",
        ).count()
        bill_totals = (
            db.session.query(func.count(Bill.id), func.sum(Bill.total))
            .filter(Bill.customer_id.isnot(None))
            .first()
        )

        return jsonify({
            "success": True,
            "customers": [
                c.to_dict(stats=stats_map.get(c.id, {}))
                for c in pagination.items
            ],
            "total": pagination.total,
            "pages": pagination.pages,
            "current_page": page,
            "per_page": per_page,
            "summary": {
                "totalCustomers": int(total_customers),
                "withDoctorCount": int(with_doctor_count),
                "totalBills": int(bill_totals[0] or 0) if bill_totals else 0,
                "totalRevenue": round(float(bill_totals[1] or 0.0), 2) if bill_totals else 0.0,
            },
        }), 200

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 400


@customer_bp.route("/customers", methods=["POST"])
def create_customer():
    """Create a new customer record."""
    try:
        data = request.get_json(silent=True) or {}
        name = _clean_str(data.get("name") or data.get("patientName"))
        if not name:
            return jsonify({"success": False, "error": "Customer / Patient name is required"}), 400

        phone = _clean_str(data.get("phone"))
        if phone:
            existing = Customer.query.filter(func.trim(Customer.phone) == phone).first()
            if existing is not None:
                return jsonify({
                    "success": False,
                    "error": f"A customer with phone '{phone}' already exists ({existing.patient_id})",
                }), 400

        patient_age = _parse_age(data.get("patientAge"))

        customer = Customer(
            name=name,
            patient_name=_clean_str(data.get("patientName")) or name,
            patient_age=patient_age,
            patient_gender=_clean_str(data.get("patientGender")) or None,
            phone=phone or None,
            email=_clean_str(data.get("email")) or None,
            gst=_clean_str(data.get("gst")) or None,
            address=_clean_str(data.get("address")) or None,
            customer_type=_clean_str(data.get("customerType")) or "regular",
            doctor_name=_clean_str(data.get("doctorName")) or None,
            doctor_reg_no=_clean_str(data.get("doctorRegNo")) or None,
            notes=_clean_str(data.get("notes")) or None,
        )
        db.session.add(customer)
        db.session.flush()
        customer.patient_id = f"PAT-{customer.id:04d}"
        db.session.commit()

        return jsonify({
            "success": True,
            "message": "Customer created successfully",
            "customer": customer.to_dict(),
        }), 201

    except ValueError as ve:
        db.session.rollback()
        return jsonify({"success": False, "error": str(ve)}), 400
    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "error": str(e)}), 400


@customer_bp.route("/customers/<int:customer_id>", methods=["GET"])
def get_customer_detail(customer_id):
    """Fetch complete customer/patient/doctor profile and linked billing history."""
    try:
        customer = db.session.get(Customer, customer_id)
        if not customer:
            return jsonify({"success": False, "error": "Customer not found"}), 404

        bills = (
            Bill.query.filter_by(customer_id=customer_id)
            .order_by(Bill.created_at.desc())
            .all()
        )
        stats_map = compute_customer_bill_stats([customer_id])

        return jsonify({
            "success": True,
            "customer": customer.to_dict(stats=stats_map.get(customer_id, {})),
            "bills": [b.to_dict() for b in bills],
        }), 200

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 400


@customer_bp.route("/customers/<int:customer_id>", methods=["PUT"])
def update_customer(customer_id):
    """Update customer, patient, and doctor information and reflect on linked bills."""
    try:
        customer = db.session.get(Customer, customer_id)
        if not customer:
            return jsonify({"success": False, "error": "Customer not found"}), 404

        data = request.get_json(silent=True) or {}

        new_phone = _clean_str(data.get("phone")) if "phone" in data else (customer.phone or "")
        if new_phone and new_phone != (customer.phone or ""):
            conflict = Customer.query.filter(
                func.trim(Customer.phone) == new_phone,
                Customer.id != customer_id,
            ).first()
            if conflict is not None:
                return jsonify({
                    "success": False,
                    "error": f"Phone '{new_phone}' is already assigned to {conflict.name} ({conflict.patient_id})",
                }), 400

        if "name" in data:
            new_name = _clean_str(data.get("name"))
            if not new_name:
                return jsonify({"success": False, "error": "Customer name cannot be empty"}), 400
            customer.name = new_name
        if "patientName" in data:
            p_name = _clean_str(data.get("patientName"))
            customer.patient_name = p_name or customer.name
        if "patientAge" in data:
            customer.patient_age = _parse_age(data.get("patientAge"))
        if "patientGender" in data:
            customer.patient_gender = _clean_str(data.get("patientGender")) or None
        if "phone" in data:
            customer.phone = new_phone or None
        if "email" in data:
            customer.email = _clean_str(data.get("email")) or None
        if "gst" in data:
            customer.gst = _clean_str(data.get("gst")) or None
        if "address" in data:
            customer.address = _clean_str(data.get("address")) or None
        if "customerType" in data:
            customer.customer_type = _clean_str(data.get("customerType")) or "regular"
        if "doctorName" in data:
            customer.doctor_name = _clean_str(data.get("doctorName")) or None
        if "doctorRegNo" in data:
            customer.doctor_reg_no = _clean_str(data.get("doctorRegNo")) or None
        if "notes" in data:
            customer.notes = _clean_str(data.get("notes")) or None

        customer.updated_at = _utcnow()

        # Propagate updated customer, patient, and doctor info to linked bills
        linked_bills = Bill.query.filter_by(customer_id=customer_id).all()
        for bill in linked_bills:
            bill.customer_name = customer.name
            bill.customer_phone = customer.phone or ""
            bill.customer_email = customer.email or ""
            bill.customer_gst = customer.gst or ""
            bill.customer_address = customer.address or ""
            bill.customer_type = customer.customer_type or "regular"
            bill.patient_name = customer.patient_name or customer.name
            bill.patient_age = customer.patient_age
            bill.patient_gender = customer.patient_gender or ""
            bill.doctor_name = customer.doctor_name or ""
            bill.doctor_reg_no = customer.doctor_reg_no or ""
            bill.updated_at = _utcnow()

        db.session.commit()

        stats_map = compute_customer_bill_stats([customer_id])
        return jsonify({
            "success": True,
            "message": "Customer details updated successfully",
            "customer": customer.to_dict(stats=stats_map.get(customer_id, {})),
        }), 200

    except ValueError as ve:
        db.session.rollback()
        return jsonify({"success": False, "error": str(ve)}), 400
    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "error": str(e)}), 400


@customer_bp.route("/customers/<int:customer_id>", methods=["DELETE"])
def delete_customer(customer_id):
    """Delete a customer record while preserving all associated billing history."""
    try:
        customer = db.session.get(Customer, customer_id)
        if not customer:
            return jsonify({"success": False, "error": "Customer not found"}), 404

        Bill.query.filter_by(customer_id=customer_id).update(
            {"customer_id": None}, synchronize_session=False
        )

        db.session.delete(customer)
        db.session.commit()

        return jsonify({
            "success": True,
            "message": "Customer deleted successfully. Billing history has been preserved.",
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "error": str(e)}), 400
