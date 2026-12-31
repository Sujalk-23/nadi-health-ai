import os
import base64
from urllib.parse import urlparse
import requests
from flask import Flask, request, jsonify, redirect, send_from_directory
from flask_cors import CORS
from twilio.request_validator import RequestValidator
from twilio.twiml.messaging_response import MessagingResponse
from werkzeug.security import safe_join
from dotenv import load_dotenv

load_dotenv()

from ai_engine import process_text_message, analyze_lab_report, chat_with_twin
from memory import (
    get_or_create_patient, save_message, get_conversation_history,
    save_lab_results, upsert_health_profile,
)
from onboarding import handle_onboarding, is_in_onboarding

app = Flask(__name__)

_raw_origins = os.environ.get(
    "CORS_ORIGINS",
    "http://localhost:3000,http://localhost:5000,http://127.0.0.1:5000",
)
ALLOWED_ORIGINS = [o.strip() for o in _raw_origins.split(",") if o.strip()]
CORS(app, resources={r"/api/*": {"origins": ALLOWED_ORIGINS}})

TWILIO_ACCOUNT_SID = os.environ.get("TWILIO_ACCOUNT_SID")
TWILIO_AUTH_TOKEN  = os.environ.get("TWILIO_AUTH_TOKEN")
VALIDATE_TWILIO_SIGNATURE = (
    os.environ.get("VALIDATE_TWILIO_SIGNATURE", "false").lower() == "true"
)
MAX_MEDIA_BYTES = 10 * 1024 * 1024  # 10 MB

REACT_BUILD = os.path.join(os.path.dirname(os.path.abspath(__file__)), "react-app", "build")


def _is_trusted_twilio_url(url: str) -> bool:
    """Only send Twilio Basic Auth credentials to official Twilio HTTPS hosts."""
    try:
        parsed = urlparse(url)
    except ValueError:
        return False
    host = (parsed.hostname or "").lower()
    return parsed.scheme == "https" and (
        host == "api.twilio.com" or host.endswith(".twiliocdn.com")
    )


def _is_valid_twilio_request() -> bool:
    """Verify X-Twilio-Signature when VALIDATE_TWILIO_SIGNATURE=true."""
    if not VALIDATE_TWILIO_SIGNATURE:
        return True
    if not TWILIO_AUTH_TOKEN:
        return False
    signature = request.headers.get("X-Twilio-Signature", "")
    proto = request.headers.get("X-Forwarded-Proto", request.scheme)
    host = request.headers.get("X-Forwarded-Host", request.host)
    url = f"{proto}://{host}{request.full_path.rstrip('?')}"
    validator = RequestValidator(TWILIO_AUTH_TOKEN)
    return validator.validate(url, request.form.to_dict(), signature)


def download_media(media_url: str) -> tuple[bytes, str]:
    if not _is_trusted_twilio_url(media_url):
        raise ValueError("Refusing to download media from untrusted URL.")
    resp = requests.get(
        media_url,
        auth=(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN),
        timeout=15,
    )
    resp.raise_for_status()
    if len(resp.content) > MAX_MEDIA_BYTES:
        raise ValueError("Uploaded media exceeds maximum allowed size (10 MB).")
    return resp.content, resp.headers.get("Content-Type", "image/jpeg")


# ─────────────────────────────────────────────
# WHATSAPP WEBHOOK
# ─────────────────────────────────────────────

@app.route("/webhook", methods=["POST"])
def webhook():
    if not _is_valid_twilio_request():
        return jsonify({"error": "Invalid Twilio signature"}), 403

    body      = request.values.get("Body", "").strip()
    from_num  = request.values.get("From", "")
    num_media = int(request.values.get("NumMedia", 0))
    cmd       = body.lower().split()[0] if body else ""

    resp = MessagingResponse()
    msg  = resp.message()

    patient = get_or_create_patient(from_num)
    history = get_conversation_history(from_num, limit=10)

    try:
        reply = _route(body, cmd, from_num, num_media, patient, history)
    except Exception as e:
        print(f"[ERROR] {e}")
        import traceback; traceback.print_exc()
        reply = (
            "I ran into a technical issue. Please try again in a moment.\n"
            "For urgent symptoms, contact a doctor directly."
        )

    save_message(from_num, "assistant", reply)
    msg.body(reply)
    return str(resp)


