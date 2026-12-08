# app/routes/storage_routes.py
from flask import Blueprint, request, jsonify, send_from_directory, current_app
from app.models.storage import StorageFile
from app import db
from datetime import datetime
import traceback
import os
import uuid
import mimetypes

storage_bp = Blueprint("storage_bp", __name__)

# Allowed extensions
ALLOWED_EXTENSIONS = {
    # Documents
    'pdf', 'doc', 'docx', 'txt', 'rtf', 'odt',
    # Spreadsheets
    'xls', 'xlsx', 'csv', 'ods',
    # Images
    'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico',
    # Presentations
    'ppt', 'pptx', 'odp',
    # Archives
    'zip', 'rar', '7z', 'tar', 'gz',
    # Others
    'json', 'xml', 'sql'
}

MAX_FILE_SIZE = 50 * 1024 * 1024  # 50 MB


def get_upload_folder():
    """Get or create the upload folder"""
    upload_folder = os.path.join(current_app.root_path, '..', 'uploads', 'storage')
    os.makedirs(upload_folder, exist_ok=True)
    return os.path.abspath(upload_folder)


def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


def get_file_category(extension, mime_type):
    """Categorize file based on extension"""
    ext = extension.lower().lstrip('.')
    if ext in {'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'}:
        return 'image'
    elif ext in {'pdf'}:
        return 'pdf'
    elif ext in {'xls', 'xlsx', 'csv', 'ods'}:
        return 'spreadsheet'
    elif ext in {'doc', 'docx', 'txt', 'rtf', 'odt'}:
        return 'document'
    elif ext in {'ppt', 'pptx', 'odp'}:
        return 'presentation'
    elif ext in {'zip', 'rar', '7z', 'tar', 'gz'}:
        return 'archive'
    return 'other'


# ------------------ UPLOAD FILE ------------------
@storage_bp.route("/storage/upload", methods=["POST"])
def upload_file():
    """Upload a file to storage"""
    try:
        if 'file' not in request.files:
            return jsonify({"error": "No file provided"}), 400

        file = request.files['file']

        if not file or file.filename == '':
            return jsonify({"error": "No file selected"}), 400

        if not allowed_file(file.filename):
            return jsonify({
                "error": f"File type not allowed. Allowed types: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
            }), 400

        # Check file size
        file.seek(0, 2)
        file_size = file.tell()
        file.seek(0)

        if file_size > MAX_FILE_SIZE:
            return jsonify({"error": f"File too large. Maximum size is 50 MB"}), 400

        original_filename = file.filename
        extension = original_filename.rsplit('.', 1)[1].lower() if '.' in original_filename else ''

        # Generate unique stored filename
        stored_filename = f"{uuid.uuid4().hex}.{extension}" if extension else uuid.uuid4().hex

        # Get upload folder and save
        upload_folder = get_upload_folder()
        file_path = os.path.join(upload_folder, stored_filename)
        file.save(file_path)

        # Get mime type
        mime_type, _ = mimetypes.guess_type(original_filename)
        if not mime_type:
            mime_type = 'application/octet-stream'

        category = get_file_category(extension, mime_type)

        # Get optional metadata from form
        description = request.form.get('description', '')
        tags = request.form.get('tags', '')

        # Get user from request (optional)
        uploaded_by = request.form.get('uploadedBy')
        uploaded_by_name = request.form.get('uploadedByName', 'System')

        # Save to database
        storage_file = StorageFile(
            original_filename=original_filename,
            stored_filename=stored_filename,
            file_path=file_path,
            file_size=file_size,
            mime_type=mime_type,
            file_extension=f".{extension}" if extension else '',
            category=category,
            description=description,
            tags=tags,
            uploaded_by=int(uploaded_by) if uploaded_by and uploaded_by.isdigit() else None,
            uploaded_by_name=uploaded_by_name
        )

        db.session.add(storage_file)
        db.session.commit()

        return jsonify({
            "success": True,
            "message": f"File '{original_filename}' uploaded successfully",
            "file": storage_file.to_dict()
        }), 201

    except Exception as e:
        db.session.rollback()
        print(f"Upload error: {str(e)}")
        print(traceback.format_exc())
        return jsonify({"error": str(e)}), 400


# ------------------ GET ALL FILES ------------------
@storage_bp.route("/storage/files", methods=["GET"])
def get_files():
    """Get all uploaded files with optional filters"""
    try:
        # Filters
        search = request.args.get('search', '').strip()
        category = request.args.get('category', '')
        page = request.args.get('page', 1, type=int)
        per_page = request.args.get('per_page', 20, type=int)

        query = StorageFile.query

        if search:
            query = query.filter(
                db.or_(
                    StorageFile.original_filename.ilike(f'%{search}%'),
                    StorageFile.description.ilike(f'%{search}%'),
                    StorageFile.tags.ilike(f'%{search}%'),
                    StorageFile.uploaded_by_name.ilike(f'%{search}%')
                )
            )

        if category and category != 'all':
            query = query.filter(StorageFile.category == category)

        query = query.order_by(StorageFile.created_at.desc())
        pagination = query.paginate(page=page, per_page=per_page, error_out=False)

        # Summary stats
        total_files = StorageFile.query.count()
        total_size = db.session.query(db.func.sum(StorageFile.file_size)).scalar() or 0

        return jsonify({
            "success": True,
            "files": [f.to_dict() for f in pagination.items],
            "total": pagination.total,
            "pages": pagination.pages,
            "currentPage": page,
            "perPage": per_page,
            "stats": {
                "totalFiles": total_files,
                "totalSize": total_size,
                "totalSizeDisplay": _format_size(total_size)
            }
        }), 200

    except Exception as e:
        print(f"Get files error: {str(e)}")
        print(traceback.format_exc())
        return jsonify({"error": "Failed to fetch files"}), 400


