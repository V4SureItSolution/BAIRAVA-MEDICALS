from datetime import datetime, timezone
from sqlalchemy import func
from app import db
from app.models.product import Product, resolve_pack_size
from app.models.supplier import Item


def _utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _norm(value):
    return (value or "").strip().lower()


def _clean_str(value):
    return str(value).strip() if value is not None else ""


def _to_float(value, default=0.0):
    if value in (None, ""):
        return default
    return float(value)


def _to_int(value, default=0):
    if value in (None, ""):
        return default
    return int(float(value))


def find_matching_product(name, model="", item_type="", supplier_id=None):
    """Find an existing Product matching (name, model, type) to avoid duplicates."""
    norm_name = _norm(name)
    norm_model = _norm(model)
    norm_type = _norm(item_type)

    if not norm_name:
        return None

    candidates = Product.query.filter(
        func.lower(func.trim(Product.name)) == norm_name
    ).all()

    if not candidates:
        return None

    def _pick_preferred(matches):
        if not matches:
            return None
        if supplier_id is not None:
            for p in matches:
                if p.supplier_id == supplier_id:
                    return p
        return matches[0]

    if norm_model or norm_type:
        exact = [
            p for p in candidates
            if _norm(p.model) == norm_model and _norm(p.type) == norm_type
        ]
        if exact:
            return _pick_preferred(exact)

        # Adopt a bare product (e.g., created from an invoice without strength/form)
        bare = [
            p for p in candidates
            if not _norm(p.model) and not _norm(p.type)
        ]
        if bare:
            return _pick_preferred(bare)

        return None

    bare = [p for p in candidates if not _norm(p.model) and not _norm(p.type)]
    if bare:
        return _pick_preferred(bare)
    return _pick_preferred(candidates)


def find_matching_supplier_item(supplier_id, name, model="", item_type=""):
    """Find an existing Item under the given supplier with matching name, model, and type."""
    norm_name = _norm(name)
    norm_model = _norm(model)
    norm_type = _norm(item_type)

    if not norm_name:
        return None

    supplier_items = Item.query.filter_by(supplier_id=supplier_id).all()
    for item in supplier_items:
        if (
            _norm(item.name) == norm_name
            and _norm(item.model) == norm_model
            and _norm(item.type) == norm_type
        ):
            return item
    return None


