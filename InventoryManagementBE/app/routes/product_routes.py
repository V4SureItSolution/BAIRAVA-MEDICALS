from flask import Blueprint, request, jsonify
from app.models.product import Product, resolve_pack_size
from app.models.supplier import Supplier, Item
from app.models.supplier_invoice import SupplierInvoiceItem
from app.services.inventory_sync import reconcile_pending_supplier_items
from app import db


product_bp = Blueprint("product_bp", __name__)


def _clean_str(val):
    return str(val).strip() if val is not None else ""


def _parse_float(val, default=0.0):
    if val in (None, ""):
        return default
    return float(val)


def _parse_int(val, default=0):
    if val in (None, ""):
        return default
    return int(float(val))


def _parse_supplier_id(data):
    if "supplierId" in data:
        raw = data.get("supplierId")
    elif "supplier_id" in data:
        raw = data.get("supplier_id")
    else:
        return None, False

    if raw in (None, ""):
        return None, True

    sup_id = int(raw)
    if db.session.get(Supplier, sup_id) is None:
        raise ValueError(f"Supplier {sup_id} not found")
    return sup_id, True


# Validation function
def validate_product_data(data, partial=False):
    errors = []

    if not partial:
        if not _clean_str(data.get("name")):
            errors.append("Product name is required")
    elif "name" in data and not _clean_str(data.get("name")):
        errors.append("Product name cannot be empty")

    if not partial or "buyPrice" in data:
        try:
            buy_price = _parse_float(data.get("buyPrice"), 0.0)
            if buy_price < 0:
                errors.append("Buy price cannot be negative")
        except (TypeError, ValueError):
            errors.append("Invalid buy price")

    if not partial or "sellPrice" in data:
        try:
            sell_price = _parse_float(data.get("sellPrice"), 0.0)
            if sell_price < 0:
                errors.append("Sell price cannot be negative")
        except (TypeError, ValueError):
            errors.append("Invalid sell price")

    if "mrp" in data and data.get("mrp") not in (None, ""):
        try:
            mrp = float(data.get("mrp"))
            if mrp < 0:
                errors.append("MRP cannot be negative")
        except (TypeError, ValueError):
            errors.append("Invalid MRP")

    if "packMrp" in data and data.get("packMrp") not in (None, ""):
        try:
            pack_mrp = float(data.get("packMrp"))
            if pack_mrp < 0:
                errors.append("Package MRP cannot be negative")
        except (TypeError, ValueError):
            errors.append("Invalid Package MRP")

    if "packSize" in data and data.get("packSize") not in (None, ""):
        try:
            pack_size = _parse_int(data.get("packSize"), 1)
            if pack_size < 1:
                errors.append("Package size must be at least 1")
        except (TypeError, ValueError):
            errors.append("Invalid package size")

    if "gstRate" in data and data.get("gstRate") not in (None, ""):
        try:
            gst_rate = float(data.get("gstRate"))
            if gst_rate < 0:
                errors.append("GST rate cannot be negative")
        except (TypeError, ValueError):
            errors.append("Invalid GST rate")

    if not partial or "quantity" in data:
        try:
            quantity = _parse_int(data.get("quantity"), 0)
            if quantity < 0:
                errors.append("Quantity cannot be negative")
        except (TypeError, ValueError):
            errors.append("Invalid quantity")

    return errors


