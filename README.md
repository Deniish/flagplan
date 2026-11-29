# FlagPlan

**Preview it, approve it, explain it — before production sees it.**

FlagPlan is a pre-flight feature flag simulator, AI risk reviewer, identity debugger, and PIN-gated deployment guardrail for **Flagsmith**, paired with **Atelier Studio** (`demo-store/`), a live e-commerce storefront that reflects your Flagsmith changes in real time.

---

## Understanding the Concepts

### What is a Feature Flag?
A **feature flag** (or feature toggle) separates *deploying code* from *releasing functionality*. Instead of redeploying builds to turn a feature on or off, your application reads a remote flag state (`true`/`false`, plus configuration values) at runtime so teams can:
- Ship dark code safely and enable features for internal testers first (`beta_testers`)
- Roll out gradually to specific user cohorts (`paying_customers`, `eu_users`) or percentage slices (`10%` canary)
- Instantly kill-switch a broken checkout or search feature without rolling back a deployment

### What is Flagsmith?
**Flagsmith** is an open-source feature flag and remote configuration platform that organizes releases across **Organisations**, **Projects**, **Environments** (e.g., `Production`, `Development`), **Features**, and **Segments** (rule sets based on user traits and percentage splits). Flagsmith exposes both a Management REST API (for editing flag definitions) and Client/Edge SDK APIs (for evaluating flags for end users).

### What is FlagPlan?
**FlagPlan** sits safely in front of Flagsmith as a release control plane:
1. **Simulates blast radius** across **1,200 user identities** before any production write happens.
2. **Evaluates risk with AI** (`gemini-3.5-flash-lite` + deterministic fallback) and generates a 3-phase rollout ladder.
3. **Requires human approval** via a single-use server proposal and **Admin PIN** (blocking partial/segment previews from accidental live pushes).
4. **Explains individual evaluations** in **FlagTrace**, compares environments in **Drift**, and records reversible history in **Activity**.
5. **Verifies live behavior** inside the companion **Atelier Studio** storefront (`demo-store/`), where all 7 starter flags visibly reshape the shopping experience.

---

## Setup Steps

### Prerequisites
- **Node.js 20+** and **npm**
- A **Flagsmith** account (`https://app.flagsmith.com`) with an Organisation API Management Key (`Organisation Settings -> API Access`) — you can configure credentials either in `server/.env` or directly in the browser via FlagPlan's `/register` BYOK setup.
- Optional: A **Google AI Studio** key (`https://aistudio.google.com/apikey`) for `GEMINI_API_KEY` (FlagPlan falls back cleanly to deterministic rule-based heuristics when unset).

### 1. Clone the Repository (`main` branch)
```bash
git clone -b main https://github.com/Deniish/flagplan.git
cd flagplan
```

### 2. Configure Environment Files (Optional if using In-App `/register`)
> **Never commit `.env` files.** Root, `client/`, `server/`, and `demo-store/` `.gitignore` rules exclude all `.env`, `node_modules`, `dist/`, and `server/data` artifacts.

Create `server/.env` from [`server/.env-example`](server/.env-example):
```bash
cd server
cp .env-example .env
```
Edit `server/.env`:
- `FLAGSMITH_MANAGEMENT_TOKEN`: Flagsmith Organisation Management API key *(backend only; never exposed to browser)*
- `FLAGSMITH_API_URL`: `https://api.flagsmith.com/api/v1` (or self-hosted Flagsmith API base URL)
- `FLAGSMITH_PROJECT_NAME`: Exact case-sensitive Flagsmith project name
- `GEMINI_API_KEY`: Google AI Studio key *(optional)*
- `ADMIN_PIN`: Secret PIN required for approving and reverting live Flagsmith changes
- `DEMO_MODE`: Set `true` to disable all write operations (`approve` / `revert` return `403`)
- `HOST` / `PORT`: Defaults to `127.0.0.1` and `8787`

