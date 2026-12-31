import os
import json
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()

from prompts import (
    SYMPTOM_TRIAGE_SYSTEM,
    LAB_REPORT_SYSTEM,
    LAB_EXTRACT_SYSTEM,
    TWIN_SYSTEM,
)

client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY"))
TEXT_MODEL   = "gpt-4o-mini"
VISION_MODEL = "gpt-4o"


def _build_history(history: list[dict]) -> list[dict]:
    return [
        {"role": r["role"], "content": r["content"]}
        for r in history
        if r["role"] in ("user", "assistant")
    ]


def process_text_message(incoming_msg: str, patient: dict, history: list[dict]) -> str:
    patient_ctx   = _patient_context(patient)
    system_prompt = SYMPTOM_TRIAGE_SYSTEM + patient_ctx

    messages = [{"role": "system", "content": system_prompt}]
    messages += _build_history(history)
    messages.append({"role": "user", "content": incoming_msg})

    response = client.chat.completions.create(
        model=TEXT_MODEL, max_tokens=600, messages=messages
    )
    return response.choices[0].message.content


def analyze_lab_report(
    image_b64: str, media_type: str, patient: dict, history: list[dict]
) -> tuple[str, list[dict], dict]:
    """
    Analyze lab report image in ONE GPT-4o call (fixes Twilio 15s timeout).
    Returns: (human_readable_reply, structured_lab_results, extracted_profile_data)
    """
    if media_type not in ("image/jpeg", "image/png", "image/gif", "image/webp"):
        media_type = "image/jpeg"

    image_url   = f"data:{media_type};base64,{image_b64}"
    patient_ctx = _patient_context(patient)

    # Single combined prompt — returns human text + JSON block in one response
    combined_system = LAB_REPORT_SYSTEM + patient_ctx + "\n\n" + LAB_EXTRACT_SYSTEM

    combined_user = (
        "Do two things with this lab report:\n"
        "1. Write the full WhatsApp-formatted analysis for the patient "
        "(use the Lab Report format from your instructions).\n"
        "2. Then on a new line write exactly: <<<JSON>>>\n"
        "3. Then write the structured JSON extraction.\n\n"
        "Format:\n"
        "[human readable analysis]\n"
        "<<<JSON>>>\n"
        "[raw JSON object]"
    )

    response = client.chat.completions.create(
        model=VISION_MODEL,
        max_tokens=2000,
        messages=[
            {"role": "system", "content": combined_system},
            {
                "role": "user",
                "content": [
                    {"type": "image_url", "image_url": {"url": image_url, "detail": "high"}},
                    {"type": "text", "text": combined_user},
                ],
            },
        ],
    )

    raw_output = response.choices[0].message.content

    # Split on the separator
    if "<<<JSON>>>" in raw_output:
        parts      = raw_output.split("<<<JSON>>>", 1)
        human_reply = parts[0].strip()
        json_part   = parts[1].strip()
    else:
        # Separator missing — return full text, skip structured extraction
        human_reply = raw_output.strip()
        json_part   = ""

    # Parse structured data
    structured_results = []
    profile_updates    = {}

    if json_part:
        try:
            json_part = json_part.replace("```json", "").replace("```", "").strip()
            extracted = json.loads(json_part)

            test_type   = extracted.get("test_type", "Unknown")
            report_date = extracted.get("report_date") or ""

            for p in extracted.get("parameters", []):
                p["test_type"]   = test_type
                p["report_date"] = report_date
                structured_results.append(p)

            if extracted.get("blood_group"):
                profile_updates["blood_group"] = extracted["blood_group"]
            if extracted.get("detected_conditions"):
                profile_updates["conditions"] = extracted["detected_conditions"]
            if extracted.get("detected_medications"):
                profile_updates["medications"] = extracted["detected_medications"]

        except Exception as e:
            print(f"[LAB EXTRACT ERROR] {e}")

    return human_reply, structured_results, profile_updates


