# Finance

A personal budgeting and net-worth app, rebuilt from MapYourFinance (shut down 17 Jan 2027).
Next.js + Tailwind + Recharts on the front end, Supabase (Postgres + Auth + row-level security) for data, Vercel for hosting.

## How the numbers work

Every dollar lands in one of five buckets: **Income, Expenses, Savings, Debt Payments, Transfers**.

- Income and Expenses are the sum of categorised, posted transactions.
- Savings, Debt and Transfer categories each link to an account. Their monthly figure is that account's balance change for the month.
  This means *income − expenses = savings + debt + transfers*. When the two sides match, the month shows as **Fully allocated**.
- Account balance = opening balance + all posted transactions. Investment and asset accounts use monthly value snapshots instead,
  and the last value carries forward to later months.
- Net worth = all account balances (debts are negative).

## Pages

Dashboard (Overview, Monthly Breakdown) · Analytics · Budgets (year grid, monthly budget) · Categories · Accounts ·
Transactions (Posted, Pending, Excluded, Rules, CSV import) · Subscriptions · Bills · Goals · Settings

## Run locally (preview mode, no Supabase)

```bash
npm install
npx tsx scripts/import-mapyourfinance.ts "My Budget data 2026-12-18.xlsx"   # writes data/seed.json
npm run dev
```

When `NEXT_PUBLIC_SUPABASE_URL` isn't set, the app reads and writes `data/seed.json`. `data/` is git-ignored, so your financial data never gets committed.

## Connect Supabase

1. Run `supabase/migrations/0001_init.sql` on the project.
2. In Authentication, add your user (email + password) and turn off public sign-ups.
3. Load your data: `npx tsx scripts/seed-sql.ts <your auth user id>`, then run the files in `data/sql/` in order.
4. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key. Add the same two variables in Vercel.