Create `demo-store/.env` from [`demo-store/.env.example`](demo-store/.env.example):
```bash
cd ../demo-store
cp .env.example .env
```
Key defaults in `demo-store/.env`:
- `VITE_APP_NAME=Atelier Studio`
- `VITE_PORT=5174`
- `VITE_FLAGPLAN_API_URL=http://127.0.0.1:8787`
- `VITE_API_PREFIX=/api`
- `VITE_PRODUCTS_API_URL=https://dummyjson.com/products`

### 3. Install Dependencies
```bash
cd ../server && npm install
cd ../client && npm install
cd ../demo-store && npm install
```

### 4. (Optional) Verify Flagsmith Connection & Seed Starter Flags
```bash
cd ../server
npm run verify   # Confirms Flagsmith token, project, features & segments
npm run seed     # Seeds 7 starter flags & 4 segments into your Flagsmith project
```

### 5. Build Frontends & Start Both Servers
Build **FlagPlan UI** (`client/`) and **Atelier Studio** (`demo-store/`):
```bash
cd ../client && npm run build
cd ../demo-store && npm run build
```

Run **FlagPlan** (`http://127.0.0.1:8787`) and **Atelier Studio Demo Site** (`http://127.0.0.1:5174`) in separate terminals:
```bash
# Terminal 1 — FlagPlan API Proxy + App Server
cd server
npm start

# Terminal 2 — Atelier Studio Companion Storefront
cd demo-store
npm start
```
For hot-reload frontend development, use `npm run dev` in `server/`, `client/`, and `demo-store/`.

### 6. Run Tests & Linters
```bash
cd server && npm test                      # Offline unit & mock-Flagsmith integration suite
cd ../client && npm run lint && npm run build
cd ../demo-store && npm run lint && npm run build
```

---

## How We Used Flagsmith

FlagPlan communicates exclusively with Flagsmith from the Express backend (`server/src/flagsmith.js`). Management tokens and secrets never enter client bundles:

1. **Project & Organisation Management**:
   - Reads `/projects/` and `/organisations/` to resolve project metadata and owner/user permissions (`/organisations/{id}/users/`, `/projects/{id}/user-permissions/`).
   - **Auto-Create & Auto-Seed during `/register`**: When a user enters a new `FLAGSMITH_PROJECT_NAME`, [`createOrGetProject`](server/src/flagsmith.js) creates the project in Flagsmith and automatically seeds the **7 starter flags** (`new_checkout`, `ai_recommendations`, `dark_mode`, `eu_pricing_banner`, `one_click_reorder`, `referral_program`, `fast_search`) and **4 segments** (`paying_customers`, `eu_users`, `beta_testers`, `subscribers_10pct`).
2. **Environment Document + Authoritative Feature State Fetching**:
   - Reads `/environments/{api_key}/document/` to load real segment definitions, rule groups (`ALL` / `ANY` / `NONE`), and environment segment overrides alongside `/environments/{api_key}/featurestates/` (ensuring Feature Versioning v2 changes appear immediately without Edge CDN lag).
3. **Flagsmith Feature Versioning v2 + Legacy v1 Support**:
   - Inspects `env.use_v2_feature_versioning`. When enabled, FlagPlan creates a draft feature version, updates the draft `/featurestates/{id}/`, and publishes the version atomically; on v1 environments, it issues `PATCH /environments/{envApiKey}/featurestates/{featureStateId}/`.
4. **Live Storefront Evaluation (`demo-store/`)**:
   - Proxies `/api/flagsmith/overview?refresh=1`, `/api/identities`, and `/api/trace` through FlagPlan (or supports public Flagsmith Edge SDK mode when `VITE_FLAG_DATA_SOURCE=flagsmith_edge`).

> [!NOTE]
> **Simulation Hashing Disclaimer:** Percentage rollout buckets in FlagPlan's 1,200-user simulator (`subscribers_10pct` and rollout sliders) are computed locally using FlagPlan's deterministic MD5 hashing (`server/src/evaluator.js`) rather than invoking Flagsmith SDK evaluation per simulated identity. Verify exact percentage splits against Flagsmith SDK behavior in staging.

---

