# FlagPlan

**Preview it, verify it, ship it safely.**

FlagPlan is a pre-flight blast-radius simulator, AI risk reviewer, and identity debugger for **Flagsmith** (built for ToggleWars Track 02: AI Agents and Feature Flags).

Instead of toggling feature flags blindly in production, FlagPlan previews exact impact across **1,200 simulated user identities**, cross-checks Flagsmith environment segment overrides, runs an AI safety review with rollback planning, enforces a **server-side human approval proposal gate** before touching Flagsmith, and explains per-user flag evaluations in **FlagTrace**.

---

## Core Safety Guarantees

- **Preview-equals-Apply Lock (Version 1):** FlagPlan models every change as a strict canonical `Change` payload (`type`, `featureId`, `envApiKey`, `enabled`, `segmentId`, `rolloutPercentage`). Live writes are gated to `ENV_DEFAULT` at `100%` with no segment override; segment overrides and partial rollouts (`1%–99%`) remain strictly **preview-only** with Apply disabled so the server can never push a wider or different change than what you previewed.
- **Server-Side Proposal & Approval Gate:** Direct `/api/flagsmith/apply` is gone. Applying creates a short-lived single-use proposal (`POST /api/proposals`, 10-minute TTL). Execution (`POST /api/proposals/:id/approve`) verifies `ADMIN_PIN` via constant-time SHA-256 comparison (`x-admin-pin`), checks for external Flagsmith state drift (`409 Conflict` if someone changed the flag externally), pushes to Flagsmith, logs to `server/data/audit.json`, and supports **one-click Revert** (`POST /api/proposals/:id/revert`).
- **Hardened Server & Prompt Isolation:** Built with `helmet` strict CSP headers, `express-rate-limit` (`360/min` API, `10/min` AI routes), strict `zod` request schemas, `50kb` JSON limits, `127.0.0.1` loopback binding by default, `DEMO_MODE=true` read-only kill switch (`403`), `<untrusted_input>` prompt delimiters, and server-side validation that AI suggestions map only to real Flagsmith feature and segment IDs.

---

## Key Features

- **Natural Language Rollout Agent (`POST /api/agent/prompt`):** Translates plain-English intent into validated feature, segment, and exposure settings using `@google/genai` (`gemini-3.5-flash-lite`) with graceful rule-based fallback. Every AI card explicitly indicates **`Gemini`** vs **`Rule-based fallback`**.
- **Simulated Population Matrix (`1,200` Identities):** Smooth HTML5 Canvas visualization showing **Turning ON**, **Turning OFF**, **Unchanged ON**, and **Unchanged OFF** cohorts with live hover inspection and click-to-inspect into FlagTrace.
- **Segment Cohort Breakdown:** Computes net impact and penetration across your Flagsmith segments (e.g., `paying_customers`, `eu_users`, `beta_testers`, `subscribers_10pct`).
- **AI Risk Assessment, Rollout Ladder & PR Summary (`POST /api/ai-review`):** Generates blast-radius risk scores (`0–100`), operational hazards, an interactive 3-phase Rollout Ladder checklist with phase preview shortcuts, and one-click **Copy PR** Markdown export.
- **FlagTrace Identity Inspector (`POST /api/trace`, `POST /api/trace/explain`):** Looks up any user identity across Flagsmith's environment document and explains in plain English why each rule or override won.
- **Environment Drift Matrix & Sync (`DriftView`):** Compares flag states across Flagsmith environments side-by-side and preloads a **Plan Sync** change directly into FlagPlan.
- **Activity & Revert Audit Trail (`GET /api/activity`):** Displays approved, rejected, and reverted proposals with actor timestamps and one-click rollback.
- **Command Palette (`Cmd+K` / `Ctrl+K`):** Jump quickly between views, switch features, or inspect specific user identities.

---

## Flagsmith Features Used

FlagPlan integrates directly with the **Flagsmith Core Management API** (using `Authorization: Api-Key`, kept strictly on the server):

- **Projects, Environments & Feature Flags:** Reads project topology, environment API keys, and feature states.
- **Environment Document (`/environments/{api_key}/document/`):** Fetches real segment definitions, rules (`ALL` / `ANY` / `NONE`), and environment segment overrides (falling back to `/featurestates/` when needed).
- **Flagsmith Feature Versioning v2:** Automatically detects `use_v2_feature_versioning` environments to create a draft version, update its feature state, and publish it cleanly—while supporting legacy `featurestates` `PATCH` on v1 environments.

> [!NOTE]
> **Simulation Hashing Disclaimer:** Percentage rollout buckets in FlagPlan's 1,200-user simulator are computed locally using FlagPlan's own deterministic MD5 hashing rather than calling Flagsmith's SDK evaluation engine per simulated user. Always verify final percentage splits against Flagsmith SDK behavior in staging.

---

## Architecture

```
Browser (React 19 + Vite + Tailwind CSS v4 + lucide-react)
   │   Tokens, API keys, and ADMIN_PIN never enter the browser bundle
   ▼
Express 5 Server (server/src/index.js & app.js — 127.0.0.1:8787)
   ├── Security & Validation (helmet, express-rate-limit, zod schemas)
   ├── Proposal Gate & Audit Log (proposals.js -> server/data/audit.json)
   ├── Simulation Engine (population.js, evaluator.js, diff.js)
   ├── AI Agent (@google/genai Interactions API: gemini-3.5-flash-lite + fallback)
   └── Flagsmith Client (Management API, Environment Document, v2 Versioning)
```

---

## Setup & Run Locally

### 1. Configure Environment Variables

Never commit `.env`. Copy `server/.env.example` (or `server/.env-example`) to `server/.env`:

```bash
cd server
cp .env.example .env
```

Variables in `server/.env`:

- `FLAGSMITH_MANAGEMENT_TOKEN`: Flagsmith Organisation Settings &rarr; API Access key *(required, server-only)*
- `FLAGSMITH_API_URL`: `https://api.flagsmith.com/api/v1` (or your self-hosted Flagsmith API URL)
- `FLAGSMITH_PROJECT_NAME`: Exact case-sensitive Flagsmith project name
- `GEMINI_API_KEY`: Google AI Studio API key *(optional; falls back cleanly to local heuristics if unset)*
- `ADMIN_PIN`: Secret PIN required in `x-admin-pin` when approving or reverting live changes *(required for write operations unless `DEMO_MODE=true`)*
- `DEMO_MODE`: Set `true` for read-only demos (`approve` / `revert` return `403`)
- `HOST`: Defaults to `127.0.0.1`
- `PORT`: Defaults to `8787`

### 2. Install Dependencies & Verify Connection

```bash
cd server
npm install
npm run verify
```

Optional — seed sample flags and segments into a fresh Flagsmith project:

```bash
npm run seed
```

### 3. Run Tests & Security Checks

Run the offline unit and mock-Flagsmith integration test suite (`node --test`):

```bash
cd server
npm test
```

### 4. Build Frontend & Start Unified Server

```bash
cd client
npm install
npm run build
npm run lint

cd ../server
npm start
```

Open **http://127.0.0.1:8787**.

For hot-reload frontend development during coding:

```bash
# Terminal 1 (API + Flagsmith proxy)
cd server && npm run dev

# Terminal 2 (Vite dev server)
cd client && npm run dev
```