# ------------------ GET SINGLE FILE ------------------
@storage_bp.route("/storage/files/<int:file_id>", methods=["GET"])
def get_file(file_id):
    """Get file metadata by ID"""
    try:
        storage_file = StorageFile.query.get_or_404(file_id)
        return jsonify(storage_file.to_dict()), 200
    except Exception as e:
        return jsonify({"error": "File not found"}), 404


# ------------------ DOWNLOAD FILE ------------------
@storage_bp.route("/storage/files/<int:file_id>/download", methods=["GET"])
def download_file(file_id):
    """Download a file by ID"""
    try:
        storage_file = StorageFile.query.get_or_404(file_id)

        # Use the stored absolute path directly
        file_path = storage_file.file_path

        if not os.path.exists(file_path):
            # Fallback: try recomputing from upload folder + stored filename
            upload_folder = get_upload_folder()
            file_path = os.path.join(upload_folder, storage_file.stored_filename)

        if not os.path.exists(file_path):
            return jsonify({"error": "File not found on disk"}), 404

        directory = os.path.dirname(file_path)
        filename   = os.path.basename(file_path)

        return send_from_directory(
            directory,
            filename,
            as_attachment=True,
            download_name=storage_file.original_filename
        )

    except Exception as e:
        print(f"Download error: {str(e)}")
        print(traceback.format_exc())
        return jsonify({"error": "File not found or could not be served"}), 404


# ------------------ DELETE FILE ------------------
@storage_bp.route("/storage/files/<int:file_id>", methods=["DELETE"])
def delete_file(file_id):
    """Delete a file by ID"""
    try:
        storage_file = StorageFile.query.get_or_404(file_id)
        original_name = storage_file.original_filename

        # Try stored path first, then fallback
        file_path = storage_file.file_path
        if not os.path.exists(file_path):
            upload_folder = get_upload_folder()
            file_path = os.path.join(upload_folder, storage_file.stored_filename)

        if os.path.exists(file_path):
            os.remove(file_path)

        db.session.delete(storage_file)
        db.session.commit()

        return jsonify({
            "success": True,
            "message": f"File '{original_name}' deleted successfully"
        }), 200

    except Exception as e:
        db.session.rollback()
        print(f"Delete error: {str(e)}")
        return jsonify({"error": str(e)}), 400


# ------------------ UPDATE FILE METADATA ------------------
@storage_bp.route("/storage/files/<int:file_id>", methods=["PUT"])
def update_file_metadata(file_id):
    """Update file description and tags"""
    try:
        storage_file = StorageFile.query.get_or_404(file_id)
        data = request.get_json()

        if 'description' in data:
            storage_file.description = data['description']
        if 'tags' in data:
            storage_file.tags = data['tags']

        db.session.commit()

        return jsonify({
            "success": True,
            "message": "File updated successfully",
            "file": storage_file.to_dict()
        }), 200

    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400


# ------------------ STORAGE STATISTICS ------------------
@storage_bp.route("/storage/stats", methods=["GET"])
def get_storage_stats():
    """Get storage usage statistics"""
    try:
        total_files = StorageFile.query.count()
        total_size = db.session.query(db.func.sum(StorageFile.file_size)).scalar() or 0

        # Files by category
        category_stats = db.session.query(
            StorageFile.category,
            db.func.count(StorageFile.id).label('count'),
            db.func.sum(StorageFile.file_size).label('size')
        ).group_by(StorageFile.category).all()

        # Recent uploads (last 5)
        recent = StorageFile.query.order_by(StorageFile.created_at.desc()).limit(5).all()

        return jsonify({
            "success": True,
            "totalFiles": total_files,
            "totalSize": total_size,
            "totalSizeDisplay": _format_size(total_size),
            "byCategory": [{
                "category": c[0] or 'other',
                "count": c[1],
                "size": c[2] or 0,
                "sizeDisplay": _format_size(c[2] or 0)
            } for c in category_stats],
            "recentFiles": [f.to_dict() for f in recent]
        }), 200

    except Exception as e:
        print(f"Stats error: {str(e)}")
        return jsonify({"error": "Failed to fetch stats"}), 400


def _format_size(size_bytes):
    """Format bytes to human-readable"""
    if size_bytes < 1024:
        return f"{size_bytes} B"
    elif size_bytes < 1024 ** 2:
        return f"{size_bytes / 1024:.1f} KB"
    elif size_bytes < 1024 ** 3:
        return f"{size_bytes / (1024 ** 2):.1f} MB"
    return f"{size_bytes / (1024 ** 3):.1f} GB"