# app/routes/additional_info_routes.py
from flask import Blueprint, request, jsonify
from app import db
from app.models.additional_info import AdditionalInfoNote
from sqlalchemy import or_, desc, asc
import traceback

additional_info_bp = Blueprint("additional_info_bp", __name__)

DEFAULT_CATEGORIES = [
    "Software Guide",
    "SOP & Procedures",
    "Credentials & Config",
    "Troubleshooting",
    "Policies & Compliance",
    "General"
]

SEEDED_TITLES_TO_CLEAN = [
    "Bairava Medicals POS - Quick Operations Guide",
    "Thermal Receipt Printer & Barcode Scanner Setup",
    "Daily Pharmacy Opening & Closing SOP",
    "GST Tax Slabs & HSN Drug Categories",
    "Common Troubleshooting & Support Escalation"
]


# ------------------ GET ALL NOTES ------------------
@additional_info_bp.route("/additional-info/notes", methods=["GET"])
@additional_info_bp.route("/additional-info", methods=["GET"])
@additional_info_bp.route("/additional-info/", methods=["GET"])
@additional_info_bp.route("/additional_info/notes", methods=["GET"])
@additional_info_bp.route("/additional_info", methods=["GET"])
@additional_info_bp.route("/additionalinfo/notes", methods=["GET"])
@additional_info_bp.route("/additionalinfo", methods=["GET"])
@additional_info_bp.route("/notes", methods=["GET"])
@additional_info_bp.route("/notes/", methods=["GET"])
def get_notes():
    """Retrieve all software notes with filtering and search options."""
    try:
        # Clean up any previously seeded default notes if present
        try:
            prev_seeded = AdditionalInfoNote.query.filter(AdditionalInfoNote.title.in_(SEEDED_TITLES_TO_CLEAN)).all()
            if prev_seeded:
                for ps in prev_seeded:
                    db.session.delete(ps)
                db.session.commit()
        except Exception:
            db.session.rollback()

        search = request.args.get("search", "").strip()
        category = request.args.get("category", "").strip()
        priority = request.args.get("priority", "").strip()
        pinned = request.args.get("pinned", "").strip().lower()

        query = AdditionalInfoNote.query

        # Search filter
        if search:
            search_pattern = f"%{search}%"
            query = query.filter(
                or_(
                    AdditionalInfoNote.title.ilike(search_pattern),
                    AdditionalInfoNote.content.ilike(search_pattern),
                    AdditionalInfoNote.tags.ilike(search_pattern),
                    AdditionalInfoNote.created_by_name.ilike(search_pattern)
                )
            )

        # Category filter
        if category and category.lower() != "all":
            query = query.filter(AdditionalInfoNote.category == category)

        # Priority filter
        if priority and priority.lower() != "all":
            query = query.filter(AdditionalInfoNote.priority == priority)

        # Pinned filter
        if pinned in ["true", "1"]:
            query = query.filter(AdditionalInfoNote.is_pinned == True)

        # Sort: pinned notes first, then updated_at descending
        notes = query.order_by(
            desc(AdditionalInfoNote.is_pinned),
            desc(AdditionalInfoNote.updated_at)
        ).all()

        return jsonify({
            "success": True,
            "total": len(notes),
            "notes": [n.to_dict() for n in notes]
        }), 200

    except Exception as e:
        print(f"Error fetching notes: {str(e)}")
        print(traceback.format_exc())
        return jsonify({"success": False, "error": str(e)}), 500


# ------------------ GET SINGLE NOTE ------------------
@additional_info_bp.route("/additional-info/notes/<int:note_id>", methods=["GET"])
@additional_info_bp.route("/additional-info/<int:note_id>", methods=["GET"])
@additional_info_bp.route("/additional_info/notes/<int:note_id>", methods=["GET"])
@additional_info_bp.route("/additional_info/<int:note_id>", methods=["GET"])
@additional_info_bp.route("/notes/<int:note_id>", methods=["GET"])
def get_note(note_id):
    """Fetch details of a single note."""
    try:
        note = AdditionalInfoNote.query.get(note_id)
        if not note:
            return jsonify({"success": False, "error": "Note not found"}), 404
        return jsonify({"success": True, "note": note.to_dict()}), 200
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


# ------------------ CREATE NOTE ------------------
@additional_info_bp.route("/additional-info/notes", methods=["POST"])
@additional_info_bp.route("/additional-info", methods=["POST"])
@additional_info_bp.route("/additional_info/notes", methods=["POST"])
@additional_info_bp.route("/additional_info", methods=["POST"])
@additional_info_bp.route("/notes", methods=["POST"])
def create_note():
    """Create a new software note / additional info item."""
    try:
        data = request.get_json() or {}
        title = data.get("title", "").strip()
        content = data.get("content", "").strip()

        if not title:
            return jsonify({"success": False, "error": "Title is required"}), 400
        if not content:
            return jsonify({"success": False, "error": "Content is required"}), 400

        category = data.get("category", "General").strip() or "General"
        priority = data.get("priority", "Normal").strip() or "Normal"
        is_pinned = bool(data.get("isPinned", False))
        tags = data.get("tags", "")
        if isinstance(tags, list):
            tags = ", ".join([str(t).strip() for t in tags if str(t).strip()])

        created_by_name = data.get("createdByName", "Admin").strip() or "Admin"
        created_by = data.get("createdBy")

        new_note = AdditionalInfoNote(
            title=title,
            category=category,
            content=content,
            priority=priority,
            is_pinned=is_pinned,
            tags=tags,
            created_by=created_by,
            created_by_name=created_by_name,
            updated_by_name=created_by_name
        )

        db.session.add(new_note)
        db.session.commit()

        return jsonify({
            "success": True,
            "message": "Note created successfully",
            "note": new_note.to_dict()
        }), 201

    except Exception as e:
        db.session.rollback()
        print(f"Error creating note: {str(e)}")
        print(traceback.format_exc())
        return jsonify({"success": False, "error": str(e)}), 500