def sync_product_for_supplier_item(
    supplier_id,
    name,
    model="",
    item_type="",
    buy_price=0.0,
    sell_price=0.0,
    batch_no="",
    expiry_date="",
    hsn_code="",
    quantity_delta=0,
    existing_product_id=None,
    pack_size=1,
    gst_rate=None,
    pack_mrp=None,
    pack_buy_price=None,
    manufacturer="",
    composition="",
    is_prescription_required=None,
):
    """Create or update the linked Product in Medicine inventory."""
    product = None
    if existing_product_id is not None:
        product = db.session.get(Product, existing_product_id)

    if product is None:
        product = find_matching_product(name, model, item_type, supplier_id=supplier_id)

    resolved_type = _clean_str(item_type) or (product.type if product else "")
    effective_pack = resolve_pack_size(resolved_type, pack_size)

    buy_val = _to_float(buy_price, 0.0)
    sell_val = _to_float(sell_price, 0.0)
    pack_mrp_val = _to_float(pack_mrp, 0.0) if pack_mrp not in (None, "") else 0.0
    pack_buy_val = _to_float(pack_buy_price, 0.0) if pack_buy_price not in (None, "") else 0.0
    gst_val = _to_float(gst_rate, 0.0) if gst_rate not in (None, "") else None

    if product is not None:
        product.quantity = max(0, int(product.quantity or 0) + int(quantity_delta))
        if model and not _norm(product.model):
            product.model = model.strip()
        if item_type and not _norm(product.type):
            product.type = item_type.strip()
        product.pack_size = resolve_pack_size(product.type or item_type, effective_pack)
        if gst_val is not None:
            product.gst_rate = gst_val
        if pack_buy_val > 0:
            product.pack_buy_price = round(pack_buy_val, 2)
        if buy_val > 0:
            product.buy_price = round(buy_val, 2)
            if pack_buy_val <= 0:
                product.pack_buy_price = round(buy_val * product.pack_size, 2)
        if pack_mrp_val > 0:
            product.pack_mrp = round(pack_mrp_val, 2)
            unit_mrp = round(pack_mrp_val / product.pack_size, 2)
            product.mrp = unit_mrp
            product.sell_price = round(sell_val, 2) if sell_val > 0 else unit_mrp
        elif sell_val > 0:
            product.sell_price = round(sell_val, 2)
            if not product.mrp or float(product.mrp) <= 0:
                product.mrp = round(sell_val, 2)
                product.pack_mrp = round(sell_val * product.pack_size, 2)
        if batch_no:
            product.batch_no = batch_no.strip()
        if expiry_date:
            product.expiry_date = expiry_date.strip()
        if hsn_code:
            product.hsn_code = hsn_code.strip()
        if manufacturer:
            product.manufacturer = manufacturer.strip()
        if composition:
            product.composition = composition.strip()
        if is_prescription_required is not None:
            product.is_prescription_required = bool(is_prescription_required)
        if supplier_id is not None and product.supplier_id is None:
            product.supplier_id = supplier_id
        product.calculate_values()
        return product

    unit_mrp = round(pack_mrp_val / effective_pack, 2) if pack_mrp_val > 0 else round(sell_val, 2)
    unit_sell = round(sell_val, 2) if sell_val > 0 else unit_mrp
    resolved_pack_mrp = round(pack_mrp_val, 2) if pack_mrp_val > 0 else (round(sell_val * effective_pack, 2) if sell_val > 0 else None)
    resolved_pack_buy = round(pack_buy_val, 2) if pack_buy_val > 0 else (round(buy_val * effective_pack, 2) if buy_val > 0 else None)

    product = Product(
        name=name.strip(),
        model=_clean_str(model),
        type=_clean_str(item_type),
        batch_no=_clean_str(batch_no) or None,
        expiry_date=_clean_str(expiry_date) or None,
        hsn_code=_clean_str(hsn_code) or None,
        manufacturer=_clean_str(manufacturer) or None,
        composition=_clean_str(composition) or None,
        is_prescription_required=bool(is_prescription_required) if is_prescription_required is not None else False,
        gst_rate=gst_val if gst_val is not None else 5.0,
        pack_size=effective_pack,
        pack_mrp=resolved_pack_mrp,
        pack_buy_price=resolved_pack_buy,
        buy_price=round(buy_val, 2),
        sell_price=unit_sell,
        mrp=unit_mrp if unit_mrp > 0 else None,
        quantity=max(0, int(quantity_delta)),
        supplier_id=supplier_id,
    )
    product.calculate_values()
    db.session.add(product)
    db.session.flush()
    return product


