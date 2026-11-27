from flask import Blueprint, request, jsonify
from flask_jwt_extended import create_access_token
from werkzeug.security import check_password_hash
import json

from app.models.login import db, login
from app.models.employee import Employee
from app.models.usertype import UserType

login_bp = Blueprint('login_bp', __name__)


# ---------- USER REGISTER ----------
@login_bp.route('/register', methods=['POST'])
def register():
    data = request.json
    email = data.get('email')
    username = data.get('username')
    password = data.get('password')

    if not email or not username or not password:
        return jsonify({'error': 'All fields are required'}), 400

    if login.query.filter_by(email=email).first():
        return jsonify({'error': 'Email already exists'}), 409

    new_user = login(
        email=email,
        username=username,
        password=password
    )

    db.session.add(new_user)
    db.session.commit()

    return jsonify({'message': 'User registered successfully'}), 201


# ---------- USER LOGIN ----------
@login_bp.route('/login', methods=['POST'])
def user_login():
    data = request.json
    email = data.get('email')
    password = data.get('password')

    if not email or not password:
        return jsonify({'error': 'Email and password are required'}), 400

    # First check admin login table (plain password)
    admin_user = login.query.filter_by(email=email).first()
    if admin_user and admin_user.password == password:
        access_token = create_access_token(identity=admin_user.id)
        admin_type = UserType.query.filter_by(name='Admin').first()
        permissions = {}
        if admin_type and admin_type.permissions:
            try:
                permissions = json.loads(admin_type.permissions)
            except Exception:
                permissions = {}

        return jsonify({
            'user': {
                'id': admin_user.id,
                'username': admin_user.username,
                'email': admin_user.email,
                'user_type': 'Admin',
                'permissions': permissions
            },
            'access_token': access_token
        }), 200

    # Then check employees table (hashed password)
    employee = Employee.query.filter_by(email=email).first()
    if employee and employee.password_hash and check_password_hash(employee.password_hash, password):
        access_token = create_access_token(identity=employee.id)

        user_type_data = UserType.query.filter_by(name=employee.user_type).first()
        permissions = {}
        if user_type_data and user_type_data.permissions:
            try:
                permissions = json.loads(user_type_data.permissions)
            except Exception:
                permissions = {}

        return jsonify({
            'user': {
                'id': employee.id,
                'employee_id': employee.employee_id,
                'full_name': employee.full_name,
                'email': employee.email,
                'user_type': employee.user_type,
                'permissions': permissions,
                'current_company': employee.current_company
            },
            'access_token': access_token
        }), 200

    # Both checks failed
    return jsonify({'error': 'Invalid credentials'}), 401