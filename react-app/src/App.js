import { useState, useRef, useEffect } from "react";

// ─── API CONFIG ──────────────────────────────────────────
const API_BASE = process.env.REACT_APP_API_BASE || "";  // empty = same host (Flask serves both React + API)
const PHONE = process.env.REACT_APP_PATIENT_PHONE || "whatsapp:+919876543210";  // set in react-app/.env

const api = {
  getPatient: () =>
    fetch(`${API_BASE}/api/patient/${encodeURIComponent(PHONE)}`).then(r => r.json()),
  updatePatient: (data) =>
    fetch(`${API_BASE}/api/patient/${encodeURIComponent(PHONE)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).then(r => r.json()),
  getReports: () =>
    fetch(`${API_BASE}/api/reports/${encodeURIComponent(PHONE)}`).then(r => r.json()),
  chat: (msg) =>
    fetch(`${API_BASE}/api/chat/${encodeURIComponent(PHONE)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: msg }),
    }).then(r => r.json()),
  analyzeReport: (report_type, params, profile) =>
    fetch(`${API_BASE}/api/analyze-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ report_type, params, profile }),
    }).then(r => r.json()),
  getSummary: () =>
    fetch(`${API_BASE}/api/summary/${encodeURIComponent(PHONE)}`).then(r => r.json()),
};
// ─────────────────────────────────────────────────────────

const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Crimson+Pro:ital,wght@0,300;0,400;0,600;1,300;1,400&family=DM+Sans:wght@300;400;500;600&family=DM+Mono:wght@400;500&display=swap');

  * { margin: 0; padding: 0; box-sizing: border-box; }

  :root {
    --bg: #080D1A;
    --surface: #0E1525;
    --surface2: #141D30;
    --border: rgba(0,212,170,0.12);
    --border2: rgba(255,255,255,0.06);
    --teal: #00D4AA;
    --teal-dim: rgba(0,212,170,0.15);
    --teal-glow: rgba(0,212,170,0.35);
    --amber: #F59E0B;
    --amber-dim: rgba(245,158,11,0.15);
    --rose: #F87171;
    --rose-dim: rgba(248,113,113,0.12);
    --text: #E8EEFF;
    --text-dim: #8B96B0;
    --text-muted: #4B5563;
    --font-display: 'Crimson Pro', Georgia, serif;
    --font-ui: 'DM Sans', sans-serif;
    --font-mono: 'DM Mono', monospace;
  }

  body {
    background: var(--bg);
    color: var(--text);
    font-family: var(--font-ui);
    height: 100vh;
    overflow: hidden;
  }

  .app {
    display: flex;
    height: 100vh;
    position: relative;
    overflow: hidden;
  }

  /* ambient glow */
  .app::before {
    content: '';
    position: fixed;
    top: -200px; left: -200px;
    width: 600px; height: 600px;
    background: radial-gradient(circle, rgba(0,212,170,0.06) 0%, transparent 70%);
    pointer-events: none;
  }
  .app::after {
    content: '';
    position: fixed;
    bottom: -200px; right: -200px;
    width: 500px; height: 500px;
    background: radial-gradient(circle, rgba(245,158,11,0.04) 0%, transparent 70%);
    pointer-events: none;
  }

  /* ── SIDEBAR ── */
  .sidebar {
    width: 240px;
    min-width: 240px;
    background: var(--surface);
    border-right: 1px solid var(--border2);
    display: flex;
    flex-direction: column;
    padding: 0;
    position: relative;
    z-index: 10;
  }

  .sidebar-logo {
    padding: 28px 24px 20px;
    border-bottom: 1px solid var(--border2);
  }

  .logo-mark {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .logo-icon {
    width: 36px; height: 36px;
    background: linear-gradient(135deg, var(--teal), #00A8FF);
    border-radius: 10px;
    display: flex; align-items: center; justify-content: center;
    font-size: 18px;
    box-shadow: 0 0 20px var(--teal-glow);
  }

  .logo-text {
    font-family: var(--font-display);
    font-size: 22px;
    font-weight: 600;
    letter-spacing: 0.02em;
    color: var(--text);
  }

  .logo-sub {
    font-size: 10px;
    color: var(--teal);
    letter-spacing: 0.15em;
    text-transform: uppercase;
    margin-top: 2px;
    font-weight: 500;
  }

  .sidebar-user {
    padding: 16px 20px;
    margin: 12px;
    background: var(--surface2);
    border-radius: 12px;
    border: 1px solid var(--border2);
    cursor: pointer;
    transition: border-color 0.2s;
  }
  .sidebar-user:hover { border-color: var(--border); }

  .user-avatar {
    width: 38px; height: 38px;
    background: linear-gradient(135deg, #00D4AA22, #00A8FF22);
    border: 1.5px solid var(--teal);
    border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-family: var(--font-display);
    font-size: 16px;
    color: var(--teal);
    margin-bottom: 8px;
  }

  .user-name {
    font-size: 13px;
    font-weight: 600;
    color: var(--text);
  }

  .user-meta {
    font-size: 11px;
    color: var(--text-dim);
    margin-top: 2px;
    font-family: var(--font-mono);
  }

  .health-score-mini {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
  }

  .score-bar-bg {
    flex: 1;
    height: 3px;
    background: var(--border2);
    border-radius: 2px;
    overflow: hidden;
  }
  .score-bar-fill {
    height: 100%;
    background: linear-gradient(90deg, var(--teal), #00A8FF);
    border-radius: 2px;
    transition: width 0.8s ease;
  }
  .score-val {
    font-size: 11px;
    color: var(--teal);
    font-family: var(--font-mono);
    font-weight: 500;
  }

  .nav {
    flex: 1;
    padding: 8px 12px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .nav-section {
    font-size: 10px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--text-muted);
    padding: 12px 8px 6px;
    font-weight: 500;
  }

  .nav-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 12px;
    border-radius: 9px;
    cursor: pointer;
    font-size: 13.5px;
    color: var(--text-dim);
    transition: all 0.15s;
    position: relative;
    font-weight: 400;
    border: 1px solid transparent;
  }

  .nav-item:hover {
    background: var(--surface2);
    color: var(--text);
  }

  .nav-item.active {
    background: var(--teal-dim);
    color: var(--teal);
    border-color: var(--border);
    font-weight: 500;
  }

  .nav-item.active::before {
    content: '';
    position: absolute;
    left: -12px; top: 50%;
    transform: translateY(-50%);
    width: 3px; height: 60%;
    background: var(--teal);
    border-radius: 0 2px 2px 0;
    box-shadow: 0 0 8px var(--teal-glow);
  }

  .nav-icon { font-size: 15px; width: 20px; text-align: center; }

  .sidebar-footer {
    padding: 16px 20px;
    border-top: 1px solid var(--border2);
    font-size: 11px;
    color: var(--text-muted);
    text-align: center;
    font-family: var(--font-mono);
  }

  /* ── MAIN ── */
  .main {
    flex: 1;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 32px 36px;
    scrollbar-width: thin;
    scrollbar-color: var(--border2) transparent;
  }

  .page-header {
    margin-bottom: 28px;
  }

  .page-title {
    font-family: var(--font-display);
    font-size: 30px;
    font-weight: 400;
    color: var(--text);
    letter-spacing: -0.01em;
    line-height: 1.1;
  }

  .page-title span {
    color: var(--teal);
    font-style: italic;
  }

  .page-sub {
    font-size: 13px;
    color: var(--text-dim);
    margin-top: 5px;
  }

  /* ── CARDS ── */
  .card {
    background: var(--surface);
    border: 1px solid var(--border2);
    border-radius: 16px;
    padding: 22px;
    position: relative;
    overflow: hidden;
    transition: border-color 0.2s, transform 0.2s;
  }
  .card:hover { border-color: var(--border); }

  .card-glow {
    position: absolute;
    top: 0; left: 0; right: 0;
    height: 1px;
    background: linear-gradient(90deg, transparent, var(--teal-glow), transparent);
  }

  .card-title {
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--text-muted);
    font-weight: 500;
    margin-bottom: 10px;
  }

  /* ── GRID LAYOUTS ── */
  .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 20px; }
  .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 20px; }
  .grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; margin-bottom: 20px; }
  .grid-2-1 { display: grid; grid-template-columns: 2fr 1fr; gap: 16px; margin-bottom: 20px; }
  .grid-1-2 { display: grid; grid-template-columns: 1fr 2fr; gap: 16px; margin-bottom: 20px; }

  /* ── METRIC CARDS ── */
  .metric-val {
    font-family: var(--font-display);
    font-size: 36px;
    font-weight: 300;
    color: var(--text);
    line-height: 1;
    margin-bottom: 4px;
  }
  .metric-unit { font-size: 14px; color: var(--text-dim); }
  .metric-label { font-size: 12px; color: var(--text-dim); }
  .metric-status {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 20px;
    margin-top: 8px;
    font-weight: 500;
  }
  .status-normal { background: rgba(0,212,170,0.12); color: var(--teal); }
  .status-high { background: rgba(248,113,113,0.12); color: var(--rose); }
  .status-low { background: rgba(245,158,11,0.12); color: var(--amber); }

  /* ── HEALTH SCORE ── */
  .health-score-ring {
    position: relative;
    width: 120px; height: 120px;
    margin: 0 auto 12px;
  }
  .health-score-ring svg { transform: rotate(-90deg); }
  .score-center {
    position: absolute;
    top: 50%; left: 50%;
    transform: translate(-50%, -50%);
    text-align: center;
  }
  .score-number {
    font-family: var(--font-display);
    font-size: 32px;
    font-weight: 300;
    color: var(--text);
    line-height: 1;
  }
  .score-label { font-size: 10px; color: var(--teal); letter-spacing: 0.08em; }

  /* ── LAB REPORTS ── */
  .report-card {
    background: var(--surface);
    border: 1px solid var(--border2);
    border-radius: 14px;
    padding: 18px 20px;
    cursor: pointer;
    transition: all 0.2s;
    margin-bottom: 12px;
  }
  .report-card:hover {
    border-color: var(--border);
    transform: translateX(4px);
  }
  .report-card.expanded {
    border-color: var(--teal);
    background: var(--surface2);
  }

  .report-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .report-type {
    font-size: 14px;
    font-weight: 600;
    color: var(--text);
  }

  .report-date {
    font-size: 11px;
    color: var(--text-muted);
    font-family: var(--font-mono);
  }

  .report-dot {
    padding: 0 5px;
    color: var(--text-muted);
  }

  .report-params {
    margin-top: 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .param-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    background: var(--bg);
    border-radius: 8px;
    font-size: 13px;
  }

  .param-name { color: var(--text-dim); }
  .param-value { font-family: var(--font-mono); font-weight: 500; }
  .param-range { font-size: 11px; color: var(--text-muted); font-family: var(--font-mono); }

  .value-normal { color: var(--teal); }
  .value-high { color: var(--rose); }
  .value-low { color: var(--amber); }

  .ai-analysis-box {
    margin-top: 14px;
    padding: 14px;
    background: var(--teal-dim);
    border: 1px solid var(--border);
    border-radius: 10px;
    font-size: 13px;
    color: var(--text);
    line-height: 1.6;
    position: relative;
  }
  .ai-analysis-box::before {
    content: '✦ AI Analysis';
    display: block;
    font-size: 10px;
    color: var(--teal);
    letter-spacing: 0.1em;
    margin-bottom: 8px;
    font-weight: 600;
  }

  /* ── CHAT ── */
  .chat-container {
    display: flex;
    flex-direction: column;
    height: calc(100vh - 200px);
    background: var(--surface);
    border: 1px solid var(--border2);
    border-radius: 16px;
    overflow: hidden;
  }

  .chat-header {
    padding: 18px 22px;
    border-bottom: 1px solid var(--border2);
    display: flex;
    align-items: center;
    gap: 14px;
    background: var(--surface2);
  }

  .twin-avatar {
    width: 44px; height: 44px;
    background: linear-gradient(135deg, var(--teal-dim), rgba(0,168,255,0.15));
    border: 1.5px solid var(--teal);
    border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-size: 20px;
    position: relative;
  }
  .twin-avatar::after {
    content: '';
    position: absolute;
    bottom: 2px; right: 2px;
    width: 8px; height: 8px;
    background: var(--teal);
    border-radius: 50%;
    border: 1.5px solid var(--surface2);
    box-shadow: 0 0 6px var(--teal);
  }

  .twin-info .name { font-size: 14px; font-weight: 600; }
  .twin-info .status { font-size: 11px; color: var(--teal); font-family: var(--font-mono); }

  .chat-messages {
    flex: 1;
    overflow-y: auto;
    padding: 20px 22px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    scrollbar-width: thin;
    scrollbar-color: var(--border2) transparent;
  }

  .msg {
    max-width: 75%;
    animation: msgIn 0.25s ease;
  }
  .msg.user { align-self: flex-end; }
  .msg.ai { align-self: flex-start; }

  @keyframes msgIn {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }

  .msg-bubble {
    padding: 11px 16px;
    border-radius: 16px;
    font-size: 13.5px;
    line-height: 1.55;
  }
  .msg.user .msg-bubble {
    background: var(--teal);
    color: #001F1A;
    border-radius: 16px 16px 4px 16px;
    font-weight: 500;
  }
  .msg.ai .msg-bubble {
    background: var(--surface2);
    border: 1px solid var(--border2);
    color: var(--text);
    border-radius: 16px 16px 16px 4px;
  }
  .msg-time {
    font-size: 10px;
    color: var(--text-muted);
    margin-top: 4px;
    font-family: var(--font-mono);
    padding: 0 4px;
  }
  .msg.user .msg-time { text-align: right; }

  .typing-indicator {
    display: flex;
    gap: 4px;
    align-items: center;
    padding: 12px 16px;
    background: var(--surface2);
    border: 1px solid var(--border2);
    border-radius: 16px 16px 16px 4px;
    width: fit-content;
  }
  .typing-dot {
    width: 6px; height: 6px;
    background: var(--teal);
    border-radius: 50%;
    animation: typingBounce 1.2s infinite;
  }
  .typing-dot:nth-child(2) { animation-delay: 0.2s; }
  .typing-dot:nth-child(3) { animation-delay: 0.4s; }
  @keyframes typingBounce {
    0%, 60%, 100% { transform: translateY(0); opacity: 0.4; }
    30% { transform: translateY(-5px); opacity: 1; }
  }

  .chat-input-area {
    padding: 16px 20px;
    border-top: 1px solid var(--border2);
    display: flex;
    gap: 10px;
    align-items: flex-end;
    background: var(--surface2);
  }

  .chat-input {
    flex: 1;
    background: var(--bg);
    border: 1px solid var(--border2);
    border-radius: 12px;
    padding: 11px 16px;
    color: var(--text);
    font-family: var(--font-ui);
    font-size: 13.5px;
    resize: none;
    outline: none;
    transition: border-color 0.2s;
    min-height: 44px;
    max-height: 120px;
  }
  .chat-input:focus { border-color: var(--teal); }
  .chat-input::placeholder { color: var(--text-muted); }

  .send-btn {
    width: 44px; height: 44px;
    background: var(--teal);
    border: none;
    border-radius: 12px;
    cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    font-size: 16px;
    color: #001F1A;
    transition: all 0.15s;
    flex-shrink: 0;
  }
  .send-btn:hover { transform: scale(1.05); box-shadow: 0 0 16px var(--teal-glow); }
  .send-btn:disabled { opacity: 0.4; cursor: not-allowed; transform: none; }

  /* ── PROFILE FORM ── */
  .form-section { margin-bottom: 28px; }
  .form-section-title {
    font-family: var(--font-display);
    font-size: 18px;
    font-weight: 400;
    color: var(--text);
    margin-bottom: 16px;
    padding-bottom: 10px;
    border-bottom: 1px solid var(--border2);
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .form-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; }
  .form-grid-2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }

  .field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .field.full { grid-column: 1 / -1; }

  .field label {
    font-size: 11px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--text-muted);
    font-weight: 500;
  }

  .field input, .field select, .field textarea {
    background: var(--surface2);
    border: 1px solid var(--border2);
    border-radius: 10px;
    padding: 10px 14px;
    color: var(--text);
    font-family: var(--font-ui);
    font-size: 13.5px;
    outline: none;
    transition: border-color 0.2s;
  }
  .field input:focus, .field select:focus, .field textarea:focus {
    border-color: var(--teal);
  }
  .field input::placeholder { color: var(--text-muted); }
  .field select option { background: var(--surface2); }
  .field textarea { resize: vertical; min-height: 80px; line-height: 1.5; }

  .save-btn {
    padding: 11px 28px;
    background: var(--teal);
    color: #001F1A;
    border: none;
    border-radius: 10px;
    font-size: 13.5px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.15s;
    font-family: var(--font-ui);
  }
  .save-btn:hover { box-shadow: 0 0 20px var(--teal-glow); transform: translateY(-1px); }

  .cancel-btn {
    padding: 11px 20px;
    background: transparent;
    color: var(--text-dim);
    border: 1px solid var(--border2);
    border-radius: 10px;
    font-size: 13.5px;
    cursor: pointer;
    transition: all 0.15s;
    font-family: var(--font-ui);
  }
  .cancel-btn:hover { border-color: var(--border); color: var(--text); }

  /* ── TAGS ── */
  .tag {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: 20px;
    font-size: 11px;
    font-weight: 500;
    gap: 4px;
  }
  .tag-teal { background: var(--teal-dim); color: var(--teal); border: 1px solid var(--border); }
  .tag-amber { background: var(--amber-dim); color: var(--amber); }
  .tag-rose { background: var(--rose-dim); color: var(--rose); }

  /* ── UPLOAD ZONE ── */
  .upload-zone {
    border: 2px dashed var(--border2);
    border-radius: 14px;
    padding: 36px;
    text-align: center;
    cursor: pointer;
    transition: all 0.2s;
    margin-bottom: 20px;
  }
  .upload-zone:hover {
    border-color: var(--teal);
    background: var(--teal-dim);
  }
  .upload-icon { font-size: 32px; margin-bottom: 10px; }
  .upload-text { font-size: 14px; color: var(--text-dim); }
  .upload-sub { font-size: 11px; color: var(--text-muted); margin-top: 4px; font-family: var(--font-mono); }

  /* ── PULSE ANIMATION ── */
  .pulse-dot {
    width: 8px; height: 8px;
    background: var(--teal);
    border-radius: 50%;
    display: inline-block;
    animation: pulse 2s infinite;
    box-shadow: 0 0 6px var(--teal);
  }
  @keyframes pulse {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.5); opacity: 0.5; }
  }

  /* ── SUMMARY CARD ── */
  .summary-block {
    padding: 16px;
    background: var(--bg);
    border-radius: 10px;
    margin-bottom: 10px;
    border-left: 2px solid var(--teal);
  }
  .summary-block.warn { border-left-color: var(--amber); }
  .summary-block.alert { border-left-color: var(--rose); }
  .summary-block-title { font-size: 12px; font-weight: 600; color: var(--text-dim); margin-bottom: 5px; }
  .summary-block p { font-size: 13px; color: var(--text); line-height: 1.55; }

  /* ── TWIN INFO ── */
  .twin-profile {
    display: grid;
    grid-template-columns: 140px 1fr;
    gap: 24px;
    align-items: start;
  }
  .twin-avatar-large {
    width: 120px; height: 120px;
    background: linear-gradient(135deg, rgba(0,212,170,0.1), rgba(0,168,255,0.1));
    border: 2px solid var(--teal);
    border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-size: 48px;
    box-shadow: 0 0 30px var(--teal-glow);
    position: relative;
  }
  .twin-avatar-large::after {
    content: 'DIGITAL TWIN';
    position: absolute;
    bottom: -20px; left: 50%;
    transform: translateX(-50%);
    font-size: 9px;
    color: var(--teal);
    letter-spacing: 0.12em;
    white-space: nowrap;
    font-weight: 600;
  }

  .twin-stats { display: flex; flex-direction: column; gap: 8px; }
  .twin-stat-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 12px;
    background: var(--bg);
    border-radius: 8px;
    font-size: 13px;
  }
  .twin-stat-key { color: var(--text-dim); }
  .twin-stat-val { color: var(--text); font-family: var(--font-mono); font-size: 12px; font-weight: 500; }

  .scrollable { overflow-y: auto; }

  /* ── TABS ── */
  .tab-bar {
    display: flex;
    gap: 4px;
    margin-bottom: 20px;
    background: var(--surface);
    padding: 4px;
    border-radius: 12px;
    border: 1px solid var(--border2);
    width: fit-content;
  }
  .tab {
    padding: 7px 18px;
    border-radius: 9px;
    cursor: pointer;
    font-size: 13px;
    color: var(--text-dim);
    transition: all 0.15s;
    font-weight: 400;
  }
  .tab.active {
    background: var(--teal-dim);
    color: var(--teal);
    font-weight: 500;
    border: 1px solid var(--border);
  }

  /* ── QUICK ACTIONS ── */
  .quick-action {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 13px 16px;
    background: var(--surface2);
    border: 1px solid var(--border2);
    border-radius: 10px;
    cursor: pointer;
    transition: all 0.15s;
    font-size: 13px;
    color: var(--text-dim);
  }
  .quick-action:hover {
    border-color: var(--teal);
    color: var(--text);
    background: var(--teal-dim);
  }
  .quick-action-icon { font-size: 18px; }

  /* ── TOAST ── */
  .toast {
    position: fixed;
    bottom: 24px; right: 24px;
    background: var(--surface);
    border: 1px solid var(--teal);
    border-radius: 12px;
    padding: 12px 20px;
    font-size: 13px;
    color: var(--teal);
    box-shadow: 0 4px 24px rgba(0,0,0,0.4);
    animation: toastIn 0.3s ease;
    z-index: 100;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  @keyframes toastIn {
    from { opacity: 0; transform: translateY(20px); }
    to { opacity: 1; transform: translateY(0); }
  }

  /* ── PROGRESS BAR ── */
  .progress-bar { height: 4px; background: var(--border2); border-radius: 2px; overflow: hidden; margin-top: 6px; }
  .progress-fill { height: 100%; border-radius: 2px; transition: width 0.8s ease; }
  .fill-teal { background: linear-gradient(90deg, var(--teal), #00A8FF); }
  .fill-amber { background: var(--amber); }
  .fill-rose { background: var(--rose); }

  /* ── BADGE ── */
  .badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 18px;
    height: 18px;
    background: var(--rose);
    border-radius: 9px;
    font-size: 10px;
    font-weight: 700;
    color: white;
    padding: 0 5px;
  }
`;

// ─── MOCK DATA ───────────────────────────────────────────
const MOCK_USER = {
  name: "Arjun Mehta",
  age: 34,
  phone: "+91 98765 43210",
  healthScore: 72,
  bloodGroup: "B+",
  conditions: ["Pre-diabetic", "Mild Hypertension"],
  medications: ["Metformin 500mg"],
  city: "Nagpur",
  sex: "Male",
  height: 175,
  weight: 78,
  diet: "Non-vegetarian",
  exercise: "2-3x/week",
  sleep: 6.5,
  smoking: "Never",
  alcohol: "Occasional",
  stress: "High",
  occupation: "Desk job",
  familyHistory: "Diabetes (Father), Hypertension (Mother)",
  allergies: "None",
  lastSync: "Today, 9:41 AM",
};

const MOCK_REPORTS = [
  {
    id: 1,
    type: "Complete Blood Count (CBC)",
    date: "28 Mar 2025",
    status: "2 Abnormal",
    params: [
      { name: "Hemoglobin", value: "13.2", unit: "g/dL", range: "13.5–17.5", status: "low" },
      { name: "WBC", value: "7,400", unit: "/µL", range: "4,000–11,000", status: "normal" },
      { name: "Platelets", value: "2,10,000", unit: "/µL", range: "1,50,000–4,00,000", status: "normal" },
      { name: "RBC", value: "4.1", unit: "million/µL", range: "4.5–5.5", status: "low" },
    ],
    analysis: "Mildly low hemoglobin and RBC suggest early-stage iron deficiency anemia. Combined with your pre-diabetic status, consider iron-rich foods (spinach, lentils, lean meat) and Vitamin C for better absorption. Recommend follow-up CBC in 6 weeks.",
  },
  {
    id: 2,
    type: "HbA1c & Fasting Glucose",
    date: "28 Mar 2025",
    status: "1 Critical",
    params: [
      { name: "HbA1c", value: "6.2", unit: "%", range: "<5.7 Normal, 5.7–6.4 Pre-diabetic", status: "high" },
      { name: "Fasting Glucose", value: "108", unit: "mg/dL", range: "70–100", status: "high" },
      { name: "PP Glucose", value: "142", unit: "mg/dL", range: "<140", status: "normal" },
    ],
    analysis: "HbA1c at 6.2% places you firmly in pre-diabetic range. Fasting glucose at 108 mg/dL requires attention. Your current Metformin regime is appropriate. Prioritize reducing refined carbs, adding 30 min brisk walk daily. Risk of progression to Type 2 DM within 5 years without lifestyle changes is ~30%.",
  },
  {
    id: 3,
    type: "Lipid Profile",
    date: "15 Feb 2025",
    status: "Normal",
    params: [
      { name: "Total Cholesterol", value: "185", unit: "mg/dL", range: "<200", status: "normal" },
      { name: "HDL", value: "48", unit: "mg/dL", range: ">40", status: "normal" },
      { name: "LDL", value: "118", unit: "mg/dL", range: "<130", status: "normal" },
      { name: "Triglycerides", value: "142", unit: "mg/dL", range: "<150", status: "normal" },
    ],
    analysis: "Lipid profile is within normal limits. HDL at 48 is acceptable but trending low — aim for >60 with aerobic exercise. Triglycerides at 142 are borderline; reducing sugar intake and alcohol can bring this down further.",
  },
];

const INITIAL_MESSAGES = [
  {
    role: "ai",
    text: "Namaste, Arjun! 🙏 I'm your Nadi Health Twin. I've analyzed your latest lab reports from March 28. Your HbA1c is a priority — want to talk about a personalized plan to reverse pre-diabetes?",
    time: "9:41 AM",
  },
];

// ─── COMPONENTS ──────────────────────────────────────────

function HealthScoreRing({ score }) {
  const r = 52; const circ = 2 * Math.PI * r;
  const fill = ((score / 100) * circ).toFixed(1);
  const color = score >= 70 ? "#00D4AA" : score >= 50 ? "#F59E0B" : "#F87171";
  return (
    <div className="health-score-ring">
      <svg width="120" height="120" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#141D30" strokeWidth="8" />
        <circle cx="60" cy="60" r={r} fill="none" stroke={color}
          strokeWidth="8" strokeDasharray={`${fill} ${circ}`}
          strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
      </svg>
      <div className="score-center">
        <div className="score-number" style={{ color }}>{score}</div>
        <div className="score-label">HEALTH</div>
      </div>
    </div>
  );
}

function Dashboard({ user, onNav }) {
  return (
    <div>
      <div className="page-header">
        <div className="page-title">Good morning, <span>{user.name.split(" ")[0]}</span> 🌅</div>
        <div className="page-sub">Last synced via WhatsApp · {user.lastSync}</div>
      </div>

      <div className="grid-4">
        <div className="card" style={{ gridColumn: "span 1" }}>
          <div className="card-glow" />
          <div className="card-title">Health Score</div>
          <HealthScoreRing score={user.healthScore} />
          <div style={{ textAlign: "center", fontSize: 12, color: "var(--text-dim)" }}>
            <span className="tag tag-amber">Needs Attention</span>
          </div>
        </div>

        {[
          { label: "HbA1c", val: "6.2", unit: "%", status: "high", s: "Pre-diabetic" },
          { label: "Blood Pressure", val: "134/88", unit: "mmHg", status: "high", s: "Elevated" },
          { label: "Hemoglobin", val: "13.2", unit: "g/dL", status: "low", s: "Slightly Low" },
        ].map(m => (
          <div className="card" key={m.label}>
            <div className="card-glow" />
            <div className="card-title">{m.label}</div>
            <div className="metric-val">{m.val} <span className="metric-unit">{m.unit}</span></div>
            <div className={`metric-status status-${m.status}`}>
              {m.status === "normal" ? "✓" : m.status === "high" ? "↑" : "↓"} {m.s}
            </div>
          </div>
        ))}
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-glow" />
          <div className="card-title" style={{ marginBottom: 14 }}>Active Conditions</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {[
              { name: "Pre-diabetes (HbA1c 6.2%)", risk: 72, color: "fill-amber" },
              { name: "Mild Hypertension", risk: 55, color: "fill-rose" },
              { name: "Iron Deficiency Anemia", risk: 38, color: "fill-teal" },
            ].map(c => (
              <div key={c.name}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                  <span style={{ color: "var(--text)" }}>{c.name}</span>
                  <span style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>{c.risk}%</span>
                </div>
                <div className="progress-bar"><div className={`progress-fill ${c.color}`} style={{ width: `${c.risk}%` }} /></div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-glow" />
          <div className="card-title" style={{ marginBottom: 14 }}>Quick Actions</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[
              { icon: "🧪", text: "Analyze Latest Report", action: "reports" },
              { icon: "🤖", text: "Chat with Health Twin", action: "twin" },
              { icon: "📋", text: "Update Health Profile", action: "profile" },
              { icon: "📊", text: "View Full Summary", action: "summary" },
            ].map(a => (
              <div key={a.text} className="quick-action" onClick={() => onNav(a.action)}>
                <span className="quick-action-icon">{a.icon}</span>
                <span>{a.text}</span>
                <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--text-muted)" }}>→</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-glow" />
        <div className="card-title" style={{ marginBottom: 14 }}>✦ Twin Insight of the Day</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          {[
            { icon: "🥗", title: "Diet Priority", text: "Reduce refined carbs. Add dals, sabzi, and whole grains. Avoid maida, white rice after 7 PM." },
            { icon: "🏃", title: "Exercise Target", text: "30 min brisk walk daily can reduce HbA1c by 0.3–0.5% in 3 months. Start tomorrow." },
            { icon: "💊", title: "Medication", text: "Metformin 500mg post-meal is correctly prescribed. Do not skip. Follow-up in 6 weeks." },
          ].map(i => (
            <div key={i.title} style={{ background: "var(--bg)", borderRadius: 10, padding: "14px", border: "1px solid var(--border2)" }}>
              <div style={{ fontSize: 24, marginBottom: 8 }}>{i.icon}</div>
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--teal)", marginBottom: 6, letterSpacing: "0.05em" }}>{i.title.toUpperCase()}</div>
              <div style={{ fontSize: 12.5, color: "var(--text-dim)", lineHeight: 1.55 }}>{i.text}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function LabReports() {
  const [expanded, setExpanded] = useState(null);
  const [analyzing, setAnalyzing] = useState(null);
  const [aiTexts, setAiTexts] = useState({});
  const [reports, setReports] = useState(MOCK_REPORTS);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    api.getReports()
      .then(data => { if (data && data.length > 0) setReports(data); })
      .catch(() => {});
  }, []);

  const analyze = async (report) => {
    if (aiTexts[report.id]) return;
    setAnalyzing(report.id);
    try {
      const data = await api.analyzeReport(report.type, report.params, {});
      setAiTexts(prev => ({ ...prev, [report.id]: data.analysis || report.analysis }));
    } catch {
      setAiTexts(prev => ({ ...prev, [report.id]: report.analysis }));
    }
    setAnalyzing(null);
  };

  // "5 Apr 2026, 10:32 AM" — the upload timestamp
  const fmtUpload = (ts) => {
    if (!ts) return null;
    try {
      const dt = new Date(ts);
      if (isNaN(dt)) return ts;
      return dt.toLocaleString("en-IN", { day:"numeric", month:"short", year:"numeric", hour:"2-digit", minute:"2-digit", hour12:true });
    } catch { return ts; }
  };

  // "2 Dec 2022" — the date printed on the paper report
  const fmtReportDate = (d) => {
    if (!d) return null;
    try {
      const dt = new Date(d);
      if (isNaN(dt)) return d;
      return dt.toLocaleDateString("en-IN", { day:"numeric", month:"short", year:"numeric" });
    } catch { return d; }
  };

  const relLabel = (ts) => {
    if (!ts) return "";
    try {
      const mins = Math.floor((new Date() - new Date(ts)) / 60000);
      if (mins < 1)  return "just now";
      if (mins < 60) return mins + "m ago";
      const hrs = Math.floor(mins/60);
      if (hrs < 24)  return hrs + "h ago";
      const days = Math.floor(hrs/24);
      if (days === 1) return "yesterday";
      if (days < 7)  return days + " days ago";
      if (days < 30) return Math.floor(days/7) + "w ago";
      return Math.floor(days/30) + "mo ago";
    } catch { return ""; }
  };

  // Group by uploaded_at (WhatsApp upload session) — falls back to date if no uploaded_at
  const grouped = reports.reduce((acc, r) => {
    const key = r.uploaded_at || r.date || "Unknown";
    if (!acc[key]) acc[key] = [];
    acc[key].push(r);
    return acc;
  }, {});

  const sortedSessions = Object.keys(grouped).sort((a, b) => {
    try { return new Date(b) - new Date(a); } catch { return 0; }
  });

  const abnormalSessions = sortedSessions.filter(s => grouped[s].some(r => r.status !== "Normal"));
  const filtered = filter === "all" ? sortedSessions : abnormalSessions;

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Lab <span>Reports</span></div>
        <div className="page-sub">
          {reports.length} test panel{reports.length !== 1 ? "s" : ""} · {sortedSessions.length} upload session{sortedSessions.length !== 1 ? "s" : ""}
        </div>
      </div>

      <div className="upload-zone" onClick={() => alert("Send a lab report photo via WhatsApp with /report to save it here")}>
        <div className="upload-icon">🧪</div>
        <div className="upload-text">Add a new lab report</div>
        <div className="upload-sub">Send via WhatsApp: /report + attach photo → appears here automatically</div>
      </div>

      {/* Filter bar */}
      <div style={{ display:"flex", gap:8, marginBottom:20 }}>
        {[
          { label:"All uploads", value:"all", count:sortedSessions.length },
          { label:"Has abnormal", value:"abnormal", count:abnormalSessions.length },
        ].map(f => (
          <div key={f.value} onClick={() => setFilter(f.value)} style={{
            padding:"6px 14px", borderRadius:8, cursor:"pointer", fontSize:12,
            fontWeight:500, display:"flex", alignItems:"center", gap:6,
            background: filter === f.value ? "var(--teal-dim)" : "var(--surface)",
            border: `1px solid ${filter === f.value ? "var(--teal)" : "var(--border2)"}`,
            color: filter === f.value ? "var(--teal)" : "var(--text-dim)",
            transition:"all 0.15s",
          }}>
            {f.label}
            <span style={{
              background: filter === f.value ? "var(--teal)" : "var(--surface2)",
              color: filter === f.value ? "var(--bg)" : "var(--text-dim)",
              borderRadius:10, padding:"0 7px", fontSize:11, fontFamily:"var(--font-mono)"
            }}>{f.count}</span>
          </div>
        ))}
      </div>

      {filtered.length === 0 && (
        <div style={{ textAlign:"center", padding:"48px 0", color:"var(--text-muted)", fontSize:14 }}>
          No reports match this filter
        </div>
      )}

      {/* One group per upload session */}
      {filtered.map((sessionKey, si) => {
        const group = grouped[sessionKey];
        const uploadNum = sortedSessions.length - si;
        const isTimestamp = sessionKey.includes(":");
        const uploadLabel = isTimestamp ? fmtUpload(sessionKey) : fmtReportDate(sessionKey);
        const rel = isTimestamp ? relLabel(sessionKey) : "";
        const reportDate = group[0]?.date;
        const hasAbnormal = group.some(r => r.status !== "Normal");

        return (
          <div key={sessionKey} className="date-group">

            {/* Session header */}
            <div className="date-group-header">
              <div style={{ display:"flex", flexDirection:"column", gap:3 }}>
                <div className="date-group-label">
                  📤 Upload #{uploadNum}
                  {rel && <span style={{ marginLeft:8, color:"var(--text-muted)", fontSize:10, fontWeight:400 }}>({rel})</span>}
                  {hasAbnormal && <span style={{ marginLeft:8, color:"var(--rose)", fontSize:10 }}>⚠ abnormal</span>}
                </div>
                <div style={{ fontSize:11, color:"var(--text-muted)", fontFamily:"var(--font-mono)", paddingLeft:2, display:"flex", gap:12 }}>
                  {isTimestamp
                    ? <span>Uploaded: <span style={{color:"var(--text-dim)"}}>{uploadLabel}</span></span>
                    : <span style={{color:"var(--text-muted)"}}>Upload time not recorded (old entry)</span>
                  }
                  {reportDate && <span>Report date: <span style={{color:"var(--text-dim)"}}>{fmtReportDate(reportDate)}</span></span>}
                </div>
              </div>
              <div className="date-group-line" style={{marginLeft:12}} />
              <div className="date-group-count">{group.length} panel{group.length !== 1 ? "s" : ""}</div>
            </div>

            {/* Cards in this session */}
            {group.map((report, ri) => {
              const isExpanded = expanded === report.id;
              const isAbnormal = report.status !== "Normal";
              return (
                <div key={report.id}
                  className={`report-card ${isExpanded ? "expanded" : ""}`}
                  onClick={() => { setExpanded(isExpanded ? null : report.id); if (!isExpanded) analyze(report); }}>

                  <div className="report-card-top">
                    <div className="report-index">#{ri+1}</div>

                    <div className="report-meta">
                      <div className="report-type">{report.type}</div>
                      <div className="report-time-row">
                        {isTimestamp && <span className="report-date">{uploadLabel}</span>}
                        {isTimestamp && <span className="report-dot">·</span>}
                        <span className="report-param-count">{report.params?.length || 0} parameters</span>
                        {reportDate && (
                          <><span className="report-dot">·</span>
                          <span style={{fontSize:11,color:"var(--text-muted)"}}>Report: {fmtReportDate(reportDate)}</span></>
                        )}
                      </div>
                    </div>

                    <div className="report-right">
                      <span className={`tag ${isAbnormal ? "tag-rose" : "tag-teal"}`}>{report.status}</span>
                      <span style={{fontSize:11,color:"var(--teal)"}}>{isExpanded ? "▲ Close" : "▼ View"}</span>
                    </div>
                  </div>

                  {isExpanded && (
                    <div onClick={e => e.stopPropagation()}
                      style={{ borderTop:"1px solid var(--border2)", padding:"14px 18px" }}>
                      <div className="report-params">
                        {report.params?.map(p => (
                          <div className="param-row" key={p.name}>
                            <span className="param-name">{p.name}</span>
                            <span className={`param-value value-${p.status}`}>
                              {p.value} <span style={{fontSize:11,opacity:0.7}}>{p.unit}</span>
                            </span>
                            <span className="param-range">{p.range}</span>
                          </div>
                        ))}
                      </div>
                      <div className="ai-analysis-box">
                        {analyzing === report.id
                          ? <div style={{display:"flex",gap:6,alignItems:"center"}}>
                              <div className="typing-dot"/><div className="typing-dot"/><div className="typing-dot"/>
                              <span style={{fontSize:12,color:"var(--text-dim)"}}>Analyzing with AI...</span>
                            </div>
                          : (aiTexts[report.id] || report.analysis || "Click to analyze with AI →")
                        }
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function HealthTwin({ user }) {
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("chat");
  const messagesEndRef = useRef(null);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  const send = async () => {
    if (!input.trim() || loading) return;
    const userMsg = { role: "user", text: input, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setLoading(true);
    try {
      const data = await api.chat(userMsg.text);
      const text = data.reply || "Let me check your profile...";
      setMessages(prev => [...prev, { role: "ai", text, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }]);
    } catch {
      setMessages(prev => [...prev, { role: "ai", text: "Connection issue — try again in a moment.", time: "now" }]);
    }
    setLoading(false);
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Your <span>Health Twin</span></div>
        <div className="page-sub">Personalized AI powered by your health history</div>
      </div>

      <div className="tab-bar" style={{ marginBottom: 20 }}>
        {["chat", "profile"].map(t => (
          <div key={t} className={`tab ${tab === t ? "active" : ""}`} onClick={() => setTab(t)}>
            {t === "chat" ? "💬 Chat" : "🧬 Twin Profile"}
          </div>
        ))}
      </div>

      {tab === "chat" ? (
        <div className="chat-container">
          <div className="chat-header">
            <div className="twin-avatar">🤖</div>
            <div className="twin-info">
              <div className="name">Nadi Health Twin</div>
              <div className="status"><span className="pulse-dot" style={{ marginRight: 5 }} />Online · Knows your health history</div>
            </div>
          </div>
          <div className="chat-messages">
            {messages.map((m, i) => (
              <div key={i} className={`msg ${m.role === "ai" ? "ai" : "user"}`}>
                <div className="msg-bubble">{m.text}</div>
                <div className="msg-time">{m.time}</div>
              </div>
            ))}
            {loading && (
              <div className="msg ai">
                <div className="typing-indicator"><div className="typing-dot" /><div className="typing-dot" /><div className="typing-dot" /></div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
          <div className="chat-input-area">
            <textarea className="chat-input" placeholder="Ask your twin anything about your health..."
              value={input} onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              rows={1} />
            <button className="send-btn" onClick={send} disabled={!input.trim() || loading}>➤</button>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="card-glow" />
          <div className="twin-profile">
            <div style={{ textAlign: "center", paddingTop: 16 }}>
              <div className="twin-avatar-large">🧬</div>
            </div>
            <div>
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 400 }}>{user.name}</div>
                <div style={{ fontSize: 12, color: "var(--text-dim)", marginTop: 2 }}>
                  {user.age} years · {user.sex} · {user.bloodGroup} · {user.city}
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                  {user.conditions.map(c => <span key={c} className="tag tag-amber">{c}</span>)}
                </div>
              </div>
              <div className="twin-stats">
                {[
                  ["Height / Weight", `${user.height} cm / ${user.weight} kg`],
                  ["Diet", user.diet],
                  ["Exercise", user.exercise],
                  ["Sleep", `${user.sleep} hrs/night`],
                  ["Stress Level", user.stress],
                  ["Medications", user.medications.join(", ")],
                  ["Family History", user.familyHistory],
                ].map(([k, v]) => (
                  <div className="twin-stat-row" key={k}>
                    <span className="twin-stat-key">{k}</span>
                    <span className="twin-stat-val">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HealthSummary() {
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(null);

  const generateSummary = async () => {
    setLoading(true);
    try {
      const data = await api.getSummary();
      setSummary(data);
    } catch {
      setSummary({
        overallStatus: "Could not generate summary — check your connection",
        riskLevel: "moderate",
        keyFindings: [], immediateActions: [],
        longTermPlan: [], positives: [],
        nextCheckup: "4 weeks"
      });
    }
    setLoading(false);
  };

  const riskColors = { low: "var(--teal)", moderate: "var(--amber)", high: "var(--rose)" };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Health <span>Summary</span></div>
        <div className="page-sub">AI-generated comprehensive health overview</div>
      </div>

      {!summary ? (
        <div className="card" style={{ textAlign: "center", padding: "48px 24px" }}>
          <div style={{ fontSize: 48, marginBottom: 16 }}>📊</div>
          <div style={{ fontFamily: "var(--font-display)", fontSize: 22, marginBottom: 8 }}>Generate Health Summary</div>
          <div style={{ fontSize: 13, color: "var(--text-dim)", marginBottom: 24, maxWidth: 400, margin: "0 auto 24px" }}>
            Your AI twin will analyze all your lab reports and health data to create a comprehensive summary.
          </div>
          <button className="save-btn" onClick={generateSummary} disabled={loading}>
            {loading ? "Generating..." : "✦ Generate My Summary"}
          </button>
        </div>
      ) : (
        <div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="card-glow" />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div>
                <div className="card-title">Overall Status</div>
                <div style={{ fontFamily: "var(--font-display)", fontSize: 20, marginTop: 4 }}>{summary.overallStatus}</div>
              </div>
              <span className="tag" style={{ background: `${riskColors[summary.riskLevel]}22`, color: riskColors[summary.riskLevel], border: `1px solid ${riskColors[summary.riskLevel]}44`, fontSize: 12 }}>
                {summary.riskLevel?.toUpperCase()} RISK
              </span>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-glow" />
              <div className="card-title" style={{ marginBottom: 12 }}>🔬 Key Findings</div>
              {summary.keyFindings?.map((f, i) => (
                <div key={i} className="summary-block warn" style={{ marginBottom: 8 }}>
                  <p>{f}</p>
                </div>
              ))}
            </div>
            <div className="card">
              <div className="card-glow" />
              <div className="card-title" style={{ marginBottom: 12 }}>✅ What's Going Well</div>
              {summary.positives?.map((p, i) => (
                <div key={i} className="summary-block" style={{ marginBottom: 8 }}>
                  <p>{p}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <div className="card-glow" />
              <div className="card-title" style={{ marginBottom: 12 }}>⚡ Immediate Actions</div>
              {summary.immediateActions?.map((a, i) => (
                <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 10, fontSize: 13.5, color: "var(--text)" }}>
                  <span style={{ color: "var(--teal)", fontWeight: 700, minWidth: 20 }}>{i + 1}.</span>
                  <span>{a}</span>
                </div>
              ))}
            </div>
            <div className="card">
              <div className="card-glow" />
              <div className="card-title" style={{ marginBottom: 12 }}>🗓 Long-Term Plan</div>
              {summary.longTermPlan?.map((a, i) => (
                <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 10, fontSize: 13.5, color: "var(--text)" }}>
                  <span style={{ color: "var(--amber)", fontWeight: 700, minWidth: 20 }}>{i + 1}.</span>
                  <span>{a}</span>
                </div>
              ))}
              <div style={{ marginTop: 16, padding: "10px 14px", background: "var(--teal-dim)", borderRadius: 10, fontSize: 13, color: "var(--teal)" }}>
                📅 Next checkup recommended: <strong>{summary.nextCheckup}</strong>
              </div>
            </div>
          </div>

          <button className="cancel-btn" onClick={() => setSummary(null)}>↺ Regenerate Summary</button>
        </div>
      )}
    </div>
  );
}

function Profile({ user: initialUser, onSave }) {
  const [user, setUser] = useState(initialUser);
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | error

  const update = (k, v) => setUser(prev => ({ ...prev, [k]: v }));

  // Map React camelCase keys → DB snake_case column names
  const toDbPayload = (u) => ({
    name:           u.name,
    age:            u.age,
    sex:            u.sex,
    city:           u.city,
    blood_group:    u.bloodGroup,
    height_cm:      u.height,
    weight_kg:      u.weight,
    sleep_hours:    u.sleep,
    diet_type:      u.diet,
    exercise_freq:  u.exercise,
    stress_level:   u.stress,
    smoking:        u.smoking,
    alcohol_freq:   u.alcohol,
    occupation_type: u.occupation,
    family_history: u.familyHistory,
    allergies:      u.allergies,
    conditions:     JSON.stringify(u.conditions),
    medications:    JSON.stringify(u.medications),
  });

  const save = async () => {
    setSaveState("saving");
    onSave(user);
    try {
      await api.updatePatient(toDbPayload(user));
      setSaveState("saved");
      setTimeout(() => setSaveState("idle"), 3000);
    } catch {
      setSaveState("error");
      setTimeout(() => setSaveState("idle"), 4000);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div className="page-title">Health <span>Profile</span></div>
        <div className="page-sub">Your information powers your digital health twin</div>
      </div>

      <div className="card">
        <div className="card-glow" />

        <div className="form-section">
          <div className="form-section-title">👤 Personal Information</div>
          <div className="form-grid">
            {[
              { label: "Full Name", key: "name", type: "text" },
              { label: "Age", key: "age", type: "number" },
              { label: "City", key: "city", type: "text" },
            ].map(f => (
              <div className="field" key={f.key}>
                <label>{f.label}</label>
                <input type={f.type} value={user[f.key]} onChange={e => update(f.key, e.target.value)} />
              </div>
            ))}
            <div className="field">
              <label>Sex</label>
              <select value={user.sex} onChange={e => update("sex", e.target.value)}>
                <option>Male</option><option>Female</option><option>Other</option>
              </select>
            </div>
            <div className="field">
              <label>Blood Group</label>
              <select value={user.bloodGroup} onChange={e => update("bloodGroup", e.target.value)}>
                {["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(g => <option key={g}>{g}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Phone</label>
              <input type="text" value={user.phone} onChange={e => update("phone", e.target.value)} />
            </div>
          </div>
        </div>

        <div className="form-section">
          <div className="form-section-title">📏 Body Metrics</div>
          <div className="form-grid">
            <div className="field"><label>Height (cm)</label><input type="number" value={user.height} onChange={e => update("height", e.target.value)} /></div>
            <div className="field"><label>Weight (kg)</label><input type="number" value={user.weight} onChange={e => update("weight", e.target.value)} /></div>
            <div className="field"><label>Sleep (hours)</label><input type="number" step="0.5" value={user.sleep} onChange={e => update("sleep", e.target.value)} /></div>
          </div>
        </div>

        <div className="form-section">
          <div className="form-section-title">🏃 Lifestyle</div>
          <div className="form-grid">
            <div className="field">
              <label>Diet Type</label>
              <select value={user.diet} onChange={e => update("diet", e.target.value)}>
                {["Vegetarian","Non-vegetarian","Vegan","Eggetarian"].map(d => <option key={d}>{d}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Exercise Frequency</label>
              <select value={user.exercise} onChange={e => update("exercise", e.target.value)}>
                {["Never","1x/week","2-3x/week","4-5x/week","Daily"].map(d => <option key={d}>{d}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Stress Level</label>
              <select value={user.stress} onChange={e => update("stress", e.target.value)}>
                {["Low","Moderate","High","Very High"].map(d => <option key={d}>{d}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Smoking</label>
              <select value={user.smoking} onChange={e => update("smoking", e.target.value)}>
                {["Never","Former","Occasional","Regular"].map(d => <option key={d}>{d}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Alcohol</label>
              <select value={user.alcohol} onChange={e => update("alcohol", e.target.value)}>
                {["Never","Occasional","Moderate","Frequent"].map(d => <option key={d}>{d}</option>)}
              </select>
            </div>
            <div className="field">
              <label>Occupation</label>
              <select value={user.occupation} onChange={e => update("occupation", e.target.value)}>
                {["Desk job","Field work","Manual labor","Healthcare","Student","Other"].map(d => <option key={d}>{d}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="form-section">
          <div className="form-section-title">💊 Medical History</div>
          <div className="form-grid-2">
            <div className="field"><label>Active Conditions</label><textarea value={user.conditions.join(", ")} onChange={e => update("conditions", e.target.value.split(",").map(s => s.trim()))} /></div>
            <div className="field"><label>Current Medications</label><textarea value={user.medications.join(", ")} onChange={e => update("medications", e.target.value.split(",").map(s => s.trim()))} /></div>
            <div className="field"><label>Allergies</label><input type="text" value={user.allergies} onChange={e => update("allergies", e.target.value)} /></div>
            <div className="field"><label>Family History</label><input type="text" value={user.familyHistory} onChange={e => update("familyHistory", e.target.value)} /></div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button className="save-btn" onClick={save} disabled={saveState === "saving"}>
            {saveState === "saving" ? "Saving…" : saveState === "saved" ? "✓ Saved" : saveState === "error" ? "✗ Error" : "Save Profile"}
          </button>
          <button className="cancel-btn" onClick={() => setUser(initialUser)}>Reset</button>
          {saveState === "error" && (
            <span style={{ fontSize: 12, color: "var(--rose)" }}>Save failed — check your connection</span>
          )}
        </div>
      </div>

      {saveState === "saved" && <div className="toast">✓ Profile updated in database</div>}
    </div>
  );
}

// ─── APP ROOT ────────────────────────────────────────────
export default function NadiApp() {
  const [nav, setNav] = useState("dashboard");
  const [user, setUser] = useState(null);
  const [appLoading, setAppLoading] = useState(true);

  useEffect(() => {
    api.getPatient()
      .then(data => {
        if (data && !data.error) {
          const toArray = (val) => {
            if (!val) return [];
            if (Array.isArray(val)) return val;
            try { const p = JSON.parse(val); return Array.isArray(p) ? p : [String(val)]; }
            catch { return val.split(",").map(s => s.trim()).filter(Boolean); }
          };
          const user = {
            phone:         data.phone || PHONE,
            name:          data.name || "My Profile",
            age:           data.age || "?",
            sex:           data.sex || "Unknown",
            city:          data.city || "India",
            bloodGroup:    data.blood_group || data.bloodGroup || "?",
            height:        data.height_cm || data.height || "",
            weight:        data.weight_kg || data.weight || "",
            sleep:         data.sleep_hours || data.sleep || "",
            diet:          data.diet_type || data.diet || "?",
            exercise:      data.exercise_freq || data.exercise || "?",
            stress:        data.stress_level || data.stress || "?",
            smoking:       data.smoking || "Never",
            alcohol:       data.alcohol_freq || data.alcohol || "Never",
            occupation:    data.occupation_type || data.occupation || "?",
            familyHistory: data.family_history || data.familyHistory || "None",
            allergies:     data.allergies || "None",
            conditions:    toArray(data.conditions),
            medications:   toArray(data.medications),
            healthScore:   72,
            lastSync:      "Just now",
          };
          setUser(user);
        } else {
          setUser(MOCK_USER);
        }
      })
      .catch(() => setUser(MOCK_USER))
      .finally(() => setAppLoading(false));
  }, []);

  if (appLoading) return (
    <div style={{
      display:"flex",alignItems:"center",justifyContent:"center",
      height:"100vh",background:"#080D1A",color:"#00D4AA",
      fontFamily:"'Crimson Pro',Georgia,serif",fontSize:24,gap:12
    }}>
      <span>🌊</span> Loading your health data...
    </div>
  );

  const navItems = [
    { id: "dashboard", icon: "⚡", label: "Dashboard" },
    { id: "reports", icon: "🧪", label: "Lab Reports", badge: 2 },
    { id: "twin", icon: "🤖", label: "Health Twin" },
    { id: "summary", icon: "📊", label: "Summary" },
    { id: "profile", icon: "👤", label: "My Profile" },
  ];

  const renderPage = () => {
    switch (nav) {
      case "dashboard": return <Dashboard user={user} onNav={setNav} />;
      case "reports": return <LabReports />;
      case "twin": return <HealthTwin user={user} />;
      case "summary": return <HealthSummary />;
      case "profile": return <Profile user={user} onSave={setUser} />;
      default: return null;
    }
  };

  return (
    <>
      <style>{STYLES}</style>
      <div className="app">
        <div className="sidebar">
          <div className="sidebar-logo">
            <div className="logo-mark">
              <div className="logo-icon">🌊</div>
              <div>
                <div className="logo-text">Nadi</div>
                <div className="logo-sub">Health AI</div>
              </div>
            </div>
          </div>

          <div className="sidebar-user" onClick={() => setNav("profile")}>
            <div className="user-avatar">{user.name[0]}</div>
            <div className="user-name">{user.name}</div>
            <div className="user-meta">{user.age}y · {user.bloodGroup} · {user.city}</div>
            <div className="health-score-mini">
              <div className="score-bar-bg">
                <div className="score-bar-fill" style={{ width: `${user.healthScore}%` }} />
              </div>
              <div className="score-val">{user.healthScore}</div>
            </div>
          </div>

          <nav className="nav">
            <div className="nav-section">Navigation</div>
            {navItems.map(item => (
              <div key={item.id} className={`nav-item ${nav === item.id ? "active" : ""}`}
                onClick={() => setNav(item.id)}>
                <span className="nav-icon">{item.icon}</span>
                <span>{item.label}</span>
                {item.badge && <span className="badge" style={{ marginLeft: "auto" }}>{item.badge}</span>}
              </div>
            ))}
          </nav>

          <div className="sidebar-footer">
            v1.0 · Connected via WhatsApp<br />
            <span style={{ color: "var(--teal)" }}>● </span>Twilio Active
          </div>
        </div>

        <main className="main">
          {renderPage()}
        </main>
      </div>
    </>
  );
}
