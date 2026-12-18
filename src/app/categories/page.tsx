"use client";

import { Fragment, useState } from "react";
import clsx from "clsx";
import { Check, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { useReady } from "@/lib/store";
import { BUCKET_COLOR, type Bucket, type Category } from "@/lib/types";
import { Btn, Card, InlineInput, PageHeader, Select } from "@/components/ui";

function Box({ on, onClick, color }: { on: boolean; onClick: () => void; color: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className="grid h-[16px] w-[16px] place-items-center rounded-[5px] border" style={{ background: on ? color : "white", borderColor: on ? color : "#d6d9df" }}>
      {on && <Check size={11} className="text-white" strokeWidth={3} />}
    </button>
  );
}

export default function CategoriesPage() {
  const { ix, data, upsert, remove } = useReady();
  const [hide, setHide] = useState(false);
  const [edit, setEdit] = useState<Bucket | null>(null);
  const usedIds = new Set(data.transactions.map((t) => t.category_id));

  const toggle = (c: Category) => upsert("categories", { ...c, enabled: !c.enabled });
  const del = (c: Category) => {
    if (usedIds.has(c.id) && !confirm(`${c.name} has transactions. Delete it anyway? They'll become uncategorised.`)) return;
    remove("categories", [c.id]);
  };
  const addChild = (b: Bucket, parent: Category) =>
    upsert("categories", {
      name: "New category",
      bucket: b,
      parent_id: parent.id,
      expense_type: b === "expense" ? "variable" : null,
      income_type: b === "income" ? "active" : null,
      account_id: null,
      enabled: true,
      sort_order: data.categories.length,
    });
  const addGroup = (b: Bucket) => upsert("categories", { name: "New group", bucket: b, parent_id: null, expense_type: null, income_type: null, account_id: null, enabled: true, sort_order: data.categories.length });

  const TreeCard = ({ b, title, typeLabel }: { b: "income" | "expense"; title: string; typeLabel: string }) => {
    const color = BUCKET_COLOR[b];
    const editing = edit === b;
    const opts = b === "income" ? ["active", "passive", "windfall"] : ["fixed", "variable"];
    return (
      <Card
        title={title}
        color={color}
        actions={
          <>
            {editing && (
              <Btn icon={<Plus size={13} />} onClick={() => addGroup(b)}>
                Group
              </Btn>
            )}
            <button onClick={() => setEdit(editing ? null : b)} className="flex items-center gap-1 rounded-full bg-soft px-3 py-1 text-[11.5px]">
              <Pencil size={11} /> {editing ? "Done" : "Edit"}
            </button>
          </>
        }
      >
        <table className="tbl w-full">
          <thead>
            <tr>
              <th className="w-6" />
              <th>Name</th>
              <th>{typeLabel}</th>
              {editing && <th />}
            </tr>
          </thead>
          <tbody>
            {ix.groups[b].map(({ group, children }) => {
              const g = group!;
              const kids = children.filter((c) => !hide || c.enabled);
              if (hide && !g.enabled) return null;
              return (
                <Fragment key={g.id}>
                  <tr className="bg-soft font-medium">
                    <td className="rounded-l-lg">
                      <Box on={g.enabled} color={color} onClick={() => toggle(g)} />
                    </td>
                    <td colSpan={editing ? 2 : 2} className={editing ? "" : "rounded-r-lg"}>
                      {editing ? <InlineInput value={g.name} onCommit={(v) => upsert("categories", { ...g, name: v })} className="w-full font-medium" /> : g.name}
                    </td>
                    {editing && (
                      <td className="rounded-r-lg text-right">
                        <span className="flex justify-end gap-2">
                          <button aria-label="Add category" onClick={() => addChild(b, g)} className="text-muted hover:text-ink">
                            <Plus size={13} />
                          </button>
                          <button aria-label="Delete group" onClick={() => del(g)} className="text-muted hover:text-expense">
                            <Trash2 size={13} />
                          </button>
                        </span>
                      </td>
                    )}
                  </tr>
                  {kids.map((c) => (
                    <tr key={c.id} className={clsx("border-b border-line last:border-0", !c.enabled && "text-muted")}>
                      <td>
                        <Box on={c.enabled} color={color} onClick={() => toggle(c)} />
                      </td>
                      <td className="pl-5!">{editing ? <InlineInput value={c.name} onCommit={(v) => upsert("categories", { ...c, name: v })} className="w-full" /> : c.name}</td>
                      <td>
                        <Select
                          value={(b === "income" ? c.income_type : c.expense_type) ?? opts[0]}
                          onChange={(v) => upsert("categories", b === "income" ? { ...c, income_type: v as Category["income_type"] } : { ...c, expense_type: v as Category["expense_type"] })}
                          options={opts.map((o) => ({ value: o, label: `${o[0].toUpperCase()}${o.slice(1)}` }))}
                        />
                      </td>
                      {editing && (
                        <td className="text-right">
                          <button aria-label="Delete category" onClick={() => del(c)} className="text-muted hover:text-expense">
                            <Trash2 size={13} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </Card>
    );
  };

  const AccountCard = ({ b, title }: { b: Bucket; title: string }) => {
    const editing = edit === b;
    const kinds = b === "debt" ? ["debt"] : b === "saving" ? ["saving"] : ["cash", "saving", "investment"];
    const linkable = data.accounts.filter((a) => kinds.includes(a.kind) && !ix.leaves[b].some((c) => c.account_id === a.id));
    return (
      <Card
        title={title}
        color={BUCKET_COLOR[b]}
        hatch={b === "transfer"}
        actions={
          <button onClick={() => setEdit(editing ? null : b)} className="flex items-center gap-1 rounded-full bg-soft px-3 py-1 text-[11.5px]">
            <Pencil size={11} /> {editing ? "Done" : "Edit"}
          </button>
        }
      >
        <ul className="divide-y divide-line text-[12.5px]">
          {ix.leaves[b]
            .filter((c) => !hide || c.enabled)
            .map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-2">
                <span className={clsx(!c.enabled && "text-muted")}>{c.name}</span>
                <span className="ml-auto text-[10.5px] text-muted">{c.account_id ? `→ ${ix.acctById.get(c.account_id)?.name}` : "no account linked"}</span>
                {editing && (
                  <button aria-label="Delete" onClick={() => del(c)} className="text-muted hover:text-expense">
                    <Trash2 size={13} />
                  </button>
                )}
              </li>
            ))}
        </ul>
        {editing && linkable.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {linkable.map((a) => (
              <button
                key={a.id}
                onClick={() => upsert("categories", { name: a.name, bucket: b, parent_id: null, expense_type: null, income_type: null, account_id: a.id, enabled: true, sort_order: data.categories.length })}
                className="rounded-full bg-soft px-2.5 py-1 text-[11px]"
              >
                + {a.name}
              </button>
            ))}
          </div>
        )}
        {editing && <p className="mt-2 text-[11px] text-muted">Each {b} category tracks the balance change of the account it links to.</p>}
      </Card>
    );
  };

  return (
    <>
      <PageHeader title="Categories" info="Tick the categories you use. Untick ones you don't, and they'll be hidden from budgets and pickers.">
        <Btn icon={<EyeOff size={13} />} onClick={() => setHide(!hide)}>
          {hide ? "Show unchecked" : "Hide unchecked"}
        </Btn>
      </PageHeader>
      <div className="grid grid-cols-12 items-start gap-3">
        <div className="col-span-12 lg:col-span-5">
          <TreeCard b="income" title="Income Categories" typeLabel="Income Type" />
        </div>
        <div className="col-span-12 lg:col-span-4">
          <TreeCard b="expense" title="Expenses Categories" typeLabel="Expense Type" />
        </div>
        <div className="col-span-12 space-y-3 lg:col-span-3">
          <AccountCard b="saving" title="Savings Categories" />
          <AccountCard b="debt" title="Debt Categories" />
          <AccountCard b="transfer" title="Transfers Categories" />
        </div>
      </div>
    </>
  );
}
