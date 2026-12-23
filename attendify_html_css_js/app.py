import os
import secrets
import sqlite3
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from flask import Flask, Response, jsonify, redirect, render_template_string, request, send_from_directory, session
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.security import check_password_hash, generate_password_hash
import qrcode
import qrcode.image.svg

ROOT = Path(__file__).resolve().parent
DATABASE = ROOT / "attendify.db"
INSTANCE = ROOT / "instance"
INSTANCE.mkdir(exist_ok=True)

app = Flask(__name__)
app.wsgi_app = ProxyFix(app.wsgi_app, x_proto=1, x_host=1)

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
        admin_email = os.environ.get("ADMIN_EMAIL", "").strip().lower()
        admin_password = os.environ.get("ADMIN_PASSWORD", "")
        if account_count == 0 and admin_email and admin_password:
            connection.execute(
                "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
                ("Sivapriya", admin_email, generate_password_hash(admin_password)),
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
    if filename.endswith(".py"):
        return "Not found", 404
    public_files = {"login.html", "css/styles.css", "js/login.js"}
    protected = filename in {"index.html"} or filename.startswith("js/") or filename.startswith("css/")
    if protected and filename not in public_files and not current_user():
        return redirect("/login.html")
    return send_from_directory(ROOT, filename)

@app.post("/api/signup")
def signup():
    if os.environ.get("ALLOW_SIGNUP") != "1":
        return jsonify(error="New account creation is closed."), 403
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

# ---------- Class QR: students scan, staff see the count ----------
QR_SECONDS = 120
IST = timezone(timedelta(hours=5, minutes=30))

def today():
    return datetime.now(IST).strftime("%Y-%m-%d")

def class_db():
    db = get_db()
    db.execute("CREATE TABLE IF NOT EXISTS students (roll TEXT PRIMARY KEY, name TEXT NOT NULL)")
    db.execute("CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, token TEXT UNIQUE, subject TEXT, day TEXT, expires REAL)")
    db.execute("CREATE TABLE IF NOT EXISTS marks (session_id INTEGER, roll TEXT, device TEXT, UNIQUE(session_id, roll), UNIQUE(session_id, device))")
    return db

@app.get("/class-qr.html")
def class_qr_page():
    if not current_user():
        return redirect("/login.html")
    return send_from_directory(ROOT, "class-qr.html")

@app.post("/api/students")
def save_students():
    if not current_user():
        return jsonify(error="Not authenticated"), 401
    rows = []
    for item in (request.get_json(silent=True) or {}).get("students", []):
        roll = str(item.get("roll", "")).strip().upper()
        name = str(item.get("name", "")).strip()
        if roll and name:
            rows.append((roll, name))
    with class_db() as db:
        db.executemany("INSERT OR REPLACE INTO students (roll, name) VALUES (?, ?)", rows)
    return jsonify(saved=len(rows))

@app.post("/api/class-session")
def new_session():
    if not current_user():
        return jsonify(error="Not authenticated"), 401
    data = request.get_json(silent=True) or {}
    subject = str(data.get("subject", "")).strip() or "Class"
    token = secrets.token_urlsafe(12)
    with class_db() as db:
        db.execute("INSERT INTO sessions (token, subject, day, expires) VALUES (?, ?, ?, ?)",
                   (token, subject, today(), time.time() + QR_SECONDS))
    url = request.url_root + "scan/" + token
    svg = qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage).to_string(encoding="unicode")
    return jsonify(svg=svg, url=url, seconds=QR_SECONDS)

@app.get("/api/class-status")
def class_status():
    if not current_user():
        return jsonify(error="Not authenticated"), 401
    with class_db() as db:
        current = db.execute("SELECT * FROM sessions WHERE day = ? ORDER BY id DESC LIMIT 1", (today(),)).fetchone()
        if not current:
            return jsonify(active=False, present=[], absent=[])
        rows = db.execute("SELECT s.roll, s.name, m.roll IS NOT NULL AS here FROM students s "
                          "LEFT JOIN marks m ON m.roll = s.roll AND m.session_id = ? ORDER BY s.roll",
                          (current["id"],)).fetchall()
    return jsonify(active=True, subject=current["subject"],
                   present=[{"roll": r["roll"], "name": r["name"]} for r in rows if r["here"]],
                   absent=[{"roll": r["roll"], "name": r["name"]} for r in rows if not r["here"]])

SCAN_PAGE = """<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Attendify</title>
<body style="font-family:sans-serif;max-width:360px;margin:40px auto;padding:0 16px;text-align:center">
<h2 style="color:#4666e5">Attendify</h2><p>{{ message }}</p>
{% if form %}<form method="post">
<input name="roll" placeholder="Roll number" required style="width:100%;padding:14px;font-size:18px;box-sizing:border-box">
<button style="width:100%;padding:14px;margin-top:12px;font-size:18px;background:#4666e5;color:#fff;border:0;border-radius:8px">Mark present</button>
</form>{% endif %}</body>"""

@app.route("/scan/<token>", methods=["GET", "POST"])
def scan(token):
    def page(message, form=False):
        return render_template_string(SCAN_PAGE, message=message, form=form)
    with class_db() as db:
        current = db.execute("SELECT * FROM sessions WHERE token = ?", (token,)).fetchone()
        if not current or time.time() > current["expires"]:
            return page("QR expired. Ask your staff for a new QR.")
        saved = session.get("roll")
        if request.method == "GET" and not saved:
            return page(current["subject"] + ": first time only, enter your roll number", True)
        roll = saved or request.form.get("roll", "").strip().upper()
        student = db.execute("SELECT name FROM students WHERE roll = ?", (roll,)).fetchone()
        if not student:
            return page("Roll number not found. Check and try again.", True)
        device = session.get("device") or secrets.token_hex(16)
        session["device"] = device
        session.permanent = True
        try:
            db.execute("INSERT INTO marks VALUES (?, ?, ?)", (current["id"], roll, device))
        except sqlite3.IntegrityError:
            return page("Already marked: this phone or roll number was used for this class.")
        session["roll"] = roll
    return page("Attendance marked for " + student["name"])

if __name__ == "__main__":
    init_db()
    app.run(debug=True, host="127.0.0.1", port=5000)
