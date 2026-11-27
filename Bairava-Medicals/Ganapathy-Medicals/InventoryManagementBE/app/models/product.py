from app import db
from datetime import datetime
from typing import Any, TYPE_CHECKING

class Product(db.Model):
    __tablename__ = "products"

    if TYPE_CHECKING:
        def __init__(self, **kwargs: Any) -> None: ...

    id = db.Column(db.Integer, primary_key=True)

    name = db.Column(db.String(100), nullable=False)
    batch_no = db.Column(db.String(100))
    expiry_date = db.Column(db.String(50))
    manufacturer = db.Column(db.String(100))
    hsn_code = db.Column(db.String(50))
    gst_rate = db.Column(db.Float, default=0.0)
    category = db.Column(db.String(100))
    composition = db.Column(db.Text)
    
    # Keeping old fields for compatibility but they will be mapped in UI
    model = db.Column(db.String(100)) # Will map to Strength/Dose
    type = db.Column(db.String(100)) # Will map to Form (Tablet, etc.)

    buy_price = db.Column(db.Float, nullable=False)
    sell_price = db.Column(db.Float, nullable=False)
    mrp = db.Column(db.Float, nullable=True)  # Maximum Retail Price
    quantity = db.Column(db.Integer, nullable=False)
    
    # Medical specific fields
    rack_no = db.Column(db.String(50))
    shelf_no = db.Column(db.String(50))
    is_prescription_required = db.Column(db.Boolean, default=False)
    storage_conditions = db.Column(db.String(200))
    reorder_level = db.Column(db.Integer, default=10)

    profit_percent = db.Column(db.Float)
    amount = db.Column(db.Float)

    supplier_id = db.Column(db.Integer, db.ForeignKey('suppliers.id', ondelete='SET NULL'), nullable=True)

    created_at = db.Column(db.DateTime, default=datetime.utcnow)

    supplier = db.relationship('Supplier', backref=db.backref('products', lazy=True))

    def calculate_values(self):
        sell = float(self.sell_price or 0)
        buy = float(self.buy_price or 0)
        if buy > 0:
            self.profit_percent = round(
                ((sell - buy) / buy) * 100, 2
            )
        else:
            self.profit_percent = 0

        price_for_amount = float(self.mrp) if (self.mrp is not None and float(self.mrp) > 0) else sell
        self.amount = round(price_for_amount * int(self.quantity or 0), 2)

    def to_dict(self):
        primary_supplier_name = None
        if self.supplier:
            primary_supplier_name = self.supplier.company or self.supplier.name

        linked_suppliers = []
        seen_supplier_ids = set()
        if self.supplier:
            seen_supplier_ids.add(self.supplier.id)
            linked_suppliers.append({
                "id": self.supplier.id,
                "name": self.supplier.name,
                "company": self.supplier.company
            })
        for si in getattr(self, "supplier_items", []) or []:
            if si.supplier and si.supplier.id not in seen_supplier_ids:
                seen_supplier_ids.add(si.supplier.id)
                linked_suppliers.append({
                    "id": si.supplier.id,
                    "name": si.supplier.name,
                    "company": si.supplier.company
                })

        if not primary_supplier_name and linked_suppliers:
            primary_supplier_name = linked_suppliers[0]["company"] or linked_suppliers[0]["name"]

        return {
            "id": self.id,
            "name": self.name,
            "batchNo": self.batch_no,
            "expiryDate": self.expiry_date,
            "manufacturer": self.manufacturer,
            "hsnCode": self.hsn_code,
            "gstRate": self.gst_rate,
            "category": self.category,
            "composition": self.composition,
            "model": self.model,
            "type": self.type,
            "buyPrice": self.buy_price,
            "sellPrice": self.sell_price,
            "mrp": self.mrp,
            "quantity": self.quantity,
            "rackNo": self.rack_no,
            "shelfNo": self.shelf_no,
            "isPrescriptionRequired": self.is_prescription_required,
            "storageConditions": self.storage_conditions,
            "reorderLevel": self.reorder_level,
            "profitPercent": self.profit_percent,
            "amount": self.amount,
            "supplierId": self.supplier_id,
            "supplier_id": self.supplier_id,
            "supplierName": primary_supplier_name,
            "supplier_name": primary_supplier_name,
            "suppliers": linked_suppliers,
            "created_at": self.created_at
        }
