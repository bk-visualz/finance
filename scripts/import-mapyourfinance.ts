/**
 * Converts a MapYourFinance export ("My Budget data YYYY-MM-DD.xlsx") into this app's
 * FinanceData JSON. Usage:
 *   npx tsx scripts/import-mapyourfinance.ts "<path to xlsx>" [out=data/seed.json]
 *
 * Mapping notes
 * - Rows dated 1970-01-01 are opening balances (MYF stores them that way, whatever their type).
 * - "investment" rows with a real date are month value snapshots for investment accounts.
 * - Savings / debt / transfer categories are linked to the account of the same name.
 */
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import * as XLSX from "xlsx";
import type { Account, AccountKind, Bucket, Category, FinanceData, Transaction } from "../src/lib/types";

const [, , input, out = "data/seed.json"] = process.argv;
if (!input) {
  console.error("Usage: npx tsx scripts/import-mapyourfinance.ts <export.xlsx> [out.json]");
  process.exit(1);
}

const wb = XLSX.readFile(input, { cellDates: true });
type Row = Record<string, unknown>;
const sheet = (name: string): Row[] => (wb.Sheets[name] ? XLSX.utils.sheet_to_json<Row>(wb.Sheets[name], { defval: null }) : []);
const str = (v: unknown) => (v == null ? "" : String(v).trim());
const yes = (v: unknown) => str(v).toLowerCase() === "yes";
const iso = (v: unknown) => {
  if (v instanceof Date) {
    // xlsx gives local-midnight dates; shift by the timezone offset to keep the calendar day
    const d = new Date(v.getTime() - v.getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 10);
  }
  const s = str(v);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
const num = (v: unknown) => (v == null || v === "" ? null : Number(v));
const BUCKET: Record<string, Bucket> = { income: "income", expense: "expense", saving: "saving", debt: "debt", transfer: "transfer" };

/* accounts */
const accounts: Account[] = sheet("Accounts").map((r, i) => ({
  id: randomUUID(),
  name: str(r.Name),
  kind: (str(r.Type) || "cash") as AccountKind,
  source: str(r.Source) || "manual",
  opening_balance: 0,
  sort_order: i,
  archived: false,
}));
const acctByName = new Map(accounts.map((a) => [a.name.toLowerCase(), a]));
const accountCategory = new Map(sheet("Accounts").map((r) => [str(r.Category).toLowerCase(), str(r.Name).toLowerCase()]));

/* categories */
const catRows = sheet("Categories");
const categories: Category[] = catRows.map((r, i) => {
  const bucket = BUCKET[str(r.Type)] ?? "expense";
  const name = str(r.Name);
  const linked = bucket === "saving" || bucket === "debt" || bucket === "transfer" ? acctByName.get(accountCategory.get(name.toLowerCase()) ?? name.toLowerCase()) : undefined;
  return {
    id: randomUUID(),
    name,
    bucket,
    parent_id: null,
    expense_type: (str(r["Expense type"]) || null) as Category["expense_type"],
    income_type: (str(r["Income type"]) || null) as Category["income_type"],
    account_id: linked?.id ?? null,
    enabled: yes(r.Enabled),
    sort_order: i,
  };
});
const catByName = new Map(categories.map((c) => [`${c.bucket}|${c.name.toLowerCase()}`, c]));
catRows.forEach((r, i) => {
  const group = str(r.Group);
  if (!group) return;
  const parent = catByName.get(`${categories[i].bucket}|${group.toLowerCase()}`);
  if (parent) categories[i].parent_id = parent.id;
});
// any income/expense group with no children of its own and no parent stays a group (empty) — fine.
const findCat = (name: string, bucket?: Bucket) => {
  const n = name.toLowerCase();
  if (bucket) return catByName.get(`${bucket}|${n}`) ?? categories.find((c) => c.name.toLowerCase() === n);
  return categories.find((c) => c.name.toLowerCase() === n);
};

/* transactions, opening balances, snapshots */
const transactions: Transaction[] = [];
const snapshots: FinanceData["snapshots"] = [];
let skipped = 0;
for (const r of sheet("Transactions")) {
  const date = iso(r.Date);
  const type = str(r.Type);
  const acct = acctByName.get(str(r.Account).toLowerCase());
  const amount = num(r.Amount);
  if (!date) {
    skipped++;
    continue;
  }
  if (date.startsWith("1970")) {
    if (acct && amount) acct.opening_balance = Math.round((acct.opening_balance + amount) * 100) / 100;
    continue;
  }
  if (type === "investment" || type === "asset") {
    if (acct && amount != null) snapshots.push({ id: randomUUID(), account_id: acct.id, date, value: amount });
    continue;
  }
  const bucket = BUCKET[type] ?? null;
  const cat = str(r.Category) ? findCat(str(r.Category), bucket ?? undefined) : undefined;
  const tags = str(r.Tags) ? str(r.Tags).split(/[,;]/).map((s) => s.trim()).filter(Boolean) : [];
  transactions.push({
    id: randomUUID(),
    date,
    description: str(r.Description),
    amount: amount ?? 0,
    account_id: acct?.id ?? null,
    bucket: cat?.bucket ?? bucket,
    category_id: cat?.id ?? null,
    tags,
    status: yes(r.Excluded) ? "excluded" : str(r.Posted) && !yes(r.Posted) ? "pending" : "posted",
    is_subscription: yes(r.Subscription),
    bill_id: null,
    goal_id: null,
    source: "import",
  });
}

/* budgets */
const budgets: FinanceData["budgets"] = [];
for (const r of sheet("Budgets")) {
  const m = str(r.Month);
  const c = findCat(str(r.Category));
  const amount = num(r.Amount) ?? 0;
  if (/^\d{4}-\d{2}$/.test(m) && c && amount) budgets.push({ month: `${m}-01`, category_id: c.id, amount });
}

/* bills & goals (skip blank placeholder rows) */
const bills: FinanceData["bills"] = sheet("Bills")
  .filter((r) => str(r.Name) || num(r.Amount))
  .map((r) => ({
    id: randomUUID(),
    name: str(r.Name),
    amount: num(r.Amount) ?? 0,
    amount_paid: num(r["Amount paid"]) ?? 0,
    due_date: iso(r["Due date"]),
    repeat_rule: "none",
  }));
const goals: FinanceData["goals"] = sheet("Goals")
  .filter((r) => str(r.Goal) || num(r.Target))
  .map((r) => ({ id: randomUUID(), name: str(r.Goal), target: num(r.Target) ?? 0, saved: num(r.Saved) ?? 0, start_date: iso(r.Start), due_date: iso(r.End) }));

const prof = sheet("Profile")[0] ?? {};
const startMatch = str(prof["Budget start"]).match(/([A-Za-z]{3})\s+(\d{4})/);
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const data: FinanceData = {
  profile: {
    user_id: "local",
    display_name: str(prof.Name),
    currency: str(prof.Currency) || "$",
    date_format: "dd/MM/yyyy",
    start_year: startMatch ? Number(startMatch[2]) : new Date().getFullYear(),
    start_month: startMatch ? MONTHS.indexOf(startMatch[1].toLowerCase()) + 1 : 1,
    week_starts_on: 0,
  },
  accounts,
  categories,
  snapshots,
  transactions: transactions.sort((a, b) => b.date.localeCompare(a.date)),
  budgets,
  rules: [],
  bills,
  goals,
};

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(data));
console.log(
  `Wrote ${out}: ${accounts.length} accounts, ${categories.length} categories, ${transactions.length} transactions, ` +
    `${snapshots.length} snapshots, ${budgets.length} budgets, ${bills.length} bills, ${goals.length} goals` +
    (skipped ? ` (${skipped} rows without a date skipped)` : ""),
);