def _apply_packaging_and_pricing(product, data):
    """Apply pack_size, pack_mrp, pack_buy_price, and derived per-unit prices consistently."""
    raw_pack = data.get("packSize") if "packSize" in data else data.get("pack_size")
    if raw_pack not in (None, ""):
        product.pack_size = resolve_pack_size(product.type or "", raw_pack)
    else:
        product.pack_size = resolve_pack_size(product.type or "", product.pack_size or 1)

    pack = max(1, int(product.pack_size or 1))

    gst_rate = float(product.gst_rate or 0.0)
    has_pack_mrp = "packMrp" in data or "pack_mrp" in data
    raw_pack_mrp = data.get("packMrp") if "packMrp" in data else data.get("pack_mrp")
    has_explicit_sell = "sellPrice" in data and data.get("sellPrice") not in (None, "", 0, "0")
    if has_pack_mrp:
        if raw_pack_mrp not in (None, ""):
            pack_mrp_val = float(raw_pack_mrp)
            product.pack_mrp = round(pack_mrp_val, 2)
            unit_mrp = round(pack_mrp_val / pack, 2)
            product.mrp = unit_mrp
            if not has_explicit_sell:
                product.sell_price = unit_mrp
        else:
            product.pack_mrp = None
            if "mrp" in data:
                raw_mrp = data.get("mrp")
                product.mrp = float(raw_mrp) if raw_mrp not in (None, "") else None
    elif "mrp" in data:
        raw_mrp = data.get("mrp")
        unit_mrp = float(raw_mrp) if raw_mrp not in (None, "") else None
        product.mrp = unit_mrp
        if unit_mrp is not None:
            product.pack_mrp = round(unit_mrp * pack, 2)
            if not has_explicit_sell:
                product.sell_price = unit_mrp
        else:
            product.pack_mrp = None

    has_buy_base = "packBuyBase" in data or "baseBuyPrice" in data
    raw_buy_base = data.get("packBuyBase") if "packBuyBase" in data else data.get("baseBuyPrice")
    has_pack_buy = "packBuyPrice" in data or "pack_buy_price" in data
    raw_pack_buy = data.get("packBuyPrice") if "packBuyPrice" in data else data.get("pack_buy_price")
    if has_buy_base and raw_buy_base not in (None, ""):
        pack_buy_val = round(float(raw_buy_base) * (1.0 + gst_rate / 100.0), 2)
        product.pack_buy_price = pack_buy_val
        product.buy_price = round(pack_buy_val / pack, 2)
    elif has_pack_buy and raw_pack_buy not in (None, ""):
        pack_buy_val = float(raw_pack_buy)
        product.pack_buy_price = round(pack_buy_val, 2)
        if "buyPrice" not in data:
            product.buy_price = round(pack_buy_val / pack, 2)
    elif "buyPrice" in data:
        product.pack_buy_price = round(float(product.buy_price or 0) * pack, 2)


# ------------------ CREATE PRODUCT ------------------
@product_bp.route("/products", methods=["POST"])
def create_product():
    try:
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return jsonify({"error": "Invalid or missing JSON payload"}), 400

        errors = validate_product_data(data, partial=False)
        if errors:
            return jsonify({"errors": errors}), 400

        supplier_id, _ = _parse_supplier_id(data)
        raw_mrp = data.get("mrp")

        product = Product(
            name=_clean_str(data.get("name")),
            batch_no=_clean_str(data.get("batchNo")),
            expiry_date=_clean_str(data.get("expiryDate")),
            manufacturer=_clean_str(data.get("manufacturer")),
            hsn_code=_clean_str(data.get("hsnCode")),
            gst_rate=_parse_float(data.get("gstRate"), 5.0),
            category=_clean_str(data.get("category")),
            composition=_clean_str(data.get("composition")),
            model=_clean_str(data.get("model")),
            type=_clean_str(data.get("type")),
            buy_price=_parse_float(data.get("buyPrice"), 0.0),
            sell_price=_parse_float(data.get("sellPrice"), 0.0),
            mrp=float(raw_mrp) if raw_mrp not in (None, "") else None,
            quantity=_parse_int(data.get("quantity"), 0),
            rack_no=_clean_str(data.get("rackNo")) or None,
            shelf_no=_clean_str(data.get("shelfNo")) or None,
            is_prescription_required=bool(data.get("isPrescriptionRequired", False)),
            storage_conditions=_clean_str(data.get("storageConditions")) or None,
            reorder_level=_parse_int(data.get("reorderLevel"), 10),
            supplier_id=supplier_id,
        )

        _apply_packaging_and_pricing(product, data)
        product.calculate_values()

        db.session.add(product)
        db.session.commit()

        return jsonify(product.to_dict()), 201

    except ValueError as ve:
        db.session.rollback()
        return jsonify({"error": str(ve)}), 400
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400


