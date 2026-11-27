import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Users,
  Search,
  Plus,
  Eye,
  Edit2,
  Trash2,
  Stethoscope,
  Phone,
  Mail,
  MapPin,
  Receipt,
  FileText,
  X,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  LayoutGrid,
  Table as TableIcon,
  UserCheck,
  IndianRupee,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Pill
} from 'lucide-react';
import { notifyInventorySync, subscribeInventorySync } from '../utils/inventorySync';

const API_BASE_URL = 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
});

const EMPTY_FORM = {
  name: '',
  patientName: '',
  patientAge: '',
  patientGender: 'Male',
  phone: '',
  email: '',
  gst: '',
  address: '',
  customerType: 'regular',
  doctorName: '',
  doctorRegNo: '',
  notes: ''
};

const formatCurrency = (val) => {
  const num = Number(val) || 0;
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const CustomerDetailsPage = () => {
  const navigate = useNavigate();

  // Data state
  const [customers, setCustomers] = useState([]);
  const [summary, setSummary] = useState({
    totalCustomers: 0,
    withDoctorCount: 0,
    totalBills: 0,
    totalRevenue: 0
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters & Pagination
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const perPage = 10;

  // Layout responsiveness
  const [isMobile, setIsMobile] = useState(window.innerWidth < 900);
  const [viewMode, setViewMode] = useState(window.innerWidth < 900 ? 'cards' : 'table');

  // Notifications
  const [banner, setBanner] = useState({ type: '', message: '' });

  // View Modal state
  const [viewCustomer, setViewCustomer] = useState(null);
  const [viewBills, setViewBills] = useState([]);
  const [viewLoading, setViewLoading] = useState(false);
  const [viewTab, setViewTab] = useState('overview');
  const [expandedBillId, setExpandedBillId] = useState(null);

  // Add / Edit Modal state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  // Delete Confirmation Modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const showToast = useCallback((type, message) => {
    setBanner({ type, message });
    setTimeout(() => {
      setBanner((prev) => (prev.message === message ? { type: '', message: '' } : prev));
    }, 4500);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 900;
      setIsMobile(mobile);
      if (mobile) {
        setViewMode('cards');
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchTerm(searchInput.trim());
      setCurrentPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchCustomers = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    try {
      const params = {
        page: currentPage,
        per_page: perPage,
        customer_type: typeFilter
      };
      if (searchTerm) {
        params.search = searchTerm;
      }
      const response = await api.get('/customers', { params });
      if (response.data && response.data.success) {
        setCustomers(response.data.customers || []);
        setTotalPages(Math.max(1, response.data.pages || 1));
        setTotalRecords(response.data.total || 0);
        if (response.data.summary) {
          setSummary(response.data.summary);
        }
      }
    } catch (err) {
      console.error('Failed to fetch customers:', err);
      showToast('error', err.response?.data?.error || 'Could not load customer records. Please check your connection.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [currentPage, typeFilter, searchTerm, showToast]);

  useEffect(() => {
    fetchCustomers(false);
  }, [fetchCustomers]);

  // Listen for customer/bill changes across tabs & components
  useEffect(() => {
    return subscribeInventorySync(() => {
      fetchCustomers(true);
    });
  }, [fetchCustomers]);

  // Open View Modal & fetch linked bills
  const handleOpenView = async (customer) => {
    setViewCustomer(customer);
    setViewBills([]);
    setViewTab('overview');
    setExpandedBillId(null);
    setViewLoading(true);
    try {
      const response = await api.get(`/customers/${customer.id}`);
      if (response.data && response.data.success) {
        setViewCustomer(response.data.customer);
        setViewBills(response.data.bills || []);
      }
    } catch (err) {
      console.error('Failed to load customer detail:', err);
      showToast('error', err.response?.data?.error || 'Failed to load full customer history.');
    } finally {
      setViewLoading(false);
    }
  };

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingCustomerId(null);
    setFormData(EMPTY_FORM);
    setFormError('');
    setFormModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (customer) => {
    setEditingCustomerId(customer.id);
    setFormData({
      name: customer.name || customer.patientName || '',
      patientName: customer.patientName || customer.name || '',
      patientAge: customer.patientAge !== null && customer.patientAge !== undefined ? String(customer.patientAge) : '',
      patientGender: customer.patientGender || 'Male',
      phone: customer.phone || '',
      email: customer.email || '',
      gst: customer.gst || '',
      address: customer.address || '',
      customerType: customer.customerType || 'regular',
      doctorName: customer.doctorName || '',
      doctorRegNo: customer.doctorRegNo || '',
      notes: customer.notes || ''
    });
    setFormError('');
    setFormModalOpen(true);
  };

  const handleFormChange = (field, value) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };
      if (field === 'patientName' && (!prev.name || prev.name === prev.patientName)) {
        updated.name = value;
      }
      if (field === 'name' && (!prev.patientName || prev.patientName === prev.name)) {
        updated.patientName = value;
      }
      return updated;
    });
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');

    const effectiveName = (formData.patientName || formData.name || '').trim();
    const cleanPhone = (formData.phone || '').replace(/\D/g, '').slice(0, 10);

    if (!effectiveName && !cleanPhone) {
      setFormError('Please provide at least a patient/customer name or a phone number.');
      return;
    }

    const payload = {
      ...formData,
      name: (formData.name || effectiveName).trim(),
      patientName: (formData.patientName || effectiveName).trim(),
      phone: cleanPhone || formData.phone.trim(),
      patientAge: formData.patientAge === '' ? null : Number(formData.patientAge)
    };

    setSavingForm(true);
    try {
      if (editingCustomerId) {
        const res = await api.put(`/customers/${editingCustomerId}`, payload);
        if (res.data && res.data.success) {
          const updatedCustomer = res.data.customer;
          showToast('success', 'Customer & associated doctor details updated successfully.');
          setFormModalOpen(false);
          if (viewCustomer && viewCustomer.id === editingCustomerId) {
            setViewCustomer(updatedCustomer);
          }
          notifyInventorySync('customer_updated');
          fetchCustomers(true);
        }
      } else {
        const res = await api.post('/customers', payload);
        if (res.data && res.data.success) {
          showToast('success', `Customer ${res.data.customer?.patientId || ''} added successfully.`);
          setFormModalOpen(false);
          notifyInventorySync('customer_created');
          fetchCustomers(true);
        }
      }
    } catch (err) {
      console.error('Save customer error:', err);
      setFormError(err.response?.data?.error || 'Could not save customer details. Please verify inputs.');
    } finally {
      setSavingForm(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/customers/${deleteTarget.id}`);
      if (res.data && res.data.success) {
        showToast('success', res.data.message || 'Customer record deleted. Associated bills remain preserved.');
        if (viewCustomer && viewCustomer.id === deleteTarget.id) {
          setViewCustomer(null);
        }
        setDeleteTarget(null);
        notifyInventorySync('customer_deleted');
        fetchCustomers(true);
      }
    } catch (err) {
      console.error('Delete customer error:', err);
      showToast('error', err.response?.data?.error || 'Failed to delete customer record.');
    } finally {
      setDeleting(false);
    }
  };

  // Build deduplicated medicine summary from bills for Medical History tab
  const medicalHistoryEntries = viewBills.flatMap((bill) => {
    const items = Array.isArray(bill.items) ? bill.items : [];
    return items.map((item, idx) => ({
      key: `${bill.id}-${item.id || idx}`,
      billNumber: bill.billNumber,
      billDate: bill.createdAt,
      doctorName: bill.doctorName || viewCustomer?.doctorName || '—',
      doctorRegNo: bill.doctorRegNo || viewCustomer?.doctorRegNo || '',
      medicineName: item.productName || 'Item',
      batchNo: item.batchNo || '—',
      quantity: item.quantity,
      total: item.total
    }));
  });

  return (
    <div style={styles.page}>
      {/* Top Header */}
      <div style={styles.headerRow}>
        <div>
          <div style={styles.titleRow}>
            <div style={styles.titleIcon}>
              <Users size={22} color="#10b981" />
            </div>
            <div>
              <h1 style={styles.pageTitle}>Customer &amp; Patient Directory</h1>
              <p style={styles.pageSubtitle}>
                Automatically synced from billing • Manage patient profiles, doctor associations, and visit history
              </p>
            </div>
          </div>
        </div>

        <div style={styles.headerActions}>
          <button
            type="button"
            style={styles.secondaryBtn}
            onClick={() => fetchCustomers(true)}
            disabled={refreshing}
            title="Refresh records"
          >
            <RefreshCw size={16} className={refreshing ? 'spin-animation' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            style={styles.outlineBtn}
            onClick={() => navigate('/bill')}
          >
            <Receipt size={16} />
            <span>Create Bill</span>
          </button>
          <button
            type="button"
            style={styles.primaryBtn}
            onClick={handleOpenAdd}
          >
            <Plus size={16} />
            <span>Add Customer</span>
          </button>
        </div>
      </div>

      {/* Status Banner */}
      {banner.message && (
        <div
          style={{
            ...styles.banner,
            ...(banner.type === 'error' ? styles.bannerError : styles.bannerSuccess)
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {banner.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle size={18} />}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            style={styles.iconCloseBtn}
            onClick={() => setBanner({ type: '', message: '' })}
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div style={styles.kpiGrid}>
        <div style={styles.kpiCard}>
          <div style={{ ...styles.kpiIconBox, background: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}>
            <Users size={20} />
          </div>
          <div>
            <div style={styles.kpiLabel}>Total Customers / Patients</div>
            <div style={styles.kpiValue}>{summary.totalCustomers}</div>
          </div>
        </div>

        <div style={styles.kpiCard}>
          <div style={{ ...styles.kpiIconBox, background: 'rgba(56, 189, 248, 0.14)', color: '#38bdf8' }}>
            <Stethoscope size={20} />
          </div>
          <div>
            <div style={styles.kpiLabel}>Doctor-Linked Profiles</div>
            <div style={styles.kpiValue}>{summary.withDoctorCount}</div>
          </div>
        </div>

        <div style={styles.kpiCard}>
          <div style={{ ...styles.kpiIconBox, background: 'rgba(168, 85, 247, 0.14)', color: '#c084fc' }}>
            <FileText size={20} />
          </div>
          <div>
            <div style={styles.kpiLabel}>Linked Bills</div>
            <div style={styles.kpiValue}>{summary.totalBills}</div>
          </div>
        </div>

        <div style={styles.kpiCard}>
          <div style={{ ...styles.kpiIconBox, background: 'rgba(245, 158, 11, 0.14)', color: '#fbbf24' }}>
            <IndianRupee size={20} />
          </div>
          <div>
            <div style={styles.kpiLabel}>Billed Revenue</div>
            <div style={styles.kpiValue}>{formatCurrency(summary.totalRevenue)}</div>
          </div>
        </div>
      </div>

      {/* Search & Controls Toolbar */}
      <div style={styles.toolbar}>
        <div style={styles.searchWrapper}>
          <Search size={17} color="#94a3b8" style={styles.searchIcon} />
          <input
            type="text"
            style={styles.searchInput}
            placeholder="Search by customer/patient name, phone number, Patient ID (e.g. PAT-0001), or doctor..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            aria-label="Search customers"
          />
          {searchInput && (
            <button
              type="button"
              style={styles.clearSearchBtn}
              onClick={() => setSearchInput('')}
              aria-label="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <div style={styles.toolbarRight}>
          <div style={styles.filterGroup}>
            {['all', 'regular', 'internal'].map((type) => (
              <button
                key={type}
                type="button"
                style={{
                  ...styles.filterPill,
                  ...(typeFilter === type ? styles.filterPillActive : {})
                }}
                onClick={() => {
                  setTypeFilter(type);
                  setCurrentPage(1);
                }}
              >
                {type === 'all' ? 'All' : type === 'regular' ? 'Regular' : 'Internal'}
              </button>
            ))}
          </div>

          {!isMobile && (
            <div style={styles.viewToggle}>
              <button
                type="button"
                style={{
                  ...styles.toggleBtn,
                  ...(viewMode === 'table' ? styles.toggleBtnActive : {})
                }}
                onClick={() => setViewMode('table')}
                title="Table View"
              >
                <TableIcon size={16} />
              </button>
              <button
                type="button"
                style={{
                  ...styles.toggleBtn,
                  ...(viewMode === 'cards' ? styles.toggleBtnActive : {})
                }}
                onClick={() => setViewMode('cards')}
                title="Card View"
              >
                <LayoutGrid size={16} />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div style={styles.emptyState}>
          <RefreshCw size={28} color="#38bdf8" className="spin-animation" />
          <p style={{ marginTop: '12px', color: '#cbd5e1' }}>Loading customer &amp; patient records...</p>
        </div>
      ) : customers.length === 0 ? (
        <div style={styles.emptyState}>
          <UserCheck size={40} color="#475569" />
          <h3 style={{ margin: '12px 0 6px', color: '#f8fafc', fontSize: '18px' }}>
            {searchTerm || typeFilter !== 'all' ? 'No Matching Customers Found' : 'No Customers Saved Yet'}
          </h3>
          <p style={{ color: '#94a3b8', fontSize: '14px', maxWidth: '460px', margin: '0 auto 18px' }}>
            {searchTerm || typeFilter !== 'all'
              ? 'Try clearing your filters or searching by a different name, phone number, or Patient ID.'
              : 'Patient and doctor details entered during billing are automatically stored here, or you can add a customer manually.'}
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            {(searchTerm || typeFilter !== 'all') && (
              <button
                type="button"
                style={styles.secondaryBtn}
                onClick={() => {
                  setSearchInput('');
                  setTypeFilter('all');
                }}
              >
                Clear Filters
              </button>
            )}
            <button type="button" style={styles.primaryBtn} onClick={handleOpenAdd}>
              <Plus size={16} />
              <span>Add Customer</span>
            </button>
          </div>
        </div>
      ) : viewMode === 'table' && !isMobile ? (
        <div style={styles.tableCard}>
          <div style={styles.tableResponsive}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Patient ID</th>
                  <th style={styles.th}>Patient &amp; Contact</th>
                  <th style={styles.th}>Demographics</th>
                  <th style={styles.th}>Associated Doctor</th>
                  <th style={styles.th}>Billing Summary</th>
                  <th style={{ ...styles.th, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((customer) => (
                  <tr key={customer.id} style={styles.tr}>
                    <td style={styles.td}>
                      <span style={styles.patientIdBadge}>{customer.patientId || `PAT-${String(customer.id).padStart(4, '0')}`}</span>
                      <div style={{ marginTop: '6px' }}>
                        <span
                          style={{
                            ...styles.typeBadge,
                            ...(customer.customerType === 'internal' ? styles.typeInternal : styles.typeRegular)
                          }}
                        >
                          {customer.customerType === 'internal' ? 'Internal' : 'Regular'}
                        </span>
                      </div>
                    </td>
                    <td style={styles.td}>
                      <div style={styles.primaryText}>{customer.patientName || customer.name}</div>
                      {customer.name && customer.patientName && customer.name !== customer.patientName && (
                        <div style={styles.subText}>Account: {customer.name}</div>
                      )}
                      <div style={styles.metaLine}>
                        <Phone size={12} color="#38bdf8" />
                        <span>{customer.phone || 'No phone'}</span>
                      </div>
                      {customer.email && (
                        <div style={styles.metaLine}>
                          <Mail size={12} color="#94a3b8" />
                          <span>{customer.email}</span>
                        </div>
                      )}
                    </td>
                    <td style={styles.td}>
                      <div style={styles.primaryText}>
                        {customer.patientAge ? `${customer.patientAge} yrs` : 'Age —'} • {customer.patientGender || '—'}
                      </div>
                      {customer.address && (
                        <div style={{ ...styles.metaLine, maxWidth: '210px' }} title={customer.address}>
                          <MapPin size={12} color="#94a3b8" style={{ flexShrink: 0 }} />
                          <span style={styles.truncate}>{customer.address}</span>
                        </div>
                      )}
                    </td>
                    <td style={styles.td}>
                      {customer.doctorName ? (
                        <>
                          <div style={{ ...styles.primaryText, display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Stethoscope size={14} color="#10b981" />
                            <span>{customer.doctorName}</span>
                          </div>
                          {customer.doctorRegNo && (
                            <div style={styles.subText}>Reg: {customer.doctorRegNo}</div>
                          )}
                        </>
                      ) : (
                        <span style={styles.mutedText}>Not assigned</span>
                      )}
                    </td>
                    <td style={styles.td}>
                      <div style={styles.primaryText}>
                        {customer.billCount || 0} {customer.billCount === 1 ? 'bill' : 'bills'} •{' '}
                        <span style={{ color: '#10b981' }}>{formatCurrency(customer.totalSpent)}</span>
                      </div>
                      <div style={styles.subText}>Last visit: {formatDate(customer.lastBillDate)}</div>
                    </td>
                    <td style={{ ...styles.td, textAlign: 'right' }}>
                      <div style={styles.actionGroup}>
                        <button
                          type="button"
                          style={{ ...styles.actionBtn, ...styles.actionView }}
                          onClick={() => handleOpenView(customer)}
                          title="View Complete Profile & History"
                        >
                          <Eye size={14} />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          style={{ ...styles.actionBtn, ...styles.actionEdit }}
                          onClick={() => handleOpenEdit(customer)}
                          title="Edit Customer Details"
                        >
                          <Edit2 size={14} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          style={{ ...styles.actionBtn, ...styles.actionDelete }}
                          onClick={() => setDeleteTarget(customer)}
                          title="Delete Customer Record"
                        >
                          <Trash2 size={14} />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div style={styles.cardGrid}>
          {customers.map((customer) => (
            <div key={customer.id} style={styles.customerCard}>
              <div style={styles.cardTop}>
                <div>
                  <span style={styles.patientIdBadge}>{customer.patientId || `PAT-${String(customer.id).padStart(4, '0')}`}</span>
                  <h3 style={styles.cardName}>{customer.patientName || customer.name}</h3>
                </div>
                <span
                  style={{
                    ...styles.typeBadge,
                    ...(customer.customerType === 'internal' ? styles.typeInternal : styles.typeRegular)
                  }}
                >
                  {customer.customerType === 'internal' ? 'Internal' : 'Regular'}
                </span>
              </div>

              <div style={styles.cardSection}>
                <div style={styles.cardInfoRow}>
                  <Phone size={14} color="#38bdf8" />
                  <span>{customer.phone || 'No phone number'}</span>
                </div>
                <div style={styles.cardInfoRow}>
                  <UserCheck size={14} color="#94a3b8" />
                  <span>
                    {customer.patientAge ? `${customer.patientAge} yrs` : 'Age —'} • {customer.patientGender || '—'}
                  </span>
                </div>
                <div style={styles.cardInfoRow}>
                  <Stethoscope size={14} color="#10b981" />
                  <span>
                    {customer.doctorName
                      ? `${customer.doctorName}${customer.doctorRegNo ? ` (${customer.doctorRegNo})` : ''}`
                      : 'No doctor recorded'}
                  </span>
                </div>
                {customer.address && (
                  <div style={styles.cardInfoRow}>
                    <MapPin size={14} color="#94a3b8" />
                    <span style={styles.truncate}>{customer.address}</span>
                  </div>
                )}
              </div>

              <div style={styles.cardStatsBar}>
                <div>
                  <div style={styles.statLabel}>Bills</div>
                  <div style={styles.statVal}>{customer.billCount || 0}</div>
                </div>
                <div>
                  <div style={styles.statLabel}>Total Spent</div>
                  <div style={{ ...styles.statVal, color: '#10b981' }}>{formatCurrency(customer.totalSpent)}</div>
                </div>
                <div>
                  <div style={styles.statLabel}>Last Visit</div>
                  <div style={styles.statVal}>{formatDate(customer.lastBillDate)}</div>
                </div>
              </div>

              <div style={styles.cardActions}>
                <button
                  type="button"
                  style={{ ...styles.actionBtn, ...styles.actionView, flex: 1, justifyContent: 'center' }}
                  onClick={() => handleOpenView(customer)}
                >
                  <Eye size={14} />
                  <span>View</span>
                </button>
                <button
                  type="button"
                  style={{ ...styles.actionBtn, ...styles.actionEdit, flex: 1, justifyContent: 'center' }}
                  onClick={() => handleOpenEdit(customer)}
                >
                  <Edit2 size={14} />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  style={{ ...styles.actionBtn, ...styles.actionDelete, flex: 1, justifyContent: 'center' }}
                  onClick={() => setDeleteTarget(customer)}
                >
                  <Trash2 size={14} />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalRecords > 0 && (
        <div style={styles.paginationBar}>
          <span style={styles.paginationInfo}>
            Showing {(currentPage - 1) * perPage + 1}–{Math.min(currentPage * perPage, totalRecords)} of {totalRecords} customer{totalRecords === 1 ? '' : 's'}
          </span>
          <div style={styles.paginationBtns}>
            <button
              type="button"
              style={styles.pageBtn}
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={16} />
              <span>Prev</span>
            </button>
            <span style={styles.pageIndicator}>
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              style={styles.pageBtn}
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              <span>Next</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* VIEW CUSTOMER MODAL */}
      {viewCustomer && (
        <div style={styles.modalBackdrop} onClick={() => setViewCustomer(null)}>
          <div style={{ ...styles.modalBox, maxWidth: '820px' }} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <span style={styles.patientIdBadge}>{viewCustomer.patientId}</span>
                  <h2 style={styles.modalTitle}>{viewCustomer.patientName || viewCustomer.name}</h2>
                  <span
                    style={{
                      ...styles.typeBadge,
                      ...(viewCustomer.customerType === 'internal' ? styles.typeInternal : styles.typeRegular)
                    }}
                  >
                    {viewCustomer.customerType === 'internal' ? 'Internal' : 'Regular'}
                  </span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#94a3b8' }}>
                  Complete Patient, Doctor &amp; Billing Profile
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  style={{ ...styles.actionBtn, ...styles.actionEdit }}
                  onClick={() => {
                    const target = viewCustomer;
                    setViewCustomer(null);
                    handleOpenEdit(target);
                  }}
                >
                  <Edit2 size={14} />
                  <span>Edit Details</span>
                </button>
                <button
                  type="button"
                  style={styles.iconCloseBtn}
                  onClick={() => setViewCustomer(null)}
                  aria-label="Close modal"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Tabs */}
            <div style={styles.tabRow}>
              <button
                type="button"
                style={{ ...styles.tabBtn, ...(viewTab === 'overview' ? styles.tabBtnActive : {}) }}
                onClick={() => setViewTab('overview')}
              >
                Patient &amp; Doctor Info
              </button>
              <button
                type="button"
                style={{ ...styles.tabBtn, ...(viewTab === 'bills' ? styles.tabBtnActive : {}) }}
                onClick={() => setViewTab('bills')}
              >
                Billing History ({viewBills.length})
              </button>
              <button
                type="button"
                style={{ ...styles.tabBtn, ...(viewTab === 'medical' ? styles.tabBtnActive : {}) }}
                onClick={() => setViewTab('medical')}
              >
                Medical History ({medicalHistoryEntries.length})
              </button>
            </div>

            <div style={styles.modalBody}>
              {viewTab === 'overview' && (
                <div style={styles.detailColumns}>
                  {/* Patient Info Card */}
                  <div style={styles.detailCard}>
                    <h4 style={styles.detailCardTitle}>
                      <UserCheck size={16} color="#38bdf8" />
                      <span>Patient &amp; Contact Information</span>
                    </h4>
                    <div style={styles.detailList}>
                      <DetailRow label="Patient ID" value={viewCustomer.patientId} />
                      <DetailRow label="Patient Name" value={viewCustomer.patientName || viewCustomer.name} />
                      <DetailRow label="Account Name" value={viewCustomer.name} />
                      <DetailRow
                        label="Age / Gender"
                        value={`${viewCustomer.patientAge ? `${viewCustomer.patientAge} yrs` : '—'} / ${viewCustomer.patientGender || '—'}`}
                      />
                      <DetailRow label="Mobile Number" value={viewCustomer.phone} />
                      <DetailRow label="Email" value={viewCustomer.email} />
                      <DetailRow label="GSTIN" value={viewCustomer.gst} />
                      <DetailRow label="Address" value={viewCustomer.address} />
                      <DetailRow label="Notes" value={viewCustomer.notes} />
                    </div>
                  </div>

                  {/* Doctor & Summary Card */}
                  <div style={styles.detailCard}>
                    <h4 style={styles.detailCardTitle}>
                      <Stethoscope size={16} color="#10b981" />
                      <span>Associated Doctor &amp; Activity</span>
                    </h4>
                    <div style={styles.detailList}>
                      <DetailRow label="Doctor Name" value={viewCustomer.doctorName || 'Not specified'} />
                      <DetailRow label="Doctor Reg. No." value={viewCustomer.doctorRegNo || '—'} />
                      <DetailRow label="Total Bills" value={`${viewCustomer.billCount || viewBills.length}`} />
                      <DetailRow label="Total Spent" value={formatCurrency(viewCustomer.totalSpent)} highlight />
                      <DetailRow label="Last Visit Date" value={formatDate(viewCustomer.lastBillDate)} />
                      <DetailRow label="Created On" value={formatDate(viewCustomer.createdAt)} />
                      <DetailRow label="Last Updated" value={formatDate(viewCustomer.updatedAt)} />
                    </div>
                  </div>
                </div>
              )}

              {viewTab === 'bills' && (
                <div>
                  {viewLoading ? (
                    <p style={styles.mutedText}>Loading bills...</p>
                  ) : viewBills.length === 0 ? (
                    <div style={styles.innerEmpty}>No bills linked to this customer yet.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {viewBills.map((bill) => {
                        const isExpanded = expandedBillId === bill.id;
                        return (
                          <div key={bill.id} style={styles.billRowCard}>
                            <div
                              style={styles.billRowTop}
                              onClick={() => setExpandedBillId(isExpanded ? null : bill.id)}
                            >
                              <div>
                                <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '14px' }}>
                                  {bill.billNumber}
                                </div>
                                <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                  <span><Calendar size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />{formatDate(bill.createdAt)}</span>
                                  {bill.doctorName && <span>Dr. {bill.doctorName}</span>}
                                  <span>{Array.isArray(bill.items) ? bill.items.length : 0} item(s)</span>
                                </div>
                              </div>
                              <div style={{ textAlign: 'right' }}>
                                <div style={{ fontWeight: 700, color: '#10b981', fontSize: '15px' }}>
                                  {formatCurrency(bill.total)}
                                </div>
                                <span style={styles.paymentBadge}>
                                  {(bill.paymentStatus || 'paid').toUpperCase()} • {(bill.paymentMethod || 'cash').toUpperCase()}
                                </span>
                              </div>
                            </div>
                            {isExpanded && Array.isArray(bill.items) && bill.items.length > 0 && (
                              <div style={styles.billItemsBox}>
                                {bill.items.map((item, idx) => (
                                  <div key={item.id || idx} style={styles.billItemLine}>
                                    <span>
                                      {item.productName} {item.batchNo ? `(Batch: ${item.batchNo})` : ''} × {item.quantity}
                                    </span>
                                    <span style={{ color: '#e2e8f0', fontWeight: 500 }}>
                                      {formatCurrency(item.total)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {viewTab === 'medical' && (
                <div>
                  {viewLoading ? (
                    <p style={styles.mutedText}>Loading medication history...</p>
                  ) : medicalHistoryEntries.length === 0 ? (
                    <div style={styles.innerEmpty}>No medicine dispensing records found for this customer.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {medicalHistoryEntries.map((entry) => (
                        <div key={entry.key} style={styles.medRow}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <Pill size={16} color="#38bdf8" />
                            <div>
                              <div style={{ color: '#f8fafc', fontWeight: 600, fontSize: '14px' }}>
                                {entry.medicineName} <span style={{ color: '#94a3b8', fontWeight: 400 }}>× {entry.quantity}</span>
                              </div>
                              <div style={{ fontSize: '12px', color: '#94a3b8' }}>
                                Prescribed by {entry.doctorName}{entry.doctorRegNo ? ` (${entry.doctorRegNo})` : ''} • Bill {entry.billNumber} • {formatDate(entry.billDate)}
                              </div>
                            </div>
                          </div>
                          <div style={{ color: '#10b981', fontWeight: 600, fontSize: '13px' }}>
                            {formatCurrency(entry.total)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT CUSTOMER MODAL */}
      {formModalOpen && (
        <div style={styles.modalBackdrop} onClick={() => setFormModalOpen(false)}>
          <div style={{ ...styles.modalBox, maxWidth: '720px' }} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div>
                <h2 style={styles.modalTitle}>
                  {editingCustomerId ? 'Edit Customer & Doctor Details' : 'Add New Customer / Patient'}
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#94a3b8' }}>
                  {editingCustomerId
                    ? 'Updates apply to future bills and reflect across linked billing records.'
                    : 'Save patient and doctor details for quick auto-fill during billing.'}
                </p>
              </div>
              <button
                type="button"
                style={styles.iconCloseBtn}
                onClick={() => setFormModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} style={styles.modalBody}>
              {formError && (
                <div style={{ ...styles.banner, ...styles.bannerError, marginBottom: '16px' }}>
                  <span>{formError}</span>
                </div>
              )}

              <div style={styles.formSectionTitle}>
                <UserCheck size={16} color="#38bdf8" />
                <span>Patient &amp; Customer Information</span>
              </div>
              <div style={styles.formGrid}>
                <FormField label="Patient Name *">
                  <input
                    type="text"
                    style={styles.input}
                    value={formData.patientName}
                    onChange={(e) => handleFormChange('patientName', e.target.value)}
                    placeholder="Full patient name"
                  />
                </FormField>
                <FormField label="Customer / Account Name">
                  <input
                    type="text"
                    style={styles.input}
                    value={formData.name}
                    onChange={(e) => handleFormChange('name', e.target.value)}
                    placeholder="Billing display name"
                  />
                </FormField>
                <FormField label="Mobile Number">
                  <input
                    type="text"
                    style={styles.input}
                    maxLength={10}
                    value={formData.phone}
                    onChange={(e) => handleFormChange('phone', e.target.value.replace(/\D/g, ''))}
                    placeholder="10-digit mobile number"
                  />
                </FormField>
                <FormField label="Patient Age">
                  <input
                    type="number"
                    min="0"
                    max="130"
                    style={styles.input}
                    value={formData.patientAge}
                    onChange={(e) => handleFormChange('patientAge', e.target.value)}
                    placeholder="Age in years"
                  />
                </FormField>
                <FormField label="Patient Gender">
                  <select
                    style={styles.input}
                    value={formData.patientGender}
                    onChange={(e) => handleFormChange('patientGender', e.target.value)}
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </FormField>
                <FormField label="Customer Type">
                  <select
                    style={styles.input}
                    value={formData.customerType}
                    onChange={(e) => handleFormChange('customerType', e.target.value)}
                  >
                    <option value="regular">Regular</option>
                    <option value="internal">Internal</option>
                  </select>
                </FormField>
                <FormField label="Email Address">
                  <input
                    type="email"
                    style={styles.input}
                    value={formData.email}
                    onChange={(e) => handleFormChange('email', e.target.value)}
                    placeholder="customer@example.com"
                  />
                </FormField>
                <FormField label="GSTIN (Optional)">
                  <input
                    type="text"
                    style={styles.input}
                    value={formData.gst}
                    onChange={(e) => handleFormChange('gst', e.target.value.toUpperCase())}
                    placeholder="e.g., 33ABCDE1234F1Z5"
                  />
                </FormField>
              </div>

              <div style={{ marginTop: '12px' }}>
                <FormField label="Address">
                  <input
                    type="text"
                    style={styles.input}
                    value={formData.address}
                    onChange={(e) => handleFormChange('address', e.target.value)}
                    placeholder="Street, locality, city"
                  />
                </FormField>
              </div>

              <div style={{ ...styles.formSectionTitle, marginTop: '20px' }}>
                <Stethoscope size={16} color="#10b981" />
                <span>Associated Doctor Details</span>
              </div>
              <div style={styles.formGrid}>
                <FormField label="Doctor Name">
                  <input
                    type="text"
                    style={styles.input}
                    value={formData.doctorName}
                    onChange={(e) => handleFormChange('doctorName', e.target.value)}
                    placeholder="Dr. Full Name"
                  />
                </FormField>
                <FormField label="Doctor Reg. No.">
                  <input
                    type="text"
                    style={styles.input}
                    value={formData.doctorRegNo}
                    onChange={(e) => handleFormChange('doctorRegNo', e.target.value)}
                    placeholder="e.g., TNMC-56700"
                  />
                </FormField>
              </div>

              <div style={{ marginTop: '12px' }}>
                <FormField label="Clinical / Customer Notes">
                  <textarea
                    rows={2}
                    style={{ ...styles.input, resize: 'vertical' }}
                    value={formData.notes}
                    onChange={(e) => handleFormChange('notes', e.target.value)}
                    placeholder="Optional notes (allergies, preferences, etc.)"
                  />
                </FormField>
              </div>

              <div style={styles.modalFooter}>
                <button
                  type="button"
                  style={styles.secondaryBtn}
                  onClick={() => setFormModalOpen(false)}
                  disabled={savingForm}
                >
                  Cancel
                </button>
                <button type="submit" style={styles.primaryBtn} disabled={savingForm}>
                  {savingForm ? 'Saving...' : editingCustomerId ? 'Save Changes' : 'Create Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div style={styles.modalBackdrop} onClick={() => !deleting && setDeleteTarget(null)}>
          <div style={{ ...styles.modalBox, maxWidth: '460px' }} onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
                <div style={styles.dangerIconCircle}>
                  <AlertTriangle size={22} color="#f87171" />
                </div>
                <div>
                  <h3 style={{ margin: 0, color: '#f8fafc', fontSize: '18px' }}>Delete Customer Record?</h3>
                  <p style={{ margin: '2px 0 0', color: '#94a3b8', fontSize: '13px' }}>
                    {deleteTarget.patientId} • {deleteTarget.patientName || deleteTarget.name}
                  </p>
                </div>
              </div>

              <p style={{ color: '#cbd5e1', fontSize: '14px', lineHeight: '1.6', margin: '0 0 12px' }}>
                Are you sure you want to remove <strong>{deleteTarget.patientName || deleteTarget.name}</strong> from Customer Details?
              </p>

              <div style={styles.preserveNotice}>
                <CheckCircle size={16} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  Associated billing history ({deleteTarget.billCount || 0} bill{deleteTarget.billCount === 1 ? '' : 's'}) will{' '}
                  <strong>remain safely preserved</strong> in bills and sales reports.
                </span>
              </div>

              <div style={{ ...styles.modalFooter, marginTop: '20px', paddingTop: 0, borderTop: 'none' }}>
                <button
                  type="button"
                  style={styles.secondaryBtn}
                  onClick={() => setDeleteTarget(null)}
                  disabled={deleting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  style={styles.dangerBtn}
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                >
                  <Trash2 size={15} />
                  <span>{deleting ? 'Deleting...' : 'Delete Customer'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const DetailRow = ({ label, value, highlight = false }) => (
  <div style={styles.detailRow}>
    <span style={styles.detailLabel}>{label}</span>
    <span style={{ ...styles.detailValue, ...(highlight ? { color: '#10b981', fontWeight: 700 } : {}) }}>
      {value || '—'}
    </span>
  </div>
);

const FormField = ({ label, children }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
    <label style={styles.fieldLabel}>{label}</label>
    {children}
  </div>
);

const styles = {
  page: {
    minHeight: '100vh',
    background: '#0f172a',
    color: '#f8fafc',
    padding: '24px',
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif"
  },
  headerRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '16px',
    marginBottom: '22px'
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px'
  },
  titleIcon: {
    width: '44px',
    height: '44px',
    borderRadius: '12px',
    background: 'rgba(16, 185, 129, 0.14)',
    border: '1px solid rgba(16, 185, 129, 0.3)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  pageTitle: {
    margin: 0,
    fontSize: '24px',
    fontWeight: 700,
    color: '#f8fafc',
    letterSpacing: '-0.02em'
  },
  pageSubtitle: {
    margin: '4px 0 0',
    fontSize: '13px',
    color: '#94a3b8'
  },
  headerActions: {
    display: 'flex',
    gap: '10px',
    flexWrap: 'wrap'
  },
  primaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '7px',
    background: '#10b981',
    color: '#052e16',
    border: 'none',
    padding: '9px 16px',
    borderRadius: '9px',
    fontWeight: 600,
    fontSize: '13px',
    cursor: 'pointer'
  },
  outlineBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '7px',
    background: 'rgba(56, 189, 248, 0.12)',
    color: '#38bdf8',
    border: '1px solid rgba(56, 189, 248, 0.35)',
    padding: '9px 15px',
    borderRadius: '9px',
    fontWeight: 600,
    fontSize: '13px',
    cursor: 'pointer'
  },
  secondaryBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '7px',
    background: '#1e293b',
    color: '#e2e8f0',
    border: '1px solid #334155',
    padding: '9px 15px',
    borderRadius: '9px',
    fontWeight: 500,
    fontSize: '13px',
    cursor: 'pointer'
  },
  dangerBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '7px',
    background: '#ef4444',
    color: '#ffffff',
    border: 'none',
    padding: '9px 16px',
    borderRadius: '9px',
    fontWeight: 600,
    fontSize: '13px',
    cursor: 'pointer'
  },
  banner: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 16px',
    borderRadius: '10px',
    marginBottom: '18px',
    fontSize: '14px',
    fontWeight: 500
  },
  bannerSuccess: {
    background: 'rgba(16, 185, 129, 0.15)',
    border: '1px solid rgba(16, 185, 129, 0.35)',
    color: '#6ee7b7'
  },
  bannerError: {
    background: 'rgba(239, 68, 68, 0.15)',
    border: '1px solid rgba(239, 68, 68, 0.35)',
    color: '#fca5a5'
  },
  kpiGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
    gap: '14px',
    marginBottom: '20px'
  },
  kpiCard: {
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: '12px',
    padding: '16px',
    display: 'flex',
    alignItems: 'center',
    gap: '14px'
  },
  kpiIconBox: {
    width: '42px',
    height: '42px',
    borderRadius: '10px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  kpiLabel: {
    fontSize: '12px',
    color: '#94a3b8',
    marginBottom: '4px'
  },
  kpiValue: {
    fontSize: '21px',
    fontWeight: 700,
    color: '#f8fafc'
  },
  toolbar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '12px',
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: '12px',
    padding: '12px 14px',
    marginBottom: '18px'
  },
  searchWrapper: {
    position: 'relative',
    flex: '1 1 320px',
    display: 'flex',
    alignItems: 'center'
  },
  searchIcon: {
    position: 'absolute',
    left: '12px',
    pointerEvents: 'none'
  },
  searchInput: {
    width: '100%',
    background: '#0f172a',
    color: '#f8fafc',
    border: '1px solid #334155',
    borderRadius: '9px',
    padding: '9px 36px 9px 38px',
    fontSize: '13px',
    outline: 'none'
  },
  clearSearchBtn: {
    position: 'absolute',
    right: '10px',
    background: 'transparent',
    border: 'none',
    color: '#94a3b8',
    cursor: 'pointer',
    display: 'flex',
    padding: '2px'
  },
  toolbarRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    flexWrap: 'wrap'
  },
  filterGroup: {
    display: 'flex',
    background: '#0f172a',
    borderRadius: '8px',
    padding: '3px',
    border: '1px solid #334155'
  },
  filterPill: {
    background: 'transparent',
    color: '#94a3b8',
    border: 'none',
    padding: '6px 12px',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer'
  },
  filterPillActive: {
    background: '#334155',
    color: '#f8fafc'
  },
  viewToggle: {
    display: 'flex',
    background: '#0f172a',
    borderRadius: '8px',
    padding: '3px',
    border: '1px solid #334155'
  },
  toggleBtn: {
    background: 'transparent',
    color: '#94a3b8',
    border: 'none',
    padding: '6px 9px',
    borderRadius: '6px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center'
  },
  toggleBtnActive: {
    background: '#334155',
    color: '#38bdf8'
  },
  tableCard: {
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: '12px',
    overflow: 'hidden'
  },
  tableResponsive: {
    overflowX: 'auto'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse'
  },
  th: {
    textAlign: 'left',
    padding: '13px 16px',
    fontSize: '12px',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: '#94a3b8',
    background: '#0f172a',
    borderBottom: '1px solid #334155',
    fontWeight: 600,
    whiteSpace: 'nowrap'
  },
  tr: {
    borderBottom: '1px solid rgba(51, 65, 85, 0.7)'
  },
  td: {
    padding: '14px 16px',
    verticalAlign: 'top',
    fontSize: '13px'
  },
  patientIdBadge: {
    display: 'inline-block',
    background: 'rgba(56, 189, 248, 0.14)',
    color: '#38bdf8',
    border: '1px solid rgba(56, 189, 248, 0.3)',
    padding: '2px 8px',
    borderRadius: '6px',
    fontSize: '12px',
    fontWeight: 700,
    fontFamily: 'monospace'
  },
  typeBadge: {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: '999px',
    fontSize: '11px',
    fontWeight: 600
  },
  typeRegular: {
    background: 'rgba(16, 185, 129, 0.14)',
    color: '#6ee7b7'
  },
  typeInternal: {
    background: 'rgba(168, 85, 247, 0.14)',
    color: '#d8b4fe'
  },
  primaryText: {
    color: '#f8fafc',
    fontWeight: 600,
    fontSize: '14px'
  },
  subText: {
    color: '#94a3b8',
    fontSize: '12px',
    marginTop: '3px'
  },
  mutedText: {
    color: '#64748b',
    fontSize: '13px'
  },
  metaLine: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    color: '#cbd5e1',
    fontSize: '12px',
    marginTop: '4px'
  },
  truncate: {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis'
  },
  actionGroup: {
    display: 'inline-flex',
    gap: '6px',
    justifyContent: 'flex-end'
  },
  actionBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '5px',
    padding: '6px 10px',
    borderRadius: '7px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    border: '1px solid transparent'
  },
  actionView: {
    background: 'rgba(56, 189, 248, 0.12)',
    color: '#38bdf8',
    borderColor: 'rgba(56, 189, 248, 0.25)'
  },
  actionEdit: {
    background: 'rgba(245, 158, 11, 0.12)',
    color: '#fbbf24',
    borderColor: 'rgba(245, 158, 11, 0.25)'
  },
  actionDelete: {
    background: 'rgba(239, 68, 68, 0.12)',
    color: '#f87171',
    borderColor: 'rgba(239, 68, 68, 0.25)'
  },
  cardGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: '14px'
  },
  customerCard: {
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: '12px',
    padding: '16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px'
  },
  cardTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '10px'
  },
  cardName: {
    margin: '6px 0 0',
    fontSize: '17px',
    fontWeight: 700,
    color: '#f8fafc'
  },
  cardSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: '7px'
  },
  cardInfoRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '13px',
    color: '#cbd5e1'
  },
  cardStatsBar: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr 1fr',
    gap: '8px',
    background: '#0f172a',
    borderRadius: '9px',
    padding: '10px',
    border: '1px solid #334155'
  },
  statLabel: {
    fontSize: '11px',
    color: '#94a3b8'
  },
  statVal: {
    fontSize: '13px',
    fontWeight: 700,
    color: '#f8fafc',
    marginTop: '2px'
  },
  cardActions: {
    display: 'flex',
    gap: '8px',
    marginTop: '2px'
  },
  emptyState: {
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: '12px',
    padding: '48px 20px',
    textAlign: 'center'
  },
  paginationBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '12px',
    marginTop: '18px'
  },
  paginationInfo: {
    fontSize: '13px',
    color: '#94a3b8'
  },
  paginationBtns: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px'
  },
  pageBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
    background: '#1e293b',
    color: '#e2e8f0',
    border: '1px solid #334155',
    padding: '7px 12px',
    borderRadius: '8px',
    fontSize: '13px',
    cursor: 'pointer'
  },
  pageIndicator: {
    fontSize: '13px',
    color: '#cbd5e1'
  },
  modalBackdrop: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(2, 6, 23, 0.78)',
    backdropFilter: 'blur(4px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '16px',
    zIndex: 1000
  },
  modalBox: {
    width: '100%',
    maxHeight: '90vh',
    background: '#1e293b',
    border: '1px solid #334155',
    borderRadius: '14px',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    boxShadow: '0 24px 48px rgba(0, 0, 0, 0.45)'
  },
  modalHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: '18px 22px',
    borderBottom: '1px solid #334155',
    gap: '12px'
  },
  modalTitle: {
    margin: 0,
    fontSize: '19px',
    fontWeight: 700,
    color: '#f8fafc'
  },
  iconCloseBtn: {
    background: 'transparent',
    border: 'none',
    color: '#94a3b8',
    cursor: 'pointer',
    padding: '4px',
    display: 'flex'
  },
  tabRow: {
    display: 'flex',
    gap: '6px',
    padding: '10px 22px 0',
    borderBottom: '1px solid #334155',
    background: '#0f172a',
    overflowX: 'auto'
  },
  tabBtn: {
    background: 'transparent',
    border: 'none',
    borderBottom: '2px solid transparent',
    color: '#94a3b8',
    padding: '10px 14px',
    fontSize: '13px',
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap'
  },
  tabBtnActive: {
    color: '#38bdf8',
    borderBottomColor: '#38bdf8'
  },
  modalBody: {
    padding: '20px 22px',
    overflowY: 'auto'
  },
  detailColumns: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
    gap: '16px'
  },
  detailCard: {
    background: '#0f172a',
    border: '1px solid #334155',
    borderRadius: '10px',
    padding: '16px'
  },
  detailCardTitle: {
    margin: '0 0 12px',
    fontSize: '14px',
    fontWeight: 700,
    color: '#f8fafc',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    paddingBottom: '10px',
    borderBottom: '1px solid #1e293b'
  },
  detailList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '9px'
  },
  detailRow: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: '12px',
    fontSize: '13px'
  },
  detailLabel: {
    color: '#94a3b8',
    flexShrink: 0
  },
  detailValue: {
    color: '#f8fafc',
    textAlign: 'right',
    wordBreak: 'break-word'
  },
  innerEmpty: {
    padding: '28px',
    textAlign: 'center',
    color: '#94a3b8',
    background: '#0f172a',
    borderRadius: '10px',
    border: '1px dashed #334155',
    fontSize: '13px'
  },
  billRowCard: {
    background: '#0f172a',
    border: '1px solid #334155',
    borderRadius: '10px',
    overflow: 'hidden'
  },
  billRowTop: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '12px 14px',
    cursor: 'pointer',
    gap: '10px'
  },
  paymentBadge: {
    display: 'inline-block',
    fontSize: '10px',
    fontWeight: 600,
    color: '#94a3b8',
    marginTop: '3px'
  },
  billItemsBox: {
    borderTop: '1px solid #1e293b',
    padding: '10px 14px',
    background: 'rgba(15, 23, 42, 0.7)',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px'
  },
  billItemLine: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '12px',
    color: '#cbd5e1'
  },
  medRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '12px',
    background: '#0f172a',
    border: '1px solid #334155',
    borderRadius: '9px',
    padding: '11px 14px'
  },
  formSectionTitle: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '14px',
    fontWeight: 700,
    color: '#f8fafc',
    marginBottom: '12px'
  },
  formGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '12px'
  },
  fieldLabel: {
    fontSize: '12px',
    fontWeight: 600,
    color: '#cbd5e1'
  },
  input: {
    width: '100%',
    background: '#0f172a',
    color: '#f8fafc',
    border: '1px solid #334155',
    borderRadius: '8px',
    padding: '9px 11px',
    fontSize: '13px',
    outline: 'none',
    boxSizing: 'border-box'
  },
  modalFooter: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '10px',
    marginTop: '20px',
    paddingTop: '16px',
    borderTop: '1px solid #334155'
  },
  dangerIconCircle: {
    width: '42px',
    height: '42px',
    borderRadius: '999px',
    background: 'rgba(239, 68, 68, 0.15)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  preserveNotice: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '9px',
    background: 'rgba(16, 185, 129, 0.12)',
    border: '1px solid rgba(16, 185, 129, 0.28)',
    borderRadius: '9px',
    padding: '10px 12px',
    fontSize: '13px',
    color: '#a7f3d0',
    lineHeight: '1.45'
  }
};

export default CustomerDetailsPage;
