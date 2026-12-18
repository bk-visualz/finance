"use client";

import { useState } from "react";
import { Crown, Pencil, Plus, Trash2 } from "lucide-react";
import clsx from "clsx";
import { useReady } from "@/lib/store";
import { accountBalance, fmtMoney, latestDataMonth, monthEnd, monthLabel, monthRange, netWorth, openingNetWorth } from "@/lib/finance";
import { ACCOUNT_KIND_LABEL, type Account, type AccountKind } from "@/lib/types";
import { useViewFrom } from "@/lib/hooks";
import { Big, Btn, Card, CsvButton, InlineInput, PageHeader, PdfButton, ViewFrom } from "@/components/ui";
import { AreaTrend } from "@/components/charts";

const KINDS: AccountKind[] = ["saving", "cash", "debt", "asset", "investment"];
const KIND_COLOR: Record<AccountKind, string> = { saving: "#4a8df0", cash: "#f2b632", debt: "#7c6be6", asset: "#1aa572", investment: "#b9bcc4" };
const c2 = (v: number) => (Math.abs(v) < 0.005 ? "–" : fmtMoney(v, { cents: true }));

export default function AccountsPage() {
  const { ix, data, upsert, remove } = useReady();
  const [from, setFrom] = useViewFrom(ix);
  const [editing, setEditing] = useState<AccountKind | null>(null);
  const months = monthRange(from, 12);
  const latest = latestDataMonth(ix);
  const nwMonth = months.includes(latest) ? latest : months[11] < latest ? months[11] : latest;
  const nw = netWorth(ix, nwMonth);
  const open = openingNetWorth(ix);
  const active = data.accounts.filter((a) => !a.archived);

  const kindTotal = (k: AccountKind, m: string) => active.filter((a) => a.kind === k).reduce((s, a) => s + accountBalance(ix, a, m), 0);

  /** a value cell for investment/asset accounts edits that month's snapshot */
  const setSnapshot = async (a: Account, m: string, raw: string) => {
    const value = Number(raw.replace(/[$,()\s]/g, "")) * (raw.includes("(") ? -1 : 1);
    const end = monthEnd(m);
    const existing = data.snapshots.find((s) => s.account_id === a.id && s.date.slice(0, 7) === m);
    if (raw.trim() === "" && existing) return remove("snapshots", [existing.id]);
    if (!Number.isFinite(value)) return;
    await upsert("snapshots", { id: existing?.id, account_id: a.id, date: existing?.date ?? end, value });
  };

  const csvRows = () => [
    ["Account", "Type", "Opening", ...months.map(monthLabel)],
    ...active.map((a) => [a.name, a.kind, a.opening_balance, ...months.map((m) => Math.round(accountBalance(ix, a, m) * 100) / 100)]),
  ];

  return (
    <>
      <PageHeader title="Accounts" info="Balances for every account at the end of each month. Net worth is assets minus debts.">
        <ViewFrom start={from} onChange={setFrom} />
        <PdfButton />
        <CsvButton rows={csvRows} name={`accounts-${from}`} />
      </PageHeader>

      <div className="grid grid-cols-12 gap-3">
        <Card title="Net Worth Over 12 Months" color="#f2b632" className="col-span-12 lg:col-span-8">
          <AreaTrend data={months.map((m) => ({ label: monthLabel(m).slice(0, 3), value: m > latest ? null : netWorth(ix, m).net }))} color="#f2b632" height={170} name="Net worth" />
        </Card>
        <Card dark title="Net Worth" color="#f2b632" className="col-span-12 lg:col-span-4">
          <Big value={nw.net} dark size={32} />
          <div className="mt-3 flex items-center gap-2 text-[11px] text-white/60">
            <span className="rounded-full bg-gold px-2 py-[2px] font-medium text-ink">{monthLabel(nwMonth)}</span>
            latest month with balances
          </div>
          <Crown size={36} className="ml-auto mt-6 text-gold" fill="#f2b632" />
        </Card>

        <div className="col-span-12 grid grid-cols-2 gap-3 md:grid-cols-5">
          {KINDS.map((k) => (
            <Card key={k} title={ACCOUNT_KIND_LABEL[k]} color={KIND_COLOR[k]}>
              <Big value={kindTotal(k, nwMonth)} size={24} />
            </Card>
          ))}
        </div>

        <Card title="Totals" className="col-span-12 overflow-x-auto">
          <table className="tbl w-full min-w-[1000px]">
            <thead>
              <tr>
                <th />
                <th className="text-right!">Opening Balance</th>
                {months.map((m) => (
                  <th key={m} className="text-right!">
                    {monthLabel(m)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ["Assets", open.assets, (m: string) => netWorth(ix, m).assets],
                  ["Liabilities", open.liabilities, (m: string) => netWorth(ix, m).liabilities],
                ] as const
              ).map(([label, o, f]) => (
                <tr key={label} className="border-b border-line">
                  <td>{label}</td>
                  <td className="text-right">{c2(o)}</td>
                  {months.map((m) => (
                    <td key={m} className="text-right">
                      {m > latest ? "–" : c2(f(m))}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="bg-soft font-medium">
                <td className="rounded-l-lg">Net Worth</td>
                <td className="text-right">{c2(open.net)}</td>
                {months.map((m, i) => (
                  <td key={m} className={clsx("text-right", i === 11 && "rounded-r-lg")}>
                    {m > latest ? "–" : c2(netWorth(ix, m).net)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </Card>

        {KINDS.map((k) => {
          const list = active.filter((a) => a.kind === k);
          const isValue = k === "investment" || k === "asset";
          const edit = editing === k;
          return (
            <Card
              key={k}
              title={`${ACCOUNT_KIND_LABEL[k] === "Assets" ? "Asset" : ACCOUNT_KIND_LABEL[k] === "Investments" ? "Investment" : ACCOUNT_KIND_LABEL[k]} Accounts`}
              color={KIND_COLOR[k]}
              className="col-span-12 overflow-x-auto"
              actions={
                <>
                  {edit && (
                    <Btn icon={<Plus size={13} />} onClick={() => upsert("accounts", { name: "New account", kind: k, source: "manual", opening_balance: 0, sort_order: data.accounts.length, archived: false })}>
                      Add account
                    </Btn>
                  )}
                  <button onClick={() => setEditing(edit ? null : k)} className="flex items-center gap-1 rounded-full bg-soft px-3 py-1 text-[11.5px]">
                    <Pencil size={11} /> {edit ? "Done" : "Edit"}
                  </button>
                </>
              }
            >
              <table className="tbl w-full min-w-[1100px]">
                <thead>
                  <tr>
                    <th className="w-[160px]">Account</th>
                    <th>Data Source</th>
                    <th className="text-right!">Opening Balance</th>
                    {months.map((m) => (
                      <th key={m} className="text-right!">
                        {monthLabel(m)}
                      </th>
                    ))}
                    {edit && <th />}
                  </tr>
                </thead>
                <tbody>
                  {list.map((a) => (
                    <tr key={a.id} className="border-b border-line">
                      <td>{edit ? <InlineInput value={a.name} onCommit={(v) => upsert("accounts", { ...a, name: v })} className="w-[150px]" /> : a.name}</td>
                      <td>
                        <span className="rounded-full bg-soft px-2 py-0.5 text-[10.5px] capitalize text-muted">{a.source}</span>
                      </td>
                      <td className="text-right">
                        {edit ? <InlineInput type="number" value={a.opening_balance} onCommit={(v) => upsert("accounts", { ...a, opening_balance: Number(v) || 0 })} className="w-[100px] text-right" /> : c2(a.opening_balance)}
                      </td>
                      {months.map((m) => {
                        const snap = data.snapshots.find((s) => s.account_id === a.id && s.date.slice(0, 7) === m);
                        return (
                          <td key={m} className="text-right">
                            {isValue ? (
                              <InlineInput value={snap ? snap.value.toFixed(2) : ""} placeholder={m > latest ? "" : accountBalance(ix, a, m).toFixed(0)} onCommit={(v) => setSnapshot(a, m, v)} className="w-[86px] text-right placeholder:text-muted/50" />
                            ) : m > latest ? (
                              "–"
                            ) : (
                              c2(accountBalance(ix, a, m))
                            )}
                          </td>
                        );
                      })}
                      {edit && (
                        <td>
                          <button
                            aria-label="Delete account"
                            className="text-muted hover:text-expense"
                            onClick={() => {
                              if (confirm(`Delete ${a.name}? Its transactions stay but lose their account.`)) remove("accounts", [a.id]);
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  <tr className="bg-soft font-medium">
                    <td className="rounded-l-lg">Totals</td>
                    <td />
                    <td className="text-right">{c2(list.reduce((s, a) => s + Number(a.opening_balance), 0))}</td>
                    {months.map((m, i) => (
                      <td key={m} className={clsx("text-right", i === 11 && !edit && "rounded-r-lg")}>
                        {m > latest ? "–" : c2(kindTotal(k, m))}
                      </td>
                    ))}
                    {edit && <td className="rounded-r-lg" />}
                  </tr>
                </tbody>
              </table>
              {isValue && <p className="mt-2 text-[11px] text-muted">Type a value into any month to record what the account was worth. Empty months carry the last value forward.</p>}
            </Card>
          );
        })}
      </div>
    </>
  );
}