def chat_with_twin(message: str, phone: str, history: list[dict]) -> str:
    """
    Chat with the personal health twin using full profile + lab history.
    """
    from memory import get_full_twin_context

    ctx     = get_full_twin_context(phone)
    profile = ctx["profile"]
    labs    = ctx["lab_summary"]

    # Build profile text
    profile_lines = []
    if profile.get("age"):
        profile_lines.append(f"Age: {profile['age']}, Sex: {profile.get('sex','unknown')}")
    if profile.get("height_cm") and profile.get("weight_kg"):
        bmi = round(profile["weight_kg"] / ((profile["height_cm"] / 100) ** 2), 1)
        profile_lines.append(
            f"Height: {profile['height_cm']} cm, Weight: {profile['weight_kg']} kg, BMI: {bmi}"
        )
    if profile.get("city"):
        profile_lines.append(f"City: {profile['city']}")
    if profile.get("blood_group"):
        profile_lines.append(f"Blood group: {profile['blood_group']}")
    if profile.get("conditions"):
        conds = profile["conditions"] if isinstance(profile["conditions"], list) \
            else [profile["conditions"]]
        profile_lines.append(f"Conditions: {', '.join(conds)}")
    if profile.get("medications"):
        meds = profile["medications"] if isinstance(profile["medications"], list) \
            else [profile["medications"]]
        profile_lines.append(f"Medications: {', '.join(meds)}")
    if profile.get("allergies"):
        allgs = profile["allergies"] if isinstance(profile["allergies"], list) \
            else [profile["allergies"]]
        profile_lines.append(f"Allergies: {', '.join(allgs)}")
    if profile.get("family_history"):
        fh = profile["family_history"]
        if isinstance(fh, dict):
            fh_str = ", ".join(f"{k}: {v}" for k, v in fh.items() if v)
        else:
            fh_str = str(fh)
        profile_lines.append(f"Family history: {fh_str}")
    if profile.get("sleep_hours"):
        profile_lines.append(f"Sleep: {profile['sleep_hours']} hours/night")
    if profile.get("diet_type"):
        profile_lines.append(f"Diet: {profile['diet_type']}")
    if profile.get("exercise_freq"):
        profile_lines.append(f"Exercise: {profile['exercise_freq']}")
    if profile.get("smoking"):
        profile_lines.append("Smoker: yes")
    if profile.get("stress_level"):
        profile_lines.append(f"Stress level: {profile['stress_level']}/10")
    if profile.get("occupation_type"):
        profile_lines.append(f"Occupation: {profile['occupation_type']}")

    profile_text = "\n".join(profile_lines) if profile_lines \
        else "Profile incomplete — basic twin mode active."

    # Build lab text
    if labs:
        abnormal = [l for l in labs if l.get("status") in ("low", "high", "borderline")]
        normal   = [l for l in labs if l.get("status") == "normal"]
        lab_lines = []
        if abnormal:
            lab_lines.append("ABNORMAL VALUES:")
            for l in abnormal:
                lab_lines.append(
                    f"  • {l['parameter']}: {l['value']} {l.get('unit','')} "
                    f"[{l.get('status','').upper()}] (normal: {l.get('reference_range','')})"
                )
        if normal:
            lab_lines.append(f"Normal values ({len(normal)} parameters): "
                             + ", ".join(f"{l['parameter']} {l['value']}" for l in normal[:10]))
        lab_text = "\n".join(lab_lines)
    else:
        lab_text = "No lab reports uploaded yet."

    name = profile.get("name") or "there"

    system_prompt = TWIN_SYSTEM.format(
        name=name,
        profile_text=profile_text,
        lab_text=lab_text,
    )

    messages = [{"role": "system", "content": system_prompt}]
    messages += _build_history(history[-8:])
    messages.append({"role": "user", "content": message})

    response = client.chat.completions.create(
        model=TEXT_MODEL, max_tokens=700, messages=messages
    )
    return response.choices[0].message.content


def _patient_context(patient: dict) -> str:
    if not patient:
        return ""
    lines = ["\n\n--- PATIENT CONTEXT ---"]
    if patient.get("age"):
        lines.append(f"Age: {patient['age']}")
    if patient.get("conditions"):
        lines.append(f"Known conditions: {patient['conditions']}")
    if patient.get("medications"):
        lines.append(f"Medications: {patient['medications']}")
    if patient.get("allergies"):
        lines.append(f"Allergies: {patient['allergies']}")
    if patient.get("last_symptom_flag"):
        lines.append(f"Last flagged symptom: {patient['last_symptom_flag']}")
    lines.append("--- END CONTEXT ---")
    return "\n".join(lines)

# ─────────────────────────────────────────────
# REACT APP AI FUNCTIONS
# ─────────────────────────────────────────────

