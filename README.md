<div align="center">

# 🌊 Nadi Health AI

**WhatsApp-first AI Health OS for emerging markets — multimodal lab report analysis, progressive Digital Health Twin onboarding, longitudinal SQLite records, and an interactive React dashboard.**

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![Flask](https://img.shields.io/badge/Flask-3.0%2B-000000?logo=flask&logoColor=white)](https://flask.palletsprojects.com/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![OpenAI](https://img.shields.io/badge/OpenAI-GPT--4o%20%2F%204o--mini-412991?logo=openai&logoColor=white)](https://platform.openai.com/)
[![Twilio WhatsApp](https://img.shields.io/badge/Twilio-WhatsApp-F22F46?logo=twilio&logoColor=white)](https://www.twilio.com/whatsapp)
[![SQLite](https://img.shields.io/badge/SQLite-Longitudinal%20DB-003B57?logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

[Overview](#overview) · [Features](#key-features) · [Architecture](#system-architecture) · [WhatsApp Commands](#whatsapp-commands) · [API Reference](#rest-api-reference) · [Quick Start](#quick-start) · [Security](#security--privacy) · [Project Structure](#project-structure) · [Roadmap](#roadmap)

</div>

---

## Overview

**Nadi Health AI** bridges everyday patient messaging on **WhatsApp** with a persistent **Digital Health Twin** and a dark-themed **React Health Dashboard**. Patients can photograph paper lab reports in WhatsApp, receive plain-language multilingual interpretations in seconds, and build a longitudinal health record that personalizes every future answer—without needing to install a mobile app.

### Key Features

| Feature | Description |
| :--- | :--- |
| **Multimodal Lab Report Extraction** | Send any lab report photo with `/report` on WhatsApp. A single **GPT-4o** vision call returns both a WhatsApp-formatted plain-language explanation and structured JSON (`<<<JSON>>>`) to stay well under Twilio's 15-second webhook timeout. |
| **7-Step Digital Health Twin Onboarding** | Typing `/twin` launches a stateful 7-question onboarding flow (`onboarding.py`) parsed into structured SQLite columns (age, sex, BMI, city, family history, sleep, diet, exercise, smoking, stress, occupation). |
| **Personalized Health Twin Chat** | Answers personal questions in the patient's own language (Hindi / English) using their real lab history, abnormal values, medications, conditions, and Indian dietary/lifestyle context. |
| **Symptom Triage & Red-Flag Detection** | Free-text messages trigger urgency triage (`🔴 EMERGENCY`, `🟠 See a doctor today`, `🟡 Monitor at home`, `🟢 General wellness`) with explicit emergency red-flag escalation. |
| **Longitudinal Health Records** | Persists patients, conversations, structured health profiles, and upload-grouped lab sessions in SQLite (`memory.py`). |
| **Interactive React Web Dashboard** | Served directly by Flask at `/app` with five views: **Dashboard**, **Lab Reports** (grouped by upload session with on-demand AI analysis), **Health Twin Chat & Profile**, **AI Health Summary**, and **Editable Profile**. |

---

## System Architecture

```mermaid
flowchart TD
    WA["Patient on WhatsApp"] <-->|"Messages & Lab Photos"| Twilio["Twilio Messaging Webhook"]
    Twilio -->|"POST /webhook"| Flask["Flask Server (app.py)"]
    Browser["Patient Web Browser"] <-->|"React SPA (/app) & REST (/api/*)"| Flask

    Flask --> Onboarding["Onboarding State Machine (onboarding.py)"]
    Flask --> AI["AI Engine (ai_engine.py + prompts.py)"]
    Flask --> DB["SQLite Store (memory.py -> nadi.db)"]

    AI -->|"GPT-4o Vision (Lab OCR + JSON)"| OpenAI["OpenAI API"]
    AI -->|"GPT-4o-mini (Triage, Twin, Summary)"| OpenAI
    Onboarding -->|"GPT-4o-mini (Structured Parse)"| OpenAI
    Flask -->|"Verified HTTPS Media Download"| TwilioMedia["Twilio Media CDN"]
```

---

## WhatsApp Commands

| Command | Behavior |
| :--- | :--- |
| `/report` + *lab photo* | Downloads the report image from Twilio, extracts all lab values into SQLite, updates profile hints, and replies with a structured breakdown |
| `/twin` | Starts or resumes the 7-question Health Twin onboarding, then answers personalized health questions using your stored profile and labs |
| `/summary` | Displays a concise WhatsApp overview of tracked parameters, BMI, abnormal flags, and normal readings |
| `/help` | Shows the command menu |
| *Any free-text message* | Runs multilingual symptom triage with urgency classification and follow-up questions |

---

## REST API Reference

| Method | Endpoint | Description |
| :---: | :--- | :--- |
| `GET` | `/health` | Service health check (`{"status": "ok", "service": "Nadi Health AI"}`) |
| `POST` | `/webhook` | Twilio WhatsApp incoming webhook handler |
| `GET` | `/api/patient/<phone>` | Merged `patients` + `health_profile` record |
| `PUT` | `/api/patient/<phone>` | Update patient name and health profile fields |
| `GET` | `/api/reports/<phone>` | Lab reports grouped by upload session (`uploaded_at`) |
| `POST` | `/api/chat/<phone>` | Send a message (`{"message": "..."}`) to the Health Twin |
| `POST` | `/api/analyze-report` | Generate concise AI commentary for a lab panel (`report_type`, `params`, `profile`) |
| `GET` | `/api/summary/<phone>` | Generate structured JSON health summary (`overallStatus`, `riskLevel`, `keyFindings`, `immediateActions`, `longTermPlan`, `positives`, `nextCheckup`) |

---

## Quick Start

### Prerequisites

- **Python 3.10+** and **Node.js 18+**
- An **OpenAI API key** with access to `gpt-4o` and `gpt-4o-mini`
- A **Twilio** account with the [WhatsApp Sandbox](https://www.twilio.com/docs/whatsapp/sandbox) enabled
- **ngrok** (or any HTTPS reverse proxy) for exposing `/webhook` to Twilio during local development

### 1. Clone & Install Backend Dependencies

```bash
git clone https://github.com/Sujalk-23/nadi-health-ai.git
cd nadi-health-ai
```

**Windows (PowerShell):**

```powershell
python -m venv nadi_env
.\nadi_env\Scripts\Activate.ps1
pip install -r requirements.txt
```

**macOS / Linux (Bash):**

```bash
python3 -m venv nadi_env
source nadi_env/bin/activate
pip install -r requirements.txt
```

### 2. Configure Environment Variables

Copy the example environment templates and fill in your credentials:

```bash
cp .env.example .env
cp react-app/.env.example react-app/.env
```

*(On Windows PowerShell, use `copy` instead of `cp`.)*

- In `.env`, set `OPENAI_API_KEY`, `TWILIO_ACCOUNT_SID`, and `TWILIO_AUTH_TOKEN`.
- In `react-app/.env`, set `REACT_APP_PATIENT_PHONE` to your WhatsApp identifier (e.g., `whatsapp:+91XXXXXXXXXX`) so the dashboard loads your live SQLite profile instead of fallback mock data.

### 3. Build the React Frontend

```bash
cd react-app
npm install
npm run build
cd ..
```

### 4. Run Locally

**Terminal 1 — Flask API & React Dashboard:**

```bash
python app.py
```

**Terminal 2 — HTTPS Tunnel for Twilio Webhook (optional for dashboard-only testing):**

```bash
ngrok http 5000
```

Configure your Twilio WhatsApp Sandbox webhook URL to:

```text
https://<your-ngrok-domain>/webhook
```

**Terminal 3 — React Dev Server (optional, hot-reload frontend development):**

```bash
cd react-app
npm start
```

### Local URLs

- **React Dashboard:** `http://localhost:5000/app`
- **Health Check:** `http://localhost:5000/health`

---

## Security & Privacy

Because health records contain sensitive personal data, Nadi Health AI includes built-in guardrails:

- **Secrets & Patient DB Excluded from Git:** `.env`, `react-app/.env`, `nadi.db`, `*.sqlite*`, and private keys (`*.key`, `*.pem`) are gitignored; only safe `.env.example` templates are committed.
- **SSRF & Credential Protection:** `download_media()` verifies that incoming `MediaUrl0` targets use `https://` on official Twilio hosts (`api.twilio.com` / `*.twiliocdn.com`) before attaching Basic Auth credentials, and enforces a 10 MB download cap.
- **Twilio Webhook Signature Verification:** Set `VALIDATE_TWILIO_SIGNATURE=true` in `.env` when exposing `/webhook` via ngrok or in production to reject spoofed webhook POST requests.
- **Safe Defaults:** Flask runs with `FLASK_DEBUG=false` by default, CORS is restricted to `CORS_ORIGINS` (localhost by default), and static asset serving uses `werkzeug.security.safe_join`.
- **Production Note:** Before deploying multi-user instances publicly, add authentication/authorization (e.g., OTP or JWT session binding) in front of `/api/*` so patients can only access their own phone record.

> **Medical Disclaimer:** Nadi Health AI is an educational and informational prototype. It does **not** provide medical diagnoses or prescriptions. Always consult a licensed physician for clinical decisions and seek immediate emergency care for urgent symptoms.

---

## Project Structure

```text
nadi-health-ai/
├── app.py                   # Flask app: Twilio /webhook, REST /api/* routes, React static serving
├── ai_engine.py             # OpenAI GPT-4o (vision lab analysis) & GPT-4o-mini (triage, twin, summary)
├── memory.py                # SQLite schema initialization, patient profiles, messages & grouped lab history
├── onboarding.py            # 7-step Health Twin onboarding state machine & structured answer parser
├── prompts.py               # Clinical triage, lab report OCR/JSON extraction & twin system prompts
├── requirements.txt         # Backend Python dependencies
├── .env.example             # Backend environment variable template
├── .gitignore               # Excludes secrets, SQLite databases, virtualenvs & build artifacts
├── LICENSE                  # MIT License
└── react-app/
    ├── .env.example         # Frontend environment template (REACT_APP_PATIENT_PHONE, REACT_APP_API_BASE)
    ├── package.json         # React 18 app configuration (homepage: /app)
    ├── public/index.html    # SPA HTML shell
    └── src/
        ├── index.js         # React entrypoint
        └── App.js           # Dashboard, Lab Reports, Health Twin, Summary & Profile UI
```

---

## Roadmap

- [ ] Add OTP / JWT authentication for `/api/*` patient endpoints
- [ ] Support PDF lab report uploads in addition to JPG/PNG images
- [ ] Add longitudinal biomarker trend charts (e.g., HbA1c, Hemoglobin, Lipid trends over time)
- [ ] Support voice-note symptom triage via Whisper / speech-to-text on WhatsApp
- [ ] Add Docker Compose setup for one-command deployment

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

## Author

**Sujal Karnawat** — [@Sujalk-23](https://github.com/Sujalk-23)
