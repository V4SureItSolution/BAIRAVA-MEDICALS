// Bill.jsx
import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { notifyInventorySync, subscribeInventorySync } from '../utils/inventorySync';
import { formatExpiryMonthYear, normalizeStorePhone, STORE_PHONE } from '../utils/medicinePackaging';

const Bill = () => {
  // State management
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [barcode, setBarcode] = useState('');

  // Bill information
  const [billNumber, setBillNumber] = useState('');
  const [currentDate, setCurrentDate] = useState('');
  const [currentTime, setCurrentTime] = useState('');

  // Customer information
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerGST, setCustomerGST] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerType, setCustomerType] = useState('external');
  const [, setCustomerDiscount] = useState(0);

  // Patient / Doctor information
  const [doctorName, setDoctorName] = useState('');
  const [doctorRegNo, setDoctorRegNo] = useState('');
  const [patientAge, setPatientAge] = useState('');
  const [patientGender, setPatientGender] = useState('Male');
  const [prescriptionImage, setPrescriptionImage] = useState(null);
  const [isPrescriptionRequired, setIsPrescriptionRequired] = useState(false);
  const [patientName, setPatientName] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);
  const [savedCustomers, setSavedCustomers] = useState([]);

  // Company information
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [showCompanySelector, setShowCompanySelector] = useState(false);

  // User information
  const [createdBy, setCreatedBy] = useState('');

  // Discount information
  const [discount, setDiscount] = useState(0);
  const [discountType, setDiscountType] = useState('percentage');
  const [manualDiscount, setManualDiscount] = useState(false);

  // Tax information
  const [tax, setTax] = useState(0);
  const [taxType, setTaxType] = useState('percentage');

  // Payment information
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentStatus, setPaymentStatus] = useState('pending');

  // Payment details for different methods
  const [cashReceived, setCashReceived] = useState(0);
  const [cardNumber, setCardNumber] = useState('');
  const [cardHolderName, setCardHolderName] = useState('');
  const [upiId, setUpiId] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [bankName, setBankName] = useState('');
  const [chequeNumber, setChequeNumber] = useState('');

  // UI states
  const [loading, setLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [billSaved, setBillSaved] = useState(false);
  const [showPaymentDetails, setShowPaymentDetails] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(true);
  const [showDiscountInput, setShowDiscountInput] = useState(false);
  const [lastGeneratedBill, setLastGeneratedBill] = useState(null);
  const [showWhatsApp, setShowWhatsApp] = useState(false);
  const [, setSavedBillId] = useState(null);
  const [fetchingCustomer, setFetchingCustomer] = useState(false);

  // Keyboard-driven product & batch selection states
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [selectedProductGroup, setSelectedProductGroup] = useState(null);
  const [activeBatchIndex, setActiveBatchIndex] = useState(0);

  // Mobile detection
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [showMobileBill, setShowMobileBill] = useState(false);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Shop details
  const defaultShopDetails = {
    name: 'BAIRAVA MEDICALS',
    address: 'no 175/1(32/1) ,melpatti ponnappan salai , Perambur',
    city: 'Chennai 600011',
    phone: STORE_PHONE,
    dlNo: 'DL No: TN/Z01/21/00975',
  };

  const [shopDetails, setShopDetails] = useState(defaultShopDetails);

  // Refs
  const billPaperRef = useRef(null);
  const downloadLinkRef = useRef(null);
  const searchBoxRef = useRef(null);
  const searchInputRef = useRef(null);
  const batchSelectorRef = useRef(null);
  const batchItemRefs = useRef([]);
  const searchItemRefs = useRef([]);
  const quantityInputRefs = useRef({});
  const pendingFocusQtyIdRef = useRef(null);
  const barcodeInputRef = useRef(null);
  const doctorNameRef = useRef(null);
  const doctorRegNoRef = useRef(null);
  const patientNameRef = useRef(null);
  const customerPhoneRef = useRef(null);
  const patientAgeRef = useRef(null);
  const patientGenderRef = useRef(null);
  const customerAddressRef = useRef(null);
  const paymentMethodRef = useRef(null);
  const cashReceivedRef = useRef(null);
  const cardNumberRef = useRef(null);
  const cardHolderNameRef = useRef(null);
  const cardTxnIdRef = useRef(null);
  const upiIdRef = useRef(null);
  const upiTxnIdRef = useRef(null);
  const chequeNumberRef = useRef(null);
  const bankNameRef = useRef(null);
  const paidAmountRef = useRef(null);
  const printBtnRef = useRef(null);
  const pendingFocusPaymentRef = useRef(false);

  // Create axios instance with credentials
  const api = axios.create({
    baseURL: 'http://localhost:5000/api',
    withCredentials: true,
    headers: {
      'Content-Type': 'application/json'
    }
  });

  useEffect(() => {
    console.log("Current searchResults:", searchResults);
  }, [searchResults]);

  // Add request interceptor for debugging
  api.interceptors.request.use(request => {
    console.log('Starting Request:', request.url);
    return request;
  });

  // Add response interceptor for error handling
  api.interceptors.response.use(
    response => {
      console.log('Response:', response.status);
      return response;
    },
    error => {
      console.log('Response Error:', error.response?.status, error.response?.data);
      if (error.response?.status === 401) {
        setIsAuthenticated(false);
        setError('Session expired. Please login again.');
        setTimeout(() => {
          window.location.href = '/login';
        }, 2000);
      }
      return Promise.reject(error);
    }
  );

  // Base styles matching the dark-slate software UI with half-A4 (210mm x 148mm) bill preview
  const baseStyles = {
    container: {
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : 'minmax(420px, 1fr) minmax(520px, 210mm)',
      gap: isMobile ? '12px' : '24px',
      padding: isMobile ? '12px' : '24px',
      minHeight: '100vh',
      background: '#0f172a',
      color: '#f8fafc',
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    },
    productPanel: {
      background: '#1e293b',
      padding: isMobile ? '14px' : '24px',
      borderRadius: '12px',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
      overflow: 'auto',
      maxHeight: isMobile ? 'none' : 'calc(100vh - 48px)',
      border: '1px solid #334155',
      color: '#f8fafc',
    },
    productPanelTitle: {
      marginBottom: '20px',
      color: '#f8fafc',
      borderBottom: '1px solid #334155',
      paddingBottom: '12px',
      fontSize: isMobile ? '18px' : '22px',
      fontWeight: '700',
    },
    alert: {
      padding: isMobile ? '10px' : '12px',
      borderRadius: '8px',
      marginBottom: '16px',
      fontWeight: '600',
      animation: 'slideIn 0.3s ease',
      fontSize: isMobile ? '13px' : '14px',
    },
    alertError: {
      background: 'rgba(239, 68, 68, 0.14)',
      color: '#fca5a5',
      border: '1px solid rgba(239, 68, 68, 0.4)',
    },
    alertSuccess: {
      background: 'rgba(16, 185, 129, 0.14)',
      color: '#6ee7b7',
      border: '1px solid rgba(16, 185, 129, 0.4)',
    },
    searchSection: {
      background: '#0f172a',
      padding: isMobile ? '12px' : '18px',
      borderRadius: '10px',
      marginBottom: '20px',
      border: '1px solid #334155',
    },
    searchBox: {
      marginBottom: '15px',
      position: 'relative',
    },
    searchLabel: {
      display: 'block',
      marginBottom: '6px',
      fontWeight: '600',
      color: '#cbd5e1',
      fontSize: isMobile ? '12px' : '13px',
    },
    searchInput: {
      width: '100%',
      padding: isMobile ? '10px' : '11px 12px',
      border: '1px solid #475569',
      borderRadius: '8px',
      fontSize: isMobile ? '13px' : '14px',
      background: '#1e293b',
      color: '#f8fafc',
      fontFamily: "'Inter', sans-serif",
      transition: 'border-color 0.2s, box-shadow 0.2s',
      outline: 'none',
      boxSizing: 'border-box',
    },
    searchLoading: {
      position: 'absolute',
      right: '10px',
      top: '38px',
      color: '#94a3b8',
      fontSize: '12px',
      background: '#0f172a',
      padding: '2px 8px',
      borderRadius: '4px',
      border: '1px solid #334155',
    },
    barcodeInput: {
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row',
      gap: isMobile ? '8px' : '10px',
    },
    barcodeField: {
      flex: 1,
      padding: isMobile ? '10px' : '11px 12px',
      border: '1px solid #475569',
      borderRadius: '8px',
      fontSize: isMobile ? '13px' : '14px',
      background: '#1e293b',
      color: '#f8fafc',
      fontFamily: "'Inter', sans-serif",
      outline: 'none',
      width: '100%',
      boxSizing: 'border-box',
    },
    barcodeButton: {
      padding: isMobile ? '10px 15px' : '11px 20px',
      background: '#10b981',
      color: 'white',
      border: 'none',
      borderRadius: '8px',
      cursor: 'pointer',
      fontWeight: '600',
      transition: 'background 0.2s, transform 0.1s',
      fontSize: isMobile ? '13px' : '14px',
      width: isMobile ? '100%' : 'auto',
    },
    barcodeButtonDisabled: {
      background: '#475569',
      cursor: 'not-allowed',
      opacity: 0.7,
    },
    searchResults: {
      position: 'absolute',
      top: '100%',
      left: 0,
      right: 0,
      zIndex: 1000,
      background: '#1e293b',
      border: '1px solid #3b82f6',
      borderRadius: '8px',
      maxHeight: '300px',
      overflowY: 'auto',
      marginTop: '4px',
      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
      width: '100%',
    },
    searchResultItem: {
      padding: isMobile ? '10px' : '12px',
      borderBottom: '1px solid #334155',
      cursor: 'pointer',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      transition: 'background 0.2s',
      background: '#1e293b',
    },
    resultInfo: {
      flex: 1,
    },
    resultName: {
      fontWeight: '600',
      color: '#f8fafc',
      fontSize: isMobile ? '13px' : '14px',
    },
    resultDetails: {
      fontSize: isMobile ? '11px' : '12px',
      color: '#94a3b8',
      marginTop: '2px',
    },
    resultPrice: {
      fontWeight: '700',
      color: '#34d399',
      fontSize: isMobile ? '14px' : '15px',
    },
    selectedProducts: {
      marginTop: '20px',
    },
    selectedProductsTitle: {
      marginBottom: '14px',
      color: '#f8fafc',
      borderBottom: '1px solid #334155',
      paddingBottom: '8px',
      fontSize: isMobile ? '16px' : '18px',
      fontWeight: '600',
    },
    noItems: {
      textAlign: 'center',
      color: '#94a3b8',
      padding: '28px',
      fontStyle: 'italic',
      background: '#0f172a',
      border: '1px dashed #334155',
      borderRadius: '8px',
    },
    selectedItemsList: {
      maxHeight: isMobile ? '300px' : '400px',
      overflowY: 'auto',
    },
    selectedItem: {
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr 110px 100px 40px',
      gap: isMobile ? '8px' : '10px',
      padding: isMobile ? '10px' : '12px',
      background: '#0f172a',
      marginBottom: '8px',
      borderRadius: '8px',
      alignItems: 'center',
      border: '1px solid #334155',
      transition: 'transform 0.2s, box-shadow 0.2s',
    },
    itemInfo: {
      display: 'flex',
      flexDirection: 'column',
    },
    itemName: {
      fontWeight: '600',
      color: '#f8fafc',
      fontSize: isMobile ? '13px' : '14px',
    },
    itemModel: {
      fontSize: isMobile ? '10px' : '11px',
      color: '#94a3b8',
    },
    itemPrice: {
      fontWeight: '600',
      color: '#34d399',
      fontSize: isMobile ? '13px' : '14px',
    },
    itemTotal: {
      fontWeight: '700',
      color: '#10b981',
      fontSize: isMobile ? '13px' : '14px',
    },
    itemQuantity: {
      width: isMobile ? '60px' : '70px',
      padding: '6px',
      border: '1px solid #475569',
      borderRadius: '6px',
      textAlign: 'center',
      background: '#1e293b',
      color: '#f8fafc',
      fontFamily: "'Inter', sans-serif",
      fontSize: isMobile ? '13px' : '14px',
    },
    removeBtn: {
      background: 'rgba(239, 68, 68, 0.2)',
      color: '#f87171',
      border: '1px solid rgba(239, 68, 68, 0.4)',
      width: isMobile ? '28px' : '30px',
      height: isMobile ? '28px' : '30px',
      borderRadius: '50%',
      cursor: 'pointer',
      fontSize: isMobile ? '16px' : '18px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'background 0.2s',
    },
    billPanel: {
      background: '#1e293b',
      border: '1px solid #334155',
      borderRadius: '12px',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.35)',
      position: isMobile ? 'relative' : 'sticky',
      top: isMobile ? '0' : '24px',
      height: 'fit-content',
      maxHeight: isMobile ? 'none' : 'calc(100vh - 48px)',
      overflow: 'auto',
    },
    billContainer: {
      padding: isMobile ? '12px' : '16px',
    },
    billPaper: {
      background: '#ffffff',
      color: '#111827',
      padding: isMobile ? '14px' : '8mm 10mm',
      border: '1px solid #cbd5e1',
      boxShadow: '0 6px 20px rgba(0, 0, 0, 0.35)',
      position: 'relative',
      marginBottom: '15px',
      borderRadius: '4px',
      width: isMobile ? '100%' : '210mm',
      maxWidth: '100%',
      minHeight: isMobile ? 'auto' : '148mm',
      boxSizing: 'border-box',
      margin: '0 auto',
      fontFamily: "'Courier New', monospace",
      fontSize: isMobile ? '13px' : '15px',
      lineHeight: '1.45',
    },
    billHeader: {
      textAlign: 'center',
      marginBottom: '6px',
      paddingBottom: '4px',
      borderBottom: '1px dashed #333',
    },
    billHeaderH1: {
      fontSize: isMobile ? '22px' : '26px',
      letterSpacing: '0px',
      marginBottom: '4px',
      color: '#000',
      fontWeight: 'bold',
      textAlign: 'center',
    },
    billHeaderP: {
      fontSize: isMobile ? '11px' : '13px',
      color: '#333',
      margin: '2px 0',
      lineHeight: '1.35',
      textAlign: 'center',
    },
    billInfo: {
      margin: '6px 0',
      padding: '6px 0',
      borderTop: '1px dashed #333',
      borderBottom: '1px dashed #333',
    },
    billInfoRow: {
      display: 'flex',
      justifyContent: 'space-between',
      marginBottom: '4px',
      fontSize: isMobile ? '12px' : '14px',
    },
    billNumber: {
      fontWeight: 'bold',
      color: '#007bff',
    },
    customerSection: {
      margin: '10px 0',
      padding: '8px',
      background: '#f9f9f9',
      borderRadius: '2px',
      border: '1px solid #e9ecef',
    },
    customerRow: {
      display: 'flex',
      justifyContent: 'space-between',
      marginBottom: '4px',
      fontSize: isMobile ? '12px' : '14px',
    },
    customerValue: {
      color: '#333',
      maxWidth: '180px',
      textAlign: 'right',
      wordBreak: 'break-word',
    },
    medicalSection: {
      margin: '8px 0',
      padding: '8px',
      background: '#f0f9ff',
      borderRadius: '4px',
      border: '1px solid #bae6fd',
    },
    medicalRow: {
      display: 'flex',
      justifyContent: 'space-between',
      marginBottom: '3px',
      fontSize: isMobile ? '11px' : '13px',
    },
    medicalLabel: {
      fontWeight: 'bold',
      color: '#0369a1',
    },
    customerTypeBadge: {
      padding: '2px 6px',
      borderRadius: '3px',
      fontSize: isMobile ? '11px' : '12px',
      fontWeight: 'bold',
      textTransform: 'uppercase',
    },
    internalBadge: {
      background: '#cce5ff',
      color: '#004085',
    },
    externalBadge: {
      background: '#fff3cd',
      color: '#856404',
    },
    customerInput: {
      width: '100%',
      padding: isMobile ? '5px 7px' : '6px 8px',
      marginBottom: '4px',
      border: '1px solid #cbd5e1',
      borderRadius: '3px',
      fontFamily: "'Courier New', monospace",
      fontSize: isMobile ? '12px' : '14px',
      transition: 'border-color 0.3s',
      boxSizing: 'border-box',
    },
    customerTypeSelect: {
      width: '100%',
      padding: '6px',
      marginBottom: '4px',
      border: '1px solid #cbd5e1',
      borderRadius: '3px',
      fontFamily: "'Courier New', monospace",
      fontSize: isMobile ? '12px' : '14px',
    },
    billItems: {
      margin: '10px 0',
    },
    billItemsHeader: {
      fontWeight: 'bold',
      padding: '6px 4px',
      fontSize: isMobile ? '12px' : '14px',
      background: '#f0f0f0',
    },
    billItem: {
      padding: '6px 4px',
      fontSize: isMobile ? '12px' : '14px',
    },
    billTable: {
      width: '100%',
      borderCollapse: 'collapse',
      fontSize: isMobile ? '12px' : '14px',
    },
    billTh: {
      padding: '6px 4px',
      fontWeight: 'bold',
      fontSize: isMobile ? '12px' : '14px',
      background: '#f0f0f0',
      borderTop: '1px solid #333',
      borderBottom: '1px solid #333',
      textAlign: 'left',
    },
    billTd: {
      padding: '6px 4px',
      fontSize: isMobile ? '12px' : '14px',
      borderBottom: '1px dotted #ccc',
      verticalAlign: 'top',
    },
    billItemEmpty: {
      textAlign: 'center',
      color: '#999',
      padding: '12px',
      fontStyle: 'italic',
      fontSize: isMobile ? '12px' : '14px',
    },
    billItemName: {
      display: 'flex',
      flexDirection: 'column',
    },
    billItemSmall: {
      fontSize: '11px',
      color: '#555',
    },
    billSummary: {
      margin: '10px 0',
      padding: '8px 0',
      borderTop: '1px solid #333',
    },
    summaryRow: {
      display: 'flex',
      justifyContent: 'space-between',
      marginBottom: '4px',
      fontSize: isMobile ? '12px' : '14px',
    },
    summaryRowTotal: {
      fontWeight: 'bold',
      fontSize: isMobile ? '14px' : '16px',
      borderTop: '1px dashed #333',
      paddingTop: '6px',
      marginTop: '6px',
      color: '#111',
    },
    discountSection: {
      margin: '8px 0',
      padding: '6px',
      background: '#f0f7ff',
      borderRadius: '3px',
      border: '1px solid #b8daff',
    },
    discountHeader: {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '5px',
      cursor: 'pointer',
    },
    discountTitle: {
      fontWeight: 'bold',
      color: '#004085',
      fontSize: isMobile ? '10px' : '11px',
    },
    discountToggle: {
      color: '#007bff',
      fontSize: isMobile ? '11px' : '12px',
    },
    discountControls: {
      display: 'grid',
      gridTemplateColumns: '1fr 1fr',
      gap: '5px',
      marginTop: '5px',
    },
    discountInput: {
      padding: '4px',
      border: '1px solid #ddd',
      borderRadius: '3px',
      fontFamily: "'Courier New', monospace",
      fontSize: isMobile ? '9px' : '10px',
      width: '100%',
    },
    discountTypeSelect: {
      padding: '4px',
      border: '1px solid #ddd',
      borderRadius: '3px',
      fontFamily: "'Courier New', monospace",
      fontSize: isMobile ? '9px' : '10px',
      width: '100%',
    },
    discountAmount: {
      fontSize: isMobile ? '9px' : '10px',
      color: '#28a745',
      fontWeight: 'bold',
      marginTop: '3px',
    },
    summaryInput: {
      width: '50px',
      padding: '2px',
      border: '1px solid #ddd',
      borderRadius: '2px',
      textAlign: 'right',
      fontFamily: "'Courier New', monospace",
      fontSize: isMobile ? '8px' : '9px',
      marginLeft: '3px',
    },
    paymentSection: {
      margin: '12px 0',
      padding: '10px',
      background: '#f0f0f0',
      borderRadius: '4px',
      border: '1px solid #ddd',
      fontSize: isMobile ? '12px' : '14px',
    },
    paymentRow: {
      display: 'flex',
      justifyContent: 'space-between',
      marginBottom: '6px',
      alignItems: 'center',
    },
    paymentSelect: {
      padding: '5px 6px',
      width: isMobile ? '100px' : '125px',
      border: '1px solid #ccc',
      borderRadius: '3px',
      fontFamily: "'Courier New', monospace",
      fontSize: isMobile ? '12px' : '13px',
    },
    paymentInput: {
      width: isMobile ? '80px' : '105px',
      padding: '5px 6px',
      border: '1px solid #ccc',
      borderRadius: '3px',
      textAlign: 'right',
      fontFamily: "'Courier New', monospace",
      fontSize: isMobile ? '12px' : '13px',
    },
    paymentDetails: {
      marginTop: '8px',
      padding: '8px',
      background: 'white',
      borderRadius: '3px',
      border: '1px solid #ccc',
    },
    paymentDetailsInput: {
      width: '100%',
      padding: '6px 8px',
      marginBottom: '6px',
      border: '1px solid #ccc',
      borderRadius: '3px',
      fontFamily: "'Courier New', monospace",
      fontSize: isMobile ? '12px' : '13px',
      boxSizing: 'border-box',
    },
    billFooter: {
      textAlign: 'center',
      marginTop: '15px',
      paddingTop: '10px',
      borderTop: '1px dashed #333',
      fontSize: isMobile ? '11px' : '13px',
    },
    billFooterP: {
      marginBottom: '2px',
      color: '#333',
    },
    actionButtons: {
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(2, 1fr)',
      gap: isMobile ? '6px' : '8px',
      marginTop: '15px',
    },
    whatsappButton: {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '8px',
      padding: isMobile ? '8px' : '10px',
      marginTop: '10px',
      background: '#25D366',
      color: 'white',
      border: 'none',
      borderRadius: '5px',
      fontWeight: 'bold',
      cursor: 'pointer',
      fontSize: isMobile ? '13px' : '14px',
      transition: 'background 0.3s',
      textDecoration: 'none',
      width: '100%',
    },
    btn: {
      padding: isMobile ? '9px' : '10px',
      border: 'none',
      borderRadius: '8px',
      fontWeight: '600',
      cursor: 'pointer',
      fontSize: isMobile ? '12px' : '13px',
      transition: 'all 0.2s',
      fontFamily: "'Inter', sans-serif",
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '5px',
    },
    btnDisabled: {
      opacity: 0.5,
      cursor: 'not-allowed',
    },
    btnPrimary: {
      background: '#2563eb',
      color: 'white',
    },
    btnSuccess: {
      background: '#059669',
      color: 'white',
    },
    btnDanger: {
      background: '#dc2626',
      color: 'white',
    },
    btnSecondary: {
      background: '#475569',
      color: 'white',
    },
    btnInfo: {
      background: '#0284c7',
      color: 'white',
    },
    btnWarning: {
      background: '#d97706',
      color: 'white',
    },
    downloadLink: {
      display: 'none',
    },
    companySelector: {
      marginBottom: '15px',
      padding: isMobile ? '10px' : '12px',
      background: '#0f172a',
      border: '1px solid #334155',
      borderRadius: '8px',
      cursor: 'pointer',
      color: '#e2e8f0',
    },
    companyName: {
      fontWeight: '600',
      color: '#38bdf8',
      fontSize: isMobile ? '13px' : '14px',
    },
    companyDropdown: {
      marginTop: '8px',
      padding: '4px',
      background: '#1e293b',
      border: '1px solid #334155',
      borderRadius: '6px',
      maxHeight: '200px',
      overflowY: 'auto',
    },
    companyOption: {
      padding: '8px 10px',
      cursor: 'pointer',
      borderBottom: '1px solid #334155',
      color: '#f8fafc',
      transition: 'background 0.2s',
    },
    companyOptionHover: {
      background: '#334155',
    },
    mobileToggle: {
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      gap: '8px',
      padding: '12px',
      background: '#6366f1',
      color: 'white',
      border: 'none',
      borderRadius: '8px',
      fontSize: isMobile ? '16px' : '18px',
      fontWeight: 'bold',
      cursor: 'pointer',
      width: '100%',
      marginTop: '15px',
    },
  };

  // Check authentication on mount
  useEffect(() => {
    const user = localStorage.getItem('user');
    if (user) {
      try {
        const userData = JSON.parse(user);
        setCreatedBy(userData.full_name || userData.name || userData.username || 'System');
      } catch (e) {
        setCreatedBy('System');
      }
    } else {
      setIsAuthenticated(false);
      setError('Please login first');
      setTimeout(() => {
        window.location.href = '/login';
      }, 2000);
    }
  }, []);

  // Fetch companies on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchCompanies(); }, []);

  // Fetch companies from API
  const fetchCompanies = async () => {
    try {
      const response = await api.get('/companies/list');
      const companyList = Array.isArray(response.data) ? response.data : [];
      if (companyList.length > 0) {
        setCompanies(companyList);
        const firstCompany = companyList[0];
        setSelectedCompany(firstCompany);
        fetchCompanyDetails(firstCompany.id);
      } else {
        setCompanies([]);
      }
    } catch (err) {
      console.error('Error fetching companies:', err);
      setCompanies([]);
    }
  };

  // Fetch company details by ID
  const fetchCompanyDetails = async (companyId) => {
    try {
      const response = await api.get(`/companies/${companyId}`);
      if (response.data) {
        const company = response.data;
        setShopDetails({
          name: company.name || defaultShopDetails.name,
          subtitle: company.subtitle || defaultShopDetails.subtitle,
          address: company.address || defaultShopDetails.address,
          city: company.city || defaultShopDetails.city,
          phone: normalizeStorePhone(company.phone),
          dlNo: company.dl_no || defaultShopDetails.dlNo,
        });
      }
    } catch (err) {
      console.error('Error fetching company details:', err);
      setShopDetails(defaultShopDetails);
    }
  };

  // Handle company selection
  const handleCompanySelect = async (company) => {
    setSelectedCompany(company);
    setShowCompanySelector(false);
    await fetchCompanyDetails(company.id);
    setSuccess(`Switched to ${company.name}`);
    setTimeout(() => setSuccess(''), 2000);
  };

  // Fetch next sequential bill number from backend
  const generateBillNumber = async () => {
    try {
      const response = await api.get('/billing/next-bill-number');
      setBillNumber(response.data.billNumber);
    } catch (err) {
      setBillNumber('----');
    }
  };

  // Update date and time
  const updateDateTime = () => {
    const now = new Date();
    setCurrentDate(now.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    }));
    setCurrentTime(now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }));
  };

  // Initialize
  useEffect(() => {
    generateBillNumber();
    updateDateTime();

    const interval = setInterval(updateDateTime, 60000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const groupSearchResults = (results) => {
    const groupsMap = new Map();
    (Array.isArray(results) ? results : []).forEach((item) => {
      const key = [
        (item.name || '').trim().toLowerCase(),
        (item.model || '').trim().toLowerCase(),
        (item.type || '').trim().toLowerCase(),
      ].join('||');
      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          key,
          name: item.name,
          model: item.model || '',
          type: item.type || '',
          packSize: item.packSize || 1,
          batches: [],
          totalStock: 0,
        });
      }
      const group = groupsMap.get(key);
      group.batches.push(item);
      group.totalStock += Number(item.quantity || 0);
    });
    return Array.from(groupsMap.values());
  };

  const groupedSearchResults = groupSearchResults(searchResults);

  // Search products with debounce
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      if (searchQuery.trim().length >= 1) {
        searchProducts(searchQuery.trim());
      } else {
        setSearchResults([]);
        setActiveSearchIndex(0);
      }
    }, 200);
    return () => clearTimeout(delayDebounce);
  }, [searchQuery]);

  // Focus batch selector automatically when a product is selected
  useEffect(() => {
    if (selectedProductGroup) {
      setActiveBatchIndex(0);
      setTimeout(() => {
        batchSelectorRef.current?.focus();
      }, 0);
    }
  }, [selectedProductGroup]);

  // Scroll highlighted product / batch into view during keyboard navigation
  useEffect(() => {
    const el = searchItemRefs.current[activeSearchIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeSearchIndex]);

  useEffect(() => {
    const el = batchItemRefs.current[activeBatchIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeBatchIndex]);

  // Focus & select the newly added item's quantity input after render
  useEffect(() => {
    if (pendingFocusQtyIdRef.current !== null) {
      const targetInput = quantityInputRefs.current[pendingFocusQtyIdRef.current];
      if (targetInput) {
        targetInput.focus();
        targetInput.select();
        pendingFocusQtyIdRef.current = null;
      }
    }
  }, [selectedProducts]);

  // Focus payment method if mobile bill panel was just toggled open via Enter
  useEffect(() => {
    if (pendingFocusPaymentRef.current && (!isMobile || showMobileBill)) {
      pendingFocusPaymentRef.current = false;
      setTimeout(() => {
        paymentMethodRef.current?.focus();
      }, 0);
    }
  }, [isMobile, showMobileBill]);

  // Update payment status when paid amount changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const total = calculateTotal();
    if (paidAmount === 0) {
      setPaymentStatus('pending');
    } else if (paidAmount < total) {
      setPaymentStatus('partial');
    } else if (paidAmount >= total) {
      setPaymentStatus('paid');
    }
  }, [paidAmount, selectedProducts, discount, tax, discountType, taxType]);

  // Set discount based on customer type (only if not manually set)
  useEffect(() => {
    if (!manualDiscount) {
      if (customerType === 'internal') {
        setCustomerDiscount(10);
        setDiscount(10);
        setDiscountType('percentage');
      } else {
        setCustomerDiscount(0);
        setDiscount(0);
        setDiscountType('percentage');
      }
    }
  }, [customerType, manualDiscount]);

  // Add thermal print styles
  useEffect(() => {
    const style = document.createElement('style');
    style.innerHTML = `
      @media print {
        body * {
          visibility: hidden !important;
          margin: 0 !important;
          padding: 0 !important;
          border: none !important;
          box-shadow: none !important;
          background: transparent !important;
        }
        
        #billPaper, #billPaper * {
          visibility: visible !important;
          background: white !important;
          border: none !important;
          box-shadow: none !important;
          outline: none !important;
        }
        
        #billPaper {
          position: absolute !important;
          left: 0 !important;
          top: 0 !important;
          width: 280px !important;
          margin: 0 !important;
          padding: 12px !important;
          border: none !important;
          box-shadow: none !important;
          background: white !important;
        }
        
        #billPaper div,
        #billPaper span,
        #billPaper p,
        #billPaper h1,
        #billPaper h2,
        #billPaper h3,
        #billPaper table,
        #billPaper tr,
        #billPaper td,
        #billPaper th {
          border: none !important;
          box-shadow: none !important;
          outline: none !important;
          background: white !important;
        }
        
        #billPaper .bill-header {
          border-bottom: none !important;
          margin-bottom: 4px !important;
          padding-bottom: 0px !important;
        }
        
        #billPaper .bill-header h1 {
          font-size: 22px !important;
          font-weight: bold !important;
          letter-spacing: 0px !important;
          color: #000 !important;
          text-align: center !important;
        }
        
        #billPaper .bill-header p {
          text-align: center !important;
        }
        
        #billPaper .bill-info {
          border-top: none !important;
          border-bottom: none !important;
          margin-top: 4px !important;
          margin-bottom: 4px !important;
          padding: 2px 0 !important;
        }
        
        #billPaper .bill-items-header {
          border-bottom: 1px solid #000 !important;
        }
        
        #billPaper .bill-summary {
          border-top: 1px solid #000 !important;
        }
        
        #billPaper .bill-footer {
          border-top: none !important;
        }
        
        #billPaper * {
          background: white !important;
          color: black !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        
        #billPaper input,
        #billPaper select,
        #billPaper button,
        #billPaper .no-print {
          display: none !important;
        }
        
        #billPaper .payment-section {
          display: none !important;
        }
        
        #billPaper .customer-section input,
        #billPaper .customer-section select,
        #billPaper .customer-section button {
          display: none !important;
        }
        
        #billPaper .customer-section {
          border: none !important;
          padding: 0 !important;
          margin: 10px 0 !important;
        }
        
        #billPaper .discount-section {
          display: none !important;
        }

        #billPaper .print-only {
          display: inline !important;
        }

        @page {
          size: 80mm auto !important;
          margin: 0 !important;
        }
        
        .no-print {
          display: none !important;
        }
      }
      
      @media screen {
        #billPaper input,
        #billPaper select,
        #billPaper button {
          display: block;
        }
        #billPaper table,
        #billPaper table thead,
        #billPaper table tbody,
        #billPaper table tfoot,
        #billPaper table tr,
        #billPaper table tr:hover,
        #billPaper table tbody tr:hover,
        #billPaper table tbody tr:nth-child(even),
        #billPaper table th,
        #billPaper table td,
        #billPaper table tr:hover td {
          background-color: #ffffff !important;
          color: #111827 !important;
        }
        #billPaper input,
        #billPaper select {
          background-color: #ffffff !important;
          color: #111827 !important;
        }
      }
    `;
    document.head.appendChild(style);

    return () => {
      document.head.removeChild(style);
    };
  }, []);

  // Clear payment method specific fields when method changes
  useEffect(() => {
    setShowPaymentDetails(true);
    switch (paymentMethod) {
      case 'cash':
        setCardNumber('');
        setCardHolderName('');
        setUpiId('');
        setTransactionId('');
        setBankName('');
        setChequeNumber('');
        break;
      case 'card':
        setCashReceived(0);
        setUpiId('');
        setTransactionId('');
        setBankName('');
        setChequeNumber('');
        break;
      case 'upi':
        setCashReceived(0);
        setCardNumber('');
        setCardHolderName('');
        setBankName('');
        setChequeNumber('');
        break;
      case 'cheque':
        setCashReceived(0);
        setCardNumber('');
        setCardHolderName('');
        setUpiId('');
        setTransactionId('');
        break;
      default:
        break;
    }
  }, [paymentMethod]);

  // Apply fetched or selected customer & patient/doctor details into billing form
  const applyCustomerDetails = (customer) => {
    if (!customer) return;
    setSelectedCustomerId(customer.id || null);
    setCustomerName(customer.name || customer.patientName || 'Walk-in Customer');
    setCustomerPhone(customer.phone || '');
    setCustomerEmail(customer.email || '');
    setCustomerAddress(customer.address || '');
    setCustomerGST(customer.gst || '');
    setCustomerType(customer.customerType || customer.type || 'external');
    setPatientName(customer.patientName || customer.name || '');
    setPatientAge(customer.patientAge !== null && customer.patientAge !== undefined ? String(customer.patientAge) : '');
    setPatientGender(customer.patientGender || 'Male');
    setDoctorName(customer.doctorName || '');
    setDoctorRegNo(customer.doctorRegNo || '');
  };

  // Load saved customers for quick selection on Bill page
  const loadSavedCustomers = async () => {
    if (!isAuthenticated) return;
    try {
      const response = await api.get('/billing/customers');
      if (response.data && Array.isArray(response.data.customers)) {
        setSavedCustomers(response.data.customers);
      }
    } catch (err) {
      console.error('Error loading saved customers:', err);
    }
  };

  useEffect(() => {
    loadSavedCustomers();
    return subscribeInventorySync((event) => {
      if (!event?.action || event.action.includes('customer')) {
        loadSavedCustomers();
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const handleSelectSavedCustomer = (customerIdValue) => {
    if (!customerIdValue) {
      setSelectedCustomerId(null);
      return;
    }
    const found = savedCustomers.find((c) => String(c.id) === String(customerIdValue));
    if (found) {
      applyCustomerDetails(found);
      setSuccess(`Loaded customer ${found.patientName || found.name}${found.patientId ? ` (${found.patientId})` : ''}`);
      setTimeout(() => setSuccess(''), 3000);
    }
  };

  // Fetch customer by phone
  const fetchCustomerByPhone = async (phone) => {
    if (phone.length < 10) return;

    setFetchingCustomer(true);
    try {
      const response = await api.get(`/billing/customer/${phone}`);
      if (response.data && response.data.exists) {
        applyCustomerDetails(response.data.customer);
        setSuccess('Customer & patient details found and auto-filled.');
        setTimeout(() => setSuccess(''), 3000);
      }
    } catch (err) {
      console.error('Error fetching customer:', err);
    } finally {
      setFetchingCustomer(false);
    }
  };

  // Auto-fetch customer when phone reaches 10 digits
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const cleanPhone = customerPhone.replace(/\D/g, '');
    if (cleanPhone.length === 10) {
      fetchCustomerByPhone(cleanPhone);
    }
  }, [customerPhone]);

  // Search products API call
  const searchProducts = async (overrideQuery = null) => {
    if (!isAuthenticated) return [];
    const q = (overrideQuery !== null ? overrideQuery : searchQuery).trim();
    if (!q) {
      setSearchResults([]);
      return [];
    }

    setSearchLoading(true);
    setError('');

    try {
      const response = await api.get(`/billing/search-products?q=${encodeURIComponent(q)}`);
      console.log("Search Response:", response.data);
      const results = Array.isArray(response.data) ? response.data : [];
      setSearchResults(results);
      setActiveSearchIndex(0);
      console.log("searchResults after set:", results);
      return results;
    } catch (err) {
      console.error('Search error:', err);
      if (err.response?.status === 401) {
        setError('Session expired. Please login again.');
      } else {
        setError(err.response?.data?.error || 'Failed to search products');
      }
      setSearchResults([]);
      return [];
    } finally {
      setSearchLoading(false);
    }
  };

  // Select a grouped product to display its batches
  const handleSelectProductGroup = (group) => {
    if (!group || !Array.isArray(group.batches) || group.batches.length === 0) return;
    setSelectedProductGroup(group);
    setActiveBatchIndex(0);
    setSearchResults([]);
    setSearchQuery('');
  };

  // Select a specific batch, add to bill, and move focus to its quantity input
  const handleSelectBatch = (batch) => {
    if (!batch) return;
    pendingFocusQtyIdRef.current = batch.id;
    addProductToBill(batch);
    setSelectedProductGroup(null);
    setActiveBatchIndex(0);
    // Fallback focus if item was already at max stock and selectedProducts didn't re-render
    setTimeout(() => {
      if (pendingFocusQtyIdRef.current === batch.id) {
        const existingInput = quantityInputRefs.current[batch.id];
        if (existingInput) {
          existingInput.focus();
          existingInput.select();
          pendingFocusQtyIdRef.current = null;
        }
      }
    }, 50);
  };

  // Helper for Enter-key field navigation
  const moveFocusOnEnter = (e, nextRef, fallbackAction = null) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (nextRef && nextRef.current) {
        nextRef.current.focus();
        if (typeof nextRef.current.select === 'function' && nextRef.current.tagName === 'INPUT') {
          nextRef.current.select();
        }
      } else if (fallbackAction) {
        fallbackAction();
      }
    }
  };

  const focusPaymentSection = () => {
    if (isMobile && !showMobileBill) {
      pendingFocusPaymentRef.current = true;
      setShowMobileBill(true);
    } else {
      paymentMethodRef.current?.focus();
    }
  };

  const getNextAfterPaymentMethodRef = () => {
    switch (paymentMethod) {
      case 'cash':
        return cashReceivedRef;
      case 'card':
        return cardNumberRef;
      case 'upi':
        return upiIdRef;
      case 'cheque':
        return chequeNumberRef;
      default:
        return paidAmountRef;
    }
  };

  // Get product by barcode
  const getProductByBarcode = async () => {
    if (!isAuthenticated) return;
    if (!barcode.trim()) return;

    setLoading(true);
    setError('');

    try {
      const response = await api.get(`/billing/product/barcode/${barcode}`);
      if (response.data && response.data.id) {
        pendingFocusQtyIdRef.current = response.data.id;
      }
      addProductToBill(response.data);
      setBarcode('');
    } catch (err) {
      console.error('Barcode error:', err);
      if (err.response?.status === 401) {
        setError('Session expired. Please login again.');
      } else {
        setError(err.response?.data?.error || 'Product not found');
      }
    } finally {
      setLoading(false);
    }
  };

  // Add product to bill
  const addProductToBill = (product) => {
    const packSize = Math.max(1, parseInt(product.packSize, 10) || 1);
    const packMrp =
      product.packMrp !== undefined && product.packMrp !== null
        ? parseFloat(product.packMrp)
        : (product.mrp ? Number((parseFloat(product.mrp) * packSize).toFixed(2)) : null);
    const unitMrp =
      packSize > 1 && packMrp && packMrp > 0
        ? Number((packMrp / packSize).toFixed(2))
        : (product.mrp !== undefined && product.mrp !== null ? parseFloat(product.mrp) : parseFloat(product.sellPrice || 0));
    const unitSellPrice =
      packSize > 1 && unitMrp > 0
        ? unitMrp
        : (parseFloat(product.sellPrice) || unitMrp || 0);

    const existingProduct = selectedProducts.find(p => p.id === product.id);

    if (existingProduct) {
      if (existingProduct.quantity < product.quantity) {
        const updatedProducts = selectedProducts.map(p =>
          p.id === product.id
            ? {
              ...p,
              quantity: p.quantity + 1,
              total: (p.quantity + 1) * p.sellPrice
            }
            : p
        );
        setSelectedProducts(updatedProducts);
        setSuccess(`Added another ${product.name}`);
        setTimeout(() => setSuccess(''), 2000);
      } else {
        setError(`Insufficient stock! Max available: ${product.quantity}`);
        setTimeout(() => setError(''), 3000);
      }
    } else {
      if (product.quantity > 0) {
        const newProduct = {
          id: product.id,
          name: product.name,
          model: product.model || '',
          type: product.type || '',
          packSize,
          packMrp,
          batchNo: product.batchNo || '',
          expiryDate: formatExpiryMonthYear(product.expiryDate || ''),
          hsnCode: product.hsnCode || '',
          gstRate: product.gstRate ?? 5,
          sellPrice: unitSellPrice,
          mrp: unitMrp > 0 ? unitMrp : null,
          quantity: 1,
          total: unitSellPrice,
          maxQuantity: product.quantity,
          isPrescriptionRequired: product.isPrescriptionRequired || false
        };
        setSelectedProducts([...selectedProducts, newProduct]);

        if (newProduct.isPrescriptionRequired) {
          setIsPrescriptionRequired(true);
        }

        setSuccess(`${product.name} added to bill`);
        setTimeout(() => setSuccess(''), 2000);
      } else {
        setError('Out of stock!');
        setTimeout(() => setError(''), 3000);
      }
    }

    setSearchQuery('');
    setSearchResults([]);
  };

  // Update quantity
  const updateQuantity = (productId, newQuantity) => {
    const product = selectedProducts.find(p => p.id === productId);

    if (product) {
      newQuantity = parseInt(newQuantity) || 0;

      if (newQuantity >= 0 && newQuantity <= product.maxQuantity) {
        const updatedProducts = selectedProducts.map(p =>
          p.id === productId
            ? { ...p, quantity: newQuantity, total: newQuantity * p.sellPrice }
            : p
        );
        setSelectedProducts(updatedProducts);

        if (newQuantity === 0) {
          setSuccess(`${product.name} quantity set to 0`);
        } else {
          setSuccess(`Updated ${product.name} quantity`);
        }
        setTimeout(() => setSuccess(''), 2000);
      } else if (newQuantity > product.maxQuantity) {
        setError(`Invalid quantity! Max available: ${product.maxQuantity}`);
        setTimeout(() => setError(''), 3000);
      }
    }
  };

  // Remove product
  const removeProduct = (productId) => {
    const product = selectedProducts.find(p => p.id === productId);
    setSelectedProducts(selectedProducts.filter(p => p.id !== productId));
    setSuccess(`${product.name} removed from bill`);
    setTimeout(() => setSuccess(''), 2000);
  };

  // Calculate subtotal
  const calculateSubtotal = () => {
    return selectedProducts
      .filter(p => p.quantity > 0)
      .reduce((sum, p) => sum + p.total, 0);
  };

  // Calculate discount amount
  const calculateDiscountAmount = () => {
    const subtotal = calculateSubtotal();
    if (subtotal === 0) return 0;

    if (discountType === 'percentage') {
      return (subtotal * discount) / 100;
    }
    return Math.min(discount, subtotal);
  };

  // Calculate tax amount
  const calculateTaxAmount = () => {
    const subtotal = calculateSubtotal();
    const discountAmount = calculateDiscountAmount();
    const afterDiscount = subtotal - discountAmount;

    if (afterDiscount <= 0) return 0;

    if (taxType === 'percentage') {
      return (afterDiscount * tax) / 100;
    }
    return Math.min(tax, afterDiscount);
  };

  // Calculate total
  const calculateTotal = () => {
    const subtotal = calculateSubtotal();
    const discountAmount = calculateDiscountAmount();
    const taxAmount = calculateTaxAmount();
    return Math.max(0, subtotal - discountAmount + taxAmount);
  };

  // Calculate change
  const calculateChange = () => {
    const total = calculateTotal();
    return Math.max(0, paidAmount - total);
  };

  // Calculate due amount
  const calculateDue = () => {
    const total = calculateTotal();
    return Math.max(0, total - paidAmount);
  };

  // Handle discount change
  const handleDiscountChange = (value) => {
    setManualDiscount(true);
    const numValue = parseFloat(value) || 0;
    const subtotal = calculateSubtotal();

    if (discountType === 'percentage') {
      if (numValue > 100) {
        setError('Percentage discount cannot exceed 100%');
        setDiscount(100);
      } else if (numValue < 0) {
        setDiscount(0);
      } else {
        setDiscount(numValue);
      }
    } else {
      if (numValue > subtotal) {
        setError('Fixed discount cannot exceed subtotal');
        setDiscount(subtotal);
      } else if (numValue < 0) {
        setDiscount(0);
      } else {
        setDiscount(numValue);
      }
    }

    setTimeout(() => setError(''), 3000);
  };

  // Handle discount type change
  const handleDiscountTypeChange = (type) => {
    setManualDiscount(true);
    const subtotal = calculateSubtotal();
    setDiscountType(type);

    if (type === 'percentage') {
      if (discountType === 'fixed' && subtotal > 0) {
        const percentage = (discount / subtotal) * 100;
        setDiscount(Math.min(100, Math.round(percentage * 100) / 100));
      } else if (discount > 100) {
        setDiscount(100);
      }
    } else {
      if (discountType === 'percentage' && subtotal > 0) {
        const fixed = (subtotal * discount) / 100;
        setDiscount(Math.min(subtotal, Math.round(fixed * 100) / 100));
      } else if (discount > subtotal) {
        setDiscount(subtotal);
      }
    }
  };

  // Reset discount to customer default
  const resetDiscountToDefault = () => {
    setManualDiscount(false);
    if (customerType === 'internal') {
      setDiscount(10);
      setDiscountType('percentage');
    } else {
      setDiscount(0);
      setDiscountType('percentage');
    }
  };

  // Handle cash payment
  const handleCashPayment = (received) => {
    const amount = parseFloat(received) || 0;
    setCashReceived(amount);
    setPaidAmount(amount);
  };

  // Handle exact payment
  const handleExactPayment = () => {
    const total = calculateTotal();
    setPaidAmount(total);
    if (paymentMethod === 'cash') {
      setCashReceived(total);
    }
  };

  // Save bill to database
  const saveBillToDatabase = async () => {
    const activeProducts = selectedProducts.filter(p => p.quantity > 0);

    if (activeProducts.length === 0) {
      setError('No items with quantity > 0 to save!');
      return null;
    }

    setLoading(true);
    setError('');

    try {
      const resolvedCustomerName = (customerName && customerName !== 'Walk-in Customer')
        ? customerName
        : (patientName.trim() || 'Walk-in Customer');

      const billData = {
        customerId: selectedCustomerId,
        customerName: resolvedCustomerName,
        customerPhone: customerPhone,
        customerEmail: customerEmail,
        customerGST: customerGST,
        customerAddress: customerAddress,
        customerType: customerType === 'internal' ? 'internal' : 'regular',
        doctorName: doctorName,
        doctorRegNo: doctorRegNo,
        patientName: patientName,
        patientAge: patientAge,
        patientGender: patientGender,
        prescriptionImage: prescriptionImage,
        companyId: selectedCompany?.id,
        discount: discount,
        discountType: discountType === 'percentage' ? 'percentage' : 'amount',
        tax: tax,
        taxType: taxType === 'percentage' ? 'percentage' : 'amount',
        paidAmount: paidAmount,
        paymentMethod: paymentMethod,
        createdBy: JSON.parse(localStorage.getItem('user'))?.id,
        createdByName: createdBy,
        items: activeProducts.map(p => ({
          productId: p.id,
          quantity: p.quantity
        }))
      };

      console.log('Saving bill:', billData);

      const response = await api.post('/billing/bills', billData);

      if (response.data.success) {
        setSuccess(
          response.data.patientId
            ? `Bill saved! Customer details synced (${response.data.patientId}).`
            : 'Bill saved successfully!'
        );
        if (response.data.customerId) {
          setSelectedCustomerId(response.data.customerId);
        }
        setSavedBillId(response.data.billId);
        setBillNumber(response.data.billNumber);
        setLastGeneratedBill({
          billNumber: response.data.billNumber,
          customerPhone: customerPhone,
          customerName: resolvedCustomerName
        });
        setShowWhatsApp(true);
        setBillSaved(true);
        notifyInventorySync('customer_bill_saved');
        loadSavedCustomers();

        return {
          billId: response.data.billId,
          billNumber: response.data.billNumber
        };
      } else {
        throw new Error(response.data.error || 'Failed to save bill');
      }
    } catch (err) {
      console.error('Save bill error:', err);
      setError(err.response?.data?.error || err.message || 'Failed to save bill');
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Generate HTML content for bill
  const generateBillHTML = (overrideBillNumber = null) => {
    const activeBillNumber = overrideBillNumber || billNumber;
    const subtotal = calculateSubtotal();
    const discountAmount = calculateDiscountAmount();
    const taxAmount = calculateTaxAmount();
    const total = calculateTotal();
    const due = calculateDue();
    const change = calculateChange();
    const activeProducts = selectedProducts.filter(p => p.quantity > 0);

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Bill - ${activeBillNumber}</title>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            * {
              margin: 0;
              padding: 0;
              box-sizing: border-box;
            }
            
            @page {
              size: 210mm 148mm;
              margin: 5mm;
            }
            body {
              margin: 0;
              padding: 0;
              width: 200mm;
              font-family: 'Courier New', monospace;
              font-size: 14px;
              line-height: 1.4;
              background: white;
            }
            
            #billPaper {
              width: 200mm;
              max-width: 100%;
              min-height: 138mm;
              margin: 0 auto;
              padding: 6mm 8mm;
              background: white;
              box-sizing: border-box;
            }
            
            .bill-header {
              text-align: center;
              margin-bottom: 6px;
            }
            .bill-logo {
              max-width: 120px;
              max-height: 60px;
              margin-bottom: 5px;
              object-fit: contain;
            }
            .bill-header h1 {
              font-size: 26px;
              letter-spacing: 0px;
              margin-bottom: 4px;
              color: #000;
              font-weight: bold;
              text-align: center;
            }
            
            .bill-header p {
              text-align: center;
            }
            
            .bill-header .owner {
              font-size: 13px;
              font-weight: bold;
              color: #333;
              margin: 2px 0;
            }
            
            .bill-header p {
              font-size: 12px;
              color: #333;
              margin: 2px 0;
              line-height: 1.3;
            }
            
            .bill-info {
              margin: 6px 0;
              padding: 5px 0;
            }
            
            .bill-info-row {
              display: flex;
              justify-content: space-between;
              margin-bottom: 3px;
              font-size: 13px;
            }
            
            .bill-number {
              font-weight: bold;
              color: #007bff;
            }
            
            .customer-section {
              margin: 10px 0;
              padding: 8px;
              background: #f9f9f9;
              border-radius: 2px;
              border: 1px solid #e9ecef;
            }
            
            .customer-row {
              display: flex;
              justify-content: space-between;
              margin-bottom: 4px;
              font-size: 13px;
            }
            
            .customer-label {
              font-weight: bold;
              color: #555;
            }
            
            .customer-value {
              color: #333;
              max-width: 180px;
              text-align: right;
            }
            
            .customer-type-badge {
              padding: 2px 6px;
              border-radius: 3px;
              font-size: 11px;
              font-weight: bold;
              text-transform: uppercase;
            }
            
            .internal-badge {
              background: #cce5ff;
              color: #004085;
            }
            
            .external-badge {
              background: #fff3cd;
              color: #856404;
            }
            
            .bill-items {
              margin: 10px 0;
            }
            
            .bill-items table {
              width: 100%;
              border-collapse: collapse;
              font-size: 13px;
            }
            
            .bill-items th {
              font-weight: bold;
              padding: 5px 4px;
              border-top: 1px solid #000;
              border-bottom: 1px solid #000;
              background: #f0f0f0;
              text-align: left;
              font-size: 13px;
            }
            
            .bill-items td {
              padding: 5px 4px;
              border-bottom: 1px dotted #ccc;
              font-size: 13px;
              vertical-align: top;
            }
            
            .bill-items tfoot td {
              border-top: 1px solid #000;
              border-bottom: none;
              font-weight: bold;
            }
            
            .bill-item-empty {
              text-align: center;
              color: #999;
              padding: 12px;
              font-style: italic;
              font-size: 13px;
            }
            
            .bill-item-name {
              display: flex;
              flex-direction: column;
            }
            
            .bill-item-small {
              font-size: 11px;
              color: #555;
            }
            
            .bill-summary {
              margin: 10px 0;
              padding: 8px 0;
              border-top: 1px solid #000;
            }
            
            .summary-row {
              display: flex;
              justify-content: space-between;
              margin-bottom: 4px;
              font-size: 13px;
            }
            
            .summary-row-total {
              font-weight: bold;
              font-size: 15px;
              border-top: 1px dashed #000;
              padding-top: 6px;
              margin-top: 6px;
              color: #111;
            }
            
            .payment-section {
              margin: 10px 0;
              padding: 8px;
              background: #f0f0f0;
              border-radius: 2px;
              border: 1px solid #ddd;
              font-size: 13px;
            }
            
            .payment-row {
              display: flex;
              justify-content: space-between;
              margin-bottom: 4px;
              align-items: center;
            }
            
            .bill-footer {
              text-align: center;
              margin-top: 15px;
              padding-top: 10px;
              border-top: none;
              font-size: 12px;
            }
            
            .bill-footer p {
              margin-bottom: 2px;
              color: #333;
            }
            
            .change-amount {
              font-weight: bold;
              color: ${paidAmount >= total ? '#28a745' : '#dc3545'};
              font-size: 13px;
            }
            
            .created-by {
              margin-top: 8px;
              padding-top: 5px;
              border-top: 1px dotted #ccc;
              font-size: 11px;
              text-align: center;
              color: #555;
            }
          </style>
        </head>
        <body>
          <div id="billPaper">
            <div class="bill-header">
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-bottom:4px;border-bottom:1px solid #333;padding-bottom:4px;">
                <span style="font-weight:bold;text-decoration:underline;font-size:14px;">CASH BILL</span>
                ${shopDetails.phone ? `<span style="font-weight:bold;">Mob: ${shopDetails.phone}</span>` : ''}
              </div>
              <h1>${shopDetails.name}</h1>
              <p>${shopDetails.address}</p>
              ${shopDetails.city ? `<p>${shopDetails.city}</p>` : ''}
            </div>
            
            <div class="bill-info">
              <div class="bill-info-row">
                <span>Bill No:</span>
                <span class="bill-number">${activeBillNumber}</span>
              </div>
              <div class="bill-info-row">
                <span>Date:</span>
                <span>${currentDate}</span>
              </div>
              <div class="bill-info-row">
                <span>Time:</span>
                <span>${currentTime}</span>
              </div>
            </div>
            
            <div class="customer-section">
              <div class="customer-row">
                <span class="customer-label">Customer Type:</span>
                <span class="customer-type-badge ${customerType === 'internal' ? 'internal-badge' : 'external-badge'}">
                  ${customerType === 'internal' ? '🏢 INTERNAL' : '👤 EXTERNAL'}
                </span>
              </div>
              
              <div class="customer-row">
                <span class="customer-label">Name:</span>
                <span class="customer-value">${customerName}</span>
              </div>
              
              ${customerPhone ? `
              <div class="customer-row">
                <span class="customer-label">Phone:</span>
                <span class="customer-value">${customerPhone}</span>
              </div>
              ` : ''}
              
              ${customerEmail ? `
              <div class="customer-row">
                <span class="customer-label">Email:</span>
                <span class="customer-value">${customerEmail}</span>
              </div>
              ` : ''}
              
              ${customerAddress ? `
              <div class="customer-row">
                <span class="customer-label">Address:</span>
                <span class="customer-value">${customerAddress}</span>
              </div>
              ` : ''}
              
              ${customerGST ? `
              <div class="customer-row">
                <span class="customer-label">GST:</span>
                <span class="customer-value">${customerGST}</span>
              </div>
              ` : ''}
            </div>
            
            ${discount > 0 ? `
            <div class="discount-section">
              <div class="discount-amount">
                Discount Amount: -₹${discountAmount.toFixed(2)}
                ${!manualDiscount && customerType === 'internal' ? ' (Staff discount)' : ''}
              </div>
            </div>
            ` : ''}
            
            <div class="bill-items">
              <table>
                <thead>
                  <tr>
                    <th>Qty.</th>
                    <th>PARTICULARS</th>
                    <th>Batch</th>
                    <th>Expiry</th>
                    <th style="text-align:right">MRP</th>
                    <th style="text-align:right">Amount<br/><span style="font-size:11px;font-weight:normal">Rs.&nbsp;&nbsp;&nbsp;&nbsp;P.</span></th>
                  </tr>
                </thead>
                <tbody>
                  ${activeProducts.length === 0 ? `
                    <tr><td colspan="6" style="text-align:center;color:#999;font-style:italic;padding:15px 0">--- No items in bill ---</td></tr>
                  ` : activeProducts.map(product => `
                    <tr>
                      <td>${product.quantity}</td>
                      <td>
                        <div class="bill-item-name">
                          ${product.name}
                          ${product.model ? `<small class="bill-item-small">${product.model}</small>` : ''}
                        </div>
                      </td>
                      <td style="font-size:12px">${product.batchNo || ''}</td>
                      <td style="font-size:12px">${product.expiryDate || ''}</td>
                      <td style="text-align:right">${product.mrp ? Number(product.mrp).toFixed(2) : Number(product.sellPrice || 0).toFixed(2)}</td>
                      <td style="text-align:right">₹${product.total.toFixed(2)}</td>
                    </tr>
                  `).join('')}
                </tbody>
                <tfoot>
                  <tr>
                    <td colspan="4">E. &amp; O.E.</td>
                    <td>TOTAL</td>
                    <td style="text-align:right">₹${total.toFixed(2)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            
            <div class="bill-summary">
              <div class="summary-row">
                <span>Subtotal:</span>
                <span>₹${subtotal.toFixed(2)}</span>
              </div>
              
              ${discount > 0 ? `
              <div class="summary-row">
                <span>Discount (${discount}${discountType === 'percentage' ? '%' : '₹'}):</span>
                <span>-₹${discountAmount.toFixed(2)}</span>
              </div>
              ` : ''}
              
              <div class="summary-row">
                <span>After Discount:</span>
                <span>₹${(subtotal - discountAmount).toFixed(2)}</span>
              </div>
              
              ${tax > 0 ? `
              <div class="summary-row">
                <span>Tax (${tax}${taxType === 'percentage' ? '%' : '₹'}):</span>
                <span>+₹${taxAmount.toFixed(2)}</span>
              </div>
              ` : ''}
              
              <div class="summary-row summary-row-total">
                <span>Total:</span>
                <span>₹${total.toFixed(2)}</span>
              </div>
            </div>
            
            <div class="payment-section">
              <div class="payment-row">
                <span>Payment Method:</span>
                <span>${paymentMethod.toUpperCase()}</span>
              </div>
              
              <div class="payment-row">
                <span>Paid Amount:</span>
                <span>₹${paidAmount.toFixed(2)}</span>
              </div>
              
              <div class="payment-row">
                <span>Payment Status:</span>
                <span style="color: ${paymentStatus === 'paid' ? '#28a745' : paymentStatus === 'partial' ? '#ffc107' : '#dc3545'}; font-weight: bold;">
                  ${paymentStatus.toUpperCase()}
                </span>
              </div>
              
              ${due > 0 && paymentStatus !== 'pending' ? `
              <div class="payment-row">
                <span>Due Amount:</span>
                <span>₹${due.toFixed(2)}</span>
              </div>
              ` : ''}
              
              ${paymentMethod === 'cash' && paidAmount >= total ? `
              <div class="payment-row">
                <span>Change:</span>
                <span class="change-amount">₹${change.toFixed(2)}</span>
              </div>
              ` : ''}
            </div>
            
            <div class="bill-footer">
              <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 10px; padding-top: 8px; border-top: 1px solid #333; font-size: 12px; text-align: left;">
                <div>
                  <p style="margin: 0 0 2px 0;"><strong>Mobile:</strong> ${shopDetails.phone || defaultShopDetails.phone}</p>
                </div>
                <div style="text-align: right; display: flex; flex-direction: column; align-items: flex-end;">
                  <div style="border-top: 1px dotted #333; width: 115px; margin-bottom: 3px;"></div>
                  <strong style="line-height: 1.2;">Signature</strong>
                  <div style="font-size: 11px; color: #444; margin-top: 2px; letter-spacing: 0.2px;">Reg. No: 56700/A1</div>
                </div>
              </div>
              <p style="margin-top: 8px;">Thank you for your purchase!</p>
              <p>** Computer generated bill **</p>
              ${paymentMethod !== 'cash' && transactionId ? `
              <p>${paymentMethod.toUpperCase()}: ${transactionId}</p>
              ` : ''}
            </div>
          </div>
        </body>
      </html>
    `;
  };

  // Download bill as HTML file
  const downloadBill = (overrideBillNumber = null) => {
    const activeBillNumber = overrideBillNumber || billNumber;
    const subtotal = calculateSubtotal();
    if (subtotal === 0) {
      setError('No items with quantity > 0 to download!');
      setTimeout(() => setError(''), 3000);
      return;
    }

    const billHTML = generateBillHTML(activeBillNumber);
    const blob = new Blob([billHTML], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Bill_${String(activeBillNumber || 'receipt').replace(/[/\\]/g, '-')}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Handle payment completion
  const handlePaymentComplete = async () => {
    const subtotal = calculateSubtotal();
    if (subtotal === 0) {
      setError('No items with quantity > 0 in bill!');
      setTimeout(() => setError(''), 3000);
      return;
    }

    const savedData = await saveBillToDatabase();

    if (savedData) {
      downloadBill(savedData.billNumber);
      resetBillState();
      setSuccess(`Bill ${savedData.billNumber} saved & downloaded! Ready for next bill.`);
      setTimeout(() => setSuccess(''), 4000);
    }
  };

  // Handle print
  const handlePrint = async () => {
    const subtotal = calculateSubtotal();
    if (subtotal === 0) {
      setError('No items with quantity > 0 to print!');
      setTimeout(() => setError(''), 3000);
      return;
    }

    const savedData = await saveBillToDatabase();

    if (savedData) {
      const billContent = billPaperRef.current.outerHTML;
      const printWindow = window.open('', '_blank');

      if (printWindow) {
        printWindow.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Bill - ${billNumber}</title>
              <meta charset="UTF-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
              <style>
                * {
                  margin: 0;
                  padding: 0;
                  box-sizing: border-box;
                  border: none;
                  background: none;
                  box-shadow: none;
                  outline: none;
                }
                
                body {
                  margin: 0;
                  padding: 0;
                  width: 200mm;
                  font-family: 'Courier New', monospace;
                  font-size: 14px;
                  line-height: 1.4;
                  background: white;
                }
                
                #billPaper {
                  width: 200mm;
                  max-width: 100%;
                  min-height: 138mm;
                  margin: 0 auto;
                  padding: 6mm 8mm;
                  background: white;
                  border: none;
                  box-sizing: border-box;
                }
                
                .bill-header {
                  text-align: center;
                  margin-bottom: 6px;
                  padding-bottom: 0px;
                  border-bottom: none !important;
                }
                
                .bill-header h1 {
                  font-size: 26px !important;
                  font-weight: bold !important;
                  letter-spacing: 0px !important;
                  color: #000 !important;
                  text-align: center !important;
                }
                
                .bill-header p {
                  text-align: center !important;
                }
                
                .bill-info {
                  margin: 6px 0 !important;
                  padding: 4px 0 !important;
                }
                
                .customer-section {
                  margin: 10px 0;
                  padding: 6px;
                  border: 1px solid #ddd !important;
                }
                
                .customer-row {
                  display: flex;
                  justify-content: space-between;
                  margin-bottom: 3px;
                  font-size: 13px;
                }
                
                .customer-type-badge {
                  padding: 2px 6px;
                  border-radius: 3px;
                  font-size: 11px;
                  font-weight: bold;
                }
                
                .internal-badge {
                  background: #cce5ff !important;
                  color: #004085 !important;
                }
                
                .external-badge {
                  background: #fff3cd !important;
                  color: #856404 !important;
                }
                
                .bill-items table {
                  width: 100%;
                  border-collapse: collapse;
                  font-size: 13px;
                }
                
                .bill-items th {
                  font-weight: bold;
                  padding: 5px 4px;
                  border-top: 1px solid #000 !important;
                  border-bottom: 1px solid #000 !important;
                  text-align: left;
                  font-size: 13px;
                }
                
                .bill-items td {
                  padding: 5px 4px;
                  border-bottom: 1px dotted #000 !important;
                  font-size: 13px;
                  vertical-align: top;
                }
                
                .bill-items tfoot td {
                  border-top: 1px solid #000 !important;
                  border-bottom: none !important;
                  font-weight: bold;
                }
                
                .bill-summary {
                  margin: 10px 0;
                  padding: 8px 0;
                  border-top: 1px solid #000 !important;
                }
                
                .summary-row {
                  display: flex;
                  justify-content: space-between;
                  margin-bottom: 4px;
                  font-size: 13px;
                }
                
                .summary-row-total {
                  font-weight: bold;
                  font-size: 15px;
                  border-top: 1px dashed #000 !important;
                  padding-top: 6px;
                  margin-top: 6px;
                }
                
                .bill-footer {
                  text-align: center;
                  margin-top: 15px;
                  padding-top: 10px;
                  border-top: none !important;
                  font-size: 12px;
                }
                
                .created-by {
                  margin-top: 8px;
                  padding-top: 5px;
                  border-top: 1px dotted #000 !important;
                  font-size: 11px;
                  text-align: center;
                }
                
                input, select, button, textarea, .no-print {
                  display: none !important;
                }

                .print-only {
                  display: inline !important;
                }
                
                .payment-section {
                  display: none !important;
                }
                
                .discount-section {
                  display: none !important;
                }
                
                * {
                  background: white !important;
                  color: black !important;
                  -webkit-print-color-adjust: exact;
                  print-color-adjust: exact;
                }
                
                @page {
                  size: 210mm 148mm;
                  margin: 5mm;
                }
              </style>
            </head>
            <body>
              ${billContent}
              <script>
                window.onload = function() {
                  setTimeout(function() {
                    window.print();
                    setTimeout(function() {
                      window.close();
                    }, 500);
                  }, 300);
                };
              </script>
            </body>
          </html>
        `);
        printWindow.document.close();
      } else {
        setError('Pop-up blocked! Please allow pop-ups for this site to print.');
        setTimeout(() => setError(''), 3000);
      }
    }
  };

  // Handle WhatsApp share
  const handleWhatsAppShare = () => {
    if (!customerPhone) {
      setError('Please enter customer phone number to share via WhatsApp');
      setTimeout(() => setError(''), 3000);
      return;
    }

    const cleanPhone = customerPhone.replace(/\D/g, '');

    if (cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit phone number');
      setTimeout(() => setError(''), 3000);
      return;
    }

    const whatsappNumber = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    const subtotal = calculateSubtotal();
    const discountAmount = calculateDiscountAmount();
    const taxAmount = calculateTaxAmount();
    const total = calculateTotal();
    const due = calculateDue();
    const activeProducts = selectedProducts.filter(p => p.quantity > 0);

    let message = `*BAIRAVA MEDICALS*\n`;
    message += `${shopDetails.address}\n`;
    message += `${shopDetails.city}\n`;
    if (shopDetails.phone) message += `Ph: ${shopDetails.phone}\n`;
    message += `Bill No: ${billNumber}\n`;
    message += `Date: ${currentDate} ${currentTime}\n`;
    message += `Customer: ${customerName}\n`;
    message += `Type: ${customerType === 'internal' ? 'INTERNAL' : 'EXTERNAL'}\n`;
    if (doctorName) message += `Doctor: ${doctorName}\n`;
    if (patientAge) message += `Patient: ${patientAge}Y / ${patientGender}\n`;
    message += `================\n`;
    message += `ITEMS:\n`;

    activeProducts.forEach(p => {
      message += `${p.name.substring(0, 15)}... ${p.quantity}x ₹${p.sellPrice} = ₹${p.total.toFixed(2)}\n`;
    });

    message += `================\n`;
    message += `Subtotal: ₹${subtotal.toFixed(2)}\n`;
    if (discountAmount > 0) message += `Discount: -₹${discountAmount.toFixed(2)}\n`;
    if (taxAmount > 0) message += `Tax: +₹${taxAmount.toFixed(2)}\n`;
    message += `*TOTAL: ₹${total.toFixed(2)}*\n`;
    message += `================\n`;
    message += `Payment: ${paymentMethod.toUpperCase()}\n`;
    message += `Paid: ₹${paidAmount.toFixed(2)}\n`;
    message += `Status: ${paymentStatus.toUpperCase()}\n`;
    if (due > 0) message += `Due: ₹${due.toFixed(2)}\n`;
    message += `================\n`;
    message += `Thank you for shopping with us!\n`;
    message += `Created by: ${createdBy}`;

    const encodedMessage = encodeURIComponent(message);
    window.open(`https://wa.me/${whatsappNumber}?text=${encodedMessage}`, '_blank');

    setSuccess('WhatsApp opened with bill details!');
    setTimeout(() => setSuccess(''), 3000);
  };

  // Reset all bill state and start a fresh next bill
  const resetBillState = () => {
    setSelectedProducts([]);
    setSearchQuery('');
    setSearchResults([]);
    setSelectedProductGroup(null);
    setActiveSearchIndex(0);
    setActiveBatchIndex(0);
    setBarcode('');
    setShowMobileBill(false);
    setCustomerName('Walk-in Customer');
    setCustomerPhone('');
    setCustomerEmail('');
    setCustomerGST('');
    setCustomerAddress('');
    setCustomerType('external');
    setCustomerDiscount(0);
    setDoctorName('');
    setDoctorRegNo('');
    setPatientName('');
    setPatientAge('');
    setPatientGender('Male');
    setSelectedCustomerId(null);
    setPrescriptionImage(null);
    setIsPrescriptionRequired(false);
    setDiscount(0);
    setDiscountType('percentage');
    setManualDiscount(false);
    setTax(0);
    setTaxType('percentage');
    setPaidAmount(0);
    setCashReceived(0);
    setPaymentMethod('cash');
    setPaymentStatus('pending');
    setCardNumber('');
    setCardHolderName('');
    setUpiId('');
    setTransactionId('');
    setBankName('');
    setChequeNumber('');
    setError('');
    setSuccess('');
    setBillSaved(false);
    setShowWhatsApp(false);
    setLastGeneratedBill(null);
    setSavedBillId(null);
    updateDateTime();
    generateBillNumber();
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 0);
  };

  // Clear bill
  const clearBill = () => {
    if (window.confirm('Clear all items?')) {
      resetBillState();
    }
  };

  // Handle new bill
  const handleNewBill = () => {
    clearBill();
  };

  // Handle key press for barcode
  const handleBarcodeKeyPress = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (barcode.trim()) {
        getProductByBarcode();
      } else {
        doctorNameRef.current?.focus();
      }
    }
  };

  // Test API connection
  const testAPIConnection = async () => {
    try {
      const response = await api.get('/health');
      console.log('API Health:', response.data);
    } catch (err) {
      console.error('API Health Check Failed:', err);
    }
  };

  // Run API test on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { testAPIConnection(); }, []);

  // Filter out items with quantity 0 for display in bill summary
  const activeProducts = selectedProducts.filter(p => p.quantity > 0);
  const subtotal = calculateSubtotal();
  const discountAmount = calculateDiscountAmount();
  const taxAmount = calculateTaxAmount();
  const total = calculateTotal();
  const due = calculateDue();
  const change = calculateChange();

  // Dynamic styles
  const dynamicStyles = {
    changeAmount: {
      fontWeight: 'bold',
      color: paidAmount >= total ? '#28a745' : '#dc3545',
      fontSize: '14px',
    },
    zeroQuantity: {
      opacity: 0.65,
      background: 'rgba(245, 158, 11, 0.14)',
      borderColor: 'rgba(245, 158, 11, 0.4)',
    }
  };

  // Toggle mobile bill view
  const toggleMobileBill = () => {
    setShowMobileBill(!showMobileBill);
  };

  // Show login required message if not authenticated
  if (!isAuthenticated) {
    return (
      <div style={{ ...baseStyles.container, gridTemplateColumns: '1fr', justifyContent: 'center', alignItems: 'center' }}>
        <div style={{ background: '#1e293b', border: '1px solid #334155', color: '#f8fafc', padding: '40px', borderRadius: '12px', textAlign: 'center', maxWidth: '420px', margin: '0 auto' }}>
          <h2 style={{ color: '#f8fafc' }}>🔒 Authentication Required</h2>
          <p style={{ color: '#fca5a5', margin: '20px 0' }}>{error || 'Please login to access billing'}</p>
          <button
            style={{ ...baseStyles.btn, ...baseStyles.btnPrimary, padding: '10px 30px', margin: '0 auto' }}
            onClick={() => window.location.href = '/login'}
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }

  // Handle phone number input change
  const handlePhoneChange = (e) => {
    const value = e.target.value.replace(/\D/g, '');
    if (value.length <= 10) {
      setCustomerPhone(value);
    }
  };

  return (
    <div style={baseStyles.container}>
      {/* Left Panel - Product Search & Selection */}
      <div style={baseStyles.productPanel} className="no-print">
        <h2 style={baseStyles.productPanelTitle}>🔍 Search & Add Products</h2>

        {/* Company Selector */}
        {companies.length > 0 && (
          <div style={baseStyles.companySelector}>
            <div
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              onClick={() => setShowCompanySelector(!showCompanySelector)}
            >
              <span>🏢 <span style={baseStyles.companyName}>{selectedCompany ? selectedCompany.name : 'Select Company'}</span></span>
              <span style={{ fontSize: '12px' }}>{showCompanySelector ? '▲' : '▼'}</span>
            </div>
            {showCompanySelector && (
              <div style={baseStyles.companyDropdown}>
                {(Array.isArray(companies) ? companies : []).map(company => (
                  <div
                    key={company.id}
                    style={baseStyles.companyOption}
                    onClick={() => handleCompanySelect(company)}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#334155'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    {company.name}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {error && <div style={{ ...baseStyles.alert, ...baseStyles.alertError }}>⚠️ {error}</div>}
        {success && <div style={{ ...baseStyles.alert, ...baseStyles.alertSuccess }}>✅ {success}</div>}

        {/* Product Search - Dark theme aligned */}
        <div style={{ ...baseStyles.searchSection, border: '1px solid #3b82f6', background: '#0f172a' }}>
          <div style={baseStyles.searchBox} ref={searchBoxRef}>
            <label style={{ ...baseStyles.searchLabel, fontSize: isMobile ? '13px' : '15px', color: '#60a5fa' }}>
              🔍 Search Products (↑/↓ &amp; Enter to select, Enter when empty for Patient Details):
            </label>
            <input
              ref={searchInputRef}
              type="text"
              style={{ ...baseStyles.searchInput, borderColor: '#3b82f6' }}
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (selectedProductGroup) {
                  setSelectedProductGroup(null);
                }
                if (e.target.value.trim().length < 1) {
                  setSearchResults([]);
                  setActiveSearchIndex(0);
                }
              }}
              onKeyDown={async (e) => {
                if (e.key === 'ArrowDown' && groupedSearchResults.length > 0) {
                  e.preventDefault();
                  setActiveSearchIndex((prev) => (prev + 1) % groupedSearchResults.length);
                } else if (e.key === 'ArrowUp' && groupedSearchResults.length > 0) {
                  e.preventDefault();
                  setActiveSearchIndex((prev) => (prev - 1 + groupedSearchResults.length) % groupedSearchResults.length);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setSearchResults([]);
                  setSelectedProductGroup(null);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (groupedSearchResults.length > 0) {
                    const targetGroup = groupedSearchResults[activeSearchIndex] || groupedSearchResults[0];
                    handleSelectProductGroup(targetGroup);
                  } else if (searchQuery.trim().length >= 1) {
                    const freshResults = await searchProducts(searchQuery.trim());
                    const freshGroups = groupSearchResults(freshResults);
                    if (freshGroups.length > 0) {
                      handleSelectProductGroup(freshGroups[0]);
                    }
                  } else if (selectedProductGroup) {
                    batchSelectorRef.current?.focus();
                  } else {
                    doctorNameRef.current?.focus();
                  }
                }
              }}
              placeholder="Type product name or model..."
              autoComplete="off"
              autoFocus
              onFocus={(e) => e.target.style.borderColor = '#60a5fa'}
              onBlur={(e) => e.target.style.borderColor = '#3b82f6'}
            />
            {searchLoading && <div style={baseStyles.searchLoading}>Searching...</div>}

            {/* Search Results Dropdown (Grouped by Product) */}
            {groupedSearchResults.length > 0 && searchQuery.trim().length >= 1 && (
              <div style={baseStyles.searchResults}>
                {groupedSearchResults.map((group, idx) => {
                  const isActive = idx === activeSearchIndex;
                  const firstBatch = group.batches[0] || {};
                  return (
                    <div
                      key={group.key}
                      ref={(el) => { searchItemRefs.current[idx] = el; }}
                      style={{
                        ...baseStyles.searchResultItem,
                        background: isActive ? '#334155' : '#1e293b',
                        borderLeft: isActive ? '4px solid #38bdf8' : '4px solid transparent',
                      }}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectProductGroup(group);
                      }}
                      onMouseEnter={() => setActiveSearchIndex(idx)}
                    >
                      <div style={baseStyles.resultInfo}>
                        <div style={baseStyles.resultName}>
                          {group.name}
                          {group.type ? (
                            <span style={{ fontSize: '11px', fontWeight: '500', color: '#38bdf8', marginLeft: '6px' }}>
                              ({group.type}{Number(group.packSize || 1) > 1 ? ` 1×${group.packSize}'s` : ''})
                            </span>
                          ) : null}
                        </div>
                        <div style={baseStyles.resultDetails}>
                          {group.model && `${group.model} | `}
                          {group.batches.length} {group.batches.length === 1 ? 'batch' : 'batches'} | Total Stock: {group.totalStock}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={baseStyles.resultPrice}>
                          ₹{Number(firstBatch.mrp || firstBatch.sellPrice || 0).toFixed(2)}
                          {Number(firstBatch.packSize || 1) > 1 ? <span style={{ fontSize: '10px', fontWeight: 'normal' }}>/unit</span> : null}
                        </div>
                        <div style={{ fontSize: isMobile ? '9px' : '10px', color: '#38bdf8' }}>
                          {isActive ? '↵ Enter for batches' : 'View batches'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Batch Selector Panel (Visible after selecting a product) */}
            {selectedProductGroup && (
              <div
                ref={batchSelectorRef}
                tabIndex={0}
                onKeyDown={(e) => {
                  const batches = selectedProductGroup.batches || [];
                  if (batches.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveBatchIndex((prev) => (prev + 1) % batches.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveBatchIndex((prev) => (prev - 1 + batches.length) % batches.length);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSelectBatch(batches[activeBatchIndex] || batches[0]);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setSelectedProductGroup(null);
                    searchInputRef.current?.focus();
                  }
                }}
                style={{
                  marginTop: '10px',
                  background: '#1e293b',
                  border: '2px solid #10b981',
                  borderRadius: '8px',
                  padding: '10px',
                  outline: 'none',
                  boxShadow: '0 8px 20px rgba(0, 0, 0, 0.45)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '8px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: '700', color: '#34d399' }}>
                      📦 Available Batches — {selectedProductGroup.name}
                      {selectedProductGroup.model ? ` (${selectedProductGroup.model})` : ''}
                    </div>
                    <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                      Use ↑/↓ to choose batch and press <strong>Enter</strong> to go to Quantity (Esc to cancel)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProductGroup(null);
                      searchInputRef.current?.focus();
                    }}
                    style={{
                      background: 'rgba(148, 163, 184, 0.15)',
                      color: '#cbd5e1',
                      border: '1px solid #475569',
                      borderRadius: '6px',
                      padding: '4px 8px',
                      cursor: 'pointer',
                      fontSize: '11px',
                    }}
                  >
                    ✕ Close
                  </button>
                </div>

                <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {(selectedProductGroup.batches || []).map((batch, bIdx) => {
                    const isBatchActive = bIdx === activeBatchIndex;
                    return (
                      <div
                        key={batch.id}
                        ref={(el) => { batchItemRefs.current[bIdx] = el; }}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelectBatch(batch);
                        }}
                        onMouseEnter={() => setActiveBatchIndex(bIdx)}
                        style={{
                          padding: '9px 12px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          background: isBatchActive ? 'rgba(16, 185, 129, 0.2)' : '#0f172a',
                          border: isBatchActive ? '1px solid #10b981' : '1px solid #334155',
                          transition: 'background 0.15s',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: '700', color: '#f8fafc' }}>
                            Batch: {batch.batchNo || 'No Batch'}
                            <span style={{ marginLeft: '10px', fontSize: '12px', fontWeight: '500', color: '#fbbf24' }}>
                              Exp: {formatExpiryMonthYear(batch.expiryDate) || 'N/A'}
                            </span>
                          </div>
                          <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
                            Stock: <strong style={{ color: '#34d399' }}>{batch.quantity}</strong>
                            {Number(batch.packSize || 1) > 1 && batch.packMrp ? (
                              <span> | Pack MRP: ₹{Number(batch.packMrp).toFixed(2)} (1×{batch.packSize}&apos;s)</span>
                            ) : null}
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontSize: '14px', fontWeight: '700', color: '#34d399' }}>
                            ₹{Number(batch.mrp || batch.sellPrice || 0).toFixed(2)}
                            {Number(batch.packSize || 1) > 1 ? <span style={{ fontSize: '10px', fontWeight: 'normal' }}>/unit</span> : null}
                          </div>
                          <div style={{ fontSize: '10px', color: isBatchActive ? '#6ee7b7' : '#94a3b8' }}>
                            {isBatchActive ? '↵ Enter → Qty' : 'Select'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Barcode Scanner */}
          <div style={{ ...baseStyles.barcodeInput, marginTop: '10px' }}>
            <input
              ref={barcodeInputRef}
              type="text"
              style={baseStyles.barcodeField}
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              onKeyDown={handleBarcodeKeyPress}
              placeholder="📱 Scan barcode..."
              onFocus={(e) => e.target.style.borderColor = '#10b981'}
              onBlur={(e) => e.target.style.borderColor = '#475569'}
            />
            <button
              style={{ ...baseStyles.barcodeButton, ...(loading ? baseStyles.barcodeButtonDisabled : {}) }}
              onClick={getProductByBarcode}
              disabled={loading}
            >
              {loading ? 'Adding...' : 'Add'}
            </button>
          </div>
        </div>

        {/* Added Items List */}
        <div style={baseStyles.selectedProducts}>
          <h3 style={baseStyles.selectedProductsTitle}>
            🛒 Bill Items ({activeProducts.length} active / {selectedProducts.length} total)
          </h3>
          <div style={baseStyles.selectedItemsList}>
            {selectedProducts.length === 0 ? (
              <p style={baseStyles.noItems}>No items added yet. Search or scan products above.</p>
            ) : (
              selectedProducts.map(product => (
                <div
                  key={product.id}
                  style={{ ...baseStyles.selectedItem, ...(product.quantity === 0 ? dynamicStyles.zeroQuantity : {}) }}
                >
                  <div style={baseStyles.itemInfo}>
                    <span style={baseStyles.itemName}>
                      {product.name}
                      {product.type ? (
                        <span style={{ fontSize: '10px', color: '#38bdf8', marginLeft: '5px', fontWeight: 'normal' }}>
                          ({product.type}{Number(product.packSize || 1) > 1 ? ` 1×${product.packSize}'s` : ''})
                        </span>
                      ) : null}
                    </span>
                    {product.model && <span style={baseStyles.itemModel}>{product.model}</span>}
                    <span style={{ fontSize: isMobile ? '9px' : '10px', color: '#94a3b8' }}>
                      Batch: {product.batchNo || '-'} | Exp: {product.expiryDate || '-'}
                    </span>
                    {Number(product.packSize || 1) > 1 && product.packMrp && (
                      <span style={{ fontSize: '10px', color: '#38bdf8' }}>
                        1 unit MRP: ₹{Number(product.mrp || product.sellPrice).toFixed(2)} (Pack of {product.packSize}: ₹{Number(product.packMrp).toFixed(2)})
                      </span>
                    )}
                    {product.quantity === 0 && <span style={{ fontSize: isMobile ? '8px' : '9px', color: '#fbbf24' }}>(Zero qty)</span>}
                  </div>
                  <div style={baseStyles.itemPrice}>₹{Number(product.sellPrice || 0).toFixed(2)}</div>
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <input
                      ref={(el) => {
                        if (el) quantityInputRefs.current[product.id] = el;
                        else delete quantityInputRefs.current[product.id];
                      }}
                      type="number"
                      style={{ ...baseStyles.itemQuantity, width: isMobile ? '65px' : '65px', textAlign: 'center', fontSize: isMobile ? '14px' : 'inherit' }}
                      value={product.quantity}
                      min="0"
                      max={product.maxQuantity}
                      onChange={(e) => updateQuantity(product.id, e.target.value)}
                      onKeyDown={(e) => moveFocusOnEnter(e, searchInputRef)}
                    />
                  </div>
                  <div style={baseStyles.itemTotal}>₹{product.total.toFixed(2)}</div>
                  <button
                    style={baseStyles.removeBtn}
                    onClick={() => removeProduct(product.id)}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.38)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.2)'}
                    title="Remove"
                  >×</button>
                </div>
              ))
            )}
          </div>
          {selectedProducts.length > 0 && (
            <p style={{ fontSize: isMobile ? '10px' : '11px', color: '#94a3b8', marginTop: '10px', textAlign: 'center' }}>
              💡 Set quantity to 0 to keep item without billing
            </p>
          )}
        </div>

        {/* Patient / Doctor Section */}
        <div style={{ ...baseStyles.searchSection, marginTop: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
            <h3 style={{ ...baseStyles.selectedProductsTitle, border: 'none', marginBottom: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: isMobile ? '16px' : '18px' }}>
              🩺 Patient & Doctor Information
            </h3>
            {savedCustomers.length > 0 && (
              <select
                style={{ ...baseStyles.searchInput, width: isMobile ? '100%' : '260px', fontSize: '12px', padding: '6px 10px' }}
                value={selectedCustomerId || ''}
                onChange={(e) => handleSelectSavedCustomer(e.target.value)}
                title="Select a saved customer to auto-fill patient and doctor details"
              >
                <option value="">Returning Patient Quick-Fill...</option>
                {savedCustomers.map((cust) => (
                  <option key={cust.id} value={cust.id}>
                    {cust.patientId ? `${cust.patientId} - ` : ''}{cust.patientName || cust.name}{cust.phone ? ` (${cust.phone})` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? '10px' : '15px', marginBottom: '15px' }}>
            <div style={baseStyles.searchBox}>
              <label style={baseStyles.searchLabel}>Doctor Name:</label>
              <input ref={doctorNameRef} type="text" style={baseStyles.searchInput} value={doctorName} onChange={(e) => setDoctorName(e.target.value)} onKeyDown={(e) => moveFocusOnEnter(e, doctorRegNoRef)} placeholder="Dr. Name" />
            </div>
            <div style={baseStyles.searchBox}>
              <label style={baseStyles.searchLabel}>Doctor Reg. No.:</label>
              <input ref={doctorRegNoRef} type="text" style={baseStyles.searchInput} value={doctorRegNo} onChange={(e) => setDoctorRegNo(e.target.value)} onKeyDown={(e) => moveFocusOnEnter(e, patientNameRef)} placeholder="e.g., TNMC-12345" />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? '10px' : '15px', marginBottom: '15px' }}>
            <div style={baseStyles.searchBox}>
              <label style={baseStyles.searchLabel}>Patient Name:</label>
              <input ref={patientNameRef} type="text" style={baseStyles.searchInput} value={patientName} onChange={(e) => setPatientName(e.target.value)} onKeyDown={(e) => moveFocusOnEnter(e, customerPhoneRef)} placeholder="Patient Name" />
            </div>
            <div style={baseStyles.searchBox}>
              <label style={baseStyles.searchLabel}>
                Patient / Customer Mobile:{fetchingCustomer ? ' (Searching...)' : ''}
              </label>
              <input
                ref={customerPhoneRef}
                type="text"
                style={baseStyles.searchInput}
                value={customerPhone}
                onChange={handlePhoneChange}
                onKeyDown={(e) => moveFocusOnEnter(e, patientAgeRef)}
                placeholder="10-digit Mobile No."
                maxLength={10}
              />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: isMobile ? '10px' : '15px', marginBottom: '15px' }}>
            <div style={baseStyles.searchBox}>
              <label style={baseStyles.searchLabel}>Patient Age:</label>
              <input ref={patientAgeRef} type="number" style={baseStyles.searchInput} value={patientAge} onChange={(e) => setPatientAge(e.target.value)} onKeyDown={(e) => moveFocusOnEnter(e, patientGenderRef)} placeholder="Age" />
            </div>
            <div style={baseStyles.searchBox}>
              <label style={baseStyles.searchLabel}>Patient Gender:</label>
              <select ref={patientGenderRef} style={baseStyles.searchInput} value={patientGender} onChange={(e) => setPatientGender(e.target.value)} onKeyDown={(e) => moveFocusOnEnter(e, customerAddressRef)}>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <div style={{ ...baseStyles.searchBox, marginBottom: '15px' }}>
            <label style={baseStyles.searchLabel}>Patient Address (Optional):</label>
            <input ref={customerAddressRef} type="text" style={baseStyles.searchInput} value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} onKeyDown={(e) => moveFocusOnEnter(e, null, focusPaymentSection)} placeholder="Address for customer record" />
          </div>
          <div style={{ ...baseStyles.searchBox, border: isPrescriptionRequired ? '1px solid #ef4444' : '1px solid #334155', padding: '12px', borderRadius: '8px', background: isPrescriptionRequired ? 'rgba(239, 68, 68, 0.12)' : '#1e293b' }}>
            <label style={{ ...baseStyles.searchLabel, color: isPrescriptionRequired ? '#fca5a5' : '#cbd5e1' }}>
              {isPrescriptionRequired ? '⚠️ Prescription Required' : '📄 Upload Prescription'}
            </label>
            <input
              type="file"
              accept="image/*"
              style={{ ...baseStyles.searchInput, padding: '6px' }}
              onChange={(e) => {
                const file = e.target.files[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onloadend = () => setPrescriptionImage(reader.result);
                  reader.readAsDataURL(file);
                }
              }}
            />
            {prescriptionImage && (
              <div style={{ marginTop: '10px', textAlign: 'center' }}>
                <img src={prescriptionImage} alt="Prescription" style={{ maxWidth: '100%', maxHeight: '150px', borderRadius: '4px', border: '1px solid #475569' }} />
                <button onClick={() => setPrescriptionImage(null)} style={{ ...baseStyles.btn, ...baseStyles.btnDanger, padding: '4px 10px', fontSize: '11px', marginTop: '6px' }}>Remove</button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile: Toggle Bill Button */}
        {isMobile && (
          <button
            style={baseStyles.mobileToggle}
            onClick={toggleMobileBill}
          >
            {showMobileBill ? '📋 Hide Bill' : '📋 Show Bill'}
            <span style={{ fontSize: '12px' }}>{showMobileBill ? '▲' : '▼'}</span>
          </button>
        )}
      </div>

      {/* Right Panel - Thermal Bill */}
      {(showMobileBill || !isMobile) && (
        <div style={baseStyles.billPanel} className="no-print">
          <div style={baseStyles.billContainer}>
            <div
              style={baseStyles.billPaper}
              id="billPaper"
              ref={billPaperRef}
            >
              <div className="bill-header">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: isMobile ? '12px' : '14px', marginBottom: '5px', borderBottom: '1px solid #333', paddingBottom: '5px' }}>
                  <span style={{ fontWeight: 'bold', textDecoration: 'underline', fontSize: isMobile ? '13px' : '15px' }}>CASH BILL</span>
                  <span style={{ fontWeight: 'bold' }}>Mob: {shopDetails.phone || defaultShopDetails.phone}</span>
                </div>
                <h1 style={baseStyles.billHeaderH1}>{shopDetails.name}</h1>
                <p style={{ ...baseStyles.billHeaderP, fontWeight: 'bold', fontSize: isMobile ? '12px' : '14px' }}>{shopDetails.subtitle || defaultShopDetails.subtitle}</p>
                <p style={baseStyles.billHeaderP}>{shopDetails.address}</p>
                {shopDetails.city && <p style={baseStyles.billHeaderP}>{shopDetails.city}</p>}
              </div>

              <div className="bill-info" style={{ margin: '6px 0', padding: '4px 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'nowrap', fontSize: isMobile ? '12px' : '14px', marginBottom: '6px', gap: '6px', overflow: 'hidden' }}>
                  <span style={{ whiteSpace: 'nowrap', flexShrink: 0 }}><strong>Bill No.</strong> <span style={{ fontSize: isMobile ? '13px' : '15px', fontWeight: 'bold', letterSpacing: '0px' }}>{billNumber}</span></span>
                  <span style={{ whiteSpace: 'nowrap', flexShrink: 0 }}><strong>Date:</strong> {currentDate}</span>
                </div>
                <div style={{ fontSize: isMobile ? '12px' : '14px', marginBottom: '8px' }}>
                  <strong>Dr.</strong>&nbsp;{doctorName}{doctorRegNo ? ` (Reg: ${doctorRegNo})` : ''}
                  <div style={{ borderBottom: '1px dotted #999', marginTop: '4px' }}></div>
                </div>
                <div style={{ fontSize: isMobile ? '12px' : '14px', marginBottom: '8px' }}>
                  <strong>Name.</strong>&nbsp;{patientName}{patientAge ? `, ${patientAge}Y` : ''}{patientGender ? ` / ${patientGender}` : ''}
                  <div style={{ borderBottom: '1px dotted #999', marginTop: '4px' }}></div>
                </div>
              </div>

              {/* Customer Phone */}
              <div style={{ fontSize: isMobile ? '12px' : '14px', borderBottom: '1px dotted #999', paddingBottom: '6px', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <strong style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>Mob:&nbsp;</strong>
                <input
                  type="text"
                  className="no-print"
                  style={{ ...baseStyles.customerInput, marginBottom: 0, flex: 1 }}
                  value={customerPhone}
                  onChange={handlePhoneChange}
                  onKeyDown={(e) => moveFocusOnEnter(e, paymentMethodRef)}
                  placeholder="Customer Mobile No."
                  maxLength={10}
                />
                <span className="print-only" style={{ display: 'none' }}>{customerPhone}</span>
              </div>

              <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #333', marginTop: '6px', fontSize: isMobile ? '12px' : '14px', fontFamily: "'Courier New', monospace" }}>
                <thead>
                  <tr>
                    <th style={{ border: '1px solid #333', padding: '6px 4px', fontWeight: 'bold', textAlign: 'center', width: '44px' }}>Qty.</th>
                    <th style={{ border: '1px solid #333', padding: '6px 4px', fontWeight: 'bold', textAlign: 'center' }}>PARTICULARS</th>
                    <th style={{ border: '1px solid #333', padding: '6px 4px', fontWeight: 'bold', textAlign: 'center', width: '82px' }}>Batch</th>
                    <th style={{ border: '1px solid #333', padding: '6px 4px', fontWeight: 'bold', textAlign: 'center', width: '72px' }}>Expiry</th>
                    <th style={{ border: '1px solid #333', padding: '6px 4px', fontWeight: 'bold', textAlign: 'center', width: '70px' }}>MRP</th>
                    <th style={{ border: '1px solid #333', padding: '0', fontWeight: 'bold', textAlign: 'center', width: '92px' }}>
                      <div style={{ borderBottom: '1px solid #333', padding: '3px 4px' }}>Amount</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 5px', fontSize: isMobile ? '10px' : '12px' }}><span>Rs.</span><span>P.</span></div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activeProducts.length === 0 ? (
                    <tr>
                      <td style={{ border: '1px solid #333', padding: '6px 4px', textAlign: 'center', height: '95px', verticalAlign: 'top' }}></td>
                      <td style={{ border: '1px solid #333', padding: '6px 4px', height: '95px', verticalAlign: 'top' }}></td>
                      <td style={{ border: '1px solid #333', padding: '6px 4px', height: '95px', verticalAlign: 'top' }}></td>
                      <td style={{ border: '1px solid #333', padding: '6px 4px', height: '95px', verticalAlign: 'top' }}></td>
                      <td style={{ border: '1px solid #333', padding: '6px 4px', height: '95px', verticalAlign: 'top' }}></td>
                      <td style={{ border: '1px solid #333', padding: '6px 4px', height: '95px', verticalAlign: 'top' }}></td>
                    </tr>
                  ) : (
                    activeProducts.map(product => (
                      <tr key={product.id}>
                        <td style={{ border: '1px solid #333', padding: '6px 4px', textAlign: 'center', verticalAlign: 'top', fontWeight: '600' }}>{product.quantity}</td>
                        <td style={{ border: '1px solid #333', padding: '6px 4px', verticalAlign: 'top' }}>
                          <span style={{ fontWeight: '600' }}>{product.name}</span>
                          {product.model && <div style={{ fontSize: isMobile ? '10px' : '12px', color: '#444' }}>{product.model}</div>}
                        </td>
                        <td style={{ border: '1px solid #333', padding: '6px 4px', fontSize: isMobile ? '11px' : '13px', textAlign: 'center', verticalAlign: 'top' }}>{product.batchNo}</td>
                        <td style={{ border: '1px solid #333', padding: '6px 4px', fontSize: isMobile ? '11px' : '13px', textAlign: 'center', verticalAlign: 'top' }}>{product.expiryDate}</td>
                        <td style={{ border: '1px solid #333', padding: '6px 4px', fontSize: isMobile ? '11px' : '13px', textAlign: 'right', verticalAlign: 'top' }}>
                          {product.mrp ? Number(product.mrp).toFixed(2) : (product.sellPrice ? Number(product.sellPrice).toFixed(2) : '-')}
                        </td>
                        <td style={{ border: '1px solid #333', padding: '6px 4px', textAlign: 'right', verticalAlign: 'top', fontWeight: '600' }}>{product.total.toFixed(2)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <td style={{ border: '1px solid #333', padding: '6px 4px' }}></td>
                    <td style={{ border: '1px solid #333', padding: '6px 4px', fontSize: isMobile ? '11px' : '13px' }}>E. &amp; O.E.</td>
                    <td style={{ border: '1px solid #333', padding: '6px 4px' }}></td>
                    <td style={{ border: '1px solid #333', padding: '6px 4px' }}></td>
                    <td style={{ border: '1px solid #333', padding: '6px 4px', fontWeight: 'bold', fontSize: isMobile ? '12px' : '14px', textAlign: 'center' }}>TOTAL</td>
                    <td style={{ border: '1px solid #333', padding: '6px 4px', fontWeight: 'bold', fontSize: isMobile ? '13px' : '15px', textAlign: 'right' }}>{total.toFixed(2)}</td>
                  </tr>
                </tfoot>
              </table>

              {/* Summary */}
              {(discount > 0 || tax > 0) && (
                <div style={{ fontSize: isMobile ? '12px' : '14px', padding: '5px 4px', borderBottom: '1px dotted #ccc' }}>
                  {discount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Discount ({discount}{discountType === 'percentage' ? '%' : '₹'}):</span><span>-₹{discountAmount.toFixed(2)}</span></div>}
                  {tax > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tax ({tax}{taxType === 'percentage' ? '%' : '₹'}):</span><span>+₹{taxAmount.toFixed(2)}</span></div>}
                </div>
              )}

              <div className="payment-section">
                <div style={baseStyles.paymentRow}>
                  <span>Payment Method:</span>
                  <select
                    ref={paymentMethodRef}
                    style={baseStyles.paymentSelect}
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    onKeyDown={(e) => moveFocusOnEnter(e, getNextAfterPaymentMethodRef())}
                  >
                    <option value="cash">💵 Cash</option>
                    <option value="card">💳 Card</option>
                    <option value="upi">📱 UPI</option>
                    <option value="cheque">📝 Cheque</option>
                    <option value="mixed">🔄 Mixed</option>
                  </select>
                </div>

                {showPaymentDetails && (
                  <div style={baseStyles.paymentDetails}>
                    {paymentMethod === 'cash' && (
                      <>
                        <div style={baseStyles.paymentRow}>
                          <span>Cash Received:</span>
                          <input
                            ref={cashReceivedRef}
                            type="number"
                            style={baseStyles.paymentInput}
                            value={cashReceived}
                            onChange={(e) => handleCashPayment(e.target.value)}
                            onKeyDown={(e) => moveFocusOnEnter(e, paidAmountRef)}
                            min="0"
                            step="0.01"
                          />
                        </div>
                        <div style={baseStyles.paymentRow}>
                          <span>Change:</span>
                          <span style={dynamicStyles.changeAmount}>₹{change.toFixed(2)}</span>
                        </div>
                      </>
                    )}

                    {paymentMethod === 'card' && (
                      <>
                        <input
                          ref={cardNumberRef}
                          type="text"
                          style={baseStyles.paymentDetailsInput}
                          value={cardNumber}
                          onChange={(e) => setCardNumber(e.target.value)}
                          onKeyDown={(e) => moveFocusOnEnter(e, cardHolderNameRef)}
                          placeholder="Card Number"
                          maxLength="4"
                        />
                        <input
                          ref={cardHolderNameRef}
                          type="text"
                          style={baseStyles.paymentDetailsInput}
                          value={cardHolderName}
                          onChange={(e) => setCardHolderName(e.target.value)}
                          onKeyDown={(e) => moveFocusOnEnter(e, cardTxnIdRef)}
                          placeholder="Card Holder"
                        />
                        <input
                          ref={cardTxnIdRef}
                          type="text"
                          style={baseStyles.paymentDetailsInput}
                          value={transactionId}
                          onChange={(e) => setTransactionId(e.target.value)}
                          onKeyDown={(e) => moveFocusOnEnter(e, paidAmountRef)}
                          placeholder="Transaction ID"
                        />
                      </>
                    )}

                    {paymentMethod === 'upi' && (
                      <>
                        <input
                          ref={upiIdRef}
                          type="text"
                          style={baseStyles.paymentDetailsInput}
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                          onKeyDown={(e) => moveFocusOnEnter(e, upiTxnIdRef)}
                          placeholder="UPI ID"
                        />
                        <input
                          ref={upiTxnIdRef}
                          type="text"
                          style={baseStyles.paymentDetailsInput}
                          value={transactionId}
                          onChange={(e) => setTransactionId(e.target.value)}
                          onKeyDown={(e) => moveFocusOnEnter(e, paidAmountRef)}
                          placeholder="Transaction ID"
                        />
                      </>
                    )}

                    {paymentMethod === 'cheque' && (
                      <>
                        <input
                          ref={chequeNumberRef}
                          type="text"
                          style={baseStyles.paymentDetailsInput}
                          value={chequeNumber}
                          onChange={(e) => setChequeNumber(e.target.value)}
                          onKeyDown={(e) => moveFocusOnEnter(e, bankNameRef)}
                          placeholder="Cheque Number"
                        />
                        <input
                          ref={bankNameRef}
                          type="text"
                          style={baseStyles.paymentDetailsInput}
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          onKeyDown={(e) => moveFocusOnEnter(e, paidAmountRef)}
                          placeholder="Bank Name"
                        />
                      </>
                    )}

                    {paymentMethod === 'mixed' && (
                      <div style={{ fontSize: isMobile ? '11px' : '13px', color: '#444' }}>
                        <p>Mixed payment - Please enter details in POS</p>
                      </div>
                    )}
                  </div>
                )}

                <div style={baseStyles.paymentRow}>
                  <span>Paid Amount:</span>
                  <input
                    ref={paidAmountRef}
                    type="number"
                    style={baseStyles.paymentInput}
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(parseFloat(e.target.value) || 0)}
                    onKeyDown={(e) => moveFocusOnEnter(e, printBtnRef)}
                    min="0"
                    step="0.01"
                  />
                </div>

                <div style={baseStyles.paymentRow}>
                  <span>Payment Status:</span>
                  <span style={{
                    color: paymentStatus === 'paid' ? '#28a745' :
                      paymentStatus === 'partial' ? '#ffc107' : '#dc3545',
                    fontWeight: 'bold',
                    fontSize: isMobile ? '12px' : '14px'
                  }}>
                    {paymentStatus.toUpperCase()}
                  </span>
                </div>

                {due > 0 && paymentStatus !== 'pending' && (
                  <div style={baseStyles.paymentRow}>
                    <span>Due Amount:</span>
                    <span>₹{due.toFixed(2)}</span>
                  </div>
                )}

                <button
                  style={{
                    ...baseStyles.btn,
                    ...baseStyles.btnSecondary,
                    width: '100%',
                    marginTop: '6px',
                    padding: '7px',
                    fontSize: isMobile ? '12px' : '13px'
                  }}
                  onClick={handleExactPayment}
                >
                  Exact Amount
                </button>
              </div>

              <div className="bill-footer" style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid #333', fontSize: isMobile ? '11px' : '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '6px', borderBottom: '1px dotted #ccc', paddingBottom: '5px' }}>
                  <div style={{ textAlign: 'left' }}>
                    <div><strong>Mob:</strong> {shopDetails.phone || defaultShopDetails.phone}</div>
                    <p style={{ ...baseStyles.billFooterP, margin: '3px 0 0 0' }}>{shopDetails.dlNo || defaultShopDetails.dlNo}</p>
                  </div>
                  <div style={{ textAlign: 'right', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                    <div style={{ borderTop: '1px dotted #333', width: '115px', marginBottom: '3px' }}></div>
                    <span style={{ fontWeight: 'bold', lineHeight: 1.2 }}>Signature</span>
                    <span style={{ fontSize: isMobile ? '10px' : '12px', color: '#444', marginTop: '2px', letterSpacing: '0.2px' }}>
                      Reg. No: 56700/A1
                    </span>
                  </div>
                </div>
                <div style={{ textAlign: 'left' }}>
                  {paymentMethod !== 'cash' && transactionId && (
                    <p style={{ ...baseStyles.billFooterP, margin: '0' }}>{paymentMethod.toUpperCase()}: {transactionId}</p>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div style={baseStyles.actionButtons} className="no-print">
            <button
              ref={printBtnRef}
              style={{
                ...baseStyles.btn,
                ...baseStyles.btnPrimary,
                ...(loading || activeProducts.length === 0 ? baseStyles.btnDisabled : {})
              }}
              onClick={handlePrint}
              disabled={loading || activeProducts.length === 0}
            >
              {loading ? '⏳ Saving...' : '🖨️ Print'}
            </button>
            <button
              style={{
                ...baseStyles.btn,
                ...baseStyles.btnSuccess,
                ...(loading || activeProducts.length === 0 ? baseStyles.btnDisabled : {})
              }}
              onClick={handlePaymentComplete}
              disabled={loading || activeProducts.length === 0}
            >
              {loading ? '⏳ Saving...' : '💰 Pay & Download'}
            </button>
            <button
              style={{
                ...baseStyles.btn,
                ...baseStyles.btnInfo,
                ...(loading ? baseStyles.btnDisabled : {})
              }}
              onClick={handleNewBill}
              disabled={loading}
            >
              🆕 New
            </button>
            <button
              style={{
                ...baseStyles.btn,
                ...baseStyles.btnDanger,
                ...(loading ? baseStyles.btnDisabled : {})
              }}
              onClick={clearBill}
              disabled={loading}
            >
              🗑️ Clear
            </button>
          </div>

          {/* WhatsApp Share Button */}
          {showWhatsApp && lastGeneratedBill && (
            <button
              style={baseStyles.whatsappButton}
              onClick={handleWhatsAppShare}
              onMouseEnter={(e) => e.currentTarget.style.background = '#128C7E'}
              onMouseLeave={(e) => e.currentTarget.style.background = '#25D366'}
            >
              <span>📱</span>
              Share Bill on WhatsApp to {customerPhone || 'Customer'}
            </button>
          )}

          {billSaved && (
            <p style={{ fontSize: isMobile ? '9px' : '10px', color: '#28a745', textAlign: 'center', marginTop: '5px' }}>
              ✓ Bill saved to database
            </p>
          )}
        </div>
      )}
      <div>
        {/* Hidden download link */}
        {/* eslint-disable-next-line jsx-a11y/anchor-has-content, jsx-a11y/anchor-is-valid */}
        <a ref={downloadLinkRef} style={baseStyles.downloadLink} href="#download" aria-hidden="true" />
      </div>
    </div>
  );
};

export default Bill;