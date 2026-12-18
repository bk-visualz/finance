"use client";

import { Fragment, useState } from "react";
import clsx from "clsx";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useReady } from "@/lib/store";
import {
  actualFor,
  budgetFor,
  bucketActual,
  bucketBudget,
  currentMonth,
  fmtMoney,
  groupActual,
  groupBudget,
  monthLabel,
  monthRange,
  monthsToDate,
  sumMonths,
} from "@/lib/finance";
import { BUCKETS, BUCKET_COLOR, BUCKET_LABEL, type Category } from "@/lib/types";
import { useViewFrom } from "@/lib/hooks";
import { CsvButton, Dot, HideUnusedButton, PageHeader, PdfButton, PctPill, Segmented, ViewFrom } from "../ui";

const cell = (v: number) => (Math.abs(v) < 0.005 ? "–" : fmtMoney(v));

export function Breakdown() {
  const { ix } = useReady();
  const [from, setFrom] = useViewFrom(ix);
  const [mode, setMode] = useState<"budget" | "actuals">("actuals");
  const [hide, setHide] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const months = monthRange(from, 12);
  const now = currentMonth();
  const val = (m: string, id: string) => (mode === "actuals" ? actualFor(ix, m, id) : budgetFor(ix, m, id));
  const used = (c: Category) => months.some((m) => Math.abs(actualFor(ix, m, c.id)) > 0.004 || Math.abs(budgetFor(ix, m, c.id)) > 0.004);

  const csvRows = () => {
    const rows: (string | number)[][] = [["Bucket", "Category", ...months.map(monthLabel), "Total"]];
    for (const b of BUCKETS)
      for (const g of ix.groups[b])
        for (const c of g.children) {
          const vals = months.map((m) => Math.round(val(m, c.id) * 100) / 100);
          rows.push([BUCKET_LABEL[b], c.name, ...vals, Math.round(vals.reduce((s, x) => s + x, 0) * 100) / 100]);
        }
    return rows;
  };

  return (
    <>
      <PageHeader eyebrow="Dashboard" title="Monthly Breakdown" info="Every category, month by month. Switch between what you planned (Budget) and what happened (Actuals).">
        <Segmented options={[{ value: "budget", label: "Budget" }, { value: "actuals", label: "Actuals" }]} value={mode} onChange={setMode} />
        <ViewFrom start={from} onChange={setFrom} />
        <HideUnusedButton on={hide} onClick={() => setHide(!hide)} />
        <PdfButton />
        <CsvButton rows={csvRows} name={`breakdown-${mode}-${from}`} />
      </PageHeader>

      <div className="space-y-3">
        {BUCKETS.map((b) => {
          const toDate = monthsToDate(months);
          const actualToDate = sumMonths(toDate, (m) => bucketActual(ix, m, b));
          const budgetToDate = sumMonths(toDate, (m) => bucketBudget(ix, m, b));
          const groups = ix.groups[b]
            .map((g) => ({ ...g, children: g.children.filter((c) => (c.enabled || used(c)) && (!hide || used(c))) }))
            .filter((g) => g.children.length);
          if (!groups.length) return null;
          const total = (m: string) => (mode === "actuals" ? bucketActual(ix, m, b) : bucketBudget(ix, m, b));
          return (
            <section key={b} className="card overflow-x-auto">
              <div className="mb-2 flex items-center gap-2">
                <Dot color={BUCKET_COLOR[b]} hatch={b === "transfer"} />
                <h3 className="text-[13.5px] font-medium">{BUCKET_LABEL[b]}</h3>
                <div className="ml-auto flex items-center gap-3">
                  <PctPill value={budgetToDate ? actualToDate / budgetToDate : 0} bucket={b}>
                    of budget to date
                  </PctPill>
                  <span className="text-[11px] text-muted">Actual to date</span>
                  <span className="text-[17px]">{fmtMoney(actualToDate)}</span>
                </div>
              </div>
              <table className="tbl w-full min-w-[980px]">
                <thead>
                  <tr>
                    <th className="w-[190px]">Category</th>
                    {months.map((m) => (
                      <th key={m} className={clsx("text-right!", m === now && "bg-soft font-medium text-ink!")}>
                        {monthLabel(m)}
                      </th>
                    ))}
                    <th className="text-right!">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => {
                    const key = g.group?.id ?? b;
                    const open = !collapsed.has(key);
                    const gv = (m: string) => (mode === "actuals" ? groupActual(ix, m, g) : groupBudget(ix, m, g));
                    return (
                      <Fragment key={key}>
                        {g.group && (
                          <tr className="bg-soft font-medium">
                            <td className="rounded-l-lg">
                              <button
                                className="flex items-center gap-1"
                                onClick={() => {
                                  const n = new Set(collapsed);
                                  if (open) n.add(key);
                                  else n.delete(key);
                                  setCollapsed(n);
                                }}
                              >
                                {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                                {g.group.name}
                              </button>
                            </td>
                            {months.map((m) => (
                              <td key={m} className="text-right">
                                {cell(gv(m))}
                              </td>
                            ))}
                            <td className="rounded-r-lg text-right">{cell(sumMonths(months, gv))}</td>
                          </tr>
                        )}
                        {open &&
                          g.children.map((c) => (
                            <tr key={c.id} className="border-b border-line last:border-0">
                              <td className={clsx(g.group && "pl-7!", "text-ink/80")}>{c.name}</td>
                              {months.map((m) => (
                                <td key={m} className={clsx("text-right text-ink/80", m === now && "bg-soft")}>
                                  {cell(val(m, c.id))}
                                </td>
                              ))}
                              <td className="text-right font-medium">{cell(sumMonths(months, (m) => val(m, c.id)))}</td>
                            </tr>
                          ))}
                      </Fragment>
                    );
                  })}
                  <tr className="font-medium" style={{ background: `${BUCKET_COLOR[b]}1f` }}>
                    <td className="rounded-l-lg">Total {BUCKET_LABEL[b].toLowerCase()}</td>
                    {months.map((m) => (
                      <td key={m} className="text-right">
                        {cell(total(m))}
                      </td>
                    ))}
                    <td className="rounded-r-lg text-right">{cell(sumMonths(months, total))}</td>
                  </tr>
                </tbody>
              </table>
            </section>
          );
        })}
      </div>
    </>
  );
}