def upsert_supplier_item_and_sync(supplier_id, data):
    """
    Create a supplier item or merge into an existing matching item for the supplier,
    and synchronize the linked Medicine (Product) immediately.
    Returns (item, product, merged).
    """
    name = _clean_str(data.get("name"))
    if not name:
        raise ValueError("Name is required")

    item_type = _clean_str(data.get("type"))
    model = _clean_str(data.get("model"))
    watts = _to_float(data.get("watts"), 0.0)
    raw_buy = data.get("buy_price") if "buy_price" in data else data.get("buyPrice")
    raw_pack_mrp = data.get("pack_mrp") if "pack_mrp" in data else data.get("packMrp")
    raw_sell = data.get("sell_price") if "sell_price" in data else data.get("sellPrice")
    buy_price = _to_float(raw_buy, 0.0)
    pack_mrp = _to_float(raw_pack_mrp, 0.0)
    sell_price = _to_float(raw_sell, 0.0)
    raw_pack = data.get("pack_size") if "pack_size" in data else data.get("packSize")
    pack_size = resolve_pack_size(item_type, raw_pack if raw_pack not in (None, "") else 1)
    raw_gst = data.get("gst_rate") if "gst_rate" in data else data.get("gstRate")
    gst_rate = _to_float(raw_gst, 5.0) if raw_gst not in (None, "") else 5.0
    batch_no = _clean_str(data.get("batch_no") if "batch_no" in data else data.get("batchNo"))
    expiry_date = _clean_str(data.get("expiry_date") if "expiry_date" in data else data.get("expiryDate"))
    hsn_code = _clean_str(data.get("hsn_code") if "hsn_code" in data else data.get("hsnCode"))
    manufacturer = _clean_str(data.get("manufacturer"))
    composition = _clean_str(data.get("composition"))
    raw_rx = data.get("is_prescription_required") if "is_prescription_required" in data else data.get("isPrescriptionRequired")
    is_prescription_required = bool(raw_rx) if raw_rx is not None else False
    quantity = _to_int(data.get("quantity"), 0)
    attachment = data.get("attachment")

    if buy_price < 0:
        raise ValueError("Buy price cannot be negative")
    if sell_price < 0:
        raise ValueError("Sell price cannot be negative")
    if quantity < 0:
        raise ValueError("Quantity cannot be negative")
    if gst_rate < 0:
        raise ValueError("GST rate cannot be negative")

    pack_buy_with_gst = round(buy_price * (1.0 + gst_rate / 100.0), 2) if buy_price > 0 else 0.0
    unit_buy_price = round(pack_buy_with_gst / pack_size, 2) if pack_buy_with_gst > 0 else 0.0
    unit_sell_price = round(sell_price, 2) if sell_price > 0 else (round(pack_mrp / pack_size, 2) if pack_mrp > 0 else 0.0)
    total_units = quantity * pack_size

    existing_item = find_matching_supplier_item(supplier_id, name, model, item_type)

    if existing_item is not None:
        existing_item.quantity = int(existing_item.quantity or 0) + quantity
        existing_item.pack_size = pack_size
        existing_item.gst_rate = gst_rate
        if buy_price > 0:
            existing_item.buy_price = buy_price
        if pack_mrp > 0:
            existing_item.pack_mrp = pack_mrp
        if unit_sell_price > 0:
            existing_item.sell_price = unit_sell_price
        if batch_no:
            existing_item.batch_no = batch_no
        if expiry_date:
            existing_item.expiry_date = expiry_date
        if hsn_code:
            existing_item.hsn_code = hsn_code
        if manufacturer:
            existing_item.manufacturer = manufacturer
        if composition:
            existing_item.composition = composition
        if raw_rx is not None:
            existing_item.is_prescription_required = is_prescription_required
        if watts > 0:
            existing_item.watts = watts
        if attachment:
            existing_item.attachment = attachment
        existing_item.status = "In Inventory"
        existing_item.updated_at = _utcnow()

        eff_pack = resolve_pack_size(existing_item.type or "", existing_item.pack_size or 1)
        eff_gst = float(existing_item.gst_rate or 0.0)
        eff_buy_base = float(existing_item.buy_price or 0.0)
        eff_pack_buy = round(eff_buy_base * (1.0 + eff_gst / 100.0), 2)
        eff_unit_buy = round(eff_pack_buy / eff_pack, 2)
        eff_pack_mrp = float(getattr(existing_item, "pack_mrp", 0.0) or 0.0)
        eff_unit_sell = float(existing_item.sell_price or 0.0) or (round(eff_pack_mrp / eff_pack, 2) if eff_pack_mrp > 0 else 0.0)

        product = sync_product_for_supplier_item(
            supplier_id=supplier_id,
            name=existing_item.name,
            model=existing_item.model or "",
            item_type=existing_item.type or "",
            buy_price=eff_unit_buy,
            sell_price=eff_unit_sell,
            batch_no=existing_item.batch_no or "",
            expiry_date=existing_item.expiry_date or "",
            hsn_code=existing_item.hsn_code or "",
            quantity_delta=total_units,
            existing_product_id=existing_item.product_id,
            pack_size=eff_pack,
            gst_rate=eff_gst,
            pack_mrp=eff_pack_mrp if eff_pack_mrp > 0 else None,
            pack_buy_price=eff_pack_buy if eff_pack_buy > 0 else None,
            manufacturer=existing_item.manufacturer or "",
            composition=existing_item.composition or "",
            is_prescription_required=bool(existing_item.is_prescription_required),
        )
        existing_item.product_id = product.id
        return existing_item, product, True

    product = sync_product_for_supplier_item(
        supplier_id=supplier_id,
        name=name,
        model=model,
        item_type=item_type,
        buy_price=unit_buy_price,
        sell_price=unit_sell_price,
        batch_no=batch_no,
        expiry_date=expiry_date,
        hsn_code=hsn_code,
        quantity_delta=total_units,
        pack_size=pack_size,
        gst_rate=gst_rate,
        pack_mrp=pack_mrp if pack_mrp > 0 else None,
        pack_buy_price=pack_buy_with_gst if pack_buy_with_gst > 0 else None,
        manufacturer=manufacturer,
        composition=composition,
        is_prescription_required=is_prescription_required,
    )

    new_item = Item(
        name=name,
        type=item_type or None,
        model=model,
        watts=watts,
        buy_price=buy_price,
        pack_mrp=pack_mrp,
        sell_price=unit_sell_price,
        pack_size=pack_size,
        gst_rate=gst_rate,
        batch_no=batch_no or None,
        expiry_date=expiry_date or None,
        hsn_code=hsn_code or None,
        manufacturer=manufacturer or None,
        composition=composition or None,
        is_prescription_required=is_prescription_required,
        supplier_id=supplier_id,
        product_id=product.id,
        status="In Inventory",
        attachment=attachment,
        quantity=quantity,
    )
    db.session.add(new_item)
    db.session.flush()
    return new_item, product, False


