"use client";

import { useMemo, useState } from "react";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useReady } from "@/lib/store";
import {
  accountBalance,
  actualFor,
  adherenceScore,
  bucketActual,
  bucketBudget,
  expenseBreakdown,
  fmtMoney,
  fmtPct,
  groupActual,
  latestDataMonth,
  monthLabel,
  monthRange,
  monthsToDate,
  netWorth,
  sumMonths,
} from "@/lib/finance";
import { BUCKETS, BUCKET_COLOR, BUCKET_LABEL, type Bucket, type Transaction } from "@/lib/types";
import { useViewFrom } from "@/lib/hooks";
import { Card, Empty, PageHeader, Pager, ProgressRow, RoundButton, Segmented, Select, ToggleChip, ViewFrom } from "@/components/ui";
import { AreaTrend, Gauge, MultiLine, Sankey, type FlowNode } from "@/components/charts";

function TxnTable({ rows, extra }: { rows: Transaction[]; extra: (t: Transaction) => React.ReactNode[] }) {
  const { ix } = useReady();
  const [sortDesc, setSortDesc] = useState(true);
  const [page, setPage] = useState(0);
  const [per, setPer] = useState(10);
  const sorted = [...rows].sort((a, b) => (sortDesc ? Math.abs(b.amount) - Math.abs(a.amount) : b.date.localeCompare(a.date)));
  const pages = Math.ceil(sorted.length / per);
  return (
    <>
      <div className="mb-1 mt-4 flex items-center justify-between">
        <h4 className="text-[12.5px] font-medium">Transactions</h4>
        <button onClick={() => setSortDesc(!sortDesc)} className="rounded-full bg-soft px-3 py-1 text-[11.5px]">
          {sortDesc ? "Sort by date" : "View Top Transactions"}
        </button>
      </div>
      {sorted.length ? (
        <table className="tbl w-full">
          <thead>
            <tr>
              <th>Date</th>
              <th className="text-right!">Amount</th>
              <th>Description</th>
              <th>{ix ? "Details" : ""}</th>
            </tr>
          </thead>
          <tbody>
            {sorted.slice(page * per, page * per + per).map((t) => (
              <tr key={t.id} className="border-b border-line last:border-0">
                <td className="text-muted">{t.date}</td>
                <td className={t.amount < 0 ? "text-right text-expense" : "text-right text-income"}>{fmtMoney(t.amount, { cents: true, parens: false })}</td>
                <td className="max-w-[180px] truncate">{t.description}</td>
                <td className="text-muted">{extra(t).join(" · ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="py-6 text-center text-[12px] text-muted">No results.</p>
      )}
      <Pager page={page} pages={pages} setPage={setPage} perPage={per} setPerPage={setPer} />
    </>
  );
}

export default function AnalyticsPage() {
  const { ix, data } = useReady();
  const [from, setFrom] = useViewFrom(ix);
  const months = monthRange(from, 12);
  const toDate = monthsToDate(months);
  const labels = months.map(monthLabel);
  const latest = latestDataMonth(ix);
  const live = (m: string, v: number) => (m > latest ? null : v);

  /* cash flow */
  const [flowTab, setFlowTab] = useState<"overview" | Bucket>("overview");
  const [zoom, setZoom] = useState(1);
  const flow = useMemo(() => {
    const nodes: FlowNode[] = [];
    const links: { source: number; target: number; value: number }[] = [];
    const add = (name: string, color: string) => nodes.push({ name, color }) - 1;
    const incomeNode = add("Income", BUCKET_COLOR.income);
    const showIncomeSources = flowTab === "overview" || flowTab === "income";
    if (showIncomeSources)
      for (const g of ix.groups.income) {
        const v = sumMonths(months, (m) => groupActual(ix, m, g));
        if (v > 0.5) links.push({ source: add(g.group!.name, "#7fd6b2"), target: incomeNode, value: v });
      }
    const outs: Bucket[] = flowTab === "overview" || flowTab === "income" ? ["expense", "saving", "debt", "transfer"] : [flowTab];
    for (const b of outs) {
      const total = sumMonths(months, (m) => bucketActual(ix, m, b));
      if (total <= 0.5) continue;
      const bn = add(BUCKET_LABEL[b], BUCKET_COLOR[b]);
      links.push({ source: incomeNode, target: bn, value: total });
      if (flowTab !== "overview" && flowTab !== "income") {
        if (b === "expense") {
          for (const r of expenseBreakdown(ix, months, "groups")) if (r.value > 0.5) links.push({ source: bn, target: add(r.name, "#f89bb0"), value: r.value });
        } else
          for (const c of ix.leaves[b]) {
            const v = sumMonths(months, (m) => actualFor(ix, m, c.id));
            if (v > 0.5) links.push({ source: bn, target: add(c.name, BUCKET_COLOR[b]), value: v });
          }
      } else if (b === "expense" && flowTab === "overview") {
        for (const r of expenseBreakdown(ix, months, "groups")) if (r.value > 0.5) links.push({ source: bn, target: add(r.name, "#f89bb0"), value: r.value });
      }
    }
    // income must cover outflows for a valid sankey: top up the Income node when outflow > inflow
    const inSum = links.filter((l) => l.target === incomeNode).reduce((s, l) => s + l.value, 0);
    const outSum = links.filter((l) => l.source === incomeNode).reduce((s, l) => s + l.value, 0);
    if (outSum > inSum + 0.5 && showIncomeSources) links.push({ source: add("From balances", "#b9bcc4"), target: incomeNode, value: outSum - inSum });
    return { nodes, links: links.filter((l) => l.value > 0) };
  }, [ix, months, flowTab]);

  /* budget vs actuals */
  const [bvaBuckets, setBvaBuckets] = useState<Bucket[]>(["expense"]);
  const [bvaShow, setBvaShow] = useState({ budget: true, actual: true });
  const bvaData = months.map((m, i) => {
    const row: Record<string, number | string | null> = { label: labels[i] };
    for (const b of bvaBuckets) {
      row[`${b}_a`] = live(m, bucketActual(ix, m, b));
      row[`${b}_b`] = bucketBudget(ix, m, b);
    }
    return row;
  });

  const income = sumMonths(months, (m) => bucketActual(ix, m, "income"));
  const score = adherenceScore(ix, toDate);
  const hasBudgets = toDate.some((m) => BUCKETS.some((b) => bucketBudget(ix, m, b)));

  /* account analyser */
  const [acctId, setAcctId] = useState(data.accounts[0]?.id ?? "");
  const acct = ix.acctById.get(acctId);
  const acctSeries = months.map((m, i) => ({ label: labels[i], value: live(m, acct ? accountBalance(ix, acct, m) : 0) }));
  const inMonths = (t: Transaction) => t.date.slice(0, 7) >= months[0] && t.date.slice(0, 7) <= months[11];
  const acctTx = ix.posted.filter((t) => t.account_id === acctId && inMonths(t));

  /* category analyser */
  const [catBucket, setCatBucket] = useState<Bucket>("expense");
  const leaves = ix.leaves[catBucket];
  const [catId, setCatId] = useState(() => ix.leaves.expense.find((c) => c.name === "Rent")?.id ?? ix.leaves.expense[0]?.id ?? "");
  const effCat = leaves.some((c) => c.id === catId) ? catId : leaves[0]?.id ?? "";
  const catSeries = months.map((m, i) => ({ label: labels[i], value: live(m, actualFor(ix, m, effCat)) }));
  const catTx = ix.posted.filter((t) => t.category_id === effCat && inMonths(t));

  /* category breakdown */
  const [cbBucket, setCbBucket] = useState<Bucket>("expense");
  const cbRows = ix.leaves[cbBucket]
    .map((c) => ({ c, v: sumMonths(months, (m) => actualFor(ix, m, c.id)) }))
    .filter((r) => Math.abs(r.v) > 0.5)
    .sort((a, b) => b.v - a.v);
  const cbTotal = cbRows.reduce((s, r) => s + Math.max(0, r.v), 0);

  const nwSeries = months.map((m, i) => ({ label: labels[i], value: live(m, netWorth(ix, m).net) }));
  const nwKnown = nwSeries.filter((x) => x.value != null) as { label: string; value: number }[];

  return (
    <>
      <PageHeader title="Analytics" info="Dig into how money moved over a 12-month window.">
        <ViewFrom start={from} onChange={setFrom} />
      </PageHeader>

      <div className="grid grid-cols-12 gap-3">
        <Card
          title="Cash Flow Visualisation"
          info="Where income came from and where it went. Widths are proportional to the amounts."
          className="col-span-12"
          actions={
            <div className="flex items-center gap-2">
              <Segmented
                options={[{ value: "overview", label: "Overview" }, ...BUCKETS.map((b) => ({ value: b, label: b === "debt" ? "Debt" : BUCKET_LABEL[b] }))]}
                value={flowTab}
                onChange={(v) => setFlowTab(v as typeof flowTab)}
              />
              <RoundButton label="Zoom in" onClick={() => setZoom(Math.min(2.5, zoom + 0.25))}>
                <ZoomIn size={13} />
              </RoundButton>
              <RoundButton label="Zoom out" onClick={() => setZoom(Math.max(1, zoom - 0.25))}>
                <ZoomOut size={13} />
              </RoundButton>
              <RoundButton label="Reset" onClick={() => setZoom(1)}>
                <RotateCcw size={13} />
              </RoundButton>
            </div>
          }
        >
          <Sankey nodes={flow.nodes} links={flow.links} zoom={zoom} />
        </Card>

        <div className="col-span-12 grid grid-cols-2 gap-3 lg:col-span-4">
          <Card title="Budget Adherence Score" info="How closely your actuals matched your budget, for months up to today." className="col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <span className={`rounded-full px-2 py-0.5 text-[10.5px] ${score >= 0.8 ? "bg-income/15 text-income" : "bg-expense/10 text-expense"}`}>● {hasBudgets ? (score >= 0.8 ? "On budget" : "Off budget") : "No budgets yet"}</span>
                <p className="mt-2 max-w-[150px] text-[11px] text-muted">How closely your actuals matched your budget</p>
              </div>
              <Gauge value={score} />
            </div>
          </Card>
          <Card title="Savings Rate" info="Savings ÷ income.">
            <p className="text-[24px]">{fmtPct(income ? sumMonths(months, (m) => bucketActual(ix, m, "saving")) / income : 0, 2)}</p>
          </Card>
          <Card title="Debt Payment Rate" info="Debt payments ÷ income.">
            <p className="text-[24px]">{fmtPct(income ? sumMonths(months, (m) => bucketActual(ix, m, "debt")) / income : 0, 2)}</p>
          </Card>
        </div>

        <Card
          title="Budget vs. Actuals"
          className="col-span-12 lg:col-span-8"
          actions={
            <div className="flex flex-wrap items-center gap-1.5">
              <ToggleChip on={bvaShow.budget} onClick={() => setBvaShow({ ...bvaShow, budget: !bvaShow.budget })}>
                Budget
              </ToggleChip>
              <ToggleChip on={bvaShow.actual} onClick={() => setBvaShow({ ...bvaShow, actual: !bvaShow.actual })}>
                Actual
              </ToggleChip>
              <span className="mx-1 h-4 w-px bg-line" />
              {BUCKETS.map((b) => (
                <ToggleChip key={b} on={bvaBuckets.includes(b)} onClick={() => setBvaBuckets(bvaBuckets.includes(b) ? bvaBuckets.filter((x) => x !== b) : [...bvaBuckets, b])}>
                  {b === "debt" ? "Debt" : BUCKET_LABEL[b]}
                </ToggleChip>
              ))}
            </div>
          }
        >
          <MultiLine
            data={bvaData}
            series={bvaBuckets.flatMap((b) => [
              ...(bvaShow.actual ? [{ key: `${b}_a`, name: `${BUCKET_LABEL[b]} actual`, color: BUCKET_COLOR[b] }] : []),
              ...(bvaShow.budget ? [{ key: `${b}_b`, name: `${BUCKET_LABEL[b]} budget`, color: BUCKET_COLOR[b], dashed: true }] : []),
            ])}
          />
        </Card>

        <Card title="Account Analyser" className="col-span-12 lg:col-span-6" actions={<Select value={acctId} onChange={setAcctId} options={data.accounts.map((a) => ({ value: a.id, label: a.name }))} />}>
          <AreaTrend data={acctSeries} color="#f2b632" name="Balance" />
          <TxnTable rows={acctTx} extra={(t) => [t.category_id ? ix.catById.get(t.category_id)?.name ?? "" : "Uncategorised"]} />
        </Card>

        <Card
          title="Category Analyser"
          className="col-span-12 lg:col-span-6"
          actions={
            <div className="flex gap-1.5">
              <Select value={catBucket} onChange={setCatBucket} options={BUCKETS.map((b) => ({ value: b, label: BUCKET_LABEL[b] }))} />
              <Select value={effCat} onChange={setCatId} options={leaves.map((c) => ({ value: c.id, label: c.name }))} className="max-w-[160px]" />
            </div>
          }
        >
          <AreaTrend data={catSeries} color={BUCKET_COLOR[catBucket]} name="Actual" />
          <TxnTable rows={catTx} extra={(t) => [t.account_id ? ix.acctById.get(t.account_id)?.name ?? "" : ""]} />
        </Card>

        <Card title="Category Breakdown" className="col-span-12" actions={<Select value={cbBucket} onChange={setCbBucket} options={BUCKETS.map((b) => ({ value: b, label: BUCKET_LABEL[b] }))} />}>
          {cbRows.length ? (
            <div className="grid gap-x-8 gap-y-3 md:grid-cols-2">
              {cbRows.map((r) => (
                <ProgressRow key={r.c.id} label={r.c.name} value={r.v} share={cbTotal ? Math.max(0, r.v) / cbTotal : 0} color={BUCKET_COLOR[cbBucket]} />
              ))}
            </div>
          ) : (
            <Empty>Nothing recorded for these category types in this period.</Empty>
          )}
        </Card>

        <Card dark title="Net Worth Analyser" color="#f2b632" className="col-span-12" href="/accounts">
          <AreaTrend data={nwSeries} color="#f2b632" dark height={220} name="Net worth" />
          <p className="mt-1 text-[11px] text-white/50">
            {nwKnown.length > 0 && `${nwKnown[0].label}: ${fmtMoney(nwKnown[0].value)} → ${nwKnown[nwKnown.length - 1].label}: ${fmtMoney(nwKnown[nwKnown.length - 1].value)}`}
          </p>
        </Card>
      </div>
    </>
  );
}
