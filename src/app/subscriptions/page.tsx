"use client";

import { useMemo } from "react";
import { Repeat } from "lucide-react";
import { useReady } from "@/lib/store";
import { addMonths, fmtMoney, monthKey, monthRange, monthShort } from "@/lib/finance";
import type { Transaction } from "@/lib/types";
import { Big, Card, Empty, PageHeader, ProgressRow } from "@/components/ui";
import { MonthBars } from "@/components/charts";

const norm = (s: string) => s.toLowerCase().replace(/[0-9*#]+/g, "").replace(/\s+/g, " ").trim();
const DAY = 86400000;

interface Sub {
  key: string;
  name: string;
  txns: Transaction[];
  last: Transaction;
  every: "weekly" | "monthly" | "yearly";
  monthly: number;
  next: string;
}

function summarise(txns: Transaction[]): Sub[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of txns) {
    const k = norm(t.description);
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return [...groups.entries()].map(([key, list]) => {
    const sorted = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const last = sorted[sorted.length - 1];
    const gaps = sorted.slice(1).map((t, i) => (Date.parse(t.date) - Date.parse(sorted[i].date)) / DAY);
    const med = gaps.length ? [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)] : 30;
    const every = med < 12 ? "weekly" : med > 200 ? "yearly" : "monthly";
    const amt = Math.abs(last.amount);
    const monthly = every === "weekly" ? (amt * 52) / 12 : every === "yearly" ? amt / 12 : amt;
    const step = every === "weekly" ? 7 : every === "yearly" ? 365 : 30.44;
    const next = new Date(Date.parse(last.date) + step * DAY).toISOString().slice(0, 10);
    return { key, name: last.description, txns: sorted, last, every, monthly, next };
  });
}

export default function SubscriptionsPage() {
  const { ix, data, upsert } = useReady();
  const subTx = data.transactions.filter((t) => t.status === "posted" && t.is_subscription);
  const subs = useMemo(() => summarise(subTx).sort((a, b) => b.monthly - a.monthly), [subTx]);

  // subscriptions that look recurring but aren't tagged yet: same description in 3+ different months
  const suggestions = useMemo(() => {
    const untagged = ix.posted.filter((t) => !t.is_subscription && t.amount < 0 && t.bucket === "expense");
    return summarise(untagged)
      .filter((s) => new Set(s.txns.map((t) => monthKey(t.date))).size >= 3 && s.every !== "weekly" && s.txns.every((t) => Math.abs(Math.abs(t.amount) - Math.abs(s.last.amount)) / Math.abs(s.last.amount) < 0.25))
      .sort((a, b) => b.monthly - a.monthly)
      .slice(0, 12);
  }, [ix]);

  // "today" for renewals: now, or the last transaction date if the data stops earlier (e.g. an old import)
  const lastDate = ix.posted.reduce((m, t) => (t.date > m ? t.date : m), "");
  const ref = lastDate && Date.now() - Date.parse(lastDate) > 60 * DAY ? Date.parse(lastDate) : Date.now();
  const cur = monthKey(new Date(ref));
  const months = monthRange(addMonths(cur, -11), 12);
  const series = months.map((m) => ({ label: monthShort(m), actual: -subTx.filter((t) => monthKey(t.date) === m).reduce((s, t) => s + t.amount, 0), budget: 0 }));
  const total12 = series.reduce((s, x) => s + x.actual, 0);
  const active = subs.filter((s) => Date.parse(s.next) > ref - 45 * DAY);
  const estMonthly = active.reduce((s, x) => s + x.monthly, 0);
  const soon = active.filter((s) => Date.parse(s.next) - ref < 30 * DAY).sort((a, b) => a.next.localeCompare(b.next));
  const maxMonthly = Math.max(1, ...subs.map((s) => s.monthly));

  return (
    <>
      <PageHeader title="Subscriptions" info="Built from transactions tagged as subscriptions. Tag them with the ↻ button on the Transactions page, with a rule, or from the suggestions here." />
      <div className="grid grid-cols-12 gap-3">
        <div className="col-span-12 space-y-3 lg:col-span-7">
          <Card title="Subscriptions">
            {subs.length ? (
              <table className="tbl w-full">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>How often</th>
                    <th className="text-right!">Last charge</th>
                    <th className="text-right!">Per month</th>
                    <th>Next renewal</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.key} className="border-b border-line last:border-0">
                      <td className="capitalize">{s.name}</td>
                      <td className="capitalize text-muted">{s.every}</td>
                      <td className="text-right">{fmtMoney(Math.abs(s.last.amount), { cents: true })}</td>
                      <td className="text-right font-medium">{fmtMoney(s.monthly, { cents: true })}</td>
                      <td className="text-muted">{s.next}</td>
                      <td>
                        <button className="text-[11px] text-muted hover:text-expense" onClick={() => upsert("transactions", s.txns.map((t) => ({ ...t, is_subscription: false })))}>
                          Untag
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Empty>No subscriptions yet. Tag a transaction as a subscription on the Transactions page, or pick from the suggestions below.</Empty>
            )}
          </Card>
          {suggestions.length > 0 && (
            <Card title="Looks like a subscription" info="Charges with the same description and a similar amount in at least three different months.">
              <ul className="divide-y divide-line text-[12.5px]">
                {suggestions.map((s) => (
                  <li key={s.key} className="flex items-center gap-3 py-2">
                    <span className="capitalize">{s.name}</span>
                    <span className="text-[11px] text-muted">{s.txns.length} charges · {s.every}</span>
                    <span className="ml-auto">{fmtMoney(Math.abs(s.last.amount), { cents: true })}</span>
                    <button className="flex items-center gap-1 rounded-full bg-soft px-2.5 py-1 text-[11px]" onClick={() => upsert("transactions", s.txns.map((t) => ({ ...t, is_subscription: true })))}>
                      <Repeat size={11} /> Track
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
        <div className="col-span-12 space-y-3 lg:col-span-5">
          <div className="grid grid-cols-3 gap-3">
            <Card title="Active">
              <p className="text-[24px]">{active.length}</p>
            </Card>
            <Card title="Est. Monthly">
              <p className="text-[22px]">{estMonthly ? fmtMoney(estMonthly) : "–"}</p>
            </Card>
            <Card title="Est. Yearly">
              <p className="text-[22px]">{estMonthly ? fmtMoney(estMonthly * 12) : "–"}</p>
            </Card>
          </div>
          <Card title="Spend by subscription">
            {subs.length ? (
              <div className="space-y-2.5">
                {subs.slice(0, 8).map((s) => (
                  <ProgressRow key={s.key} label={s.name} value={s.monthly} share={s.monthly / maxMonthly} color="#7c6be6" right={<span className="text-[10.5px] text-muted">/mo</span>} />
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-muted">No subscription spend yet.</p>
            )}
          </Card>
          <Card title="Subscription spend in the last 12 months">
            <Big value={total12} size={24} />
            <p className="text-[11px] text-muted">Avg {fmtMoney(total12 / 12)} / mo over the last 12 months</p>
            <MonthBars data={series} color="#7c6be6" height={150} />
          </Card>
          <Card title="Renewing in the next 30 days">
            {soon.length ? (
              <ul className="space-y-1.5 text-[12.5px]">
                {soon.map((s) => (
                  <li key={s.key} className="flex">
                    <span className="capitalize">{s.name}</span>
                    <span className="ml-auto text-muted">
                      {s.next} · {fmtMoney(Math.abs(s.last.amount), { cents: true })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12px] text-muted">Nothing due.</p>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