def _route(body, cmd, phone, num_media, patient, history) -> str:

    # ── /report — lab report analysis ────────────────────────────────────────
    if cmd == "/report" or (num_media > 0 and cmd != "/twin"):
        if num_media == 0:
            save_message(phone, "user", body)
            return (
                "📋 *Lab Report Analysis*\n\n"
                "Please send your lab report photo with the /report command.\n"
                "Example: type /report and attach the photo in the same message.\n\n"
                "Make sure the numbers and test names are clearly visible."
            )

        media_url  = request.values.get("MediaUrl0", "")
        media_type = request.values.get("MediaContentType0", "image/jpeg")
        save_message(phone, "user", "[Sent lab report image]")

        if "image" not in media_type:
            return "Please send an image file (JPG or PNG) of your lab report."

        image_bytes, content_type = download_media(media_url)
        image_b64 = base64.b64encode(image_bytes).decode("utf-8")

        human_reply, lab_results, profile_updates = analyze_lab_report(
            image_b64, content_type, patient, history
        )

        if lab_results:
            from datetime import datetime, timezone
            uploaded_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
            save_lab_results(phone, lab_results, uploaded_at=uploaded_at)
            print(f"[DB] Saved {len(lab_results)} lab values for {phone} at {uploaded_at}")

        if profile_updates:
            upsert_health_profile(phone, profile_updates)
            print(f"[DB] Updated profile for {phone}: {list(profile_updates.keys())}")

        saved_count = len(lab_results)
        footer = (
            f"\n\n_📊 {saved_count} values saved to your health profile. "
            f"Type /twin to ask what these results mean for your body._"
            if saved_count > 0 else ""
        )
        return human_reply + footer

    # ── /summary — saved lab values overview ─────────────────────────────────
    elif cmd == "/summary":
        save_message(phone, "user", body)
        return get_lab_summary_reply(phone)

    # ── /twin — digital twin chat ─────────────────────────────────────────────
    elif cmd == "/twin" or is_in_onboarding(patient):
        user_msg = body[len("/twin"):].strip() if cmd == "/twin" else body
        save_message(phone, "user", body)

        stage = patient.get("twin_stage", -1)

        if stage < 99:
            reply, complete = handle_onboarding(phone, body, patient)
            return reply

        if not user_msg:
            return (
                "🧬 *Your Health Twin is ready.*\n\n"
                "Ask me anything about your body. Examples:\n"
                "• _/twin Why do I feel tired even after 8 hours of sleep?_\n"
                "• _/twin Is my cholesterol level dangerous?_\n"
                "• _/twin How does chai affect my blood sugar?_\n"
                "• _/twin What should I eat given my lab results?_"
            )

        return chat_with_twin(user_msg, phone, history)

    # ── /help command ─────────────────────────────────────────────────────────
    elif cmd == "/help":
        save_message(phone, "user", body)
        return (
            "🩺 *Nadi Health AI*\n\n"
            "*Commands:*\n"
            "• /twin — Chat with your personal AI Health Twin\n"
            "• /report [attach photo] — Analyse a lab report\n"
            "• /summary — View all your saved lab values\n"
            "• /help — Show this menu\n\n"
            "*Or just describe your symptoms and I'll help you.*"
        )

    # ── Default — symptom triage ──────────────────────────────────────────────
    else:
        save_message(phone, "user", body)
        return process_text_message(body, patient, history)


def get_lab_summary_reply(phone: str) -> str:
    from memory import get_lab_history, get_health_profile
    labs    = get_lab_history(phone, limit=200)
    profile = get_health_profile(phone)

    if not labs:
        return (
            "📋 *No lab reports saved yet.*\n\n"
            "Send a lab report photo with /report and I'll analyse "
            "and save all values automatically."
        )

    seen = {}
    for row in labs:
        p = row["parameter"]
        if p not in seen:
            seen[p] = row

    abnormal = [r for r in seen.values() if r["status"] in ("high", "low", "borderline")]
    normal   = [r for r in seen.values() if r["status"] == "normal"]

    lines = ["📊 *Your Health Summary*\n"]

    if profile.get("age"):
        bmi_str = ""
        if profile.get("height_cm") and profile.get("weight_kg"):
            bmi = round(profile["weight_kg"] / ((profile["height_cm"] / 100) ** 2), 1)
            bmi_str = f" | BMI: {bmi}"
        lines.append(
            f"Age: {profile['age']} | {profile.get('sex', '').title()}{bmi_str}"
        )

    lines.append(f"Total parameters tracked: {len(seen)}\n")

    if abnormal:
        lines.append("⚠️ *Values needing attention:*")
        for r in abnormal:
            emoji = "🔴" if r["status"] == "high" else "🔵" if r["status"] == "low" else "⚠️"
            lines.append(
                f"{emoji} {r['parameter']}: {r['value']} {r.get('unit', '')} "
                f"(normal: {r.get('reference_range', '')})"
            )
    else:
        lines.append("✅ *All tracked values are within normal range.*")

    if normal:
        normal_str = ", ".join(
            f"{r['parameter']} {r['value']}" for r in normal[:8]
        )
        lines.append(
            f"\n✅ *Normal ({len(normal)}):* {normal_str}"
            + ("..." if len(normal) > 8 else "")
        )

    lines.append("\n_Type /twin to ask what these mean for your body._")
    return "\n".join(lines)


