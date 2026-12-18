"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Download } from "lucide-react";
import { useReady } from "@/lib/store";
import { uncategorised } from "@/lib/finance";
import { hasSupabase, supabase } from "@/lib/supabase";
import { Btn, Card, InlineInput, PageHeader, Select } from "@/components/ui";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center border-b border-line py-2.5 text-[12.5px] last:border-0">
      <span className="w-48 text-muted">{label}</span>
      <div className="flex-1">{children}</div>
    </div>
  );
}

export default function SettingsPage() {
  const { ix, data, mode, updateProfile } = useReady();
  const p = data.profile;
  const [email, setEmail] = useState<string>();
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (hasSupabase)
      supabase()
        .auth.getUser()
        .then(({ data: d }) => setEmail(d.user?.email ?? ""));
  }, []);

  const steps: [string, boolean, string][] = [
    ["Add your accounts", data.accounts.length > 0, "/accounts"],
    ["Pick your categories", data.categories.some((c) => c.enabled), "/categories"],
    ["Add or import transactions", data.transactions.length > 0, "/transactions"],
    ["Set a monthly budget", data.budgets.length > 0, "/budget-month"],
    ["Categorise every transaction", uncategorised(ix).length === 0, "/transactions"],
    ["Create a rule", data.rules.length > 0, "/transactions?view=rules"],
    ["Add a bill", data.bills.some((b) => b.name), "/bills"],
    ["Set a goal", data.goals.some((g) => g.name), "/goals"],
    ["Set your display name", Boolean(p.display_name), "/settings"],
  ];

  const backup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `finance-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const resetPassword = async () => {
    if (!email) return;
    const { error } = await supabase().auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    setMsg(error ? error.message : `Password reset email sent to ${email}.`);
  };

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid grid-cols-12 items-start gap-3">
        <div className="col-span-12 space-y-3 lg:col-span-7">
          <Card title="Preferences">
            <Row label="Display Name">
              <InlineInput value={p.display_name} placeholder="Your name" onCommit={(v) => updateProfile({ display_name: v })} className="w-60 bg-soft" />
            </Row>
            <Row label="Currency">
              <Select value={p.currency} onChange={(v) => updateProfile({ currency: v })} options={["$", "€", "£", "¥", "₹"].map((c) => ({ value: c, label: c }))} />
            </Row>
            <Row label="Bank-feed Region">
              <span className="text-muted">No bank feeds connected. Import CSVs from Transactions.</span>
            </Row>
            <Row label="Date Format">
              <Select value={p.date_format} onChange={(v) => updateProfile({ date_format: v })} options={["dd/MM/yyyy", "MM/dd/yyyy", "yyyy-MM-dd"].map((c) => ({ value: c, label: c.toLowerCase() }))} />
            </Row>
            <Row label="Start Year">
              <Select value={p.start_year} onChange={(v) => updateProfile({ start_year: v })} options={Array.from({ length: 12 }, (_, i) => 2020 + i).map((y) => ({ value: y, label: String(y) }))} />
            </Row>
            <Row label="Start Month">
              <Select value={p.start_month} onChange={(v) => updateProfile({ start_month: v })} options={MONTHS.map((m, i) => ({ value: i + 1, label: m }))} />
            </Row>
            <Row label="Week Starts On">
              <Select value={p.week_starts_on} onChange={(v) => updateProfile({ week_starts_on: v })} options={[{ value: 0, label: "Sunday" }, { value: 1, label: "Monday" }]} />
            </Row>
          </Card>

          <Card title="Account">
            {mode === "supabase" ? (
              <>
                <Row label="Email">{email}</Row>
                <Row label="Password">
                  <Btn onClick={resetPassword}>Send reset email</Btn>
                </Row>
                <Row label="Multi-Factor Authentication">
                  <span className="text-muted">Turn on in the Supabase dashboard (Authentication → MFA).</span>
                </Row>
              </>
            ) : (
              <p className="text-[12.5px] text-muted">Running in local preview mode on data/seed.json. Connect Supabase to sign in and sync.</p>
            )}
            {msg && <p className="mt-2 text-[12px] text-income">{msg}</p>}
          </Card>

          <Card title="Your data">
            <p className="mb-3 text-[12.5px] text-muted">
              {data.transactions.length.toLocaleString()} transactions · {data.accounts.length} accounts · {data.categories.length} categories
            </p>
            <Btn icon={<Download size={13} />} onClick={backup}>
              Download full backup (JSON)
            </Btn>
          </Card>
        </div>

        <div className="col-span-12 lg:col-span-5" id="setup">
          <Card title={`Setup Guide · ${steps.filter((s) => s[1]).length}/9`}>
            <ul className="space-y-1">
              {steps.map(([label, done, href]) => (
                <li key={label}>
                  <Link href={href} className="flex items-center gap-3 rounded-xl px-2 py-2 text-[12.5px] hover:bg-soft">
                    <span className={`grid h-5 w-5 place-items-center rounded-full ${done ? "bg-income text-white" : "border border-line"}`}>{done && <Check size={12} strokeWidth={3} />}</span>
                    <span className={done ? "text-muted line-through" : ""}>{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
