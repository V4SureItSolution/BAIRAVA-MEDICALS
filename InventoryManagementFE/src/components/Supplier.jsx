import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { notifyInventorySync, subscribeInventorySync } from '../utils/inventorySync';
import {
  MEDICINE_FORMS,
  NON_PACKABLE_FORMS,
  GST_RATES,
  DEFAULT_GST_RATE,
  STORE_PHONE,
  isPackableForm,
  resolvePackSize,
  calcBuyWithGst,
  calcUnitPrice,
  formatExpiryMonthYear,
  sanitizeExpiryMonthYearInput,
} from '../utils/medicinePackaging';

// Configure axios instance with full backend URL
const api = axios.create({
  baseURL: 'http://localhost:5000/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
});

const SupplierPage = () => {
  // State for current step (1: Supplier Details, 2: Add Items)
  const [currentStep, setCurrentStep] = useState(1);

  // State for suppliers list
  const [suppliers, setSuppliers] = useState([]);

  // State for current supplier form
  const [currentSupplier, setCurrentSupplier] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    company: '',
    supplier_code: '',
    gstin: '',
    dl_no: '',
    discount: ''
  });
  const [editingSupplierId, setEditingSupplierId] = useState(null);
  const [supplierFormError, setSupplierFormError] = useState('');

  // State for items list - now each supplier has their own items
  const [items, setItems] = useState([]);

  // State for current item form
  const [currentItem, setCurrentItem] = useState({
    name: '',
    type: '',
    model: '',
    watts: '',
    packSize: 1,
    gstRate: DEFAULT_GST_RATE,
    buyPrice: '',
    packMrp: '',
    sellPrice: '',
    batchNo: '',
    expiryDate: '',
    hsnCode: '',
    manufacturer: '',
    composition: '',
    isPrescriptionRequired: false,
    quantity: 0,
    attachment: ''
  });
  const [editingItemId, setEditingItemId] = useState(null);

  // State for file upload
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [filePreview, setFilePreview] = useState(null);

  // State to track selected supplier
  const [selectedSupplier, setSelectedSupplier] = useState(null);

  // State for popup visibility
  const [showSupplierPopup, setShowSupplierPopup] = useState(false);
  const [showItemPopup, setShowItemPopup] = useState(false);

  // State for view items popup
  const [showViewItemsPopup, setShowViewItemsPopup] = useState(false);
  const [viewingSupplier, setViewingSupplier] = useState(null);

  // State for supplier invoices
  const [invoices, setInvoices] = useState([]);
  const [activeTab, setActiveTab] = useState('invoices'); // 'invoices' or 'items'
  const [showInvoicePopup, setShowInvoicePopup] = useState(false);
  const [showViewInvoicePopup, setShowViewInvoicePopup] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [existingProducts, setExistingProducts] = useState([]);
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [invoiceSuccessMsg, setInvoiceSuccessMsg] = useState('');
  const [activeInvMedRow, setActiveInvMedRow] = useState(null);
  const [activeInvMedIndex, setActiveInvMedIndex] = useState(0);
  const invoiceFieldRefs = useRef({});
  const pendingInvoiceFocusRef = useRef(null);

  const initialInvoiceState = {
    series: '',
    invoice_no: '',
    invoice_date: new Date().toISOString().split('T')[0],
    discount_percent: 0,
    other_crdt: 0,
    coin_adj: 0,
    notes: '',
    items: [
      {
        product_name: '',
        product_type: '',
        pack_count: 1,
        quantity: 10,
        free_quantity: 0,
        batch_no: '',
        expiry_date: '',
        hsn_code: '',
        purchase_price: '',
        gst_rate: DEFAULT_GST_RATE,
        pack_mrp: '',
        sales_price: '',
        sell_price_manual: false
      }
    ]
  };
  const [currentInvoice, setCurrentInvoice] = useState(initialInvoiceState);

  // Loading state
  const [loading, setLoading] = useState(false);

  // Pagination and Search States
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchField, setSearchField] = useState('all');

  // Base URL for API
  const BASE_URL = 'http://localhost:5000';

  // Check if mobile view
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  React.useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Check authentication status on mount and subscribe to cross-tab inventory sync
  useEffect(() => {
    checkAuth();
    const unsubscribe = subscribeInventorySync(() => {
      fetchSuppliers();
      fetchInvoices();
      fetchProducts();
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cleanup file previews on unmount
  useEffect(() => {
    return () => {
      if (filePreview) {
        URL.revokeObjectURL(filePreview);
      }
    };
  }, [filePreview]);

  // Check if user is authenticated
  const checkAuth = async () => {
    try {
      const response = await api.get('/check-session');
      const data = response.data;

      if (data.authenticated) {
        fetchSuppliers();
        fetchInvoices();
        fetchProducts();
      } else {
        window.location.href = '/login';
      }
    } catch (err) {
      console.error('Error checking auth:', err);
    }
  };

  // Fetch suppliers from API
  const fetchSuppliers = async () => {
    try {
      setLoading(true);
      const response = await api.get('/suppliers-with-items');
      const data = response.data;
      if (data.success) {
        setSuppliers(data.suppliers);

        const allItems = [];
        data.suppliers.forEach(supplier => {
          if (supplier.items && supplier.items.length > 0) {
            allItems.push(...supplier.items);
          }
        });
        setItems(allItems);
      }
    } catch (err) {
      console.error('Error fetching suppliers:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch all supplier invoices
  const fetchInvoices = async () => {
    try {
      const res = await api.get('/supplier-invoices?per_page=1000');
      if (res.data && res.data.success) {
        setInvoices(res.data.invoices || []);
      }
    } catch (err) {
      console.error('Error fetching supplier invoices:', err);
    }
  };

  // Fetch products for medicine autocomplete
  const fetchProducts = async () => {
    try {
      const res = await api.get('/products?per_page=1000');
      if (res.data && res.data.items) {
        setExistingProducts(res.data.items);
      }
    } catch (err) {
      console.error('Error fetching products:', err);
    }
  };

  const isInvoiceRowPackable = (productType) => {
    const norm = (productType || '').trim().toLowerCase();
    return !NON_PACKABLE_FORMS.has(norm);
  };

  const getInvoiceRowMetrics = (item) => {
    const packable = isInvoiceRowPackable(item.product_type);
    const packCount = Math.max(0, parseFloat(item.pack_count) || 0);
    const qtyVal = Math.max(0, parseFloat(item.quantity) || 0);
    const freeQty = Math.max(0, parseFloat(item.free_quantity) || 0);
    const buyPriceBase = Math.max(0, parseFloat(item.purchase_price) || 0);
    const buyWithGst = calcBuyWithGst(buyPriceBase, item.gst_rate);
    const billMultiplier = packable ? packCount : qtyVal;
    const rowTotal = billMultiplier * buyWithGst;
    const unitsPerPack = packable ? Math.max(1, parseInt(qtyVal, 10) || 1) : 1;
    const packMrp = Math.max(0, parseFloat(item.pack_mrp) || 0);
    const autoUnitSell = packable
      ? (qtyVal > 0 && packMrp > 0 ? calcUnitPrice(packMrp, qtyVal) : 0)
      : packMrp;
    const totalPcs = packable ? (packCount + freeQty) * qtyVal : (qtyVal + freeQty);

    return {
      packable,
      packCount,
      qtyVal,
      freeQty,
      buyPriceBase,
      packMrp,
      buyWithGst,
      billMultiplier,
      rowTotal,
      unitsPerPack,
      autoUnitSell,
      totalPcs,
    };
  };

  const setInvoiceFieldRef = (key) => (el) => {
    if (el) {
      invoiceFieldRefs.current[key] = el;
    } else {
      delete invoiceFieldRefs.current[key];
    }
  };

  const focusInvoiceField = (key) => {
    const el = invoiceFieldRefs.current[key];
    if (el) {
      el.focus();
      if (typeof el.select === 'function' && el.tagName === 'INPUT' && el.type !== 'date') {
        el.select();
      }
    }
  };

  const handleInvoiceEnterMove = (e, nextKey, fallbackAction = null) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (nextKey) {
        focusInvoiceField(nextKey);
      } else if (fallbackAction) {
        fallbackAction();
      }
    }
  };

  useEffect(() => {
    if (showInvoicePopup) {
      setActiveInvMedRow(null);
      setActiveInvMedIndex(0);
      setTimeout(() => {
        focusInvoiceField('series');
      }, 0);
    }
  }, [showInvoicePopup]);

  useEffect(() => {
    if (pendingInvoiceFocusRef.current) {
      const targetKey = pendingInvoiceFocusRef.current;
      pendingInvoiceFocusRef.current = null;
      setTimeout(() => {
        focusInvoiceField(targetKey);
      }, 0);
    }
  }, [currentInvoice.items.length]);

  const getInvoiceMedSuggestions = (query) => {
    const q = (query || '').trim().toLowerCase();
    if (!q) return [];
    return existingProducts
      .filter((p) =>
        (p.name && p.name.toLowerCase().includes(q)) ||
        (p.model && p.model.toLowerCase().includes(q)) ||
        (p.batchNo && p.batchNo.toLowerCase().includes(q))
      )
      .slice(0, 12);
  };

  const applyMatchedProductToInvoiceRow = (row, matched) => {
    const matchedType = matched.type || '';
    const matchedPack = resolvePackSize(matchedType, matched.packSize || 1);
    const matchedGst = parseFloat(matched.gstRate) || 0;
    const matchedPackBuyIncl =
      matched.packBuyPrice !== undefined && matched.packBuyPrice !== null
        ? parseFloat(matched.packBuyPrice) || 0
        : (parseFloat(matched.buyPrice) || 0) * matchedPack;
    const matchedBuyBase = matchedPackBuyIncl > 0
      ? Number((matchedPackBuyIncl / (1 + matchedGst / 100)).toFixed(2))
      : 0;
    const matchedPackMrp =
      matched.packMrp !== undefined && matched.packMrp !== null
        ? parseFloat(matched.packMrp) || 0
        : (parseFloat(matched.mrp || matched.sellPrice) || 0) * matchedPack;
    const matchedUnitSell =
      parseFloat(matched.sellPrice) > 0
        ? parseFloat(matched.sellPrice)
        : calcUnitPrice(matchedPackMrp, matchedPack);

    row.product_name = matched.name || row.product_name;
    if (!row.product_type && matchedType) {
      row.product_type = matchedType;
    }
    if (isInvoiceRowPackable(row.product_type || matchedType)) {
      row.pack_count = row.pack_count || 1;
      row.quantity = matchedPack;
    } else {
      row.pack_count = 1;
      row.quantity = row.quantity || 1;
    }
    if ((!row.gst_rate || row.gst_rate === 0) && matchedGst > 0) {
      row.gst_rate = matchedGst;
    }
    if (!row.purchase_price || row.purchase_price === 0) {
      row.purchase_price = matchedBuyBase;
    }
    if (!row.pack_mrp || row.pack_mrp === 0) {
      row.pack_mrp = matchedPackMrp;
    }
    if (!row.sales_price || row.sales_price === 0) {
      row.sales_price = matchedUnitSell;
      row.sell_price_manual = false;
    }
    if (!row.batch_no && matched.batchNo) {
      row.batch_no = matched.batchNo;
    }
    if (!row.expiry_date && matched.expiryDate) {
      row.expiry_date = matched.expiryDate;
    }
    if (!row.hsn_code && matched.hsnCode) {
      row.hsn_code = matched.hsnCode;
    }
    return row;
  };

  const selectInvoiceMedicineProduct = (index, matched) => {
    setCurrentInvoice(prev => {
      const updatedItems = [...prev.items];
      const row = applyMatchedProductToInvoiceRow({ ...updatedItems[index] }, matched);
      updatedItems[index] = row;
      return { ...prev, items: updatedItems };
    });
    setActiveInvMedRow(null);
    setActiveInvMedIndex(0);
    setTimeout(() => {
      focusInvoiceField(`row-${index}-product_type`);
    }, 0);
  };

  // Handle invoice item changes (with medicine autocomplete)
  const handleInvoiceItemChange = (index, field, value) => {
    const updatedItems = [...currentInvoice.items];
    let row = { ...updatedItems[index], [field]: value };

    if (field === 'product_type') {
      if (isInvoiceRowPackable(value)) {
        if (row.pack_count === '' || row.pack_count === undefined) {
          row.pack_count = 1;
        }
        const curQty = parseInt(row.quantity, 10);
        if (!curQty || curQty <= 1) {
          row.quantity = 10;
        }
      } else {
        row.pack_count = 1;
        if (parseInt(row.quantity, 10) === 10 && !row.purchase_price && !row.pack_mrp) {
          row.quantity = 1;
        }
      }
    } else if (field === 'sales_price') {
      row.sell_price_manual = value !== '' && value !== null;
    }

    if (['product_type', 'quantity', 'pack_mrp'].includes(field) && !row.sell_price_manual) {
      const packable = isInvoiceRowPackable(row.product_type);
      const divisor = packable ? (parseFloat(row.quantity) || 0) : 1;
      const mrpVal = parseFloat(row.pack_mrp) || 0;
      row.sales_price = mrpVal > 0 && divisor > 0
        ? calcUnitPrice(mrpVal, divisor)
        : '';
    }

    if (field === 'product_name') {
      const matched = existingProducts.find(
        p => p.name && p.name.toLowerCase() === value.toLowerCase().trim()
      );
      if (matched) {
        row = applyMatchedProductToInvoiceRow(row, matched);
      }
    }

    updatedItems[index] = row;
    setCurrentInvoice(prev => ({ ...prev, items: updatedItems }));
  };

  // Add medicine item row in invoice
  const addInvoiceItemRow = () => {
    setCurrentInvoice(prev => ({
      ...prev,
      items: [
        ...prev.items,
        {
          product_name: '',
          product_type: '',
          pack_count: 1,
          quantity: 10,
          free_quantity: 0,
          batch_no: '',
          expiry_date: '',
          hsn_code: '',
          purchase_price: '',
          gst_rate: DEFAULT_GST_RATE,
          pack_mrp: '',
          sales_price: '',
          sell_price_manual: false
        }
      ]
    }));
  };

  // Remove medicine item row in invoice
  const removeInvoiceItemRow = (index) => {
    if (currentInvoice.items.length <= 1) {
      alert('Invoice must contain at least one medicine item.');
      return;
    }
    setCurrentInvoice(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  };

  // Calculate invoice total GST included across rows
  const calculateInvoiceTotalGst = () => {
    return currentInvoice.items.reduce((sum, item) => {
      const m = getInvoiceRowMetrics(item);
      return sum + m.billMultiplier * Math.max(0, m.buyWithGst - m.buyPriceBase);
    }, 0);
  };

  // Calculate invoice subtotal (with GST added to Buy Price)
  const calculateInvoiceSubtotal = () => {
    return currentInvoice.items.reduce((sum, item) => {
      return sum + getInvoiceRowMetrics(item).rowTotal;
    }, 0);
  };

  // Calculate rupee discount from percentage
  const calculateInvoiceDiscountAmount = () => {
    const sub = calculateInvoiceSubtotal();
    const pct = Math.max(0, Math.min(100, parseFloat(currentInvoice.discount_percent) || 0));
    return (sub * pct) / 100;
  };

  // Calculate invoice total with Percentage Discount, Other Cr/Dt, and Coin Adj.
  const calculateInvoiceTotal = () => {
    const sub = calculateInvoiceSubtotal();
    const discAmt = calculateInvoiceDiscountAmount();
    const crdt = parseFloat(currentInvoice.other_crdt) || 0;
    const coin = parseFloat(currentInvoice.coin_adj) || 0;
    return Math.max(0, sub - discAmt + crdt + coin);
  };

  // Open Add Invoice modal for selected supplier
  const openInvoicePopup = () => {
    setCurrentInvoice({
      ...initialInvoiceState,
      items: initialInvoiceState.items.map(item => ({ ...item })),
      discount_percent: selectedSupplier?.discount || 0
    });
    setShowInvoicePopup(true);
  };

  // Save supplier invoice and sync with medicines
  const saveInvoiceAndSync = async (e) => {
    e.preventDefault();
    if (!currentInvoice.invoice_no.trim()) {
      alert('Please enter Invoice Number.');
      focusInvoiceField('invoice_no');
      return;
    }
    const validItems = currentInvoice.items.filter(
      (item) => (item.product_name || '').trim() !== ''
    );
    if (validItems.length === 0) {
      alert('Please enter at least one medicine item.');
      focusInvoiceField('row-0-product_name');
      return;
    }
    const invalidPriceIdx = validItems.findIndex(
      (item) => item.purchase_price === '' || item.purchase_price === null || item.purchase_price === undefined
    );
    if (invalidPriceIdx !== -1) {
      alert(`Please enter Buy Price for "${validItems[invalidPriceIdx].product_name}".`);
      focusInvoiceField(`row-${invalidPriceIdx}-purchase_price`);
      return;
    }

    try {
      setSavingInvoice(true);
      const discPct = Math.max(0, Math.min(100, parseFloat(currentInvoice.discount_percent) || 0));
      const payload = {
        supplier_id: selectedSupplier?.id,
        supplier_name: selectedSupplier?.company || selectedSupplier?.name,
        supplier_code: selectedSupplier?.supplier_code || selectedSupplier?.supplierCode || '',
        gstin: selectedSupplier?.gstin || '',
        series: currentInvoice.series,
        invoice_no: currentInvoice.invoice_no,
        invoice_date: currentInvoice.invoice_date,
        discount_percent: discPct,
        discount_type: 'percentage',
        other_crdt: parseFloat(currentInvoice.other_crdt) || 0,
        coin_adj: parseFloat(currentInvoice.coin_adj) || 0,
        notes: currentInvoice.notes,
        items: validItems.map(item => {
          const m = getInvoiceRowMetrics(item);
          const customSell = parseFloat(item.sales_price);
          return {
            product_name: item.product_name,
            product_type: item.product_type,
            quantity: m.packable ? m.packCount : m.qtyVal,
            pack_size: m.unitsPerPack,
            free_quantity: m.freeQty,
            batch_no: item.batch_no,
            expiry_date: item.expiry_date,
            hsn_code: item.hsn_code,
            pack_mrp: m.packMrp,
            purchase_price: m.buyPriceBase,
            gst_rate: parseFloat(item.gst_rate) || 0,
            sales_price: Number.isFinite(customSell) && customSell > 0 ? customSell : m.autoUnitSell,
          };
        })
      };

      const res = await api.post('/supplier-invoices', payload);
      if (res.data.success) {
        setInvoiceSuccessMsg('Invoice saved and medicines synced with inventory successfully!');
        setTimeout(() => setInvoiceSuccessMsg(''), 4000);
        setShowInvoicePopup(false);
        fetchInvoices();
        fetchProducts();
        notifyInventorySync('supplier_invoice_created');
      }
    } catch (err) {
      console.error('Error saving supplier invoice:', err);
      alert(err.response?.data?.error || 'Failed to save supplier invoice');
    } finally {
      setSavingInvoice(false);
    }
  };

  // Delete supplier invoice
  const deleteSupplierInvoice = async (invoiceId) => {
    if (!window.confirm('Are you sure you want to delete this invoice record?')) return;
    try {
      const res = await api.delete(`/supplier-invoices/${invoiceId}`);
      if (res.data.success) {
        fetchInvoices();
        fetchProducts();
        notifyInventorySync('supplier_invoice_deleted');
      }
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to delete invoice');
    }
  };

  // Escape HTML special characters for safe print template rendering
  const escapeHtml = (val) => {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  // Resolve full supplier profile details linked to an invoice
  const resolveInvoiceSupplierDetails = (invoice) => {
    const matchedSupplier =
      suppliers.find((s) => s.id === invoice?.supplier_id) ||
      (selectedSupplier && selectedSupplier.id === invoice?.supplier_id ? selectedSupplier : null) ||
      suppliers.find(
        (s) =>
          invoice?.supplier_name &&
          (s.company?.toLowerCase() === invoice.supplier_name.toLowerCase() ||
            s.name?.toLowerCase() === invoice.supplier_name.toLowerCase())
      ) ||
      {};

    return {
      supplierName: invoice?.supplier_name || matchedSupplier.company || matchedSupplier.name || 'N/A',
      contactPerson: matchedSupplier.name || '',
      supplierCode: invoice?.supplier_code || matchedSupplier.supplier_code || matchedSupplier.supplierCode || '',
      gstin: invoice?.gstin || matchedSupplier.gstin || '',
      dlNo: matchedSupplier.dl_no || matchedSupplier.dlNo || '',
      phone: matchedSupplier.phone || '',
      email: matchedSupplier.email || '',
      address: matchedSupplier.address || ''
    };
  };

  // Compute safe item line amount and aggregate quantities for an invoice
  const getInvoiceComputedSummary = (invoice) => {
    const invItems = Array.isArray(invoice?.items) ? invoice.items : [];
    let totalQty = 0;
    let totalFree = 0;
    let computedSub = 0;

    const rows = invItems.map((item, idx) => {
      const qty = Number(item.quantity || 0);
      const freeQty = Number(item.free_quantity || 0);
      const packSize = resolvePackSize(item.product_type, item.pack_size || 1);
      const gstRate = Number(item.gst_rate || 0);
      const buyRate = Number(item.purchase_price || 0);
      const packMrp = Number(item.pack_mrp || 0);
      const buyWithGst =
        item.buy_price_with_gst !== undefined && item.buy_price_with_gst !== null && Number(item.buy_price_with_gst) > 0
          ? Number(item.buy_price_with_gst)
          : calcBuyWithGst(buyRate, gstRate);
      const sellRate = Number(item.sales_price || 0);
      const lineAmount =
        item.total_amount !== null && item.total_amount !== undefined && Number(item.total_amount) > 0
          ? Number(item.total_amount)
          : qty * buyWithGst;

      totalQty += qty;
      totalFree += freeQty;
      computedSub += lineAmount;

      return {
        index: idx + 1,
        productName: item.product_name || '—',
        productType: item.product_type || '',
        packSize,
        totalUnits: (qty + freeQty) * packSize,
        batchNo: item.batch_no || '—',
        expiryDate: item.expiry_date || '—',
        hsnCode: item.hsn_code || '—',
        qty,
        freeQty,
        buyRate,
        packMrp,
        gstRate,
        buyWithGst,
        sellRate,
        lineAmount
      };
    });

    const subtotal = Number(invoice?.subtotal ?? computedSub) || 0;
    const discountPercent = Number(invoice?.discount_percent || 0);
    const discount = Number(invoice?.discount || 0);
    const otherCrdt = Number(invoice?.other_crdt || 0);
    const coinAdj = Number(invoice?.coin_adj || 0);
    const totalAmount = Number(
      invoice?.total_amount !== undefined && invoice?.total_amount !== null
        ? invoice.total_amount
        : Math.max(0, subtotal - discount + otherCrdt + coinAdj)
    );

    return {
      rows,
      totalQty,
      totalFree,
      subtotal,
      discountPercent,
      discount,
      otherCrdt,
      coinAdj,
      totalAmount
    };
  };

  // Build A4-optimized standalone HTML document for supplier invoice printing
  const generateSupplierInvoiceHTML = (invoice) => {
    const info = resolveInvoiceSupplierDetails(invoice);
    const summary = getInvoiceComputedSummary(invoice);
    const formattedCreatedAt = invoice?.created_at
      ? new Date(invoice.created_at).toLocaleString('en-IN')
      : '—';

    const formatSigned = (val) => {
      const num = Number(val || 0);
      return num >= 0 ? `+₹${num.toFixed(2)}` : `-₹${Math.abs(num).toFixed(2)}`;
    };

    const itemRowsHtml =
      summary.rows.length > 0
        ? summary.rows
            .map(
              (r) => `
          <tr>
            <td class="c">${r.index}</td>
            <td class="l bold">
              ${escapeHtml(r.productName)}
              ${r.productType ? `<div style="font-size:9px;font-weight:400;color:#475569;">${escapeHtml(r.productType)}${r.packSize > 1 ? ` (1×${r.packSize}'s)` : ''}</div>` : ''}
            </td>
            <td class="c mono">${escapeHtml(r.batchNo)}</td>
            <td class="c">${escapeHtml(r.expiryDate)}</td>
            <td class="c">${escapeHtml(r.hsnCode)}</td>
            <td class="r">${r.qty}${r.packSize > 1 ? `<div style="font-size:9px;color:#475569;">(${r.qty * r.packSize} pcs)</div>` : ''}</td>
            <td class="r">${r.freeQty}</td>
            <td class="r">₹${r.buyRate.toFixed(2)}${r.gstRate > 0 ? `<div style="font-size:9px;color:#0369a1;">+${r.gstRate}% (₹${r.buyWithGst.toFixed(2)})</div>` : ''}</td>
            <td class="r">${r.packMrp > 0 ? `₹${r.packMrp.toFixed(2)}` : '—'}</td>
            <td class="r">₹${r.sellRate.toFixed(2)}</td>
            <td class="r bold">₹${r.lineAmount.toFixed(2)}</td>
          </tr>`
            )
            .join('')
        : `<tr><td colspan="11" class="c" style="padding:18px;color:#64748b;">No line items recorded</td></tr>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Supplier Invoice - ${escapeHtml(invoice?.invoice_no || '')}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm 12mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 100%;
      background: #ffffff;
      color: #0f172a;
      font-family: 'Segoe UI', Arial, Helvetica, sans-serif;
      font-size: 11.5px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%;
      max-width: 186mm;
      margin: 0 auto;
      padding: 4mm 0;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 10px;
      margin-bottom: 12px;
    }
    .store-name {
      font-size: 20px;
      font-weight: 800;
      letter-spacing: 0.4px;
      color: #0f172a;
    }
    .store-meta {
      font-size: 10.5px;
      color: #475569;
      margin-top: 2px;
    }
    .doc-badge {
      text-align: right;
    }
    .doc-badge span {
      display: inline-block;
      background: #0f172a;
      color: #ffffff;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.8px;
      padding: 4px 10px;
      border-radius: 4px;
      text-transform: uppercase;
    }
    .doc-no {
      margin-top: 6px;
      font-size: 14px;
      font-weight: 700;
      color: #0369a1;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 10px;
      margin-bottom: 12px;
    }
    .box {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 9px 11px;
      background: #f8fafc;
    }
    .box-title {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #334155;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 4px;
      margin-bottom: 6px;
    }
    .kv {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 3px;
      font-size: 11px;
    }
    .kv-label {
      color: #64748b;
      white-space: nowrap;
    }
    .kv-val {
      color: #0f172a;
      font-weight: 600;
      text-align: right;
      word-break: break-word;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
      table-layout: fixed;
    }
    thead {
      display: table-header-group;
    }
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    th {
      background: #0f172a;
      color: #ffffff;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      padding: 7px 5px;
      border: 1px solid #0f172a;
    }
    td {
      padding: 6px 5px;
      border: 1px solid #cbd5e1;
      font-size: 10.5px;
      color: #1e293b;
      vertical-align: top;
      word-wrap: break-word;
      font-variant-numeric: tabular-nums;
    }
    tbody tr:nth-child(even) {
      background: #f8fafc;
    }
    .l { text-align: left; }
    .c { text-align: center; }
    .r { text-align: right; }
    .bold { font-weight: 700; }
    .mono { font-family: 'Consolas', 'Courier New', monospace; font-size: 10px; }
    .bottom-grid {
      display: grid;
      grid-template-columns: 1.2fr 1fr;
      gap: 12px;
      align-items: start;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .totals-box {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      overflow: hidden;
    }
    .tot-row {
      display: flex;
      justify-content: space-between;
      padding: 5px 10px;
      font-size: 11px;
      border-bottom: 1px solid #e2e8f0;
      font-variant-numeric: tabular-nums;
    }
    .tot-net {
      display: flex;
      justify-content: space-between;
      padding: 8px 10px;
      background: #ecfdf5;
      border-top: 2px solid #059669;
      font-size: 14px;
      font-weight: 800;
      color: #065f46;
      font-variant-numeric: tabular-nums;
    }
    .footer-sign {
      margin-top: 24px;
      padding-top: 8px;
      border-top: 1px dashed #cbd5e1;
      display: flex;
      justify-content: space-between;
      font-size: 10.5px;
      color: #475569;
      break-inside: avoid;
    }
    .sign-line {
      text-align: center;
      min-width: 150px;
      padding-top: 22px;
      border-top: 1px solid #64748b;
      margin-top: 18px;
      font-weight: 600;
      color: #0f172a;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <div class="store-name">BAIRAVA MEDICALS</div>
        <div class="store-meta">No. 175/1 (32/1), Melpatti Ponnappan Salai, Perambur, Chennai - 600011</div>
        <div class="store-meta">Phone: ${STORE_PHONE} &nbsp;|&nbsp; Purchase Stock &amp; Supplier Invoice Record</div>
      </div>
      <div class="doc-badge">
        <span>Supplier Invoice</span>
        <div class="doc-no">#${escapeHtml(invoice?.invoice_no || 'N/A')}</div>
      </div>
    </div>

    <div class="info-grid">
      <div class="box">
        <div class="box-title">Supplier Information</div>
        <div class="kv"><span class="kv-label">Supplier / Company:</span><span class="kv-val">${escapeHtml(info.supplierName)}</span></div>
        ${info.contactPerson ? `<div class="kv"><span class="kv-label">Contact Person:</span><span class="kv-val">${escapeHtml(info.contactPerson)}</span></div>` : ''}
        <div class="kv"><span class="kv-label">Supplier Code:</span><span class="kv-val">${escapeHtml(info.supplierCode || '—')}</span></div>
        <div class="kv"><span class="kv-label">GSTIN:</span><span class="kv-val">${escapeHtml(info.gstin || '—')}</span></div>
        <div class="kv"><span class="kv-label">DL No.:</span><span class="kv-val">${escapeHtml(info.dlNo || '—')}</span></div>
        <div class="kv"><span class="kv-label">Phone:</span><span class="kv-val">${escapeHtml(info.phone || '—')}</span></div>
        ${info.email ? `<div class="kv"><span class="kv-label">Email:</span><span class="kv-val">${escapeHtml(info.email)}</span></div>` : ''}
        ${info.address ? `<div class="kv"><span class="kv-label">Address:</span><span class="kv-val">${escapeHtml(info.address)}</span></div>` : ''}
      </div>

      <div class="box">
        <div class="box-title">Invoice Details</div>
        <div class="kv"><span class="kv-label">Invoice Number:</span><span class="kv-val">${escapeHtml(invoice?.invoice_no || '—')}</span></div>
        <div class="kv"><span class="kv-label">Series:</span><span class="kv-val">${escapeHtml(invoice?.series || '—')}</span></div>
        <div class="kv"><span class="kv-label">Invoice Date:</span><span class="kv-val">${escapeHtml(invoice?.invoice_date || '—')}</span></div>
        <div class="kv"><span class="kv-label">Status:</span><span class="kv-val">${escapeHtml(invoice?.status || 'Received')}</span></div>
        <div class="kv"><span class="kv-label">Items / Total Qty:</span><span class="kv-val">${summary.rows.length} item(s) / ${summary.totalQty} (+${summary.totalFree} free)</span></div>
        <div class="kv"><span class="kv-label">Recorded On:</span><span class="kv-val">${escapeHtml(formattedCreatedAt)}</span></div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="c" style="width:4%">#</th>
          <th class="l" style="width:24%">Medicine Name</th>
          <th class="c" style="width:11%">Batch No</th>
          <th class="c" style="width:10%">Expiry</th>
          <th class="c" style="width:10%">HSN</th>
          <th class="r" style="width:6%">Qty</th>
          <th class="r" style="width:6%">Free</th>
          <th class="r" style="width:9%">Buy Price (₹)</th>
          <th class="r" style="width:8%">MRP (₹)</th>
          <th class="r" style="width:8%">Sell (₹)</th>
          <th class="r" style="width:10%">Amount (₹)</th>
        </tr>
      </thead>
      <tbody>
        ${itemRowsHtml}
      </tbody>
    </table>

    <div class="bottom-grid">
      <div class="box">
        <div class="box-title">Notes &amp; Remarks</div>
        <div style="font-size:11px;color:#334155;min-height:42px;">
          ${invoice?.notes ? escapeHtml(invoice.notes) : 'Stock items verified and synced with Bairava Medicals inventory.'}
        </div>
      </div>

      <div class="totals-box">
        <div class="tot-row"><span>Subtotal</span><span class="bold">₹${summary.subtotal.toFixed(2)}</span></div>
        <div class="tot-row"><span>Discount${summary.discountPercent > 0 ? ` (${summary.discountPercent}%)` : ''}</span><span>-₹${summary.discount.toFixed(2)}</span></div>
        <div class="tot-row"><span>Other Cr/Dt</span><span>${formatSigned(summary.otherCrdt)}</span></div>
        <div class="tot-row"><span>Coin Adjustment</span><span>${formatSigned(summary.coinAdj)}</span></div>
        <div class="tot-net"><span>Net Total</span><span>₹${summary.totalAmount.toFixed(2)}</span></div>
      </div>
    </div>

    <div class="footer-sign">
      <div class="sign-line">Receiver / Checked By</div>
      <div style="align-self:flex-end;color:#64748b;font-size:10px;">Generated from Supplier Management</div>
      <div class="sign-line">Authorized Signatory</div>
    </div>
  </div>
</body>
</html>`;
  };

  // Print supplier invoice cleanly using an isolated hidden A4 iframe (triggers browser Print Preview cleanly)
  const printSupplierInvoice = (invoice) => {
    if (!invoice) return;
    const htmlContent = generateSupplierInvoiceHTML(invoice);

    const existingFrame = document.getElementById('supplier-invoice-print-frame');
    if (existingFrame && existingFrame.parentNode) {
      existingFrame.parentNode.removeChild(existingFrame);
    }

    const iframe = document.createElement('iframe');
    iframe.id = 'supplier-invoice-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentWindow?.document || iframe.contentDocument;
    if (!frameDoc || !iframe.contentWindow) {
      alert('Unable to initialize print preview.');
      return;
    }

    frameDoc.open();
    frameDoc.write(htmlContent);
    frameDoc.close();

    const cleanup = () => {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 500);
    };

    iframe.contentWindow.onafterprint = cleanup;
    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    }, 150);
  };
  const handleSupplierChange = (e) => {
    const { name, value } = e.target;
    const sanitizedValue = name === 'phone' ? value.replace(/\D/g, '').slice(0, 10) : value;
    if (supplierFormError) setSupplierFormError('');
    setCurrentSupplier(prev => ({
      ...prev,
      [name]: sanitizedValue
    }));
  };

  // Handle item input change (with medicine autocomplete)
  const handleItemChange = (e) => {
    const { name, value, type: inputType, checked } = e.target;
    const nextValue = inputType === 'checkbox' ? checked : value;
    setCurrentItem(prev => {
      const updated = { ...prev, [name]: nextValue };
      if (name === 'type') {
        if (isPackableForm(value, updated.packSize)) {
          const curPack = parseInt(updated.packSize, 10);
          updated.packSize = curPack > 1 ? curPack : 10;
        } else {
          updated.packSize = 1;
        }
        if (parseFloat(updated.packMrp) > 0) {
          updated.sellPrice = calcUnitPrice(updated.packMrp, resolvePackSize(value, updated.packSize));
        }
      } else if (name === 'packSize') {
        if (parseFloat(updated.packMrp) > 0) {
          updated.sellPrice = calcUnitPrice(updated.packMrp, resolvePackSize(updated.type, value));
        }
      } else if (name === 'packMrp') {
        updated.sellPrice = parseFloat(value) > 0
          ? calcUnitPrice(value, resolvePackSize(updated.type, updated.packSize))
          : '';
      }
      if (name === 'name' && !editingItemId) {
        const matched = existingProducts.find(
          p => p.name && p.name.toLowerCase() === value.toLowerCase().trim()
        );
        if (matched) {
          const matchedType = matched.type || '';
          const matchedPack = resolvePackSize(matchedType, matched.packSize || 1);
          const matchedGst = parseFloat(matched.gstRate) || 0;
          const matchedPackBuyIncl =
            matched.packBuyPrice ?? ((matched.buyPrice || 0) * matchedPack);
          const matchedBuyBase = matchedPackBuyIncl > 0
            ? Number((parseFloat(matchedPackBuyIncl) / (1 + matchedGst / 100)).toFixed(2))
            : 0;
          const matchedPackMrp =
            matched.packMrp ?? ((matched.mrp || matched.sellPrice || 0) * matchedPack);
          const matchedUnitSell =
            parseFloat(matched.sellPrice) > 0
              ? parseFloat(matched.sellPrice)
              : calcUnitPrice(matchedPackMrp, matchedPack);

          if (!updated.type && matchedType) {
            updated.type = matchedType;
            updated.packSize = matchedPack;
          }
          if (!updated.model && matched.model) updated.model = matched.model;
          if (!updated.gstRate && matchedGst > 0) updated.gstRate = matchedGst;
          if (!updated.buyPrice && matchedBuyBase) updated.buyPrice = matchedBuyBase;
          if (!updated.packMrp && matchedPackMrp) updated.packMrp = matchedPackMrp;
          if (!updated.sellPrice && matchedUnitSell) updated.sellPrice = matchedUnitSell;
          if (!updated.batchNo && matched.batchNo) updated.batchNo = matched.batchNo;
          if (!updated.expiryDate && matched.expiryDate) updated.expiryDate = matched.expiryDate;
          if (!updated.hsnCode && matched.hsnCode) updated.hsnCode = matched.hsnCode;
          if (!updated.manufacturer && matched.manufacturer) updated.manufacturer = matched.manufacturer;
          if (!updated.composition && matched.composition) updated.composition = matched.composition;
          if (!updated.isPrescriptionRequired && matched.isPrescriptionRequired) {
            updated.isPrescriptionRequired = Boolean(matched.isPrescriptionRequired);
          }
        }
      }
      return updated;
    });
  };

  // Handle file selection
  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      if (file.size > 16 * 1024 * 1024) {
        alert('File size should be less than 16MB');
        e.target.value = null;
        return;
      }

      const allowedTypes = [
        'image/jpeg', 'image/jpg', 'image/png',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'text/plain'
      ];

      if (!allowedTypes.includes(file.type)) {
        alert('File type not allowed. Please upload PDF, DOC, DOCX, JPG, PNG, or TXT files.');
        e.target.value = null;
        return;
      }

      setSelectedFile(file);

      if (file.type.startsWith('image/')) {
        const previewUrl = URL.createObjectURL(file);
        setFilePreview(previewUrl);
      } else {
        setFilePreview(null);
      }

      setCurrentItem(prev => ({
        ...prev,
        attachment: ''
      }));
    }
  };

  // Upload file to server
  const uploadFile = async (file) => {
    if (!file) return null;

    try {
      setUploadingFile(true);
      const formData = new FormData();
      formData.append('file', file);

      const response = await api.post('/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      return response.data.filePath;
    } catch (err) {
      console.error('Error uploading file:', err);
      alert('Failed to upload file. Please try again.');
      return null;
    } finally {
      setUploadingFile(false);
    }
  };

  // Save supplier (create or update)
  const saveSupplierAndNext = async (e) => {
    e.preventDefault();
    setSupplierFormError('');

    const phoneDigits = (currentSupplier.phone || '').trim();
    if (!/^\d{10}$/.test(phoneDigits)) {
      setSupplierFormError('Phone number must contain exactly 10 numeric digits (0–9).');
      return;
    }

    try {
      setLoading(true);

      const supplierData = {
        name: (currentSupplier.name || '').trim() || 'Unnamed Supplier',
        company: (currentSupplier.company || '').trim() || 'Unnamed Company',
        email: currentSupplier.email?.trim() || null,
        phone: phoneDigits,
        address: currentSupplier.address?.trim() || null,
        supplier_code: currentSupplier.supplier_code?.trim() || null,
        gstin: currentSupplier.gstin?.trim() || null,
        dl_no: currentSupplier.dl_no?.trim() || null,
        discount: parseFloat(currentSupplier.discount) || 0
      };

      const isEditing = editingSupplierId !== null;
      const response = isEditing
        ? await api.put(`/suppliers/${editingSupplierId}`, supplierData)
        : await api.post('/suppliers', supplierData);
      const data = response.data;

      if (data.success) {
        const savedSupplier = data.supplier;
        if (isEditing) {
          setSuppliers(prev => prev.map(s => (s.id === savedSupplier.id ? savedSupplier : s)));
          if (selectedSupplier?.id === savedSupplier.id) {
            setSelectedSupplier(savedSupplier);
          }
          setEditingSupplierId(null);
          setShowSupplierPopup(false);
          setInvoiceSuccessMsg('Supplier updated successfully!');
          setTimeout(() => setInvoiceSuccessMsg(''), 3500);
        } else {
          setSuppliers(prev => [...prev, savedSupplier]);
          setSelectedSupplier(savedSupplier);
          setShowSupplierPopup(false);
          setCurrentStep(2);
        }
        notifyInventorySync(isEditing ? 'supplier_updated' : 'supplier_created');
      }
    } catch (err) {
      console.error('Error saving supplier:', err);
      setSupplierFormError(err.response?.data?.error || 'Failed to save supplier. Please check details and try again.');
    } finally {
      setLoading(false);
    }
  };



  // Helper to update a single item in local items & suppliers state
  const upsertItemInState = (savedItem) => {
    setItems(prevItems => {
      const exists = prevItems.some(i => i.id === savedItem.id);
      if (exists) {
        return prevItems.map(i => (i.id === savedItem.id ? savedItem : i));
      }
      return [...prevItems, savedItem];
    });

    setSuppliers(prevSuppliers =>
      prevSuppliers.map(supplier => {
        if (supplier.id !== savedItem.supplier_id) return supplier;
        const supplierItems = supplier.items || [];
        const exists = supplierItems.some(i => i.id === savedItem.id);
        return {
          ...supplier,
          items: exists
            ? supplierItems.map(i => (i.id === savedItem.id ? savedItem : i))
            : [...supplierItems, savedItem]
        };
      })
    );
  };

  // Add or update item - automatically synced with Medicine inventory on backend
  const addItem = async (e) => {
    e.preventDefault();
    if (!selectedSupplier) return;

    if (!currentItem.name || !currentItem.name.trim()) {
      alert('Please enter an Item / Medicine Name.');
      return;
    }

    try {
      setLoading(true);

      let attachmentPath = currentItem.attachment || null;
      if (selectedFile) {
        const uploadedPath = await uploadFile(selectedFile);
        if (uploadedPath) {
          attachmentPath = uploadedPath;
        } else {
          const continueWithoutAttachment = window.confirm(
            'File upload failed. Do you want to continue without attachment?'
          );
          if (!continueWithoutAttachment) {
            setLoading(false);
            return;
          }
        }
      }

      const itemData = {
        name: currentItem.name.trim(),
        type: currentItem.type ? currentItem.type.trim() : null,
        model: currentItem.model ? currentItem.model.trim() : '',
        watts: parseFloat(currentItem.watts) || 0,
        pack_size: resolvePackSize(currentItem.type, currentItem.packSize || 1),
        gst_rate: parseFloat(currentItem.gstRate) || 0,
        buy_price: parseFloat(currentItem.buyPrice) || 0,
        pack_mrp: parseFloat(currentItem.packMrp) || 0,
        sell_price: parseFloat(currentItem.sellPrice) || 0,
        batch_no: currentItem.batchNo ? currentItem.batchNo.trim() : '',
        expiry_date: currentItem.expiryDate ? currentItem.expiryDate.trim() : '',
        hsn_code: currentItem.hsnCode ? currentItem.hsnCode.trim() : '',
        manufacturer: currentItem.manufacturer ? currentItem.manufacturer.trim() : '',
        composition: currentItem.composition ? currentItem.composition.trim() : '',
        is_prescription_required: Boolean(currentItem.isPrescriptionRequired),
        quantity: Math.max(0, parseInt(currentItem.quantity, 10) || 0),
        attachment: attachmentPath
      };

      const isEditing = editingItemId !== null;
      const response = isEditing
        ? await api.put(`/items/${editingItemId}`, itemData)
        : await api.post(`/suppliers/${selectedSupplier.id}/items`, itemData);

      const data = response.data;

      if (data.success) {
        const savedItem = data.item;
        upsertItemInState(savedItem);

        setCurrentItem({
          name: '',
          type: '',
          model: '',
          watts: '',
          packSize: 1,
          gstRate: DEFAULT_GST_RATE,
          buyPrice: '',
          packMrp: '',
          sellPrice: '',
          batchNo: '',
          expiryDate: '',
          hsnCode: '',
          manufacturer: '',
          composition: '',
          isPrescriptionRequired: false,
          quantity: 0,
          attachment: ''
        });
        setEditingItemId(null);

        setSelectedFile(null);
        if (filePreview) {
          URL.revokeObjectURL(filePreview);
          setFilePreview(null);
        }

        const fileInput = document.querySelector('input[type="file"]');
        if (fileInput) fileInput.value = '';

        setShowItemPopup(false);
        setActiveTab('items');

        fetchProducts();
        notifyInventorySync(isEditing ? 'supplier_item_updated' : 'supplier_item_added');

        const statusMsg = isEditing
          ? 'Item updated and synced with Medicine inventory!'
          : data.merged
            ? 'Existing item quantity updated and synced with Medicine inventory!'
            : 'Item added and synced with Medicine inventory!';
        setInvoiceSuccessMsg(statusMsg);
        setTimeout(() => setInvoiceSuccessMsg(''), 4000);
      }
    } catch (err) {
      console.error('Error saving item:', err);
      alert(err.response?.data?.error || 'Failed to save item. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Adjust item quantity (+1 / -1) and sync with Medicine inventory immediately
  const adjustItemQuantity = async (item, delta) => {
    const currentQty = parseInt(item.quantity, 10) || 0;
    const newQty = Math.max(0, currentQty + delta);
    if (newQty === currentQty) return;

    try {
      setLoading(true);
      const response = await api.put(`/items/${item.id}`, { quantity: newQty });
      const data = response.data;
      if (data.success && data.item) {
        upsertItemInState(data.item);
        fetchProducts();
        notifyInventorySync('supplier_item_qty_adjusted');
      }
    } catch (err) {
      console.error('Error adjusting quantity:', err);
      alert(err.response?.data?.error || 'Failed to update quantity.');
    } finally {
      setLoading(false);
    }
  };

  // Open edit item modal
  const openEditItemPopup = (item) => {
    setEditingItemId(item.id);
    setCurrentItem({
      name: item.name || '',
      type: item.type || '',
      model: item.model || '',
      watts: item.watts || '',
      packSize: resolvePackSize(item.type, item.pack_size || item.packSize || 1),
      gstRate: item.gst_rate ?? item.gstRate ?? DEFAULT_GST_RATE,
      buyPrice: item.buy_price ?? '',
      packMrp: item.pack_mrp ?? item.packMrp ?? '',
      sellPrice: item.sell_price ?? '',
      batchNo: item.batch_no || '',
      expiryDate: item.expiry_date || '',
      hsnCode: item.hsn_code || '',
      manufacturer: item.manufacturer || '',
      composition: item.composition || '',
      isPrescriptionRequired: Boolean(item.is_prescription_required ?? item.isPrescriptionRequired),
      quantity: item.quantity ?? 0,
      attachment: item.attachment || ''
    });
    setSelectedFile(null);
    if (filePreview) {
      URL.revokeObjectURL(filePreview);
      setFilePreview(null);
    }
    setShowItemPopup(true);
  };

  // Select a supplier and load their items
  const selectSupplier = (supplier) => {
    setSelectedSupplier(supplier);
    setCurrentStep(2);
  };

  // View items for a supplier
  const viewSupplierItems = (supplier, e) => {
    e.stopPropagation();
    setViewingSupplier(supplier);
    setShowViewItemsPopup(true);
  };

  // Delete item
  const deleteItem = async (itemId) => {
    if (window.confirm('Are you sure you want to delete this item? Its quantity will also be deducted from Medicine inventory.')) {
      try {
        setLoading(true);
        const response = await api.delete(`/items/${itemId}`);
        const data = response.data;
        if (data.success) {
          const itemToDelete = items.find(item => item.id === itemId);

          setItems(items.filter(item => item.id !== itemId));

          if (itemToDelete) {
            setSuppliers(suppliers.map(supplier =>
              supplier.id === itemToDelete.supplier_id
                ? {
                  ...supplier,
                  items: (supplier.items || []).filter(item => item.id !== itemId)
                }
                : supplier
            ));
          }

          fetchProducts();
          notifyInventorySync('supplier_item_deleted');
          setInvoiceSuccessMsg('Item deleted and Medicine inventory updated!');
          setTimeout(() => setInvoiceSuccessMsg(''), 4000);
        }
      } catch (err) {
        console.error('Error deleting item:', err);
        alert('Failed to delete item. Please try again.');
      } finally {
        setLoading(false);
      }
    }
  };

  // Delete supplier
  const deleteSupplier = async (supplierId) => {
    if (window.confirm('Are you sure you want to delete this supplier? All associated items will also be deleted.')) {
      try {
        setLoading(true);
        const response = await api.delete(`/suppliers/${supplierId}`);
        const data = response.data;
        if (data.success) {
          setItems(items.filter(item => item.supplier_id !== supplierId));

          setSuppliers(suppliers.filter(supplier => supplier.id !== supplierId));

          if (selectedSupplier?.id === supplierId) {
            setSelectedSupplier(null);
            setCurrentStep(1);
          }

          fetchProducts();
          notifyInventorySync('supplier_deleted');
          alert('Supplier deleted successfully!');
        }
      } catch (err) {
        console.error('Error deleting supplier:', err);
        alert('Failed to delete supplier. Please try again.');
      } finally {
        setLoading(false);
      }
    }
  };

  // Start adding new supplier
  const startNewSupplier = () => {
    setEditingSupplierId(null);
    setSupplierFormError('');
    setCurrentSupplier({
      name: '',
      email: '',
      phone: '',
      address: '',
      company: '',
      supplier_code: '',
      gstin: '',
      dl_no: '',
      discount: ''
    });
    setShowSupplierPopup(true);
  };

  // Start editing an existing supplier
  const startEditSupplier = (supplier, e) => {
    if (e) e.stopPropagation();
    setEditingSupplierId(supplier.id);
    setSupplierFormError('');
    setCurrentSupplier({
      name: supplier.name || '',
      email: supplier.email || '',
      phone: (supplier.phone || '').replace(/\D/g, '').slice(0, 10),
      address: supplier.address || '',
      company: supplier.company || '',
      supplier_code: supplier.supplier_code || supplier.supplierCode || '',
      gstin: supplier.gstin || '',
      dl_no: supplier.dl_no || supplier.dlNo || '',
      discount: supplier.discount !== undefined && supplier.discount !== null ? String(supplier.discount) : ''
    });
    setShowSupplierPopup(true);
  };

  // Finish and reset
  const finishAndReset = () => {
    setCurrentStep(1);
    setSelectedSupplier(null);
    setEditingSupplierId(null);
    setSupplierFormError('');
    setCurrentSupplier({
      name: '',
      email: '',
      phone: '',
      address: '',
      company: '',
      supplier_code: '',
      gstin: '',
      dl_no: '',
      discount: ''
    });
  };

  // Open item popup
  const openItemPopup = () => {
    setEditingItemId(null);
    setCurrentItem({
      name: '',
      type: '',
      model: '',
      watts: '',
      packSize: 1,
      gstRate: 0,
      buyPrice: '',
      sellPrice: '',
      batchNo: '',
      expiryDate: '',
      hsnCode: '',
      manufacturer: '',
      composition: '',
      isPrescriptionRequired: false,
      quantity: 0,
      attachment: ''
    });
    setSelectedFile(null);
    if (filePreview) {
      URL.revokeObjectURL(filePreview);
      setFilePreview(null);
    }
    setShowItemPopup(true);
  };

  // Close popups
  const closePopup = () => {
    setShowSupplierPopup(false);
    setEditingSupplierId(null);
    setSupplierFormError('');
    setShowItemPopup(false);
    setEditingItemId(null);
    setShowViewItemsPopup(false);
    setViewingSupplier(null);
    setSelectedFile(null);
    if (filePreview) {
      URL.revokeObjectURL(filePreview);
      setFilePreview(null);
    }
  };

  // Get full URL for attachment
  const getAttachmentUrl = (path) => {
    if (!path) return null;
    if (path.startsWith('http')) return path;
    return `${BASE_URL}${path}`;
  };

  // Filter suppliers based on search term
  const getFilteredSuppliers = () => {
    if (!searchTerm) return suppliers;

    return suppliers.filter(supplier => {
      if (searchField === 'all') {
        return (
          supplier.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          supplier.company?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          supplier.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          supplier.phone?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          supplier.address?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          supplier.supplier_code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          supplier.supplierCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          supplier.gstin?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          supplier.dl_no?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          supplier.dlNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          supplier.discount?.toString().includes(searchTerm)
        );
      } else {
        const fieldValue = supplier[searchField];
        return fieldValue?.toString().toLowerCase().includes(searchTerm.toLowerCase());
      }
    });
  };

  // Get current suppliers for pagination
  const getCurrentSuppliers = () => {
    const filtered = getFilteredSuppliers();
    const indexOfLastItem = currentPage * itemsPerPage;
    const indexOfFirstItem = indexOfLastItem - itemsPerPage;
    return filtered.slice(indexOfFirstItem, indexOfLastItem);
  };

  // Change page
  const paginate = (pageNumber) => setCurrentPage(pageNumber);

  // ================= DARK STYLES (Matching Dashboard) =================
  const styles = {
    container: {
      padding: isMobile ? "12px" : "24px",
      backgroundColor: "#0f172a",
      minHeight: "100vh",
      color: "#e2e8f0",
      fontFamily: "'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    },
    header: {
      marginBottom: isMobile ? "20px" : "32px",
      display: "flex",
      flexDirection: isMobile ? "column" : "row",
      justifyContent: "space-between",
      alignItems: isMobile ? "stretch" : "center",
      flexWrap: "wrap",
      gap: isMobile ? "12px" : "16px",
    },
    headerTitle: {
      display: "flex",
      flexDirection: isMobile ? "column" : "row",
      alignItems: isMobile ? "stretch" : "center",
      gap: isMobile ? "10px" : "20px",
      flexWrap: "wrap",
    },
    title: {
      fontSize: isMobile ? "22px" : "28px",
      fontWeight: "600",
      margin: 0,
      color: "#ffffff",
      letterSpacing: "-0.5px",
    },
    stepIndicator: {
      display: "flex",
      gap: "8px",
    },
    step: {
      padding: isMobile ? "4px 12px" : "6px 16px",
      backgroundColor: "#1e293b",
      borderRadius: "20px",
      color: "#94a3b8",
      fontSize: isMobile ? "11px" : "13px",
      fontWeight: "600",
      border: "1px solid #334155",
    },
    stepActive: {
      padding: isMobile ? "4px 12px" : "6px 16px",
      backgroundColor: "#2563eb",
      borderRadius: "20px",
      color: "#fff",
      fontSize: isMobile ? "11px" : "13px",
      fontWeight: "600",
      border: "1px solid #3b82f6",
      boxShadow: "0 4px 10px rgba(37, 99, 235, 0.3)",
    },
    buttonGroup: {
      display: "flex",
      gap: isMobile ? "8px" : "12px",
      flexWrap: "wrap",
    },
    button: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: isMobile ? "8px 14px" : "10px 20px",
      borderRadius: "8px",
      backgroundColor: "#1e293b",
      color: "#e2e8f0",
      border: "1px solid #334155",
      cursor: "pointer",
      fontSize: isMobile ? "13px" : "14px",
      fontWeight: "500",
      transition: "all 0.2s ease",
      flex: isMobile ? "1" : "auto",
      justifyContent: "center",
    },
    primaryButton: {
      backgroundColor: "#2563eb",
      color: "#fff",
      border: "none",
      boxShadow: "0 4px 10px rgba(37, 99, 235, 0.3)",
    },
    successButton: {
      backgroundColor: "#059669",
      color: "#fff",
      border: "none",
      boxShadow: "0 4px 10px rgba(5, 150, 105, 0.3)",
    },
    viewButton: {
      background: "none",
      border: "none",
      cursor: "pointer",
      padding: isMobile ? "4px 6px" : "8px",
      borderRadius: "6px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      transition: "all 0.2s",
      color: "#3b82f6",
      fontSize: isMobile ? "14px" : "16px",
      marginRight: "5px",
    },
    editButton: {
      background: "none",
      border: "none",
      cursor: "pointer",
      padding: isMobile ? "4px 6px" : "8px",
      borderRadius: "6px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      transition: "all 0.2s",
      color: "#f59e0b",
      fontSize: isMobile ? "14px" : "16px",
      marginRight: "5px",
    },
    tableContainer: {
      overflowX: "auto",
      borderRadius: "16px",
      border: "1px solid #334155",
      marginTop: "20px",
      backgroundColor: "#1e293b",
      boxShadow: "0 4px 20px rgba(0,0,0,0.3)",
      margin: "0 -6px",
      padding: "0 6px",
    },
    table: {
      width: "100%",
      borderCollapse: "collapse",
      backgroundColor: "#1e293b",
      minWidth: isMobile ? "900px" : "1200px",
    },
    th: {
      backgroundColor: "#0f172a",
      padding: isMobile ? "10px 8px" : "16px",
      textAlign: "left",
      color: "#94a3b8",
      fontWeight: "500",
      fontSize: isMobile ? "11px" : "13px",
      letterSpacing: "0.3px",
      textTransform: "uppercase",
      borderBottom: "2px solid #334155",
    },
    td: {
      padding: isMobile ? "10px 8px" : "14px 16px",
      borderBottom: "1px solid #334155",
      color: "#e2e8f0",
      fontSize: isMobile ? "12px" : "14px",
    },
    emptyState: {
      textAlign: "center",
      padding: isMobile ? "30px" : "50px",
      color: "#94a3b8",
      fontStyle: "italic",
      fontSize: isMobile ? "13px" : "15px",
    },
    deleteButton: {
      background: "none",
      border: "none",
      cursor: "pointer",
      padding: isMobile ? "4px 6px" : "8px",
      borderRadius: "6px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      transition: "all 0.2s",
      color: "#ef4444",
      fontSize: isMobile ? "14px" : "16px",
    },
    addNewButton: {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: isMobile ? "8px 14px" : "10px 20px",
      borderRadius: "8px",
      backgroundColor: "#2563eb",
      color: "#fff",
      border: "none",
      cursor: "pointer",
      fontSize: isMobile ? "13px" : "14px",
      fontWeight: "500",
      transition: "all 0.2s ease",
      boxShadow: "0 4px 10px rgba(37, 99, 235, 0.3)",
      flex: isMobile ? "1" : "auto",
      justifyContent: "center",
    },
    selectedSupplierInfo: {
      backgroundColor: "#1e293b",
      padding: isMobile ? "16px" : "20px",
      borderRadius: "16px",
      border: "1px solid #334155",
      marginBottom: "25px",
      color: "#e2e8f0",
      fontSize: isMobile ? "13px" : "14px",
      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.2)",
    },
    actionButtons: {
      display: "flex",
      gap: "5px",
    },
    overlay: {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(0, 0, 0, 0.85)",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      zIndex: 9999,
      backdropFilter: "blur(8px)",
      padding: isMobile ? "10px" : "20px",
    },
    popup: {
      backgroundColor: "#1e293b",
      padding: isMobile ? "20px" : "35px",
      borderRadius: "16px",
      width: isMobile ? "95%" : "750px",
      maxWidth: isMobile ? "100%" : "95vw",
      maxHeight: "88vh",
      overflowY: "auto",
      border: "1px solid #334155",
      position: "relative",
      marginTop: 0,
      boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.6)",
      zIndex: 10000,
    },
    popupHeader: {
      marginBottom: isMobile ? "20px" : "30px",
      borderBottom: "2px solid #334155",
      paddingBottom: isMobile ? "15px" : "20px",
    },
    popupTitle: {
      color: "#fff",
      fontSize: isMobile ? "20px" : "24px",
      fontWeight: "600",
      margin: 0,
      letterSpacing: "-0.5px",
    },
    popupSubtitle: {
      color: "#94a3b8",
      fontSize: isMobile ? "12px" : "13px",
      marginTop: "5px",
    },
    closeButton: {
      position: "absolute",
      top: isMobile ? "15px" : "25px",
      right: isMobile ? "15px" : "25px",
      background: "#334155",
      border: "none",
      color: "#94a3b8",
      fontSize: isMobile ? "18px" : "20px",
      cursor: "pointer",
      width: isMobile ? "32px" : "36px",
      height: isMobile ? "32px" : "36px",
      borderRadius: "50%",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      transition: "all 0.2s",
    },
    formGrid: {
      display: "grid",
      gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
      gap: isMobile ? "12px" : "20px",
      marginBottom: "10px",
    },
    formGroup: {
      marginBottom: isMobile ? "12px" : "20px",
    },
    fullWidth: {
      gridColumn: isMobile ? "1" : "span 2",
    },
    label: {
      display: "block",
      marginBottom: "6px",
      color: "#94a3b8",
      fontSize: isMobile ? "12px" : "13px",
      fontWeight: "500",
      letterSpacing: "0.3px",
      textTransform: "uppercase",
    },
    input: {
      width: "100%",
      padding: isMobile ? "10px 12px" : "12px 16px",
      backgroundColor: "#0f172a",
      border: "1px solid #334155",
      color: "#fff",
      borderRadius: "8px",
      fontSize: isMobile ? "13px" : "14px",
      transition: "all 0.2s",
      boxSizing: "border-box",
    },
    select: {
      width: "100%",
      padding: isMobile ? "10px 12px" : "12px 16px",
      backgroundColor: "#0f172a",
      border: "1px solid #334155",
      color: "#fff",
      borderRadius: "8px",
      fontSize: isMobile ? "13px" : "14px",
      transition: "all 0.2s",
      boxSizing: "border-box",
      cursor: "pointer",
    },
    textarea: {
      width: "100%",
      padding: isMobile ? "10px 12px" : "12px 16px",
      backgroundColor: "#0f172a",
      border: "1px solid #334155",
      color: "#fff",
      borderRadius: "8px",
      fontSize: isMobile ? "13px" : "14px",
      fontFamily: "inherit",
      resize: "vertical",
      boxSizing: "border-box",
      minHeight: isMobile ? "60px" : "80px",
    },
    fileInput: {
      width: "100%",
      padding: "8px",
      backgroundColor: "#0f172a",
      border: "1px solid #334155",
      color: "#fff",
      borderRadius: "8px",
      fontSize: isMobile ? "13px" : "14px",
      cursor: "pointer",
    },
    fileInfo: {
      marginTop: "10px",
      padding: "10px",
      backgroundColor: "#0f172a",
      borderRadius: "8px",
      border: "1px solid #334155",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      flexWrap: "wrap",
    },
    filePreview: {
      maxWidth: "80px",
      maxHeight: "80px",
      borderRadius: "4px",
    },
    fileName: {
      color: "#10b981",
      fontSize: isMobile ? "12px" : "13px",
      wordBreak: "break-all",
    },
    popupButtonGroup: {
      display: "flex",
      flexDirection: isMobile ? "column" : "row",
      justifyContent: "flex-end",
      gap: isMobile ? "8px" : "12px",
      marginTop: isMobile ? "20px" : "30px",
      paddingTop: isMobile ? "15px" : "20px",
      borderTop: "1px solid #334155",
    },
    cancelButton: {
      padding: isMobile ? "10px 20px" : "12px 24px",
      borderRadius: "8px",
      backgroundColor: "transparent",
      color: "#94a3b8",
      border: "1px solid #334155",
      cursor: "pointer",
      fontSize: isMobile ? "13px" : "14px",
      fontWeight: "500",
      transition: "all 0.2s",
      width: isMobile ? "100%" : "auto",
      textAlign: "center",
    },
    submitButton: {
      padding: isMobile ? "10px 20px" : "12px 28px",
      borderRadius: "8px",
      backgroundColor: "#2563eb",
      color: "#fff",
      border: "none",
      cursor: "pointer",
      fontSize: isMobile ? "13px" : "14px",
      fontWeight: "500",
      transition: "all 0.2s",
      boxShadow: "0 4px 12px rgba(37, 99, 235, 0.3)",
      width: isMobile ? "100%" : "auto",
      textAlign: "center",
    },
    noData: {
      textAlign: "center",
      color: "#94a3b8",
      padding: isMobile ? "30px" : "50px",
      fontStyle: "italic",
      fontSize: isMobile ? "13px" : "15px",
    },
    itemBadge: {
      background: "#334155",
      padding: isMobile ? "2px 6px" : "4px 8px",
      borderRadius: "12px",
      fontSize: isMobile ? "10px" : "12px",
      color: "#94a3b8",
      marginLeft: "10px",
    },
    quantityBadge: {
      padding: isMobile ? "2px 6px" : "4px 8px",
      borderRadius: "12px",
      fontSize: isMobile ? "10px" : "12px",
      color: "#e2e8f0",
      fontWeight: "500",
    },
    attachmentLink: {
      color: "#3b82f6",
      textDecoration: "none",
      fontSize: isMobile ? "11px" : "12px",
      display: "flex",
      alignItems: "center",
      gap: "4px",
      cursor: "pointer",
      padding: "4px 8px",
      backgroundColor: "#334155",
      borderRadius: "4px",
      width: "fit-content",
    },
    loadingOverlay: {
      position: "fixed",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      zIndex: 10000,
    },
    loadingSpinner: {
      border: "4px solid #334155",
      borderTop: "4px solid #2563eb",
      borderRadius: "50%",
      width: "40px",
      height: "40px",
      animation: "spin 1s linear infinite",
    },
    searchContainer: {
      display: "flex",
      flexDirection: isMobile ? "column" : "row",
      gap: isMobile ? "10px" : "15px",
      marginBottom: "20px",
      alignItems: isMobile ? "stretch" : "center",
      flexWrap: "wrap",
    },
    searchInput: {
      flex: "1",
      minWidth: isMobile ? "100%" : "300px",
      padding: isMobile ? "10px 12px" : "12px 16px",
      backgroundColor: "#1e293b",
      border: "1px solid #334155",
      color: "#fff",
      borderRadius: "8px",
      fontSize: isMobile ? "13px" : "14px",
    },
    searchSelect: {
      padding: isMobile ? "10px 12px" : "12px 16px",
      backgroundColor: "#1e293b",
      border: "1px solid #334155",
      color: "#fff",
      borderRadius: "8px",
      fontSize: isMobile ? "13px" : "14px",
      minWidth: isMobile ? "100%" : "150px",
    },
    pagination: {
      display: "flex",
      justifyContent: "center",
      gap: isMobile ? "6px" : "10px",
      marginTop: "30px",
      flexWrap: "wrap",
    },
    pageButton: {
      padding: isMobile ? "6px 10px" : "8px 12px",
      borderRadius: "6px",
      backgroundColor: "#1e293b",
      color: "#e2e8f0",
      border: "1px solid #334155",
      cursor: "pointer",
      fontSize: isMobile ? "12px" : "14px",
      minWidth: isMobile ? "32px" : "40px",
      transition: "all 0.2s",
    },
    pageButtonActive: {
      backgroundColor: "#2563eb",
      color: "#fff",
      border: "1px solid #3b82f6",
    },
    pageButtonDisabled: {
      opacity: 0.5,
      cursor: "not-allowed",
    },
    resultsInfo: {
      color: "#94a3b8",
      fontSize: isMobile ? "12px" : "14px",
      marginTop: "10px",
    },
    supplierCard: {
      backgroundColor: "#1e293b",
      padding: isMobile ? "16px" : "20px",
      borderRadius: "12px",
      border: "1px solid #334155",
      marginBottom: "12px",
      cursor: "pointer",
      transition: "all 0.2s",
      hover: {
        backgroundColor: "#334155",
      }
    },
  };

  // Add keyframe animation for spinner
  useEffect(() => {
    const style = document.createElement('style');
    style.textContent = `
      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      .card:hover {
        transform: translateY(-4px);
        box-shadow: 0 8px 30px rgba(0,0,0,0.4);
      }
      button:hover {
        transform: translateY(-2px);
      }
      .supplier-card:hover {
        background-color: #334155;
      }
      @media (max-width: 768px) {
        .table-cell {
          font-size: 12px;
          padding: 8px 10px;
        }
        .table-header {
          font-size: 11px;
          padding: 8px 10px;
        }
      }
    `;
    document.head.appendChild(style);
    return () => {
      document.head.removeChild(style);
    };
  }, []);

  // Render step 1: Supplier Details in Table Format with Pagination and Search
  const renderSupplierStep = () => {
    const filteredSuppliers = getFilteredSuppliers();
    const currentSuppliers = getCurrentSuppliers();
    const totalPages = Math.ceil(filteredSuppliers.length / itemsPerPage);

    return (
      <div>
        <div style={styles.header}>
          <div style={styles.headerTitle}>
            <h1 style={styles.title}>Supplier Management</h1>
            <button
              onClick={startNewSupplier}
              style={styles.addNewButton}
            >
              + {isMobile ? "Add" : "Add New Supplier"}
            </button>
          </div>
        </div>

        {/* Search Section */}
        <div style={styles.searchContainer}>
          <select
            style={styles.searchSelect}
            value={searchField}
            onChange={(e) => setSearchField(e.target.value)}
          >
            <option value="all">All Fields</option>
            <option value="supplier_code">Supplier Code</option>
            <option value="name">Name</option>
            <option value="company">Company</option>
            <option value="gstin">GSTIN</option>
            <option value="dl_no">DL Number</option>
            <option value="email">Email</option>
            <option value="phone">Phone</option>
            <option value="address">Address</option>
          </select>

          <input
            type="text"
            style={styles.searchInput}
            placeholder={`Search by ${searchField === 'all' ? 'any field' : searchField}...`}
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
          />
        </div>

        <div style={{ backgroundColor: "#1e293b", padding: isMobile ? "16px" : "30px", borderRadius: "16px", border: "1px solid #334155" }}>
          <div style={{ display: "flex", flexDirection: isMobile ? "column" : "row", justifyContent: "space-between", alignItems: isMobile ? "flex-start" : "center", marginBottom: "20px", gap: isMobile ? "8px" : "0" }}>
            <h2 style={{ color: "#fff", fontSize: isMobile ? "18px" : "20px", fontWeight: "600", margin: 0 }}>
              Supplier List
            </h2>
            <span style={styles.resultsInfo}>
              Showing {currentSuppliers.length} of {filteredSuppliers.length} suppliers
            </span>
          </div>

          {loading && suppliers.length === 0 ? (
            <div style={styles.noData}>Loading suppliers...</div>
          ) : filteredSuppliers.length > 0 ? (
            <>
              <div style={styles.tableContainer}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Code</th>
                      <th style={styles.th}>Name</th>
                      <th style={styles.th}>Company</th>
                      <th style={styles.th}>GSTIN</th>
                      <th style={styles.th}>DL No.</th>
                      <th style={styles.th}>Discount</th>
                      {!isMobile && <th style={styles.th}>Email</th>}
                      {!isMobile && <th style={styles.th}>Phone</th>}
                      <th style={styles.th}>Items</th>
                      <th style={styles.th}>Total Qty</th>
                      <th style={styles.th}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentSuppliers.map(supplier => {
                      const supplierItems = items.filter(item => item.supplier_id === supplier.id);
                      const totalQuantity = supplierItems.reduce((sum, item) => sum + (item.quantity || 0), 0);
                      const pendingCount = supplierItems.filter(item => item.status === 'Pending').length;
                      return (
                        <tr
                          key={supplier.id}
                          onClick={() => selectSupplier(supplier)}
                          style={{ cursor: 'pointer' }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#334155';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent';
                          }}
                        >
                          <td style={styles.td}>
                            <span style={{ color: '#38bdf8', fontWeight: '600', fontSize: '13px' }}>
                              {supplier.supplier_code || supplier.supplierCode || '—'}
                            </span>
                          </td>
                          <td style={styles.td}>
                            <span style={{ fontWeight: '500', color: '#fff' }}>{supplier.name}</span>
                          </td>
                          <td style={styles.td}>
                            <span>{supplier.company}</span>
                          </td>
                          <td style={styles.td}>
                            <span style={{ color: '#cbd5e1', fontSize: '12px' }}>{supplier.gstin || '—'}</span>
                          </td>
                          <td style={styles.td}>
                            <span style={{ color: '#e2e8f0', fontSize: '12px' }}>{supplier.dl_no || supplier.dlNo || '—'}</span>
                          </td>
                          <td style={styles.td}>
                            <span style={{ color: '#34d399', fontWeight: '500' }}>
                              {supplier.discount ? `${supplier.discount}%` : '0%'}
                            </span>
                          </td>
                          {!isMobile && <td style={styles.td}>{supplier.email || '—'}</td>}
                          {!isMobile && <td style={styles.td}>{supplier.phone || '—'}</td>}
                          <td style={styles.td}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={styles.itemBadge}>
                                {supplierItems.length} {supplierItems.length === 1 ? 'item' : 'items'}
                              </span>
                              {pendingCount > 0 && (
                                <span style={{ background: '#f59e0b', padding: '2px 6px', borderRadius: '12px', fontSize: '10px', color: '#000' }}>
                                  {pendingCount} pending
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={styles.td}>
                            <span style={styles.quantityBadge}>
                              {totalQuantity}
                            </span>
                          </td>
                          <td style={styles.td}>
                            <div style={styles.actionButtons}>
                              <button
                                style={styles.viewButton}
                                onClick={(e) => viewSupplierItems(supplier, e)}
                                title="View Items"
                              >
                                👁️
                              </button>
                              <button
                                style={styles.editButton}
                                onClick={(e) => startEditSupplier(supplier, e)}
                                title="Edit Supplier"
                              >
                                ✏️
                              </button>
                              <button
                                style={styles.deleteButton}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteSupplier(supplier.id);
                                }}
                                title="Delete Supplier"
                              >
                                🗑️
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div style={styles.pagination}>
                  <button
                    style={{
                      ...styles.pageButton,
                      ...(currentPage === 1 ? styles.pageButtonDisabled : {})
                    }}
                    onClick={() => currentPage > 1 && paginate(currentPage - 1)}
                    disabled={currentPage === 1}
                  >
                    ←
                  </button>

                  {[...Array(totalPages)].map((_, index) => {
                    const pageNumber = index + 1;
                    if (
                      pageNumber === 1 ||
                      pageNumber === totalPages ||
                      (pageNumber >= currentPage - 2 && pageNumber <= currentPage + 2)
                    ) {
                      return (
                        <button
                          key={pageNumber}
                          style={{
                            ...styles.pageButton,
                            ...(currentPage === pageNumber ? styles.pageButtonActive : {})
                          }}
                          onClick={() => paginate(pageNumber)}
                        >
                          {pageNumber}
                        </button>
                      );
                    } else if (
                      pageNumber === currentPage - 3 ||
                      pageNumber === currentPage + 3
                    ) {
                      return <span key={pageNumber} style={{ color: '#6b7280' }}>...</span>;
                    }
                    return null;
                  })}

                  <button
                    style={{
                      ...styles.pageButton,
                      ...(currentPage === totalPages ? styles.pageButtonDisabled : {})
                    }}
                    onClick={() => currentPage < totalPages && paginate(currentPage + 1)}
                    disabled={currentPage === totalPages}
                  >
                    →
                  </button>
                </div>
              )}
            </>
          ) : (
            <div style={styles.noData}>
              {searchTerm ? 'No suppliers match your search.' : 'No suppliers added yet. Click the button below to add your first supplier.'}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Render step 2: Add Items (Table format)
  const renderItemsStep = () => {
    const supplierItems = items.filter(item => item.supplier_id === selectedSupplier?.id);
    const supplierInvoices = invoices.filter(inv =>
      inv.supplier_id === selectedSupplier?.id ||
      (inv.supplier_name && selectedSupplier?.company && inv.supplier_name.toLowerCase() === selectedSupplier.company.toLowerCase())
    );

    return (
      <div>
        <div style={styles.header}>
          <div style={styles.headerTitle}>
            <h1 style={styles.title}>Supplier Management</h1>
          </div>

          <div style={styles.buttonGroup}>
            <button
              style={{
                ...styles.button,
                backgroundColor: "#0284c7",
                color: "#fff",
                border: "none",
                boxShadow: "0 4px 10px rgba(2, 132, 199, 0.3)",
              }}
              onClick={openInvoicePopup}
            >
              + {isMobile ? "Invoice" : "Add Invoice"}
            </button>
            <button
              style={{ ...styles.button, ...styles.primaryButton }}
              onClick={openItemPopup}
            >
              + {isMobile ? "Add" : "Add Item"}
            </button>
            <button
              style={{ ...styles.button, ...styles.successButton }}
              onClick={finishAndReset}
            >
              {isMobile ? "Done" : "Finish"}
            </button>
          </div>
        </div>

        {invoiceSuccessMsg && (
          <div
            style={{
              backgroundColor: "rgba(16, 185, 129, 0.15)",
              border: "1px solid #10b981",
              color: "#34d399",
              padding: "12px 16px",
              borderRadius: "8px",
              marginBottom: "18px",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              fontWeight: "500",
            }}
          >
            ✓ {invoiceSuccessMsg}
          </div>
        )}

        {selectedSupplier && (
          <div style={styles.selectedSupplierInfo}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ background: '#2563eb', padding: '4px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '500', color: '#fff' }}>
                SELECTED
              </span>
              <strong style={{ color: "#fff", fontSize: isMobile ? "14px" : "16px" }}>{selectedSupplier.company}</strong>
              <span style={{ color: "#94a3b8" }}>({selectedSupplier.name})</span>
              {(selectedSupplier.supplier_code || selectedSupplier.supplierCode) && (
                <span style={{ background: '#0284c7', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', color: '#fff', fontWeight: '500' }}>
                  Code: {selectedSupplier.supplier_code || selectedSupplier.supplierCode}
                </span>
              )}
              {selectedSupplier.gstin && (
                <span style={{ background: '#475569', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', color: '#cbd5e1' }}>
                  GSTIN: {selectedSupplier.gstin}
                </span>
              )}
              {(selectedSupplier.dl_no || selectedSupplier.dlNo) && (
                <span style={{ background: '#0369a1', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', color: '#e0f2fe', fontWeight: '500' }}>
                  DL No: {selectedSupplier.dl_no || selectedSupplier.dlNo}
                </span>
              )}
              <button
                type="button"
                onClick={(e) => startEditSupplier(selectedSupplier, e)}
                style={{ background: '#334155', color: '#fbbf24', border: '1px solid #475569', padding: '3px 9px', borderRadius: '6px', fontSize: '11px', fontWeight: '600', cursor: 'pointer' }}
              >
                ✏️ Edit Supplier
              </button>
              {selectedSupplier.discount !== undefined && selectedSupplier.discount !== null && (
                <span style={{ background: '#059669', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', color: '#fff', fontWeight: '500' }}>
                  Disc: {selectedSupplier.discount}%
                </span>
              )}
              <span style={styles.itemBadge}>
                {supplierInvoices.length} {supplierInvoices.length === 1 ? 'invoice' : 'invoices'}
              </span>
              <span style={styles.itemBadge}>
                {supplierItems.length} {supplierItems.length === 1 ? 'item' : 'items'}
              </span>
              <span style={styles.quantityBadge}>
                Qty: {supplierItems.reduce((sum, item) => sum + (item.quantity || 0), 0)}
              </span>
            </div>
            {!isMobile && (
              <div style={{ color: "#94a3b8", marginTop: "8px", fontSize: "13px", display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                <span>📧 {selectedSupplier.email || 'No email'}</span>
                <span>📞 {selectedSupplier.phone || 'No phone'}</span>
                <span>📍 {selectedSupplier.address || 'No address'}</span>
              </div>
            )}
          </div>
        )}

        {/* Tab Switcher: Invoices vs Items */}
        <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
          <button
            onClick={() => setActiveTab('invoices')}
            style={{
              padding: '10px 18px',
              borderRadius: '8px',
              border: activeTab === 'invoices' ? '1px solid #38bdf8' : '1px solid #334155',
              backgroundColor: activeTab === 'invoices' ? '#0369a1' : '#1e293b',
              color: activeTab === 'invoices' ? '#fff' : '#94a3b8',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: isMobile ? '12px' : '14px',
              transition: 'all 0.2s',
            }}
          >
            <span>📄</span> Supplier Invoices ({supplierInvoices.length})
          </button>
          <button
            onClick={() => setActiveTab('items')}
            style={{
              padding: '10px 18px',
              borderRadius: '8px',
              border: activeTab === 'items' ? '1px solid #3b82f6' : '1px solid #334155',
              backgroundColor: activeTab === 'items' ? '#2563eb' : '#1e293b',
              color: activeTab === 'items' ? '#fff' : '#94a3b8',
              fontWeight: '600',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: isMobile ? '12px' : '14px',
              transition: 'all 0.2s',
            }}
          >
            <span>📦</span> Supplier Items ({supplierItems.length})
          </button>
        </div>

        {activeTab === 'invoices' ? (
          /* Invoices Table */
          <div style={styles.tableContainer}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Invoice No</th>
                  <th style={styles.th}>Series</th>
                  <th style={styles.th}>Date</th>
                  <th style={styles.th}>Items</th>
                  <th style={styles.th}>Subtotal</th>
                  <th style={styles.th}>Discount</th>
                  <th style={styles.th}>Other Cr/Dt</th>
                  <th style={styles.th}>Coin Adj</th>
                  <th style={styles.th}>Total Amount</th>
                  <th style={styles.th}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {supplierInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={styles.emptyState}>
                      No invoices recorded for this supplier yet. Click "+ Add Invoice" above to create an invoice and sync medicines with stock.
                    </td>
                  </tr>
                ) : (
                  supplierInvoices.map((inv) => (
                    <tr key={inv.id}>
                      <td style={styles.td}>
                        <span style={{ fontWeight: '600', color: '#38bdf8' }}>{inv.invoice_no}</span>
                      </td>
                      <td style={styles.td}>
                        <span style={{ color: '#e2e8f0', background: '#334155', padding: '2px 6px', borderRadius: '4px', fontSize: '11px' }}>
                          {inv.series || '—'}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <span style={{ color: '#cbd5e1' }}>{inv.invoice_date}</span>
                      </td>
                      <td style={styles.td}>
                        <span style={styles.itemBadge}>
                          {inv.items?.length || 0} items
                        </span>
                      </td>
                      <td style={styles.td}>
                        <span>₹{(inv.subtotal || 0).toFixed(2)}</span>
                      </td>
                      <td style={styles.td}>
                        <span style={{ color: '#f59e0b' }}>
                          {Number(inv.discount_percent || 0) > 0
                            ? `${inv.discount_percent}% (-₹${(inv.discount || 0).toFixed(2)})`
                            : `₹${(inv.discount || 0).toFixed(2)}`}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <span style={{ color: (inv.other_crdt || 0) >= 0 ? '#38bdf8' : '#f87171' }}>
                          {(inv.other_crdt || 0) >= 0 ? `+₹${(inv.other_crdt || 0).toFixed(2)}` : `-₹${Math.abs(inv.other_crdt || 0).toFixed(2)}`}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <span style={{ color: '#cbd5e1' }}>
                          {(inv.coin_adj || 0) >= 0 ? `+₹${(inv.coin_adj || 0).toFixed(2)}` : `-₹${Math.abs(inv.coin_adj || 0).toFixed(2)}`}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <span style={{ fontWeight: '700', color: '#10b981', fontSize: '15px' }}>
                          ₹{(inv.total_amount || 0).toFixed(2)}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <div style={styles.actionButtons}>
                          <button
                            style={styles.viewButton}
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setShowViewInvoicePopup(true);
                            }}
                            title="View & Print Preview"
                          >
                            👁️
                          </button>
                          <button
                            style={styles.editButton}
                            onClick={() => printSupplierInvoice(inv)}
                            title="Print Invoice (A4)"
                          >
                            🖨️
                          </button>
                          <button
                            style={styles.deleteButton}
                            onClick={() => deleteSupplierInvoice(inv.id)}
                            title="Delete Invoice"
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Items Table */
          <div style={styles.tableContainer}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Item Name</th>
                  <th style={styles.th}>Type</th>
                  <th style={styles.th}>Package</th>
                  {!isMobile && <th style={styles.th}>Strength</th>}
                  <th style={styles.th}>Buy Price</th>
                  <th style={styles.th}>MRP</th>
                  <th style={styles.th}>Sell Price</th>
                  <th style={styles.th}>Qty (Synced)</th>
                  {!isMobile && <th style={styles.th}>Attachment</th>}
                  <th style={styles.th}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {supplierItems.length === 0 ? (
                  <tr>
                    <td colSpan={isMobile ? 8 : 10} style={styles.emptyState}>
                      No items added yet. Click "Add Item" to add products.
                    </td>
                  </tr>
                ) : (
                  supplierItems.map(item => {
                    const packSize = resolvePackSize(item.type, item.pack_size || item.packSize || 1);
                    const packable = isPackableForm(item.type, packSize);
                    const itemPackMrp = parseFloat(item.pack_mrp ?? item.packMrp ?? 0) || 0;
                    const unitSell = parseFloat(item.sell_price || 0) > 0
                      ? parseFloat(item.sell_price)
                      : (itemPackMrp > 0 ? calcUnitPrice(itemPackMrp, packSize) : 0);
                    return (
                    <tr key={item.id}>
                      <td style={styles.td}>
                        <span style={{ fontWeight: '500', color: '#fff' }}>{item.name}</span>
                        {item.status === 'Pending' ? (
                          <span style={{ background: '#f59e0b', padding: '2px 6px', borderRadius: '12px', fontSize: '9px', marginLeft: '6px', color: '#000' }}>
                            Pending
                          </span>
                        ) : (
                          <span style={{ background: 'rgba(16, 185, 129, 0.2)', padding: '2px 6px', borderRadius: '12px', fontSize: '10px', marginLeft: '6px', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.4)' }}>
                            Synced
                          </span>
                        )}
                      </td>
                      <td style={styles.td}>
                        <span style={{ background: '#334155', padding: '2px 6px', borderRadius: '4px', fontSize: isMobile ? '10px' : '12px' }}>
                          {item.type || '—'}
                        </span>
                      </td>
                      <td style={styles.td}>
                        {packable ? (
                          <span style={{ background: 'rgba(37, 99, 235, 0.2)', color: '#60a5fa', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600' }}>
                            1×{packSize}&apos;s
                          </span>
                        ) : (
                          <span style={{ color: '#34d399', fontSize: '11px' }}>Unit (1)</span>
                        )}
                      </td>
                      {!isMobile && <td style={styles.td}>
                        <span style={{ fontFamily: 'monospace' }}>{item.model || '—'}</span>
                      </td>}
                      <td style={styles.td}>
                        <span style={{ fontWeight: '600', color: '#10b981' }}>
                          ₹{calcBuyWithGst(item.buy_price || 0, item.gst_rate || 0).toFixed(2)}
                        </span>
                        {Number(item.gst_rate || 0) > 0 && (
                          <div style={{ fontSize: '10px', color: '#38bdf8' }}>
                            Buy ₹{(item.buy_price || 0).toFixed(2)} + {item.gst_rate}% GST
                          </div>
                        )}
                      </td>
                      <td style={styles.td}>
                        <span style={{ fontWeight: '600', color: '#38bdf8' }}>
                          {itemPackMrp > 0 ? `₹${itemPackMrp.toFixed(2)}` : '—'}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <span style={{ fontWeight: '600', color: '#fbbf24' }}>
                          ₹{unitSell.toFixed(2)}
                        </span>
                        {packable && packSize > 1 && (
                          <div style={{ fontSize: '10px', color: '#94a3b8' }}>per unit</div>
                        )}
                      </td>
                      <td style={styles.td}>
                        <span style={{ ...styles.quantityBadge, minWidth: '32px', textAlign: 'center', backgroundColor: '#0f172a', border: '1px solid #334155', display: 'inline-block' }}>
                          {item.quantity || 0}
                        </span>
                        {packable && packSize > 1 && (
                          <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '2px' }}>
                            ({(item.quantity || 0) * packSize} pcs)
                          </div>
                        )}
                      </td>
                      {!isMobile && <td style={styles.td}>
                        {item.attachment ? (
                          <a
                            href={getAttachmentUrl(item.attachment)}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={styles.attachmentLink}
                            onClick={(e) => e.stopPropagation()}
                          >
                            📎 View
                          </a>
                        ) : (
                          <span style={{ color: '#6b7280', fontSize: '12px' }}>—</span>
                        )}
                      </td>}
                      <td style={styles.td}>
                        <div style={styles.actionButtons}>
                          <button
                            style={styles.viewButton}
                            onClick={() => openEditItemPopup(item)}
                            title="Edit Item & Quantity"
                          >
                            ✏️
                          </button>
                          <button
                            style={styles.deleteButton}
                            onClick={() => deleteItem(item.id)}
                            title="Delete Item"
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  // View Items Popup
  const renderViewItemsPopup = () => {
    if (!showViewItemsPopup || !viewingSupplier) return null;

    const supplierItems = items.filter(item => item.supplier_id === viewingSupplier.id);

    return (
      <div style={styles.overlay} onClick={closePopup}>
        <div style={{ ...styles.popup, width: isMobile ? "95%" : "900px" }} onClick={(e) => e.stopPropagation()}>
          <button
            style={styles.closeButton}
            onClick={closePopup}
          >
            ✕
          </button>

          <div style={styles.popupHeader}>
            <h2 style={styles.popupTitle}>Items for {viewingSupplier.company}</h2>
            <div style={styles.popupSubtitle}>
              Supplier: {viewingSupplier.name} | Total Items: {supplierItems.length} |
              Total Qty: {supplierItems.reduce((sum, item) => sum + (item.quantity || 0), 0)}
            </div>
          </div>

          {supplierItems.length > 0 ? (
            <div style={styles.tableContainer}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Item Name</th>
                    <th style={styles.th}>Type</th>
                    {!isMobile && <th style={styles.th}>Strength</th>}
                    <th style={styles.th}>Buy Price</th>
                    <th style={styles.th}>Qty</th>
                    {!isMobile && <th style={styles.th}>Attachment</th>}
                  </tr>
                </thead>
                <tbody>
                  {supplierItems.map(item => (
                    <tr key={item.id}>
                      <td style={styles.td}>
                        <span style={{ fontWeight: '500', color: '#fff' }}>{item.name}</span>
                        {item.status === 'Pending' && (
                          <span style={{ background: '#f59e0b', padding: '2px 6px', borderRadius: '12px', fontSize: '9px', marginLeft: '6px', color: '#000' }}>
                            Pending
                          </span>
                        )}
                      </td>
                      <td style={styles.td}>
                        <span style={{ background: '#334155', padding: '2px 6px', borderRadius: '4px', fontSize: isMobile ? '10px' : '12px' }}>
                          {item.type || '—'}
                        </span>
                      </td>
                      {!isMobile && <td style={styles.td}>
                        <span style={{ fontFamily: 'monospace' }}>{item.model}</span>
                      </td>}
                      <td style={styles.td}>
                        <span style={{ fontWeight: '600', color: '#10b981' }}>₹{item.buy_price?.toFixed(2)}</span>
                      </td>
                      <td style={styles.td}>
                        <span style={styles.quantityBadge}>{item.quantity || 0}</span>
                      </td>
                      {!isMobile && <td style={styles.td}>
                        {item.attachment ? (
                          <a
                            href={getAttachmentUrl(item.attachment)}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={styles.attachmentLink}
                          >
                            📎 View
                          </a>
                        ) : (
                          <span style={{ color: '#6b7280', fontSize: '12px' }}>—</span>
                        )}
                      </td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={styles.noData}>No items found for this supplier.</div>
          )}

          <div style={styles.popupButtonGroup}>
            <button
              onClick={closePopup}
              style={styles.submitButton}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Supplier Popup with Two Columns
  const renderSupplierPopup = () => {
    if (!showSupplierPopup) return null;

    return (
      <div style={styles.overlay} onClick={closePopup}>
        <div style={styles.popup} onClick={(e) => e.stopPropagation()}>
          <button
            style={styles.closeButton}
            onClick={closePopup}
          >
            ✕
          </button>

          <div style={styles.popupHeader}>
            <h2 style={styles.popupTitle}>{editingSupplierId ? 'Edit Supplier' : 'Add New Supplier'}</h2>
            <div style={styles.popupSubtitle}>
              {editingSupplierId ? 'Update the supplier and Drug Licence details below' : 'Fill in the supplier details below'}
            </div>
          </div>

          {supplierFormError && (
            <div style={{
              backgroundColor: "rgba(239, 68, 68, 0.15)",
              border: "1px solid #ef4444",
              color: "#fca5a5",
              padding: "10px 14px",
              borderRadius: "8px",
              marginBottom: "16px",
              fontSize: "13px",
              fontWeight: "500"
            }}>
              {supplierFormError}
            </div>
          )}

          <form onSubmit={saveSupplierAndNext}>
            <div style={styles.formGrid}>
              <div style={styles.formGroup}>
                <label style={styles.label}>Supplier Code</label>
                <input
                  type="text"
                  name="supplier_code"
                  value={currentSupplier.supplier_code}
                  onChange={handleSupplierChange}
                  placeholder="e.g., SUP-001"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Supplier Name</label>
                <input
                  type="text"
                  name="name"
                  value={currentSupplier.name}
                  onChange={handleSupplierChange}
                  placeholder="e.g., John Doe"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Company Name</label>
                <input
                  type="text"
                  name="company"
                  value={currentSupplier.company}
                  onChange={handleSupplierChange}
                  placeholder="e.g., ABC Corp"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>GSTIN</label>
                <input
                  type="text"
                  name="gstin"
                  value={currentSupplier.gstin}
                  onChange={handleSupplierChange}
                  placeholder="e.g., 33AAAAA0000A1Z5"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Drug Licence (DL) Number</label>
                <input
                  type="text"
                  name="dl_no"
                  value={currentSupplier.dl_no}
                  onChange={handleSupplierChange}
                  placeholder="e.g., TN/20B/12345"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Discount (%)</label>
                <input
                  type="number"
                  name="discount"
                  step="0.01"
                  min="0"
                  max="100"
                  value={currentSupplier.discount}
                  onChange={handleSupplierChange}
                  placeholder="e.g., 5"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Email</label>
                <input
                  type="email"
                  name="email"
                  value={currentSupplier.email}
                  onChange={handleSupplierChange}
                  placeholder="e.g., john@company.com"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Phone (10 Digits) *</label>
                <input
                  type="tel"
                  inputMode="numeric"
                  name="phone"
                  value={currentSupplier.phone}
                  onChange={handleSupplierChange}
                  maxLength={10}
                  pattern="[0-9]{10}"
                  title="Enter exactly 10 numeric digits"
                  placeholder="Enter 10-digit mobile number"
                  style={styles.input}
                  disabled={loading}
                  required
                />
                <div style={{
                  fontSize: '11px',
                  marginTop: '4px',
                  color: /^\d{10}$/.test(currentSupplier.phone || '') ? '#34d399' : '#94a3b8'
                }}>
                  {(currentSupplier.phone || '').length}/10 numeric digits
                </div>
              </div>

              <div style={{ ...styles.formGroup, ...styles.fullWidth }}>
                <label style={styles.label}>Address</label>
                <textarea
                  name="address"
                  value={currentSupplier.address}
                  onChange={handleSupplierChange}
                  placeholder="Enter complete address"
                  rows="2"
                  style={styles.textarea}
                  disabled={loading}
                />
              </div>
            </div>

            <div style={styles.popupButtonGroup}>
              <button
                type="button"
                onClick={closePopup}
                style={styles.cancelButton}
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="submit"
                style={styles.submitButton}
                disabled={loading}
              >
                {loading ? 'Saving...' : editingSupplierId ? 'Save Changes' : 'Next → Add Items'}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // Item Popup with Two Columns (Add or Edit)
  const renderItemPopup = () => {
    if (!showItemPopup) return null;

    const isEditing = editingItemId !== null;

    return (
      <div style={styles.overlay} onClick={closePopup}>
        <div style={styles.popup} onClick={(e) => e.stopPropagation()}>
          <button
            style={styles.closeButton}
            onClick={closePopup}
          >
            ✕
          </button>

          <div style={styles.popupHeader}>
            <h2 style={styles.popupTitle}>{isEditing ? 'Edit Supplier Item' : 'Add New Item'}</h2>
            <div style={styles.popupSubtitle}>
              {isEditing
                ? `Update item & stock quantity for ${selectedSupplier?.company} (auto-syncs with Medicine page)`
                : `Enter item details for ${selectedSupplier?.company} (automatically added to Medicine page)`}
            </div>
          </div>

          <datalist id="supplier-item-med-options">
            {existingProducts.map((p) => (
              <option
                key={p.id}
                value={p.name}
                label={`${p.model || ''} ${p.type || ''} | Stock: ${p.quantity || 0}`}
              />
            ))}
          </datalist>

          <form onSubmit={addItem}>
            <div style={styles.formGrid}>
              <div style={{ ...styles.formGroup, ...styles.fullWidth }}>
                <label style={styles.label}>Medicine Name *</label>
                <input
                  type="text"
                  name="name"
                  required
                  list="supplier-item-med-options"
                  value={currentItem.name}
                  onChange={handleItemChange}
                  placeholder="Enter medicine / product name"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Batch Number</label>
                <input
                  type="text"
                  name="batchNo"
                  value={currentItem.batchNo}
                  onChange={handleItemChange}
                  placeholder="e.g., AM12345"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Expiry Date (MM/YYYY)</label>
                <input
                  type="text"
                  name="expiryDate"
                  maxLength={7}
                  placeholder="MM/YYYY"
                  value={
                    /^\d{4}-\d{2}/.test(currentItem.expiryDate || '')
                      ? formatExpiryMonthYear(currentItem.expiryDate)
                      : (currentItem.expiryDate || '')
                  }
                  onChange={(e) =>
                    handleItemChange({
                      target: {
                        name: 'expiryDate',
                        value: sanitizeExpiryMonthYearInput(e.target.value),
                        type: 'text',
                      },
                    })
                  }
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Strength / Dose</label>
                <input
                  type="text"
                  name="model"
                  value={currentItem.model}
                  onChange={handleItemChange}
                  placeholder="e.g., 500mg"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Medicine Form</label>
                <select
                  name="type"
                  value={currentItem.type}
                  onChange={handleItemChange}
                  style={styles.input}
                  disabled={loading}
                >
                  <option value="">Select Form</option>
                  {MEDICINE_FORMS.map(form => (
                    <option key={form} value={form}>{form}</option>
                  ))}
                  {currentItem.type && !MEDICINE_FORMS.includes(currentItem.type) && (
                    <option value={currentItem.type}>{currentItem.type}</option>
                  )}
                </select>
              </div>

              {isPackableForm(currentItem.type, currentItem.packSize) ? (
                <div style={{ ...styles.formGroup, ...styles.fullWidth, backgroundColor: '#0f172a', border: '1px solid #1d4ed8', borderRadius: '8px', padding: '12px' }}>
                  <div style={{ fontSize: '12px', fontWeight: '600', color: '#60a5fa', marginBottom: '10px' }}>
                    📦 Package Configuration ({currentItem.quantity ?? 0} × {currentItem.packSize ?? 1}&apos;s = {(parseInt(currentItem.quantity, 10) || 0) * resolvePackSize(currentItem.type, currentItem.packSize)} total units)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={styles.label}>Units per Package (n per strip/pack) *</label>
                      <input
                        type="number"
                        name="packSize"
                        min="0"
                        step="1"
                        value={currentItem.packSize ?? ""}
                        onChange={handleItemChange}
                        placeholder="e.g., 10"
                        style={styles.input}
                        disabled={loading}
                      />
                    </div>
                    <div>
                      <label style={styles.label}>Quantity (No. of Packs) *</label>
                      <input
                        type="number"
                        name="quantity"
                        required
                        min="0"
                        step="1"
                        value={currentItem.quantity ?? ""}
                        onChange={handleItemChange}
                        placeholder="e.g., 1"
                        style={styles.input}
                        disabled={loading}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ ...styles.formGroup, ...styles.fullWidth }}>
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={styles.label}>Packaging</label>
                      <div style={{ ...styles.input, color: '#34d399', backgroundColor: '#0f172a' }}>
                        {currentItem.type ? `Unit (${currentItem.type} - no pack split)` : 'Single Unit (1)'}
                      </div>
                    </div>
                    <div>
                      <label style={styles.label}>Quantity *</label>
                      <input
                        type="number"
                        name="quantity"
                        required
                        min="0"
                        step="1"
                        value={currentItem.quantity ?? ""}
                        onChange={handleItemChange}
                        placeholder="0"
                        style={styles.input}
                        disabled={loading}
                      />
                    </div>
                  </div>
                </div>
              )}

              <div style={styles.formGroup}>
                <label style={styles.label}>Manufacturer</label>
                <input
                  type="text"
                  name="manufacturer"
                  value={currentItem.manufacturer || ''}
                  onChange={handleItemChange}
                  placeholder="e.g., Cipla"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>HSN Code</label>
                <input
                  type="text"
                  name="hsnCode"
                  value={currentItem.hsnCode || ''}
                  onChange={handleItemChange}
                  placeholder="e.g., 3004"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={{ ...styles.formGroup, ...styles.fullWidth }}>
                <label style={{ ...styles.label, display: 'flex', alignItems: 'center', cursor: 'pointer', textTransform: 'none' }}>
                  <input
                    type="checkbox"
                    name="isPrescriptionRequired"
                    checked={Boolean(currentItem.isPrescriptionRequired)}
                    onChange={handleItemChange}
                    style={{ marginRight: '8px', width: '18px', height: '18px' }}
                    disabled={loading}
                  />
                  Requires Prescription (Schedule H/H1)
                </label>
              </div>

              <div style={{ ...styles.formGroup, ...styles.fullWidth }}>
                <label style={styles.label}>Composition / Generic Name</label>
                <textarea
                  name="composition"
                  value={currentItem.composition || ''}
                  onChange={handleItemChange}
                  placeholder="e.g., Paracetamol 500mg"
                  rows="2"
                  style={styles.textarea}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>
                  {isPackableForm(currentItem.type, currentItem.packSize)
                    ? `Buy Price (₹ for ${currentItem.packSize || 1}'s pack)`
                    : 'Buy Price (₹)'}
                </label>
                <input
                  type="number"
                  name="buyPrice"
                  value={currentItem.buyPrice ?? ""}
                  onChange={handleItemChange}
                  placeholder="0.00 (supplier rate)"
                  min="0"
                  step="0.01"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>GST (%) — added to Buy Price</label>
                <select
                  name="gstRate"
                  value={Number(currentItem.gstRate || 0)}
                  onChange={handleItemChange}
                  style={styles.input}
                  disabled={loading}
                >
                  {GST_RATES.map(g => (
                    <option key={g.value} value={g.value}>{g.label}</option>
                  ))}
                </select>
                {parseFloat(currentItem.buyPrice) > 0 && (
                  <div style={{ fontSize: '11px', color: '#38bdf8', marginTop: '4px' }}>
                    Buy + GST: ₹{calcBuyWithGst(currentItem.buyPrice, currentItem.gstRate).toFixed(2)}
                  </div>
                )}
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>
                  {isPackableForm(currentItem.type, currentItem.packSize)
                    ? `MRP (₹ for ${currentItem.packSize || 1}'s pack)`
                    : 'MRP (₹)'}
                </label>
                <input
                  type="number"
                  name="packMrp"
                  value={currentItem.packMrp ?? ""}
                  onChange={handleItemChange}
                  placeholder="0.00 (printed on package)"
                  min="0"
                  step="0.01"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>
                  {isPackableForm(currentItem.type, currentItem.packSize)
                    ? 'Sell Price (₹ per Tablet / Unit)'
                    : 'Sell Price (₹ per Unit)'}
                </label>
                <input
                  type="number"
                  name="sellPrice"
                  value={currentItem.sellPrice ?? ""}
                  onChange={handleItemChange}
                  placeholder="Auto from MRP ÷ Pack size"
                  min="0"
                  step="0.01"
                  style={styles.input}
                  disabled={loading}
                />
                {isPackableForm(currentItem.type, currentItem.packSize) && parseFloat(currentItem.packMrp) > 0 && (
                  <div style={{ fontSize: '11px', color: '#10b981', marginTop: '4px' }}>
                    Auto from MRP ÷ {currentItem.packSize || 1}: ₹{calcUnitPrice(currentItem.packMrp, currentItem.packSize).toFixed(2)} / unit
                  </div>
                )}
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Amount (₹)</label>
                <div style={{ ...styles.input, color: '#10b981', fontWeight: '600', backgroundColor: '#0f172a' }}>
                  ₹{(
                    (parseFloat(currentItem.sellPrice) || calcUnitPrice(currentItem.packMrp || 0, resolvePackSize(currentItem.type, currentItem.packSize))) *
                    ((parseInt(currentItem.quantity, 10) || 0) * resolvePackSize(currentItem.type, currentItem.packSize))
                  ).toFixed(2)}
                </div>
              </div>

              <div style={{ ...styles.formGroup, ...styles.fullWidth }}>
                <label style={styles.label}>Attachment (File)</label>
                <input
                  type="file"
                  onChange={handleFileSelect}
                  style={styles.fileInput}
                  disabled={loading || uploadingFile}
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.txt"
                />
                {selectedFile && (
                  <div style={styles.fileInfo}>
                    {filePreview ? (
                      <img src={filePreview} alt="Preview" style={styles.filePreview} />
                    ) : (
                      <span style={{ fontSize: '20px' }}>📄</span>
                    )}
                    <div>
                      <div style={styles.fileName}>{selectedFile.name}</div>
                      <div style={{ color: '#94a3b8', fontSize: '11px', marginTop: '4px' }}>
                        {(selectedFile.size / 1024).toFixed(2)} KB
                      </div>
                    </div>
                  </div>
                )}
                {uploadingFile && (
                  <div style={{ marginTop: '10px', color: '#2563eb', fontSize: '12px' }}>
                    Uploading file...
                  </div>
                )}
              </div>
            </div>

            <div style={styles.popupButtonGroup}>
              <button
                type="button"
                onClick={closePopup}
                style={styles.cancelButton}
                disabled={loading}
              >
                Cancel
              </button>
              <button
                type="submit"
                style={styles.submitButton}
                disabled={loading || uploadingFile}
              >
                {uploadingFile ? 'Uploading...' : (loading ? 'Saving...' : (isEditing ? 'Save & Sync Stock' : 'Add Item & Sync'))}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // Add Supplier Invoice Popup
  const renderInvoicePopup = () => {
    if (!showInvoicePopup || !selectedSupplier) return null;

    return (
      <div style={styles.overlay} onClick={() => setShowInvoicePopup(false)}>
        <div
          style={{
            ...styles.popup,
            width: isMobile ? "98%" : "1320px",
            maxWidth: "98%",
            maxHeight: "92vh",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            style={styles.closeButton}
            onClick={() => setShowInvoicePopup(false)}
          >
            ✕
          </button>

          <div style={styles.popupHeader}>
            <h2 style={styles.popupTitle}>Add Supplier Invoice</h2>
            <div style={styles.popupSubtitle}>
              Supplier: <strong style={{ color: "#38bdf8" }}>{selectedSupplier.company}</strong> ({selectedSupplier.name})
              {selectedSupplier.supplier_code && ` | Code: ${selectedSupplier.supplier_code}`}
              {selectedSupplier.gstin && ` | GSTIN: ${selectedSupplier.gstin}`}
            </div>
          </div>

          <form onSubmit={saveInvoiceAndSync} noValidate>
            {/* Invoice Top Details */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile ? "1fr" : "repeat(4, 1fr)",
                gap: "12px",
                backgroundColor: "#0f172a",
                padding: "16px",
                borderRadius: "10px",
                marginBottom: "16px",
                border: "1px solid #334155",
              }}
            >
              <div>
                <label style={styles.label}>Series</label>
                <input
                  ref={setInvoiceFieldRef('series')}
                  type="text"
                  placeholder="e.g., A, B, GST, RET"
                  value={currentInvoice.series}
                  onChange={(e) =>
                    setCurrentInvoice((prev) => ({
                      ...prev,
                      series: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => handleInvoiceEnterMove(e, 'invoice_no')}
                  style={styles.input}
                />
              </div>

              <div>
                <label style={styles.label}>Invoice No. *</label>
                <input
                  ref={setInvoiceFieldRef('invoice_no')}
                  type="text"
                  required
                  placeholder="e.g., INV-2024-001"
                  value={currentInvoice.invoice_no}
                  onChange={(e) =>
                    setCurrentInvoice((prev) => ({
                      ...prev,
                      invoice_no: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => handleInvoiceEnterMove(e, 'invoice_date')}
                  style={styles.input}
                />
              </div>

              <div>
                <label style={styles.label}>Invoice Date *</label>
                <input
                  ref={setInvoiceFieldRef('invoice_date')}
                  type="date"
                  required
                  value={currentInvoice.invoice_date}
                  onChange={(e) =>
                    setCurrentInvoice((prev) => ({
                      ...prev,
                      invoice_date: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => handleInvoiceEnterMove(e, 'notes')}
                  style={styles.input}
                />
              </div>

              <div>
                <label style={styles.label}>Remarks / Notes</label>
                <input
                  ref={setInvoiceFieldRef('notes')}
                  type="text"
                  placeholder="Optional notes"
                  value={currentInvoice.notes}
                  onChange={(e) =>
                    setCurrentInvoice((prev) => ({
                      ...prev,
                      notes: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => handleInvoiceEnterMove(e, 'row-0-product_name')}
                  style={styles.input}
                />
              </div>
            </div>

            {/* Sync Notification Banner */}
            <div
              style={{
                backgroundColor: "rgba(14, 165, 233, 0.12)",
                border: "1px solid #0284c7",
                borderRadius: "8px",
                padding: "10px 14px",
                marginBottom: "16px",
                fontSize: "12px",
                color: "#38bdf8",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <span>⚡</span>
              <span>
                <strong>Inventory Stock Auto-Sync:</strong> Adding this invoice will automatically synchronize all medicine items below with the Pharmacy Inventory stock (updating Quantity, Buy Price, Sales Price, Batch No, Expiry Date, and HSN Code). Press <strong>Enter</strong> to select and move to the next field.
              </span>
            </div>

            {/* Medicines List Table */}
            <div style={{ marginBottom: "16px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "8px",
                }}
              >
                <h3
                  style={{
                    color: "#fff",
                    fontSize: "15px",
                    margin: 0,
                    fontWeight: "600",
                  }}
                >
                  Medicine Items List ({currentInvoice.items.length})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = currentInvoice.items.length;
                    pendingInvoiceFocusRef.current = `row-${nextIdx}-product_name`;
                    addInvoiceItemRow();
                  }}
                  style={{
                    backgroundColor: "#2563eb",
                    color: "#fff",
                    border: "none",
                    borderRadius: "6px",
                    padding: "6px 12px",
                    fontSize: "12px",
                    fontWeight: "600",
                    cursor: "pointer",
                  }}
                >
                  + Add Medicine Row
                </button>
              </div>

              <div
                style={{
                  overflowX: "auto",
                  border: "1px solid #334155",
                  borderRadius: "8px",
                  backgroundColor: "#0f172a",
                  minHeight: activeInvMedRow !== null ? "260px" : "auto",
                }}
              >
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "1420px", tableLayout: "fixed" }}>
                  <thead>
                    <tr style={{ backgroundColor: "#1e293b" }}>
                      <th style={{ ...styles.th, width: "14%", padding: "12px 8px" }}>Medicine Name *</th>
                      <th style={{ ...styles.th, width: "8%", padding: "12px 6px" }}>Form</th>
                      <th style={{ ...styles.th, width: "6%", padding: "12px 6px" }}>Pack</th>
                      <th style={{ ...styles.th, width: "6%", padding: "12px 6px" }}>Qty *</th>
                      <th style={{ ...styles.th, width: "5%", padding: "12px 6px" }}>Free</th>
                      <th style={{ ...styles.th, width: "8%", padding: "12px 6px" }}>Batch No</th>
                      <th style={{ ...styles.th, width: "9%", padding: "12px 6px" }}>Expiry</th>
                      <th style={{ ...styles.th, width: "6%", padding: "12px 6px" }}>HSN</th>
                      <th style={{ ...styles.th, width: "9%", padding: "12px 6px" }}>Buy Price (₹) *</th>
                      <th style={{ ...styles.th, width: "6%", padding: "12px 6px" }}>GST %</th>
                      <th style={{ ...styles.th, width: "8%", padding: "12px 6px" }}>MRP (₹)</th>
                      <th style={{ ...styles.th, width: "8%", padding: "12px 6px" }}>Sell Price (₹)</th>
                      <th style={{ ...styles.th, width: "7%", padding: "12px 6px" }}>Total (₹)</th>
                      <th style={{ ...styles.th, width: "40px", padding: "12px 4px", textAlign: "center" }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentInvoice.items.map((item, index) => {
                      const {
                        packable,
                        packCount,
                        qtyVal,
                        packMrp,
                        buyWithGst,
                        rowTotal,
                        autoUnitSell,
                        totalPcs,
                      } = getInvoiceRowMetrics(item);

                      const invCellStyle = { padding: "8px 6px", verticalAlign: "top" };
                      const invInputStyle = {
                        ...styles.input,
                        padding: "8px 8px",
                        height: "38px",
                        boxSizing: "border-box",
                      };
                      const rowSuggestions = activeInvMedRow === index
                        ? getInvoiceMedSuggestions(item.product_name)
                        : [];

                      return (
                        <tr key={index} style={{ borderBottom: "1px solid #1e293b" }}>
                          <td style={{ ...invCellStyle, position: "relative" }}>
                            <input
                              ref={setInvoiceFieldRef(`row-${index}-product_name`)}
                              type="text"
                              autoComplete="off"
                              placeholder={index > 0 ? "Medicine or Enter to finish" : "Type medicine..."}
                              value={item.product_name}
                              onChange={(e) => {
                                handleInvoiceItemChange(index, "product_name", e.target.value);
                                setActiveInvMedRow(index);
                                setActiveInvMedIndex(0);
                              }}
                              onFocus={() => {
                                if ((item.product_name || "").trim()) {
                                  setActiveInvMedRow(index);
                                }
                              }}
                              onBlur={() => {
                                setTimeout(() => {
                                  setActiveInvMedRow((prev) => (prev === index ? null : prev));
                                }, 150);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'ArrowDown' && rowSuggestions.length > 0) {
                                  e.preventDefault();
                                  setActiveInvMedRow(index);
                                  setActiveInvMedIndex((prev) => (prev + 1) % rowSuggestions.length);
                                } else if (e.key === 'ArrowUp' && rowSuggestions.length > 0) {
                                  e.preventDefault();
                                  setActiveInvMedRow(index);
                                  setActiveInvMedIndex((prev) => (prev - 1 + rowSuggestions.length) % rowSuggestions.length);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setActiveInvMedRow(null);
                                } else if (e.key === 'Enter') {
                                  e.preventDefault();
                                  if (activeInvMedRow === index && rowSuggestions.length > 0) {
                                    const chosen = rowSuggestions[activeInvMedIndex] || rowSuggestions[0];
                                    selectInvoiceMedicineProduct(index, chosen);
                                  } else if (!(item.product_name || '').trim() && index > 0) {
                                    setActiveInvMedRow(null);
                                    if (index === currentInvoice.items.length - 1) {
                                      setCurrentInvoice((prev) => ({
                                        ...prev,
                                        items: prev.items.filter((_, idx) => idx !== index),
                                      }));
                                    }
                                    focusInvoiceField('discount_percent');
                                  } else {
                                    setActiveInvMedRow(null);
                                    focusInvoiceField(`row-${index}-product_type`);
                                  }
                                }
                              }}
                              style={invInputStyle}
                            />
                            {activeInvMedRow === index && rowSuggestions.length > 0 && (
                              <div
                                style={{
                                  position: "absolute",
                                  top: "48px",
                                  left: "6px",
                                  minWidth: "280px",
                                  maxWidth: "360px",
                                  maxHeight: "200px",
                                  overflowY: "auto",
                                  backgroundColor: "#1e293b",
                                  border: "1px solid #38bdf8",
                                  borderRadius: "6px",
                                  boxShadow: "0 10px 25px rgba(0, 0, 0, 0.5)",
                                  zIndex: 2000,
                                }}
                              >
                                {rowSuggestions.map((med, sIdx) => {
                                  const isHighlighted = sIdx === activeInvMedIndex;
                                  return (
                                    <div
                                      key={med.id}
                                      onMouseDown={(e) => {
                                        e.preventDefault();
                                        selectInvoiceMedicineProduct(index, med);
                                      }}
                                      onMouseEnter={() => setActiveInvMedIndex(sIdx)}
                                      style={{
                                        padding: "8px 10px",
                                        cursor: "pointer",
                                        borderBottom: "1px solid #334155",
                                        backgroundColor: isHighlighted ? "#0f172a" : "#1e293b",
                                        borderLeft: isHighlighted ? "3px solid #38bdf8" : "3px solid transparent",
                                      }}
                                    >
                                      <div style={{ fontSize: "12px", fontWeight: "600", color: "#f8fafc" }}>
                                        {med.name} {med.model ? `(${med.model})` : ""}
                                      </div>
                                      <div style={{ fontSize: "10px", color: "#94a3b8", marginTop: "2px" }}>
                                        Batch: {med.batchNo || "N/A"} | Buy: ₹{med.buyPrice || 0} | Sell: ₹{med.sellPrice || med.mrp || 0}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                          <td style={invCellStyle}>
                            <select
                              ref={setInvoiceFieldRef(`row-${index}-product_type`)}
                              value={item.product_type || ""}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "product_type", e.target.value)
                              }
                              onKeyDown={(e) =>
                                handleInvoiceEnterMove(
                                  e,
                                  packable ? `row-${index}-pack_count` : `row-${index}-quantity`
                                )
                              }
                              style={invInputStyle}
                            >
                              <option value="">Form</option>
                              {MEDICINE_FORMS.map((form) => (
                                <option key={form} value={form}>{form}</option>
                              ))}
                              {item.product_type && !MEDICINE_FORMS.includes(item.product_type) && (
                                <option value={item.product_type}>{item.product_type}</option>
                              )}
                            </select>
                          </td>
                          <td style={invCellStyle}>
                            {packable ? (
                              <div>
                                <input
                                  ref={setInvoiceFieldRef(`row-${index}-pack_count`)}
                                  type="number"
                                  min="0"
                                  step="1"
                                  placeholder="0"
                                  value={item.pack_count ?? ""}
                                  onChange={(e) =>
                                    handleInvoiceItemChange(index, "pack_count", e.target.value)
                                  }
                                  onKeyDown={(e) => handleInvoiceEnterMove(e, `row-${index}-quantity`)}
                                  title="Number of packs/strips"
                                  style={invInputStyle}
                                />
                                <div style={{ fontSize: "10px", color: "#60a5fa", marginTop: "3px", whiteSpace: "nowrap" }}>
                                  {packCount}×{qtyVal}&apos;s
                                </div>
                              </div>
                            ) : (
                              <div style={{ height: "38px", display: "flex", alignItems: "center", fontSize: "11px", color: "#34d399", whiteSpace: "nowrap" }}>
                                Unit (1)
                              </div>
                            )}
                          </td>
                          <td style={invCellStyle}>
                            <input
                              ref={setInvoiceFieldRef(`row-${index}-quantity`)}
                              type="number"
                              required
                              min="0"
                              step="1"
                              placeholder="0"
                              value={item.quantity ?? ""}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "quantity", e.target.value)
                              }
                              onKeyDown={(e) => handleInvoiceEnterMove(e, `row-${index}-free_quantity`)}
                              title={packable ? "Tablets/units per pack" : "Quantity"}
                              style={invInputStyle}
                            />
                            {packable && (
                              <div style={{ fontSize: "10px", color: "#38bdf8", marginTop: "3px", whiteSpace: "nowrap" }}>
                                = {totalPcs} pcs
                              </div>
                            )}
                          </td>
                          <td style={invCellStyle}>
                            <input
                              ref={setInvoiceFieldRef(`row-${index}-free_quantity`)}
                              type="number"
                              min="0"
                              step="1"
                              placeholder="0"
                              value={item.free_quantity ?? ""}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "free_quantity", e.target.value)
                              }
                              onKeyDown={(e) => handleInvoiceEnterMove(e, `row-${index}-batch_no`)}
                              style={invInputStyle}
                            />
                          </td>
                          <td style={invCellStyle}>
                            <input
                              ref={setInvoiceFieldRef(`row-${index}-batch_no`)}
                              type="text"
                              placeholder="Batch"
                              value={item.batch_no}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "batch_no", e.target.value)
                              }
                              onKeyDown={(e) => handleInvoiceEnterMove(e, `row-${index}-expiry_date`)}
                              style={invInputStyle}
                            />
                          </td>
                          <td style={invCellStyle}>
                            <input
                              ref={setInvoiceFieldRef(`row-${index}-expiry_date`)}
                              type="text"
                              maxLength={7}
                              placeholder="MM/YYYY"
                              value={
                                /^\d{4}-\d{2}/.test(item.expiry_date || '')
                                  ? formatExpiryMonthYear(item.expiry_date)
                                  : (item.expiry_date || '')
                              }
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "expiry_date", sanitizeExpiryMonthYearInput(e.target.value))
                              }
                              onKeyDown={(e) => handleInvoiceEnterMove(e, `row-${index}-hsn_code`)}
                              title="Expiry in MM/YYYY format"
                              style={invInputStyle}
                            />
                          </td>
                          <td style={invCellStyle}>
                            <input
                              ref={setInvoiceFieldRef(`row-${index}-hsn_code`)}
                              type="text"
                              placeholder="HSN"
                              value={item.hsn_code}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "hsn_code", e.target.value)
                              }
                              onKeyDown={(e) => handleInvoiceEnterMove(e, `row-${index}-purchase_price`)}
                              style={invInputStyle}
                            />
                          </td>
                          <td style={invCellStyle}>
                            <input
                              ref={setInvoiceFieldRef(`row-${index}-purchase_price`)}
                              type="number"
                              required
                              min="0"
                              step="0.01"
                              placeholder="0.00"
                              value={item.purchase_price ?? ""}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "purchase_price", e.target.value)
                              }
                              onKeyDown={(e) => handleInvoiceEnterMove(e, `row-${index}-gst_rate`)}
                              style={invInputStyle}
                            />
                            {Number(item.gst_rate || 0) > 0 && (
                              <div style={{ fontSize: "10px", color: "#38bdf8", marginTop: "3px", whiteSpace: "nowrap" }}>
                                +GST: ₹{buyWithGst.toFixed(2)}
                              </div>
                            )}
                          </td>
                          <td style={invCellStyle}>
                            <select
                              ref={setInvoiceFieldRef(`row-${index}-gst_rate`)}
                              value={Number(item.gst_rate || 0)}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "gst_rate", e.target.value)
                              }
                              onKeyDown={(e) => handleInvoiceEnterMove(e, `row-${index}-pack_mrp`)}
                              style={invInputStyle}
                            >
                              {GST_RATES.map((g) => (
                                <option key={g.value} value={g.value}>{g.value}%</option>
                              ))}
                            </select>
                          </td>
                          <td style={invCellStyle}>
                            <input
                              ref={setInvoiceFieldRef(`row-${index}-pack_mrp`)}
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0.00"
                              value={item.pack_mrp ?? ""}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "pack_mrp", e.target.value)
                              }
                              onKeyDown={(e) => handleInvoiceEnterMove(e, `row-${index}-sales_price`)}
                              title="Printed MRP per pack/unit"
                              style={invInputStyle}
                            />
                          </td>
                          <td style={invCellStyle}>
                            <input
                              ref={setInvoiceFieldRef(`row-${index}-sales_price`)}
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0.00"
                              value={item.sales_price ?? ""}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "sales_price", e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  if (index + 1 < currentInvoice.items.length) {
                                    focusInvoiceField(`row-${index + 1}-product_name`);
                                  } else if ((item.product_name || '').trim()) {
                                    pendingInvoiceFocusRef.current = `row-${index + 1}-product_name`;
                                    addInvoiceItemRow();
                                  } else {
                                    focusInvoiceField('discount_percent');
                                  }
                                }
                              }}
                              style={invInputStyle}
                            />
                            {packable && packMrp > 0 && qtyVal > 0 && (
                              <div style={{ fontSize: "10px", color: "#10b981", marginTop: "3px", whiteSpace: "nowrap" }}>
                                1 pc: ₹{autoUnitSell.toFixed(2)}
                              </div>
                            )}
                          </td>
                          <td style={invCellStyle}>
                            <div style={{ height: "38px", display: "flex", alignItems: "center", fontWeight: "600", color: "#10b981", whiteSpace: "nowrap" }}>
                              ₹{rowTotal.toFixed(2)}
                            </div>
                          </td>
                          <td style={{ ...invCellStyle, textAlign: "center" }}>
                            <button
                              type="button"
                              onClick={() => removeInvoiceItemRow(index)}
                              style={{
                                height: "38px",
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                background: "none",
                                border: "none",
                                color: "#ef4444",
                                cursor: "pointer",
                                fontSize: "16px",
                              }}
                              title="Remove item"
                            >
                              ✕
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Financial Summary & Adjustments */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile ? "1fr" : "repeat(5, minmax(0, 1fr))",
                gap: "12px",
                backgroundColor: "#0f172a",
                padding: "16px",
                borderRadius: "10px",
                border: "1px solid #334155",
                alignItems: "start",
              }}
            >
              <div>
                <label style={styles.label}>Subtotal (incl. GST)</label>
                <div style={{ height: "42px", display: "flex", alignItems: "center", fontSize: "18px", fontWeight: "700", color: "#fff" }}>
                  ₹{calculateInvoiceSubtotal().toFixed(2)}
                </div>
                <div style={{ fontSize: "11px", color: "#38bdf8", marginTop: "4px" }}>
                  GST Added: +₹{calculateInvoiceTotalGst().toFixed(2)}
                </div>
              </div>

              <div>
                <label style={styles.label}>Discount (%)</label>
                <input
                  ref={setInvoiceFieldRef('discount_percent')}
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={currentInvoice.discount_percent}
                  onChange={(e) =>
                    setCurrentInvoice((prev) => ({
                      ...prev,
                      discount_percent: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => handleInvoiceEnterMove(e, 'other_crdt')}
                  style={{ ...styles.input, height: "42px", boxSizing: "border-box" }}
                />
                <div style={{ fontSize: "11px", color: "#f59e0b", marginTop: "4px" }}>
                  -₹{calculateInvoiceDiscountAmount().toFixed(2)}
                </div>
              </div>

              <div>
                <label style={styles.label}>Other Cr/Dt (₹)</label>
                <input
                  ref={setInvoiceFieldRef('other_crdt')}
                  type="number"
                  step="0.01"
                  placeholder="+ / - amount"
                  value={currentInvoice.other_crdt}
                  onChange={(e) =>
                    setCurrentInvoice((prev) => ({
                      ...prev,
                      other_crdt: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => handleInvoiceEnterMove(e, 'coin_adj')}
                  style={{ ...styles.input, height: "42px", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={styles.label}>Coin Adj. (₹)</label>
                <input
                  ref={setInvoiceFieldRef('coin_adj')}
                  type="number"
                  step="0.01"
                  placeholder="Round off"
                  value={currentInvoice.coin_adj}
                  onChange={(e) =>
                    setCurrentInvoice((prev) => ({
                      ...prev,
                      coin_adj: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => handleInvoiceEnterMove(e, 'submit_btn')}
                  style={{ ...styles.input, height: "42px", boxSizing: "border-box" }}
                />
              </div>

              <div
                style={{
                  backgroundColor: "#1e293b",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid #10b981",
                  textAlign: "center",
                  alignSelf: "stretch",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                }}
              >
                <div style={{ color: "#94a3b8", fontSize: "11px", textTransform: "uppercase", fontWeight: "600" }}>
                  Net Total
                </div>
                <div style={{ fontSize: "20px", fontWeight: "700", color: "#10b981" }}>
                  ₹{calculateInvoiceTotal().toFixed(2)}
                </div>
              </div>
            </div>

            <div style={styles.popupButtonGroup}>
              <button
                type="button"
                onClick={() => setShowInvoicePopup(false)}
                style={styles.cancelButton}
                disabled={savingInvoice}
              >
                Cancel
              </button>
              <button
                ref={setInvoiceFieldRef('submit_btn')}
                type="submit"
                style={{ ...styles.submitButton, backgroundColor: "#0284c7" }}
                disabled={savingInvoice}
              >
                {savingInvoice ? "Saving & Syncing..." : "Save Invoice & Sync Stock"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // View Supplier Invoice Popup with A4 Print Preview
  const renderViewInvoicePopup = () => {
    if (!showViewInvoicePopup || !selectedInvoice) return null;

    const info = resolveInvoiceSupplierDetails(selectedInvoice);
    const summary = getInvoiceComputedSummary(selectedInvoice);
    const formatSigned = (val) => {
      const num = Number(val || 0);
      return num >= 0 ? `+₹${num.toFixed(2)}` : `-₹${Math.abs(num).toFixed(2)}`;
    };

    return (
      <div style={styles.overlay} onClick={() => setShowViewInvoicePopup(false)}>
        <div
          style={{
            ...styles.popup,
            width: isMobile ? "98%" : "920px",
            maxWidth: "98%",
            maxHeight: "92vh",
            padding: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Sticky Action Header */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: isMobile ? "14px 16px" : "16px 24px",
              borderBottom: "1px solid #334155",
              backgroundColor: "#0f172a",
              gap: "12px",
              flexWrap: "wrap",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: isMobile ? "16px" : "18px", fontWeight: 700, color: "#fff" }}>
                Invoice Print Preview — #{selectedInvoice.invoice_no}
              </h2>
              <div style={{ fontSize: "12px", color: "#94a3b8", marginTop: "2px" }}>
                A4 Formatted Preview • Verify details before printing
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <button
                type="button"
                onClick={() => printSupplierInvoice(selectedInvoice)}
                style={{
                  ...styles.submitButton,
                  backgroundColor: "#0284c7",
                  padding: "9px 18px",
                  width: "auto",
                  boxShadow: "0 4px 12px rgba(2, 132, 199, 0.35)",
                }}
              >
                🖨️ Print A4 Invoice
              </button>
              <button
                type="button"
                onClick={() => setShowViewInvoicePopup(false)}
                style={{ ...styles.cancelButton, padding: "9px 16px", width: "auto" }}
              >
                Close
              </button>
            </div>
          </div>

          {/* Scrollable A4 Paper Preview */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: isMobile ? "12px" : "24px",
              backgroundColor: "#0b1120",
            }}
          >
            <div
              style={{
                maxWidth: "794px",
                margin: "0 auto",
                backgroundColor: "#ffffff",
                color: "#0f172a",
                borderRadius: "8px",
                padding: isMobile ? "16px" : "28px 32px",
                boxShadow: "0 18px 40px rgba(0, 0, 0, 0.45)",
                fontFamily: "'Segoe UI', Arial, sans-serif",
              }}
            >
              {/* Store & Invoice Header */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  borderBottom: "2px solid #0f172a",
                  paddingBottom: "12px",
                  marginBottom: "14px",
                  flexWrap: "wrap",
                  gap: "12px",
                }}
              >
                <div>
                  <div style={{ fontSize: "20px", fontWeight: 800, color: "#0f172a", letterSpacing: "0.4px" }}>
                    BAIRAVA MEDICALS
                  </div>
                  <div style={{ fontSize: "11px", color: "#475569", marginTop: "3px" }}>
                    No. 175/1 (32/1), Melpatti Ponnappan Salai, Perambur, Chennai - 600011
                  </div>
                  <div style={{ fontSize: "11px", color: "#475569", marginTop: "2px" }}>
                    Phone: {STORE_PHONE} | Purchase Stock &amp; Supplier Invoice Record
                  </div>
                </div>
                <div style={{ textAlign: isMobile ? "left" : "right" }}>
                  <span
                    style={{
                      display: "inline-block",
                      backgroundColor: "#0f172a",
                      color: "#ffffff",
                      fontSize: "11px",
                      fontWeight: 700,
                      letterSpacing: "0.8px",
                      padding: "4px 10px",
                      borderRadius: "4px",
                      textTransform: "uppercase",
                    }}
                  >
                    Supplier Invoice
                  </span>
                  <div style={{ fontSize: "15px", fontWeight: 700, color: "#0369a1", marginTop: "6px" }}>
                    #{selectedInvoice.invoice_no}
                  </div>
                </div>
              </div>

              {/* Supplier & Invoice Info Cards */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isMobile ? "1fr" : "1.25fr 1fr",
                  gap: "12px",
                  marginBottom: "14px",
                }}
              >
                <div style={{ border: "1px solid #cbd5e1", borderRadius: "6px", padding: "10px 12px", backgroundColor: "#f8fafc" }}>
                  <div style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", color: "#334155", borderBottom: "1px solid #e2e8f0", paddingBottom: "4px", marginBottom: "6px" }}>
                    Supplier Information
                  </div>
                  <PreviewKV label="Supplier / Company" value={info.supplierName} />
                  {info.contactPerson && <PreviewKV label="Contact Person" value={info.contactPerson} />}
                  <PreviewKV label="Supplier Code" value={info.supplierCode || '—'} />
                  <PreviewKV label="GSTIN" value={info.gstin || '—'} />
                  <PreviewKV label="DL No." value={info.dlNo || '—'} />
                  <PreviewKV label="Phone" value={info.phone || '—'} />
                  {info.email && <PreviewKV label="Email" value={info.email} />}
                  {info.address && <PreviewKV label="Address" value={info.address} />}
                </div>

                <div style={{ border: "1px solid #cbd5e1", borderRadius: "6px", padding: "10px 12px", backgroundColor: "#f8fafc" }}>
                  <div style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", color: "#334155", borderBottom: "1px solid #e2e8f0", paddingBottom: "4px", marginBottom: "6px" }}>
                    Invoice Details
                  </div>
                  <PreviewKV label="Invoice Number" value={selectedInvoice.invoice_no || '—'} />
                  <PreviewKV label="Series" value={selectedInvoice.series || '—'} />
                  <PreviewKV label="Invoice Date" value={selectedInvoice.invoice_date || '—'} />
                  <PreviewKV label="Status" value={selectedInvoice.status || 'Received'} />
                  <PreviewKV
                    label="Items / Total Qty"
                    value={`${summary.rows.length} item(s) / ${summary.totalQty} (+${summary.totalFree} free)`}
                  />
                  <PreviewKV
                    label="Recorded On"
                    value={selectedInvoice.created_at ? new Date(selectedInvoice.created_at).toLocaleString('en-IN') : '—'}
                  />
                </div>
              </div>

              {/* Medicines Table */}
              <div style={{ overflowX: "auto", marginBottom: "14px" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11px" }}>
                  <thead>
                    <tr style={{ backgroundColor: "#0f172a", color: "#ffffff" }}>
                      <th style={{ padding: "7px 6px", border: "1px solid #0f172a", textAlign: "center" }}>#</th>
                      <th style={{ padding: "7px 6px", border: "1px solid #0f172a", textAlign: "left" }}>Medicine Name</th>
                      <th style={{ padding: "7px 6px", border: "1px solid #0f172a", textAlign: "center" }}>Batch No</th>
                      <th style={{ padding: "7px 6px", border: "1px solid #0f172a", textAlign: "center" }}>Expiry</th>
                      <th style={{ padding: "7px 6px", border: "1px solid #0f172a", textAlign: "center" }}>HSN</th>
                      <th style={{ padding: "7px 6px", border: "1px solid #0f172a", textAlign: "right" }}>Qty</th>
                      <th style={{ padding: "7px 6px", border: "1px solid #0f172a", textAlign: "right" }}>Free</th>
                      <th style={{ padding: "7px 6px", border: "1px solid #0f172a", textAlign: "right" }}>Buy Price (₹)</th>
                      <th style={{ padding: "7px 6px", border: "1px solid #0f172a", textAlign: "right" }}>MRP (₹)</th>
                      <th style={{ padding: "7px 6px", border: "1px solid #0f172a", textAlign: "right" }}>Sell (₹)</th>
                      <th style={{ padding: "7px 6px", border: "1px solid #0f172a", textAlign: "right" }}>Amount (₹)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.rows.length === 0 ? (
                      <tr>
                        <td colSpan={11} style={{ padding: "16px", textAlign: "center", color: "#64748b", border: "1px solid #cbd5e1" }}>
                          No medicine items recorded on this invoice.
                        </td>
                      </tr>
                    ) : (
                      summary.rows.map((r, i) => (
                        <tr key={r.index} style={{ backgroundColor: i % 2 === 1 ? "#f8fafc" : "#ffffff" }}>
                          <td style={{ padding: "6px", border: "1px solid #cbd5e1", textAlign: "center" }}>{r.index}</td>
                          <td style={{ padding: "6px", border: "1px solid #cbd5e1", fontWeight: 600 }}>
                            {r.productName}
                            {r.productType && (
                              <div style={{ fontSize: "10px", fontWeight: 400, color: "#475569" }}>
                                {r.productType}{r.packSize > 1 ? ` (1×${r.packSize}'s)` : ''}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: "6px", border: "1px solid #cbd5e1", textAlign: "center", fontFamily: "monospace" }}>{r.batchNo}</td>
                          <td style={{ padding: "6px", border: "1px solid #cbd5e1", textAlign: "center" }}>{r.expiryDate}</td>
                          <td style={{ padding: "6px", border: "1px solid #cbd5e1", textAlign: "center" }}>{r.hsnCode}</td>
                          <td style={{ padding: "6px", border: "1px solid #cbd5e1", textAlign: "right" }}>
                            {r.qty}
                            {r.packSize > 1 && (
                              <div style={{ fontSize: "10px", color: "#475569" }}>({r.qty * r.packSize} pcs)</div>
                            )}
                          </td>
                          <td style={{ padding: "6px", border: "1px solid #cbd5e1", textAlign: "right" }}>{r.freeQty}</td>
                          <td style={{ padding: "6px", border: "1px solid #cbd5e1", textAlign: "right" }}>
                            ₹{r.buyRate.toFixed(2)}
                            {r.gstRate > 0 && (
                              <div style={{ fontSize: "10px", color: "#0369a1" }}>+{r.gstRate}% (₹{r.buyWithGst.toFixed(2)})</div>
                            )}
                          </td>
                          <td style={{ padding: "6px", border: "1px solid #cbd5e1", textAlign: "right" }}>
                            {r.packMrp > 0 ? `₹${r.packMrp.toFixed(2)}` : '—'}
                          </td>
                          <td style={{ padding: "6px", border: "1px solid #cbd5e1", textAlign: "right" }}>₹{r.sellRate.toFixed(2)}</td>
                          <td style={{ padding: "6px", border: "1px solid #cbd5e1", textAlign: "right", fontWeight: 700 }}>
                            ₹{r.lineAmount.toFixed(2)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Notes & Totals */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isMobile ? "1fr" : "1.2fr 1fr",
                  gap: "12px",
                  alignItems: "start",
                }}
              >
                <div style={{ border: "1px solid #cbd5e1", borderRadius: "6px", padding: "10px 12px", backgroundColor: "#f8fafc" }}>
                  <div style={{ fontSize: "10px", fontWeight: 700, textTransform: "uppercase", color: "#334155", borderBottom: "1px solid #e2e8f0", paddingBottom: "4px", marginBottom: "6px" }}>
                    Notes &amp; Remarks
                  </div>
                  <div style={{ fontSize: "11px", color: "#334155", minHeight: "42px" }}>
                    {selectedInvoice.notes || 'Stock items verified and synced with Bairava Medicals inventory.'}
                  </div>
                </div>

                <div style={{ border: "1px solid #cbd5e1", borderRadius: "6px", overflow: "hidden" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 10px", fontSize: "11px", borderBottom: "1px solid #e2e8f0" }}>
                    <span>Subtotal</span>
                    <strong>₹{summary.subtotal.toFixed(2)}</strong>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 10px", fontSize: "11px", borderBottom: "1px solid #e2e8f0" }}>
                    <span>Discount{summary.discountPercent > 0 ? ` (${summary.discountPercent}%)` : ''}</span>
                    <span>-₹{summary.discount.toFixed(2)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 10px", fontSize: "11px", borderBottom: "1px solid #e2e8f0" }}>
                    <span>Other Cr/Dt</span>
                    <span>{formatSigned(summary.otherCrdt)}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", padding: "6px 10px", fontSize: "11px", borderBottom: "1px solid #e2e8f0" }}>
                    <span>Coin Adjustment</span>
                    <span>{formatSigned(summary.coinAdj)}</span>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "9px 10px",
                      backgroundColor: "#ecfdf5",
                      borderTop: "2px solid #059669",
                      fontSize: "14px",
                      fontWeight: 800,
                      color: "#065f46",
                    }}
                  >
                    <span>Net Total</span>
                    <span>₹{summary.totalAmount.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Signature Footer */}
              <div
                style={{
                  marginTop: "26px",
                  paddingTop: "10px",
                  borderTop: "1px dashed #cbd5e1",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-end",
                  fontSize: "11px",
                  color: "#475569",
                  flexWrap: "wrap",
                  gap: "12px",
                }}
              >
                <div style={{ minWidth: "150px", textAlign: "center", borderTop: "1px solid #64748b", paddingTop: "6px", marginTop: "22px", fontWeight: 600, color: "#0f172a" }}>
                  Receiver / Checked By
                </div>
                <div style={{ fontSize: "10px", color: "#64748b" }}>Generated from Supplier Management</div>
                <div style={{ minWidth: "150px", textAlign: "center", borderTop: "1px solid #64748b", paddingTop: "6px", marginTop: "22px", fontWeight: 600, color: "#0f172a" }}>
                  Authorized Signatory
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div style={styles.container}>
      {/* Loading Overlay */}
      {loading && (
        <div style={styles.loadingOverlay}>
          <div style={styles.loadingSpinner}></div>
        </div>
      )}

      {/* Main Content */}
      {currentStep === 1 && renderSupplierStep()}
      {currentStep === 2 && renderItemsStep()}

      {/* Popups */}
      {renderSupplierPopup()}
      {renderItemPopup()}
      {renderViewItemsPopup()}
      {renderInvoicePopup()}
      {renderViewInvoicePopup()}
    </div>
  );
};

const PreviewKV = ({ label, value }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', marginBottom: '4px', fontSize: '11px' }}>
    <span style={{ color: '#64748b', whiteSpace: 'nowrap' }}>{label}:</span>
    <span style={{ color: '#0f172a', fontWeight: 600, textAlign: 'right', wordBreak: 'break-word' }}>{value}</span>
  </div>
);

export default SupplierPage;