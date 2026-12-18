"use client";

import { useState } from "react";
import clsx from "clsx";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useReady } from "@/lib/store";
import { fmtMoney } from "@/lib/finance";
import type { Bill } from "@/lib/types";
import { Card, CsvButton, Empty, InlineInput, PageHeader, PdfButton, Select } from "@/components/ui";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** all due dates of a bill that fall inside a given month */
function dueDatesIn(b: Bill, y: number, m: number): number[] {
  if (!b.due_date) return [];
  const d = new Date(`${b.due_date}T00:00:00`);
  const first = new Date(y, m, 1);
  const last = new Date(y, m + 1, 0);
  if (b.repeat_rule === "none") return d.getFullYear() === y && d.getMonth() === m ? [d.getDate()] : [];
  if (d > last) return [];
  if (b.repeat_rule === "monthly") return [Math.min(d.getDate(), last.getDate())];
  if (b.repeat_rule === "yearly") return d.getMonth() === m ? [d.getDate()] : [];
  const out: number[] = [];
  const cur = new Date(d);
  while (cur < first) cur.setDate(cur.getDate() + 7);
  while (cur <= last) {
    out.push(cur.getDate());
    cur.setDate(cur.getDate() + 7);
  }
  return out;
}

const statusOf = (b: Bill) => (b.amount && b.amount_paid >= b.amount ? "Paid" : b.amount_paid > 0 ? "Partly paid" : b.due_date && b.due_date < new Date().toISOString().slice(0, 10) && b.repeat_rule === "none" ? "Overdue" : "Upcoming");

export default function BillsPage() {
  const { data, upsert, remove } = useReady();
  const [edit, setEdit] = useState(false);
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const bills = data.bills.filter((b) => b.name || b.amount).sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9"));

  const add = () => {
    upsert("bills", { name: "", amount: 0, amount_paid: 0, due_date: new Date().toISOString().slice(0, 10), repeat_rule: "monthly" });
    setEdit(true);
  };

  const firstDow = new Date(ym.y, ym.m, 1).getDay();
  const daysIn = new Date(ym.y, ym.m + 1, 0).getDate();
  const byDay = new Map<number, Bill[]>();
  for (const b of bills) for (const d of dueDatesIn(b, ym.y, ym.m)) byDay.set(d, [...(byDay.get(d) ?? []), b]);
  const cells = Array.from({ length: 42 }, (_, i) => i - firstDow + 1);
  const today = now.getFullYear() === ym.y && now.getMonth() === ym.m ? now.getDate() : -1;

  return (
    <>
      <PageHeader title="Bills" info="Track what's due and when. Repeating bills show up on every matching day of the calendar." />
      <div className="grid grid-cols-12 gap-3">
        <Card
          title="Bills"
          className="col-span-12 lg:col-span-6"
          actions={
            <>
              <button onClick={() => setEdit(!edit)} className={clsx("flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px]", edit ? "bg-ink text-white" : "bg-soft")}>
                <Pencil size={11} /> {edit ? "Done" : "Edit"}
              </button>
              <button onClick={add} className="flex items-center gap-1 rounded-full bg-soft px-3 py-1 text-[11.5px]">
                <Plus size={11} /> Add Bill
              </button>
              <PdfButton />
              <CsvButton rows={() => [["Due date", "Description", "Amount", "Amount paid", "Repeats", "Status"], ...bills.map((b) => [b.due_date, b.name, b.amount, b.amount_paid, b.repeat_rule, statusOf(b)])]} name="bills" />
            </>
          }
        >
          {bills.length ? (
            <table className="tbl w-full">
              <thead>
                <tr>
                  <th>Due Date</th>
                  <th>Description</th>
                  <th className="text-right!">Amount</th>
                  <th className="text-right!">Amount Paid</th>
                  <th>Repeats</th>
                  <th>Status</th>
                  {edit && <th />}
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => {
                  const st = statusOf(b);
                  return (
                    <tr key={b.id} className="border-b border-line last:border-0">
                      <td>{edit ? <InlineInput type="date" value={b.due_date ?? ""} onCommit={(v) => upsert("bills", { ...b, due_date: v || null })} /> : b.due_date ?? "No date"}</td>
                      <td>{edit ? <InlineInput value={b.name} placeholder="Description" onCommit={(v) => upsert("bills", { ...b, name: v })} className="w-[140px]" /> : b.name}</td>
                      <td className="text-right">{edit ? <InlineInput type="number" value={b.amount} onCommit={(v) => upsert("bills", { ...b, amount: Number(v) || 0 })} className="w-[80px] text-right" /> : fmtMoney(b.amount, { cents: true })}</td>
                      <td className="text-right">{edit ? <InlineInput type="number" value={b.amount_paid} onCommit={(v) => upsert("bills", { ...b, amount_paid: Number(v) || 0 })} className="w-[80px] text-right" /> : fmtMoney(b.amount_paid, { cents: true })}</td>
                      <td>
                        <Select value={b.repeat_rule} onChange={(v) => upsert("bills", { ...b, repeat_rule: v })} options={(["none", "weekly", "monthly", "yearly"] as const).map((v) => ({ value: v, label: v === "none" ? "Once" : v[0].toUpperCase() + v.slice(1) }))} />
                      </td>
                      <td>
                        <span className={clsx("rounded-full px-2 py-0.5 text-[10.5px]", st === "Paid" ? "bg-income/15 text-income" : st === "Overdue" ? "bg-expense/10 text-expense" : "bg-soft text-muted")}>{st}</span>
                      </td>
                      {edit && (
                        <td>
                          <button aria-label="Delete bill" onClick={() => remove("bills", [b.id])} className="text-muted hover:text-expense">
                            <Trash2 size={13} />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <Empty>No bills yet. Add your rent, phone, insurance and anything else with a due date.</Empty>
          )}
        </Card>

        <Card
          title="Bill Calendar"
          className="col-span-12 lg:col-span-6"
          actions={
            <>
              <Select value={ym.m} onChange={(m) => setYm({ ...ym, m })} options={MONTHS.map((l, i) => ({ value: i, label: l }))} />
              <Select value={ym.y} onChange={(y) => setYm({ ...ym, y })} options={Array.from({ length: 8 }, (_, i) => now.getFullYear() - 3 + i).map((y) => ({ value: y, label: String(y) }))} />
            </>
          }
        >
          <div className="grid grid-cols-7 gap-1.5 text-center text-[10.5px] text-muted">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
            {cells.map((d, i) => {
              const inMonth = d >= 1 && d <= daysIn;
              const due = inMonth ? byDay.get(d) ?? [] : [];
              return (
                <div key={i} className={clsx("min-h-[58px] rounded-xl p-1.5 text-left", inMonth ? "bg-soft" : "opacity-0", d === today && "ring-2 ring-ink")}>
                  <span className="text-[11px] text-ink">{inMonth ? d : ""}</span>
                  {due.map((b) => (
                    <p key={b.id} className={clsx("mt-0.5 truncate rounded-md px-1 text-[9.5px]", b.amount_paid >= b.amount && b.amount ? "bg-income/15 text-income" : "bg-expense/10 text-expense")} title={`${b.name} ${fmtMoney(b.amount, { cents: true })}`}>
                      {b.name || "Bill"}
                    </p>
                  ))}
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </>
  );
}
