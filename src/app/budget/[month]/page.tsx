"use client";

import { Fragment, use, useState } from "react";
import clsx from "clsx";
import { RefreshCw } from "lucide-react";
import { useReady } from "@/lib/store";
import {
  actualFor,
  addMonths,
  budgetFor,
  bucketActual,
  bucketBudget,
  expenseBreakdown,
  fmtMoney,
  fmtPct,
  groupActual,
  groupBudget,
  monthLabel,
  slugToMonth,
  typeSplit,
} from "@/lib/finance";
import { BUCKETS, BUCKET_COLOR, BUCKET_LABEL, type Bucket, type Category } from "@/lib/types";
import { EXPENSE_RAMP } from "@/lib/hooks";
import { Big, Btn, Card, CsvButton, Dot, HideUnusedButton, PageHeader, PdfButton, PctPill, ProgressRow, Segmented, StackBar } from "@/components/ui";
import { Donut } from "@/components/charts";

const c2 = (v: number) => (Math.abs(v) < 0.005 ? "–" : fmtMoney(v, { cents: true }));

function BudgetInput({ value, onCommit }: { value: number; onCommit: (n: number) => void }) {
  const [v, setV] = useState<string | null>(null);
  return (
    <input
      inputMode="decimal"
      className="num-input w-[92px]"
      value={v ?? (value ? value.toFixed(2) : "")}
      placeholder="–"
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        if (v != null) {
          const n = Number(v.replace(/[$,\s]/g, "")) || 0;
          if (n !== value) onCommit(n);
        }
        setV(null);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

export default function MonthBudgetPage({ params }: { params: Promise<{ month: string }> }) {
  const { month: slug } = use(params);
  const m = slugToMonth(slug);
  const { ix, setBudget, setBudgets } = useReady();
  const [hide, setHide] = useState(false);
  const [by, setBy] = useState<"categories" | "groups">("categories");
  const [syncOpen, setSyncOpen] = useState(false);
  if (!m) return <p className="text-muted">Unknown month.</p>;

  const diff = (b: Bucket, actual: number, budget: number) => (b === "expense" ? budget - actual : actual - budget);
  const used = (c: Category) => Math.abs(actualFor(ix, m, c.id)) > 0.004 || Math.abs(budgetFor(ix, m, c.id)) > 0.004;
  const totals = Object.fromEntries(BUCKETS.map((b) => [b, { a: bucketActual(ix, m, b), b: bucketBudget(ix, m, b) }])) as Record<Bucket, { a: number; b: number }>;
  const outBuckets: Bucket[] = ["expense", "saving", "debt", "transfer"];
  const allocated = (k: "a" | "b") => outBuckets.reduce((s, b) => s + totals[b][k], 0);
  const income = totals.income;

  const sync = async (source: "budget" | "actuals") => {
    const prev = addMonths(m, -1);
    const rows = BUCKETS.flatMap((b) =>
      ix.leaves[b].map((c) => ({ month: m, category_id: c.id, amount: Math.round((source === "budget" ? budgetFor(ix, prev, c.id) : actualFor(ix, prev, c.id)) * 100) / 100 })),
    ).filter((r) => r.amount || budgetFor(ix, m, r.category_id));
    await setBudgets(rows);
    setSyncOpen(false);
  };

  const csvRows = () => {
    const rows: (string | number)[][] = [["Bucket", "Category", "Budget", "Actual", "Difference"]];
    for (const b of BUCKETS)
      for (const c of ix.leaves[b]) {
        const a = actualFor(ix, m, c.id),
          bu = budgetFor(ix, m, c.id);
        if (a || bu) rows.push([BUCKET_LABEL[b], c.name, bu, Math.round(a * 100) / 100, Math.round(diff(b, a, bu) * 100) / 100]);
      }
    return rows;
  };

  const breakdown = expenseBreakdown(ix, [m], by);
  const top = breakdown.slice(0, 5);
  const other = totals.expense.a - top.reduce((s, r) => s + r.value, 0);

  const AllocationCard = ({ k, title }: { k: "a" | "b"; title: string }) => {
    const inV = income[k];
    const outV = allocated(k);
    const full = Math.abs(inV - outV) < 0.5 && (inV || outV);
    return (
      <Card
        title={title}
        info="Money in is your income. Money out is everything it was given a job: expenses, savings, debt and transfers. Fully allocated means the two match."
        actions={
          <span className={clsx("rounded-full px-2 py-0.5 text-[10.5px]", full ? "bg-income/15 text-income" : inV || outV ? "bg-expense/10 text-expense" : "bg-soft text-muted")}>
            {full ? "✓ Fully allocated" : inV || outV ? `${fmtMoney(inV - outV)} ${inV > outV ? "unallocated" : "over"}` : "Nothing yet"}
          </span>
        }
      >
        <div className="space-y-1.5 text-[11px] text-muted">
          <div className="flex items-center gap-2">
            <span className="w-16">Money in</span>
            <div className="flex-1">
              <StackBar height={16} parts={[{ key: "in", value: inV, color: BUCKET_COLOR.income, label: inV ? fmtPct(outV ? Math.min(1, inV / Math.max(inV, outV)) : 1) : undefined }]} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-16">Money out</span>
            <div className="flex-1">
              <StackBar
                height={16}
                parts={outBuckets.map((b) => ({ key: b, value: totals[b][k], color: BUCKET_COLOR[b], hatch: b === "transfer", label: totals[b][k] > 0 && outV ? fmtPct(totals[b][k] / outV) : undefined }))}
              />
            </div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-5 gap-1 text-[11px]">
          {BUCKETS.map((b) => (
            <div key={b}>
              <p className="font-medium">{k === "a" || totals[b].b ? fmtMoney(totals[b][k], { cents: true }) : "–"}</p>
              <p className="flex items-center gap-1 text-muted">
                <Dot color={BUCKET_COLOR[b]} hatch={b === "transfer"} />
                {b === "debt" ? "Debts" : BUCKET_LABEL[b]}
              </p>
            </div>
          ))}
        </div>
      </Card>
    );
  };

  return (
    <>
      <PageHeader title={`${monthLabel(m)} Budget`} info="Set a budget for each category. Actuals fill in automatically from your transactions.">
        <span className="relative">
          <Btn icon={<RefreshCw size={13} />} onClick={() => setSyncOpen(!syncOpen)}>
            Sync Budget
          </Btn>
          {syncOpen && (
            <span className="absolute right-0 top-10 z-20 w-60 space-y-1 rounded-2xl bg-white p-2 text-[12px] shadow-xl">
              <button className="w-full rounded-xl px-3 py-2 text-left hover:bg-soft" onClick={() => sync("budget")}>
                Copy {monthLabel(addMonths(m, -1))} budget
              </button>
              <button className="w-full rounded-xl px-3 py-2 text-left hover:bg-soft" onClick={() => sync("actuals")}>
                Use {monthLabel(addMonths(m, -1))} actuals as budget
              </button>
            </span>
          )}
        </span>
        <HideUnusedButton on={hide} onClick={() => setHide(!hide)} />
        <PdfButton />
        <CsvButton rows={csvRows} name={`budget-${m}`} />
      </PageHeader>

      <div className="grid grid-cols-12 gap-3">
        <div className="col-span-12 space-y-3 lg:col-span-7">
          {BUCKETS.map((b) => {
            const groups = ix.groups[b].map((g) => ({ ...g, children: g.children.filter((c) => (c.enabled || used(c)) && (!hide || used(c))) })).filter((g) => g.children.length);
            if (!groups.length) return null;
            return (
              <section key={b} className="card">
                <div className="mb-2 flex items-center gap-2">
                  <Dot color={BUCKET_COLOR[b]} hatch={b === "transfer"} />
                  <h3 className="text-[13.5px] font-medium">{BUCKET_LABEL[b]}</h3>
                  <span className="ml-auto text-[11px] text-muted">of {totals[b].b ? fmtMoney(totals[b].b, { cents: true }) : "–"}</span>
                  <span className="text-[17px]">{fmtMoney(totals[b].a, { cents: true })}</span>
                </div>
                <table className="tbl w-full">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th className="w-[90px]">Progress</th>
                      <th className="text-right!">Budget</th>
                      <th className="text-right!">Actuals</th>
                      <th className="text-right!">Difference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((g) => (
                      <Fragment key={g.group?.id ?? b}>
                        {g.group && (
                          <tr className="bg-soft font-medium">
                            <td className="rounded-l-lg">{g.group.name}</td>
                            <td />
                            <td className="text-right">{c2(groupBudget(ix, m, g))}</td>
                            <td className="text-right">{c2(groupActual(ix, m, g))}</td>
                            <td className={clsx("rounded-r-lg text-right", diff(b, groupActual(ix, m, g), groupBudget(ix, m, g)) < 0 ? "text-expense" : "text-income")}>
                              {c2(diff(b, groupActual(ix, m, g), groupBudget(ix, m, g)))}
                            </td>
                          </tr>
                        )}
                        {g.children.map((c) => {
                          const a = actualFor(ix, m, c.id);
                          const bu = budgetFor(ix, m, c.id);
                          const d = diff(b, a, bu);
                          const p = bu ? a / bu : 0;
                          return (
                            <tr key={c.id} className="border-b border-line last:border-0">
                              <td className={clsx(g.group && "pl-6!", "text-ink/80")}>{c.name}</td>
                              <td>
                                <div className="h-[4px] w-[80px] rounded-full bg-soft">
                                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, p * 100))}%`, background: b === "expense" && p > 1 ? "#d3123f" : BUCKET_COLOR[b] }} />
                                </div>
                              </td>
                              <td className="text-right">
                                <BudgetInput value={bu} onCommit={(n) => setBudget(m, c.id, n)} />
                              </td>
                              <td className="text-right">{c2(a)}</td>
                              <td className={clsx("text-right", Math.abs(d) < 0.005 ? "text-muted" : d < 0 ? "text-expense" : "text-income")}>{c2(d)}</td>
                            </tr>
                          );
                        })}
                      </Fragment>
                    ))}
                    <tr className="font-medium" style={{ background: `${BUCKET_COLOR[b]}1f` }}>
                      <td className="rounded-l-lg">Total {BUCKET_LABEL[b].toLowerCase()}</td>
                      <td />
                      <td className="text-right">{c2(totals[b].b)}</td>
                      <td className="text-right">{c2(totals[b].a)}</td>
                      <td className="rounded-r-lg text-right">{c2(diff(b, totals[b].a, totals[b].b))}</td>
                    </tr>
                  </tbody>
                </table>
              </section>
            );
          })}
        </div>

        <div className="col-span-12 space-y-3 lg:col-span-5">
          <AllocationCard k="b" title="Budgets Allocation" />
          <AllocationCard k="a" title="Actuals Allocation" />
          <div className="grid grid-cols-2 gap-3">
            {BUCKETS.map((b) => (
              <Card key={b} title={BUCKET_LABEL[b]} color={BUCKET_COLOR[b]} hatch={b === "transfer"}>
                <Big value={totals[b].a} size={24} />
                <div className="mt-1.5">
                  <PctPill value={totals[b].b ? totals[b].a / totals[b].b : 0} bucket={b}>
                    of {fmtMoney(totals[b].b)}
                  </PctPill>
                </div>
              </Card>
            ))}
            <div className="col-span-2 grid grid-cols-2 gap-3">
              <Card title="Savings Rate" info="Savings as a share of income this month.">
                <p className="text-[22px]">{fmtPct(income.a ? totals.saving.a / income.a : 0)}</p>
              </Card>
              <Card title="Debt Rate" info="Debt payments as a share of income this month.">
                <p className="text-[22px]">{fmtPct(income.a ? totals.debt.a / income.a : 0)}</p>
              </Card>
            </div>
          </div>
          <Card title="Expense Breakdown" color={BUCKET_COLOR.expense} actions={<Segmented options={[{ value: "groups", label: "Groups" }, { value: "categories", label: "Categories" }]} value={by} onChange={setBy} />}>
            <Big value={totals.expense.a} size={24} />
            <div className="mt-3 flex items-center gap-4">
              <Donut size={140} total={totals.expense.a} data={[...top.map((r, i) => ({ name: r.name, value: r.value, color: EXPENSE_RAMP[i] })), { name: "Other", value: other, color: "#ddd", hatch: true }]} />
              <div className="flex-1 space-y-1.5 text-[12px]">
                {top.map((r, i) => (
                  <div key={r.id} className="flex items-center gap-2">
                    <Dot color={EXPENSE_RAMP[i]} />
                    <span className="truncate">{r.name}</span>
                    <span className="ml-auto text-muted">{fmtMoney(r.value)}</span>
                  </div>
                ))}
                {other > 0.5 && (
                  <div className="flex items-center gap-2">
                    <Dot hatch />
                    Other
                    <span className="ml-auto text-muted">{fmtMoney(other)}</span>
                  </div>
                )}
              </div>
            </div>
          </Card>
          <div className="grid grid-cols-2 gap-3">
            <Card title="Expense Types" color={BUCKET_COLOR.expense}>
              <div className="space-y-2.5">
                {typeSplit(ix, [m], "expense").map((t, i) => (
                  <ProgressRow key={t.key} label={t.key[0].toUpperCase() + t.key.slice(1)} share={t.share} color={["#d3123f", "#f0325a"][i]} />
                ))}
              </div>
            </Card>
            <Card title="Income Types" color={BUCKET_COLOR.income}>
              <div className="space-y-2.5">
                {typeSplit(ix, [m], "income").map((t, i) => (
                  <ProgressRow key={t.key} label={t.key[0].toUpperCase() + t.key.slice(1)} share={t.share} color={["#13805a", "#1aa572", "#7fd6b2"][i]} />
                ))}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