## Every Feature of FlagPlan & Atelier Studio Explained

### 1. Public Landing Page (`/`)
- **Interactive Rollout Board (`RolloutBoard.jsx`)**: A 3D Three.js `InstancedMesh` matrix of **1,200 discs (`40×30`)** showing **On** (signal green, flipped 180°), **Eligible, not yet on** (slate grey), and **Not targeted** (dim graphite). Switch cohort pills (`All shoppers`, `Paying customers`, `EU users`, `Beta testers`), drag the rollout slider, or click the 7 starter flag dock buttons to preview live population reach.
- **Scroll-Linked 3-Beat Story (`StorySection.jsx`)**: Demonstrates *Preview it. Approve it. Explain it.* with a vertical blue progress trace spine between the beat cards and sticky demo stage that dynamically fills on scroll, checks off completed steps (`Preview` &rarr; `Approve` &rarr; `Explain`), includes a 1-second press-and-hold confirmation demo, and previews a `FlagTrace` evaluation card.
- **Capabilities Bento Grid & Signal-Flag Identity (`CapabilitiesBento.jsx`)**: Showcases FlagPlan's 6 core capabilities alongside deterministic Toggle-Wars pixel waving flags generated from each flag name (`client/src/utils/signalGlyph.jsx`), plus auth-aware navigation (`Log in` / `Get started`, or `Open dashboard` when signed in).

### 2. Encrypted BYOK Onboarding (`/register`), Login (`/login`) & Session Lock
- **BYOK Registration (`/register`)**: Bring your own Flagsmith Management Token, API URL, Project Name, optional Gemini API Key, Admin PIN (with confirmation check), and runtime options (`DEMO_MODE`, `HOST`, `PORT`). Autofilled fields stay locked with muted styling and a pencil toggle until clicked. Credentials are encrypted with **AES-256-GCM** inside an `HttpOnly` cookie (24-hour TTL), decrypted strictly in server RAM per request, and never written to disk or databases.
- **Workspace Login & Owner Menu (`/login` & `UserMenu.jsx`)**: Validates Flagsmith project/owner username + Admin PIN via `/api/auth/login`. The dashboard header displays current Flagsmith project owner metadata and a **Logout** confirmation dialog.
- **Cross-App Session Enforcement**: Logging out of FlagPlan returns `/api/auth/session` (`sessionEnded: true`) and HTTP `401 SESSION_ENDED` across FlagPlan APIs, immediately closing the connected Atelier Studio Demo Site with an **`ERROR: SESSION_ENDED`** screen until you log back in.

### 3. Dashboard — Rollout Planning & Safety Controls (`/dashboard`)
- **Plan View (`DotMatrix` + `SegmentImpactBar`)**: Simulates `1,200` synthetic user identities on a canvas matrix (`Turning ON`, `Turning OFF`, `Unchanged ON`, `Unchanged OFF`) with segment impact breakdown bars. Click any individual dot to jump straight to that identity in FlagTrace.
- **AI Rollout Planner (`POST /api/agent/prompt`)**: Translates natural-language prompts (e.g., *"Enable `new_checkout` for `paying_customers`"*) into validated feature/segment/percentage settings using `@google/genai` (`gemini-3.5-flash-lite`) with rule-based fallback and `<untrusted_input>` prompt-injection delimiters.
- **AI Risk Review & Rollout Ladder (`POST /api/ai-review`)**: Computes a `0–100` blast-radius risk score, lists operational hazards, provides an interactive 3-phase rollout ladder with phase preview shortcuts, and exports a Markdown **Copy PR Summary** (`Gemini` vs `Rule-based fallback` explicitly labeled).
- **Preview-equals-Apply Lock & Admin PIN Approval (`ApplyModal`)**: Live Flagsmith writes are restricted to `ENV_DEFAULT` at `100%` (segment overrides and partial rollouts stay safely preview-only). Clicking **Propose Change** creates a single-use 10-minute server proposal (`POST /api/proposals`); executing it (`POST /api/proposals/:id/approve`) verifies your `ADMIN_PIN` via constant-time SHA-256 hash comparison, checks for external Flagsmith drift (`409 Conflict`), enforces `DEMO_MODE` (`403` when read-only), and pushes to Flagsmith.
- **FlagTrace Identity Debugger (`FlagTraceView`)**: Evaluates all flags for any identity (`usr_0001`–`usr_1200`), displaying the exact winning step (*Environment Default*, *Segment Override* priority, or *Rollout Bucket*) plus a plain-English AI explanation (`POST /api/trace`, `POST /api/trace/explain`).
- **Environment Drift & Sync (`DriftView`)**: Compares live flag states across all Flagsmith environments side-by-side and preloads differences into the planner via **Plan Sync**.
- **Activity Audit Log & One-Click Revert (`ActivityView`)**: Persists every approved, rejected, or reverted change in `server/data/audit.json` (`GET /api/activity`) with Admin PIN-gated **Revert** (`POST /api/proposals/:id/revert`).
- **Workspace Ergonomics**: Global Command Palette (`Ctrl+K` / `Cmd+K`), resizable/draggable workspace panels (`WorkspaceLayout`), Light/Dark theme + Toggle-Wars pixel skin modal (`ThemeToggleSwitch`), and a sidebar shortcut link to launch **Demo Site** (`http://127.0.0.1:5174/`).