# ------------------ GET ALL PRODUCTS ------------------
@product_bp.route("/products", methods=["GET"])
def get_products():
    try:
        try:
            reconcile_pending_supplier_items()
        except Exception as sync_err:
            db.session.rollback()
            print(f"Warning during legacy supplier item reconciliation: {sync_err}")

        page = max(1, request.args.get("page", 1, type=int) or 1)
        per_page = max(1, min(1000, request.args.get("per_page", 10, type=int) or 10))

        product_type = request.args.get("type")
        supplier_id = request.args.get("supplier_id", type=int)
        search = (request.args.get("search") or "").strip()
        min_price = request.args.get("min_price", type=float)
        max_price = request.args.get("max_price", type=float)

        query = Product.query

        if product_type:
            query = query.filter_by(type=product_type)
        if supplier_id is not None:
            query = query.filter_by(supplier_id=supplier_id)
        if search:
            pattern = f"%{search}%"
            search_filters = [
                Product.name.ilike(pattern),
                Product.model.ilike(pattern),
                Product.type.ilike(pattern),
                Product.batch_no.ilike(pattern),
                Product.manufacturer.ilike(pattern),
                Product.composition.ilike(pattern),
                Product.hsn_code.ilike(pattern),
                Product.supplier.has(
                    db.or_(
                        Supplier.name.ilike(pattern),
                        Supplier.company.ilike(pattern),
                    )
                ),
            ]
            if search.isdigit():
                search_filters.append(Product.id == int(search))
            query = query.filter(db.or_(*search_filters))
        if min_price is not None:
            query = query.filter(Product.sell_price >= min_price)
        if max_price is not None:
            query = query.filter(Product.sell_price <= max_price)

        query = query.order_by(Product.id.asc())
        pagination = query.paginate(page=page, per_page=per_page, error_out=False)

        return jsonify({
            "items": [p.to_dict() for p in pagination.items],
            "total": pagination.total,
            "pages": pagination.pages,
            "current_page": page,
            "per_page": per_page,
        }), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 400


# ------------------ GET SINGLE PRODUCT ------------------
@product_bp.route("/products/<int:id>", methods=["GET"])
def get_product(id):
    try:
        product = db.session.get(Product, id)
        if not product:
            return jsonify({"error": "Product not found"}), 404
        return jsonify(product.to_dict()), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400


# ------------------ UPDATE PRODUCT ------------------
@product_bp.route("/products/<int:id>", methods=["PUT"])
def update_product(id):
    try:
        product = db.session.get(Product, id)
        if not product:
            return jsonify({"error": "Product not found"}), 404

        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            return jsonify({"error": "Invalid or missing JSON payload"}), 400

        errors = validate_product_data(data, partial=True)
        if errors:
            return jsonify({"errors": errors}), 400

        if "name" in data:
            product.name = _clean_str(data.get("name"))
        if "batchNo" in data:
            product.batch_no = _clean_str(data.get("batchNo"))
        if "expiryDate" in data:
            product.expiry_date = _clean_str(data.get("expiryDate"))
        if "manufacturer" in data:
            product.manufacturer = _clean_str(data.get("manufacturer"))
        if "hsnCode" in data:
            product.hsn_code = _clean_str(data.get("hsnCode"))
        if "gstRate" in data:
            product.gst_rate = _parse_float(data.get("gstRate"), 0.0)
        if "category" in data:
            product.category = _clean_str(data.get("category"))
        if "composition" in data:
            product.composition = _clean_str(data.get("composition"))
        if "model" in data:
            product.model = _clean_str(data.get("model"))
        if "type" in data:
            product.type = _clean_str(data.get("type"))
        if "buyPrice" in data:
            product.buy_price = _parse_float(data.get("buyPrice"), 0.0)
        if "sellPrice" in data:
            product.sell_price = _parse_float(data.get("sellPrice"), 0.0)
        if "mrp" in data:
            raw_mrp = data.get("mrp")
            product.mrp = float(raw_mrp) if raw_mrp not in (None, "") else None
        if "quantity" in data:
            product.quantity = _parse_int(data.get("quantity"), 0)
        if "rackNo" in data:
            product.rack_no = _clean_str(data.get("rackNo")) or None
        if "shelfNo" in data:
            product.shelf_no = _clean_str(data.get("shelfNo")) or None
        if "isPrescriptionRequired" in data:
            product.is_prescription_required = bool(data.get("isPrescriptionRequired"))
        if "storageConditions" in data:
            product.storage_conditions = _clean_str(data.get("storageConditions")) or None
        if "reorderLevel" in data:
            product.reorder_level = _parse_int(data.get("reorderLevel"), 10)

        supplier_id, has_supplier = _parse_supplier_id(data)
        if has_supplier:
            product.supplier_id = supplier_id

        _apply_packaging_and_pricing(product, data)
        product.calculate_values()

        db.session.commit()

        return jsonify(product.to_dict()), 200

    except ValueError as ve:
        db.session.rollback()
        return jsonify({"error": str(ve)}), 400
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400


