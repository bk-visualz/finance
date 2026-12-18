"use client";

import { useState } from "react";
import { Crown } from "lucide-react";
import { useReady } from "@/lib/store";
import {
  bucketActual,
  bucketBudget,
  expenseBreakdown,
  fmtMoney,
  fmtPct,
  latestDataMonth,
  monthLabel,
  monthRange,
  monthShort,
  monthsToDate,
  netWorth,
  sumMonths,
  typeSplit,
} from "@/lib/finance";
import { BUCKET_COLOR, BUCKET_LABEL, type Bucket } from "@/lib/types";
import { EXPENSE_RAMP, useViewFrom } from "@/lib/hooks";
import { Big, Card, Dot, KpiTile, PageHeader, PctPill, ProgressRow, Segmented, StackBar, ViewFrom } from "../ui";
import { AreaTrend, Donut, MonthBars } from "../charts";

export function Overview() {
  const { ix, data } = useReady();
  const [from, setFrom] = useViewFrom(ix);
  const months = monthRange(from, 12);
  const toDate = monthsToDate(months);
  const [by, setBy] = useState<"categories" | "groups">("categories");

  const total = (b: Bucket) => sumMonths(months, (m) => bucketActual(ix, m, b));
  const budget = (b: Bucket, ms = months) => sumMonths(ms, (m) => bucketBudget(ix, m, b));

  // net worth = latest month with balances inside the window
  const latest = latestDataMonth(ix);
  const nwMonth = months.includes(latest) ? latest : months[months.length - 1] < latest ? months[months.length - 1] : latest;
  const nw = netWorth(ix, nwMonth).net;

  const out: Bucket[] = ["expense", "saving", "debt", "transfer"];
  const outTotals = out.map((b) => ({ b, v: total(b) }));
  const outSum = outTotals.reduce((s, x) => s + Math.max(0, x.v), 0);

  const breakdown = expenseBreakdown(ix, months, by);
  const expTotal = total("expense");
  const top = breakdown.slice(0, 5);
  const other = expTotal - top.reduce((s, r) => s + r.value, 0);

  const incomeSeries = months.map((m) => ({ label: monthShort(m), actual: bucketActual(ix, m, "income"), budget: bucketBudget(ix, m, "income") }));
  const expenseSeries = months.map((m) => ({ label: monthShort(m), value: m > latest ? null : bucketActual(ix, m, "expense") }));
  const thisMonthLabel = months.includes(latest) ? monthShort(latest) : undefined;

  return (
    <>
      <PageHeader eyebrow="Dashboard" title="Overview" info="A 12-month summary of your income, spending and net worth, starting from the month you pick.">
        <ViewFrom start={from} onChange={setFrom} />
      </PageHeader>

      <div className="grid grid-cols-12 gap-3">
        <Card dark title="Net Worth" color="#f2b632" href="/accounts" className="col-span-12 lg:col-span-4">
          <Big value={nw} dark size={32} />
          <div className="mt-3 flex items-center gap-2 text-[11px] text-white/60">
            <span className="rounded-full bg-gold px-2 py-[2px] font-medium text-ink">{monthLabel(nwMonth)}</span>
            latest month with balances
            <Crown size={30} className="ml-auto text-gold" fill="#f2b632" />
          </div>
        </Card>

        <Card title="Actuals Allocation Split" href="/analytics" info="How your money out was split between expenses, savings, debt and transfers over the period." className="col-span-12 lg:col-span-5">
          <StackBar parts={outTotals.map(({ b, v }) => ({ key: b, value: v, color: BUCKET_COLOR[b], hatch: b === "transfer" }))} />
          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1.5 text-[11.5px]">
            {outTotals.map(({ b, v }) => (
              <div key={b} className="flex items-center gap-2">
                <Dot color={BUCKET_COLOR[b]} hatch={b === "transfer"} />
                {b === "debt" ? "Debt" : BUCKET_LABEL[b]}
                <span className="ml-auto text-muted">{fmtMoney(v)}</span>
                <span className="w-11 text-right font-medium">{fmtPct(outSum ? Math.max(0, v) / outSum : 0, 1)}</span>
              </div>
            ))}
          </div>
        </Card>

        <section className="col-span-12 flex flex-col justify-end overflow-hidden rounded-[22px] bg-gradient-to-b from-[#d7d9de] to-[#8d919b] p-5 lg:col-span-3">
          <div className="mx-auto mb-auto mt-2 grid h-16 w-16 place-items-center rounded-full bg-white/50 text-xl font-medium text-ink/70">{(data.profile.display_name || "Me").slice(0, 2).toUpperCase()}</div>
          <p className="text-[11px] text-white/80">Welcome back,</p>
          <p className="text-lg font-medium text-white">{data.profile.display_name || "there"}</p>
        </section>

        <Card
          title="Expense Breakdown"
          color={BUCKET_COLOR.expense}
          href="/analytics"
          actions={<Segmented options={[{ value: "groups", label: "Groups" }, { value: "categories", label: "Categories" }]} value={by} onChange={setBy} />}
          className="col-span-12 lg:col-span-8"
        >
          <Big value={expTotal} />
          <div className="mt-1.5">
            <PctPill value={budget("expense") ? expTotal / budget("expense") : 0} bucket="expense">
              of {fmtMoney(budget("expense"))} budgeted · top 5 {by}
            </PctPill>
          </div>
          {expTotal ? (
            <div className="mt-4 flex flex-col items-center gap-6 md:flex-row">
              <Donut
                size={180}
                total={expTotal}
                data={[...top.map((r, i) => ({ name: r.name, value: r.value, color: EXPENSE_RAMP[i] })), { name: "Other", value: other, color: "#ddd", hatch: true }]}
              />
              <div className="w-full flex-1 space-y-2.5">
                {top.map((r, i) => (
                  <ProgressRow key={r.id} label={r.name} value={r.value} share={r.value / expTotal} color={EXPENSE_RAMP[i]} />
                ))}
                <ProgressRow label="Other" value={other} share={other / expTotal} color="#ddd" hatch />
              </div>
            </div>
          ) : (
            <p className="mt-4 text-[12px] text-muted">No expenses recorded for this period yet.</p>
          )}
        </Card>

        <Card title="Income Over 12 Months" color={BUCKET_COLOR.income} href="/analytics" className="col-span-12 lg:col-span-4">
          <Big value={total("income")} />
          <div className="mt-1.5 flex items-center">
            <PctPill value={budget("income", toDate) ? sumMonths(toDate, (m) => bucketActual(ix, m, "income")) / budget("income", toDate) : 0} bucket="income">
              of budget to date
            </PctPill>
            <span className="ml-auto flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-sm bg-income" />
                Actual
              </span>
              <span className="flex items-center gap-1 text-muted">
                <span className="hatch h-2 w-2 rounded-sm" />
                Budget
              </span>
            </span>
          </div>
          <div className="mt-3">
            <MonthBars data={incomeSeries} color={BUCKET_COLOR.income} highlight={thisMonthLabel} />
          </div>
        </Card>

        <div className="col-span-12 grid grid-cols-2 gap-3 md:grid-cols-5">
          {(["income", "expense", "saving", "debt", "transfer"] as Bucket[]).map((b) => (
            <KpiTile key={b} title={b === "debt" ? "Debt Payments" : `Actual ${BUCKET_LABEL[b]}`} bucket={b} value={total(b)} budget={budget(b)} href="/?view=breakdown" />
          ))}
        </div>

        <Card title="Total Expenses Over 12 Months" color={BUCKET_COLOR.expense} href="/?view=breakdown" className="col-span-12 lg:col-span-4">
          <Big value={expTotal} />
          <div className="mt-1.5">
            <PctPill value={budget("expense", toDate) ? sumMonths(toDate, (m) => bucketActual(ix, m, "expense")) / budget("expense", toDate) : 0} bucket="expense">
              of budget to date
            </PctPill>
          </div>
          <div className="mt-3">
            <AreaTrend data={expenseSeries} color={BUCKET_COLOR.expense} name="Expenses" />
          </div>
        </Card>

        <Card title="Income Types" color={BUCKET_COLOR.income} href="/categories" info="Active income is earned by working, passive income comes from assets, and windfalls are one-offs like gifts and refunds." className="col-span-12 md:col-span-6 lg:col-span-4">
          <div className="space-y-3">
            {typeSplit(ix, months, "income").map((t, i) => (
              <ProgressRow key={t.key} label={t.key[0].toUpperCase() + t.key.slice(1)} share={t.share} color={["#13805a", "#1aa572", "#7fd6b2"][i]} />
            ))}
          </div>
        </Card>

        <Card title="Expense Types" color={BUCKET_COLOR.expense} href="/categories" info="Fixed expenses stay the same each month (rent, insurance); variable ones change (groceries, dining)." className="col-span-12 md:col-span-6 lg:col-span-4">
          <div className="space-y-3">
            {typeSplit(ix, months, "expense").map((t, i) => (
              <ProgressRow key={t.key} label={t.key[0].toUpperCase() + t.key.slice(1)} share={t.share} color={["#d3123f", "#f0325a"][i]} />
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
