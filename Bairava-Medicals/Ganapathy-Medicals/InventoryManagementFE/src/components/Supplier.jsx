import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { notifyInventorySync, subscribeInventorySync } from '../utils/inventorySync';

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
    discount: ''
  });

  // State for items list - now each supplier has their own items
  const [items, setItems] = useState([]);

  // State for current item form
  const [currentItem, setCurrentItem] = useState({
    name: '',
    type: '',
    model: '',
    watts: '',
    buyPrice: '',
    sellPrice: '',
    batchNo: '',
    expiryDate: '',
    hsnCode: '',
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

  const initialInvoiceState = {
    series: '',
    invoice_no: '',
    invoice_date: new Date().toISOString().split('T')[0],
    discount: 0,
    other_crdt: 0,
    coin_adj: 0,
    notes: '',
    items: [
      {
        product_name: '',
        quantity: 1,
        free_quantity: 0,
        batch_no: '',
        expiry_date: '',
        hsn_code: '',
        purchase_price: 0,
        sales_price: 0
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

  // Handle invoice item changes (with medicine autocomplete)
  const handleInvoiceItemChange = (index, field, value) => {
    const updatedItems = [...currentInvoice.items];
    updatedItems[index][field] = value;

    if (field === 'product_name') {
      const matched = existingProducts.find(
        p => p.name && p.name.toLowerCase() === value.toLowerCase().trim()
      );
      if (matched) {
        if (!updatedItems[index].purchase_price || updatedItems[index].purchase_price === 0) {
          updatedItems[index].purchase_price = matched.buyPrice || 0;
        }
        if (!updatedItems[index].sales_price || updatedItems[index].sales_price === 0) {
          updatedItems[index].sales_price = matched.sellPrice || matched.mrp || 0;
        }
        if (!updatedItems[index].batch_no && matched.batchNo) {
          updatedItems[index].batch_no = matched.batchNo;
        }
        if (!updatedItems[index].expiry_date && matched.expiryDate) {
          updatedItems[index].expiry_date = matched.expiryDate;
        }
        if (!updatedItems[index].hsn_code && matched.hsnCode) {
          updatedItems[index].hsn_code = matched.hsnCode;
        }
      }
    }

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
          quantity: 1,
          free_quantity: 0,
          batch_no: '',
          expiry_date: '',
          hsn_code: '',
          purchase_price: 0,
          sales_price: 0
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

  // Calculate invoice subtotal
  const calculateInvoiceSubtotal = () => {
    return currentInvoice.items.reduce((sum, item) => {
      const qty = parseFloat(item.quantity) || 0;
      const price = parseFloat(item.purchase_price) || 0;
      return sum + (qty * price);
    }, 0);
  };

  // Calculate invoice total with Discount, Other Cr/Dt, and Coin Adj.
  const calculateInvoiceTotal = () => {
    const sub = calculateInvoiceSubtotal();
    const disc = parseFloat(currentInvoice.discount) || 0;
    const crdt = parseFloat(currentInvoice.other_crdt) || 0;
    const coin = parseFloat(currentInvoice.coin_adj) || 0;
    return Math.max(0, sub - disc + crdt + coin);
  };

  // Open Add Invoice modal for selected supplier
  const openInvoicePopup = () => {
    setCurrentInvoice({
      ...initialInvoiceState,
      discount: selectedSupplier?.discount || 0
    });
    setShowInvoicePopup(true);
  };

  // Save supplier invoice and sync with medicines
  const saveInvoiceAndSync = async (e) => {
    e.preventDefault();
    if (!currentInvoice.invoice_no.trim()) {
      alert('Please enter Invoice Number.');
      return;
    }
    if (currentInvoice.items.length === 0 || !currentInvoice.items[0].product_name.trim()) {
      alert('Please enter at least one medicine item.');
      return;
    }

    try {
      setSavingInvoice(true);
      const payload = {
        supplier_id: selectedSupplier?.id,
        supplier_name: selectedSupplier?.company || selectedSupplier?.name,
        supplier_code: selectedSupplier?.supplier_code || selectedSupplier?.supplierCode || '',
        gstin: selectedSupplier?.gstin || '',
        series: currentInvoice.series,
        invoice_no: currentInvoice.invoice_no,
        invoice_date: currentInvoice.invoice_date,
        discount: parseFloat(currentInvoice.discount) || 0,
        other_crdt: parseFloat(currentInvoice.other_crdt) || 0,
        coin_adj: parseFloat(currentInvoice.coin_adj) || 0,
        notes: currentInvoice.notes,
        items: currentInvoice.items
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
  const handleSupplierChange = (e) => {
    const { name, value } = e.target;
    setCurrentSupplier(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Handle item input change (with medicine autocomplete)
  const handleItemChange = (e) => {
    const { name, value } = e.target;
    setCurrentItem(prev => {
      const updated = { ...prev, [name]: value };
      if (name === 'name' && !editingItemId) {
        const matched = existingProducts.find(
          p => p.name && p.name.toLowerCase() === value.toLowerCase().trim()
        );
        if (matched) {
          if (!updated.type && matched.type) updated.type = matched.type;
          if (!updated.model && matched.model) updated.model = matched.model;
          if (!updated.buyPrice && matched.buyPrice) updated.buyPrice = matched.buyPrice;
          if (!updated.sellPrice && (matched.sellPrice || matched.mrp)) {
            updated.sellPrice = matched.sellPrice || matched.mrp;
          }
          if (!updated.batchNo && matched.batchNo) updated.batchNo = matched.batchNo;
          if (!updated.expiryDate && matched.expiryDate) updated.expiryDate = matched.expiryDate;
          if (!updated.hsnCode && matched.hsnCode) updated.hsnCode = matched.hsnCode;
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

  // Save supplier and move to next step
  const saveSupplierAndNext = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);

      const supplierData = {
        name: currentSupplier.name || 'Unnamed Supplier',
        company: currentSupplier.company || 'Unnamed Company',
        email: currentSupplier.email || null,
        phone: currentSupplier.phone || null,
        address: currentSupplier.address || null,
        supplier_code: currentSupplier.supplier_code || null,
        gstin: currentSupplier.gstin || null,
        discount: parseFloat(currentSupplier.discount) || 0
      };

      console.log('Sending supplier data:', supplierData);

      const response = await api.post('/suppliers', supplierData);
      const data = response.data;
      console.log('Success response:', data);

      if (data.success) {
        const newSupplier = data.supplier;
        setSuppliers([...suppliers, newSupplier]);
        setSelectedSupplier(newSupplier);
        setShowSupplierPopup(false);
        setCurrentStep(2);
      }
    } catch (err) {
      console.error('Error creating supplier:', err);
      alert('Failed to create supplier. Please try again.');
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
        buy_price: parseFloat(currentItem.buyPrice) || 0,
        sell_price: parseFloat(currentItem.sellPrice) || 0,
        batch_no: currentItem.batchNo ? currentItem.batchNo.trim() : '',
        expiry_date: currentItem.expiryDate ? currentItem.expiryDate.trim() : '',
        hsn_code: currentItem.hsnCode ? currentItem.hsnCode.trim() : '',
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
          buyPrice: '',
          sellPrice: '',
          batchNo: '',
          expiryDate: '',
          hsnCode: '',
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
      buyPrice: item.buy_price ?? '',
      sellPrice: item.sell_price ?? '',
      batchNo: item.batch_no || '',
      expiryDate: item.expiry_date || '',
      hsnCode: item.hsn_code || '',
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
    setCurrentSupplier({
      name: '',
      email: '',
      phone: '',
      address: '',
      company: '',
      supplier_code: '',
      gstin: '',
      discount: ''
    });
    setShowSupplierPopup(true);
  };

  // Finish and reset
  const finishAndReset = () => {
    setCurrentStep(1);
    setSelectedSupplier(null);
    setCurrentSupplier({
      name: '',
      email: '',
      phone: '',
      address: '',
      company: '',
      supplier_code: '',
      gstin: '',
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
      buyPrice: '',
      sellPrice: '',
      batchNo: '',
      expiryDate: '',
      hsnCode: '',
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
                          ₹{(inv.discount || 0).toFixed(2)}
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
                            title="View Invoice Details"
                          >
                            👁️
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
                  {!isMobile && <th style={styles.th}>Strength</th>}
                  <th style={styles.th}>Buy Price</th>
                  <th style={styles.th}>Qty (Synced)</th>
                  {!isMobile && <th style={styles.th}>Attachment</th>}
                  <th style={styles.th}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {supplierItems.length === 0 ? (
                  <tr>
                    <td colSpan={isMobile ? 5 : 7} style={styles.emptyState}>
                      No items added yet. Click "Add Item" to add products.
                    </td>
                  </tr>
                ) : (
                  supplierItems.map(item => (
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
                      {!isMobile && <td style={styles.td}>
                        <span style={{ fontFamily: 'monospace' }}>{item.model || '—'}</span>
                      </td>}
                      <td style={styles.td}>
                        <span style={{ fontWeight: '600', color: '#10b981' }}>₹{(item.buy_price || 0).toFixed(2)}</span>
                      </td>
                      <td style={styles.td}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => adjustItemQuantity(item, -1)}
                            disabled={loading || (item.quantity || 0) <= 0}
                            title="Decrease quantity (deducts from Medicine page)"
                            style={{
                              width: '26px',
                              height: '26px',
                              borderRadius: '6px',
                              border: '1px solid #475569',
                              backgroundColor: '#0f172a',
                              color: (item.quantity || 0) <= 0 ? '#475569' : '#f87171',
                              cursor: (item.quantity || 0) <= 0 ? 'not-allowed' : 'pointer',
                              fontWeight: '700',
                              fontSize: '14px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            −
                          </button>
                          <span style={{ ...styles.quantityBadge, minWidth: '32px', textAlign: 'center', backgroundColor: '#0f172a', border: '1px solid #334155' }}>
                            {item.quantity || 0}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustItemQuantity(item, 1)}
                            disabled={loading}
                            title="Increase quantity (adds to Medicine page)"
                            style={{
                              width: '26px',
                              height: '26px',
                              borderRadius: '6px',
                              border: '1px solid #475569',
                              backgroundColor: '#0f172a',
                              color: '#34d399',
                              cursor: 'pointer',
                              fontWeight: '700',
                              fontSize: '14px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            +
                          </button>
                        </div>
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
                  ))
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
            <h2 style={styles.popupTitle}>Add New Supplier</h2>
            <div style={styles.popupSubtitle}>Fill in the supplier details below</div>
          </div>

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
                <label style={styles.label}>Phone</label>
                <input
                  type="tel"
                  name="phone"
                  value={currentSupplier.phone}
                  onChange={handleSupplierChange}
                  placeholder="e.g., +91 98765 43210"
                  style={styles.input}
                  disabled={loading}
                />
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
                {loading ? 'Saving...' : 'Next → Add Items'}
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
              <div style={styles.formGroup}>
                <label style={styles.label}>Item / Medicine Name *</label>
                <input
                  type="text"
                  name="name"
                  required
                  list="supplier-item-med-options"
                  value={currentItem.name}
                  onChange={handleItemChange}
                  placeholder="e.g., Paracetamol"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Type / Form</label>
                <input
                  type="text"
                  name="type"
                  value={currentItem.type}
                  onChange={handleItemChange}
                  placeholder="e.g., Tablet/Capsule"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Strength</label>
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
                <label style={styles.label}>Quantity *</label>
                <input
                  type="number"
                  name="quantity"
                  required
                  value={currentItem.quantity}
                  onChange={handleItemChange}
                  placeholder="e.g., 100"
                  min="0"
                  step="1"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Buy Price (₹)</label>
                <input
                  type="number"
                  name="buyPrice"
                  value={currentItem.buyPrice}
                  onChange={handleItemChange}
                  placeholder="e.g., 150"
                  min="0"
                  step="0.01"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Sell Price / MRP (₹)</label>
                <input
                  type="number"
                  name="sellPrice"
                  value={currentItem.sellPrice}
                  onChange={handleItemChange}
                  placeholder="e.g., 200"
                  min="0"
                  step="0.01"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Batch No</label>
                <input
                  type="text"
                  name="batchNo"
                  value={currentItem.batchNo}
                  onChange={handleItemChange}
                  placeholder="e.g., B1234"
                  style={styles.input}
                  disabled={loading}
                />
              </div>

              <div style={styles.formGroup}>
                <label style={styles.label}>Expiry Date</label>
                <input
                  type="date"
                  name="expiryDate"
                  value={currentItem.expiryDate}
                  onChange={handleItemChange}
                  style={styles.input}
                  disabled={loading}
                />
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
            width: isMobile ? "98%" : "1100px",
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

          <form onSubmit={saveInvoiceAndSync}>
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
                  type="text"
                  placeholder="e.g., A, B, GST, RET"
                  value={currentInvoice.series}
                  onChange={(e) =>
                    setCurrentInvoice((prev) => ({
                      ...prev,
                      series: e.target.value,
                    }))
                  }
                  style={styles.input}
                />
              </div>

              <div>
                <label style={styles.label}>Invoice No. *</label>
                <input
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
                  style={styles.input}
                />
              </div>

              <div>
                <label style={styles.label}>Invoice Date *</label>
                <input
                  type="date"
                  required
                  value={currentInvoice.invoice_date}
                  onChange={(e) =>
                    setCurrentInvoice((prev) => ({
                      ...prev,
                      invoice_date: e.target.value,
                    }))
                  }
                  style={styles.input}
                />
              </div>

              <div>
                <label style={styles.label}>Remarks / Notes</label>
                <input
                  type="text"
                  placeholder="Optional notes"
                  value={currentInvoice.notes}
                  onChange={(e) =>
                    setCurrentInvoice((prev) => ({
                      ...prev,
                      notes: e.target.value,
                    }))
                  }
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
                <strong>Inventory Stock Auto-Sync:</strong> Adding this invoice will automatically synchronize all medicine items below with the Pharmacy Inventory stock (updating Quantity, Buy Price, Sales Price, Batch No, Expiry Date, and HSN Code).
              </span>
            </div>

            {/* Medicine Autocomplete Datalist */}
            <datalist id="supplier-med-options">
              {existingProducts.map((p) => (
                <option
                  key={p.id}
                  value={p.name}
                  label={`₹${p.buyPrice || 0} Buy | ₹${p.sellPrice || p.mrp || 0} Sell | Batch: ${p.batchNo || 'N/A'}`}
                />
              ))}
            </datalist>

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
                  onClick={addInvoiceItemRow}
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
                }}
              >
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "950px" }}>
                  <thead>
                    <tr style={{ backgroundColor: "#1e293b" }}>
                      <th style={{ ...styles.th, width: "22%" }}>Medicine Name *</th>
                      <th style={{ ...styles.th, width: "8%" }}>Qty *</th>
                      <th style={{ ...styles.th, width: "8%" }}>Free Qty</th>
                      <th style={{ ...styles.th, width: "11%" }}>Batch No</th>
                      <th style={{ ...styles.th, width: "11%" }}>Expiry Date</th>
                      <th style={{ ...styles.th, width: "10%" }}>HSN Code</th>
                      <th style={{ ...styles.th, width: "11%" }}>Buy Price (₹) *</th>
                      <th style={{ ...styles.th, width: "11%" }}>Sell Price (₹)</th>
                      <th style={{ ...styles.th, width: "10%" }}>Total (₹)</th>
                      <th style={{ ...styles.th, width: "5%" }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentInvoice.items.map((item, index) => {
                      const rowTotal = (parseFloat(item.quantity) || 0) * (parseFloat(item.purchase_price) || 0);
                      return (
                        <tr key={index} style={{ borderBottom: "1px solid #1e293b" }}>
                          <td style={{ padding: "8px" }}>
                            <input
                              type="text"
                              required
                              list="supplier-med-options"
                              placeholder="Type medicine..."
                              value={item.product_name}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "product_name", e.target.value)
                              }
                              style={{ ...styles.input, padding: "8px 10px" }}
                            />
                          </td>
                          <td style={{ padding: "8px" }}>
                            <input
                              type="number"
                              required
                              min="1"
                              step="1"
                              value={item.quantity}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "quantity", e.target.value)
                              }
                              style={{ ...styles.input, padding: "8px 10px" }}
                            />
                          </td>
                          <td style={{ padding: "8px" }}>
                            <input
                              type="number"
                              min="0"
                              step="1"
                              placeholder="0"
                              value={item.free_quantity}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "free_quantity", e.target.value)
                              }
                              style={{ ...styles.input, padding: "8px 10px" }}
                            />
                          </td>
                          <td style={{ padding: "8px" }}>
                            <input
                              type="text"
                              placeholder="Batch"
                              value={item.batch_no}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "batch_no", e.target.value)
                              }
                              style={{ ...styles.input, padding: "8px 10px" }}
                            />
                          </td>
                          <td style={{ padding: "8px" }}>
                            <input
                              type="text"
                              placeholder="MM/YYYY or Date"
                              value={item.expiry_date}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "expiry_date", e.target.value)
                              }
                              style={{ ...styles.input, padding: "8px 10px" }}
                            />
                          </td>
                          <td style={{ padding: "8px" }}>
                            <input
                              type="text"
                              placeholder="HSN"
                              value={item.hsn_code}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "hsn_code", e.target.value)
                              }
                              style={{ ...styles.input, padding: "8px 10px" }}
                            />
                          </td>
                          <td style={{ padding: "8px" }}>
                            <input
                              type="number"
                              required
                              min="0"
                              step="0.01"
                              placeholder="0.00"
                              value={item.purchase_price}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "purchase_price", e.target.value)
                              }
                              style={{ ...styles.input, padding: "8px 10px" }}
                            />
                          </td>
                          <td style={{ padding: "8px" }}>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="0.00"
                              value={item.sales_price}
                              onChange={(e) =>
                                handleInvoiceItemChange(index, "sales_price", e.target.value)
                              }
                              style={{ ...styles.input, padding: "8px 10px" }}
                            />
                          </td>
                          <td style={{ padding: "8px", fontWeight: "600", color: "#10b981" }}>
                            ₹{rowTotal.toFixed(2)}
                          </td>
                          <td style={{ padding: "8px", textAlign: "center" }}>
                            <button
                              type="button"
                              onClick={() => removeInvoiceItemRow(index)}
                              style={{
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
                gridTemplateColumns: isMobile ? "1fr" : "repeat(5, 1fr)",
                gap: "12px",
                backgroundColor: "#0f172a",
                padding: "16px",
                borderRadius: "10px",
                border: "1px solid #334155",
                alignItems: "center",
              }}
            >
              <div>
                <label style={styles.label}>Subtotal (₹)</label>
                <div style={{ fontSize: "16px", fontWeight: "600", color: "#fff", padding: "10px 0" }}>
                  ₹{calculateInvoiceSubtotal().toFixed(2)}
                </div>
              </div>

              <div>
                <label style={styles.label}>Discount (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={currentInvoice.discount}
                  onChange={(e) =>
                    setCurrentInvoice((prev) => ({
                      ...prev,
                      discount: e.target.value,
                    }))
                  }
                  style={styles.input}
                />
              </div>

              <div>
                <label style={styles.label}>Other Cr/Dt (₹)</label>
                <input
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
                  style={styles.input}
                />
              </div>

              <div>
                <label style={styles.label}>Coin Adj. (₹)</label>
                <input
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
                  style={styles.input}
                />
              </div>

              <div
                style={{
                  backgroundColor: "#1e293b",
                  padding: "12px",
                  borderRadius: "8px",
                  border: "1px solid #10b981",
                  textAlign: "center",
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

  // View Supplier Invoice Popup
  const renderViewInvoicePopup = () => {
    if (!showViewInvoicePopup || !selectedInvoice) return null;

    return (
      <div style={styles.overlay} onClick={() => setShowViewInvoicePopup(false)}>
        <div
          style={{
            ...styles.popup,
            width: isMobile ? "98%" : "950px",
            maxWidth: "98%",
            maxHeight: "90vh",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            style={styles.closeButton}
            onClick={() => setShowViewInvoicePopup(false)}
          >
            ✕
          </button>

          <div style={styles.popupHeader}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
              <div>
                <h2 style={styles.popupTitle}>Supplier Invoice: {selectedInvoice.invoice_no}</h2>
                <div style={styles.popupSubtitle}>
                  Supplier: <strong style={{ color: "#fff" }}>{selectedInvoice.supplier_name}</strong>
                  {selectedInvoice.supplier_code && ` | Code: ${selectedInvoice.supplier_code}`}
                  {selectedInvoice.gstin && ` | GSTIN: ${selectedInvoice.gstin}`}
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <span style={{ background: "#334155", padding: "4px 8px", borderRadius: "4px", fontSize: "12px", color: "#38bdf8", marginRight: "8px" }}>
                  Series: {selectedInvoice.series || 'N/A'}
                </span>
                <span style={{ color: "#94a3b8", fontSize: "13px" }}>
                  Date: {selectedInvoice.invoice_date}
                </span>
              </div>
            </div>
          </div>

          {/* Medicines Breakdown Table */}
          <div style={styles.tableContainer}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Medicine Name</th>
                  <th style={styles.th}>Qty</th>
                  <th style={styles.th}>Free Qty</th>
                  <th style={styles.th}>Batch No</th>
                  <th style={styles.th}>Expiry</th>
                  <th style={styles.th}>HSN</th>
                  <th style={styles.th}>Buy Price</th>
                  <th style={styles.th}>Sell Price</th>
                  <th style={styles.th}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {selectedInvoice.items?.map((item, idx) => (
                  <tr key={idx}>
                    <td style={styles.td}>
                      <span style={{ fontWeight: "600", color: "#fff" }}>{item.product_name}</span>
                    </td>
                    <td style={styles.td}>{item.quantity}</td>
                    <td style={styles.td}>{item.free_quantity || 0}</td>
                    <td style={styles.td}>
                      <span style={{ fontFamily: "monospace", color: "#cbd5e1" }}>{item.batch_no || '—'}</span>
                    </td>
                    <td style={styles.td}>{item.expiry_date || '—'}</td>
                    <td style={styles.td}>{item.hsn_code || '—'}</td>
                    <td style={styles.td}>₹{(item.purchase_price || 0).toFixed(2)}</td>
                    <td style={styles.td}>₹{(item.sales_price || 0).toFixed(2)}</td>
                    <td style={{ ...styles.td, fontWeight: "600", color: "#10b981" }}>
                      ₹{(item.total_amount || (item.quantity * item.purchase_price) || 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals Summary */}
          <div
            style={{
              marginTop: "20px",
              padding: "16px",
              backgroundColor: "#0f172a",
              borderRadius: "10px",
              border: "1px solid #334155",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "16px",
            }}
          >
            <div style={{ color: "#94a3b8", fontSize: "13px" }}>
              {selectedInvoice.notes && <div><strong>Notes:</strong> {selectedInvoice.notes}</div>}
              <div>Created: {selectedInvoice.created_at ? new Date(selectedInvoice.created_at).toLocaleString() : 'N/A'}</div>
            </div>

            <div style={{ display: "flex", gap: "20px", alignItems: "center" }}>
              <div style={{ textAlign: "right", fontSize: "13px", color: "#94a3b8" }}>
                <div>Subtotal: <strong style={{ color: "#fff" }}>₹{(selectedInvoice.subtotal || 0).toFixed(2)}</strong></div>
                <div>Discount: <strong style={{ color: "#f59e0b" }}>-₹{(selectedInvoice.discount || 0).toFixed(2)}</strong></div>
                <div>Other Cr/Dt: <strong style={{ color: (selectedInvoice.other_crdt || 0) >= 0 ? "#38bdf8" : "#f87171" }}>
                  {(selectedInvoice.other_crdt || 0) >= 0 ? `+₹${(selectedInvoice.other_crdt || 0).toFixed(2)}` : `-₹${Math.abs(selectedInvoice.other_crdt || 0).toFixed(2)}`}
                </strong></div>
                <div>Coin Adj: <strong style={{ color: "#cbd5e1" }}>
                  {(selectedInvoice.coin_adj || 0) >= 0 ? `+₹${(selectedInvoice.coin_adj || 0).toFixed(2)}` : `-₹${Math.abs(selectedInvoice.coin_adj || 0).toFixed(2)}`}
                </strong></div>
              </div>

              <div
                style={{
                  backgroundColor: "#1e293b",
                  border: "1px solid #10b981",
                  padding: "10px 16px",
                  borderRadius: "8px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: "11px", color: "#94a3b8", textTransform: "uppercase" }}>Total Amount</div>
                <div style={{ fontSize: "22px", fontWeight: "700", color: "#10b981" }}>
                  ₹{(selectedInvoice.total_amount || 0).toFixed(2)}
                </div>
              </div>
            </div>
          </div>

          <div style={styles.popupButtonGroup}>
            <button
              type="button"
              onClick={() => window.print()}
              style={{ ...styles.cancelButton, borderColor: "#38bdf8", color: "#38bdf8" }}
            >
              🖨️ Print
            </button>
            <button
              type="button"
              onClick={() => setShowViewInvoicePopup(false)}
              style={styles.submitButton}
            >
              Close
            </button>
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

export default SupplierPage;