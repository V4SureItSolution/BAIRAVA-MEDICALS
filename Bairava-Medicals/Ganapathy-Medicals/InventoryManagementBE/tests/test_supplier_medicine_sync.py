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
from app.models.current_company import Company  # noqa: F401 - registers mapper for Employee
from app.models.login import login
from app.models.product import Product
from app.models.supplier import Supplier, Item
from app.models.supplier_invoice import SupplierInvoice, SupplierInvoiceItem
from app.routes.product_routes import product_bp
from app.routes.supplier_routes import supplier_bp
from app.routes.supplier_invoice_routes import supplier_invoice_bp


def create_test_app():
    app = Flask(__name__)
    app.config["TESTING"] = True
    app.config["SQLALCHEMY_DATABASE_URI"] = "sqlite:///:memory:"
    app.config["SQLALCHEMY_TRACK_MODIFICATIONS"] = False
    app.config["JWT_SECRET_KEY"] = "test-secret"

    db.init_app(app)
    JWTManager(app)
    CORS(app)

    app.register_blueprint(product_bp, url_prefix="/api")
    app.register_blueprint(supplier_bp)
    app.register_blueprint(supplier_invoice_bp)

    with app.app_context():
        db.metadata.create_all(
            bind=db.engine,
            tables=[
                login.__table__,
                Supplier.__table__,
                Product.__table__,
                Item.__table__,
                SupplierInvoice.__table__,
                SupplierInvoiceItem.__table__,
            ],
        )
    return app


