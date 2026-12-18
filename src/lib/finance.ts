import type { Account, Bucket, Category, FinanceData, Transaction } from "./types";

/* ---------- months ---------- */

export type MonthKey = string; // "2025-11"

export const monthKey = (d: string | Date): MonthKey =>
  typeof d === "string" ? d.slice(0, 7) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export function addMonths(m: MonthKey, n: number): MonthKey {
  const [y, mo] = m.split("-").map(Number);
  const t = y * 12 + (mo - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

export function monthRange(start: MonthKey, count = 12): MonthKey[] {
  return Array.from({ length: count }, (_, i) => addMonths(start, i));
}

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const monthShort = (m: MonthKey) => MONTHS_SHORT[Number(m.slice(5, 7)) - 1];
export const monthLong = (m: MonthKey) => MONTHS_LONG[Number(m.slice(5, 7)) - 1];
/** "Nov 25" */
export const monthLabel = (m: MonthKey) => `${monthShort(m)} ${m.slice(2, 4)}`;
/** URL slug "november-25" */
export const monthSlug = (m: MonthKey) => `${monthLong(m).toLowerCase()}-${m.slice(2, 4)}`;
export function slugToMonth(slug: string): MonthKey | null {
  const [name, yy] = slug.split("-");
  const i = MONTHS_LONG.findIndex((x) => x.toLowerCase() === name);
  if (i < 0 || !/^\d{2}$/.test(yy ?? "")) return null;
  return `20${yy}-${String(i + 1).padStart(2, "0")}`;
}
export const currentMonth = () => monthKey(new Date());
export const monthEnd = (m: MonthKey) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
};

/* ---------- money ---------- */

export function fmtMoney(n: number, opts: { cents?: boolean; currency?: string; parens?: boolean } = {}) {
  const { cents = false, currency = "$", parens = true } = opts;
  const abs = Math.abs(n);
  const s = abs.toLocaleString("en-CA", {
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
  const rounded = cents ? Math.round(n * 100) : Math.round(n);
  if (rounded < 0) return parens ? `(${currency}${s})` : `-${currency}${s}`;
  return `${currency}${s}`;
}

export const fmtPct = (n: number, digits = 0) => `${(Number.isFinite(n) ? n * 100 : 0).toFixed(digits)}%`;

export function fmtCompact(n: number) {
  const a = Math.abs(n);
  if (a >= 1000) return `${(n / 1000).toFixed(a >= 10000 ? 0 : 1)}k`;
  return `${Math.round(n)}`;
}

/* ---------- index ---------- */

export interface FinanceIndex {
  data: FinanceData;
  catById: Map<string, Category>;
  acctById: Map<string, Account>;
  posted: Transaction[];
  /** groups (parent_id null) per bucket with their enabled children, sorted */
  groups: Record<Bucket, { group: Category | null; children: Category[] }[]>;
  /** leaf categories per bucket (things transactions/budgets point at) */
  leaves: Record<Bucket, Category[]>;
  /** month -> categoryId -> actual */
  actuals: Map<MonthKey, Map<string, number>>;
  /** month -> accountId -> net flow (posted, all buckets) */
  accountFlow: Map<MonthKey, Map<string, number>>;
  budgetMap: Map<string, number>; // `${month}|${cat}`
}

export function buildIndex(data: FinanceData): FinanceIndex {
  const catById = new Map(data.categories.map((c) => [c.id, c]));
  const acctById = new Map(data.accounts.map((a) => [a.id, a]));
  const posted = data.transactions.filter((t) => t.status === "posted");

  // account net flow per month
  const accountFlow = new Map<MonthKey, Map<string, number>>();
  for (const t of posted) {
    if (!t.account_id) continue;
    const m = monthKey(t.date);
    let mm = accountFlow.get(m);
    if (!mm) accountFlow.set(m, (mm = new Map()));
    mm.set(t.account_id, (mm.get(t.account_id) ?? 0) + t.amount);
  }

  // category actuals per month
  const actuals = new Map<MonthKey, Map<string, number>>();
  const bump = (m: MonthKey, id: string, v: number) => {
    let mm = actuals.get(m);
    if (!mm) actuals.set(m, (mm = new Map()));
    mm.set(id, (mm.get(id) ?? 0) + v);
  };
  for (const t of posted) {
    if (!t.category_id) continue;
    const c = catById.get(t.category_id);
    if (!c) continue;
    if (c.bucket === "income") bump(monthKey(t.date), c.id, t.amount);
    else if (c.bucket === "expense") bump(monthKey(t.date), c.id, -t.amount);
  }
  // saving / debt / transfer categories = net change of the linked account that month
  for (const c of data.categories) {
    if (c.bucket === "income" || c.bucket === "expense" || !c.account_id) continue;
    for (const [m, flows] of accountFlow) {
      const v = flows.get(c.account_id);
      if (v) bump(m, c.id, v);
    }
  }

  const leaves = { income: [], expense: [], saving: [], debt: [], transfer: [] } as FinanceIndex["leaves"];
  const groups = { income: [], expense: [], saving: [], debt: [], transfer: [] } as FinanceIndex["groups"];
  const sorted = [...data.categories].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  for (const b of Object.keys(groups) as Bucket[]) {
    const tops = sorted.filter((c) => c.bucket === b && !c.parent_id);
    if (b === "income" || b === "expense") {
      for (const g of tops) {
        const children = sorted.filter((c) => c.parent_id === g.id);
        groups[b].push({ group: g, children });
        leaves[b].push(...children);
      }
    } else {
      groups[b].push({ group: null, children: tops });
      leaves[b].push(...tops);
    }
  }

  const budgetMap = new Map(data.budgets.map((x) => [`${x.month.slice(0, 7)}|${x.category_id}`, Number(x.amount)]));

  return { data, catById, acctById, posted, groups, leaves, actuals, accountFlow, budgetMap };
}

/* ---------- queries ---------- */

export const actualFor = (ix: FinanceIndex, m: MonthKey, catId: string) => ix.actuals.get(m)?.get(catId) ?? 0;
export const budgetFor = (ix: FinanceIndex, m: MonthKey, catId: string) => ix.budgetMap.get(`${m}|${catId}`) ?? 0;

export function bucketActual(ix: FinanceIndex, m: MonthKey, b: Bucket) {
  return ix.leaves[b].reduce((s, c) => s + actualFor(ix, m, c.id), 0);
}
export function bucketBudget(ix: FinanceIndex, m: MonthKey, b: Bucket) {
  return ix.leaves[b].reduce((s, c) => s + budgetFor(ix, m, c.id), 0);
}
export const sumMonths = (months: MonthKey[], f: (m: MonthKey) => number) => months.reduce((s, m) => s + f(m), 0);

/** months before `upTo` (inclusive) — used for "of budget to date" */
export const monthsToDate = (months: MonthKey[], upTo = currentMonth()) => months.filter((m) => m <= upTo);

export function groupActual(ix: FinanceIndex, m: MonthKey, group: { children: Category[] }) {
  return group.children.reduce((s, c) => s + actualFor(ix, m, c.id), 0);
}
export function groupBudget(ix: FinanceIndex, m: MonthKey, group: { children: Category[] }) {
  return group.children.reduce((s, c) => s + budgetFor(ix, m, c.id), 0);
}

/** Expense totals per category (or group) across months, sorted desc */
export function expenseBreakdown(ix: FinanceIndex, months: MonthKey[], by: "categories" | "groups") {
  const rows: { id: string; name: string; value: number }[] = [];
  if (by === "groups") {
    for (const g of ix.groups.expense)
      rows.push({ id: g.group!.id, name: g.group!.name, value: sumMonths(months, (m) => groupActual(ix, m, g)) });
  } else {
    for (const c of ix.leaves.expense) rows.push({ id: c.id, name: c.name, value: sumMonths(months, (m) => actualFor(ix, m, c.id)) });
  }
  return rows.filter((r) => Math.abs(r.value) > 0.004).sort((a, b) => b.value - a.value);
}

export function typeSplit(ix: FinanceIndex, months: MonthKey[], b: "income" | "expense") {
  const keys = b === "income" ? (["active", "passive", "windfall"] as const) : (["fixed", "variable"] as const);
  const totals: Record<string, number> = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const c of ix.leaves[b]) {
    const k = (b === "income" ? c.income_type : c.expense_type) ?? keys[keys.length - 1];
    totals[k] += sumMonths(months, (m) => actualFor(ix, m, c.id));
  }
  const total = Object.values(totals).reduce((a, x) => a + Math.max(0, x), 0);
  return keys.map((k) => ({ key: k, value: totals[k], share: total ? Math.max(0, totals[k]) / total : 0 }));
}

/* ---------- balances ---------- */

/** balance of an account at the end of month m */
export function accountBalance(ix: FinanceIndex, a: Account, m: MonthKey): number {
  if (a.kind === "investment") {
    const end = monthEnd(m);
    let best: { date: string; value: number } | null = null;
    for (const s of ix.data.snapshots)
      if (s.account_id === a.id && s.date <= end && (!best || s.date > best.date)) best = s;
    return best ? Number(best.value) : Number(a.opening_balance);
  }
  let bal = Number(a.opening_balance);
  for (const [mk, flows] of ix.accountFlow) if (mk <= m) bal += flows.get(a.id) ?? 0;
  return bal;
}

export function netWorth(ix: FinanceIndex, m: MonthKey) {
  let assets = 0,
    liabilities = 0;
  for (const a of ix.data.accounts) {
    if (a.archived) continue;
    const b = accountBalance(ix, a, m);
    if (a.kind === "debt") liabilities += b;
    else assets += b;
  }
  return { assets, liabilities, net: assets + liabilities };
}

export function openingNetWorth(ix: FinanceIndex) {
  let assets = 0,
    liabilities = 0;
  for (const a of ix.data.accounts) {
    if (a.kind === "debt") liabilities += Number(a.opening_balance);
    else assets += Number(a.opening_balance);
  }
  return { assets, liabilities, net: assets + liabilities };
}

/** latest month that has any posted transaction or snapshot */
export function latestDataMonth(ix: FinanceIndex): MonthKey {
  let m = "0000-00";
  for (const t of ix.posted) if (t.date.slice(0, 7) > m) m = t.date.slice(0, 7);
  for (const s of ix.data.snapshots) if (s.date.slice(0, 7) > m) m = s.date.slice(0, 7);
  return m === "0000-00" ? currentMonth() : m;
}

export function firstDataMonth(ix: FinanceIndex): MonthKey {
  let m = "9999-99";
  for (const t of ix.posted) if (t.date.slice(0, 7) < m) m = t.date.slice(0, 7);
  return m === "9999-99" ? currentMonth() : m;
}

/* ---------- budget status ---------- */

export type MonthStatus = "balanced" | "attention" | "empty";

/** "Balanced" when budgets are allocated (income budget = money-out budget) or actuals are fully allocated */
export function monthStatus(ix: FinanceIndex, m: MonthKey): MonthStatus {
  const hasTx = ix.actuals.has(m);
  const bIn = bucketBudget(ix, m, "income");
  const bOut = bucketBudget(ix, m, "expense") + bucketBudget(ix, m, "saving") + bucketBudget(ix, m, "debt") + bucketBudget(ix, m, "transfer");
  if (!hasTx && !bIn && !bOut) return "empty";
  if (Math.abs(bIn - bOut) > 0.5 && (bIn || bOut)) return "attention";
  if (uncategorised(ix, m).length) return "attention";
  return hasTx || bIn ? "balanced" : "empty";
}

export function uncategorised(ix: FinanceIndex, m?: MonthKey) {
  return ix.posted.filter((t) => (!t.category_id || !t.bucket) && (!m || monthKey(t.date) === m) && isFlowAccount(ix, t));
}

/** investment/asset value rows are not cash flow and don't need a category */
const isFlowAccount = (ix: FinanceIndex, t: Transaction) => {
  const a = t.account_id ? ix.acctById.get(t.account_id) : null;
  return !a || (a.kind !== "investment" && a.kind !== "asset");
};

/** 0..1 — 1 minus the average absolute deviation from budget, weighted by budget size */
export function adherenceScore(ix: FinanceIndex, months: MonthKey[]) {
  let budgetTotal = 0,
    devTotal = 0;
  for (const m of months)
    for (const b of ["expense", "saving", "debt"] as Bucket[])
      for (const c of ix.leaves[b]) {
        const bud = budgetFor(ix, m, c.id);
        if (!bud) continue;
        budgetTotal += Math.abs(bud);
        devTotal += Math.min(Math.abs(bud), Math.abs(actualFor(ix, m, c.id) - bud));
      }
  return budgetTotal ? 1 - devTotal / budgetTotal : 0;
}

/* ---------- rules ---------- */

export function ruleMatches(rule: FinanceData["rules"][number], t: Transaction, ix: FinanceIndex) {
  if (!rule.enabled) return false;
  const v = rule.match_value.trim().toLowerCase();
  if (rule.match_field === "amount") {
    const n = Number(rule.match_value);
    if (rule.match_op === "gt") return t.amount > n;
    if (rule.match_op === "lt") return t.amount < n;
    return Math.abs(t.amount - n) < 0.005;
  }
  const hay =
    rule.match_field === "account"
      ? (t.account_id ? ix.acctById.get(t.account_id)?.name ?? "" : "").toLowerCase()
      : t.description.toLowerCase();
  if (rule.match_op === "equals") return hay === v;
  if (rule.match_op === "starts_with") return hay.startsWith(v);
  return hay.includes(v);
}

export function applyRules(ix: FinanceIndex, t: Transaction): Partial<Transaction> | null {
  for (const r of [...ix.data.rules].sort((a, b) => a.sort_order - b.sort_order)) {
    if (!ruleMatches(r, t, ix)) continue;
    const patch: Partial<Transaction> = {};
    if (r.set_category_id) {
      patch.category_id = r.set_category_id;
      patch.bucket = ix.catById.get(r.set_category_id)?.bucket ?? r.set_bucket;
    } else if (r.set_bucket) patch.bucket = r.set_bucket;
    if (r.set_subscription != null) patch.is_subscription = r.set_subscription;
    if (r.set_status) patch.status = r.set_status;
    return patch;
  }
  return null;
}
