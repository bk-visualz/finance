"use client";

import { useState } from "react";
import clsx from "clsx";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useReady } from "@/lib/store";
import { fmtMoney, fmtPct } from "@/lib/finance";
import type { Goal } from "@/lib/types";
import { Card, CsvButton, Empty, InlineInput, PageHeader, PdfButton } from "@/components/ui";

function Ring({ p, size = 64 }: { p: number; size?: number }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef0f3" strokeWidth={6} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#1aa572" strokeWidth={6} strokeLinecap="round" strokeDasharray={`${c * Math.min(1, p)} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" dy="0.35em" textAnchor="middle" fontSize={13}>
        {fmtPct(p)}
      </text>
    </svg>
  );
}

const daysLeft = (g: Goal) => (g.due_date ? Math.ceil((Date.parse(g.due_date) - Date.now()) / 86400000) : null);
const statusOf = (g: Goal) => (g.target && g.saved >= g.target ? "Complete" : (daysLeft(g) ?? 1) < 0 ? "Overdue" : "In progress");

export default function GoalsPage() {
  const { data, upsert, remove } = useReady();
  const [edit, setEdit] = useState(false);
  const goals = data.goals;
  const add = () => {
    upsert("goals", { name: "New goal", target: 1000, saved: 0, start_date: new Date().toISOString().slice(0, 10), due_date: null });
    setEdit(true);
  };

  return (
    <>
      <PageHeader title="Goals" info="Set savings targets and track progress towards them." />
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[...goals.slice(0, 5), ...Array(Math.max(0, 5 - goals.length)).fill(null)].map((g: Goal | null, i) => (
          <section key={g?.id ?? `e${i}`} className="card flex flex-col items-center text-center">
            {g ? (
              <>
                <p className="mb-2 truncate text-[12.5px] font-medium">{g.name || "Untitled goal"}</p>
                <Ring p={g.target ? g.saved / g.target : 0} />
                <p className="mt-2 text-[11.5px]">
                  {fmtMoney(g.saved)} of {fmtMoney(g.target)}
                </p>
                <p className="text-[10.5px] text-muted">{statusOf(g) === "Complete" ? "Goal reached" : daysLeft(g) != null ? `${daysLeft(g)} days left` : "No due date"}</p>
              </>
            ) : (
              <button onClick={add} className="flex flex-col items-center text-muted">
                <p className="mb-2 text-[12.5px]">No goal yet</p>
                <span className="grid h-16 w-16 place-items-center rounded-full border-[6px] border-soft">
                  <Plus size={16} />
                </span>
                <p className="mt-2 text-[10.5px]">Add a goal to track it here</p>
              </button>
            )}
          </section>
        ))}
      </div>
      <Card
        title="Goals"
        actions={
          <>
            <button onClick={() => setEdit(!edit)} className={clsx("flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px]", edit ? "bg-ink text-white" : "bg-soft")}>
              <Pencil size={11} /> {edit ? "Done" : "Edit"}
            </button>
            <button onClick={add} className="flex items-center gap-1 rounded-full bg-soft px-3 py-1 text-[11.5px]">
              <Plus size={11} /> Add Goal
            </button>
            <PdfButton />
            <CsvButton rows={() => [["Goal", "Target", "Saved", "Start", "Due", "Status"], ...goals.map((g) => [g.name, g.target, g.saved, g.start_date, g.due_date, statusOf(g)])]} name="goals" />
          </>
        }
      >
        {goals.length ? (
          <table className="tbl w-full">
            <thead>
              <tr>
                <th>Description</th>
                <th>Progress</th>
                <th className="text-right!">Amount</th>
                <th className="text-right!">Amount Saved</th>
                <th>Start Date</th>
                <th>Due Date</th>
                <th className="text-right!">Days Remaining</th>
                <th>Status</th>
                {edit && <th />}
              </tr>
            </thead>
            <tbody>
              {goals.map((g) => {
                const p = g.target ? g.saved / g.target : 0;
                const st = statusOf(g);
                return (
                  <tr key={g.id} className="border-b border-line last:border-0">
                    <td>{edit ? <InlineInput value={g.name} onCommit={(v) => upsert("goals", { ...g, name: v })} className="w-[160px]" /> : g.name}</td>
                    <td>
                      <span className="flex items-center gap-2">
                        <span className="h-[4px] w-[70px] rounded-full bg-soft">
                          <span className="block h-full rounded-full bg-income" style={{ width: `${Math.min(100, p * 100)}%` }} />
                        </span>
                        {fmtPct(p)}
                      </span>
                    </td>
                    <td className="text-right">{edit ? <InlineInput type="number" value={g.target} onCommit={(v) => upsert("goals", { ...g, target: Number(v) || 0 })} className="w-[90px] text-right" /> : fmtMoney(g.target, { cents: true })}</td>
                    <td className="text-right">{edit ? <InlineInput type="number" value={g.saved} onCommit={(v) => upsert("goals", { ...g, saved: Number(v) || 0 })} className="w-[90px] text-right" /> : fmtMoney(g.saved, { cents: true })}</td>
                    <td>{edit ? <InlineInput type="date" value={g.start_date ?? ""} onCommit={(v) => upsert("goals", { ...g, start_date: v || null })} /> : g.start_date ?? "–"}</td>
                    <td>{edit ? <InlineInput type="date" value={g.due_date ?? ""} onCommit={(v) => upsert("goals", { ...g, due_date: v || null })} /> : g.due_date ?? "–"}</td>
                    <td className="text-right">{daysLeft(g) ?? "–"}</td>
                    <td>
                      <span className={clsx("rounded-full px-2 py-0.5 text-[10.5px]", st === "Complete" ? "bg-income/15 text-income" : st === "Overdue" ? "bg-expense/10 text-expense" : "bg-soft text-muted")}>{st}</span>
                    </td>
                    {edit && (
                      <td>
                        <button aria-label="Delete goal" onClick={() => remove("goals", [g.id])} className="text-muted hover:text-expense">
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
          <Empty>No goals yet. Add one for an emergency fund, a trip or a big purchase.</Empty>
        )}
      </Card>
    </>
  );
}