# ------------------ UPDATE NOTE ------------------
@additional_info_bp.route("/additional-info/notes/<int:note_id>", methods=["PUT"])
@additional_info_bp.route("/additional-info/<int:note_id>", methods=["PUT"])
@additional_info_bp.route("/additional_info/notes/<int:note_id>", methods=["PUT"])
@additional_info_bp.route("/additional_info/<int:note_id>", methods=["PUT"])
@additional_info_bp.route("/notes/<int:note_id>", methods=["PUT"])
def update_note(note_id):
    """Update an existing note."""
    try:
        note = AdditionalInfoNote.query.get(note_id)
        if not note:
            return jsonify({"success": False, "error": "Note not found"}), 404

        data = request.get_json() or {}

        if "title" in data:
            title = data.get("title", "").strip()
            if not title:
                return jsonify({"success": False, "error": "Title cannot be empty"}), 400
            note.title = title

        if "content" in data:
            content = data.get("content", "").strip()
            if not content:
                return jsonify({"success": False, "error": "Content cannot be empty"}), 400
            note.content = content

        if "category" in data:
            note.category = data.get("category", "General").strip() or "General"

        if "priority" in data:
            note.priority = data.get("priority", "Normal").strip() or "Normal"

        if "isPinned" in data:
            note.is_pinned = bool(data.get("isPinned"))

        if "tags" in data:
            tags = data.get("tags", "")
            if isinstance(tags, list):
                tags = ", ".join([str(t).strip() for t in tags if str(t).strip()])
            note.tags = tags

        if "updatedByName" in data:
            note.updated_by_name = data.get("updatedByName", "Admin")

        db.session.commit()

        return jsonify({
            "success": True,
            "message": "Note updated successfully",
            "note": note.to_dict()
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"Error updating note: {str(e)}")
        print(traceback.format_exc())
        return jsonify({"success": False, "error": str(e)}), 500


# ------------------ DELETE NOTE ------------------
@additional_info_bp.route("/additional-info/notes/<int:note_id>", methods=["DELETE"])
@additional_info_bp.route("/additional-info/<int:note_id>", methods=["DELETE"])
@additional_info_bp.route("/additional_info/notes/<int:note_id>", methods=["DELETE"])
@additional_info_bp.route("/additional_info/<int:note_id>", methods=["DELETE"])
@additional_info_bp.route("/notes/<int:note_id>", methods=["DELETE"])
def delete_note(note_id):
    """Delete a note."""
    try:
        note = AdditionalInfoNote.query.get(note_id)
        if not note:
            return jsonify({"success": False, "error": "Note not found"}), 404

        db.session.delete(note)
        db.session.commit()

        return jsonify({
            "success": True,
            "message": f"Note '{note.title}' deleted successfully"
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "error": str(e)}), 500


# ------------------ TOGGLE PIN ------------------
@additional_info_bp.route("/additional-info/notes/<int:note_id>/pin", methods=["PATCH"])
@additional_info_bp.route("/additional-info/<int:note_id>/pin", methods=["PATCH"])
@additional_info_bp.route("/additional_info/notes/<int:note_id>/pin", methods=["PATCH"])
@additional_info_bp.route("/notes/<int:note_id>/pin", methods=["PATCH"])
def toggle_pin(note_id):
    """Toggle the pinned state of a note."""
    try:
        note = AdditionalInfoNote.query.get(note_id)
        if not note:
            return jsonify({"success": False, "error": "Note not found"}), 404

        note.is_pinned = not note.is_pinned
        db.session.commit()

        return jsonify({
            "success": True,
            "message": f"Note {'pinned to top' if note.is_pinned else 'unpinned'}",
            "isPinned": note.is_pinned,
            "note": note.to_dict()
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({"success": False, "error": str(e)}), 500


# ------------------ GET CATEGORIES AND STATS ------------------
@additional_info_bp.route("/additional-info/categories", methods=["GET"])
@additional_info_bp.route("/additional_info/categories", methods=["GET"])
@additional_info_bp.route("/notes/categories", methods=["GET"])
def get_categories():
    """Get category list with counts and overall stats."""
    try:
        notes = AdditionalInfoNote.query.all()
        total_notes = len(notes)
        pinned_count = sum(1 for n in notes if n.is_pinned)

        # Count by category
        cat_counts = {}
        for cat in DEFAULT_CATEGORIES:
            cat_counts[cat] = 0

        for n in notes:
            cat_counts[n.category] = cat_counts.get(n.category, 0) + 1

        categories_summary = [
            {"category": k, "count": v} for k, v in cat_counts.items()
        ]

        # Count by priority
        priority_counts = {
            "Urgent": sum(1 for n in notes if n.priority == "Urgent"),
            "High": sum(1 for n in notes if n.priority == "High"),
            "Normal": sum(1 for n in notes if n.priority == "Normal"),
            "Low": sum(1 for n in notes if n.priority == "Low")
        }

        return jsonify({
            "success": True,
            "totalNotes": total_notes,
            "pinnedNotes": pinned_count,
            "categories": categories_summary,
            "priorityCounts": priority_counts
        }), 200

    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500

