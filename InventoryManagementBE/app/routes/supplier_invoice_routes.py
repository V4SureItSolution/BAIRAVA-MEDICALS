from flask import Blueprint, request, jsonify, make_response
from app import db
from app.models.supplier import Supplier
from app.models.supplier_invoice import SupplierInvoice, SupplierInvoiceItem
from app.models.product import Product, resolve_pack_size
from app.services.inventory_sync import sync_product_for_supplier_item
from datetime import datetime
import traceback

supplier_invoice_bp = Blueprint('supplier_invoice', __name__)

@supplier_invoice_bp.route('/api/supplier-invoices', methods=['POST', 'OPTIONS'])
def create_supplier_invoice():
    """Create a new supplier invoice and sync with product (medicines) inventory"""
    try:
        if request.method == 'OPTIONS':
            return make_response()

        data = request.get_json()
        if not data:
            return jsonify({'error': 'No data provided'}), 400

        supplier_name = (data.get('supplier_name') or data.get('supplierName', '')).strip()
        invoice_no = (data.get('invoice_no') or data.get('invoiceNo', '')).strip()
        invoice_date_str = data.get('invoice_date') or data.get('invoiceDate')
        
        if not supplier_name:
            return jsonify({'error': 'Supplier name is required'}), 400
        if not invoice_no:
            return jsonify({'error': 'Invoice number is required'}), 400

        parsed_date = datetime.utcnow().date()
        if invoice_date_str:
            try:
                parsed_date = datetime.strptime(invoice_date_str.split('T')[0], '%Y-%m-%d').date()
            except Exception:
                parsed_date = datetime.utcnow().date()

        supplier_id = data.get('supplier_id') or data.get('supplierId')
        supplier_code = (data.get('supplier_code') or data.get('supplierCode', '')).strip()
        gstin = (data.get('gstin', '')).strip()
        series = (data.get('series', '')).strip()
        has_discount_percent = 'discount_percent' in data or 'discountPercent' in data or data.get('discount_type') == 'percentage'
        if 'discount_percent' in data or 'discountPercent' in data:
            raw_disc_pct = data.get('discount_percent') if 'discount_percent' in data else data.get('discountPercent')
            discount_percent = max(0.0, min(100.0, float(raw_disc_pct or 0.0)))
            discount = 0.0
        elif data.get('discount_type') == 'percentage':
            discount_percent = max(0.0, min(100.0, float(data.get('discount', 0.0) or 0.0)))
            discount = 0.0
        else:
            discount_percent = 0.0
            discount = float(data.get('discount', 0.0) or 0.0)
        other_crdt = float(data.get('other_crdt') or data.get('otherCrDt', 0.0) or 0.0)
        coin_adj = float(data.get('coin_adj') or data.get('coinAdj', 0.0) or 0.0)
        notes = data.get('notes', '').strip()

        # If supplier_id provided, look up and autofill code/gstin if empty
        if supplier_id:
            supp = Supplier.query.get(supplier_id)
            if supp:
                if not supplier_code and supp.supplier_code:
                    supplier_code = supp.supplier_code
                if not gstin and supp.gstin:
                    gstin = supp.gstin

        items_data = data.get('items', []) or data.get('productList', [])
        if not items_data:
            return jsonify({'error': 'At least one product item is required'}), 400

        subtotal = 0.0
        invoice_items = []

        # Create invoice record first
        invoice = SupplierInvoice(
            supplier_id=supplier_id,
            supplier_name=supplier_name,
            supplier_code=supplier_code or None,
            gstin=gstin or None,
            series=series or None,
            invoice_no=invoice_no,
            invoice_date=parsed_date,
            discount=discount,
            discount_percent=discount_percent,
            other_crdt=other_crdt,
            coin_adj=coin_adj,
            notes=notes,
            status='Received'
        )
        db.session.add(invoice)
        db.session.flush()

        # Process each product item and sync with Product (medicines)
        for idx, item in enumerate(items_data):
            prod_name = (item.get('product_name') or item.get('productName') or item.get('name', '')).strip()
            if not prod_name:
                continue

            prod_type = (item.get('product_type') or item.get('productType') or item.get('type', '')).strip()
            raw_pack = item.get('pack_size') if 'pack_size' in item else item.get('packSize', 1)
            pack_size = resolve_pack_size(prod_type, raw_pack)

            qty = int(float(item.get('quantity') or item.get('qty') or 0))
            free_qty = int(float(item.get('free_quantity') or item.get('freeQty') or 0))
            batch_no = (item.get('batch_no') or item.get('batchNo', '')).strip()
            expiry_date = (item.get('expiry_date') or item.get('expiryDate', '')).strip()
            hsn_code = (item.get('hsn_code') or item.get('hsnCode', '')).strip()
            purchase_price = float(item.get('purchase_price') or item.get('purchasePrice') or item.get('buy_price') or item.get('buyPrice') or 0.0)
            raw_gst = item.get('gst_rate') if 'gst_rate' in item else item.get('gstRate')
            gst_rate = float(raw_gst) if raw_gst not in (None, '') else 5.0
            pack_mrp = float(item.get('pack_mrp') or item.get('packMrp') or item.get('mrp') or 0.0)
            raw_sell = float(item.get('sales_price') or item.get('salesPrice') or item.get('sellPrice') or 0.0)

            buy_price_with_gst = round(purchase_price * (1.0 + gst_rate / 100.0), 2)
            gst_amount = round(qty * (buy_price_with_gst - purchase_price), 2)
            item_total = round(qty * buy_price_with_gst, 2)
            subtotal += item_total

            total_received_units = (qty + free_qty) * pack_size
            unit_buy_price = round(buy_price_with_gst / pack_size, 2)
            unit_sell_price = round(raw_sell, 2) if raw_sell > 0 else (round(pack_mrp / pack_size, 2) if pack_mrp > 0 else 0.0)

            # ===== SYNCHRONIZE WITH MEDICINE (Product) =====
            synced_prod = sync_product_for_supplier_item(
                supplier_id=supplier_id,
                name=prod_name,
                model=(item.get('model') or '').strip(),
                item_type=prod_type,
                buy_price=unit_buy_price,
                sell_price=unit_sell_price,
                batch_no=batch_no,
                expiry_date=expiry_date,
                hsn_code=hsn_code,
                quantity_delta=total_received_units,
                pack_size=pack_size,
                gst_rate=gst_rate,
                pack_mrp=pack_mrp if pack_mrp > 0 else None,
                pack_buy_price=buy_price_with_gst if buy_price_with_gst > 0 else None,
            )
            prod_id = synced_prod.id

            inv_item = SupplierInvoiceItem(
                invoice_id=invoice.id,
                product_id=prod_id,
                product_name=prod_name,
                product_type=prod_type or None,
                pack_size=pack_size,
                quantity=qty,
                free_quantity=free_qty,
                batch_no=batch_no or None,
                expiry_date=expiry_date or None,
                hsn_code=hsn_code or None,
                purchase_price=purchase_price,
                pack_mrp=pack_mrp,
                gst_rate=gst_rate,
                gst_amount=gst_amount,
                buy_price_with_gst=buy_price_with_gst,
                sales_price=unit_sell_price,
                total_amount=item_total
            )
            db.session.add(inv_item)
            invoice_items.append(inv_item)

        invoice.subtotal = round(subtotal, 2)
        if has_discount_percent:
            invoice.discount_percent = round(discount_percent, 2)
            invoice.discount = round((invoice.subtotal * discount_percent) / 100.0, 2)
        total_amt = max(0.0, invoice.subtotal - float(invoice.discount or 0.0) + other_crdt + coin_adj)
        invoice.total_amount = round(total_amt, 2)

        db.session.commit()

        return jsonify({
            'success': True,
            'message': 'Supplier invoice created and medicines synced successfully',
            'invoice': invoice.to_dict()
        }), 201

    except Exception as e:
        db.session.rollback()
        print(f"Error creating supplier invoice: {str(e)}")
        print(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@supplier_invoice_bp.route('/api/supplier-invoices', methods=['GET', 'OPTIONS'])
def get_supplier_invoices():
    """Get all supplier invoices with optional filtering and pagination"""
    try:
        if request.method == 'OPTIONS':
            return make_response()

        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 10, type=int)
        search = request.args.get('search', '', type=str).strip()
        supplier_id = request.args.get('supplier_id', type=int)

        query = SupplierInvoice.query

        if supplier_id:
            query = query.filter_by(supplier_id=supplier_id)

        if search:
            search_pattern = f"%{search}%"
            query = query.filter(
                db.or_(
                    SupplierInvoice.invoice_no.ilike(search_pattern),
                    SupplierInvoice.supplier_name.ilike(search_pattern),
                    SupplierInvoice.supplier_code.ilike(search_pattern),
                    SupplierInvoice.gstin.ilike(search_pattern)
                )
            )

        query = query.order_by(SupplierInvoice.id.desc())

        total = query.count()
        invoices = query.offset((page - 1) * per_page).limit(per_page).all()

        return jsonify({
            'success': True,
            'invoices': [inv.to_dict() for inv in invoices],
            'total': total,
            'page': page,
            'per_page': per_page,
            'pages': (total + per_page - 1) // per_page
        }), 200

    except Exception as e:
        print(f"Error fetching supplier invoices: {str(e)}")
        print(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


@supplier_invoice_bp.route('/api/supplier-invoices/<int:invoice_id>', methods=['GET', 'OPTIONS'])
def get_single_supplier_invoice(invoice_id):
    """Get single supplier invoice by ID"""
    try:
        if request.method == 'OPTIONS':
            return make_response()

        invoice = SupplierInvoice.query.get(invoice_id)
        if not invoice:
            return jsonify({'error': 'Supplier invoice not found'}), 404

        return jsonify({
            'success': True,
            'invoice': invoice.to_dict()
        }), 200

    except Exception as e:
        return jsonify({'error': str(e)}), 500


@supplier_invoice_bp.route('/api/supplier-invoices/<int:invoice_id>', methods=['DELETE', 'OPTIONS'])
def delete_supplier_invoice(invoice_id):
    """Delete supplier invoice"""
    try:
        if request.method == 'OPTIONS':
            return make_response()

        invoice = db.session.get(SupplierInvoice, invoice_id)
        if not invoice:
            return jsonify({'error': 'Supplier invoice not found'}), 404

        for inv_item in invoice.items:
            if inv_item.product_id:
                prod = db.session.get(Product, inv_item.product_id)
                if prod:
                    pack = max(1, int(getattr(inv_item, 'pack_size', 1) or 1))
                    deduct_qty = (int(inv_item.quantity or 0) + int(inv_item.free_quantity or 0)) * pack
                    prod.quantity = max(0, int(prod.quantity or 0) - deduct_qty)
                    prod.calculate_values()

        db.session.delete(invoice)
        db.session.commit()

        return jsonify({
            'success': True,
            'message': 'Supplier invoice deleted successfully'
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500
