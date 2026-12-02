from app import db
from datetime import datetime
from typing import Any, TYPE_CHECKING

class SupplierInvoice(db.Model):
    __tablename__ = 'supplier_invoices'

    if TYPE_CHECKING:
        def __init__(self, **kwargs: Any) -> None: ...
    
    id = db.Column(db.Integer, primary_key=True)
    supplier_id = db.Column(db.Integer, db.ForeignKey('suppliers.id', ondelete='SET NULL'), nullable=True)
    supplier_name = db.Column(db.String(150), nullable=False)
    supplier_code = db.Column(db.String(50), nullable=True)
    gstin = db.Column(db.String(50), nullable=True)
    
    invoice_no = db.Column(db.String(100), nullable=False)
    series = db.Column(db.String(50), nullable=True)
    invoice_date = db.Column(db.Date, nullable=False, default=datetime.utcnow)
    
    subtotal = db.Column(db.Float, default=0.0)
    discount = db.Column(db.Float, default=0.0)
    discount_percent = db.Column(db.Float, default=0.0)
    other_crdt = db.Column(db.Float, default=0.0)
    coin_adj = db.Column(db.Float, default=0.0)
    total_amount = db.Column(db.Float, nullable=False, default=0.0)
    
    status = db.Column(db.String(50), default='Received')
    notes = db.Column(db.Text, nullable=True)
    
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    items = db.relationship('SupplierInvoiceItem', backref='supplier_invoice', lazy=True, cascade='all, delete-orphan')
    supplier = db.relationship('Supplier', backref='invoices')
    
    def to_dict(self):
        return {
            'id': self.id,
            'supplier_id': self.supplier_id,
            'supplierId': self.supplier_id,
            'supplier_name': self.supplier_name,
            'supplierName': self.supplier_name,
            'supplier_code': self.supplier_code or '',
            'supplierCode': self.supplier_code or '',
            'gstin': self.gstin or '',
            'invoice_no': self.invoice_no,
            'invoiceNo': self.invoice_no,
            'series': self.series or '',
            'invoice_date': self.invoice_date.isoformat() if self.invoice_date else None,
            'invoiceDate': self.invoice_date.isoformat() if self.invoice_date else None,
            'subtotal': float(self.subtotal or 0.0),
            'discount': float(self.discount or 0.0),
            'discount_percent': float(self.discount_percent or 0.0),
            'discountPercent': float(self.discount_percent or 0.0),
            'other_crdt': float(self.other_crdt or 0.0),
            'otherCrDt': float(self.other_crdt or 0.0),
            'coin_adj': float(self.coin_adj or 0.0),
            'coinAdj': float(self.coin_adj or 0.0),
            'total_amount': float(self.total_amount or 0.0),
            'totalAmount': float(self.total_amount or 0.0),
            'status': self.status or 'Received',
            'notes': self.notes or '',
            'items': [item.to_dict() for item in self.items] if self.items else [],
            'created_at': self.created_at.isoformat() if self.created_at else None,
            'updated_at': self.updated_at.isoformat() if self.updated_at else None
        }


class SupplierInvoiceItem(db.Model):
    __tablename__ = 'supplier_invoice_items'

    if TYPE_CHECKING:
        def __init__(self, **kwargs: Any) -> None: ...
    
    id = db.Column(db.Integer, primary_key=True)
    invoice_id = db.Column(db.Integer, db.ForeignKey('supplier_invoices.id'), nullable=False)
    product_id = db.Column(db.Integer, db.ForeignKey('products.id', ondelete='SET NULL'), nullable=True)
    
    product_name = db.Column(db.String(150), nullable=False)
    product_type = db.Column(db.String(100), nullable=True)
    pack_size = db.Column(db.Integer, default=1)
    quantity = db.Column(db.Integer, nullable=False, default=1)
    free_quantity = db.Column(db.Integer, default=0)
    batch_no = db.Column(db.String(100), nullable=True)
    expiry_date = db.Column(db.String(50), nullable=True)
    hsn_code = db.Column(db.String(50), nullable=True)
    purchase_price = db.Column(db.Float, nullable=False, default=0.0)
    pack_mrp = db.Column(db.Float, default=0.0)
    gst_rate = db.Column(db.Float, default=0.0)
    gst_amount = db.Column(db.Float, default=0.0)
    buy_price_with_gst = db.Column(db.Float, default=0.0)
    sales_price = db.Column(db.Float, nullable=False, default=0.0)
    total_amount = db.Column(db.Float, default=0.0)
    
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    
    product = db.relationship('Product')
    
    def to_dict(self):
        pack = max(1, int(self.pack_size or 1))
        qty = int(self.quantity or 0)
        free_qty = int(self.free_quantity or 0)
        gst_rate = float(self.gst_rate or 0.0)
        base_buy = float(self.purchase_price or 0.0)
        buy_with_gst = float(self.buy_price_with_gst or 0.0)
        if buy_with_gst <= 0 and base_buy > 0:
            buy_with_gst = round(base_buy * (1.0 + gst_rate / 100.0), 2)
        gst_amt = float(self.gst_amount or 0.0)
        if gst_amt <= 0 and base_buy > 0 and gst_rate > 0:
            gst_amt = round(qty * (buy_with_gst - base_buy), 2)

        return {
            'id': self.id,
            'invoice_id': self.invoice_id,
            'invoiceId': self.invoice_id,
            'product_id': self.product_id,
            'productId': self.product_id,
            'product_name': self.product_name,
            'productName': self.product_name,
            'product_type': self.product_type or '',
            'productType': self.product_type or '',
            'pack_size': pack,
            'packSize': pack,
            'quantity': qty,
            'qty': qty,
            'free_quantity': free_qty,
            'freeQty': free_qty,
            'total_units': (qty + free_qty) * pack,
            'totalUnits': (qty + free_qty) * pack,
            'batch_no': self.batch_no or '',
            'batchNo': self.batch_no or '',
            'expiry_date': self.expiry_date or '',
            'expiryDate': self.expiry_date or '',
            'hsn_code': self.hsn_code or '',
            'hsnCode': self.hsn_code or '',
            'purchase_price': base_buy,
            'purchasePrice': base_buy,
            'pack_mrp': float(self.pack_mrp or 0.0),
            'packMrp': float(self.pack_mrp or 0.0),
            'gst_rate': gst_rate,
            'gstRate': gst_rate,
            'gst_amount': gst_amt,
            'gstAmount': gst_amt,
            'buy_price_with_gst': buy_with_gst,
            'buyPriceWithGst': buy_with_gst,
            'sales_price': float(self.sales_price or 0.0),
            'salesPrice': float(self.sales_price or 0.0),
            'total_amount': float(self.total_amount or 0.0),
            'totalAmount': float(self.total_amount or 0.0),
            'created_at': self.created_at.isoformat() if self.created_at else None
        }
