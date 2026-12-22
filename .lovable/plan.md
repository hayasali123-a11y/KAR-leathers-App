# CDS CHISTY — Business Management PWA

You picked "everything," which is realistically 3–4 large iterations. I'll ship it in phases so each phase is usable on its own. This plan covers Phase 1 in detail and outlines the rest.

## Tech
- Lovable Cloud (Supabase) for auth, Postgres, realtime, storage
- TanStack Start (already scaffolded)
- IndexedDB via `idb` + custom sync queue → Supabase (last-write-wins)
- `vite-plugin-pwa` for installable + offline (guarded per PWA skill)
- Web Bluetooth ESC/POS for 58/80mm thermal, browser `window.print()` fallback
- Brand: clean, mobile-first, single-hand counter usage

## Phase 1 — Foundations + POS core (this turn)
1. Enable Lovable Cloud.
2. Schema + RLS (migration):
   - `profiles`, `app_role` enum (`admin`,`staff`), `user_roles`, `has_role()` SECURITY DEFINER
   - `customers`, `inventory_items`, `stock_movements`
   - `tokens` (with daily-reset numbering via `token_counters(date)`)
   - `sales`, `sale_items`, `payments`
   - `expenses`, `day_closes`
   - Trigger: auto-grant `admin` role to verified `mohamedhayasaligurdezi@gmail.com`
3. Auth: `/auth` route (email/password + magic link), `_authenticated/` gate
4. App shell w/ sidebar: Dashboard, POS, Tokens, Inventory, Customers, Ledger, Settings
5. Dashboard: today's tokens, inventory value, customer count, today's cash/digital totals (realtime)
6. Tokens: create, queue view, status updates, browser print slip
7. Inventory: CRUD, stock in/out with reason, low-stock alerts, valuation report
8. Customers: CRUD, search, CSV export, purchase history
9. POS: cart, discount, payment method, create sale + auto-ledger, browser-print receipt
10. Ledger: daily summary, manual expense/income, date-range report, day-close lock
11. Staff role gating (RLS + UI hiding of financials/deletes)
12. PWA manifest + icons (installable)

## Phase 2 — Offline sync
- IndexedDB tables mirroring Supabase
- Write queue with `updated_at` LWW resolution
- Sync status pill (Synced / Syncing / Offline · N pending)
- Guarded service worker (per PWA skill) — network-first HTML, cache-first hashed assets

## Phase 3 — Thermal printer
- Web Bluetooth ESC/POS driver (58/80mm), printer settings page
- Graceful fallback to browser print when unsupported (iOS Safari)
- Inventory label printing, token slip, receipt formats

## Phase 4 — Polish
- PDF exports (customers/inventory/ledger)
- Weekly/monthly report views
- Additional staff invite flow

## Details (technical)
- Numbering: `token_counters(date PK, last_no INT)` incremented in a Postgres RPC to guarantee uniqueness; format `T-0001`.
- Money: all amounts stored as `numeric(12,2)`.
- Realtime: subscribe to `tokens`, `sales`, `expenses` on the dashboard.
- Roles: never trust client; every sensitive query gated by `has_role(auth.uid(),'admin')` in RLS.
- Admin bootstrap: trigger on `auth.users` insert + email_confirmed_at update inserts admin role only when `email = 'mohamedhayasaligurdezi@gmail.com'` AND `email_confirmed_at IS NOT NULL`.

## What Phase 1 will NOT yet include
- Offline IndexedDB (Phase 2)
- Bluetooth thermal printing (Phase 3) — browser print works today
- CSV of ledger/PDF exports (Phase 4)

Reply "go" to start Phase 1, or tell me to adjust scope.
