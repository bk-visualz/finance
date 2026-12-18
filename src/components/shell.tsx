"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import clsx from "clsx";
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  CalendarDays,
  LayoutGrid,
  ListChecks,
  LogOut,
  ReceiptText,
  RefreshCw,
  Settings,
  Tags,
  Target,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useFinance } from "@/lib/store";
import { addMonths, currentMonth, monthLabel, monthSlug, uncategorised } from "@/lib/finance";
import { hasSupabase, supabase } from "@/lib/supabase";
import { Login } from "./login";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutGrid },
  { href: "/analytics", label: "Analytics", icon: TrendingUp },
  { href: "/budget-month", label: "Budgets", icon: BarChart3 },
  { href: "/categories", label: "Categories", icon: Tags },
  { href: "/accounts", label: "Accounts", icon: Wallet },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/subscriptions", label: "Subscriptions", icon: RefreshCw },
  { href: "/bills", label: "Bills", icon: ReceiptText },
  { href: "/goals", label: "Goals", icon: Target },
];

const SUBTABS: Record<string, { label: string; href: string; view: string | null }[]> = {
  "/": [
    { label: "Overview", href: "/", view: null },
    { label: "Monthly Breakdown", href: "/?view=breakdown", view: "breakdown" },
  ],
  "/transactions": [
    { label: "Posted", href: "/transactions", view: null },
    { label: "Pending", href: "/transactions?view=pending", view: "pending" },
    { label: "Excluded", href: "/transactions?view=excluded", view: "excluded" },
    { label: "Rules", href: "/transactions?view=rules", view: "rules" },
  ],
};

function SubTabs() {
  const path = usePathname();
  const params = useSearchParams();
  const tabs = SUBTABS[path];
  if (!tabs) return null;
  const view = params.get("view");
  return (
    <nav className="flex gap-6 text-[13px]">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={clsx("relative py-1", view === t.view ? "text-white after:absolute after:-bottom-[3px] after:left-0 after:h-[2px] after:w-full after:bg-white" : "text-white/55 hover:text-white/80")}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <span className={clsx("flex items-center gap-1.5 text-[15px] font-semibold tracking-tight", dark ? "text-ink" : "text-white")}>
      <span className="flex items-end gap-[2px]">
        <span className="h-2 w-[5px] rounded-sm bg-gold" />
        <span className="h-3 w-[5px] rounded-sm bg-gold" />
        <span className="h-[14px] w-[5px] rounded-sm bg-income" />
      </span>
      my<span className="text-income">finance</span>
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { status, error, data, ix } = useFinance();
  const path = usePathname();
  const now = currentMonth();
  const quick = [addMonths(now, -1), now, addMonths(now, 1)];
  const errorsCount = ix ? uncategorised(ix).length : 0;

  if (status === "signed-out") return <Login />;
  if (status === "error")
    return (
      <div className="grid min-h-screen place-items-center p-8 text-center">
        <div className="card max-w-md">
          <p className="font-medium">Couldn&apos;t load your data</p>
          <p className="mt-2 text-sm text-muted">{error}</p>
        </div>
      </div>
    );

  const setupDone = data
    ? [
        data.accounts.length > 0,
        data.categories.some((c) => c.enabled),
        data.transactions.length > 0,
        data.budgets.length > 0,
        errorsCount === 0,
        data.rules.length > 0,
        data.bills.some((b) => b.name),
        data.goals.some((g) => g.name),
        Boolean(data.profile.display_name),
      ].filter(Boolean).length
    : 0;

  return (
    <div className="min-h-screen bg-navy">
      <header className="flex h-[58px] items-center bg-navy pl-5 pr-5">
        <Link href="/" className="w-[188px] shrink-0">
          <Logo />
        </Link>
        <Suspense>
          <SubTabs />
        </Suspense>
        <div className="ml-auto flex items-center gap-3">
          <button className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white/80" aria-label="Notifications">
            <Bell size={15} />
          </button>
          <Link href="/settings" aria-label="Settings and profile" className="grid h-8 w-8 place-items-center rounded-full bg-white/85 text-[12px] font-semibold text-navy">
            {(data?.profile.display_name || "Me").slice(0, 2).toUpperCase()}
          </Link>
        </div>
      </header>
      <div className="flex min-h-[calc(100vh-58px)] bg-white">
        <aside className="sticky top-[58px] flex h-[calc(100vh-58px)] w-[180px] shrink-0 flex-col bg-white px-3 pb-4 pt-5">
          <p className="px-2 pb-2 text-[10px] uppercase tracking-wider text-muted">Menu</p>
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href) || (href === "/budget-month" && path.startsWith("/budget"));
            return (
              <Link key={href} href={href} className={clsx("mb-0.5 flex items-center gap-2.5 rounded-xl px-2.5 py-[7px] text-[13px]", active ? "bg-soft font-medium" : "text-ink/80 hover:bg-soft/60")}>
                <Icon size={15} strokeWidth={1.7} />
                {label}
              </Link>
            );
          })}
          <p className="mt-5 px-2 pb-2 text-[10px] uppercase tracking-wider text-muted">Quick access</p>
          {quick.map((m) => (
            <Link key={m} href={`/budget/${monthSlug(m)}`} className={clsx("mb-0.5 flex items-center gap-2.5 rounded-xl px-2.5 py-[6px] text-[12.5px]", path === `/budget/${monthSlug(m)}` ? "bg-soft text-ink" : "text-muted hover:bg-soft/60")}>
              <CalendarDays size={14} strokeWidth={1.6} />
              {monthLabel(m).replace(" ", " ")}
            </Link>
          ))}
          <div className="mt-auto space-y-0.5">
            <Link href="/settings#setup" className="flex items-center gap-2.5 rounded-xl px-2.5 py-[7px] text-[13px] text-ink/80 hover:bg-soft/60">
              <ListChecks size={15} strokeWidth={1.7} />
              <span className="whitespace-nowrap">Setup Guide</span>
              <span className="ml-auto rounded-full bg-gold px-1.5 text-[10px] font-medium">{setupDone}/9</span>
            </Link>
            <Link href="/settings" className="flex items-center gap-2.5 rounded-xl px-2.5 py-[7px] text-[13px] text-ink/80 hover:bg-soft/60">
              <Settings size={15} strokeWidth={1.7} />
              Settings
            </Link>
            {hasSupabase && (
              <button onClick={() => supabase().auth.signOut()} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-[7px] text-[13px] text-ink/80 hover:bg-soft/60">
                <LogOut size={15} strokeWidth={1.7} />
                Sign out
              </button>
            )}
          </div>
        </aside>
        <main className="min-w-0 flex-1 rounded-tl-[28px] bg-page">
          <div className="mx-auto max-w-[1240px] px-8 pb-16 pt-6">
            {status === "loading" || !data ? (
              <div className="grid h-[60vh] place-items-center text-muted">
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-muted/40 border-t-ink" />
              </div>
            ) : (
              children
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