# ------------------ DELETE PRODUCT ------------------
@product_bp.route("/products/<int:id>", methods=["DELETE"])
def delete_product(id):
    try:
        product = db.session.get(Product, id)
        if not product:
            return jsonify({"error": "Product not found"}), 404

        Item.query.filter_by(product_id=id).update(
            {"product_id": None}, synchronize_session=False
        )
        SupplierInvoiceItem.query.filter_by(product_id=id).update(
            {"product_id": None}, synchronize_session=False
        )

        db.session.delete(product)
        db.session.commit()

        return jsonify({"message": "Product deleted successfully"}), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400


# ------------------ BULK CREATE PRODUCTS ------------------
@product_bp.route("/products/bulk", methods=["POST"])
def bulk_create_products():
    try:
        data = request.get_json(silent=True) or {}
        products = data.get("products", [])

        if not products:
            return jsonify({"error": "No products provided"}), 400

        created_products = []
        errors = []

        for idx, product_data in enumerate(products):
            try:
                if not isinstance(product_data, dict):
                    errors.append({"index": idx, "error": "Invalid item format", "data": product_data})
                    continue

                validation_errors = validate_product_data(product_data, partial=False)
                if validation_errors:
                    errors.append({
                        "index": idx,
                        "errors": validation_errors,
                        "data": product_data,
                    })
                    continue

                sup_id, _ = _parse_supplier_id(product_data)
                raw_mrp = product_data.get("mrp")

                product = Product(
                    name=_clean_str(product_data.get("name")),
                    batch_no=_clean_str(product_data.get("batchNo")),
                    expiry_date=_clean_str(product_data.get("expiryDate")),
                    manufacturer=_clean_str(product_data.get("manufacturer")),
                    hsn_code=_clean_str(product_data.get("hsnCode")),
                    gst_rate=_parse_float(product_data.get("gstRate"), 0.0),
                    category=_clean_str(product_data.get("category")),
                    composition=_clean_str(product_data.get("composition")),
                    model=_clean_str(product_data.get("model")),
                    type=_clean_str(product_data.get("type")),
                    buy_price=_parse_float(product_data.get("buyPrice"), 0.0),
                    sell_price=_parse_float(product_data.get("sellPrice"), 0.0),
                    mrp=float(raw_mrp) if raw_mrp not in (None, "") else None,
                    quantity=_parse_int(product_data.get("quantity"), 0),
                    rack_no=_clean_str(product_data.get("rackNo")) or None,
                    shelf_no=_clean_str(product_data.get("shelfNo")) or None,
                    is_prescription_required=bool(product_data.get("isPrescriptionRequired", False)),
                    storage_conditions=_clean_str(product_data.get("storageConditions")) or None,
                    reorder_level=_parse_int(product_data.get("reorderLevel"), 10),
                    supplier_id=sup_id,
                )

                _apply_packaging_and_pricing(product, product_data)
                product.calculate_values()
                db.session.add(product)
                created_products.append(product)

            except Exception as e:
                errors.append({
                    "index": idx,
                    "error": str(e),
                    "data": product_data,
                })

        if created_products:
            db.session.commit()

        return jsonify({
            "created": [p.to_dict() for p in created_products],
            "errors": errors,
            "total_created": len(created_products),
            "total_errors": len(errors),
        }), 201 if created_products else 400

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400


