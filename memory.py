import sqlite3
import json
import os
from datetime import datetime

DB_PATH = os.environ.get("NADI_DB_PATH", "nadi.db")


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = _get_conn()
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS patients (
            id                INTEGER PRIMARY KEY AUTOINCREMENT,
            phone             TEXT    UNIQUE NOT NULL,
            name              TEXT,
            age               INTEGER,
            conditions        TEXT,
            medications       TEXT,
            allergies         TEXT,
            last_symptom_flag TEXT,
            twin_stage        INTEGER DEFAULT -1,
            created_at        TEXT    DEFAULT (datetime('now')),
            updated_at        TEXT    DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS messages (
            id         INTEGER PRIMARY KEY AUTOINCREMENT,
            phone      TEXT    NOT NULL,
            role       TEXT    NOT NULL CHECK(role IN ('user','assistant')),
            content    TEXT    NOT NULL,
            created_at TEXT    DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS health_profile (
            phone           TEXT PRIMARY KEY,
            age             INTEGER,
            sex             TEXT,
            height_cm       REAL,
            weight_kg       REAL,
            blood_group     TEXT,
            city            TEXT,
            conditions      TEXT DEFAULT '[]',
            medications     TEXT DEFAULT '[]',
            allergies       TEXT DEFAULT '[]',
            family_history  TEXT DEFAULT '{}',
            sleep_hours     REAL,
            diet_type       TEXT,
            exercise_freq   TEXT,
            smoking         INTEGER DEFAULT 0,
            alcohol_freq    TEXT,
            stress_level    INTEGER,
            occupation_type TEXT,
            updated_at      TEXT DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS lab_results (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            phone           TEXT    NOT NULL,
            test_type       TEXT,
            parameter       TEXT    NOT NULL,
            value           TEXT    NOT NULL,
            unit            TEXT,
            reference_range TEXT,
            status          TEXT,
            report_date     TEXT,
            uploaded_at     TEXT,
            created_at      TEXT    DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_messages_phone ON messages(phone);
        CREATE INDEX IF NOT EXISTS idx_lab_phone      ON lab_results(phone);
        CREATE INDEX IF NOT EXISTS idx_lab_parameter  ON lab_results(parameter);
    """)
    conn.commit()

    # ← FIXED: migrate existing nadi.db that was created without uploaded_at column
    # Safe no-op if column already exists
    try:
        conn.execute("ALTER TABLE lab_results ADD COLUMN uploaded_at TEXT")
        conn.commit()
    except Exception:
        pass

    conn.close()


def get_or_create_patient(phone: str) -> dict:
    conn = _get_conn()
    row = conn.execute("SELECT * FROM patients WHERE phone = ?", (phone,)).fetchone()
    if row is None:
        conn.execute("INSERT INTO patients (phone) VALUES (?)", (phone,))
        conn.commit()
        row = conn.execute("SELECT * FROM patients WHERE phone = ?", (phone,)).fetchone()
    patient = dict(row)
    conn.close()
    return patient


def save_message(phone: str, role: str, content: str):
    conn = _get_conn()
    conn.execute(
        "INSERT INTO messages (phone, role, content) VALUES (?, ?, ?)",
        (phone, role, content),
    )
    conn.commit()
    conn.close()


def get_conversation_history(phone: str, limit: int = 10) -> list[dict]:
    conn = _get_conn()
    rows = conn.execute(
        """SELECT role, content, created_at FROM messages
           WHERE phone = ? ORDER BY created_at DESC LIMIT ?""",
        (phone, limit),
    ).fetchall()
    conn.close()
    return [dict(r) for r in reversed(rows)]


def update_patient(phone: str, **kwargs):
    allowed = {"name", "age", "conditions", "medications", "allergies",
               "last_symptom_flag", "twin_stage"}
    updates = {k: v for k, v in kwargs.items() if k in allowed}
    if not updates:
        return
    set_clause = ", ".join(f"{k} = ?" for k in updates)
    values = list(updates.values()) + [datetime.utcnow().isoformat(), phone]
    conn = _get_conn()
    conn.execute(
        f"UPDATE patients SET {set_clause}, updated_at = ? WHERE phone = ?", values
    )
    conn.commit()
    conn.close()


def get_health_profile(phone: str) -> dict:
    conn = _get_conn()
    row = conn.execute(
        "SELECT * FROM health_profile WHERE phone = ?", (phone,)
    ).fetchone()
    conn.close()
    if not row:
        return {}
    profile = dict(row)
    for field in ("conditions", "medications", "allergies"):
        try:
            profile[field] = json.loads(profile[field] or "[]")
        except Exception:
            profile[field] = []
    try:
        profile["family_history"] = json.loads(profile["family_history"] or "{}")
    except Exception:
        profile["family_history"] = {}
    return profile


def upsert_health_profile(phone: str, data: dict):
    conn = _get_conn()
    existing = conn.execute(
        "SELECT * FROM health_profile WHERE phone = ?", (phone,)
    ).fetchone()
    if existing is None:
        conn.execute("INSERT INTO health_profile (phone) VALUES (?)", (phone,))
        existing = conn.execute(
            "SELECT * FROM health_profile WHERE phone = ?", (phone,)
        ).fetchone()
    existing = dict(existing)

    for list_field in ("conditions", "medications", "allergies"):
        if list_field in data and isinstance(data[list_field], list):
            try:
                current = json.loads(existing.get(list_field) or "[]")
            except Exception:
                current = []
            data[list_field] = json.dumps(list(set(current + data[list_field])))

    if "family_history" in data and isinstance(data["family_history"], dict):
        try:
            current = json.loads(existing.get("family_history") or "{}")
        except Exception:
            current = {}
        current.update(data["family_history"])
        data["family_history"] = json.dumps(current)

    allowed = {
        "age", "sex", "height_cm", "weight_kg", "blood_group", "city",
        "conditions", "medications", "allergies", "family_history",
        "sleep_hours", "diet_type", "exercise_freq", "smoking",
        "alcohol_freq", "stress_level", "occupation_type"
    }
    updates = {k: v for k, v in data.items() if k in allowed}
    if not updates:
        conn.close()
        return
    set_clause = ", ".join(f"{k} = ?" for k in updates)
    values = list(updates.values()) + [datetime.utcnow().isoformat(), phone]
    conn.execute(
        f"UPDATE health_profile SET {set_clause}, updated_at = ? WHERE phone = ?",
        values,
    )
    conn.commit()
    conn.close()


# ← FIXED: added uploaded_at parameter — one timestamp per WhatsApp /report upload
# so all rows in a single upload share the same uploaded_at and group correctly
def save_lab_results(phone: str, results: list[dict], uploaded_at: str = None):
    if not results:
        return
    ts = uploaded_at or datetime.utcnow().isoformat()
    conn = _get_conn()
    for r in results:
        conn.execute(
            """INSERT INTO lab_results
               (phone, test_type, parameter, value, unit, reference_range, status, report_date, uploaded_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                phone,
                r.get("test_type", "Unknown"),
                r.get("parameter", ""),
                r.get("value", ""),
                r.get("unit", ""),
                r.get("reference_range", ""),
                r.get("status", "normal"),
                r.get("report_date", datetime.utcnow().strftime("%Y-%m-%d")),
                ts,
            ),
        )
    conn.commit()
    conn.close()


def get_lab_history(phone: str, limit: int = 100) -> list[dict]:
    conn = _get_conn()
    rows = conn.execute(
        """SELECT * FROM lab_results WHERE phone = ?
           ORDER BY report_date DESC, created_at DESC LIMIT ?""",
        (phone, limit),
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_full_twin_context(phone: str) -> dict:
    profile  = get_health_profile(phone)
    lab_rows = get_lab_history(phone)
    labs = {}
    for row in lab_rows:
        param = row["parameter"]
        if param not in labs:
            labs[param] = row
    return {
        "profile":      profile,
        "lab_summary":  list(labs.values()),
        "total_reports": len(lab_rows),
    }



def get_patient_full_profile(phone):
    """Returns merged patients + health_profile dict for the React app."""
    conn = _get_conn()
    row = conn.execute("SELECT * FROM patients WHERE phone = ?", (phone,)).fetchone()
    if not row:
        conn.close()
        return None
    patient = dict(row)
    hp_row = conn.execute(
        "SELECT * FROM health_profile WHERE phone = ?", (phone,)
    ).fetchone()
    if hp_row:
        patient.update(dict(hp_row))
    conn.close()
    return patient


def get_lab_reports_grouped(phone):
    conn = _get_conn()
    c = conn.cursor()
    c.execute("""
        SELECT rowid, test_type, parameter, value, unit,
               reference_range, status, report_date,
               COALESCE(uploaded_at, created_at, report_date) as session_key
        FROM lab_results WHERE phone = ?
        ORDER BY session_key DESC, rowid ASC
    """, (phone,))
    rows = c.fetchall()
    conn.close()

    from collections import defaultdict
    groups = defaultdict(lambda: defaultdict(list))
    for rowid, test_type, parameter, value, unit, ref_range, status, report_date, session_key in rows:
        groups[session_key][test_type].append({
            "name": parameter, "value": value, "unit": unit,
            "range": ref_range, "status": status
        })

    reports = []
    session_num = len(groups)
    for session_key in sorted(groups.keys(), reverse=True):
        for test_type, params in groups[session_key].items():
            abnormal = [p for p in params if p["status"] in ("high", "low", "critical", "borderline")]
            reports.append({
                "id": f"{session_key}_{test_type}_{session_num}".replace(" ", "_"),
                "type": test_type,
                "date": session_key[:10],
                "uploaded_at": session_key,
                "status": f"{len(abnormal)} Abnormal" if abnormal else "Normal",
                "params": params
            })
        session_num -= 1
    return reports



def get_recent_messages(phone, limit=10):
    """Returns last N messages as list of {role, content} dicts."""
    conn = _get_conn()
    rows = conn.execute(
        "SELECT role, content FROM messages WHERE phone = ? ORDER BY id DESC LIMIT ?",
        (phone, limit),
    ).fetchall()
    conn.close()
    return [{"role": r["role"], "content": r["content"]} for r in reversed(rows)]


init_db()