def analyze_lab_report_text(report_type, params, profile):
    """Text-based report analysis for the React app (not WhatsApp image version)."""
    param_text = "\n".join(
        f"{p['name']}: {p['value']} {p.get('unit','')} "
        f"(Range: {p.get('range','?')}) — {p.get('status','?')}"
        for p in (params or [])
    )
    patient_context = (
        f"{profile.get('age','?')}y {profile.get('sex','')}, "
        f"{profile.get('city','')}, "
        f"conditions: {profile.get('conditions','none')}, "
        f"meds: {profile.get('medications','none')}"
    ) if profile else "unknown patient"

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": (
                "You are Nadi — an AI health assistant for Indian patients. "
                "Be empathetic and clinically accurate. Use Indian dietary and "
                "lifestyle context. Give analysis in 3-4 concise sentences."
            )},
            {"role": "user", "content": f"Analyze {report_type}:\n{param_text}\n\nPatient: {patient_context}"}
        ],
        max_tokens=300
    )
    return response.choices[0].message.content


def generate_health_summary(profile, reports):
    """Generates structured JSON health summary for the React Summary screen."""
    report_text = "\n".join(
        f"{r['type']} ({r['date']}): " +
        ", ".join(
            f"{p['name']} {p['value']} {p.get('unit','')} [{p.get('status','')}]"
            for p in r.get('params', [])
        )
        for r in (reports or [])
    ) or "No lab reports on file."

    patient_context = (
        f"{profile.get('age','?')}y {profile.get('sex','?')}, "
        f"{profile.get('city','?')}, "
        f"conditions: {profile.get('conditions','none')}, "
        f"meds: {profile.get('medications','none')}, "
        f"diet: {profile.get('diet_type','?')}, "
        f"exercise: {profile.get('exercise_freq','?')}/week, "
        f"sleep: {profile.get('sleep_hours','?')}h, "
        f"stress: {profile.get('stress_level','?')}"
    ) if profile else "unknown patient"

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=[
            {"role": "system", "content": (
                "You are Nadi health AI. Return ONLY valid JSON, "
                "no markdown, no backticks, no explanation."
            )},
            {"role": "user", "content": (
                f"Generate health summary for: {patient_context}\n"
                f"Lab results: {report_text}\n"
                'Return JSON with exactly these keys: '
                '{"overallStatus":"...","riskLevel":"low|moderate|high",'
                '"keyFindings":["...","..."],"immediateActions":["...","..."],'
                '"longTermPlan":["...","..."],"positives":["...","..."],"nextCheckup":"..."}'
            )}
        ],
        max_tokens=600
    )
    text = response.choices[0].message.content.strip()
    try:
        return json.loads(text)
    except Exception:
        return {
            "overallStatus": "Summary could not be generated. Try again.",
            "riskLevel": "unknown",
            "keyFindings": [], "immediateActions": [],
            "longTermPlan": [], "positives": [],
            "nextCheckup": "4 weeks"
        }


def get_twin_response(user_message, profile, history):
    """Chat response for React Health Twin screen."""
    if profile:
        system_prompt = (
            f"You are Nadi — a personal AI health twin for {profile.get('name', 'the patient')}, "
            f"a {profile.get('age','?')}y {profile.get('sex','')} "
            f"from {profile.get('city','India')}. "
            f"Conditions: {profile.get('conditions','none')}. "
            f"Medications: {profile.get('medications','none')}. "
            f"Diet: {profile.get('diet_type','?')}. "
            f"Exercise: {profile.get('exercise_freq','?')}/week. "
            "Be warm, empathetic, speak like a trusted Indian doctor. "
            "Keep replies to 2-4 sentences. 1-2 emojis max. "
            "Never say you are an AI. Use Indian food and lifestyle context."
        )
    else:
        system_prompt = "You are Nadi, a warm and knowledgeable Indian health assistant."

    messages = [{"role": "system", "content": system_prompt}]
    for h in (history or []):
        role = h.get("role", "user")
        if role in ("user", "assistant"):
            messages.append({"role": role, "content": h.get("content", "")})
    messages.append({"role": "user", "content": user_message})

    response = client.chat.completions.create(
        model="gpt-4o-mini",
        messages=messages,
        max_tokens=300
    )
    return response.choices[0].message.content