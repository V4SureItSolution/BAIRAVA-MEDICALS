// ItemsByTypePage.jsx
import React, { useEffect, useState } from "react";
import {
  Download, Upload, Trash2, Search, RefreshCw,
  ArrowLeft, Package, Grid, List, Edit2, X,
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight
} from "lucide-react";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import axios from "axios";
import { parseExpiryDate, formatExpiryMonthYear, isPackableForm } from "../utils/medicinePackaging";

const API_URL = "http://localhost:5000/api/products";
const ITEMS_PER_PAGE = 9;

export default function ItemsByTypePage() {
  const [items, setItems] = useState([]);
  const [types, setTypes] = useState([]);
  const [selectedType, setSelectedType] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });
  const [viewMode, setViewMode] = useState("types"); // 'types' or 'products'

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);

  // Edit modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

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

  // ================= LOAD FROM BACKEND =================
  useEffect(() => {
    loadProducts();
  }, []);

  // Reset to first page when type changes or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedType, search]);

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

  const loadProducts = async () => {
    setLoading(true);
    try {
      let productsArray = [];
      let pageNum = 1;
      let totalPagesToFetch = 1;

      do {
        const res = await axios.get(`${API_URL}?page=${pageNum}&per_page=1000`);
        const data = res.data;

        if (data && data.items && Array.isArray(data.items)) {
          productsArray = productsArray.concat(data.items);
          totalPagesToFetch = data.pages || 1;
        } else if (Array.isArray(data)) {
          productsArray = data;
          break;
        } else if (data && data.data && Array.isArray(data.data)) {
          productsArray = data.data;
          break;
        } else {
          console.warn('Unexpected API response format:', data);
          break;
        }
        pageNum += 1;
      } while (pageNum <= totalPagesToFetch);

      // Calculate values for each product and ensure valid items
      const processedItems = productsArray
        .filter(item => item && item.id) // Filter out invalid items
        .map(item => calculateValues(item));

      setItems(processedItems);

      // Extract unique types safely
      const uniqueTypes = [...new Set(processedItems
        .map(item => item.type || '')
        .filter(type => type && type.trim() !== '')
      )].sort();

      setTypes(uniqueTypes);

      if (processedItems.length > 0) {
        showMessage("success", `Loaded ${processedItems.length} products successfully!`);
      }
    } catch (err) {
      console.error("Error fetching products:", err);
      showMessage("error", "Failed to load products");
    } finally {
      setLoading(false);
    }
  };

  // ================= AUTO CALCULATION =================
  const calculateValues = (item) => {
    // Safely parse values with defaults
    const buy = parseFloat(item.buyPrice) || 0;
    const sell = parseFloat(item.sellPrice) || 0;
    const qty = parseInt(item.quantity) || 0;

    const profitPercent = buy > 0 ? (((sell - buy) / buy) * 100).toFixed(2) : "0.00";
    const amount = (sell * qty).toFixed(2);

    return {
      ...item,
      id: item.id, // Explicitly preserve ID
      name: item.name || '',
      model: item.model || '',
      type: item.type || '',
      watts: item.watts || '',
      buyPrice: buy,
      sellPrice: sell,
      quantity: qty,
      profitPercent,
      amount,
    };
  };

  // ================= HANDLE TYPE CLICK =================
  const handleTypeClick = (type) => {
    setSelectedType(type);
    setViewMode("products");
    setSearch("");
    setCurrentPage(1);
  };

  // ================= BACK TO TYPES VIEW =================
  const handleBackToTypes = () => {
    setSelectedType(null);
    setViewMode("types");
    setSearch("");
    setCurrentPage(1);
  };

  // ================= OPEN EDIT MODAL =================
  const handleEditItem = (item) => {
    if (!item) return;
    setEditingItem({ ...item });
    setShowEditModal(true);
  };

  // ================= HANDLE EDIT CHANGE =================
  const handleEditChange = (field, value) => {
    setEditingItem(prev => {
      if (!prev) return prev;
      const updated = { ...prev, [field]: value };
      return calculateValues(updated);
    });
  };

  // ================= SAVE EDIT =================
  const handleSaveEdit = async () => {
    if (!editingItem || !editingItem.id) return;

    setSaving(true);
    try {
      const productData = {
        name: editingItem.name || '',
        model: editingItem.model || '',
        type: editingItem.type || '',
        watts: editingItem.watts || '',
        buyPrice: parseFloat(editingItem.buyPrice) || 0,
        sellPrice: parseFloat(editingItem.sellPrice) || 0,
        quantity: parseInt(editingItem.quantity) || 0,
      };

      await axios.put(`${API_URL}/${editingItem.id}`, productData);

      // Update local state
      const updatedItem = calculateValues({ ...editingItem, ...productData });
      setItems(prev => prev.map(item =>
        item.id === editingItem.id ? updatedItem : item
      ));

      // Update types if type changed
      const updatedTypes = [...new Set(items
        .map(item => item.id === editingItem.id ? editingItem.type : item.type)
        .filter(type => type && type.trim() !== '')
      )].sort();
      setTypes(updatedTypes);

      setShowEditModal(false);
      setEditingItem(null);
      showMessage("success", "Product updated successfully!");
    } catch (err) {
      console.error("Update error:", err);
      showMessage("error", `Failed to update: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  // ================= DELETE ITEM =================
  const handleDelete = async (id) => {
    if (!id) return;
    if (!window.confirm("Are you sure you want to delete this item?")) return;

    try {
      await axios.delete(`${API_URL}/${id}`);

      // Remove from items
      const updatedItems = items.filter(item => item.id !== id);
      setItems(updatedItems);

      // Update types
      const updatedTypes = [...new Set(updatedItems
        .map(item => item.type || '')
        .filter(type => type && type.trim() !== '')
      )].sort();
      setTypes(updatedTypes);

      // If current type has no items, go back to types view
      if (selectedType) {
        const typeStillExists = updatedItems.some(item => item.type === selectedType);
        if (!typeStillExists) {
          setSelectedType(null);
          setViewMode("types");
        }
      }

      // Adjust current page if needed
      const filteredCount = getFilteredItems(updatedItems).length;
      const totalPages = Math.ceil(filteredCount / ITEMS_PER_PAGE);
      if (currentPage > totalPages) {
        setCurrentPage(Math.max(1, totalPages));
      }

      showMessage("success", "Item deleted successfully");
    } catch (err) {
      console.error("Delete error:", err);
      showMessage("error", `Failed to delete: ${err.message}`);
    }
  };

  // ================= EXPORT TO EXCEL =================
  const handleExport = () => {
    try {
      const dataToExport = selectedType
        ? items.filter(item => item.type === selectedType)
        : items;

      if (dataToExport.length === 0) {
        showMessage("info", "No data to export");
        return;
      }

      const exportData = dataToExport.map(item => {
        const packSizeVal = Math.max(1, Number(item.packSize || 1));
        const unitSell = parseFloat(item.sellPrice || item.mrp || 0);
        const unitMrp = parseFloat(item.mrp || item.sellPrice || 0);
        const packMrpVal = item.packMrp ? parseFloat(item.packMrp) : Number((unitMrp * packSizeVal).toFixed(2));
        const packBuyVal = item.packBuyPrice ? parseFloat(item.packBuyPrice) : Number((parseFloat(item.buyPrice || 0) * packSizeVal).toFixed(2));
        const packageLabel = isPackableForm(item.type, packSizeVal) ? `1×${packSizeVal}'s` : 'Unit (1)';
        return {
          'ID': item.id || '',
          'Name': item.name || '',
          'Supplier': item.supplierName || '',
          'Strength': item.model || '',
          'Form': item.type || '',
          'Package': packageLabel,
          'Batch No': item.batchNo || '',
          'Expiry': formatExpiryMonthYear(item.expiryDate) || '',
          'Manufacturer': item.manufacturer || '',
          'Buy Price (Unit)': parseFloat(item.buyPrice || 0),
          'Pack Buy Price': packBuyVal,
          'MRP': packMrpVal,
          'Sell Price': unitSell,
          'Qty': Number(item.quantity || 0),
          'Profit %': Number(parseFloat(item.profitPercent || 0).toFixed(2)),
          'Total': Number((unitSell * (item.quantity || 0)).toFixed(2))
        };
      });

      const worksheet = XLSX.utils.json_to_sheet(exportData);
      for (let r = 1; r <= exportData.length; r++) {
        const totalCellRef = XLSX.utils.encode_cell({ r, c: 15 });
        if (worksheet[totalCellRef]) {
          worksheet[totalCellRef].t = 'n';
          worksheet[totalCellRef].z = '0.00';
        }
      }
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Products");

      // Auto-size columns
      const wscols = [
        { wch: 8 }, { wch: 24 }, { wch: 18 }, { wch: 14 }, { wch: 12 },
        { wch: 12 }, { wch: 14 }, { wch: 10 }, { wch: 16 }, { wch: 15 },
        { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 12 }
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
      const filename = selectedType
        ? `Products_${selectedType.replace(/[^a-z0-9]/gi, '_')}_${date}.xlsx`
        : `All_Products_${date}.xlsx`;

      saveAs(file, filename);

      showMessage("success", `Exported ${exportData.length} items successfully!`);
    } catch (err) {
      console.error("Export error:", err);
      showMessage("error", "Failed to export");
    }
  };

  const getExpiryStatus = (expiryDate) => {
    if (!expiryDate) return { color: 'inherit', label: '' };
    const expiry = parseExpiryDate(expiryDate);
    if (!expiry) return { color: 'inherit', label: '' };
    const today = new Date();
    const diffTime = expiry - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) return { color: '#ef4444', label: '(EXPIRED)', weight: 'bold' };
    if (diffDays < 30) return { color: '#f59e0b', label: '(Expiring Soon)', weight: 'bold' };
    return { color: 'inherit', label: '' };
  };

  // ================= FILTER ITEMS =================
  const getFilteredItems = (itemsList = items) => {
    let filtered = itemsList;

    if (selectedType) {
      filtered = filtered.filter(item => item.type === selectedType);
    }

    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(item =>
        (item.name || '').toLowerCase().includes(searchLower) ||
        (item.model || '').toLowerCase().includes(searchLower) ||
        (item.watts || '').toString().includes(search)
      );
    }

    return filtered;
  };

  // ================= PAGINATION FUNCTIONS =================
  const getPaginatedItems = () => {
    const filtered = getFilteredItems();
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
    const endIndex = startIndex + ITEMS_PER_PAGE;
    return filtered.slice(startIndex, endIndex);
  };

  const getTotalPages = () => {
    const filtered = getFilteredItems();
    return Math.ceil(filtered.length / ITEMS_PER_PAGE);
  };

  const handlePageChange = (page) => {
    const totalPages = getTotalPages();
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
    }
  };

  const handleFirstPage = () => handlePageChange(1);
  const handleLastPage = () => handlePageChange(getTotalPages());
  const handlePrevPage = () => handlePageChange(currentPage - 1);
  const handleNextPage = () => handlePageChange(currentPage + 1);

  // ================= GET STATS FOR TYPE =================
  const getTypeStats = (type) => {
    const typeItems = items.filter(item => item.type === type);
    const totalItems = typeItems.length;
    const totalValue = typeItems.reduce((sum, item) =>
      sum + (parseFloat(item.amount) || 0), 0
    ).toFixed(2);
    const totalQuantity = typeItems.reduce((sum, item) =>
      sum + (item.quantity || 0), 0
    );

    return { totalItems, totalValue, totalQuantity };
  };

  // ================= DARK STYLES =================
  const styles = {
    container: {
      padding: isMobile ? "12px" : "60px",
      backgroundColor: "#111827",
      minHeight: "100vh",
      color: "#f9fafb",
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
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
      fontSize: isMobile ? '18px' : '28px',
      fontWeight: '600',
      margin: 0,
      display: 'flex',
      alignItems: 'center',
      gap: isMobile ? '6px' : '10px',
    },
    backButton: {
      background: 'none',
      border: 'none',
      color: '#9ca3af',
      cursor: 'pointer',
      padding: isMobile ? '6px' : '8px',
      borderRadius: '6px',
      display: 'flex',
      alignItems: 'center',
      gap: '5px',
      fontSize: isMobile ? '12px' : '14px',
      transition: 'all 0.2s',
    },
    refreshButton: {
      background: 'none',
      border: 'none',
      color: '#9ca3af',
      cursor: 'pointer',
      padding: isMobile ? '6px' : '8px',
      borderRadius: '6px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'all 0.2s',
    },
    buttonGroup: {
      display: 'flex',
      gap: isMobile ? '6px' : '10px',
      flexWrap: 'wrap',
    },
    button: {
      display: 'flex',
      alignItems: 'center',
      gap: isMobile ? '4px' : '6px',
      padding: isMobile ? '6px 10px' : '8px 14px',
      borderRadius: '6px',
      backgroundColor: '#1f2937',
      color: '#f9fafb',
      border: '1px solid #374151',
      cursor: 'pointer',
      fontSize: isMobile ? '12px' : '14px',
      fontWeight: '500',
      transition: 'all 0.2s',
      flex: isMobile ? '1' : 'auto',
      justifyContent: 'center',
    },
    viewToggle: {
      display: 'flex',
      gap: '5px',
      marginRight: isMobile ? '0' : '10px',
      flex: isMobile ? '1' : 'auto',
    },
    viewButton: {
      padding: isMobile ? '6px 10px' : '8px',
      borderRadius: '6px',
      backgroundColor: '#1f2937',
      border: '1px solid #374151',
      color: '#9ca3af',
      cursor: 'pointer',
      transition: 'all 0.2s',
      flex: isMobile ? '1' : 'auto',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    },
    activeViewButton: {
      backgroundColor: '#6366f1',
      color: '#fff',
      borderColor: '#6366f1',
    },
    searchContainer: {
      marginBottom: isMobile ? '15px' : '30px',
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
      backgroundColor: '#1f2937',
      border: '1px solid #374151',
      color: '#fff',
      borderRadius: '6px',
      fontSize: isMobile ? '13px' : '14px',
      outline: 'none',
      transition: 'all 0.2s',
      boxSizing: 'border-box',
    },

    // Types Grid Styles
    typesGrid: {
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(300px, 1fr))',
      gap: isMobile ? '12px' : '20px',
      marginTop: '20px',
    },
    typeCard: {
      backgroundColor: '#1f2937',
      borderRadius: '12px',
      padding: isMobile ? '16px' : '24px',
      border: '1px solid #374151',
      cursor: 'pointer',
      transition: 'all 0.2s',
      position: 'relative',
      overflow: 'hidden',
    },
    typeIcon: {
      width: isMobile ? '40px' : '48px',
      height: isMobile ? '40px' : '48px',
      borderRadius: '12px',
      backgroundColor: '#374151',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: isMobile ? '12px' : '16px',
    },
    typeName: {
      fontSize: isMobile ? '18px' : '20px',
      fontWeight: '600',
      marginBottom: isMobile ? '10px' : '12px',
      color: '#f9fafb',
    },
    typeStats: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: isMobile ? '8px' : '12px',
      marginBottom: isMobile ? '12px' : '16px',
    },
    statItem: {
      backgroundColor: '#111827',
      padding: isMobile ? '8px' : '10px',
      borderRadius: '8px',
      textAlign: 'center',
    },
    statLabel: {
      fontSize: isMobile ? '10px' : '11px',
      color: '#9ca3af',
      marginBottom: '4px',
      textTransform: 'uppercase',
    },
    statValue: {
      fontSize: isMobile ? '14px' : '16px',
      fontWeight: '600',
      color: '#f9fafb',
    },
    typeFooter: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderTop: '1px solid #374151',
      paddingTop: isMobile ? '12px' : '16px',
    },
    productCount: {
      color: '#9ca3af',
      fontSize: isMobile ? '12px' : '13px',
    },
    viewLink: {
      color: '#6366f1',
      fontSize: isMobile ? '12px' : '13px',
      fontWeight: '500',
    },

    // Products Table Styles
    tableContainer: {
      overflowX: 'auto',
      borderRadius: '8px',
      border: '1px solid #374151',
      marginTop: '20px',
      margin: '0 -6px',
      padding: '0 6px',
    },
    table: {
      width: '100%',
      borderCollapse: 'collapse',
      backgroundColor: '#1f2937',
      minWidth: isMobile ? '900px' : '1000px',
    },
    th: {
      backgroundColor: '#374151',
      padding: isMobile ? '8px 6px' : '12px',
      textAlign: 'left',
      color: '#f3f4f6',
      fontWeight: '500',
      fontSize: isMobile ? '11px' : '13px',
      whiteSpace: 'nowrap',
    },
    td: {
      padding: isMobile ? '8px 6px' : '12px',
      borderTop: '1px solid #374151',
      color: '#f9fafb',
      fontSize: isMobile ? '12px' : '14px',
    },
    productInfo: {
      display: 'flex',
      flexDirection: 'column',
      gap: '4px',
    },
    productName: {
      fontWeight: '500',
      color: '#f9fafb',
      fontSize: isMobile ? '13px' : 'inherit',
    },
    productModel: {
      fontSize: isMobile ? '11px' : '12px',
      color: '#9ca3af',
    },
    priceInfo: {
      display: 'flex',
      flexDirection: 'column',
      gap: '2px',
    },
    buyPrice: {
      fontSize: isMobile ? '11px' : '12px',
      color: '#9ca3af',
    },
    sellPrice: {
      fontWeight: '500',
      color: '#4ade80',
      fontSize: isMobile ? '13px' : 'inherit',
    },
    quantity: {
      fontWeight: '600',
      color: '#f9fafb',
      fontSize: isMobile ? '13px' : 'inherit',
    },
    profitBadge: {
      display: 'inline-block',
      padding: '2px 8px',
      borderRadius: '12px',
      fontSize: isMobile ? '10px' : '12px',
      fontWeight: '500',
    },
    profitPositive: {
      backgroundColor: 'rgba(74, 222, 128, 0.2)',
      color: '#4ade80',
    },
    profitNegative: {
      backgroundColor: 'rgba(248, 113, 113, 0.2)',
      color: '#f87171',
    },
    actionButtons: {
      display: 'flex',
      gap: '6px',
    },
    iconButton: {
      background: 'none',
      border: 'none',
      cursor: 'pointer',
      padding: isMobile ? '4px' : '6px',
      borderRadius: '4px',
      color: '#9ca3af',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'all 0.2s',
    },
    editButton: {
      color: '#6366f1',
    },
    deleteButton: {
      color: '#ef4444',
    },

    // Pagination Styles
    paginationContainer: {
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row',
      justifyContent: 'space-between',
      alignItems: isMobile ? 'center' : 'center',
      marginTop: '20px',
      padding: '12px 0',
      gap: isMobile ? '12px' : '0',
    },
    paginationInfo: {
      color: '#9ca3af',
      fontSize: isMobile ? '12px' : '14px',
      textAlign: isMobile ? 'center' : 'left',
    },
    paginationControls: {
      display: 'flex',
      gap: isMobile ? '4px' : '8px',
      alignItems: 'center',
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
    paginationButton: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: isMobile ? '6px 8px' : '8px 12px',
      backgroundColor: '#1f2937',
      border: '1px solid #374151',
      color: '#f9fafb',
      borderRadius: '6px',
      cursor: 'pointer',
      fontSize: isMobile ? '12px' : '14px',
      minWidth: isMobile ? '30px' : '36px',
      transition: 'all 0.2s',
    },
    paginationButtonDisabled: {
      opacity: 0.5,
      cursor: 'not-allowed',
    },
    paginationButtonActive: {
      backgroundColor: '#6366f1',
      borderColor: '#6366f1',
    },
    pageNumbers: {
      display: 'flex',
      gap: isMobile ? '3px' : '4px',
      flexWrap: 'wrap',
    },

    // Modal Styles
    modalOverlay: {
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.7)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 1000,
      padding: '15px',
    },
    modalContent: {
      backgroundColor: '#1f2937',
      padding: isMobile ? '16px' : '24px',
      borderRadius: '12px',
      width: '95%',
      maxWidth: '500px',
      border: '1px solid #374151',
      maxHeight: '90vh',
      overflow: 'auto',
    },
    modalHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '20px',
    },
    modalTitle: {
      fontSize: isMobile ? '18px' : '20px',
      fontWeight: '600',
      color: '#f9fafb',
    },
    closeButton: {
      background: 'none',
      border: 'none',
      color: '#9ca3af',
      cursor: 'pointer',
      padding: '4px',
      borderRadius: '4px',
      transition: 'all 0.2s',
    },
    formGroup: {
      marginBottom: isMobile ? '12px' : '16px',
    },
    label: {
      display: 'block',
      marginBottom: '6px',
      fontSize: isMobile ? '12px' : '13px',
      color: '#9ca3af',
    },
    input: {
      width: '100%',
      padding: isMobile ? '8px 10px' : '10px',
      backgroundColor: '#111827',
      border: '1px solid #374151',
      color: '#fff',
      borderRadius: '6px',
      fontSize: isMobile ? '13px' : '14px',
      outline: 'none',
      transition: 'all 0.2s',
      boxSizing: 'border-box',
    },
    modalFooter: {
      display: 'flex',
      justifyContent: 'flex-end',
      gap: '10px',
      marginTop: '24px',
      flexWrap: 'wrap',
    },
    message: {
      padding: isMobile ? '10px 15px' : '12px 20px',
      borderRadius: '6px',
      marginBottom: '20px',
      fontSize: isMobile ? '13px' : '14px',
      fontWeight: '500',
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
      padding: '60px',
      color: '#9ca3af',
    },
    emptyState: {
      textAlign: 'center',
      padding: '60px',
      color: '#9ca3af',
      fontStyle: 'italic',
    },
  };

  // Edit Modal Component
  const EditModal = () => {
    if (!editingItem) return null;

    return (
      <div style={styles.modalOverlay} onClick={(e) => {
        if (e.target === e.currentTarget) setShowEditModal(false);
      }}>
        <div style={styles.modalContent}>
          <div style={styles.modalHeader}>
            <h3 style={styles.modalTitle}>Edit Product</h3>
            <button
              style={styles.closeButton}
              onClick={() => setShowEditModal(false)}
            >
              <X size={isMobile ? 18 : 20} />
            </button>
          </div>

          <div style={styles.formGroup}>
            <label style={styles.label}>Name *</label>
            <input
              style={styles.input}
              value={editingItem.name || ''}
              onChange={(e) => handleEditChange('name', e.target.value)}
              placeholder="Product name"
            />
          </div>

          <div style={styles.formGroup}>
            <label style={styles.label}>Strength</label>
            <input
              style={styles.input}
              value={editingItem.model || ''}
              onChange={(e) => handleEditChange('model', e.target.value)}
              placeholder="Model"
            />
          </div>

          <div style={styles.formGroup}>
            <label style={styles.label}>Type</label>
            <input
              style={styles.input}
              value={editingItem.type || ''}
              onChange={(e) => handleEditChange('type', e.target.value)}
              placeholder="Type"
            />
          </div>

          <div style={styles.formGroup}>
            <label style={styles.label}>Sell Price (₹)</label>
            <input
              style={styles.input}
              type="number"
              min="0"
              step="0.01"
              value={editingItem.sellPrice || ''}
              onChange={(e) => handleEditChange('sellPrice', e.target.value)}
              placeholder="0.00"
            />
          </div>

          <div style={styles.formGroup}>
            <label style={styles.label}>Quantity</label>
            <input
              style={styles.input}
              type="number"
              min="0"
              step="1"
              value={editingItem.quantity || ''}
              onChange={(e) => handleEditChange('quantity', e.target.value)}
              placeholder="0"
            />
          </div>

          <div style={styles.modalFooter}>
            <button
              style={styles.button}
              onClick={() => setShowEditModal(false)}
            >
              Cancel
            </button>
            <button
              style={{ ...styles.button, backgroundColor: '#6366f1', borderColor: '#6366f1', color: '#fff' }}
              onClick={handleSaveEdit}
              disabled={saving}
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Pagination Component
  const Pagination = () => {
    const totalPages = getTotalPages();
    const filteredItems = getFilteredItems();

    if (totalPages <= 1 || filteredItems.length === 0) return null;

    const startItem = ((currentPage - 1) * ITEMS_PER_PAGE) + 1;
    const endItem = Math.min(currentPage * ITEMS_PER_PAGE, filteredItems.length);

    // Generate page numbers to display
    const getPageNumbers = () => {
      const pages = [];
      const maxVisiblePages = 5;

      if (totalPages <= maxVisiblePages) {
        for (let i = 1; i <= totalPages; i++) {
          pages.push(i);
        }
      } else {
        if (currentPage <= 3) {
          for (let i = 1; i <= 4; i++) pages.push(i);
          pages.push('...');
          pages.push(totalPages);
        } else if (currentPage >= totalPages - 2) {
          pages.push(1);
          pages.push('...');
          for (let i = totalPages - 3; i <= totalPages; i++) pages.push(i);
        } else {
          pages.push(1);
          pages.push('...');
          for (let i = currentPage - 1; i <= currentPage + 1; i++) pages.push(i);
          pages.push('...');
          pages.push(totalPages);
        }
      }

      return pages;
    };

    return (
      <div style={styles.paginationContainer}>
        <div style={styles.paginationInfo}>
          Showing {startItem} to {endItem} of {filteredItems.length} items
        </div>
        <div style={styles.paginationControls}>
          <button
            style={{
              ...styles.paginationButton,
              ...(currentPage === 1 ? styles.paginationButtonDisabled : {})
            }}
            onClick={handleFirstPage}
            disabled={currentPage === 1}
            title="First Page"
          >
            <ChevronsLeft size={isMobile ? 14 : 16} />
          </button>
          <button
            style={{
              ...styles.paginationButton,
              ...(currentPage === 1 ? styles.paginationButtonDisabled : {})
            }}
            onClick={handlePrevPage}
            disabled={currentPage === 1}
            title="Previous Page"
          >
            <ChevronLeft size={isMobile ? 14 : 16} />
          </button>

          <div style={styles.pageNumbers}>
            {getPageNumbers().map((page, index) => (
              page === '...' ? (
                <span key={`ellipsis-${index}`} style={{ padding: isMobile ? '6px 8px' : '8px 12px', color: '#9ca3af' }}>...</span>
              ) : (
                <button
                  key={page}
                  style={{
                    ...styles.paginationButton,
                    ...(currentPage === page ? styles.paginationButtonActive : {})
                  }}
                  onClick={() => handlePageChange(page)}
                >
                  {page}
                </button>
              )
            ))}
          </div>

          <button
            style={{
              ...styles.paginationButton,
              ...(currentPage === totalPages ? styles.paginationButtonDisabled : {})
            }}
            onClick={handleNextPage}
            disabled={currentPage === totalPages}
            title="Next Page"
          >
            <ChevronRight size={isMobile ? 14 : 16} />
          </button>
          <button
            style={{
              ...styles.paginationButton,
              ...(currentPage === totalPages ? styles.paginationButtonDisabled : {})
            }}
            onClick={handleLastPage}
            disabled={currentPage === totalPages}
            title="Last Page"
          >
            <ChevronsRight size={isMobile ? 14 : 16} />
          </button>
        </div>
      </div>
    );
  };

  const filteredItems = getFilteredItems();
  const paginatedItems = getPaginatedItems();

  return (
    <div style={styles.container}>
      {/* Edit Modal */}
      {showEditModal && <EditModal />}

      {/* Header */}
      <div style={styles.header}>
        <div style={styles.headerTitle}>
          {viewMode === "products" && (
            <button style={styles.backButton} onClick={handleBackToTypes}>
              <ArrowLeft size={isMobile ? 16 : 18} /> {!isMobile && "Back to Types"}
            </button>
          )}
          <h1 style={styles.title}>
            <Package size={isMobile ? 22 : 28} color="#6366f1" />
            {isMobile ? (viewMode === "products" ? selectedType || '' : "Types") : (viewMode === "products" ? `${selectedType || ''} Products` : "Products by Type")}
          </h1>
          <button
            style={styles.refreshButton}
            onClick={loadProducts}
            title="Refresh"
          >
            <RefreshCw size={isMobile ? 16 : 18} />
          </button>
        </div>

        <div style={styles.buttonGroup}>
          <div style={styles.viewToggle}>
            <button
              style={{
                ...styles.viewButton,
                ...(viewMode === "types" ? styles.activeViewButton : {})
              }}
              onClick={handleBackToTypes}
              title="Grid View"
              disabled={viewMode === "types"}
            >
              <Grid size={isMobile ? 16 : 18} />
            </button>
            <button
              style={{
                ...styles.viewButton,
                ...(viewMode === "products" ? styles.activeViewButton : {})
              }}
              onClick={() => selectedType && setViewMode("products")}
              title="List View"
              disabled={!selectedType}
            >
              <List size={isMobile ? 16 : 18} />
            </button>
          </div>

          <button style={styles.button} onClick={handleExport}>
            <Download size={isMobile ? 14 : 16} /> {isMobile ? "" : "Export"}
          </button>
        </div>
      </div>

      {/* Messages */}
      {message.text && (
        <div style={{
          ...styles.message,
          ...(message.type === "success" ? styles.successMessage :
            message.type === "error" ? styles.errorMessage :
              styles.infoMessage)
        }}>
          {message.text}
        </div>
      )}

      {/* Search */}
      <div style={styles.searchContainer}>
        <div style={styles.searchWrapper}>
          <Search size={isMobile ? 14 : 16} style={styles.searchIcon} />
          <input
            type="text"
            placeholder={viewMode === "products" ? "Search by name, model, or watts..." : "Search types..."}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={styles.searchInput}
          />
        </div>
        <span style={{ color: "#9ca3af", fontSize: isMobile ? "12px" : "13px" }}>
          {viewMode === "products"
            ? `${filteredItems.length} product(s)`
            : `${types.length} type(s)`
          }
        </span>
      </div>

      {/* Content */}
      {loading ? (
        <div style={styles.loadingOverlay}>Loading products...</div>
      ) : viewMode === "types" ? (
        // Types Grid View
        types.length === 0 ? (
          <div style={styles.emptyState}>
            No product types found. Add types to your products to see them here.
          </div>
        ) : (
          <div style={styles.typesGrid}>
            {types
              .filter(type => type.toLowerCase().includes(search.toLowerCase()))
              .map((type) => {
                const stats = getTypeStats(type);
                return (
                  <div
                    key={type}
                    style={styles.typeCard}
                    onClick={() => handleTypeClick(type)}
                    onMouseEnter={(e) => {
                      if (!isMobile) {
                        e.currentTarget.style.transform = 'translateY(-2px)';
                        e.currentTarget.style.borderColor = '#6366f1';
                        e.currentTarget.style.boxShadow = '0 4px 20px rgba(99, 102, 241, 0.2)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = '';
                      e.currentTarget.style.borderColor = '#374151';
                      e.currentTarget.style.boxShadow = '';
                    }}
                  >
                    <div style={styles.typeIcon}>
                      <Package size={isMobile ? 20 : 24} color="#6366f1" />
                    </div>
                    <h3 style={styles.typeName}>{type}</h3>

                    <div style={styles.typeStats}>
                      <div style={styles.statItem}>
                        <div style={styles.statLabel}>Products</div>
                        <div style={styles.statValue}>{stats.totalItems}</div>
                      </div>
                      <div style={styles.statItem}>
                        <div style={styles.statLabel}>Quantity</div>
                        <div style={styles.statValue}>{stats.totalQuantity}</div>
                      </div>
                    </div>

                    <div style={styles.typeFooter}>
                      <span style={styles.productCount}>
                        Total: ₹{stats.totalValue}
                      </span>
                      <span style={styles.viewLink}>View Products →</span>
                    </div>
                  </div>
                );
              })}
          </div>
        )
      ) : (
        // Products Table View
        <>
          <div style={styles.tableContainer}>
            {filteredItems.length === 0 ? (
              <div style={styles.emptyState}>
                {search
                  ? "No products match your search"
                  : `No products found in type "${selectedType || ''}"`
                }
              </div>
            ) : (
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Name</th>
                    <th style={styles.th}>Strength</th>
                    <th style={styles.th}>Form</th>
                    <th style={styles.th}>Batch No</th>
                    <th style={styles.th}>Expiry</th>
                    <th style={styles.th}>Manufacturer</th>
                    <th style={{ ...styles.th, color: '#10b981' }}>MRP (₹)</th>
                    <th style={styles.th}>Qty</th>
                    <th style={styles.th}>Total (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedItems.map((item) => (
                    <tr key={item.id}>
                      <td style={styles.td}>
                        <div style={styles.productInfo}>
                          <span style={styles.productName}>{item.name || '-'}</span>
                        </div>
                      </td>

                      <td style={styles.td}>
                        <span style={styles.productModel}>{item.model || '-'}</span>
                      </td>

                      <td style={styles.td}>
                        <span style={{
                          padding: '2px 6px',
                          borderRadius: '4px',
                          backgroundColor: '#374151',
                          fontSize: isMobile ? '10px' : '11px',
                          color: '#f9fafb',
                        }}>
                          {item.type || '-'}
                        </span>
                      </td>

                      <td style={styles.td}>{item.batchNo || '-'}</td>

                      <td style={styles.td}>
                        <span style={{
                          color: getExpiryStatus(item.expiryDate).color,
                          fontWeight: getExpiryStatus(item.expiryDate).weight || 'normal',
                          fontSize: isMobile ? '11px' : 'inherit',
                        }}>
                          {formatExpiryMonthYear(item.expiryDate) || '-'} {getExpiryStatus(item.expiryDate).label}
                        </span>
                      </td>

                      <td style={styles.td}>{item.manufacturer || '-'}</td>

                      <td style={{ ...styles.td, color: item.mrp ? '#10b981' : '#9ca3af', fontWeight: item.mrp ? '600' : 'normal' }}>
                        {item.mrp ? `₹${parseFloat(item.mrp).toFixed(2)}` : '-'}
                      </td>

                      <td style={styles.td}>
                        <span style={{
                          ...styles.quantity,
                          color: item.quantity <= 10 ? '#ef4444' : '#10b981',
                        }}>
                          {item.quantity}
                        </span>
                      </td>

                      <td style={styles.td}>
                        <span>₹{parseFloat(item.amount).toFixed(2)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination */}
          <Pagination />
        </>
      )}
    </div>
  );
}