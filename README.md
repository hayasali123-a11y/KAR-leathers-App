# Business Buddy

Build a full-stack business management web app (PWA — installable, works online and offline) called [YOUR COMPANY NAME] with the following features:

1. Authentication & Admin Access

Single super-admin account with full visibility over all data across the system.

Admin login email: mohamedhayasaligurdezi@gmail.com

Use Supabase Auth (email/password + optional magic link).

Admin dashboard shows a summary of: today's tokens issued, inventory value, customer count, and today's cash/accounts totals.

Support for additional staff/cashier logins later (role: staff) with restricted access (can create tokens, sell inventory, record transactions — but cannot delete records or see financial reports). Only the admin role sees everything.

2. Token Management

Generate sequential/unique tokens per customer visit or transaction (e.g., T-0001, resets daily or continues numbering — make this configurable).

Each token stores: token number, customer name/phone, date, time, service/item, amount, status (waiting/served/completed).

Ability to print token immediately on a receipt/thermal printer (58mm/80mm) as well as reprint from history.

Token queue/status screen so staff can mark tokens as served.

3. Inventory Management

Add/edit/delete inventory items: name, SKU, category, quantity, unit price, cost price, reorder level.

Stock in/stock out logging with reason (sale, purchase, damage, return, adjustment).

Low-stock alerts on the dashboard.

Print inventory item labels/tags and stock reports on the POS printer.

Inventory valuation report (total stock value at cost and at sale price).

4. Customer Data (CRM)

Store customer profile: name, phone, email (optional), address (optional), notes, join date.

Purchase/token history linked to each customer.

Search/filter customers by name or phone.

Export customer list (CSV).

5. POS & Printing

POS screen to create a sale: select customer (or walk-in), add inventory items or services, apply discount, calculate total, choose payment method (cash/card/UPI/other).

Print a receipt for every sale, and separately support printing just a token slip.

Support both:

Browser-based printing (works with any printer via print dialog) as the offline-safe default.

Web Bluetooth / WebUSB thermal printer integration (ESC/POS) as an enhanced option for 58mm/80mm thermal printers, with a graceful fallback to browser printing if unsupported.

6. Daily Accounts / Ledger

Auto-record every sale, stock purchase, and manual expense into a daily ledger.

Daily summary: total sales, total expenses, cash in hand, digital payments received, net total.

Manual entry option for expenses/income not tied to a sale (e.g., rent, salaries, misc.).

Date-range reports (daily, weekly, monthly) with totals, viewable and printable.

Close-of-day "day close" action that locks that day's entries for the admin's records.

7. Offline + Online Support (critical requirement)

Build as a Progressive Web App (PWA) with a service worker so it installs on phone/tablet/desktop like a native app.

All core actions (create token, add sale, add customer, adjust stock) must work fully offline, storing data in local IndexedDB.

When connectivity returns, automatically sync local changes to the Supabase backend, resolving conflicts by "last write wins" with a visible sync status indicator (Synced / Syncing / Offline — X changes pending).

Admin's live dashboard reflects synced data from all devices/locations in real time when online.

8. General Requirements

Clean, simple, mobile-friendly UI — usable on a phone at a counter as well as a desktop in the office.

Multi-device: same login usable on any device, data always centralized under the admin's account once synced.

Use Supabase for backend (auth, database, storage) since it pairs natively with Lovable.

Include basic data backup/export (CSV/PDF export of customers, inventory, and accounts).

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://cdschisty.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/ac235171-36a8-4e43-962d-1918a2b054ad).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
