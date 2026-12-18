"use client";

import { useState } from "react";
import { Play, Plus, Trash2 } from "lucide-react";
import { useReady } from "@/lib/store";
import { ruleMatches } from "@/lib/finance";
import { BUCKETS, BUCKET_LABEL, type Rule, type TxnStatus } from "@/lib/types";
import { Btn, Card, Empty, InlineInput, PageHeader, Select } from "../ui";

export function RulesView() {
  const { ix, data, upsert, remove } = useReady();
  const [msg, setMsg] = useState("");
  const rules = [...data.rules].sort((a, b) => a.sort_order - b.sort_order);

  const add = () =>
    upsert("rules", { name: "", match_field: "description", match_op: "contains", match_value: "", set_bucket: null, set_category_id: null, set_subscription: null, set_status: null, enabled: true, sort_order: rules.length });

  const matchCount = (r: Rule) => (r.match_value ? data.transactions.filter((t) => ruleMatches(r, t, ix)).length : 0);

  const apply = async (r: Rule, onlyUncategorised: boolean) => {
    const hits = data.transactions.filter((t) => ruleMatches(r, t, ix) && (!onlyUncategorised || !t.category_id));
    const cat = r.set_category_id ? ix.catById.get(r.set_category_id) : null;
    await upsert(
      "transactions",
      hits.map((t) => ({
        ...t,
        ...(cat ? { category_id: cat.id, bucket: cat.bucket } : r.set_bucket ? { bucket: r.set_bucket } : {}),
        ...(r.set_subscription != null ? { is_subscription: r.set_subscription } : {}),
        ...(r.set_status ? { status: r.set_status } : {}),
      })),
    );
    setMsg(`Updated ${hits.length} transaction${hits.length === 1 ? "" : "s"}.`);
  };

  const allCats = BUCKETS.flatMap((b) => ix.leaves[b].filter((c) => c.enabled).map((c) => ({ value: c.id, label: `${BUCKET_LABEL[b]} · ${c.name}` })));

  return (
    <>
      <PageHeader eyebrow="Transactions" title="Rules" info="Rules categorise or post new transactions automatically when they're imported. You can also run a rule on what's already there.">
        <Btn dark icon={<Plus size={13} />} onClick={add}>
          New rule
        </Btn>
      </PageHeader>
      {msg && <p className="-mt-3 mb-3 text-[12px] text-income">{msg}</p>}
      <Card title="Automatic Transaction Rules">
        {!rules.length ? (
          <Empty>
            Create a rule to automatically categorise or post transactions when they match a condition.
            <br />
            <button onClick={add} className="mt-3 rounded-full bg-ink px-4 py-1.5 text-white">
              Create your first rule
            </button>
          </Empty>
        ) : (
          <div className="space-y-2">
            {rules.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-soft px-3 py-2.5 text-[12px]">
                <input type="checkbox" checked={r.enabled} onChange={() => upsert("rules", { ...r, enabled: !r.enabled })} title="Enabled" />
                <InlineInput value={r.name} placeholder="Rule name" onCommit={(v) => upsert("rules", { ...r, name: v })} className="w-[130px] font-medium" />
                <span className="text-muted">When</span>
                <Select value={r.match_field} onChange={(v) => upsert("rules", { ...r, match_field: v })} options={[{ value: "description", label: "description" }, { value: "amount", label: "amount" }, { value: "account", label: "account" }]} />
                <Select
                  value={r.match_op}
                  onChange={(v) => upsert("rules", { ...r, match_op: v })}
                  options={(r.match_field === "amount" ? ["equals", "gt", "lt"] : ["contains", "equals", "starts_with"]).map((o) => ({ value: o as Rule["match_op"], label: { contains: "contains", equals: "equals", starts_with: "starts with", gt: "is more than", lt: "is less than" }[o]! }))}
                />
                <InlineInput value={r.match_value} placeholder="e.g. starbucks" onCommit={(v) => upsert("rules", { ...r, match_value: v })} className="w-[140px] bg-white" />
                <span className="text-muted">then</span>
                <Select value={r.set_category_id ?? ""} onChange={(v) => upsert("rules", { ...r, set_category_id: v || null, set_bucket: v ? ix.catById.get(v)?.bucket ?? null : r.set_bucket })} options={[{ value: "", label: "keep category" }, ...allCats]} className="max-w-[220px]" />
                <Select value={r.set_subscription == null ? "" : r.set_subscription ? "yes" : "no"} onChange={(v) => upsert("rules", { ...r, set_subscription: v === "" ? null : v === "yes" })} options={[{ value: "", label: "subscription: keep" }, { value: "yes", label: "mark subscription" }, { value: "no", label: "not a subscription" }]} />
                <Select value={r.set_status ?? ""} onChange={(v) => upsert("rules", { ...r, set_status: (v || null) as TxnStatus | null })} options={[{ value: "", label: "status: keep" }, { value: "posted", label: "post it" }, { value: "excluded", label: "exclude it" }]} />
                <span className="ml-auto text-[11px] text-muted">{matchCount(r)} match</span>
                <button onClick={() => apply(r, true)} title="Apply to uncategorised transactions" className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1">
                  <Play size={11} /> Apply
                </button>
                <button onClick={() => remove("rules", [r.id])} aria-label="Delete rule" className="text-muted hover:text-expense">
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            <p className="pt-1 text-[11px] text-muted">Rules run top to bottom on imported transactions; the first match wins. &ldquo;Apply&rdquo; updates existing uncategorised transactions that match.</p>
          </div>
        )}
      </Card>
    </>
  );
}
