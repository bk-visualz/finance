"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { buildIndex, type FinanceIndex } from "./finance";
import { hasSupabase, supabase } from "./supabase";
import type { FinanceData } from "./types";

type TableName = "accounts" | "categories" | "snapshots" | "transactions" | "budgets" | "rules" | "bills" | "goals";
const SB_TABLE: Record<TableName, string> = {
  accounts: "accounts",
  categories: "categories",
  snapshots: "account_snapshots",
  transactions: "transactions",
  budgets: "budgets",
  rules: "rules",
  bills: "bills",
  goals: "goals",
};

type Row = { id?: string } & Record<string, unknown>;

interface Store {
  status: "loading" | "ready" | "signed-out" | "error";
  error?: string;
  data: FinanceData | null;
  ix: FinanceIndex | null;
  mode: "supabase" | "local";
  reload: () => Promise<void>;
  upsert: <T extends object>(table: TableName, rows: T | T[]) => Promise<void>;
  remove: (table: TableName, ids: string[]) => Promise<void>;
  setBudget: (month: string, categoryId: string, amount: number) => Promise<void>;
  setBudgets: (rows: { month: string; category_id: string; amount: number }[]) => Promise<void>;
  updateProfile: (patch: Partial<FinanceData["profile"]>) => Promise<void>;
}

const Ctx = createContext<Store | null>(null);

const numeric = new Set(["amount", "opening_balance", "value", "amount_paid", "target", "saved"]);
function normalise<T>(rows: T[]): T[] {
  return rows.map((r) => {
    const o = { ...(r as Record<string, unknown>) };
    for (const k of Object.keys(o)) if (numeric.has(k) && o[k] != null) o[k] = Number(o[k]);
    return o as T;
  });
}

async function fetchAll(table: string) {
  const sb = supabase();
  const out: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select("*").range(from, from + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function loadSupabase(): Promise<FinanceData | null> {
  const sb = supabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const [profiles, accounts, categories, snapshots, transactions, budgets, rules, bills, goals] = await Promise.all(
    ["profiles", "accounts", "categories", "account_snapshots", "transactions", "budgets", "rules", "bills", "goals"].map(fetchAll),
  );
  let profile = (profiles as FinanceData["profile"][])[0];
  if (!profile) {
    const { data } = await sb.from("profiles").insert({ display_name: auth.user.email?.split("@")[0] ?? "" }).select().single();
    profile = data as FinanceData["profile"];
  }
  return {
    profile,
    accounts: normalise(accounts as FinanceData["accounts"]),
    categories: categories as FinanceData["categories"],
    snapshots: normalise(snapshots as FinanceData["snapshots"]),
    transactions: normalise(transactions as FinanceData["transactions"]),
    budgets: normalise(budgets as FinanceData["budgets"]),
    rules: rules as FinanceData["rules"],
    bills: normalise(bills as FinanceData["bills"]),
    goals: normalise(goals as FinanceData["goals"]),
  };
}

async function persistLocal(data: FinanceData) {
  await fetch("/api/local-data", { method: "POST", body: JSON.stringify(data) }).catch(() => {});
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const mode = hasSupabase ? "supabase" : "local";
  const [data, setData] = useState<FinanceData | null>(null);
  const [status, setStatus] = useState<Store["status"]>("loading");
  const [error, setError] = useState<string>();

  const reload = useCallback(async () => {
    try {
      if (mode === "supabase") {
        const d = await loadSupabase();
        if (!d) return setStatus("signed-out");
        setData(d);
      } else {
        const res = await fetch("/api/local-data");
        if (!res.ok) throw new Error("No local data. Run the importer first (see README).");
        setData(await res.json());
      }
      setStatus("ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e));
      setStatus("error");
    }
  }, [mode]);

  useEffect(() => {
    reload();
    if (mode === "supabase") {
      const { data: sub } = supabase().auth.onAuthStateChange((evt) => {
        if (evt === "SIGNED_IN" || evt === "SIGNED_OUT") reload();
      });
      return () => sub.subscription.unsubscribe();
    }
  }, [mode, reload]);

  const commit = useCallback(
    (next: FinanceData) => {
      setData(next);
      if (mode === "local") persistLocal(next);
    },
    [mode],
  );

  const upsert = useCallback<Store["upsert"]>(
    async (table, rowsIn) => {
      const rows = ((Array.isArray(rowsIn) ? rowsIn : [rowsIn]) as Row[]).map((r) => ({ ...r, id: r.id ?? crypto.randomUUID() }));
      if (mode === "supabase") {
        const { error } = await supabase().from(SB_TABLE[table]).upsert(rows);
        if (error) throw error;
      }
      setData((prev) => {
        if (!prev) return prev;
        const list = [...(prev[table] as unknown as Row[])];
        for (const r of rows) {
          const i = list.findIndex((x) => x.id === r.id);
          if (i >= 0) list[i] = { ...list[i], ...r };
          else list.unshift(r);
        }
        const next = { ...prev, [table]: list } as FinanceData;
        if (mode === "local") persistLocal(next);
        return next;
      });
    },
    [mode],
  );

  const remove = useCallback<Store["remove"]>(
    async (table, ids) => {
      if (mode === "supabase") {
        const { error } = await supabase().from(SB_TABLE[table]).delete().in("id", ids);
        if (error) throw error;
      }
      setData((prev) => {
        if (!prev) return prev;
        const next = { ...prev, [table]: (prev[table] as unknown as Row[]).filter((r) => !ids.includes(r.id!)) } as FinanceData;
        if (mode === "local") persistLocal(next);
        return next;
      });
    },
    [mode],
  );

  const setBudgets = useCallback<Store["setBudgets"]>(
    async (rows) => {
      const norm = rows.map((r) => ({ ...r, month: r.month.length === 7 ? `${r.month}-01` : r.month }));
      if (mode === "supabase") {
        const { error } = await supabase().from("budgets").upsert(norm, { onConflict: "user_id,month,category_id" });
        if (error) throw error;
      }
      setData((prev) => {
        if (!prev) return prev;
        const map = new Map(prev.budgets.map((b) => [`${b.month}|${b.category_id}`, b]));
        for (const r of norm) map.set(`${r.month}|${r.category_id}`, r);
        const next = { ...prev, budgets: [...map.values()] };
        if (mode === "local") persistLocal(next);
        return next;
      });
    },
    [mode],
  );

  const setBudget = useCallback<Store["setBudget"]>((month, category_id, amount) => setBudgets([{ month, category_id, amount }]), [setBudgets]);

  const updateProfile = useCallback<Store["updateProfile"]>(
    async (patch) => {
      if (!data) return;
      if (mode === "supabase") {
        const { error } = await supabase().from("profiles").update(patch).eq("user_id", data.profile.user_id);
        if (error) throw error;
      }
      commit({ ...data, profile: { ...data.profile, ...patch } });
    },
    [data, mode, commit],
  );

  const ix = useMemo(() => (data ? buildIndex(data) : null), [data]);

  const value: Store = { status, error, data, ix, mode, reload, upsert, remove, setBudget, setBudgets, updateProfile };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFinance() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFinance outside FinanceProvider");
  return v;
}

/** for pages: guaranteed loaded data */
export function useReady() {
  const s = useFinance();
  return { ...s, data: s.data!, ix: s.ix! };
}
