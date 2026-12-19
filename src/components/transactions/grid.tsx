"use client";

import { Fragment, useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight, CircleAlert, Download, Filter, Pencil, Plus, Repeat, Trash2, Upload, X } from "lucide-react";
import { useReady } from "@/lib/store";
import { fmtMoney } from "@/lib/finance";
import { BUCKETS, BUCKET_COLOR, BUCKET_LABEL, type Bucket, type Transaction, type TxnStatus } from "@/lib/types";
import { Btn, InlineInput, PageHeader, Pager, Segmented, Select, downloadCsv } from "../ui";
import { ImportDialog } from "./import";

type SortKey = "date" | "description" | "amount" | "account" | "bucket" | "category";

const TITLE: Record<TxnStatus, string> = { posted: "Posted", pending: "Pending", excluded: "Excluded" };

export function TxnGrid({ status }: { status: TxnStatus }) {
  const { ix, data, upsert, remove } = useReady();
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "date", desc: true });
  const [q, setQ] = useState({ text: "", account: "", bucket: "", category: "", from: "", to: "", min: "", max: "", tag: "" });
  const [showFilters, setShowFilters] = useState(false);
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [edit, setEdit] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [page, setPage] = useState(0);
  const [per, setPer] = useState(50);
  const [importing, setImporting] = useState(false);
  const [grouped, setGrouped] = useState(true);
  const [openKeys, setOpenKeys] = useState<Set<string> | null>(null);

  const acctName = (id: string | null) => (id ? ix.acctById.get(id)?.name ?? "" : "");
  const catName = (id: string | null) => (id ? ix.catById.get(id)?.name ?? "" : "");
  const isError = (t: Transaction) => {
    const a = t.account_id ? ix.acctById.get(t.account_id) : null;
    return (!t.bucket || !t.category_id) && !(a && (a.kind === "investment" || a.kind === "asset"));
  };

  const rows = useMemo(() => {
    let r = data.transactions.filter((t) => t.status === status);
    if (errorsOnly) r = r.filter(isError);
    const text = q.text.toLowerCase();
    if (text) r = r.filter((t) => t.description.toLowerCase().includes(text));
    if (q.account) r = r.filter((t) => t.account_id === q.account);
    if (q.bucket) r = r.filter((t) => t.bucket === q.bucket);
    if (q.category) r = r.filter((t) => t.category_id === q.category);
    if (q.from) r = r.filter((t) => t.date >= q.from);
    if (q.to) r = r.filter((t) => t.date <= q.to);
    if (q.min) r = r.filter((t) => t.amount >= Number(q.min));
    if (q.max) r = r.filter((t) => t.amount <= Number(q.max));
    if (q.tag === "subscription") r = r.filter((t) => t.is_subscription);
    else if (q.tag) r = r.filter((t) => t.tags.includes(q.tag));
    const val = (t: Transaction): string | number =>
      sort.key === "amount" ? t.amount : sort.key === "account" ? acctName(t.account_id) : sort.key === "category" ? catName(t.category_id) : sort.key === "bucket" ? t.bucket ?? "" : sort.key === "description" ? t.description.toLowerCase() : t.date;
    return [...r].sort((a, b) => {
      const x = val(a),
        y = val(b);
      const c = typeof x === "number" ? x - (y as number) : String(x).localeCompare(String(y));
      return sort.desc ? -c : c;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.transactions, status, errorsOnly, q, sort, ix]);

  const errors = data.transactions.filter((t) => t.status === status && isError(t)).length;
  const pages = Math.ceil(rows.length / per);
  const shown = rows.slice(page * per, page * per + per);
  const allTags = [...new Set(data.transactions.flatMap((t) => t.tags))].sort();
  const activeFilters = Object.values(q).filter(Boolean).length;

  const save = (t: Transaction, patch: Partial<Transaction>) => upsert("transactions", { ...t, ...patch });
  const H = ({ k, children, right }: { k: SortKey; children: React.ReactNode; right?: boolean }) => (
    <th className={right ? "text-right!" : ""}>
      <button className="inline-flex items-center gap-1" onClick={() => setSort({ key: k, desc: sort.key === k ? !sort.desc : k !== "description" })}>
        {children}
        {sort.key === k ? sort.desc ? <ArrowDown size={11} /> : <ArrowUp size={11} /> : <ArrowUpDown size={11} className="opacity-40" />}
      </button>
    </th>
  );

  const addTxn = () => {
    const today = new Date().toISOString().slice(0, 10);
    upsert("transactions", { date: today, description: "", amount: 0, account_id: data.accounts.find((a) => a.kind === "cash")?.id ?? null, bucket: "expense", category_id: null, tags: [], status, is_subscription: false, bill_id: null, goal_id: null, source: "manual" });
    setEdit(true);
    setPage(0);
    setSort({ key: "date", desc: true });
  };

  const bulk = async (patch: Partial<Transaction> | "delete") => {
    const ids = [...selected];
    if (patch === "delete") {
      if (!confirm(`Delete ${ids.length} transaction${ids.length > 1 ? "s" : ""}? This can't be undone.`)) return;
      await remove("transactions", ids);
    } else await upsert("transactions", data.transactions.filter((t) => selected.has(t.id)).map((t) => ({ ...t, ...patch })));
    setSelected(new Set());
  };

  const exportCsv = () =>
    downloadCsv(
      [["Date", "Description", "Amount", "Account", "Type", "Category", "Tags", "Subscription", "Status"], ...rows.map((t) => [t.date, t.description, t.amount, acctName(t.account_id), t.bucket ?? "", catName(t.category_id), t.tags.join("; "), t.is_subscription ? "yes" : "", t.status])],
      `transactions-${status}`,
    );

  const set = (k: keyof typeof q, v: string) => {
    setQ({ ...q, [k]: v });
    setPage(0);
  };

  const renderRow = (t: Transaction) => {
                const cat = t.category_id ? ix.catById.get(t.category_id) : null;
                const err = isError(t);
                return (
                  <tr key={t.id} className={clsx("border-b border-line", selected.has(t.id) && "bg-soft")}>
                    <td>
                      <input type="checkbox" checked={selected.has(t.id)} onChange={(e) => { const n = new Set(selected); if (e.target.checked) n.add(t.id); else n.delete(t.id); setSelected(n); }} />
                    </td>
                    <td className="text-muted">{edit ? <InlineInput type="date" value={t.date} onCommit={(v) => v && save(t, { date: v })} className="w-[130px]" /> : t.date.split("-").reverse().join("/")}</td>
                    <td className="max-w-[260px]">{edit ? <InlineInput value={t.description} placeholder="Enter a description" onCommit={(v) => save(t, { description: v })} className="w-[240px]" /> : <span className="block truncate">{t.description || <span className="text-muted">—</span>}</span>}</td>
                    <td className={clsx("text-right", t.amount < 0 ? "text-expense" : "text-income")}>
                      {edit ? <InlineInput type="number" value={t.amount} onCommit={(v) => save(t, { amount: Number(v) || 0 })} className="w-[100px] text-right" /> : fmtMoney(t.amount, { cents: true, parens: false })}
                    </td>
                    <td>
                      <Select value={t.account_id ?? ""} onChange={(v) => save(t, { account_id: v || null })} options={[{ value: "", label: "—" }, ...data.accounts.map((a) => ({ value: a.id, label: a.name }))]} className="w-[150px]" />
                    </td>
                    <td>
                      <span className="flex items-center gap-1.5">
                        <span className="h-[7px] w-[7px] rounded-full" style={{ background: t.bucket ? BUCKET_COLOR[t.bucket] : "#e3e5ea" }} />
                        <Select value={t.bucket ?? ""} onChange={(v) => save(t, { bucket: (v || null) as Bucket | null, category_id: cat && cat.bucket === v ? cat.id : null })} options={[{ value: "", label: "Select…" }, ...BUCKETS.map((b) => ({ value: b, label: BUCKET_LABEL[b] }))]} className="w-[130px]" />
                      </span>
                    </td>
                    <td>
                      {t.bucket ? (
                        <Select
                          value={t.category_id ?? ""}
                          onChange={(v) => save(t, { category_id: v || null })}
                          options={[{ value: "", label: "Select a category" }, ...ix.groups[t.bucket].flatMap((g) => g.children.filter((c) => c.enabled || c.id === t.category_id)).map((c) => ({ value: c.id, label: c.name }))]}
                          className={clsx("w-[180px]", err && "ring-1 ring-expense/40 rounded-full")}
                        />
                      ) : (
                        <span className="text-[11.5px] text-muted">Select a Category Type first</span>
                      )}
                    </td>
                    <td>
                      <span className="flex items-center gap-1">
                        <button title="Subscription" onClick={() => save(t, { is_subscription: !t.is_subscription })} className={clsx("rounded-full p-1", t.is_subscription ? "bg-debt/15 text-debt" : "text-muted/50 hover:text-muted")}>
                          <Repeat size={11} />
                        </button>
                        {edit ? (
                          <InlineInput value={t.tags.join(", ")} placeholder="tags" onCommit={(v) => save(t, { tags: v.split(",").map((s) => s.trim()).filter(Boolean) })} className="w-[110px] text-[11.5px]" />
                        ) : (
                          t.tags.map((g) => <span key={g} className="rounded-full bg-soft px-2 py-0.5 text-[10.5px]">{g}</span>)
                        )}
                      </span>
                    </td>
                    <td>
                      <span className={clsx("flex items-center gap-1 text-[11.5px]", err ? "text-expense" : "text-income")}>
                        {err ? <CircleAlert size={12} /> : "✓"} {err ? "Needs category" : t.source === "manual" ? "Manual" : t.source === "import" ? "Imported" : t.source}
                      </span>
                    </td>
                  </tr>
                );
  };

  /* ---- year → month accordion ---- */
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const asc = sort.key === "date" && !sort.desc;
  const years = useMemo(() => {
    const y = new Map<string, Map<string, Transaction[]>>();
    for (const t of rows) {
      const yy = t.date.slice(0, 4),
        mm = t.date.slice(0, 7);
      if (!y.has(yy)) y.set(yy, new Map());
      const ms = y.get(yy)!;
      if (!ms.has(mm)) ms.set(mm, []);
      ms.get(mm)!.push(t);
    }
    const order = (a: string, b: string) => (asc ? a.localeCompare(b) : b.localeCompare(a));
    return [...y.entries()].sort(([a], [b]) => order(a, b)).map(([year, ms]) => ({ year, months: [...ms.entries()].sort(([a], [b]) => order(a, b)).map(([month, txns]) => ({ month, txns })) }));
  }, [rows, asc]);
  const latestMonth = rows.reduce((m, t) => (t.date.slice(0, 7) > m ? t.date.slice(0, 7) : m), "");
  const open = openKeys ?? new Set(latestMonth ? [latestMonth.slice(0, 4), latestMonth] : []);
  const toggleKey = (k: string) => {
    const n = new Set(open);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    setOpenKeys(n);
  };
  const allKeys = years.flatMap((y) => [y.year, ...y.months.map((m) => m.month)]);
  const allOpen = allKeys.length > 0 && allKeys.every((k) => open.has(k));
  const visible = grouped ? years.flatMap((y) => (open.has(y.year) ? y.months.filter((m) => open.has(m.month)).flatMap((m) => m.txns) : [])) : shown;

  const totals = (txns: Transaction[]) => {
    let inn = 0,
      out = 0;
    for (const t of txns) if (t.amount >= 0) inn += t.amount;
      else out += t.amount;
    return { inn, out, net: inn + out };
  };
  const Totals = ({ txns }: { txns: Transaction[] }) => {
    const x = totals(txns);
    return (
      <span className="ml-auto flex items-center gap-4 text-[11.5px] font-normal">
        <span className="text-muted">{txns.length} transaction{txns.length === 1 ? "" : "s"}</span>
        <span className="text-income">In {fmtMoney(x.inn, { cents: true })}</span>
        <span className="text-expense">Out {fmtMoney(-x.out, { cents: true })}</span>
        <span className="w-[120px] text-right font-medium text-ink">Net {fmtMoney(x.net, { cents: true, parens: false })}</span>
      </span>
    );
  };
  const GroupCheck = ({ txns }: { txns: Transaction[] }) => (
    <input
      type="checkbox"
      aria-label="Select all in this group"
      checked={txns.length > 0 && txns.every((t) => selected.has(t.id))}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => {
        const n = new Set(selected);
        txns.forEach((t) => (e.target.checked ? n.add(t.id) : n.delete(t.id)));
        setSelected(n);
      }}
    />
  );

  const groupedBody = years.map(({ year, months }) => {
    const yOpen = open.has(year);
    const yTx = months.flatMap((m) => m.txns);
    return (
      <Fragment key={year}>
        <tr className="cursor-pointer bg-navy text-white" onClick={() => toggleKey(year)}>
          <td className="rounded-l-lg">
            <GroupCheck txns={yTx} />
          </td>
          <td colSpan={8} className="rounded-r-lg">
            <span className="flex items-center gap-2 text-[13px] font-medium">
              {yOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              {year}
              <span className="flex flex-1 text-white/70 [&_*]:!text-white/80">
                <Totals txns={yTx} />
              </span>
            </span>
          </td>
        </tr>
        {yOpen &&
          months.map(({ month, txns }) => {
            const mOpen = open.has(month);
            return (
              <Fragment key={month}>
                <tr className="cursor-pointer bg-soft hover:bg-[#eceef1]" onClick={() => toggleKey(month)}>
                  <td className="rounded-l-lg">
                    <GroupCheck txns={txns} />
                  </td>
                  <td colSpan={8} className="rounded-r-lg">
                    <span className="flex items-center gap-2 font-medium">
                      {mOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                      {MONTHS[Number(month.slice(5, 7)) - 1]} {year}
                      <Totals txns={txns} />
                    </span>
                  </td>
                </tr>
                {mOpen && txns.map(renderRow)}
              </Fragment>
            );
          })}
        <tr aria-hidden>
          <td colSpan={9} className="h-2 p-0!" />
        </tr>
      </Fragment>
    );
  });

  return (
    <>
      <PageHeader eyebrow="Transactions" title={TITLE[status]} info={status === "posted" ? "Every transaction counted in your budgets and reports." : status === "pending" ? "Transactions waiting to be reviewed. They don't count until you post them." : "Transactions you've chosen to ignore (duplicates, internal moves)."}>
        <Btn icon={<CircleAlert size={13} />} onClick={() => { setErrorsOnly(!errorsOnly); setPage(0); }}>
          {errorsOnly ? "Show all" : `Show Errors${errors ? ` (${errors})` : ""}`}
        </Btn>
        <Btn dark icon={<Upload size={13} />} onClick={() => setImporting(true)}>
          Import Transactions
        </Btn>
        <Btn icon={<Download size={13} />} onClick={exportCsv}>
          CSV
        </Btn>
      </PageHeader>
      {status === "posted" && errors > 0 && <p className="-mt-3 mb-3 text-[11.5px] text-muted">Please ensure all transactions are fully allocated. {errors} need a category.</p>}

      <section className="card">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button onClick={() => setEdit(!edit)} className={clsx("flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px]", edit ? "bg-ink text-white" : "bg-soft")}>
            <Pencil size={11} /> {edit ? "Done" : "Edit"}
          </button>
          <button onClick={addTxn} className="flex items-center gap-1 rounded-full bg-soft px-3 py-1 text-[11.5px]">
            <Plus size={12} /> Add Transaction
          </button>
          <Segmented options={[{ value: "month", label: "By month" }, { value: "list", label: "List" }]} value={grouped ? "month" : "list"} onChange={(v) => setGrouped(v === "month")} />
          {grouped && years.length > 0 && (
            <button onClick={() => setOpenKeys(allOpen ? new Set() : new Set(allKeys))} className="rounded-full bg-soft px-3 py-1 text-[11.5px]">
              {allOpen ? "Collapse all" : "Expand all"}
            </button>
          )}
          <input value={q.text} onChange={(e) => set("text", e.target.value)} placeholder="Search descriptions" className="ml-2 w-56 rounded-full bg-soft px-3 py-1 text-[12px] outline-none" />
          <button onClick={() => setShowFilters(!showFilters)} className={clsx("flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px]", activeFilters ? "bg-ink text-white" : "bg-soft")}>
            <Filter size={11} /> Filters{activeFilters ? ` (${activeFilters})` : ""}
          </button>
          {activeFilters > 0 && (
            <button onClick={() => setQ({ text: "", account: "", bucket: "", category: "", from: "", to: "", min: "", max: "", tag: "" })} className="flex items-center gap-1 text-[11.5px] text-muted">
              <X size={11} /> Clear
            </button>
          )}
          <span className="ml-auto text-[11.5px] text-muted">
            {rows.length} transactions · {fmtMoney(rows.reduce((s, t) => s + t.amount, 0), { cents: true, parens: false })}
          </span>
        </div>

        {showFilters && (
          <div className="mb-3 grid grid-cols-2 gap-2 rounded-2xl bg-soft p-3 text-[11.5px] md:grid-cols-4">
            <label className="flex items-center gap-2">From <input type="date" value={q.from} onChange={(e) => set("from", e.target.value)} className="flex-1 rounded-lg bg-white px-2 py-1" /></label>
            <label className="flex items-center gap-2">To <input type="date" value={q.to} onChange={(e) => set("to", e.target.value)} className="flex-1 rounded-lg bg-white px-2 py-1" /></label>
            <label className="flex items-center gap-2">Min $ <input type="number" value={q.min} onChange={(e) => set("min", e.target.value)} className="w-full rounded-lg bg-white px-2 py-1" /></label>
            <label className="flex items-center gap-2">Max $ <input type="number" value={q.max} onChange={(e) => set("max", e.target.value)} className="w-full rounded-lg bg-white px-2 py-1" /></label>
            <Select value={q.account} onChange={(v) => set("account", v)} options={[{ value: "", label: "All accounts" }, ...data.accounts.map((a) => ({ value: a.id, label: a.name }))]} />
            <Select value={q.bucket} onChange={(v) => set("bucket", v)} options={[{ value: "", label: "All category types" }, ...BUCKETS.map((b) => ({ value: b, label: BUCKET_LABEL[b] }))]} />
            <Select value={q.category} onChange={(v) => set("category", v)} options={[{ value: "", label: "All categories" }, ...(q.bucket ? ix.leaves[q.bucket as Bucket] : BUCKETS.flatMap((b) => ix.leaves[b])).map((c) => ({ value: c.id, label: c.name }))]} />
            <Select value={q.tag} onChange={(v) => set("tag", v)} options={[{ value: "", label: "All tags" }, { value: "subscription", label: "Subscription" }, ...allTags.map((t) => ({ value: t, label: t }))]} />
          </div>
        )}

        {selected.size > 0 && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl bg-ink px-4 py-2 text-[12px] text-white">
            {selected.size} selected
            <span className="mx-2 h-4 w-px bg-white/20" />
            {status !== "posted" && <button onClick={() => bulk({ status: "posted" })} className="rounded-full bg-white/10 px-3 py-1">Post</button>}
            {status !== "pending" && <button onClick={() => bulk({ status: "pending" })} className="rounded-full bg-white/10 px-3 py-1">Move to pending</button>}
            {status !== "excluded" && <button onClick={() => bulk({ status: "excluded" })} className="rounded-full bg-white/10 px-3 py-1">Exclude</button>}
            <button onClick={() => bulk({ is_subscription: true })} className="rounded-full bg-white/10 px-3 py-1">Tag subscription</button>
            <span className="flex items-center gap-1">
              Set category
              <select className="rounded-full bg-white/10 px-2 py-1 text-white" value="" onChange={(e) => { const c = ix.catById.get(e.target.value); if (c) bulk({ category_id: c.id, bucket: c.bucket }); }}>
                <option value="">…</option>
                {BUCKETS.map((b) => (
                  <optgroup key={b} label={BUCKET_LABEL[b]} className="text-ink">
                    {ix.leaves[b].filter((c) => c.enabled).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </optgroup>
                ))}
              </select>
            </span>
            <button onClick={() => bulk("delete")} className="ml-auto flex items-center gap-1 rounded-full bg-expense px-3 py-1"><Trash2 size={12} /> Delete</button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="tbl w-full min-w-[1100px]">
            <thead>
              <tr>
                <th className="w-6">
                  <input type="checkbox" checked={visible.length > 0 && visible.every((t) => selected.has(t.id))} onChange={(e) => { const n = new Set(selected); visible.forEach((t) => (e.target.checked ? n.add(t.id) : n.delete(t.id))); setSelected(n); }} />
                </th>
                <H k="date">Date</H>
                <H k="description">Description</H>
                <H k="amount" right>Amount</H>
                <H k="account">Account</H>
                <H k="bucket">Category Type</H>
                <H k="category">Category</H>
                <th>Tags</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {grouped ? groupedBody : shown.map(renderRow)}
            </tbody>
          </table>
          {!rows.length && <p className="py-10 text-center text-[12.5px] text-muted">No transactions here.</p>}
        </div>
        {!grouped && <Pager page={page} pages={pages} setPage={setPage} perPage={per} setPerPage={setPer} />}
      </section>
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </>
  );
}