class SupplierMedicineSyncTestCase(unittest.TestCase):
    def setUp(self):
        self.app = create_test_app()
        self.client = self.app.test_client()
        self.ctx = self.app.app_context()
        self.ctx.push()

    def tearDown(self):
        db.session.remove()
        db.metadata.drop_all(
            bind=db.engine,
            tables=[
                SupplierInvoiceItem.__table__,
                SupplierInvoice.__table__,
                Item.__table__,
                Product.__table__,
                Supplier.__table__,
                login.__table__,
            ],
        )
        self.ctx.pop()

    def _create_supplier(self, name="Ravi", company="Apollo Pharma"):
        res = self.client.post(
            "/api/suppliers",
            json={"name": name, "company": company},
        )
        self.assertEqual(res.status_code, 201)
        return res.get_json()["supplier"]

    def test_add_item_auto_syncs_and_links_supplier(self):
        supplier = self._create_supplier("Ravi", "Apollo Pharma")

        res = self.client.post(
            f"/api/suppliers/{supplier['id']}/items",
            json={
                "name": "Paracetamol",
                "type": "Tablet",
                "model": "500mg",
                "buy_price": 12.5,
                "sell_price": 20.0,
                "quantity": 50,
            },
        )
        self.assertEqual(res.status_code, 201)
        body = res.get_json()
        self.assertTrue(body["success"])
        self.assertFalse(body["merged"])
        self.assertEqual(body["item"]["status"], "In Inventory")
        self.assertIsNotNone(body["item"]["product_id"])

        prod_res = self.client.get("/api/products?per_page=50")
        self.assertEqual(prod_res.status_code, 200)
        products = prod_res.get_json()["items"]
        self.assertEqual(len(products), 1)
        p = products[0]
        self.assertEqual(p["name"], "Paracetamol")
        self.assertEqual(p["model"], "500mg")
        self.assertEqual(p["type"], "Tablet")
        self.assertEqual(p["quantity"], 50)
        self.assertEqual(p["supplierId"], supplier["id"])
        self.assertEqual(p["supplierName"], "Apollo Pharma")

    def test_duplicate_item_merges_quantity_without_duplicates(self):
        supplier1 = self._create_supplier("Ravi", "Apollo Pharma")
        supplier2 = self._create_supplier("Suresh", "MedPlus Distributors")

        # First addition under supplier 1
        r1 = self.client.post(
            f"/api/suppliers/{supplier1['id']}/items",
            json={
                "name": "Amoxicillin",
                "type": "Capsule",
                "model": "250mg",
                "buy_price": 30.0,
                "sell_price": 45.0,
                "quantity": 20,
            },
        )
        self.assertEqual(r1.status_code, 201)

        # Same item added again under same supplier (case/whitespace variation)
        r2 = self.client.post(
            f"/api/suppliers/{supplier1['id']}/items",
            json={
                "name": " amoxicillin ",
                "type": "capsule",
                "model": "250MG",
                "buy_price": 32.0,
                "sell_price": 48.0,
                "quantity": 15,
            },
        )
        self.assertEqual(r2.status_code, 200)
        self.assertTrue(r2.get_json()["merged"])
        self.assertEqual(r2.get_json()["item"]["quantity"], 35)

        # Same medicine added under second supplier -> still no duplicate Product
        r3 = self.client.post(
            f"/api/suppliers/{supplier2['id']}/items",
            json={
                "name": "Amoxicillin",
                "type": "Capsule",
                "model": "250mg",
                "buy_price": 31.0,
                "quantity": 10,
            },
        )
        self.assertEqual(r3.status_code, 201)

        # Different strength -> creates a distinct Product
        r4 = self.client.post(
            f"/api/suppliers/{supplier1['id']}/items",
            json={
                "name": "Amoxicillin",
                "type": "Capsule",
                "model": "500mg",
                "buy_price": 50.0,
                "quantity": 12,
            },
        )
        self.assertEqual(r4.status_code, 201)

        sup1_items = self.client.get(f"/api/suppliers/{supplier1['id']}/items").get_json()["items"]
        self.assertEqual(len(sup1_items), 2)  # 250mg (merged) + 500mg

        products = self.client.get("/api/products?per_page=50").get_json()["items"]
        self.assertEqual(len(products), 2)
        p250 = next(p for p in products if p["model"] == "250mg")
        self.assertEqual(p250["quantity"], 45)
        self.assertEqual(len(p250["suppliers"]), 2)

    def test_increase_decrease_and_delete_syncs_medicine_quantity(self):
        supplier = self._create_supplier("Kiran", "Cipla Supply")

        create_res = self.client.post(
            f"/api/suppliers/{supplier['id']}/items",
            json={
                "name": "Cetirizine",
                "type": "Tablet",
                "model": "10mg",
                "buy_price": 5.0,
                "sell_price": 10.0,
                "quantity": 40,
            },
        )
        item_id = create_res.get_json()["item"]["id"]
        prod_id = create_res.get_json()["product"]["id"]

        # Simulate 5 units sold in POS billing (Medicine stock = 35, Supplier item = 40)
        prod = Product.query.get(prod_id)
        prod.quantity = 35
        db.session.commit()

        # Increase supplier item qty from 40 -> 55 (+15) => Medicine becomes 50
        inc_res = self.client.put(
            f"/api/items/{item_id}",
            json={"quantity": 55},
        )
        self.assertEqual(inc_res.status_code, 200)
        self.assertEqual(inc_res.get_json()["item"]["quantity"], 55)
        self.assertEqual(inc_res.get_json()["product"]["quantity"], 50)

        # Decrease supplier item qty from 55 -> 30 (-25) => Medicine becomes 25
        dec_res = self.client.put(
            f"/api/items/{item_id}",
            json={"quantity": 30},
        )
        self.assertEqual(dec_res.status_code, 200)
        self.assertEqual(dec_res.get_json()["item"]["quantity"], 30)
        self.assertEqual(dec_res.get_json()["product"]["quantity"], 25)

        # Reject negative quantity
        neg_res = self.client.put(f"/api/items/{item_id}", json={"quantity": -3})
        self.assertEqual(neg_res.status_code, 400)

        # Delete item => deducts 30 from 25, clamped to 0
        del_res = self.client.delete(f"/api/items/{item_id}")
        self.assertEqual(del_res.status_code, 200)
        p_after = self.client.get(f"/api/products/{prod_id}").get_json()
        self.assertEqual(p_after["quantity"], 0)

    def test_supplier_invoice_sync_and_delete_deduction(self):
        supplier = self._create_supplier("Meena", "Sun Pharma Dist")

        inv_res = self.client.post(
            "/api/supplier-invoices",
            json={
                "supplier_id": supplier["id"],
                "supplier_name": supplier["company"],
                "invoice_no": "INV-101",
                "items": [
                    {
                        "product_name": "Dolo 650",
                        "quantity": 20,
                        "free_quantity": 5,
                        "purchase_price": 15.0,
                        "sales_price": 30.0,
                    }
                ],
            },
        )
        self.assertEqual(inv_res.status_code, 201)
        inv_id = inv_res.get_json()["invoice"]["id"]

        products = self.client.get("/api/products").get_json()["items"]
        self.assertEqual(len(products), 1)
        self.assertEqual(products[0]["quantity"], 25)
        self.assertEqual(products[0]["supplierId"], supplier["id"])

        del_inv = self.client.delete(f"/api/supplier-invoices/{inv_id}")
        self.assertEqual(del_inv.status_code, 200)
        products_after = self.client.get("/api/products").get_json()["items"]
        self.assertEqual(products_after[0]["quantity"], 0)

    def test_reconciles_legacy_pending_items(self):
        supplier = self._create_supplier("Legacy", "Old Dist")
        legacy_item = Item(
            name="Azithromycin",
            type="Tablet",
            model="500mg",
            buy_price=40.0,
            supplier_id=supplier["id"],
            status="Pending",
            quantity=18,
        )
        db.session.add(legacy_item)
        db.session.commit()

        products = self.client.get("/api/products").get_json()["items"]
        self.assertEqual(len(products), 1)
        self.assertEqual(products[0]["name"], "Azithromycin")
        self.assertEqual(products[0]["quantity"], 18)
        self.assertEqual(products[0]["supplierId"], supplier["id"])

        refreshed_item = Item.query.get(legacy_item.id)
        self.assertEqual(refreshed_item.status, "In Inventory")
        self.assertEqual(refreshed_item.product_id, products[0]["id"])

    def test_delete_supplier_deducts_stock_and_clears_link(self):
        supplier = self._create_supplier("Vimal", "Pharma One")
        self.client.post(
            f"/api/suppliers/{supplier['id']}/items",
            json={
                "name": "Ibuprofen",
                "type": "Tablet",
                "model": "400mg",
                "buy_price": 8.0,
                "quantity": 25,
            },
        )
        products = self.client.get("/api/products").get_json()["items"]
        self.assertEqual(products[0]["quantity"], 25)
        self.assertEqual(products[0]["supplierId"], supplier["id"])

        del_res = self.client.delete(f"/api/suppliers/{supplier['id']}")
        self.assertEqual(del_res.status_code, 200)

        products_after = self.client.get("/api/products").get_json()["items"]
        self.assertEqual(products_after[0]["quantity"], 0)
        self.assertIsNone(products_after[0]["supplierId"])

    def test_product_routes_edge_cases_and_null_handling(self):
        supplier = self._create_supplier("Anand", "MedCare")

        res = self.client.post(
            "/api/products",
            json={
                "name": "Diclofenac",
                "batchNo": None,
                "expiryDate": None,
                "manufacturer": None,
                "hsnCode": None,
                "gstRate": "",
                "category": None,
                "composition": None,
                "model": "50mg",
                "type": "Tablet",
                "buyPrice": "",
                "sellPrice": 25.0,
                "mrp": 25.0,
                "quantity": 10,
                "isPrescriptionRequired": True,
                "supplierId": supplier["id"],
            },
        )
        self.assertEqual(res.status_code, 201)
        prod = res.get_json()
        prod_id = prod["id"]
        self.assertTrue(prod["isPrescriptionRequired"])
        self.assertEqual(prod["supplierId"], supplier["id"])

        put_res = self.client.put(f"/api/products/{prod_id}", json={"quantity": 0})
        self.assertEqual(put_res.status_code, 200)
        self.assertEqual(put_res.get_json()["quantity"], 0)

        self.assertEqual(self.client.get("/api/products/99999").status_code, 404)
        self.assertEqual(self.client.put("/api/products/99999", json={"quantity": 1}).status_code, 404)
        self.assertEqual(self.client.delete("/api/products/99999").status_code, 404)

        search_res = self.client.get("/api/products?search=Diclo")
        self.assertEqual(search_res.status_code, 200)
        self.assertEqual(len(search_res.get_json()["items"]), 1)

        stats_res = self.client.get("/api/products/statistics")
        self.assertEqual(stats_res.status_code, 200)
        self.assertEqual(stats_res.get_json()["total_products"], 1)

        item_res = self.client.post(
            f"/api/suppliers/{supplier['id']}/items",
            json={
                "name": "Diclofenac",
                "model": "50mg",
                "type": "Tablet",
                "buy_price": "",
                "sell_price": "",
                "quantity": 5,
            },
        )
        self.assertEqual(item_res.status_code, 201)
        item_id = item_res.get_json()["item"]["id"]

        del_prod = self.client.delete(f"/api/products/{prod_id}")
        self.assertEqual(del_prod.status_code, 200)
        self.assertIsNone(db.session.get(Item, item_id).product_id)


if __name__ == "__main__":
    unittest.main(verbosity=2)
