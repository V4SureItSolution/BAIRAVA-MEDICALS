from app import db
from datetime import datetime
from typing import Any, TYPE_CHECKING

class Supplier(db.Model):
    __tablename__ = 'suppliers'

    if TYPE_CHECKING:
        def __init__(self, **kwargs: Any) -> None: ...
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    company = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(100))
    phone = db.Column(db.String(20))
    address = db.Column(db.Text)
    supplier_code = db.Column(db.String(50), nullable=True)
    gstin = db.Column(db.String(50), nullable=True)
    dl_no = db.Column(db.String(100), nullable=True)
    discount = db.Column(db.Float, default=0.0)
    created_by = db.Column(db.Integer, db.ForeignKey('login.id'), nullable=True)
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    items = db.relationship('Item', backref='supplier', lazy=True, cascade='all, delete-orphan')
    
    def __repr__(self):
        return f"<Supplier {self.name} - {self.company}>"
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'company': self.company,
            'email': self.email,
            'phone': self.phone,
            'address': self.address,
            'supplier_code': self.supplier_code or '',
            'supplierCode': self.supplier_code or '',
            'gstin': self.gstin or '',
            'dl_no': self.dl_no or '',
            'dlNo': self.dl_no or '',
            'discount': float(self.discount or 0.0),
            'created_by': self.created_by,
            'items': [item.to_dict() for item in self.items] if self.items else [],
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class Item(db.Model):
    __tablename__ = 'items'

    if TYPE_CHECKING:
        def __init__(self, **kwargs: Any) -> None: ...
    
    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(100), nullable=False)
    type = db.Column(db.String(50))
    model = db.Column(db.String(100), nullable=False)
    watts = db.Column(db.Float, default=0)
    buy_price = db.Column(db.Float, nullable=False)
    supplier_id = db.Column(db.Integer, db.ForeignKey('suppliers.id'), nullable=False)

    # ✅ NEW FIELDS ADDED
    status = db.Column(db.String(50), default="Active")
    attachment = db.Column(db.String(255))  # stores file path (pdf/excel/word)
    quantity = db.Column(db.Integer, default=0)  # ADDED quantity field

    # Linked medicine product and optional medicine attributes
    product_id = db.Column(db.Integer, db.ForeignKey('products.id', ondelete='SET NULL'), nullable=True)
    sell_price = db.Column(db.Float, default=0.0)
    batch_no = db.Column(db.String(100), nullable=True)
    expiry_date = db.Column(db.String(50), nullable=True)
    hsn_code = db.Column(db.String(50), nullable=True)
    manufacturer = db.Column(db.String(100), nullable=True)
    composition = db.Column(db.Text, nullable=True)
    is_prescription_required = db.Column(db.Boolean, default=False)
    pack_size = db.Column(db.Integer, default=1)
    gst_rate = db.Column(db.Float, default=0.0)
    pack_mrp = db.Column(db.Float, default=0.0)

    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    product = db.relationship('Product', backref=db.backref('supplier_items', lazy=True))
    
    def __repr__(self):
        return f"<Item {self.name} - {self.model}>"
    
    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'type': self.type,
            'model': self.model,
            'watts': self.watts,
            'buy_price': self.buy_price,
            'sell_price': float(self.sell_price or 0.0),
            'batch_no': self.batch_no or '',
            'expiry_date': self.expiry_date or '',
            'hsn_code': self.hsn_code or '',
            'manufacturer': self.manufacturer or '',
            'composition': self.composition or '',
            'is_prescription_required': bool(self.is_prescription_required),
            'isPrescriptionRequired': bool(self.is_prescription_required),
            'pack_size': int(self.pack_size or 1),
            'packSize': int(self.pack_size or 1),
            'gst_rate': float(self.gst_rate or 0.0),
            'gstRate': float(self.gst_rate or 0.0),
            'pack_mrp': float(self.pack_mrp or 0.0),
            'packMrp': float(self.pack_mrp or 0.0),
            'supplier_id': self.supplier_id,
            'supplier_name': (self.supplier.company or self.supplier.name) if self.supplier else None,
            'product_id': self.product_id,
            'productId': self.product_id,
            'product_quantity': self.product.quantity if self.product else None,
            'status': self.status,           
            'attachment': self.attachment,
            'quantity': self.quantity,  # ADDED quantity to dict
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }