# FlagPlan

**Preview it, ship it, explain it.**

FlagPlan is a pre-flight blast-radius simulator, AI safety reviewer, and identity debugger for **Flagsmith** (built for ToggleWars Track 02: AI Agents and Feature Flags).

Instead of flipping feature flags blindly in production, FlagPlan lets you describe a rollout in plain English, preview the exact user impact across 1,200 simulated identities in real time, review an automated Gemini safety assessment, and apply changes live to Flagsmith behind a human-in-the-loop approval gate.

---

## Key Features

- **Natural Language Rollout Agent (`POST /api/agent/prompt`)**: Translate plain-English feature requests (e.g. *"Roll out new_checkout to 30% of paying customers"*) into concrete flag, segment, and rollout exposure configurations using `@google/genai` (`gemini-3.5-flash-lite`).
- **Interactive Population Matrix (`1,200` Identities)**: High-performance HTML5 Canvas dot matrix showing who turns **ON** (Teal), **OFF** (Red), or remains **Unchanged** as you adjust flags, segment overrides, and staged rollout percentages (`1%–100%`).
- **Segment Cohort Penetration**: Real-time breakdown across segments (`paying_customers`, `eu_users`, `beta_testers`, `subscribers_10pct`).
- **Gemini Release Safety Assessment (`POST /api/ai-review`)**: Structured blast-radius hazard index (`0–100`), executive verdict, operational hazards, and a 3-phase rollout schedule.
- **Safe Mode Gate & Flagsmith v2 Versioning (`POST /api/flagsmith/apply`)**: Requires explicit human sign-off before publishing changes live to Flagsmith via the Management API (supports both legacy environments and Flagsmith Feature Versioning v2 draft-and-publish flows).
- **FlagTrace Identity Inspector (`POST /api/trace` & `POST /api/trace/explain`)**: Look up any user identity to view evaluated flag states, exact rule decisions, and a plain-English Gemini explanation.

---

## Architecture

```
Browser (React + Vite + Tailwind CSS v4)
   │
   │  /api/... (Management tokens & AI keys never reach the browser)
   ▼
Express Server (server/src/index.js)
   ├── Simulation Engine (population.js, evaluator.js, diff.js)
   ├── Gemini Agent (@google/genai Interactions API - gemini-3.5-flash-lite)
   └── Flagsmith Client (Core Management API + v2 Versioning + @flagsmith/nodejs)
```

---

## Setup & Run Locally

### 1. Configure Environment Variables
Never commit `.env`. Copy `server/.env-example` (or `server/.env.example`) to `server/.env` and fill in your credentials:

```bash
cd server
cp .env-example .env
```

Required variables in `server/.env`:
- `FLAGSMITH_MANAGEMENT_TOKEN`: Organisation Settings &rarr; API Access key (kept strictly server-side)
- `FLAGSMITH_API_URL`: `https://api.flagsmith.com/api/v1` (or your self-hosted URL)
- `FLAGSMITH_PROJECT_NAME`: Exact case-sensitive name of your Flagsmith project
- `GEMINI_API_KEY`: API key from Google AI Studio (optional; falls back to heuristic rules if omitted)
- `PORT`: `8787`

### 2. Install Dependencies & Verify Connection

```bash
cd server
npm install
npm run verify
```

Optional — seed demo flags (`new_checkout`, `ai_recommendations`, `dark_mode`, `eu_pricing_banner`, `one_click_reorder`, `referral_program`, `fast_search`) and segments (`paying_customers`, `eu_users`, `beta_testers`, `subscribers_10pct`) into an empty project:

```bash
npm run seed
```

### 3. Build Frontend & Start the App

**Option A — Unified Server (Production Build):**
```bash
cd client
npm install
npm run build

cd ../server
npm start
```
Open **http://localhost:8787**.

**Option B — Separate Dev Servers (Hot Reload):**
```bash
# Terminal 1 (Backend)
cd server && npm run dev

# Terminal 2 (Frontend with /api proxy)
cd client && npm install && npm run dev
```
Open the Vite URL printed in Terminal 2 (typically **http://localhost:5173**).
