// ItemsPage.jsx
import React, { useEffect, useState, useRef } from "react";
import {
  Plus, Download, Upload, Trash2, Save, Search, RefreshCw,
  X, CheckCircle, Clock, ChevronLeft, ChevronRight,
  Edit, Hash
} from "lucide-react";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import axios from "axios";
import { notifyInventorySync, subscribeInventorySync } from "../utils/inventorySync";

// Helper to replace fetch with axios under the hood
const axiosRequest = async (url, options = {}) => {
  const { method = 'GET', headers = {}, body } = options;
  try {
    const config = {
      method,
      url,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      },
      withCredentials: true
    };
    if (body) {
      config.data = typeof body === 'string' ? JSON.parse(body) : body;
    }
    const response = await axios(config);
    return {
      ok: true,
      status: response.status,
      json: async () => response.data,
      text: async () => typeof response.data === 'string' ? response.data : JSON.stringify(response.data)
    };
  } catch (error) {
    const status = error.response ? error.response.status : 500;
    const data = error.response ? error.response.data : { error: error.message };
    return {
      ok: false,
      status,
      json: async () => data,
      text: async () => typeof data === 'string' ? data : JSON.stringify(data)
    };
  }
};

// ✅ FIXED: API URLs now point to the backend server
const API_URL = "http://localhost:5000/api/products";
const SUPPLIER_API_URL = "http://localhost:5000/api";
const BILLING_API_URL = "http://localhost:5000/api/billing";