# ─────────────────────────────────────────────
# HEALTH CHECK
# ─────────────────────────────────────────────

@app.route("/health", methods=["GET"])
def health():
    return {"status": "ok", "service": "Nadi Health AI"}, 200


# ─────────────────────────────────────────────
# REACT APP API ROUTES
# ─────────────────────────────────────────────

@app.route("/api/patient/<phone>", methods=["GET"])
def api_get_patient(phone):
    from memory import get_patient_full_profile
    data = get_patient_full_profile(phone)
    if not data:
        return jsonify({"error": "Patient not found"}), 404
    return jsonify(data)


@app.route("/api/patient/<phone>", methods=["PUT"])
def api_update_patient(phone):
    import sqlite3 as _sqlite3
    body = request.get_json(silent=True) or {}

    # name lives in patients table, not health_profile — save it separately
    name = body.get("name")
    if isinstance(name, str) and name.strip():
        db_path = os.environ.get("NADI_DB_PATH", "nadi.db")
        conn = _sqlite3.connect(db_path)
        conn.execute("UPDATE patients SET name = ? WHERE phone = ?", (name.strip(), phone))
        conn.commit()
        conn.close()

    # everything else goes to health_profile
    upsert_health_profile(phone, body)
    return jsonify({"status": "updated"})


@app.route("/api/reports/<phone>", methods=["GET"])
def api_get_reports(phone):
    from memory import get_lab_reports_grouped
    reports = get_lab_reports_grouped(phone)
    return jsonify(reports)


@app.route("/api/chat/<phone>", methods=["POST"])
def api_chat(phone):
    from memory import get_patient_full_profile, get_recent_messages
    from ai_engine import get_twin_response
    body = request.get_json(silent=True) or {}
    user_message = body.get("message", "")
    if not user_message:
        return jsonify({"error": "No message"}), 400
    profile = get_patient_full_profile(phone)
    history = get_recent_messages(phone, limit=10)
    save_message(phone, "user", user_message)
    response = get_twin_response(user_message, profile, history)
    save_message(phone, "assistant", response)
    return jsonify({"reply": response})


@app.route("/api/analyze-report", methods=["POST"])
def api_analyze_report():
    from ai_engine import analyze_lab_report_text
    body = request.get_json(silent=True) or {}
    result = analyze_lab_report_text(
        body.get("report_type"),
        body.get("params"),
        body.get("profile")
    )
    return jsonify({"analysis": result})


@app.route("/api/summary/<phone>", methods=["GET"])
def api_health_summary(phone):
    from memory import get_patient_full_profile, get_lab_reports_grouped
    from ai_engine import generate_health_summary
    profile = get_patient_full_profile(phone)
    reports = get_lab_reports_grouped(phone)
    summary = generate_health_summary(profile, reports)
    return jsonify(summary)


# ─────────────────────────────────────────────
# REACT APP STATIC SERVING
# ─────────────────────────────────────────────

@app.route("/")
def root():
    return redirect("/app")

@app.route("/app", defaults={"path": ""})
@app.route("/app/<path:path>")
def serve_react(path):
    safe_path = safe_join(REACT_BUILD, path) if path else None
    if safe_path and os.path.isfile(safe_path):
        return send_from_directory(REACT_BUILD, path)
    return send_from_directory(REACT_BUILD, "index.html")


# ─────────────────────────────────────────────
# ENTRY POINT — ALWAYS LAST
# ─────────────────────────────────────────────

if __name__ == "__main__":
    debug_mode = os.environ.get("FLASK_DEBUG", "false").lower() == "true"
    port = int(os.environ.get("PORT", 5000))
    app.run(debug=debug_mode, port=port)