# ------------------ BULK IMPORT (UPSERT) PRODUCTS ------------------
@product_bp.route("/products/import", methods=["POST"])
def import_products_bulk():
    """Import a batch of products, merging matching batches/prices or creating new records."""
    try:
        data = request.get_json(silent=True) or {}
        incoming = data.get("items", [])

        if not isinstance(incoming, list) or len(incoming) == 0:
            return jsonify({"error": "No items provided"}), 400

        def _norm(val):
            return _clean_str(val).lower()

        all_suppliers = Supplier.query.all()
        supplier_lookup = {}
        for sup in all_suppliers:
            if _norm(sup.company):
                supplier_lookup[_norm(sup.company)] = sup.id
            if _norm(sup.name):
                supplier_lookup.setdefault(_norm(sup.name), sup.id)

        def _find_supplier_id(item_data):
            sup_id, has_sup = _parse_supplier_id(item_data)
            if has_sup and sup_id is not None:
                return sup_id
            sup_name = _norm(item_data.get("supplierName") or item_data.get("supplier_name"))
            if not sup_name:
                return None
            return supplier_lookup.get(sup_name)

        existing_products = Product.query.order_by(Product.id.asc()).all()

        def _find_match(item_data):
            t_name = _norm(item_data.get("name"))
            t_model = _norm(item_data.get("model"))
            t_type = _norm(item_data.get("type"))
            t_batch = _norm(item_data.get("batchNo"))
            t_buy = _parse_float(item_data.get("buyPrice"), 0.0)

            for prod in existing_products:
                if _norm(prod.name) != t_name:
                    continue
                if _norm(prod.model) != t_model or _norm(prod.type) != t_type:
                    continue
                p_batch = _norm(prod.batch_no)
                if t_batch and p_batch and t_batch != p_batch:
                    continue
                p_buy = float(prod.buy_price or 0.0)
                if t_buy > 0 and p_buy > 0 and abs(t_buy - p_buy) >= 0.01:
                    continue
                return prod
            return None

        added = 0
        updated = 0
        skipped = 0
        errors = []

        for idx, item_data in enumerate(incoming):
            try:
                if not isinstance(item_data, dict):
                    skipped += 1
                    errors.append({"index": idx, "error": "Invalid item format"})
                    continue

                validation_errors = validate_product_data(item_data, partial=False)
                if validation_errors:
                    skipped += 1
                    errors.append({
                        "index": idx,
                        "name": item_data.get("name", ""),
                        "errors": validation_errors,
                    })
                    continue

                sup_id = _find_supplier_id(item_data)
                match = _find_match(item_data)
                import_sell = _parse_float(item_data.get("sellPrice"), 0.0)

                if match is not None:
                    existing_sell = float(match.sell_price or 0.0)
                    same_sell = (
                        import_sell == 0
                        or existing_sell == 0
                        or abs(import_sell - existing_sell) < 0.01
                    )
                else:
                    same_sell = False

                if match is not None and same_sell:
                    merged_data = {
                        "name": _clean_str(item_data.get("name")) or match.name,
                        "model": _clean_str(item_data.get("model")) or match.model or "",
                        "type": _clean_str(item_data.get("type")) or match.type or "",
                        "batchNo": _clean_str(item_data.get("batchNo")) or match.batch_no or "",
                        "expiryDate": _clean_str(item_data.get("expiryDate")) or match.expiry_date or "",
                        "manufacturer": _clean_str(item_data.get("manufacturer")) or match.manufacturer or "",
                        "hsnCode": _clean_str(item_data.get("hsnCode")) or match.hsn_code or "",
                        "composition": _clean_str(item_data.get("composition")) or match.composition or "",
                        "gstRate": (
                            item_data.get("gstRate")
                            if item_data.get("gstRate") not in (None, "")
                            else match.gst_rate
                        ),
                        "packSize": (
                            item_data.get("packSize")
                            if item_data.get("packSize") not in (None, "")
                            else match.pack_size
                        ),
                        "buyPrice": (
                            _parse_float(item_data.get("buyPrice"), 0.0)
                            if _parse_float(item_data.get("buyPrice"), 0.0) > 0
                            else float(match.buy_price or 0.0)
                        ),
                        "sellPrice": (
                            import_sell
                            if import_sell > 0
                            else float(match.sell_price or 0.0)
                        ),
                        "packBuyPrice": (
                            item_data.get("packBuyPrice")
                            if _parse_float(item_data.get("packBuyPrice"), 0.0) > 0
                            else match.pack_buy_price
                        ),
                        "packMrp": (
                            item_data.get("packMrp")
                            if _parse_float(item_data.get("packMrp"), 0.0) > 0
                            else match.pack_mrp
                        ),
                        "mrp": (
                            item_data.get("mrp")
                            if _parse_float(item_data.get("mrp"), 0.0) > 0
                            else match.mrp
                        ),
                    }

                    match.name = merged_data["name"]
                    match.model = merged_data["model"]
                    match.type = merged_data["type"]
                    match.batch_no = merged_data["batchNo"]
                    match.expiry_date = merged_data["expiryDate"]
                    match.manufacturer = merged_data["manufacturer"]
                    match.hsn_code = merged_data["hsnCode"]
                    match.composition = merged_data["composition"]
                    match.gst_rate = _parse_float(merged_data["gstRate"], 0.0)
                    match.buy_price = merged_data["buyPrice"]
                    match.sell_price = merged_data["sellPrice"]
                    match.quantity = int(match.quantity or 0) + _parse_int(item_data.get("quantity"), 0)
                    if "isPrescriptionRequired" in item_data:
                        match.is_prescription_required = bool(
                            item_data.get("isPrescriptionRequired") or match.is_prescription_required
                        )
                    if sup_id is not None:
                        match.supplier_id = sup_id

                    _apply_packaging_and_pricing(match, merged_data)
                    match.calculate_values()
                    updated += 1
                else:
                    raw_mrp = item_data.get("mrp")
                    product = Product(
                        name=_clean_str(item_data.get("name")),
                        batch_no=_clean_str(item_data.get("batchNo")),
                        expiry_date=_clean_str(item_data.get("expiryDate")),
                        manufacturer=_clean_str(item_data.get("manufacturer")),
                        hsn_code=_clean_str(item_data.get("hsnCode")),
                        gst_rate=_parse_float(item_data.get("gstRate"), 5.0),
                        category=_clean_str(item_data.get("category")),
                        composition=_clean_str(item_data.get("composition")),
                        model=_clean_str(item_data.get("model")),
                        type=_clean_str(item_data.get("type")),
                        buy_price=_parse_float(item_data.get("buyPrice"), 0.0),
                        sell_price=_parse_float(item_data.get("sellPrice"), 0.0),
                        mrp=float(raw_mrp) if raw_mrp not in (None, "") else None,
                        quantity=_parse_int(item_data.get("quantity"), 0),
                        rack_no=_clean_str(item_data.get("rackNo")) or None,
                        shelf_no=_clean_str(item_data.get("shelfNo")) or None,
                        is_prescription_required=bool(item_data.get("isPrescriptionRequired", False)),
                        storage_conditions=_clean_str(item_data.get("storageConditions")) or None,
                        reorder_level=_parse_int(item_data.get("reorderLevel"), 10),
                        supplier_id=sup_id,
                    )
                    _apply_packaging_and_pricing(product, item_data)
                    product.calculate_values()
                    db.session.add(product)
                    existing_products.append(product)
                    added += 1
            except Exception as item_err:
                skipped += 1
                errors.append({
                    "index": idx,
                    "name": item_data.get("name", "") if isinstance(item_data, dict) else "",
                    "error": str(item_err),
                })

        db.session.commit()

        return jsonify({
            "added": added,
            "updated": updated,
            "skipped": skipped,
            "errors": errors,
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400


# ------------------ PRODUCT STATISTICS ------------------
@product_bp.route("/products/statistics", methods=["GET"])
def get_product_statistics():
    try:
        from sqlalchemy import func

        stats = db.session.query(
            func.count(Product.id).label("total_products"),
            func.sum(Product.quantity).label("total_quantity"),
            func.avg(Product.sell_price).label("avg_sell_price"),
            func.avg(Product.buy_price).label("avg_buy_price"),
            func.sum(Product.amount).label("total_value"),
        ).first()

        type_counts = db.session.query(
            Product.type,
            func.count(Product.id).label("count"),
        ).group_by(Product.type).all()

        return jsonify({
            "total_products": int(stats.total_products or 0),
            "total_quantity": int(stats.total_quantity or 0),
            "average_sell_price": round(float(stats.avg_sell_price or 0), 2),
            "average_buy_price": round(float(stats.avg_buy_price or 0), 2),
            "total_inventory_value": round(float(stats.total_value or 0), 2),
            "products_by_type": [
                {"type": t[0] or "Uncategorized", "count": int(t[1] or 0)}
                for t in type_counts
            ],
        }), 200

    except Exception as e:
        return jsonify({"error": str(e)}), 400