def update_supplier_item_and_sync(item, data):
    """
    Update a supplier item and propagate quantity delta and updated details
    to the linked Product in Medicine inventory.
    """
    old_qty = int(item.quantity or 0)
    old_pack = resolve_pack_size(item.type or "", getattr(item, "pack_size", 1) or 1)
    old_name = item.name
    old_model = item.model or ""
    old_type = item.type or ""

    if data.get("name") is not None and _clean_str(data.get("name")):
        item.name = _clean_str(data.get("name"))
    if "type" in data:
        item.type = _clean_str(data.get("type")) or None
    if "model" in data:
        item.model = _clean_str(data.get("model"))
    if "watts" in data:
        item.watts = _to_float(data.get("watts"), 0.0)
    if "pack_size" in data or "packSize" in data:
        raw_pack = data.get("pack_size") if "pack_size" in data else data.get("packSize")
        item.pack_size = resolve_pack_size(item.type or "", raw_pack)
    else:
        item.pack_size = resolve_pack_size(item.type or "", getattr(item, "pack_size", 1) or 1)
    if "gst_rate" in data or "gstRate" in data:
        raw_gst = data.get("gst_rate") if "gst_rate" in data else data.get("gstRate")
        item.gst_rate = _to_float(raw_gst, 0.0)
    if "buy_price" in data or "buyPrice" in data:
        raw_buy = data.get("buy_price") if "buy_price" in data else data.get("buyPrice")
        buy_val = _to_float(raw_buy, 0.0)
        if buy_val < 0:
            raise ValueError("Buy price cannot be negative")
        item.buy_price = buy_val
    if "pack_mrp" in data or "packMrp" in data:
        raw_mrp = data.get("pack_mrp") if "pack_mrp" in data else data.get("packMrp")
        mrp_val = _to_float(raw_mrp, 0.0)
        if mrp_val < 0:
            raise ValueError("MRP cannot be negative")
        item.pack_mrp = mrp_val
    if "sell_price" in data or "sellPrice" in data:
        raw_sell = data.get("sell_price") if "sell_price" in data else data.get("sellPrice")
        sell_val = _to_float(raw_sell, 0.0)
        if sell_val < 0:
            raise ValueError("Sell price cannot be negative")
        item.sell_price = sell_val
    if "batch_no" in data or "batchNo" in data:
        raw_batch = data.get("batch_no") if "batch_no" in data else data.get("batchNo")
        item.batch_no = _clean_str(raw_batch) or None
    if "expiry_date" in data or "expiryDate" in data:
        raw_exp = data.get("expiry_date") if "expiry_date" in data else data.get("expiryDate")
        item.expiry_date = _clean_str(raw_exp) or None
    if "hsn_code" in data or "hsnCode" in data:
        raw_hsn = data.get("hsn_code") if "hsn_code" in data else data.get("hsnCode")
        item.hsn_code = _clean_str(raw_hsn) or None
    if "manufacturer" in data:
        item.manufacturer = _clean_str(data.get("manufacturer")) or None
    if "composition" in data:
        item.composition = _clean_str(data.get("composition")) or None
    if "is_prescription_required" in data or "isPrescriptionRequired" in data:
        raw_rx = data.get("is_prescription_required") if "is_prescription_required" in data else data.get("isPrescriptionRequired")
        item.is_prescription_required = bool(raw_rx)
    if "attachment" in data:
        item.attachment = data["attachment"]
    if "quantity" in data:
        new_qty = _to_int(data.get("quantity"), 0)
        if new_qty < 0:
            raise ValueError("Quantity cannot be negative")
        item.quantity = new_qty

    new_qty = int(item.quantity or 0)
    new_pack = resolve_pack_size(item.type or "", getattr(item, "pack_size", 1) or 1)
    delta = (new_qty * new_pack) - (old_qty * old_pack)

    eff_gst = float(getattr(item, "gst_rate", 0.0) or 0.0)
    eff_buy_base = float(item.buy_price or 0.0)
    eff_pack_buy = round(eff_buy_base * (1.0 + eff_gst / 100.0), 2)
    eff_unit_buy = round(eff_pack_buy / new_pack, 2)
    eff_pack_mrp = float(getattr(item, "pack_mrp", 0.0) or 0.0)
    eff_unit_mrp = round(eff_pack_mrp / new_pack, 2) if eff_pack_mrp > 0 else 0.0
    eff_unit_sell = float(item.sell_price or 0.0) if float(item.sell_price or 0.0) > 0 else eff_unit_mrp

    product = None
    if item.product_id is not None:
        product = db.session.get(Product, item.product_id)
    if product is None:
        product = find_matching_product(old_name, old_model, old_type, supplier_id=item.supplier_id)

    if product is not None:
        product.quantity = max(0, int(product.quantity or 0) + delta)
        linked_count = Item.query.filter_by(product_id=product.id).count()
        if linked_count <= 1:
            product.name = item.name
            product.model = item.model or ""
            product.type = item.type or ""
        product.pack_size = new_pack
        product.gst_rate = eff_gst
        if eff_pack_buy > 0:
            product.pack_buy_price = eff_pack_buy
            product.buy_price = eff_unit_buy
        if eff_pack_mrp > 0:
            product.pack_mrp = eff_pack_mrp
            product.mrp = eff_unit_mrp
        if eff_unit_sell > 0:
            product.sell_price = eff_unit_sell
        if "batch_no" in data or "batchNo" in data:
            product.batch_no = item.batch_no
        if "expiry_date" in data or "expiryDate" in data:
            product.expiry_date = item.expiry_date
        if "hsn_code" in data or "hsnCode" in data:
            product.hsn_code = item.hsn_code
        if "manufacturer" in data:
            product.manufacturer = item.manufacturer
        if "composition" in data:
            product.composition = item.composition
        if "is_prescription_required" in data or "isPrescriptionRequired" in data:
            product.is_prescription_required = bool(item.is_prescription_required)
        if product.supplier_id is None:
            product.supplier_id = item.supplier_id
        product.calculate_values()
    else:
        product = sync_product_for_supplier_item(
            supplier_id=item.supplier_id,
            name=item.name,
            model=item.model or "",
            item_type=item.type or "",
            buy_price=eff_unit_buy,
            sell_price=eff_unit_sell,
            batch_no=item.batch_no or "",
            expiry_date=item.expiry_date or "",
            hsn_code=item.hsn_code or "",
            quantity_delta=new_qty * new_pack,
            pack_size=new_pack,
            gst_rate=eff_gst,
            pack_mrp=eff_pack_mrp if eff_pack_mrp > 0 else None,
            pack_buy_price=eff_pack_buy if eff_pack_buy > 0 else None,
            manufacturer=item.manufacturer or "",
            composition=item.composition or "",
            is_prescription_required=bool(item.is_prescription_required),
        )

    item.product_id = product.id
    item.status = "In Inventory"
    item.updated_at = _utcnow()
    return product


