# Atelier Studio — FlagPlan E-Commerce Demo Storefront

**Atelier Studio** is a standalone consumer hardware e-commerce storefront living in `demo-store/` alongside `client/` and `server/`. It connects live to **FlagPlan** for Flagsmith flag evaluation and fetches real product listings and photography from a public products API configured via `.env`.

---

## Feature Flag Bindings (Flagsmith via FlagPlan)

| Flag Name | When `ON` | When `OFF` |
| --- | --- | --- |
| `new_checkout` | Unified single-page express checkout | Classic 3-stage checkout (`Shipping` &rarr; `Payment` &rarr; `Confirm`) |
| `ai_recommendations` | Personalized *Curated For Your Setup* rail + Bag upsells based on user traits | Standard catalog order without recommendation rails |
| `dark_mode` | Unlocks Light / Dark theme switcher in navigation | Forces Light theme with locked indicator |
| `eu_pricing_banner` | Top VAT & Free EU Express bar + EUR/USD VAT toggle + EU badges | Standard USD pricing (`Tax calculated at checkout`) |
| `one_click_reorder` | Instant **Buy Again** buttons inside Order History drawer | Read-only past receipts without quick reorder controls |
| `referral_program` | Creator rewards banner + copyable referral code + `$25`/`€25` bag credit | Referral banners and bag credit controls hidden |
| `fast_search` | Instant fuzzy dropdown (`/` or `Ctrl+K`), live remote API search, latency badge | Classic submit-on-Enter catalog filter |

Any additional custom flags defined in your Flagsmith project also appear dynamically inside the **FlagPlan Live Inspector Drawer** with live evaluation reason and segment match info.

---

## Configuration (`.env`)

All URLs, API prefixes, product catalog endpoints, sync cadence, and server ports are loaded from `.env` (see `.env.example`):

- `VITE_APP_NAME`: Storefront title (`Atelier Studio`)
- `VITE_PORT`: Local dev/production port (`5174`)
- `VITE_FLAGPLAN_API_URL`: Running FlagPlan server base URL (`http://127.0.0.1:8787`)
- `VITE_API_PREFIX`: API proxy prefix (`/api`)
- `VITE_PRODUCTS_API_URL`: Real product catalog & image API (`https://dummyjson.com/products`)
- `VITE_PRODUCTS_API_CATEGORIES`: Comma-separated categories loaded on boot
- `VITE_FLAG_DATA_SOURCE`: `flagplan` (default) or `flagsmith_edge`
- `VITE_FLAGSMITH_API_URL`: Optional Flagsmith Edge endpoint for direct SDK mode
- `VITE_FLAGSMITH_DEFAULT_ENV_KEY`: Optional client-side environment key
- `VITE_DEFAULT_USER_ID`: Initial synthetic identity (`usr_0001`)
- `VITE_FLAG_POLL_INTERVAL_MS`: Background sync interval in milliseconds when Auto-Sync is enabled (`15000`)
- `VITE_AUTO_POLL_ENABLED`: `false` by default (manual refresh + skeleton loaders, toggleable in the dock)

Only read/trace FlagPlan endpoints (`/api/flagsmith/overview?refresh=1`, `/api/identities`, `/api/trace`) or public Client Environment keys are used; private Flagsmith management tokens never enter `demo-store`.

---

## Run Locally

### 1. Start the FlagPlan Server (from `../server`)
Ensure FlagPlan is running on `http://127.0.0.1:8787`:
```bash
cd ../server
npm start
```

### 2. Start Atelier Studio (Development Mode)
```bash
cd ../demo-store
cp .env.example .env   # Already pre-created for local development
npm install
npm run dev
```
Open **http://localhost:5174**.

### 3. Production Build & Serve
```bash
cd demo-store
npm run build
npm run lint
npm start
```
