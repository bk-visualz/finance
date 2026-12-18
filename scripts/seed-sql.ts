/**
 * Turns data/seed.json into SQL INSERTs owned by one Supabase auth user.
 * Usage: npx tsx scripts/seed-sql.ts <auth-user-uuid> [in=data/seed.json] [outDir=data/sql]
 * Writes numbered .sql files (each well under 1 MB) to run in order in the Supabase SQL editor.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { FinanceData } from "../src/lib/types";

const [, , userId, input = "data/seed.json", outDir = "data/sql"] = process.argv;
if (!/^[0-9a-f-]{36}$/i.test(userId ?? "")) {
  console.error("Usage: npx tsx scripts/seed-sql.ts <auth-user-uuid>");
  process.exit(1);
}
const d: FinanceData = JSON.parse(readFileSync(input, "utf8"));

const lit = (v: unknown): string => {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (Array.isArray(v)) return `array[${v.map(lit).join(",")}]::text[]`;
  return `'${String(v).replace(/'/g, "''")}'`;
};
function inserts(table: string, cols: string[], rows: Record<string, unknown>[], chunk = 300) {
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += chunk) {
    const vals = rows.slice(i, i + chunk).map((r) => `(${[lit(userId), ...cols.map((c) => lit(r[c]))].join(",")})`);
    out.push(`insert into ${table} (user_id,${cols.join(",")}) values\n${vals.join(",\n")};`);
  }
  return out;
}

const p = d.profile;
// categories: parents first so the self-reference resolves
const cats = [...d.categories].sort((a, b) => Number(Boolean(a.parent_id)) - Number(Boolean(b.parent_id)));
const parts: string[] = [
  `insert into profiles (user_id,display_name,currency,date_format,start_year,start_month,week_starts_on) values (${[userId, p.display_name, p.currency, p.date_format, p.start_year, p.start_month, p.week_starts_on].map(lit).join(",")}) on conflict (user_id) do update set display_name=excluded.display_name, currency=excluded.currency, start_year=excluded.start_year, start_month=excluded.start_month;`,
  ...inserts("accounts", ["id", "name", "kind", "source", "opening_balance", "sort_order", "archived"], d.accounts as never),
  ...inserts("categories", ["id", "name", "bucket", "parent_id", "expense_type", "income_type", "account_id", "enabled", "sort_order"], cats as never),
  ...inserts("account_snapshots", ["id", "account_id", "date", "value"], d.snapshots as never),
  ...inserts("bills", ["id", "name", "amount", "amount_paid", "due_date", "repeat_rule"], d.bills as never),
  ...inserts("goals", ["id", "name", "target", "saved", "start_date", "due_date"], d.goals as never),
  ...inserts("transactions", ["id", "date", "description", "amount", "account_id", "bucket", "category_id", "tags", "status", "is_subscription", "bill_id", "goal_id", "source"], d.transactions as never),
  ...inserts("budgets", ["month", "category_id", "amount"], d.budgets as never),
  ...inserts("rules", ["id", "name", "match_field", "match_op", "match_value", "set_bucket", "set_category_id", "set_subscription", "set_status", "enabled", "sort_order"], d.rules as never),
];

mkdirSync(outDir, { recursive: true });
let file = 0,
  buf = "";
const flush = () => {
  if (!buf) return;
  writeFileSync(`${outDir}/${String(++file).padStart(2, "0")}.sql`, buf);
  buf = "";
};
for (const s of parts) {
  if (buf.length + s.length > 400_000) flush();
  buf += s + "\n";
}
flush();
console.log(`Wrote ${file} SQL file(s) to ${outDir}/`);
