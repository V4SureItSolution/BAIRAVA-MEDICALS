from app import db
from typing import Any, TYPE_CHECKING


class login(db.Model):
    if TYPE_CHECKING:
        def __init__(self, **kwargs: Any) -> None: ...

    id = db.Column(db.Integer, primary_key=True)
    email = db.Column(db.String(100), unique=True, nullable=False)
    username = db.Column(db.String(100), nullable=False)
    password = db.Column(db.String(255), nullable=False)  # Increase column size

    def __repr__(self):
        return f"<login {self.email}>"