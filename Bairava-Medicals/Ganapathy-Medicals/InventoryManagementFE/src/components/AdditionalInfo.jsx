import React, { useState, useEffect, useMemo, useCallback } from "react";
import axios from "axios";
import {
  FaBook,
  FaPlus,
  FaSearch,
  FaThLarge,
  FaList,
  FaThumbtack,
  FaEdit,
  FaTrashAlt,
  FaCopy,
  FaPrint,
  FaCheck,
  FaTimes,
  FaExclamationCircle,
  FaCalendarAlt,
  FaUser,
  FaClipboardList,
  FaFileAlt
} from "react-icons/fa";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

const API_BASES = [
  "http://localhost:5000/api",
  "http://localhost:5000",
  "/api",
  ""
];

const requestWithFallback = async (method, path, data = null, params = null) => {
  let lastErr = null;
  const cleanPath = path.startsWith("/") ? path : `/${path}`;

  for (const base of API_BASES) {
    const url = `${base}${cleanPath}`;
    try {
      const config = {
        method,
        url,
        withCredentials: true,
        timeout: 6000
      };
      if (params) config.params = params;
      if (data) config.data = data;
      const res = await axios(config);
      return res;
    } catch (err) {
      lastErr = err;
      if (err.response && err.response.status !== 404 && err.response.status !== 502) {
        throw err;
      }
    }
  }
  throw lastErr;
};

const CATEGORIES = [
  "All",
  "Software Guide",
  "SOP & Procedures",
  "Credentials & Config",
  "Troubleshooting",
  "Policies & Compliance",
  "General"
];

const CATEGORY_COLORS = {
  "Software Guide": { color: "#3b82f6", bg: "rgba(59, 130, 246, 0.15)", border: "#2563eb" },
  "SOP & Procedures": { color: "#10b981", bg: "rgba(16, 185, 129, 0.15)", border: "#059669" },
  "Credentials & Config": { color: "#8b5cf6", bg: "rgba(139, 92, 246, 0.15)", border: "#7c3aed" },
  "Troubleshooting": { color: "#f59e0b", bg: "rgba(245, 158, 11, 0.15)", border: "#d97706" },
  "Policies & Compliance": { color: "#ec4899", bg: "rgba(236, 72, 153, 0.15)", border: "#db2777" },
  "General": { color: "#9ca3af", bg: "rgba(156, 163, 175, 0.15)", border: "#6b7280" }
};

const PRIORITY_BADGES = {
  "Urgent": { color: "#ef4444", bg: "rgba(239, 68, 68, 0.2)", border: "#b91c1c" },
  "High": { color: "#f97316", bg: "rgba(249, 115, 22, 0.2)", border: "#c2410c" },
  "Normal": { color: "#10b981", bg: "rgba(16, 185, 129, 0.2)", border: "#047857" },
  "Low": { color: "#6b7280", bg: "rgba(107, 114, 128, 0.2)", border: "#4b5563" }
};

const getCategoryStyle = (cat) => CATEGORY_COLORS[cat] || CATEGORY_COLORS["General"];
const getPriorityStyle = (pri) => PRIORITY_BADGES[pri] || PRIORITY_BADGES["Normal"];

