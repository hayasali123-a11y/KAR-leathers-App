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
