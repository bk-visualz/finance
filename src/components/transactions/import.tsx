"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { useReady } from "@/lib/store";
import { applyRules, fmtMoney } from "@/lib/finance";
import { parseAmount, parseCsv, parseDate } from "@/lib/csv";
import type { Transaction, TxnStatus } from "@/lib/types";
import { Btn, Select } from "../ui";

const guess = (headers: string[], ...names: string[]) => {
  const h = headers.map((x) => x.toLowerCase().trim());
  for (const n of names) {
    const i = h.findIndex((x) => x === n || x.includes(n));
    if (i >= 0) return i;
  }
  return -1;
};

/** Import a bank CSV: map columns, pick the account, rules categorise, duplicates are skipped */
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const { ix, data, upsert } = useReady();
  const [rows, setRows] = useState<string[][] | null>(null);
  const [fileName, setFileName] = useState("");
  const [map, setMap] = useState({ date: -1, desc: -1, amount: -1, debit: -1, credit: -1 });
  const [account, setAccount] = useState(data.accounts[0]?.id ?? "");
  const [dayFirst, setDayFirst] = useState(false);
  const [flip, setFlip] = useState(false);
  const [status, setStatus] = useState<TxnStatus>("pending");
  const [busy, setBusy] = useState(false);

  const onFile = async (f: File) => {
    const parsed = parseCsv(await f.text());
    setFileName(f.name);
    setRows(parsed);
    const h = parsed[0] ?? [];
    setMap({ date: guess(h, "date", "posted", "transaction date"), desc: guess(h, "description", "payee", "name", "memo", "details"), amount: guess(h, "amount", "value"), debit: guess(h, "debit", "withdrawal"), credit: guess(h, "credit", "deposit") });
  };

  const preview = useMemo(() => {
    if (!rows) return [];
    const existing = new Set(data.transactions.filter((t) => t.account_id === account).map((t) => `${t.date}|${t.amount.toFixed(2)}|${t.description.trim().toLowerCase()}`));
    return rows.slice(1).map((r) => {
      const date = map.date >= 0 ? parseDate(r[map.date] ?? "", dayFirst) : null;
      let amount = map.amount >= 0 ? parseAmount(r[map.amount] ?? "") : null;
      if (amount == null && (map.debit >= 0 || map.credit >= 0)) amount = (parseAmount(r[map.credit] ?? "") ?? 0) - Math.abs(parseAmount(r[map.debit] ?? "") ?? 0);
      if (amount != null && flip) amount = -amount;
      const description = map.desc >= 0 ? (r[map.desc] ?? "").trim() : "";
      const key = `${date}|${amount?.toFixed(2)}|${description.toLowerCase()}`;
      return { date, amount, description, dup: existing.has(key), ok: Boolean(date && amount != null) };
    });
  }, [rows, map, account, dayFirst, flip, data.transactions]);

  const good = preview.filter((p) => p.ok && !p.dup);

  const doImport = async () => {
    setBusy(true);
    const txns: Transaction[] = good.map((p) => {
      const t: Transaction = { id: crypto.randomUUID(), date: p.date!, description: p.description, amount: p.amount!, account_id: account, bucket: null, category_id: null, tags: [], status, is_subscription: false, bill_id: null, goal_id: null, source: "csv" };
      return { ...t, ...(applyRules(ix, t) ?? {}) };
    });
    await upsert("transactions", txns);
    setBusy(false);
    onClose();
  };

  const headers = rows?.[0] ?? [];
  const colOpts = [{ value: -1, label: "—" }, ...headers.map((h, i) => ({ value: i, label: h || `Column ${i + 1}` }))];

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/40 p-6" onClick={onClose}>
      <div className="max-h-[85vh] w-full max-w-[760px] overflow-auto rounded-[24px] bg-white p-6" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center">
          <h2 className="text-[20px] font-light">Import transactions</h2>
          <button className="ml-auto text-muted" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {!rows ? (
          <label className="grid cursor-pointer place-items-center rounded-2xl border-2 border-dashed border-line bg-soft py-12 text-center text-[13px] text-muted">
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
            Drop a CSV from your bank here, or click to choose one
            <span className="mt-1 text-[11px]">Rules you&apos;ve set up will categorise rows automatically. Duplicates are skipped.</span>
          </label>
        ) : (
          <>
            <p className="mb-3 text-[12px] text-muted">{fileName} · {rows.length - 1} rows</p>
            <div className="grid grid-cols-2 gap-2 text-[12px] md:grid-cols-3">
              <label className="space-y-1">Account<Select value={account} onChange={setAccount} options={data.accounts.map((a) => ({ value: a.id, label: a.name }))} className="w-full" /></label>
              <label className="space-y-1">Date column<Select value={map.date} onChange={(v) => setMap({ ...map, date: v })} options={colOpts} className="w-full" /></label>
              <label className="space-y-1">Description column<Select value={map.desc} onChange={(v) => setMap({ ...map, desc: v })} options={colOpts} className="w-full" /></label>
              <label className="space-y-1">Amount column<Select value={map.amount} onChange={(v) => setMap({ ...map, amount: v })} options={colOpts} className="w-full" /></label>
              <label className="space-y-1">…or Debit column<Select value={map.debit} onChange={(v) => setMap({ ...map, debit: v })} options={colOpts} className="w-full" /></label>
              <label className="space-y-1">…and Credit column<Select value={map.credit} onChange={(v) => setMap({ ...map, credit: v })} options={colOpts} className="w-full" /></label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={dayFirst} onChange={(e) => setDayFirst(e.target.checked)} /> Dates are day-first (dd/mm)</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={flip} onChange={(e) => setFlip(e.target.checked)} /> Flip signs (card statements)</label>
              <label className="space-y-1">Import as<Select value={status} onChange={setStatus} options={[{ value: "pending", label: "Pending (review first)" }, { value: "posted", label: "Posted" }]} className="w-full" /></label>
            </div>
            <table className="tbl mt-4 w-full">
              <thead>
                <tr><th>Date</th><th>Description</th><th className="text-right!">Amount</th><th /></tr>
              </thead>
              <tbody>
                {preview.slice(0, 8).map((p, i) => (
                  <tr key={i} className="border-b border-line">
                    <td>{p.date ?? <span className="text-expense">?</span>}</td>
                    <td className="max-w-[300px] truncate">{p.description}</td>
                    <td className="text-right">{p.amount == null ? <span className="text-expense">?</span> : fmtMoney(p.amount, { cents: true, parens: false })}</td>
                    <td className="text-[11px] text-muted">{p.dup ? "duplicate" : !p.ok ? "skipped" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 flex items-center gap-2">
              <span className="text-[12px] text-muted">{good.length} to import · {preview.filter((p) => p.dup).length} duplicates · {preview.filter((p) => !p.ok).length} unreadable</span>
              <span className="ml-auto" />
              <Btn onClick={() => setRows(null)}>Choose another file</Btn>
              <Btn dark disabled={!good.length || busy} onClick={doImport}>{busy ? "Importing…" : `Import ${good.length}`}</Btn>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