def deduct_product_for_deleted_item(item):
    """Deduct a deleted supplier item's quantity from its linked Product."""
    product = None
    if item.product_id is not None:
        product = db.session.get(Product, item.product_id)
    if product is None:
        product = find_matching_product(
            item.name,
            item.model or "",
            item.type or "",
            supplier_id=item.supplier_id,
        )

    if product is not None:
        pack = resolve_pack_size(item.type or "", getattr(item, "pack_size", 1) or 1)
        product.quantity = max(0, int(product.quantity or 0) - (int(item.quantity or 0) * pack))
        product.calculate_values()
    return product


def reconcile_pending_supplier_items():
    """Sync any legacy Pending items that have not yet been linked to a Product."""
    pending_items = Item.query.filter(
        Item.product_id.is_(None),
        Item.status == "Pending",
    ).all()

    if not pending_items:
        return 0

    synced = 0
    for item in pending_items:
        if not _clean_str(item.name):
            continue
        product = sync_product_for_supplier_item(
            supplier_id=item.supplier_id,
            name=item.name,
            model=item.model or "",
            item_type=item.type or "",
            buy_price=item.buy_price,
            sell_price=item.sell_price,
            batch_no=item.batch_no or "",
            expiry_date=item.expiry_date or "",
            hsn_code=item.hsn_code or "",
            quantity_delta=int(item.quantity or 0),
        )
        item.product_id = product.id
        item.status = "In Inventory"
        item.updated_at = _utcnow()
        synced += 1

    if synced:
        db.session.commit()
    return synced
