export type Bucket = "income" | "expense" | "saving" | "debt" | "transfer";
export type AccountKind = "cash" | "saving" | "debt" | "investment" | "asset";
export type TxnStatus = "posted" | "pending" | "excluded";

export interface Profile {
  user_id: string;
  display_name: string;
  currency: string;
  date_format: string;
  start_year: number;
  start_month: number;
  week_starts_on: number;
}

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  source: string;
  opening_balance: number;
  sort_order: number;
  archived: boolean;
}

export interface Category {
  id: string;
  name: string;
  bucket: Bucket;
  parent_id: string | null;
  expense_type: "fixed" | "variable" | null;
  income_type: "active" | "passive" | "windfall" | null;
  account_id: string | null;
  enabled: boolean;
  sort_order: number;
}

export interface Snapshot {
  id: string;
  account_id: string;
  date: string;
  value: number;
}

export interface Transaction {
  id: string;
  date: string; // yyyy-mm-dd
  description: string;
  amount: number;
  account_id: string | null;
  bucket: Bucket | null;
  category_id: string | null;
  tags: string[];
  status: TxnStatus;
  is_subscription: boolean;
  bill_id: string | null;
  goal_id: string | null;
  source: string;
}

export interface Budget {
  month: string; // yyyy-mm-01
  category_id: string;
  amount: number;
}

export interface Rule {
  id: string;
  name: string;
  match_field: "description" | "amount" | "account";
  match_op: "contains" | "equals" | "starts_with" | "gt" | "lt";
  match_value: string;
  set_bucket: Bucket | null;
  set_category_id: string | null;
  set_subscription: boolean | null;
  set_status: TxnStatus | null;
  enabled: boolean;
  sort_order: number;
}

export interface Bill {
  id: string;
  name: string;
  amount: number;
  amount_paid: number;
  due_date: string | null;
  repeat_rule: "none" | "weekly" | "monthly" | "yearly";
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  saved: number;
  start_date: string | null;
  due_date: string | null;
}

export interface FinanceData {
  profile: Profile;
  accounts: Account[];
  categories: Category[];
  snapshots: Snapshot[];
  transactions: Transaction[];
  budgets: Budget[];
  rules: Rule[];
  bills: Bill[];
  goals: Goal[];
}

export const BUCKETS: Bucket[] = ["income", "expense", "saving", "debt", "transfer"];

export const BUCKET_LABEL: Record<Bucket, string> = {
  income: "Income",
  expense: "Expenses",
  saving: "Savings",
  debt: "Debt Payments",
  transfer: "Transfers",
};

export const BUCKET_COLOR: Record<Bucket, string> = {
  income: "#1aa572",
  expense: "#f0325a",
  saving: "#4a8df0",
  debt: "#7c6be6",
  transfer: "#b9bcc4",
};

export const ACCOUNT_KIND_LABEL: Record<AccountKind, string> = {
  saving: "Savings",
  cash: "Cash",
  debt: "Debt",
  asset: "Assets",
  investment: "Investments",
};
