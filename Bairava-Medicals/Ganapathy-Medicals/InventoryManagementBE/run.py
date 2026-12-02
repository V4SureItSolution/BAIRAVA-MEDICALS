# run.py
from app import create_app, db
from sqlalchemy import text

app = create_app()

def ensure_schema_updates():
    with app.app_context():
        try:
            db.create_all()
            bills_customer_id_added = False
            with db.engine.connect() as conn:
                for col_sql in [
                    "ALTER TABLE suppliers ADD COLUMN supplier_code VARCHAR(50) NULL",
                    "ALTER TABLE suppliers ADD COLUMN gstin VARCHAR(50) NULL",
                    "ALTER TABLE suppliers ADD COLUMN dl_no VARCHAR(100) NULL",
                    "ALTER TABLE suppliers ADD COLUMN discount FLOAT DEFAULT 0.0",
                    "ALTER TABLE supplier_invoices ADD COLUMN series VARCHAR(50) NULL",
                    "ALTER TABLE supplier_invoices ADD COLUMN other_crdt FLOAT DEFAULT 0.0",
                    "ALTER TABLE supplier_invoices ADD COLUMN coin_adj FLOAT DEFAULT 0.0",
                    "ALTER TABLE supplier_invoices ADD COLUMN discount_percent FLOAT DEFAULT 0.0",
                    "ALTER TABLE supplier_invoice_items ADD COLUMN product_type VARCHAR(100) NULL",
                    "ALTER TABLE supplier_invoice_items ADD COLUMN pack_size INT DEFAULT 1",
                    "ALTER TABLE supplier_invoice_items ADD COLUMN gst_rate FLOAT DEFAULT 0.0",
                    "ALTER TABLE supplier_invoice_items ADD COLUMN gst_amount FLOAT DEFAULT 0.0",
                    "ALTER TABLE supplier_invoice_items ADD COLUMN buy_price_with_gst FLOAT DEFAULT 0.0",
                    "ALTER TABLE supplier_invoice_items ADD COLUMN pack_mrp FLOAT DEFAULT 0.0",
                    "ALTER TABLE products ADD COLUMN supplier_id INT NULL",
                    "ALTER TABLE products ADD COLUMN pack_size INT DEFAULT 1",
                    "ALTER TABLE products ADD COLUMN pack_mrp FLOAT NULL",
                    "ALTER TABLE products ADD COLUMN pack_buy_price FLOAT NULL",
                    "ALTER TABLE items ADD COLUMN product_id INT NULL",
                    "ALTER TABLE items ADD COLUMN sell_price FLOAT DEFAULT 0.0",
                    "ALTER TABLE items ADD COLUMN batch_no VARCHAR(100) NULL",
                    "ALTER TABLE items ADD COLUMN expiry_date VARCHAR(50) NULL",
                    "ALTER TABLE items ADD COLUMN hsn_code VARCHAR(50) NULL",
                    "ALTER TABLE items ADD COLUMN manufacturer VARCHAR(100) NULL",
                    "ALTER TABLE items ADD COLUMN composition TEXT NULL",
                    "ALTER TABLE items ADD COLUMN is_prescription_required BOOLEAN DEFAULT FALSE",
                    "ALTER TABLE items ADD COLUMN pack_size INT DEFAULT 1",
                    "ALTER TABLE items ADD COLUMN gst_rate FLOAT DEFAULT 0.0",
                    "ALTER TABLE items ADD COLUMN pack_mrp FLOAT DEFAULT 0.0",
                    "ALTER TABLE bill_items ADD COLUMN pack_size INT DEFAULT 1",
                    "ALTER TABLE bill_items ADD COLUMN pack_mrp FLOAT NULL",
                    "ALTER TABLE bills ADD COLUMN customer_id INT NULL"
                ]:
                    try:
                        conn.execute(text(col_sql))
                        conn.commit()
                        if "ALTER TABLE bills ADD COLUMN customer_id" in col_sql:
                            bills_customer_id_added = True
                    except Exception:
                        pass
            from app.services.inventory_sync import reconcile_pending_supplier_items
            reconcile_pending_supplier_items()
            if bills_customer_id_added:
                from app.services.customer_sync import backfill_customers_from_bills
                backfill_customers_from_bills()
        except Exception as e:
            print(f"Schema update notice: {e}")

if __name__ == '__main__':
    ensure_schema_updates()
    app.run(debug=True, port=5000)
