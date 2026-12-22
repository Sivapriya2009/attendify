import os
import secrets
import sqlite3
from pathlib import Path

from flask import Flask, Response, jsonify, redirect, request, send_from_directory, session
from werkzeug.security import check_password_hash, generate_password_hash
import qrcode
import qrcode.image.svg

ROOT = Path(__file__).resolve().parent
DATABASE = ROOT / "attendify.db"
INSTANCE = ROOT / "instance"
INSTANCE.mkdir(exist_ok=True)

app = Flask(__name__)

def get_secret_key():
    configured = os.environ.get("ATTENDIFY_SECRET_KEY")
    if configured:
        return configured
    secret_file = INSTANCE / "secret.key"
    if secret_file.exists():
        return secret_file.read_text(encoding="utf-8").strip()
    secret = secrets.token_hex(32)
    secret_file.write_text(secret, encoding="utf-8")
    try:
        secret_file.chmod(0o600)
    except OSError:
        pass
    return secret

app.secret_key = get_secret_key()
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
)

def get_db():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection

def init_db():
    with get_db() as connection:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """)
        account_count = connection.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if account_count == 0:
            connection.execute(
                "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
                (
                    "Sivapriya",
                    "sivapriya@example.com",
                    generate_password_hash("sivapriya"),
                ),
            )

def current_user():
    user_id = session.get("user_id")
    if not user_id:
        return None
    with get_db() as connection:
        return connection.execute(
            "SELECT id, name, email FROM users WHERE id = ?", (user_id,)
        ).fetchone()

@app.before_request
def initialize_database():
    if not hasattr(app, "_database_initialized"):
        init_db()
        app._database_initialized = True

@app.route("/")
def dashboard():
    return send_from_directory(ROOT, "index.html") if current_user() else redirect("/login.html")

@app.route("/login.html")
def login_page():
    return redirect("/") if current_user() else send_from_directory(ROOT, "login.html")

@app.route("/<path:filename>")
def static_files(filename):
    if ".." in filename or not (filename in ("index.html", "login.html") or filename.startswith(("css/", "js/"))):
        return "Not found", 404
    public_files = {"login.html", "css/styles.css", "js/login.js"}
    protected = filename in {"index.html"} or filename.startswith("js/") or filename.startswith("css/")
    if protected and filename not in public_files and not current_user():
        return redirect("/login.html")
    return send_from_directory(ROOT, filename)

@app.post("/api/signup")
def signup():
    data = request.get_json(silent=True) or request.form
    name = str(data.get("name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    if len(name) < 2:
        return jsonify(error="Enter your full name."), 400
    if "@" not in email or "." not in email:
        return jsonify(error="Enter a valid email address."), 400
    if len(password) < 8:
        return jsonify(error="Password must be at least 8 characters."), 400

    with get_db() as connection:
        existing = connection.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            return jsonify(error="An account already exists for that email."), 409
        cursor = connection.execute(
            "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
            (name, email, generate_password_hash(password)),
        )
        user_id = cursor.lastrowid
    session.clear()
    session["user_id"] = user_id
    return jsonify(name=name, email=email, role="teacher")

@app.post("/api/login")
def login():
    data = request.get_json(silent=True) or request.form
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    with get_db() as connection:
        user = connection.execute(
            "SELECT id, name, email, password_hash FROM users WHERE email = ?", (email,)
        ).fetchone()
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify(error="The email or password is incorrect."), 401
    session.clear()
    session["user_id"] = user["id"]
    return jsonify(name=user["name"], email=user["email"], role="teacher")

@app.post("/api/logout")
def logout():
    session.clear()
    return jsonify(ok=True)

@app.get("/api/me")
def me():
    user = current_user()
    if not user:
        return jsonify(error="Not authenticated"), 401
    return jsonify(id=user["id"], name=user["name"], email=user["email"], role="teacher")

@app.get("/api/student-qr/<path:roll>")
def student_qr(roll):
    if not current_user():
        return jsonify(error="Not authenticated"), 401
    roll = roll.strip()
    if not roll or len(roll) > 30 or any(ord(char) < 32 for char in roll):
        return jsonify(error="Invalid student roll number."), 400
    qr = qrcode.make(roll, image_factory=qrcode.image.svg.SvgPathImage, box_size=8, border=4)
    image = qr.to_string(encoding="unicode")
    response = Response(image, mimetype="image/svg+xml")
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response

if __name__ == "__main__":
    init_db()
    app.run(debug=True, host="127.0.0.1", port=5000)
