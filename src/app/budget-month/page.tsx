"use client";

import Link from "next/link";
import clsx from "clsx";
import { Check, CircleAlert } from "lucide-react";
import { useReady } from "@/lib/store";
import { currentMonth, latestDataMonth, monthSlug, monthStatus, firstDataMonth } from "@/lib/finance";
import { PageHeader } from "@/components/ui";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function BudgetsPage() {
  const { ix, data } = useReady();
  const now = currentMonth();
  const firstYear = Math.min(data.profile.start_year, Number(firstDataMonth(ix).slice(0, 4)), Number(latestDataMonth(ix).slice(0, 4)));
  const years = Array.from({ length: 12 }, (_, i) => firstYear + i);

  return (
    <>
      <PageHeader title="Budgets" info="Pick a month to plan its budget and compare it against what actually happened.">
        <div className="flex items-center gap-4 rounded-full bg-white px-4 py-1.5 text-[11.5px] text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-ink" /> This month
          </span>
          <span className="flex items-center gap-1.5">
            <Check size={12} className="text-income" /> Balanced
          </span>
          <span className="flex items-center gap-1.5">
            <CircleAlert size={12} className="text-expense" /> Needs attention
          </span>
        </div>
      </PageHeader>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
        {years.map((y) => (
          <section key={y} className="card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[13.5px] font-medium">{y}</h3>
              {y === Number(now.slice(0, 4)) && <span className="rounded-full bg-soft px-2 py-0.5 text-[10.5px]">This year</span>}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {MONTHS.map((label, i) => {
                const m = `${y}-${String(i + 1).padStart(2, "0")}`;
                const st = monthStatus(ix, m);
                const isNow = m === now;
                return (
                  <Link
                    key={m}
                    href={`/budget/${monthSlug(m)}`}
                    className={clsx(
                      "flex items-center justify-center gap-1 rounded-xl py-2 text-[12px] transition",
                      isNow ? "bg-ink text-white" : st === "balanced" ? "bg-income/15 text-ink" : st === "attention" ? "bg-expense/10 text-ink" : "bg-soft text-muted hover:text-ink",
                    )}
                  >
                    {label}
                    {!isNow && st === "balanced" && <Check size={11} className="text-income" />}
                    {!isNow && st === "attention" && <CircleAlert size={11} className="text-expense" />}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
