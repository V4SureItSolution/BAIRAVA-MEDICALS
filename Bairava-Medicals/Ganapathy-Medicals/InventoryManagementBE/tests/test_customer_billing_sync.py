import os
import sys
import unittest

BE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BE_DIR not in sys.path:
    sys.path.insert(0, BE_DIR)

from flask import Flask
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from app import db
from app.models.current_company import Company
from app.models.login import login
from app.models.supplier import Supplier
from app.models.product import Product
from app.models.customer import Customer
from app.models.billing import Bill, BillItem, Payment
from app.routes.billing_routes import billing_bp
from app.routes.customer_routes import customer_bp


def create_test_app():
    app = Flask(__name__)
    app.config["TESTING"] = True
    app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///:memory:"
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["JWT_SECRET_KEY"] = "test-secret"

    db.init_app(app)
    JWTManager(app)
    CORS(app)

    app.register_blueprint(billing_bp, url_prefix="/api")
    app.register_blueprint(customer_bp, url_prefix="/api")

    with app.app_context():
        db.metadata.create_all(
            bind=db.engine,
            tables=[
                Company.__table__,
                login.__table__,
                Supplier.__table__,
                Product.__table__,
                Customer.__table__,
                Bill.__table__,
                BillItem.__table__,
                Payment.__table__,
            ],
        )
    return app


class CustomerBillingSyncTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_test_app()
        self.client = self.app.test_client()
        self.ctx = self.app.app_context()
        self.ctx.push()

        product = Product(
            name="Dolo 650",
            model="DOLO-650",
            type="Tablet",
            quantity=50,
            sell_price=30.0,
            buy_price=20.0,
            mrp=35.0,
            batch_no="B101",
            expiry_date="2027-12-31",
        )
        db.session.add(product)
        db.session.commit()
        self.product_id = product.id

    def tearDown(self):
        db.session.remove()
        db.metadata.drop_all(
            bind=db.engine,
            tables=[
                Payment.__table__,
                BillItem.__table__,
                Bill.__table__,
                Customer.__table__,
                Product.__table__,
                Supplier.__table__,
                login.__table__,
                Company.__table__,
            ],
        )
        self.ctx.pop()

    def _create_bill(self, payload):
        return self.client.post("/api/billing/bills", json=payload)

    def test_billing_auto_creates_and_deduplicates_customer_with_doctor(self):
        # First visit bill creates customer automatically
        res1 = self._create_bill({
            "customerName": "Walk-in Customer",
            "customerPhone": "9876543210",
            "customerAddress": "12 Anna Nagar, Chennai",
            "patientName": "Arjun Kumar",
            "patientAge": 34,
            "patientGender": "Male",
            "doctorName": "Dr. Meena Iyer",
            "doctorRegNo": "TNMC-44210",
            "paidAmount": 60,
            "paymentMethod": "cash",
            "items": [{"productId": self.product_id, "quantity": 2}],
        })
        self.assertEqual(res1.status_code, 201)
        data1 = res1.get_json()
        self.assertTrue(data1["success"])
        self.assertIsNotNone(data1["customerId"])
        self.assertEqual(data1["patientId"], "PAT-0001")

        # Repeat visit updates existing record instead of duplicating
        res2 = self._create_bill({
            "customerName": "Arjun Kumar",
            "customerPhone": "9876543210",
            "customerEmail": "arjun@example.com",
            "patientName": "Arjun Kumar",
            "patientAge": 35,
            "patientGender": "Male",
            "doctorName": "Dr. Karthik Raja",
            "doctorRegNo": "TNMC-88901",
            "paidAmount": 30,
            "paymentMethod": "upi",
            "items": [{"productId": self.product_id, "quantity": 1}],
        })
        self.assertEqual(res2.status_code, 201)
        data2 = res2.get_json()
        self.assertEqual(data2["customerId"], data1["customerId"])
        self.assertEqual(Customer.query.count(), 1)

        cust = Customer.query.get(data1["customerId"])
        self.assertEqual(cust.patient_age, 35)
        self.assertEqual(cust.email, "arjun@example.com")
        self.assertEqual(cust.doctor_name, "Dr. Karthik Raja")
        self.assertEqual(cust.doctor_reg_no, "TNMC-88901")

        # Phone lookup auto-fill returns saved patient and doctor fields
        lookup = self.client.get("/api/billing/customer/9876543210")
        self.assertEqual(lookup.status_code, 200)
        lookup_json = lookup.get_json()
        self.assertTrue(lookup_json["exists"])
        self.assertEqual(lookup_json["customer"]["patientId"], "PAT-0001")
        self.assertEqual(lookup_json["customer"]["patientName"], "Arjun Kumar")
        self.assertEqual(lookup_json["customer"]["doctorName"], "Dr. Karthik Raja")
        self.assertEqual(lookup_json["customer"]["doctorRegNo"], "TNMC-88901")

    def test_search_edit_propagation_and_delete_preserves_bills(self):
        res = self._create_bill({
            "customerPhone": "9123456780",
            "patientName": "Lakshmi Narayanan",
            "patientAge": 52,
            "patientGender": "Female",
            "doctorName": "Dr. Sundar",
            "doctorRegNo": "TNMC-10022",
            "paidAmount": 30,
            "items": [{"productId": self.product_id, "quantity": 1}],
        })
        self.assertEqual(res.status_code, 201)
        customer_id = res.get_json()["customerId"]
        bill_id = res.get_json()["billId"]

        # Search by patient ID, phone, and doctor name
        for query in ["PAT-0001", "9123456780", "Sundar", "Lakshmi"]:
            search_res = self.client.get(f"/api/customers?search={query}")
            self.assertEqual(search_res.status_code, 200)
            payload = search_res.get_json()
            self.assertEqual(payload["total"], 1)
            self.assertEqual(payload["customers"][0]["billCount"], 1)
            self.assertEqual(payload["summary"]["totalCustomers"], 1)

        # Edit customer details -> propagates to linked bill
        edit_res = self.client.put(
            f"/api/customers/{customer_id}",
            json={
                "name": "Lakshmi N.",
                "patientName": "Lakshmi N.",
                "patientAge": 53,
                "doctorName": "Dr. Anitha Rao",
                "doctorRegNo": "TNMC-55667",
                "address": "45 Velachery Main Rd",
            },
        )
        self.assertEqual(edit_res.status_code, 200)
        edited = edit_res.get_json()["customer"]
        self.assertEqual(edited["doctorName"], "Dr. Anitha Rao")

        linked_bill = Bill.query.get(bill_id)
        self.assertEqual(linked_bill.patient_name, "Lakshmi N.")
        self.assertEqual(linked_bill.doctor_name, "Dr. Anitha Rao")
        self.assertEqual(linked_bill.doctor_reg_no, "TNMC-55667")

        # View endpoint returns customer + linked bill history
        view_res = self.client.get(f"/api/customers/{customer_id}")
        self.assertEqual(view_res.status_code, 200)
        view_data = view_res.get_json()
        self.assertEqual(len(view_data["bills"]), 1)

        # Delete customer removes customer record ONLY, preserving billing history
        del_res = self.client.delete(f"/api/customers/{customer_id}")
        self.assertEqual(del_res.status_code, 200)
        self.assertEqual(Customer.query.count(), 0)
        preserved_bill = Bill.query.get(bill_id)
        self.assertIsNotNone(preserved_bill)
        self.assertIsNone(preserved_bill.customer_id)
        self.assertEqual(preserved_bill.patient_name, "Lakshmi N.")


if __name__ == "__main__":
    unittest.main()