export default function ItemsPage() {
  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  // Edit modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // Import modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importedItems, setImportedItems] = useState([]);
  const [processingImport, setProcessingImport] = useState(false);
  const [importStats, setImportStats] = useState({ added: 0, updated: 0, skipped: 0 });

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(10);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Pending bills modal state
  const [showPendingBillsModal, setShowPendingBillsModal] = useState(false);
  const [pendingBills, setPendingBills] = useState([]);
  const [loadingPendingBills, setLoadingPendingBills] = useState(false);
  const [selectedBill, setSelectedBill] = useState(null);
  const [billItems, setBillItems] = useState([]);
  const [processingBill, setProcessingBill] = useState(false);

  const currentPageRef = useRef(1);

  // Mobile detection
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Remove the default white page background so the dark theme covers the
  // full viewport on mobile (prevents white flashes/edges on scroll bounce,
  // and any white peeking through from an outer #root/#app wrapper)
  useEffect(() => {
    const targets = [document.documentElement, document.body];
    const rootEl = document.getElementById('root') || document.getElementById('app');
    if (rootEl && !targets.includes(rootEl)) targets.push(rootEl);

    const prevBg = targets.map((el) => el.style.backgroundColor);
    const prevBodyMargin = document.body.style.margin;

    targets.forEach((el) => {
      el.style.backgroundColor = '#0f172a';
    });
    document.body.style.margin = '0';

    return () => {
      targets.forEach((el, i) => {
        el.style.backgroundColor = prevBg[i];
      });
      document.body.style.margin = prevBodyMargin;
    };
  }, []);

  // ================= LOAD FROM BACKEND =================
  useEffect(() => {
    loadProducts(1);
    loadSuppliers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);

  // Real-time synchronization when Suppliers page or another tab updates stock
  useEffect(() => {
    const unsubscribe = subscribeInventorySync(() => {
      loadProducts(currentPageRef.current);
      loadSuppliers();
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset to first page when search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [search]);

  // Auto-hide message after 3 seconds
  useEffect(() => {
    if (message.text) {
      const timer = setTimeout(() => {
        setMessage({ type: "", text: "" });
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [message]);

  const showMessage = (type, text) => {
    setMessage({ type, text });
  };

  const getExpiryStatus = (expiryDate) => {
    if (!expiryDate) return { color: 'inherit', label: '' };
    const expiry = new Date(expiryDate);
    const today = new Date();
    const diffTime = expiry - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return { color: '#ef4444', label: '(EXPIRED)', weight: 'bold' };
    if (diffDays < 30) return { color: '#f59e0b', label: '(Expiring Soon)', weight: 'bold' };
    return { color: 'inherit', label: '' };
  };

  const loadProducts = async (page = 1) => {
    setLoading(true);
    try {
      const res = await axiosRequest(`${API_URL}?page=${page}&per_page=${itemsPerPage}`);
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

      const data = await res.json();

      let productsArray = [];
      if (data && data.items && Array.isArray(data.items)) {
        productsArray = data.items;
        setTotalItems(data.total || 0);
        setTotalPages(data.pages || 1);
        setCurrentPage(data.current_page || page);
      } else if (Array.isArray(data)) {
        productsArray = data;
        setTotalItems(productsArray.length);
        setTotalPages(Math.ceil(productsArray.length / itemsPerPage));
      } else if (data && data.data && Array.isArray(data.data)) {
        productsArray = data.data;
        setTotalItems(productsArray.length);
        setTotalPages(Math.ceil(productsArray.length / itemsPerPage));
      } else {
        console.warn('Unexpected API response format:', data);
        productsArray = [];
        setTotalItems(0);
        setTotalPages(1);
      }

      // Calculate amount for each product
      const processedItems = productsArray.map(item =>
        calculateAmount({ ...item, id: item.id })
      );

      setItems(processedItems);
    } catch (err) {
      console.error("Error fetching products:", err);
      showMessage("error", "Failed to load products");
    } finally {
      setLoading(false);
    }
  };

  const loadSuppliers = async () => {
    try {
      const res = await axiosRequest(`${SUPPLIER_API_URL}/suppliers`);
      if (res.ok) {
        const data = await res.json();
        if (data && data.suppliers) {
          setSuppliers(data.suppliers);
        }
      }
    } catch (err) {
      console.error("Error fetching suppliers:", err);
    }
  };

  // ================= LOAD PENDING BILLS =================
  const loadPendingBills = async () => {
    setLoadingPendingBills(true);
    try {
      const res = await axiosRequest(`${BILLING_API_URL}/bills/pending-items`, {
        credentials: 'include'
      });

      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

      const data = await res.json();

      if (data.success && data.bills) {
        setPendingBills(data.bills);
      }
    } catch (err) {
      console.error("Error loading pending bills:", err);
      showMessage("error", "Failed to load pending bills");
    } finally {
      setLoadingPendingBills(false);
    }
  };

  // ================= LOAD BILL ITEMS =================
  const loadBillItems = async (billId) => {
    try {
      const res = await axiosRequest(`${BILLING_API_URL}/bills/${billId}/items/pending`, {
        credentials: 'include'
      });

      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

      const data = await res.json();

      if (data.success && data.items) {
        setBillItems(data.items);
      }
    } catch (err) {
      console.error("Error loading bill items:", err);
      showMessage("error", "Failed to load bill items");
    }
  };

  // ================= SELECT BILL TO VIEW ITEMS =================
  const handleSelectBill = (bill) => {
    setSelectedBill(bill);
    loadBillItems(bill.id);
  };

  // ================= PROCESS BILL ITEM (COMPLETE) =================
  const handleProcessBillItem = async (itemId, billId) => {
    try {
      const res = await axiosRequest(`${BILLING_API_URL}/bills/${billId}/items/${itemId}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: 'include'
      });

      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

      const data = await res.json();

      if (data.success) {
        showMessage("success", "Item completed successfully!");

        setBillItems(prevItems =>
          prevItems.map(item =>
            item.id === itemId ? { ...item, item_status: 'completed' } : item
          )
        );

        await loadProducts(currentPage);

        const updatedItems = billItems.map(item =>
          item.id === itemId ? { ...item, item_status: 'completed' } : item
        );

        const allCompleted = updatedItems.every(item => item.item_status === 'completed');

        if (allCompleted) {
          await loadPendingBills();
          setSelectedBill(null);
          setBillItems([]);
        }
      }
    } catch (err) {
      console.error("Error processing bill item:", err);
      showMessage("error", `Failed to process item: ${err.message}`);
    }
  };

  // ================= PROCESS ENTIRE BILL =================
  const handleProcessBill = async (billId) => {
    if (!window.confirm("Are you sure you want to complete all pending items in this bill?")) return;

    setProcessingBill(true);
    try {
      const res = await axiosRequest(`${BILLING_API_URL}/bills/${billId}/complete-all`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: 'include'
      });

      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

      const data = await res.json();

      if (data.success) {
        showMessage("success", `Successfully completed ${data.completedCount} items!`);

        await loadProducts(currentPage);
        await loadPendingBills();
        setSelectedBill(null);
        setBillItems([]);
      }
    } catch (err) {
      console.error("Error processing bill:", err);
      showMessage("error", `Failed to process bill: ${err.message}`);
    } finally {
      setProcessingBill(false);
    }
  };

  // ================= CALCULATE AMOUNT =================
  const calculateAmount = (item, preserveRawInputs = false) => {
    const mrpNum = parseFloat(item.mrp) || 0;
    const qtyNum = parseInt(item.quantity, 10) || 0;
    const amount = (mrpNum * qtyNum).toFixed(2);

    return {
      ...item,
      amount,
      buyPrice: preserveRawInputs ? item.buyPrice : (parseFloat(item.buyPrice) || 0),
      sellPrice: preserveRawInputs ? item.sellPrice : (parseFloat(item.sellPrice) || 0),
      mrp: preserveRawInputs ? item.mrp : mrpNum,
      quantity: preserveRawInputs ? item.quantity : qtyNum
    };
  };

  // ================= DUPLICATE CHECK =================
  const isSameProduct = (a, b) => {
    const aBuyPrice = parseFloat(a.buyPrice || a.buy_price || 0);
    const bBuyPrice = parseFloat(b.buyPrice || b.buy_price || 0);

    return (
      a.name?.toLowerCase() === b.name?.toLowerCase() &&
      a.model?.toLowerCase() === (b.model || '').toLowerCase() &&
      a.type?.toLowerCase() === (b.type || '').toLowerCase() &&
      parseFloat(a.watts || 0) === parseFloat(b.watts || 0) &&
      aBuyPrice === bBuyPrice
    );
  };

  // ================= EDIT ITEM FUNCTIONS =================
  const handleEditClick = (item) => {
    setEditingItem({ ...item });
    setShowEditModal(true);
  };

  const handleEditChange = (field, value) => {
    setEditingItem(prev => {
      const updated = { ...prev, [field]: value };
      return calculateAmount(updated, true);
    });
  };

  const handleEditSave = async () => {
    if (!editingItem) return;

    // Validate required fields
    if (!editingItem.name || editingItem.name.trim() === '') {
      showMessage("error", "Product name is required");
      return;
    }

    setSaving(true);
    try {
      // Prepare the data for API - ensure all fields are properly formatted
      const mrpValue =
        editingItem.mrp !== undefined && editingItem.mrp !== null && editingItem.mrp !== ""
          ? parseFloat(editingItem.mrp)
          : null;
      const productData = {
        name: editingItem.name.trim(),
        batchNo: editingItem.batchNo?.trim() || "",
        expiryDate: editingItem.expiryDate?.trim() || "",
        manufacturer: editingItem.manufacturer?.trim() || "",
        hsnCode: editingItem.hsnCode?.trim() || "",
        gstRate: parseFloat(editingItem.gstRate) || 0,
        category: editingItem.category?.trim() || "",
        composition: editingItem.composition?.trim() || "",
        model: editingItem.model?.trim() || "",
        type: editingItem.type?.trim() || "",
        watts: editingItem.watts?.toString() || "",
        buyPrice: parseFloat(editingItem.buyPrice) || 0,
        sellPrice: mrpValue !== null ? mrpValue : (parseFloat(editingItem.sellPrice) || 0),
        mrp: mrpValue,
        quantity: parseInt(editingItem.quantity, 10) || 0,
        isPrescriptionRequired: Boolean(editingItem.isPrescriptionRequired),
        supplierId: editingItem.supplierId ? parseInt(editingItem.supplierId, 10) : null,
      };

      console.log('Saving product data:', productData);

      let response;
      if (editingItem.isNew) {
        // Create new product
        response = await axiosRequest(API_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(productData),
        });
      } else {
        // Update existing product
        response = await axiosRequest(`${API_URL}/${editingItem.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(productData),
        });
      }

      if (!response.ok) {
        const errorData = await response.json();
        console.error('API Error:', errorData);
        throw new Error(errorData.errors ? errorData.errors.join(', ') : `Failed to ${editingItem.isNew ? 'create' : 'update'} product`);
      }

      const savedProduct = await response.json();
      console.log('Product saved successfully:', savedProduct);

      showMessage("success", `Item ${editingItem.isNew ? 'created' : 'updated'} successfully!`);
      setShowEditModal(false);
      setEditingItem(null);

      // Reload products to show the new/updated item
      await loadProducts(currentPage);
      notifyInventorySync('product_saved');

    } catch (err) {
      console.error("Save error:", err);
      showMessage("error", `Failed to save item: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  // ================= ADD NEW ITEM =================
  const handleAddNewItem = () => {
    // Create a new empty item with default values
    const newItem = calculateAmount({
      id: `new-${Date.now()}`,
      name: "",
      model: "",
      type: "",
      watts: "",
      mrp: "",
      quantity: "",
      supplierId: "",
      isNew: true,
    });

    console.log('Creating new item:', newItem);
    setEditingItem(newItem);
    setShowEditModal(true);
  };

  // ================= SAVE/REFRESH =================
  const handleRefresh = async () => {
    await loadProducts(currentPage);
    showMessage("success", "Data refreshed!");
  };

  // ================= DELETE =================
  const handleDelete = async (id) => {
    if (!window.confirm("Are you sure you want to delete this item?")) return;

    try {
      // Only try to delete from backend if it's not a temporary new item
      if (!String(id).startsWith("new-")) {
        const res = await axiosRequest(`${API_URL}/${id}`, {
          method: "DELETE",
        });

        if (!res.ok) {
          const errorData = await res.json();
          throw new Error(errorData.error || "Failed to delete product");
        }
      }

      showMessage("success", "Item deleted successfully");
      await loadProducts(currentPage);
      notifyInventorySync('product_deleted');

    } catch (err) {
      console.error("Delete error:", err);
      showMessage("error", `Failed to delete item: ${err.message}`);
    }
  };

  // ================= EXPORT TO EXCEL =================
  const handleExport = async () => {
    try {
      const res = await axiosRequest(`${API_URL}?page=1&per_page=1000`);
      const data = await res.json();

      let productsArray = [];
      if (data && data.items && Array.isArray(data.items)) {
        productsArray = data.items;
      } else if (Array.isArray(data)) {
        productsArray = data;
      }

      const exportData = productsArray.map(item => ({
        'ID': item.id || '',
        'Name': item.name || '',
        'Supplier': item.supplierName || '',
        'Model': item.model || '',
        'Type': item.type || '',
        'Warranty': item.watts || '',
        'Buy Price': item.buyPrice || 0,
        'Sell Price': item.sellPrice || 0,
        'Quantity': item.quantity || 0,
        'Amount': (item.sellPrice * item.quantity).toFixed(2) || '0.00'
      }));

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Products");

      const wscols = [
        { wch: 8 },  // ID
        { wch: 20 }, // Name
        { wch: 15 }, // Model
        { wch: 15 }, // Type
        { wch: 12 }, // Warranty
        { wch: 12 }, // Buy Price
        { wch: 12 }, // Sell Price
        { wch: 10 }, // Quantity
        { wch: 12 }, // Amount
      ];
      worksheet['!cols'] = wscols;

      const excelBuffer = XLSX.write(workbook, {
        bookType: "xlsx",
        type: "array",
      });

      const file = new Blob([excelBuffer], {
        type: "application/octet-stream",
      });

      const date = new Date().toISOString().split('T')[0];
      saveAs(file, `Products_${date}.xlsx`);

      showMessage("success", "Export successful!");
    } catch (err) {
      console.error("Export error:", err);
      showMessage("error", "Failed to export");
    }
  };

  // ================= UPDATED IMPORT FROM EXCEL =================
  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();

    reader.onload = (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const workbook = XLSX.read(data, { type: "array" });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json(worksheet);

        if (jsonData.length === 0) {
          showMessage("error", "No data found in the file");
          return;
        }

        console.log('Imported data:', jsonData);

        // Process each row and map to our data structure
        const processedItems = jsonData.map((row, index) => {
          // Try different possible column names
          const name = row['Name'] || row['name'] || row['Product'] || row['product'] || '';
          const model = row['Model'] || row['model'] || '';
          const type = row['Type'] || row['type'] || '';
          const warranty = row['Warranty'] || row['watts'] || row['Warranty'] || row['Warranty Period'] || '';
          const buyPrice = parseFloat(row['Buy Price'] || row['buyPrice'] || row['Buy Price'] || row['BuyPrice'] || 0);
          const sellPrice = parseFloat(row['Sell Price'] || row['sellPrice'] || row['Sell Price'] || row['SellPrice'] || 0);
          const quantity = parseInt(row['Quantity'] || row['quantity'] || row['Qty'] || 0);

          return {
            id: `import-${Date.now()}-${index}`,
            name,
            model,
            type,
            watts: warranty,
            buyPrice,
            sellPrice,
            quantity,
            isNew: true,
            selected: true, // Default selected for import
          };
        }).filter(item => item.name); // Only keep items with a name

        if (processedItems.length === 0) {
          showMessage("error", "No valid items found in the file. Please ensure 'Name' column exists.");
          return;
        }

        setImportedItems(processedItems);
        setShowImportModal(true);
        setImportStats({ added: 0, updated: 0, skipped: 0 });

        e.target.value = '';
      } catch (err) {
        console.error("Import error:", err);
        showMessage("error", "Failed to import file: " + err.message);
      }
    };

    reader.readAsArrayBuffer(file);
  };

  // ================= PROCESS IMPORTED ITEMS =================
  const processImportedItems = async () => {
    const itemsToProcess = importedItems.filter(item => item.selected);

    if (itemsToProcess.length === 0) {
      showMessage("error", "No items selected for import");
      return;
    }

    setProcessingImport(true);

    try {
      // Fetch all existing products to check for duplicates
      const allProductsRes = await axiosRequest(`${API_URL}?page=1&per_page=1000`);
      const allProductsData = await allProductsRes.json();
      let existingProducts = [];

      if (allProductsData && allProductsData.items && Array.isArray(allProductsData.items)) {
        existingProducts = allProductsData.items;
      }

      let added = 0;
      let updated = 0;
      let skipped = 0;

      for (const importItem of itemsToProcess) {
        try {
          // Check if product already exists
          const existingItem = existingProducts.find(item =>
            isSameProduct(item, importItem)
          );

          if (existingItem) {
            // Check if sell price is 0 or same as existing
            const importSellPrice = parseFloat(importItem.sellPrice) || 0;
            const existingSellPrice = parseFloat(existingItem.sellPrice) || 0;

            // If sell price is 0 or matches existing, just add quantity
            if (importSellPrice === 0 || Math.abs(importSellPrice - existingSellPrice) < 0.01) {
              // Update quantity only
              const importQty = parseInt(importItem.quantity) || 0;
              const currentQty = parseInt(existingItem.quantity) || 0;
              const newQty = currentQty + importQty;

              const updateRes = await axiosRequest(`${API_URL}/${existingItem.id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name: existingItem.name,
                  model: existingItem.model || "",
                  type: existingItem.type || "",
                  watts: existingItem.watts || "",
                  buyPrice: existingItem.buyPrice || 0,
                  sellPrice: existingItem.sellPrice || 0,
                  quantity: newQty,
                }),
              });

              if (updateRes.ok) {
                updated++;
              } else {
                skipped++;
              }
            } else {
              // Different sell price - create as new item
              const newItem = {
                name: importItem.name,
                model: importItem.model || "",
                type: importItem.type || "",
                watts: importItem.watts || "",
                buyPrice: parseFloat(importItem.buyPrice) || 0,
                sellPrice: importSellPrice,
                quantity: parseInt(importItem.quantity) || 0,
              };

              const createRes = await axiosRequest(API_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(newItem),
              });

              if (createRes.ok) {
                added++;
              } else {
                skipped++;
              }
            }
          } else {
            // Create new product
            const newItem = {
              name: importItem.name,
              model: importItem.model || "",
              type: importItem.type || "",
              watts: importItem.watts || "",
              buyPrice: parseFloat(importItem.buyPrice) || 0,
              sellPrice: parseFloat(importItem.sellPrice) || 0,
              quantity: parseInt(importItem.quantity) || 0,
            };

            const createRes = await axiosRequest(API_URL, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(newItem),
            });

            if (createRes.ok) {
              added++;
            } else {
              skipped++;
            }
          }
        } catch (itemError) {
          console.error('Error processing item:', itemError);
          skipped++;
        }
      }

      setImportStats({ added, updated, skipped });

      // Refresh products
      await loadProducts(currentPage);

      showMessage("success",
        `Import completed!\n` +
        `✅ ${added} new items added\n` +
        `📈 ${updated} existing items updated\n` +
        `⏭️ ${skipped} items skipped`
      );

      // Close modal after 3 seconds
      setTimeout(() => {
        setShowImportModal(false);
        setImportedItems([]);
      }, 3000);

    } catch (err) {
      console.error("Import processing error:", err);
      showMessage("error", "Failed to process import: " + err.message);
    } finally {
      setProcessingImport(false);
    }
  };

  // ================= TOGGLE IMPORT ITEM SELECTION =================
  const toggleImportItem = (index) => {
    setImportedItems(prev =>
      prev.map((item, i) =>
        i === index ? { ...item, selected: !item.selected } : item
      )
    );
  };

  // ================= TOGGLE ALL IMPORT ITEMS =================
  const toggleAllImportItems = () => {
    const allSelected = importedItems.every(item => item.selected);
    setImportedItems(prev =>
      prev.map(item => ({ ...item, selected: !allSelected }))
    );
  };

  // ================= PAGINATION FUNCTIONS =================
  const getCurrentPageItems = () => {
    if (search) {
      return items.filter(
        (item) =>
          item.name?.toLowerCase().includes(search.toLowerCase()) ||
          item.supplierName?.toLowerCase().includes(search.toLowerCase()) ||
          item.model?.toLowerCase().includes(search.toLowerCase()) ||
          item.type?.toLowerCase().includes(search.toLowerCase()) ||
          String(item.id).includes(search)
      );
    }
    return items;
  };

  const paginate = (pageNumber) => {
    if (pageNumber > 0 && pageNumber <= totalPages) {
      setCurrentPage(pageNumber);
      loadProducts(pageNumber);
    }
  };

  const goToPreviousPage = () => {
    if (currentPage > 1) {
      const newPage = currentPage - 1;
      setCurrentPage(newPage);
      loadProducts(newPage);
    }
  };

  const goToNextPage = () => {
    if (currentPage < totalPages) {
      const newPage = currentPage + 1;
      setCurrentPage(newPage);
      loadProducts(newPage);
    }
  };

  // ================= SEARCH =================
  const filteredItems = items.filter(
    (item) =>
      item.name?.toLowerCase().includes(search.toLowerCase()) ||
      item.supplierName?.toLowerCase().includes(search.toLowerCase()) ||
      item.model?.toLowerCase().includes(search.toLowerCase()) ||
      item.type?.toLowerCase().includes(search.toLowerCase()) ||
      String(item.id).toLowerCase().includes(search.toLowerCase())
  );

  const currentItems = getCurrentPageItems();

  // ================= MOBILE CARD VIEW =================
  // On phones, a dense multi-column table forces horizontal scrolling and
  // looks cramped. This renders the exact same data/actions as readable cards.
  const renderMobileCards = (cardStyles) => {
    if (currentItems.length === 0) {
      return (
        <div style={cardStyles.emptyState}>
          {search ? "No products match your search on this page" : "No products found. Click 'Add New' to get started."}
        </div>
      );
    }

    return (
      <div style={cardStyles.cardList}>
        {currentItems.map((item, index) => {
          const expiry = getExpiryStatus(item.expiryDate);
          return (
            <div key={item.id} style={cardStyles.itemCard}>
              <div style={cardStyles.itemCardTop}>
                <div style={cardStyles.itemCardIdWrap}>
                  <span style={cardStyles.itemCardId}>#{(currentPage - 1) * itemsPerPage + index + 1}</span>
                  {item.isNew && <span style={{ ...cardStyles.badge, ...cardStyles.newBadge }}>NEW</span>}
                </div>
                <div style={cardStyles.itemCardActions}>
                  <button
                    style={{ ...cardStyles.editButton, padding: '8px', backgroundColor: 'rgba(16, 185, 129, 0.12)', borderRadius: '8px' }}
                    onClick={() => handleEditClick(item)}
                    title="Edit"
                  >
                    <Edit size={16} />
                  </button>
                  <button
                    style={{ ...cardStyles.deleteButton, padding: '8px', backgroundColor: 'rgba(239, 68, 68, 0.12)', borderRadius: '8px' }}
                    onClick={() => handleDelete(item.id)}
                    title="Delete"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              <div style={cardStyles.itemCardName}>{item.name || '-'}</div>

              <div style={cardStyles.itemCardGrid}>
                <div style={cardStyles.itemCardField}>
                  <span style={cardStyles.itemCardLabel}>Strength</span>
                  <span style={cardStyles.itemCardValue}>{item.model || '-'}</span>
                </div>
                <div style={cardStyles.itemCardField}>
                  <span style={cardStyles.itemCardLabel}>Form</span>
                  <span style={cardStyles.itemCardValue}>{item.type || '-'}</span>
                </div>
                <div style={cardStyles.itemCardField}>
                  <span style={cardStyles.itemCardLabel}>Batch No</span>
                  <span style={cardStyles.itemCardValue}>{item.batchNo || '-'}</span>
                </div>
                <div style={cardStyles.itemCardField}>
                  <span style={cardStyles.itemCardLabel}>Supplier</span>
                  <span style={{ ...cardStyles.itemCardValue, color: item.supplierName ? '#38bdf8' : '#64748b' }}>
                    {item.supplierName || '-'}
                  </span>
                </div>
                <div style={cardStyles.itemCardField}>
                  <span style={cardStyles.itemCardLabel}>Manufacturer</span>
                  <span style={cardStyles.itemCardValue}>{item.manufacturer || '-'}</span>
                </div>
                <div style={cardStyles.itemCardField}>
                  <span style={cardStyles.itemCardLabel}>Expiry</span>
                  <span style={{
                    ...cardStyles.itemCardValue,
                    color: expiry.color,
                    fontWeight: expiry.weight || 'normal',
                  }}>
                    {item.expiryDate || '-'} {expiry.label}
                  </span>
                </div>
                <div style={cardStyles.itemCardField}>
                  <span style={cardStyles.itemCardLabel}>Qty</span>
                  <span style={{
                    ...cardStyles.itemCardValue,
                    fontWeight: '600',
                    color: item.quantity <= 10 ? '#ef4444' : '#10b981',
                  }}>
                    {item.quantity || 0}
                  </span>
                </div>
              </div>

              <div style={cardStyles.itemCardFooter}>
                <div style={cardStyles.itemCardPriceBlock}>
                  <span style={cardStyles.itemCardLabel}>MRP</span>
                  <span style={{ fontSize: '14px', color: item.mrp ? '#10b981' : '#64748b', fontWeight: item.mrp ? '600' : 'normal' }}>
                    {item.mrp ? `₹${parseFloat(item.mrp).toFixed(2)}` : '-'}
                  </span>
                </div>
                <div style={{ ...cardStyles.itemCardPriceBlock, alignItems: 'flex-end' }}>
                  <span style={cardStyles.itemCardLabel}>Total</span>
                  <span style={{ fontSize: '15px', fontWeight: '700', color: '#f9fafb' }}>
                    ₹{parseFloat(item.amount || 0).toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ================= MODAL STYLES =================
  const modalStyles = {
    overlay: {
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.7)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 9999,
      padding: '15px',
    },
    content: {
      backgroundColor: '#1f2937',
      padding: isMobile ? '16px' : '24px',
      borderRadius: '8px',
      width: '95%',
      maxWidth: isMobile ? '100%' : '600px',
      maxHeight: '90vh',
      overflow: 'auto',
      border: '1px solid #374151',
    },
    largeContent: {
      backgroundColor: '#1f2937',
      padding: isMobile ? '16px' : '24px',
      borderRadius: '8px',
      width: '95%',
      maxWidth: isMobile ? '100%' : '900px',
      maxHeight: '90vh',
      overflow: 'auto',
      border: '1px solid #374151',
    },
    modalHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '20px',
      flexWrap: 'wrap',
      gap: '10px',
    },
    modalTitle: {
      fontSize: isMobile ? '16px' : '20px',
      fontWeight: '600',
      color: '#f9fafb',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
    },
    closeButton: {
      background: 'none',
      border: 'none',
      color: '#9ca3af',
      cursor: 'pointer',
      padding: '4px',
      borderRadius: '4px',
    },
    formGroup: {
      marginBottom: isMobile ? '12px' : '15px',
    },
    label: {
      display: 'block',
      marginBottom: '5px',
      color: '#9ca3af',
      fontSize: isMobile ? '12px' : '13px',
      fontWeight: '500',
    },
    input: {
      width: '100%',
      padding: isMobile ? '8px 10px' : '10px',
      backgroundColor: '#111827',
      border: '1px solid #374151',
      color: '#fff',
      borderRadius: '4px',
      fontSize: isMobile ? '13px' : '14px',
      boxSizing: 'border-box',
      minHeight: isMobile ? '42px' : 'auto',
    },
    readOnlyField: {
      padding: isMobile ? '8px 10px' : '10px',
      backgroundColor: '#1f2937',
      border: '1px solid #374151',
      color: '#9ca3af',
      borderRadius: '4px',
      fontSize: isMobile ? '13px' : '14px',
    },
    modalFooter: {
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row',
      justifyContent: 'flex-end',
      gap: '10px',
      marginTop: '20px',
      paddingTop: '20px',
      borderTop: '1px solid #374151',
      flexWrap: 'wrap',
    },
    importTable: {
      width: '100%',
      borderCollapse: 'collapse',
      marginTop: '15px',
      minWidth: isMobile ? '600px' : 'auto',
    },
    importTh: {
      backgroundColor: '#374151',
      padding: isMobile ? '8px' : '10px',
      textAlign: 'left',
      color: '#f3f4f6',
      fontSize: isMobile ? '11px' : '12px',
      position: 'sticky',
      top: 0,
    },
    importTd: {
      padding: isMobile ? '8px' : '10px',
      borderBottom: '1px solid #374151',
      color: '#f9fafb',
      fontSize: isMobile ? '12px' : '13px',
    },
    checkbox: {
      width: '18px',
      height: '18px',
      cursor: 'pointer',
      accentColor: '#10b981',
    },
    statsContainer: {
      display: 'flex',
      gap: isMobile ? '8px' : '15px',
      marginTop: '15px',
      padding: isMobile ? '10px' : '15px',
      backgroundColor: '#111827',
      borderRadius: '6px',
      flexWrap: 'wrap',
    },
    statBox: {
      flex: '1',
      minWidth: isMobile ? '60px' : 'auto',
      textAlign: 'center',
      padding: isMobile ? '8px' : '10px',
      borderRadius: '4px',
    },
    statAdded: {
      backgroundColor: 'rgba(22, 163, 74, 0.2)',
      color: '#4ade80',
    },
    statUpdated: {
      backgroundColor: 'rgba(99, 102, 241, 0.2)',
      color: '#818cf8',
    },
    statSkipped: {
      backgroundColor: 'rgba(156, 163, 175, 0.2)',
      color: '#9ca3af',
    },
  };

  // ================= PAGINATION STYLES =================
  const paginationStyles = {
    container: {
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: '20px',
      padding: '10px 0',
      gap: isMobile ? '10px' : '0',
    },
    info: {
      color: '#9ca3af',
      fontSize: isMobile ? '12px' : '14px',
      textAlign: isMobile ? 'center' : 'left',
    },
    controls: {
      display: 'flex',
      gap: '8px',
      alignItems: 'center',
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
    button: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: isMobile ? '8px 10px' : '8px 12px',
      backgroundColor: '#1f2937',
      border: '1px solid #374151',
      color: '#f9fafb',
      borderRadius: '6px',
      cursor: 'pointer',
      fontSize: isMobile ? '12px' : '14px',
      transition: 'all 0.2s',
      minWidth: isMobile ? '36px' : '40px',
      minHeight: isMobile ? '36px' : 'auto',
    },
    activeButton: {
      backgroundColor: '#10b981',
      borderColor: '#10b981',
    },
    disabledButton: {
      opacity: 0.5,
      cursor: 'not-allowed',
    },
    pageNumbers: {
      display: 'flex',
      gap: '4px',
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
  };

  // ================= DARK STYLES (Full Page) =================
  const styles = {
    container: {
      padding: isMobile ? "12px" : "24px",
      backgroundColor: "#0f172a", // Dark background matching dashboard
      minHeight: "100vh",
      color: "#f9fafb",
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      margin: 0,
      width: "100%",
    },
    header: {
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row',
      justifyContent: 'space-between',
      alignItems: isMobile ? 'stretch' : 'center',
      marginBottom: isMobile ? '15px' : '25px',
      gap: isMobile ? '12px' : '0',
    },
    headerTitle: {
      display: 'flex',
      alignItems: 'center',
      gap: isMobile ? '10px' : '15px',
      flexWrap: 'wrap',
    },
    title: {
      fontSize: isMobile ? 'clamp(17px, 5.5vw, 20px)' : '28px',
      fontWeight: '600',
      margin: 0,
      color: '#f9fafb',
    },
    refreshButton: {
      background: 'none',
      border: 'none',
      color: '#9ca3af',
      cursor: 'pointer',
      padding: '8px',
      borderRadius: '6px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'all 0.2s',
    },
    buttonGroup: {
      display: isMobile ? 'grid' : 'flex',
      gridTemplateColumns: isMobile ? 'repeat(2, minmax(0, 1fr))' : undefined,
      gap: isMobile ? '8px' : '10px',
      flexWrap: isMobile ? undefined : 'wrap',
    },
    button: {
      display: 'flex',
      alignItems: 'center',
      gap: '4px',
      padding: isMobile ? '11px 10px' : '8px 14px',
      borderRadius: '6px',
      backgroundColor: '#1e293b',
      color: '#f9fafb',
      border: '1px solid #334155',
      cursor: 'pointer',
      fontSize: isMobile ? '13px' : '14px',
      fontWeight: '500',
      transition: 'all 0.2s',
      flex: isMobile ? '1' : 'auto',
      justifyContent: 'center',
      minWidth: isMobile ? 'auto' : 'auto',
      width: isMobile ? '100%' : 'auto',
      minHeight: isMobile ? '44px' : 'auto',
      boxSizing: 'border-box',
    },
    pendingBillButton: {
      backgroundColor: '#7c3aed',
      color: '#fff',
      border: 'none',
    },
    primaryButton: {
      backgroundColor: '#10b981',
      color: '#fff',
      border: 'none',
    },
    saveButton: {
      backgroundColor: '#16a34a',
      color: '#fff',
      border: 'none',
    },
    searchContainer: {
      marginBottom: '20px',
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row',
      gap: isMobile ? '10px' : '15px',
      alignItems: isMobile ? 'stretch' : 'center',
    },
    searchWrapper: {
      position: 'relative',
      flex: 1,
      maxWidth: isMobile ? '100%' : '400px',
    },
    searchIcon: {
      position: 'absolute',
      left: '12px',
      top: '50%',
      transform: 'translateY(-50%)',
      color: '#6b7280',
    },
    searchInput: {
      width: '100%',
      padding: isMobile ? '8px 10px 8px 36px' : '10px 10px 10px 40px',
      backgroundColor: '#1e293b',
      border: '1px solid #334155',
      color: '#f9fafb',
      borderRadius: '6px',
      fontSize: isMobile ? '13px' : '14px',
      boxSizing: 'border-box',
    },
    tableContainer: {
      overflowX: 'auto',
      WebkitOverflowScrolling: 'touch',
      borderRadius: '8px',
      border: '1px solid #1e293b',
      margin: '0 -6px',
      padding: '0 6px',
      backgroundColor: '#0f172a',
    },
    cardListContainer: {
      backgroundColor: 'transparent',
      padding: 0,
      margin: 0,
    },
    table: {
      width: '100%',
      borderCollapse: 'collapse',
      backgroundColor: '#0f172a',
      minWidth: isMobile ? '800px' : '1300px',
    },
    th: {
      backgroundColor: '#1e293b',
      padding: isMobile ? '8px 6px' : '12px',
      textAlign: 'left',
      color: '#f1f5f9',
      fontWeight: '500',
      fontSize: isMobile ? '11px' : '13px',
      whiteSpace: 'nowrap',
      borderBottom: '1px solid #334155',
    },
    td: {
      padding: isMobile ? '8px 6px' : '12px',
      borderBottom: '1px solid #1e293b',
      color: '#f1f5f9',
      fontSize: isMobile ? '12px' : '14px',
    },
    actionButtons: {
      display: 'flex',
      gap: '6px',
      flexWrap: 'wrap',
    },
    editButton: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      padding: '4px',
      borderRadius: '4px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#10b981',
      transition: 'background 0.2s',
    },
    deleteButton: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      padding: '4px',
      borderRadius: '4px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      color: '#ef4444',
      transition: 'background 0.2s',
    },
    message: {
      padding: isMobile ? '10px 15px' : '12px 20px',
      borderRadius: '6px',
      marginBottom: '20px',
      fontSize: isMobile ? '13px' : '14px',
      fontWeight: '500',
      whiteSpace: 'pre-line',
    },
    successMessage: {
      backgroundColor: 'rgba(22, 163, 74, 0.2)',
      color: '#4ade80',
      border: '1px solid #16a34a',
    },
    errorMessage: {
      backgroundColor: 'rgba(220, 38, 38, 0.2)',
      color: '#f87171',
      border: '1px solid #dc2626',
    },
    infoMessage: {
      backgroundColor: 'rgba(59, 130, 246, 0.2)',
      color: '#60a5fa',
      border: '1px solid #3b82f6',
    },
    loadingOverlay: {
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      padding: '40px',
      color: '#94a3b8',
    },
    emptyState: {
      textAlign: 'center',
      padding: '40px',
      color: '#94a3b8',
      fontStyle: 'italic',
    },
    badge: {
      display: 'inline-block',
      padding: '2px 8px',
      borderRadius: '12px',
      fontSize: '10px',
      fontWeight: '500',
      marginLeft: '6px',
    },
    newBadge: {
      backgroundColor: '#10b981',
      color: '#fff',
    },
    pendingBillsContainer: {
      display: isMobile ? 'flex' : 'grid',
      flexDirection: 'column',
      gridTemplateColumns: isMobile ? '1fr' : '300px 1fr',
      gap: isMobile ? '15px' : '20px',
    },
    billsList: {
      borderRight: isMobile ? 'none' : '1px solid #334155',
      paddingRight: isMobile ? '0' : '15px',
      marginBottom: isMobile ? '15px' : '0',
    },
    billCard: {
      backgroundColor: '#1e293b',
      padding: isMobile ? '12px' : '15px',
      borderRadius: '6px',
      marginBottom: '10px',
      cursor: 'pointer',
      transition: 'all 0.2s',
      border: '1px solid transparent',
    },
    cardList: {
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
    },
    itemCard: {
      backgroundColor: '#1e293b',
      border: '1px solid #28354a',
      borderRadius: '12px',
      padding: '14px',
    },
    itemCardTop: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: '8px',
      marginBottom: '8px',
    },
    itemCardIdWrap: {
      display: 'flex',
      alignItems: 'center',
      gap: '6px',
      flexWrap: 'wrap',
    },
    itemCardId: {
      fontFamily: 'monospace',
      color: '#94a3b8',
      fontSize: '11px',
      backgroundColor: '#0f172a',
      padding: '3px 8px',
      borderRadius: '6px',
      border: '1px solid #1e293b',
    },
    itemCardActions: {
      display: 'flex',
      gap: '4px',
      flexShrink: 0,
    },
    itemCardName: {
      fontSize: '15px',
      fontWeight: '600',
      color: '#f9fafb',
      marginBottom: '10px',
      lineHeight: 1.3,
      wordBreak: 'break-word',
    },
    itemCardGrid: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: '10px 12px',
      marginBottom: '12px',
    },
    itemCardField: {
      display: 'flex',
      flexDirection: 'column',
      gap: '3px',
      minWidth: 0,
    },
    itemCardLabel: {
      fontSize: '10px',
      color: '#64748b',
      textTransform: 'uppercase',
      letterSpacing: '0.04em',
      fontWeight: '600',
    },
    itemCardValue: {
      fontSize: '13px',
      color: '#e2e8f0',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      whiteSpace: 'nowrap',
    },
    itemCardFooter: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingTop: '10px',
      borderTop: '1px solid #28354a',
    },
    itemCardPriceBlock: {
      display: 'flex',
      flexDirection: 'column',
      gap: '3px',
    },
  };

  return (
    <div style={styles.container}>
      {/* Edit Item Modal */}
      {showEditModal && editingItem && (
        <div style={modalStyles.overlay}>
          <div style={modalStyles.content}>
            <div style={modalStyles.modalHeader}>
              <h2 style={modalStyles.modalTitle}>
                <Edit size={isMobile ? 18 : 20} style={{ marginRight: '8px', display: 'inline' }} />
                {editingItem.isNew ? 'Add New Medicine' : 'Edit Medicine Details'}
              </h2>
              <button
                style={modalStyles.closeButton}
                onClick={() => {
                  setShowEditModal(false);
                  setEditingItem(null);
                }}
              >
                <X size={isMobile ? 18 : 20} />
              </button>
            </div>

            <div style={modalStyles.formGroup}>
              <label style={modalStyles.label}>Medicine Name *</label>
              <input
                style={modalStyles.input}
                value={editingItem.name || ""}
                onChange={(e) => handleEditChange("name", e.target.value)}
                placeholder="Enter product name"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? '10px' : '15px' }}>
              <div style={modalStyles.formGroup}>
                <label style={modalStyles.label}>Batch Number *</label>
                <input
                  style={modalStyles.input}
                  value={editingItem.batchNo || ""}
                  onChange={(e) => handleEditChange("batchNo", e.target.value)}
                  placeholder="e.g. AM12345"
                />
              </div>
              <div style={modalStyles.formGroup}>
                <label style={modalStyles.label}>Expiry Date *</label>
                <input
                  style={modalStyles.input}
                  type="date"
                  value={editingItem.expiryDate || ""}
                  onChange={(e) => handleEditChange("expiryDate", e.target.value)}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? '10px' : '15px' }}>
              <div style={modalStyles.formGroup}>
                <label style={modalStyles.label}>Strength/Dose</label>
                <input
                  style={modalStyles.input}
                  value={editingItem.model || ""}
                  onChange={(e) => handleEditChange("model", e.target.value)}
                  placeholder="e.g. 500mg"
                />
              </div>
              <div style={modalStyles.formGroup}>
                <label style={modalStyles.label}>Medicine Form</label>
                <select
                  style={modalStyles.input}
                  value={editingItem.type || ""}
                  onChange={(e) => handleEditChange("type", e.target.value)}
                >
                  <option value="">Select Form</option>
                  <option value="Tablet">Tablet</option>
                  <option value="Capsule">Capsule</option>
                  <option value="Syrup">Syrup</option>
                  <option value="Injection">Injection</option>
                  <option value="Cream">Cream</option>
                  <option value="Drops">Drops</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? '10px' : '15px' }}>
              <div style={modalStyles.formGroup}>
                <label style={modalStyles.label}>Manufacturer</label>
                <input
                  style={modalStyles.input}
                  value={editingItem.manufacturer || ""}
                  onChange={(e) => handleEditChange("manufacturer", e.target.value)}
                  placeholder="e.g. Cipla"
                />
              </div>
              <div style={modalStyles.formGroup}>
                <label style={modalStyles.label}>Supplier</label>
                <select
                  style={modalStyles.input}
                  value={editingItem.supplierId || ""}
                  onChange={(e) => handleEditChange("supplierId", e.target.value)}
                >
                  <option value="">Select Supplier</option>
                  {suppliers.map((sup) => (
                    <option key={sup.id} value={sup.id}>
                      {sup.company ? `${sup.company} (${sup.name})` : sup.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div style={modalStyles.formGroup}>
              <label style={{ ...modalStyles.label, display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  style={{ marginRight: '8px', width: '18px', height: '18px' }}
                  checked={editingItem.isPrescriptionRequired || false}
                  onChange={(e) => handleEditChange("isPrescriptionRequired", e.target.checked)}
                />
                Requires Prescription (Schedule H/H1)
              </label>
            </div>

            <div style={modalStyles.formGroup}>
              <label style={modalStyles.label}>Composition / Generic Name</label>
              <textarea
                style={{ ...modalStyles.input, minHeight: isMobile ? '50px' : '60px' }}
                value={editingItem.composition || ""}
                onChange={(e) => handleEditChange("composition", e.target.value)}
                placeholder="e.g. Paracetamol 500mg"
              />
            </div>

            <div style={modalStyles.formGroup}>
              <label style={modalStyles.label}>MRP - Maximum Retail Price (₹)</label>
              <input
                style={modalStyles.input}
                type="number"
                min="0"
                step="0.01"
                value={editingItem.mrp !== null && editingItem.mrp !== undefined
                  && editingItem.mrp !== 0 && editingItem.mrp !== "0"
                  ? editingItem.mrp : ""}
                onChange={(e) => handleEditChange("mrp", e.target.value)}
                placeholder="0.00 (printed on invoice)"
              />
            </div>

            <div style={modalStyles.formGroup}>
              <label style={modalStyles.label}>Quantity</label>
              <input
                style={modalStyles.input}
                type="number"
                min="0"
                step="1"
                value={editingItem.quantity || ""}
                onChange={(e) => handleEditChange("quantity", e.target.value)}
                placeholder="0"
              />
            </div>

            <div style={modalStyles.formGroup}>
              <label style={modalStyles.label}>Amount (₹)</label>
              <div style={modalStyles.readOnlyField}>
                ₹{parseFloat(editingItem.amount || 0).toFixed(2)}
              </div>
            </div>

            <div style={modalStyles.modalFooter}>
              <button
                style={{ ...styles.button }}
                onClick={() => {
                  setShowEditModal(false);
                  setEditingItem(null);
                }}
              >
                Cancel
              </button>
              <button
                style={{ ...styles.button, ...styles.primaryButton }}
                onClick={handleEditSave}
                disabled={saving}
              >
                {saving ? 'Saving...' : (editingItem.isNew ? 'Create Item' : 'Save Changes')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import Items Modal */}
      {showImportModal && (
        <div style={modalStyles.overlay}>
          <div style={modalStyles.largeContent}>
            <div style={modalStyles.modalHeader}>
              <h2 style={modalStyles.modalTitle}>
                <Upload size={isMobile ? 18 : 20} style={{ marginRight: '8px', display: 'inline' }} />
                Import Items ({importedItems.length} found)
              </h2>
              <button
                style={modalStyles.closeButton}
                onClick={() => {
                  setShowImportModal(false);
                  setImportedItems([]);
                }}
              >
                <X size={isMobile ? 18 : 20} />
              </button>
            </div>

            {importStats.added > 0 || importStats.updated > 0 || importStats.skipped > 0 ? (
              <div style={modalStyles.statsContainer}>
                <div style={{ ...modalStyles.statBox, ...modalStyles.statAdded }}>
                  <div style={{ fontSize: isMobile ? '20px' : '24px', fontWeight: 'bold' }}>{importStats.added}</div>
                  <div style={{ fontSize: isMobile ? '10px' : '12px' }}>Added</div>
                </div>
                <div style={{ ...modalStyles.statBox, ...modalStyles.statUpdated }}>
                  <div style={{ fontSize: isMobile ? '20px' : '24px', fontWeight: 'bold' }}>{importStats.updated}</div>
                  <div style={{ fontSize: isMobile ? '10px' : '12px' }}>Updated</div>
                </div>
                <div style={{ ...modalStyles.statBox, ...modalStyles.statSkipped }}>
                  <div style={{ fontSize: isMobile ? '20px' : '24px', fontWeight: 'bold' }}>{importStats.skipped}</div>
                  <div style={{ fontSize: isMobile ? '10px' : '12px' }}>Skipped</div>
                </div>
              </div>
            ) : (
              <>
                <p style={{ color: '#9ca3af', marginBottom: '15px', fontSize: isMobile ? '12px' : '14px' }}>
                  Select the items you want to import. Items with the same name, model, type, watts, and buy price will be updated (quantity added).
                  Items with different sell prices will be created as new items.
                </p>

                <div style={{ maxHeight: '400px', overflow: 'auto', WebkitOverflowScrolling: 'touch' }}>
                  <table style={modalStyles.importTable}>
                    <thead>
                      <tr>
                        <th style={modalStyles.importTh}>
                          <input
                            type="checkbox"
                            checked={importedItems.every(item => item.selected)}
                            onChange={toggleAllImportItems}
                            style={modalStyles.checkbox}
                          />
                        </th>
                        <th style={modalStyles.importTh}>Name</th>
                        <th style={modalStyles.importTh}>Model</th>
                        <th style={modalStyles.importTh}>Type</th>
                        <th style={modalStyles.importTh}>Warranty</th>
                        <th style={modalStyles.importTh}>Buy Price</th>
                        <th style={modalStyles.importTh}>Sell Price</th>
                        <th style={modalStyles.importTh}>Quantity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importedItems.map((item, index) => (
                        <tr key={item.id}>
                          <td style={modalStyles.importTd}>
                            <input
                              type="checkbox"
                              checked={item.selected}
                              onChange={() => toggleImportItem(index)}
                              style={modalStyles.checkbox}
                            />
                          </td>
                          <td style={modalStyles.importTd}>{item.name || '-'}</td>
                          <td style={modalStyles.importTd}>{item.model || '-'}</td>
                          <td style={modalStyles.importTd}>{item.type || '-'}</td>
                          <td style={modalStyles.importTd}>{item.watts || '-'}</td>
                          <td style={modalStyles.importTd}>₹{item.buyPrice.toFixed(2)}</td>
                          <td style={modalStyles.importTd}>₹{item.sellPrice.toFixed(2)}</td>
                          <td style={modalStyles.importTd}>{item.quantity}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div style={modalStyles.modalFooter}>
                  <button
                    style={{ ...styles.button }}
                    onClick={() => {
                      setShowImportModal(false);
                      setImportedItems([]);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    style={{ ...styles.button, ...styles.primaryButton }}
                    onClick={processImportedItems}
                    disabled={processingImport}
                  >
                    {processingImport ? 'Processing...' : 'Import Selected Items'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Pending Bills Modal */}
      {showPendingBillsModal && (
        <div style={modalStyles.overlay}>
          <div style={{ ...modalStyles.content, maxWidth: isMobile ? '100%' : '1000px' }}>
            <div style={modalStyles.modalHeader}>
              <h2 style={modalStyles.modalTitle}>
                <Clock size={isMobile ? 18 : 20} style={{ marginRight: '8px', display: 'inline' }} />
                Pending Bills & Items
              </h2>
              <button
                style={modalStyles.closeButton}
                onClick={() => {
                  setShowPendingBillsModal(false);
                  setSelectedBill(null);
                  setBillItems([]);
                }}
              >
                <X size={isMobile ? 18 : 20} />
              </button>
            </div>

            {loadingPendingBills ? (
              <div style={styles.loadingOverlay}>Loading pending bills...</div>
            ) : pendingBills.length === 0 ? (
              <div style={styles.emptyState}>No pending bills found</div>
            ) : (
              <div style={styles.pendingBillsContainer}>
                {/* Bills List */}
                <div style={styles.billsList}>
                  <h3 style={{ color: '#f9fafb', fontSize: isMobile ? '13px' : '14px', marginBottom: '10px' }}>
                    Bills with Pending Items ({pendingBills.length})
                  </h3>
                  {pendingBills.map((bill) => (
                    <div
                      key={bill.id}
                      style={{
                        ...styles.billCard,
                        border: selectedBill?.id === bill.id ? '2px solid #10b981' : '1px solid transparent',
                      }}
                      onClick={() => handleSelectBill(bill)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px' }}>
                        <span style={{ fontWeight: '600', color: '#f9fafb', fontSize: isMobile ? '13px' : 'inherit' }}>{bill.billNumber}</span>
                        <span style={{ color: '#9ca3af', fontSize: isMobile ? '10px' : '11px' }}>
                          {new Date(bill.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div style={{ fontSize: isMobile ? '11px' : '12px', color: '#9ca3af' }}>
                        Customer: {bill.customerName}
                      </div>
                      <div style={{ fontSize: isMobile ? '11px' : '12px', color: '#fbbf24', marginTop: '5px' }}>
                        Pending Items: {bill.pendingItems}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Bill Items */}
                <div>
                  {selectedBill ? (
                    <>
                      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'stretch' : 'center', marginBottom: '15px', gap: isMobile ? '10px' : '0' }}>
                        <h3 style={{ color: '#f9fafb', fontSize: isMobile ? '13px' : '14px', margin: 0 }}>
                          Items for Bill: {selectedBill.billNumber}
                        </h3>
                        <button
                          style={{ backgroundColor: '#10b981', color: '#fff', border: 'none', padding: isMobile ? '6px 12px' : '6px 12px', borderRadius: '4px', cursor: 'pointer', fontSize: isMobile ? '12px' : '13px' }}
                          onClick={() => handleProcessBill(selectedBill.id)}
                          disabled={processingBill}
                        >
                          {processingBill ? 'Processing...' : 'Complete All Items'}
                        </button>
                      </div>

                      <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: isMobile ? '600px' : 'auto' }}>
                          <thead>
                            <tr>
                              <th style={{ backgroundColor: '#1e293b', padding: isMobile ? '8px 6px' : '10px', textAlign: 'left', color: '#f3f4f6', fontSize: isMobile ? '11px' : '13px', borderBottom: '1px solid #334155' }}>Product</th>
                              <th style={{ backgroundColor: '#1e293b', padding: isMobile ? '8px 6px' : '10px', textAlign: 'left', color: '#f3f4f6', fontSize: isMobile ? '11px' : '13px', borderBottom: '1px solid #334155' }}>Model</th>
                              <th style={{ backgroundColor: '#1e293b', padding: isMobile ? '8px 6px' : '10px', textAlign: 'left', color: '#f3f4f6', fontSize: isMobile ? '11px' : '13px', borderBottom: '1px solid #334155' }}>Qty</th>
                              <th style={{ backgroundColor: '#1e293b', padding: isMobile ? '8px 6px' : '10px', textAlign: 'left', color: '#f3f4f6', fontSize: isMobile ? '11px' : '13px', borderBottom: '1px solid #334155' }}>Price</th>
                              <th style={{ backgroundColor: '#1e293b', padding: isMobile ? '8px 6px' : '10px', textAlign: 'left', color: '#f3f4f6', fontSize: isMobile ? '11px' : '13px', borderBottom: '1px solid #334155' }}>Total</th>
                              <th style={{ backgroundColor: '#1e293b', padding: isMobile ? '8px 6px' : '10px', textAlign: 'left', color: '#f3f4f6', fontSize: isMobile ? '11px' : '13px', borderBottom: '1px solid #334155' }}>Status</th>
                              <th style={{ backgroundColor: '#1e293b', padding: isMobile ? '8px 6px' : '10px', textAlign: 'left', color: '#f3f4f6', fontSize: isMobile ? '11px' : '13px', borderBottom: '1px solid #334155' }}>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {billItems.map((item) => (
                              <tr key={item.id}>
                                <td style={{ padding: isMobile ? '8px 6px' : '10px', borderBottom: '1px solid #1e293b', color: '#f9fafb', fontSize: isMobile ? '12px' : '13px' }}>{item.product_name}</td>
                                <td style={{ padding: isMobile ? '8px 6px' : '10px', borderBottom: '1px solid #1e293b', color: '#f9fafb', fontSize: isMobile ? '12px' : '13px' }}>{item.product_model}</td>
                                <td style={{ padding: isMobile ? '8px 6px' : '10px', borderBottom: '1px solid #1e293b', color: '#f9fafb', fontSize: isMobile ? '12px' : '13px' }}>{item.quantity}</td>
                                <td style={{ padding: isMobile ? '8px 6px' : '10px', borderBottom: '1px solid #1e293b', color: '#f9fafb', fontSize: isMobile ? '12px' : '13px' }}>₹{item.sell_price}</td>
                                <td style={{ padding: isMobile ? '8px 6px' : '10px', borderBottom: '1px solid #1e293b', color: '#f9fafb', fontSize: isMobile ? '12px' : '13px' }}>₹{item.total}</td>
                                <td style={{ padding: isMobile ? '8px 6px' : '10px', borderBottom: '1px solid #1e293b' }}>
                                  <span style={{
                                    padding: '2px 8px',
                                    borderRadius: '4px',
                                    backgroundColor: item.item_status === 'pending' ? '#b45309' : '#059669',
                                    color: '#fff',
                                    fontSize: isMobile ? '10px' : '11px'
                                  }}>
                                    {item.item_status}
                                  </span>
                                </td>
                                <td style={{ padding: isMobile ? '8px 6px' : '10px', borderBottom: '1px solid #1e293b' }}>
                                  {item.item_status === 'pending' && (
                                    <button
                                      style={{ backgroundColor: '#10b981', color: '#fff', border: 'none', padding: isMobile ? '3px 6px' : '4px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: isMobile ? '10px' : '12px' }}
                                      onClick={() => handleProcessBillItem(item.id, selectedBill.id)}
                                    >
                                      <CheckCircle size={isMobile ? 12 : 14} style={{ marginRight: '4px', display: 'inline' }} />
                                      Complete
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <div style={styles.emptyState}>Select a bill to view items</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div style={styles.header}>
        <div style={styles.headerTitle}>
          <h1 style={styles.title}>💊 Medicine Inventory</h1>
          <button
            style={styles.refreshButton}
            onClick={handleRefresh}
            title="Refresh"
          >
            <RefreshCw size={isMobile ? 16 : 18} />
          </button>
        </div>

        <div style={styles.buttonGroup}>
          <button style={styles.button} onClick={handleExport}>
            <Download size={isMobile ? 14 : 16} /> Export
          </button>

          <label style={styles.button}>
            <Upload size={isMobile ? 14 : 16} /> Import
            <input
              type="file"
              hidden
              onChange={handleImport}
              accept=".xlsx,.xls,.csv"
            />
          </label>

          <button
            style={{ ...styles.button, ...styles.primaryButton }}
            onClick={handleAddNewItem}
          >
            <Plus size={isMobile ? 14 : 16} /> Add New
          </button>

          <button
            style={{ ...styles.button, ...styles.saveButton }}
            onClick={handleRefresh}
            disabled={saving}
          >
            <Save size={isMobile ? 14 : 16} /> {saving ? "Saving..." : "Refresh"}
          </button>
        </div>
      </div>

      {message.text && (
        <div style={{
          ...styles.message,
          ...(message.type === "success" ? styles.successMessage :
            message.type === "error" ? styles.errorMessage :
              styles.infoMessage)
        }}>
          {message.text.split('\n').map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}

      <div style={styles.searchContainer}>
        <div style={styles.searchWrapper}>
          <Search size={isMobile ? 14 : 16} style={styles.searchIcon} />
          <input
            type="text"
            placeholder="Search by ID, name, supplier, strength, form..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={styles.searchInput}
          />
        </div>
        <span style={{ color: "#94a3b8", fontSize: isMobile ? "12px" : "13px", textAlign: isMobile ? 'center' : 'left' }}>
          {filteredItems.length} item(s) on this page
        </span>
      </div>

      <div style={isMobile ? styles.cardListContainer : styles.tableContainer}>
        {loading ? (
          <div style={styles.loadingOverlay}>Loading products...</div>
        ) : isMobile ? (
          renderMobileCards(styles)
        ) : (
          <table style={styles.table}>
            <thead>
              <tr>
                <th style={styles.th}>
                  <Hash size={isMobile ? 12 : 14} style={{ marginRight: '4px', display: 'inline' }} />
                  ID
                </th>
                <th style={styles.th}>Name</th>
                <th style={styles.th}>Supplier</th>
                <th style={styles.th}>Strength</th>
                <th style={styles.th}>Form</th>
                <th style={styles.th}>Batch No</th>
                <th style={styles.th}>Expiry</th>
                <th style={styles.th}>Manufacturer</th>
                <th style={{ ...styles.th, color: '#10b981' }}>MRP (₹)</th>
                <th style={styles.th}>Qty</th>
                <th style={styles.th}>Total (₹)</th>
                <th style={styles.th}>Actions</th>
              </tr>
            </thead>

            <tbody>
              {currentItems.length === 0 ? (
                <tr>
                  <td colSpan="12" style={styles.emptyState}>
                    {search ? "No products match your search on this page" : "No products found. Click 'Add New' to get started."}
                  </td>
                </tr>
              ) : (
                currentItems.map((item, index) => (
                  <tr key={item.id}>
                    <td style={styles.td}>
                      <span style={{ fontFamily: 'monospace', color: '#94a3b8', fontSize: isMobile ? '11px' : 'inherit' }}>
                        #{(currentPage - 1) * itemsPerPage + index + 1}
                      </span>
                      {item.isNew && <span style={{ ...styles.badge, ...styles.newBadge }}>NEW</span>}
                    </td>

                    <td style={styles.td}>{item.name || '-'}</td>

                    <td style={styles.td}>
                      {item.supplierName ? (
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          backgroundColor: 'rgba(56, 189, 248, 0.14)',
                          color: '#38bdf8',
                          fontSize: isMobile ? '10px' : '12px',
                          fontWeight: '500',
                          whiteSpace: 'nowrap'
                        }}>
                          {item.supplierName}
                        </span>
                      ) : (
                        <span style={{ color: '#64748b' }}>-</span>
                      )}
                    </td>

                    <td style={styles.td}>{item.model || '-'}</td>

                    <td style={styles.td}>
                      <span style={{
                        padding: '2px 6px',
                        borderRadius: '4px',
                        backgroundColor: '#1e293b',
                        fontSize: isMobile ? '10px' : '11px'
                      }}>
                        {item.type || '-'}
                      </span>
                    </td>

                    <td style={styles.td}>{item.batchNo || '-'}</td>

                    <td style={styles.td}>
                      <span style={{
                        color: getExpiryStatus(item.expiryDate).color,
                        fontWeight: getExpiryStatus(item.expiryDate).weight || 'normal',
                        fontSize: isMobile ? '11px' : 'inherit'
                      }}>
                        {item.expiryDate || '-'} {getExpiryStatus(item.expiryDate).label}
                      </span>
                    </td>

                    <td style={styles.td}>{item.manufacturer || '-'}</td>

                    <td style={{ ...styles.td, color: item.mrp ? '#10b981' : '#64748b', fontWeight: item.mrp ? '600' : 'normal' }}>
                      {item.mrp ? `₹${parseFloat(item.mrp).toFixed(2)}` : '-'}
                    </td>

                    <td style={{ ...styles.td, fontWeight: '600', color: item.quantity <= 10 ? '#ef4444' : '#10b981' }}>
                      {item.quantity || 0}
                    </td>

                    <td style={styles.td}>₹{parseFloat(item.amount || 0).toFixed(2)}</td>

                    <td style={styles.td}>
                      <div style={styles.actionButtons}>
                        <button
                          style={styles.editButton}
                          onClick={() => handleEditClick(item)}
                          title="Edit"
                        >
                          <Edit size={isMobile ? 14 : 16} />
                        </button>
                        <button
                          style={styles.deleteButton}
                          onClick={() => handleDelete(item.id)}
                          title="Delete"
                        >
                          <Trash2 size={isMobile ? 14 : 16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {totalItems > 0 && (
        <div style={paginationStyles.container}>
          <div style={paginationStyles.info}>
            Showing page {currentPage} of {totalPages} | Total items: {totalItems}
          </div>

          <div style={paginationStyles.controls}>
            <button
              onClick={goToPreviousPage}
              disabled={currentPage === 1}
              style={{
                ...paginationStyles.button,
                ...(currentPage === 1 ? paginationStyles.disabledButton : {})
              }}
            >
              <ChevronLeft size={isMobile ? 14 : 16} />
            </button>

            <div style={paginationStyles.pageNumbers}>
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
                      onClick={() => paginate(pageNumber)}
                      style={{
                        ...paginationStyles.button,
                        ...(currentPage === pageNumber ? paginationStyles.activeButton : {})
                      }}
                    >
                      {pageNumber}
                    </button>
                  );
                } else if (
                  pageNumber === currentPage - 3 ||
                  pageNumber === currentPage + 3
                ) {
                  return <span key={pageNumber} style={{ color: '#64748b', padding: '0 4px' }}>...</span>;
                }
                return null;
              })}
            </div>

            <button
              onClick={goToNextPage}
              disabled={currentPage === totalPages}
              style={{
                ...paginationStyles.button,
                ...(currentPage === totalPages ? paginationStyles.disabledButton : {})
              }}
            >
              <ChevronRight size={isMobile ? 14 : 16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}