const AdditionalInfo = () => {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedPriority, setSelectedPriority] = useState("All");
  const [onlyPinned, setOnlyPinned] = useState(false);
  const [viewMode, setViewMode] = useState("grid"); // "grid" | "table"

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedNote, setSelectedNote] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    title: "",
    category: "Software Guide",
    content: "",
    priority: "Normal",
    isPinned: false,
    tags: "",
    createdByName: "Admin"
  });

  const [saving, setSaving] = useState(false);

  // Current User Info from localStorage
  const user = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  }, []);

  const userName = user?.name || user?.username || "Admin";

  // Fetch all notes
  const fetchNotes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await requestWithFallback("GET", "/additional-info/notes", null, {
        search: searchTerm || undefined,
        category: selectedCategory !== "All" ? selectedCategory : undefined,
        priority: selectedPriority !== "All" ? selectedPriority : undefined,
        pinned: onlyPinned ? "true" : undefined
      });
      if (res.data && res.data.notes) {
        setNotes(res.data.notes);
      } else {
        setNotes([]);
      }
    } catch (err) {
      console.error("Failed to load notes:", err);
      setError("Failed to load software notes. Please check that the backend server is running on port 5000.");
      toast.error("Failed to fetch notes");
    } finally {
      setLoading(false);
    }
  }, [searchTerm, selectedCategory, selectedPriority, onlyPinned]);

  useEffect(() => {
    fetchNotes();
  }, [fetchNotes]);

  // Open Create Modal
  const handleOpenCreate = () => {
    setIsEditing(false);
    setFormData({
      title: "",
      category: "Software Guide",
      content: "",
      priority: "Normal",
      isPinned: false,
      tags: "",
      createdByName: userName
    });
    setShowAddModal(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (note, e) => {
    if (e) e.stopPropagation();
    setIsEditing(true);
    setSelectedNote(note);
    setFormData({
      title: note.title,
      category: note.category,
      content: note.content,
      priority: note.priority,
      isPinned: note.isPinned,
      tags: note.tagsRaw || (Array.isArray(note.tags) ? note.tags.join(", ") : ""),
      createdByName: note.createdByName || userName
    });
    setShowAddModal(true);
  };

  // Open Reader / View Modal
  const handleOpenView = (note) => {
    setSelectedNote(note);
    setShowViewModal(true);
  };

  // Submit Note Form (Create or Update)
  const handleSubmitNote = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.warn("Please enter a note title");
      return;
    }
    if (!formData.content.trim()) {
      toast.warn("Please enter note content");
      return;
    }

    setSaving(true);
    try {
      if (isEditing && selectedNote) {
        const res = await requestWithFallback(
          "PUT",
          `/additional-info/notes/${selectedNote.id}`,
          {
            ...formData,
            updatedByName: userName
          }
        );
        toast.success("Note updated successfully");
        setShowAddModal(false);
        fetchNotes();
        if (showViewModal && selectedNote?.id === res.data.note?.id) {
          setSelectedNote(res.data.note);
        }
      } else {
        await requestWithFallback(
          "POST",
          "/additional-info/notes",
          {
            ...formData,
            createdByName: userName
          }
        );
        toast.success("New note created successfully");
        setShowAddModal(false);
        fetchNotes();
      }
    } catch (err) {
      console.error("Save error:", err);
      toast.error(err.response?.data?.error || "Error saving note");
    } finally {
      setSaving(false);
    }
  };

  // Toggle Pin
  const handleTogglePin = async (note, e) => {
    if (e) e.stopPropagation();
    try {
      const res = await requestWithFallback(
        "PATCH",
        `/additional-info/notes/${note.id}/pin`,
        {}
      );
      toast.info(res.data.message || "Pin status updated");
      fetchNotes();
      if (selectedNote && selectedNote.id === note.id) {
        setSelectedNote({ ...selectedNote, isPinned: !selectedNote.isPinned });
      }
    } catch (err) {
      console.error("Pin error:", err);
      toast.error("Failed to toggle pin");
    }
  };

  // Copy Note Text
  const handleCopyNote = (note, e) => {
    if (e) e.stopPropagation();
    const fullText = `[${note.category.toUpperCase()}] ${note.title}\nPriority: ${note.priority} | Author: ${note.createdByName}\n\n${note.content}`;
    navigator.clipboard.writeText(fullText);
    toast.success("Note copied to clipboard!");
  };

  // Open Delete Confirm
  const handleOpenDelete = (note, e) => {
    if (e) e.stopPropagation();
    setSelectedNote(note);
    setShowDeleteModal(true);
  };

  // Confirm Delete
  const handleConfirmDelete = async () => {
    if (!selectedNote) return;
    try {
      await requestWithFallback("DELETE", `/additional-info/notes/${selectedNote.id}`);
      toast.success("Note deleted successfully");
      setShowDeleteModal(false);
      if (showViewModal && selectedNote.id === selectedNote?.id) {
        setShowViewModal(false);
      }
      setSelectedNote(null);
      fetchNotes();
    } catch (err) {
      console.error("Delete error:", err);
      toast.error("Failed to delete note");
    }
  };

  // Print Note (Print-friendly view)
  const handlePrintNote = (note) => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Pop-up blocked. Please allow pop-ups to print.");
      return;
    }

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${note.title} - Bairava Medicals</title>
          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 40px;
              color: #111;
              line-height: 1.6;
            }
            .header {
              border-bottom: 2px solid #10b981;
              padding-bottom: 15px;
              margin-bottom: 25px;
            }
            .title {
              font-size: 24px;
              font-weight: bold;
              margin: 0 0 8px 0;
              color: #0f172a;
            }
            .meta {
              font-size: 13px;
              color: #666;
              display: flex;
              gap: 20px;
            }
            .badge {
              display: inline-block;
              padding: 4px 10px;
              border-radius: 4px;
              font-size: 12px;
              font-weight: bold;
              background: #f1f5f9;
              border: 1px solid #cbd5e1;
            }
            .content {
              white-space: pre-wrap;
              font-size: 15px;
              margin-top: 20px;
              background: #fafafa;
              padding: 20px;
              border-radius: 8px;
              border: 1px solid #e2e8f0;
            }
            .footer {
              margin-top: 40px;
              font-size: 11px;
              color: #888;
              border-top: 1px solid #ddd;
              padding-top: 10px;
              text-align: center;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1 class="title">${note.title}</h1>
            <div class="meta">
              <span><strong>Category:</strong> ${note.category}</span>
              <span><strong>Priority:</strong> ${note.priority}</span>
              <span><strong>Author:</strong> ${note.createdByName || "System"}</span>
              <span><strong>Last Updated:</strong> ${note.updatedAt || note.createdAt}</span>
            </div>
          </div>
          <div class="content">${note.content}</div>
          <div class="footer">
            Printed from Bairava Medicals Pharmacy Management System &bull; Additional Information Knowledge Base
          </div>
          <script>
            window.onload = function() { window.print(); }
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  // Stats calculation
  const stats = useMemo(() => {
    const total = notes.length;
    const pinned = notes.filter((n) => n.isPinned).length;
    const guides = notes.filter((n) => n.category === "Software Guide" || n.category === "SOP & Procedures").length;
    const urgent = notes.filter((n) => n.priority === "Urgent" || n.priority === "High").length;
    return { total, pinned, guides, urgent };
  }, [notes]);

  return (
    <div style={styles.container}>
      <ToastContainer position="top-right" autoClose={3000} theme="dark" />

      {/* Top Banner / Header */}
      <div style={styles.topHeader}>
        <div>
          <h1 style={styles.pageTitle}>
            <FaBook style={{ color: "#10b981", marginRight: "12px" }} />
            Additional Information & Software Notes
          </h1>
          <p style={styles.pageSubtitle}>
            System guidelines, operating procedures, technical configurations, and pharmacy reference notes.
          </p>
        </div>

        <div style={styles.headerButtons}>
          <button style={{ ...styles.btn, ...styles.btnPrimary }} onClick={handleOpenCreate}>
            <FaPlus style={{ marginRight: 6 }} />
            New Software Note
          </button>
        </div>
      </div>

      {/* Analytics / Stats Cards */}
      <div style={styles.statsGrid}>
        <div style={styles.statCard}>
          <div style={{ ...styles.statIconWrapper, background: "rgba(16, 185, 129, 0.15)", color: "#10b981" }}>
            <FaFileAlt size={22} />
          </div>
          <div>
            <div style={styles.statValue}>{stats.total}</div>
            <div style={styles.statLabel}>Total Notes & Guides</div>
          </div>
        </div>

        <div style={styles.statCard}>
          <div style={{ ...styles.statIconWrapper, background: "rgba(245, 158, 11, 0.15)", color: "#f59e0b" }}>
            <FaThumbtack size={22} />
          </div>
          <div>
            <div style={styles.statValue}>{stats.pinned}</div>
            <div style={styles.statLabel}>Pinned / Priority</div>
          </div>
        </div>

        <div style={styles.statCard}>
          <div style={{ ...styles.statIconWrapper, background: "rgba(59, 130, 246, 0.15)", color: "#3b82f6" }}>
            <FaClipboardList size={22} />
          </div>
          <div>
            <div style={styles.statValue}>{stats.guides}</div>
            <div style={styles.statLabel}>Guides & SOPs</div>
          </div>
        </div>

        <div style={styles.statCard}>
          <div style={{ ...styles.statIconWrapper, background: "rgba(239, 68, 68, 0.15)", color: "#ef4444" }}>
            <FaExclamationCircle size={22} />
          </div>
          <div>
            <div style={styles.statValue}>{stats.urgent}</div>
            <div style={styles.statLabel}>High / Urgent Priority</div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div style={styles.filterBar}>
        <div style={styles.searchWrapper}>
          <FaSearch style={styles.searchIcon} />
          <input
            type="text"
            placeholder="Search notes by title, content, author, or tags..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={styles.searchInput}
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              style={styles.clearSearchBtn}
              title="Clear search"
            >
              <FaTimes />
            </button>
          )}
        </div>

        <div style={styles.filterControls}>
          {/* Category Filter */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            style={styles.selectInput}
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat === "All" ? "All Categories" : cat}
              </option>
            ))}
          </select>

          {/* Priority Filter */}
          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            style={styles.selectInput}
          >
            <option value="All">All Priorities</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Normal">Normal</option>
            <option value="Low">Low</option>
          </select>

          {/* Pinned Toggle Button */}
          <button
            onClick={() => setOnlyPinned(!onlyPinned)}
            style={{
              ...styles.toggleBtn,
              ...(onlyPinned ? styles.toggleBtnActive : {})
            }}
            title="Filter pinned notes only"
          >
            <FaThumbtack style={{ marginRight: 6, transform: "rotate(45deg)" }} />
            Pinned Only
          </button>

          {/* View Mode Toggle */}
          <div style={styles.viewModeGroup}>
            <button
              onClick={() => setViewMode("grid")}
              style={{
                ...styles.viewBtn,
                ...(viewMode === "grid" ? styles.viewBtnActive : {})
              }}
              title="Grid View"
            >
              <FaThLarge />
            </button>
            <button
              onClick={() => setViewMode("table")}
              style={{
                ...styles.viewBtn,
                ...(viewMode === "table" ? styles.viewBtnActive : {})
              }}
              title="Table View"
            >
              <FaList />
            </button>
          </div>
        </div>
      </div>

      {/* Notes Display Area */}
      {loading ? (
        <div style={styles.centerBox}>
          <div style={styles.spinner}></div>
          <p style={{ marginTop: 16, color: "#9ca3af" }}>Loading notes and guidelines...</p>
        </div>
      ) : error ? (
        <div style={styles.errorBox}>
          <FaExclamationCircle size={28} style={{ color: "#ef4444", marginBottom: 12 }} />
          <p>{error}</p>
          <button style={{ ...styles.btn, ...styles.btnSecondary, marginTop: 12 }} onClick={fetchNotes}>
            Retry
          </button>
        </div>
      ) : notes.length === 0 ? (
        <div style={styles.emptyBox}>
          <FaBook size={48} style={{ color: "#4b5563", marginBottom: 16 }} />
          <h3 style={{ margin: 0, color: "#f3f4f6" }}>No Software Notes Found</h3>
          <p style={{ color: "#9ca3af", maxWidth: 440, margin: "8px auto 20px auto" }}>
            {searchTerm || selectedCategory !== "All" || onlyPinned
              ? "No notes matched your search criteria. Try resetting your filters."
              : "There are currently no notes or software guidelines stored. Click below to write a new note."}
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
            <button style={{ ...styles.btn, ...styles.btnPrimary }} onClick={handleOpenCreate}>
              <FaPlus style={{ marginRight: 6 }} />
              Create First Note
            </button>
          </div>
        </div>
      ) : viewMode === "grid" ? (
        /* GRID VIEW */
        <div style={styles.notesGrid}>
          {notes.map((note) => {
            const catStyle = getCategoryStyle(note.category);
            const priStyle = getPriorityStyle(note.priority);

            return (
              <div
                key={note.id}
                style={{
                  ...styles.noteCard,
                  borderColor: note.isPinned ? "#f59e0b" : "#374151"
                }}
                onClick={() => handleOpenView(note)}
              >
                {/* Note Card Top */}
                <div style={styles.cardHeader}>
                  <div style={styles.badgeRow}>
                    <span
                      style={{
                        ...styles.badge,
                        color: catStyle.color,
                        background: catStyle.bg,
                        border: `1px solid ${catStyle.border}`
                      }}
                    >
                      {note.category}
                    </span>

                    <span
                      style={{
                        ...styles.badge,
                        color: priStyle.color,
                        background: priStyle.bg,
                        border: `1px solid ${priStyle.border}`
                      }}
                    >
                      {note.priority}
                    </span>
                  </div>

                  {/* Pin button */}
                  <button
                    onClick={(e) => handleTogglePin(note, e)}
                    style={{
                      ...styles.pinBtn,
                      color: note.isPinned ? "#f59e0b" : "#6b7280"
                    }}
                    title={note.isPinned ? "Unpin note" : "Pin note to top"}
                  >
                    <FaThumbtack style={{ transform: note.isPinned ? "none" : "rotate(45deg)" }} />
                  </button>
                </div>

                {/* Note Title */}
                <h3 style={styles.cardTitle}>{note.title}</h3>

                {/* Note Content Preview */}
                <p style={styles.cardContent}>
                  {note.content.length > 220 ? `${note.content.substring(0, 220)}...` : note.content}
                </p>

                {/* Tags */}
                {note.tags && note.tags.length > 0 && (
                  <div style={styles.tagsContainer}>
                    {note.tags.slice(0, 4).map((tag, idx) => (
                      <span key={idx} style={styles.tagPill}>
                        #{tag}
                      </span>
                    ))}
                    {note.tags.length > 4 && (
                      <span style={{ ...styles.tagPill, opacity: 0.7 }}>
                        +{note.tags.length - 4} more
                      </span>
                    )}
                  </div>
                )}

                {/* Card Footer */}
                <div style={styles.cardFooter}>
                  <div style={styles.metaInfo}>
                    <span title={`Author: ${note.createdByName}`}>
                      <FaUser style={{ marginRight: 4, fontSize: 11 }} />
                      {note.createdByName || "Admin"}
                    </span>
                    <span title={`Updated: ${note.updatedAt || note.createdAt}`}>
                      <FaCalendarAlt style={{ marginRight: 4, fontSize: 11 }} />
                      {(note.updatedAt || note.createdAt || "").split(" ")[0]}
                    </span>
                  </div>

                  <div style={styles.cardActions} onClick={(e) => e.stopPropagation()}>
                    <button
                      style={styles.iconActionBtn}
                      onClick={(e) => handleCopyNote(note, e)}
                      title="Copy note text"
                    >
                      <FaCopy />
                    </button>
                    <button
                      style={styles.iconActionBtn}
                      onClick={(e) => handleOpenEdit(note, e)}
                      title="Edit note"
                    >
                      <FaEdit />
                    </button>
                    <button
                      style={{ ...styles.iconActionBtn, color: "#f87171" }}
                      onClick={(e) => handleOpenDelete(note, e)}
                      title="Delete note"
                    >
                      <FaTrashAlt />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW */
        <div style={styles.tableCard}>
          <div style={styles.tableResponsive}>
            <table style={styles.table}>
              <thead>
                <tr style={styles.tableHeadRow}>
                  <th style={{ ...styles.th, width: 44, textAlign: "center" }}>Pin</th>
                  <th style={styles.th}>Title</th>
                  <th style={styles.th}>Category</th>
                  <th style={styles.th}>Priority</th>
                  <th style={styles.th}>Tags</th>
                  <th style={styles.th}>Author</th>
                  <th style={styles.th}>Updated</th>
                  <th style={{ ...styles.th, textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {notes.map((note) => {
                  const catStyle = getCategoryStyle(note.category);
                  const priStyle = getPriorityStyle(note.priority);

                  return (
                    <tr
                      key={note.id}
                      style={styles.tableRow}
                      onClick={() => handleOpenView(note)}
                    >
                      <td style={{ ...styles.td, textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={(e) => handleTogglePin(note, e)}
                          style={{
                            ...styles.pinBtn,
                            color: note.isPinned ? "#f59e0b" : "#4b5563"
                          }}
                        >
                          <FaThumbtack />
                        </button>
                      </td>
                      <td style={{ ...styles.td, fontWeight: 600, color: "#f9fafb" }}>
                        {note.title}
                      </td>
                      <td style={styles.td}>
                        <span
                          style={{
                            ...styles.badge,
                            color: catStyle.color,
                            background: catStyle.bg,
                            border: `1px solid ${catStyle.border}`
                          }}
                        >
                          {note.category}
                        </span>
                      </td>
                      <td style={styles.td}>
                        <span
                          style={{
                            ...styles.badge,
                            color: priStyle.color,
                            background: priStyle.bg,
                            border: `1px solid ${priStyle.border}`
                          }}
                        >
                          {note.priority}
                        </span>
                      </td>
                      <td style={styles.td}>
                        {note.tags && note.tags.length > 0 ? (
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                            {note.tags.slice(0, 2).map((t, i) => (
                              <span key={i} style={styles.tagPill}>
                                #{t}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span style={{ color: "#6b7280" }}>—</span>
                        )}
                      </td>
                      <td style={styles.td}>{note.createdByName || "Admin"}</td>
                      <td style={{ ...styles.td, fontSize: 12, color: "#9ca3af" }}>
                        {(note.updatedAt || note.createdAt || "").split(" ")[0]}
                      </td>
                      <td style={{ ...styles.td, textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                          <button
                            style={styles.iconActionBtn}
                            onClick={(e) => handleCopyNote(note, e)}
                            title="Copy text"
                          >
                            <FaCopy />
                          </button>
                          <button
                            style={styles.iconActionBtn}
                            onClick={(e) => handleOpenEdit(note, e)}
                            title="Edit"
                          >
                            <FaEdit />
                          </button>
                          <button
                            style={{ ...styles.iconActionBtn, color: "#f87171" }}
                            onClick={(e) => handleOpenDelete(note, e)}
                            title="Delete"
                          >
                            <FaTrashAlt />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* ADD / EDIT NOTE MODAL                                          */}
      {/* ============================================================== */}
      {showAddModal && (
        <div style={styles.modalBackdrop} onClick={() => setShowAddModal(false)}>
          <div style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h2 style={styles.modalTitle}>
                {isEditing ? <FaEdit style={{ marginRight: 8, color: "#3b82f6" }} /> : <FaPlus style={{ marginRight: 8, color: "#10b981" }} />}
                {isEditing ? "Edit Software Note" : "Create New Software Note"}
              </h2>
              <button style={styles.closeBtn} onClick={() => setShowAddModal(false)}>
                <FaTimes />
              </button>
            </div>

            <form onSubmit={handleSubmitNote} style={styles.form}>
              {/* Title Field */}
              <div style={styles.formGroup}>
                <label style={styles.label}>Note Title *</label>
                <input
                  type="text"
                  placeholder="e.g., Thermal Printer Configuration & Margin Settings"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  style={styles.input}
                  required
                />
              </div>

              {/* Category & Priority Grid */}
              <div style={styles.formRow}>
                <div style={{ flex: 1 }}>
                  <label style={styles.label}>Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    style={styles.input}
                  >
                    {CATEGORIES.filter((c) => c !== "All").map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ flex: 1 }}>
                  <label style={styles.label}>Priority Level</label>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                    style={styles.input}
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              {/* Tags & Pinned Checkbox */}
              <div style={styles.formRow}>
                <div style={{ flex: 2 }}>
                  <label style={styles.label}>Tags (comma-separated)</label>
                  <input
                    type="text"
                    placeholder="e.g. printer, escpos, billing, guide"
                    value={formData.tags}
                    onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                    style={styles.input}
                  />
                </div>

                <div style={{ flex: 1, display: "flex", alignItems: "center", paddingTop: 20 }}>
                  <label style={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      checked={formData.isPinned}
                      onChange={(e) => setFormData({ ...formData, isPinned: e.target.checked })}
                      style={{ marginRight: 8, transform: "scale(1.2)" }}
                    />
                    Pin note to top
                  </label>
                </div>
              </div>

              {/* Content Textarea */}
              <div style={styles.formGroup}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label style={styles.label}>Note Content / Instructions *</label>
                  <span style={{ fontSize: 11, color: "#9ca3af" }}>
                    {formData.content.length} characters
                  </span>
                </div>
                <textarea
                  placeholder="Enter detailed instructions, operational guidelines, SOP checklist, or configuration details..."
                  rows={9}
                  value={formData.content}
                  onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                  style={styles.textarea}
                  required
                />
              </div>

              {/* Form Buttons */}
              <div style={styles.modalFooter}>
                <button
                  type="button"
                  style={{ ...styles.btn, ...styles.btnSecondary }}
                  onClick={() => setShowAddModal(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{ ...styles.btn, ...styles.btnPrimary }}
                  disabled={saving}
                >
                  <FaCheck style={{ marginRight: 6 }} />
                  {saving ? "Saving Note..." : isEditing ? "Update Note" : "Save Note"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* VIEW NOTE (READER MODE) MODAL                                  */}
      {/* ============================================================== */}
      {showViewModal && selectedNote && (
        <div style={styles.modalBackdrop} onClick={() => setShowViewModal(false)}>
          <div style={{ ...styles.modalContent, maxWidth: 760 }} onClick={(e) => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                {selectedNote.isPinned && (
                  <span title="Pinned Note" style={{ color: "#f59e0b", fontSize: 18 }}>
                    <FaThumbtack />
                  </span>
                )}
                <h2 style={styles.modalTitle}>{selectedNote.title}</h2>
              </div>
              <button style={styles.closeBtn} onClick={() => setShowViewModal(false)}>
                <FaTimes />
              </button>
            </div>

            {/* Note Meta Bar */}
            <div style={styles.viewMetaBar}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span
                  style={{
                    ...styles.badge,
                    ...getCategoryStyle(selectedNote.category),
                    border: `1px solid ${getCategoryStyle(selectedNote.category).border}`
                  }}
                >
                  {selectedNote.category}
                </span>

                <span
                  style={{
                    ...styles.badge,
                    ...getPriorityStyle(selectedNote.priority),
                    border: `1px solid ${getPriorityStyle(selectedNote.priority).border}`
                  }}
                >
                  {selectedNote.priority}
                </span>

                {selectedNote.tags && selectedNote.tags.map((t, idx) => (
                  <span key={idx} style={styles.tagPill}>
                    #{t}
                  </span>
                ))}
              </div>

              <div style={{ fontSize: 12, color: "#9ca3af", display: "flex", gap: 14 }}>
                <span>Author: <strong>{selectedNote.createdByName || "Admin"}</strong></span>
                <span>Updated: {selectedNote.updatedAt || selectedNote.createdAt}</span>
              </div>
            </div>

            {/* Note Full Body */}
            <div style={styles.viewBody}>
              <pre style={styles.preContent}>{selectedNote.content}</pre>
            </div>

            {/* View Modal Footer with Actions */}
            <div style={styles.viewFooter}>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  style={{ ...styles.btn, ...styles.btnSecondary }}
                  onClick={() => handleCopyNote(selectedNote)}
                >
                  <FaCopy style={{ marginRight: 6 }} />
                  Copy Note
                </button>

                <button
                  style={{ ...styles.btn, ...styles.btnSecondary }}
                  onClick={() => handlePrintNote(selectedNote)}
                >
                  <FaPrint style={{ marginRight: 6 }} />
                  Print / Export
                </button>
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  style={{ ...styles.btn, ...styles.btnSecondary }}
                  onClick={() => handleOpenEdit(selectedNote)}
                >
                  <FaEdit style={{ marginRight: 6 }} />
                  Edit
                </button>

                <button
                  style={{ ...styles.btn, ...styles.btnPrimary }}
                  onClick={() => setShowViewModal(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* DELETE CONFIRMATION MODAL                                      */}
      {/* ============================================================== */}
      {showDeleteModal && selectedNote && (
        <div style={styles.modalBackdrop} onClick={() => setShowDeleteModal(false)}>
          <div style={{ ...styles.modalContent, maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ textAlign: "center", padding: "16px 8px" }}>
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: "50%",
                  background: "rgba(239, 68, 68, 0.15)",
                  color: "#ef4444",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 24,
                  margin: "0 auto 16px auto"
                }}
              >
                <FaTrashAlt />
              </div>
              <h3 style={{ margin: "0 0 8px 0", color: "#f9fafb" }}>Delete Note</h3>
              <p style={{ color: "#9ca3af", fontSize: 14, margin: "0 0 20px 0" }}>
                Are you sure you want to delete <strong>"{selectedNote.title}"</strong>? This action cannot be undone.
              </p>

              <div style={{ display: "flex", gap: 12, justifyContent: "center" }}>
                <button
                  style={{ ...styles.btn, ...styles.btnSecondary }}
                  onClick={() => setShowDeleteModal(false)}
                >
                  Cancel
                </button>
                <button
                  style={{ ...styles.btn, ...styles.btnDanger }}
                  onClick={handleConfirmDelete}
                >
                  <FaTrashAlt style={{ marginRight: 6 }} />
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ── Styles ──────────────────────────────────────────────────────────────────
const styles = {
  container: {
    padding: "24px 30px",
    backgroundColor: "#0b0f19",
    minHeight: "100vh",
    color: "#e5e7eb",
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
  },
  topHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "16px",
    marginBottom: "24px"
  },
  pageTitle: {
    fontSize: "26px",
    fontWeight: "700",
    color: "#f9fafb",
    margin: "0 0 6px 0",
    display: "flex",
    alignItems: "center"
  },
  pageSubtitle: {
    fontSize: "13px",
    color: "#9ca3af",
    margin: 0
  },
  headerButtons: {
    display: "flex",
    gap: "12px",
    alignItems: "center"
  },
  btn: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "9px 16px",
    borderRadius: "8px",
    fontSize: "13px",
    fontWeight: "600",
    cursor: "pointer",
    border: "none",
    transition: "all 0.2s ease"
  },
  btnPrimary: {
    backgroundColor: "#10b981",
    color: "#ffffff",
    boxShadow: "0 2px 8px rgba(16, 185, 129, 0.3)"
  },
  btnSecondary: {
    backgroundColor: "#1f2937",
    color: "#e5e7eb",
    border: "1px solid #374151"
  },
  btnDanger: {
    backgroundColor: "#ef4444",
    color: "#ffffff",
    boxShadow: "0 2px 8px rgba(239, 68, 68, 0.3)"
  },
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "16px",
    marginBottom: "24px"
  },
  statCard: {
    backgroundColor: "#111827",
    border: "1px solid #1f2937",
    borderRadius: "10px",
    padding: "16px 18px",
    display: "flex",
    alignItems: "center",
    gap: "16px"
  },
  statIconWrapper: {
    width: "46px",
    height: "46px",
    borderRadius: "10px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0
  },
  statValue: {
    fontSize: "22px",
    fontWeight: "700",
    color: "#f9fafb",
    lineHeight: 1.2
  },
  statLabel: {
    fontSize: "12px",
    color: "#9ca3af",
    marginTop: "2px"
  },
  filterBar: {
    backgroundColor: "#111827",
    border: "1px solid #1f2937",
    borderRadius: "10px",
    padding: "14px 18px",
    marginBottom: "24px",
    display: "flex",
    flexWrap: "wrap",
    gap: "14px",
    justifyContent: "space-between",
    alignItems: "center"
  },
  searchWrapper: {
    position: "relative",
    flex: "1 1 280px",
    display: "flex",
    alignItems: "center"
  },
  searchIcon: {
    position: "absolute",
    left: "14px",
    color: "#6b7280",
    pointerEvents: "none"
  },
  searchInput: {
    width: "100%",
    padding: "10px 38px 10px 40px",
    backgroundColor: "#1f2937",
    border: "1px solid #374151",
    color: "#fff",
    borderRadius: "8px",
    fontSize: "13px",
    outline: "none"
  },
  clearSearchBtn: {
    position: "absolute",
    right: "12px",
    background: "transparent",
    border: "none",
    color: "#9ca3af",
    cursor: "pointer",
    fontSize: "13px"
  },
  filterControls: {
    display: "flex",
    gap: "10px",
    alignItems: "center",
    flexWrap: "wrap"
  },
  selectInput: {
    backgroundColor: "#1f2937",
    border: "1px solid #374151",
    color: "#e5e7eb",
    borderRadius: "8px",
    padding: "9px 12px",
    fontSize: "13px",
    outline: "none",
    cursor: "pointer"
  },
  toggleBtn: {
    display: "inline-flex",
    alignItems: "center",
    backgroundColor: "#1f2937",
    border: "1px solid #374151",
    color: "#9ca3af",
    borderRadius: "8px",
    padding: "9px 14px",
    fontSize: "13px",
    fontWeight: "500",
    cursor: "pointer",
    transition: "all 0.2s"
  },
  toggleBtnActive: {
    backgroundColor: "rgba(245, 158, 11, 0.2)",
    borderColor: "#f59e0b",
    color: "#fbbf24"
  },
  viewModeGroup: {
    display: "flex",
    backgroundColor: "#1f2937",
    borderRadius: "8px",
    border: "1px solid #374151",
    overflow: "hidden"
  },
  viewBtn: {
    padding: "8px 12px",
    background: "transparent",
    border: "none",
    color: "#9ca3af",
    cursor: "pointer",
    fontSize: "14px",
    display: "flex",
    alignItems: "center"
  },
  viewBtnActive: {
    background: "#10b981",
    color: "#ffffff"
  },
  notesGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
    gap: "20px"
  },
  noteCard: {
    backgroundColor: "#111827",
    border: "1px solid #1f2937",
    borderRadius: "12px",
    padding: "20px",
    cursor: "pointer",
    display: "flex",
    flexDirection: "column",
    transition: "all 0.2s ease",
    boxShadow: "0 4px 12px rgba(0, 0, 0, 0.25)",
    position: "relative"
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "12px"
  },
  badgeRow: {
    display: "flex",
    gap: "8px",
    alignItems: "center",
    flexWrap: "wrap"
  },
  badge: {
    fontSize: "11px",
    fontWeight: "700",
    padding: "3px 8px",
    borderRadius: "6px",
    textTransform: "uppercase",
    letterSpacing: "0.5px"
  },
  pinBtn: {
    background: "transparent",
    border: "none",
    cursor: "pointer",
    fontSize: "15px",
    padding: "4px 6px",
    display: "flex",
    alignItems: "center",
    transition: "transform 0.15s"
  },
  cardTitle: {
    fontSize: "16px",
    fontWeight: "600",
    color: "#f9fafb",
    margin: "0 0 10px 0",
    lineHeight: 1.3
  },
  cardContent: {
    fontSize: "13px",
    color: "#9ca3af",
    lineHeight: "1.6",
    margin: "0 0 14px 0",
    flex: 1,
    whiteSpace: "pre-wrap",
    wordBreak: "break-word"
  },
  tagsContainer: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    marginBottom: "14px"
  },
  tagPill: {
    fontSize: "11px",
    backgroundColor: "#1f2937",
    color: "#60a5fa",
    border: "1px solid #374151",
    padding: "2px 8px",
    borderRadius: "12px",
    fontWeight: "500"
  },
  cardFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    borderTop: "1px solid #1f2937",
    paddingTop: "12px",
    marginTop: "auto"
  },
  metaInfo: {
    display: "flex",
    gap: "12px",
    fontSize: "11px",
    color: "#6b7280"
  },
  cardActions: {
    display: "flex",
    gap: "4px",
    alignItems: "center"
  },
  iconActionBtn: {
    background: "transparent",
    border: "none",
    color: "#9ca3af",
    cursor: "pointer",
    padding: "6px 8px",
    fontSize: "13px",
    borderRadius: "6px",
    transition: "background 0.2s"
  },
  tableCard: {
    backgroundColor: "#111827",
    border: "1px solid #1f2937",
    borderRadius: "10px",
    overflow: "hidden"
  },
  tableResponsive: {
    overflowX: "auto"
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    textAlign: "left"
  },
  tableHeadRow: {
    backgroundColor: "#1f2937",
    borderBottom: "1px solid #374151"
  },
  th: {
    padding: "12px 16px",
    fontSize: "12px",
    fontWeight: "600",
    color: "#9ca3af",
    textTransform: "uppercase",
    letterSpacing: "0.5px"
  },
  tableRow: {
    borderBottom: "1px solid #1f2937",
    cursor: "pointer",
    transition: "background 0.15s"
  },
  td: {
    padding: "12px 16px",
    fontSize: "13px",
    color: "#e5e7eb"
  },
  centerBox: {
    textAlign: "center",
    padding: "60px 20px"
  },
  emptyBox: {
    textAlign: "center",
    backgroundColor: "#111827",
    border: "1px dashed #374151",
    borderRadius: "12px",
    padding: "50px 20px"
  },
  errorBox: {
    textAlign: "center",
    backgroundColor: "#1f2937",
    border: "1px solid #ef4444",
    borderRadius: "10px",
    padding: "30px",
    color: "#fca5a5"
  },
  spinner: {
    width: "36px",
    height: "36px",
    border: "3px solid #374151",
    borderTopColor: "#10b981",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
    margin: "0 auto"
  },
  modalBackdrop: {
    position: "fixed",
    inset: 0,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    backdropFilter: "blur(3px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2000,
    padding: "16px"
  },
  modalContent: {
    backgroundColor: "#111827",
    border: "1px solid #374151",
    borderRadius: "14px",
    width: "100%",
    maxWidth: "640px",
    maxHeight: "90vh",
    overflowY: "auto",
    boxShadow: "0 20px 40px rgba(0, 0, 0, 0.5)",
    display: "flex",
    flexDirection: "column"
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "18px 24px",
    borderBottom: "1px solid #1f2937"
  },
  modalTitle: {
    fontSize: "18px",
    fontWeight: "700",
    color: "#f9fafb",
    margin: 0,
    display: "flex",
    alignItems: "center"
  },
  closeBtn: {
    background: "transparent",
    border: "none",
    color: "#9ca3af",
    cursor: "pointer",
    fontSize: "16px",
    padding: "4px"
  },
  form: {
    padding: "20px 24px"
  },
  formGroup: {
    marginBottom: "16px"
  },
  formRow: {
    display: "flex",
    gap: "16px",
    marginBottom: "16px"
  },
  label: {
    display: "block",
    fontSize: "12px",
    fontWeight: "600",
    color: "#9ca3af",
    marginBottom: "6px"
  },
  checkboxLabel: {
    display: "flex",
    alignItems: "center",
    fontSize: "13px",
    color: "#e5e7eb",
    cursor: "pointer"
  },
  input: {
    width: "100%",
    backgroundColor: "#1f2937",
    border: "1px solid #374151",
    color: "#fff",
    borderRadius: "8px",
    padding: "10px 14px",
    fontSize: "13px",
    outline: "none",
    boxSizing: "border-box"
  },
  textarea: {
    width: "100%",
    backgroundColor: "#1f2937",
    border: "1px solid #374151",
    color: "#fff",
    borderRadius: "8px",
    padding: "12px 14px",
    fontSize: "13px",
    lineHeight: "1.6",
    outline: "none",
    boxSizing: "border-box",
    resize: "vertical",
    fontFamily: "inherit"
  },
  modalFooter: {
    display: "flex",
    justifyContent: "flex-end",
    gap: "12px",
    paddingTop: "16px",
    borderTop: "1px solid #1f2937"
  },
  viewMetaBar: {
    padding: "14px 24px",
    backgroundColor: "#0d1322",
    borderBottom: "1px solid #1f2937",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "10px"
  },
  viewBody: {
    padding: "24px",
    maxHeight: "55vh",
    overflowY: "auto"
  },
  preContent: {
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    fontSize: "14px",
    lineHeight: "1.7",
    color: "#e5e7eb",
    fontFamily: "inherit",
    margin: 0
  },
  viewFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "16px 24px",
    borderTop: "1px solid #1f2937",
    backgroundColor: "#0d1322"
  }
};

export default AdditionalInfo;