### 4. Live E-Commerce Companion — Atelier Studio (`demo-store/`, Port `5174`)
- **Single-Line Navbar + Integrated FlagPlan Live Bar**: Brand logo on the left, live FlagPlan controls (`FlagPlan Live`, `Production | Development` switcher, persona selector, `Manual`/`Auto` polling toggle, `Refresh`, and `Flags` inspector drawer button) integrated in the top bar alongside center-right Search, Orders, Dark Mode, and Cart.
- **Thin Green/Blue Flag Highlight Rectangles (`FlagHighlightBox`)**: Visually outlines flag-driven UI elements across the storefront—**thin green rectangles** when the controlling flag is `ON` and **thin blue rectangles** when `OFF`, revealing the exact `flag_name · ON/OFF` badge on hover:
  - `new_checkout`: 1-page Express Checkout vs 3-step Classic Checkout (`Bag` button & Checkout drawer)
  - `ai_recommendations`: Personalized *Curated For Your Setup* row + Bag upsells (with OFF placeholder panel)
  - `dark_mode`: Theme toggle switcher vs locked Light indicator in navbar
  - `eu_pricing_banner`: Top EU VAT & EUR/USD currency bar vs Standard USD pricing notice
  - `one_click_reorder`: Instant **Buy Again** buttons in Orders drawer (and navbar `Orders` trigger)
  - `referral_program`: Creator `$25`/`€25` referral banner + Bag credit toggle (with OFF placeholder panel)
  - `fast_search`: Instant `/` / `Ctrl+K` fuzzy search dropdown + latency readout vs Enter-to-submit search

---

## Architecture & Security Overview

```
Browser (FlagPlan Client :8787  <── Shared Origin Cookies ──>  Atelier Studio :5174)
   │   Management API keys, Gemini keys & Admin PIN never leave server RAM / HttpOnly vault
   ▼
Express 5 API Server & Proxy (server/src/app.js — 127.0.0.1:8787)
   ├── Helmet Strict CSP + Loopback Bind + Express Rate Limiting (360/min API, 10/min AI)
   ├── AES-256-GCM HttpOnly Cookie Vault (cryptoVault.js, 24h TTL, zero disk secret storage)
   ├── Zod Request Validation + Canonical Change Lock + SHA-256 Admin PIN Verification
   ├── Deterministic Evaluator & Simulator (population.js, evaluator.js, diff.js)
   ├── Proposal Gate & Audit History (proposals.js -> server/data/audit.json)
   ├── Gemini Interactions Agent (gemini.js -> gemini-3.5-flash-lite + rule fallback)
   └── Flagsmith Management Client (flagsmith.js -> v1 Feature States & v2 Versioning)
```
