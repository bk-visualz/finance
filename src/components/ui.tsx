"use client";

import clsx from "clsx";
import { ArrowUpRight, ChevronDown, Download, EyeOff, FileText, Info } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { Bucket } from "@/lib/types";
import { BUCKET_COLOR } from "@/lib/types";
import { fmtMoney, fmtPct } from "@/lib/finance";

export const Dot = ({ color, hatch }: { color?: string; hatch?: boolean }) => (
  <span className={clsx("inline-block h-[7px] w-[7px] shrink-0 rounded-full", hatch && "hatch")} style={{ background: hatch ? undefined : color }} />
);

export function RoundButton({ href, onClick, label, dark, children }: { href?: string; onClick?: () => void; label: string; dark?: boolean; children?: React.ReactNode }) {
  const cls = clsx("grid h-7 w-7 shrink-0 place-items-center rounded-full", dark ? "bg-white/10 text-white" : "bg-soft text-ink");
  const inner = children ?? <ArrowUpRight size={13} />;
  if (href)
    return (
      <Link href={href} aria-label={label} className={cls}>
        {inner}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} aria-label={label} className={cls}>
      {inner}
    </button>
  );
}

/** Info button that shows a short explanation in a popover */
export function InfoButton({ text, dark }: { text: string; dark?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative">
      <RoundButton label="About" dark={dark} onClick={() => setOpen((o) => !o)}>
        <Info size={13} />
      </RoundButton>
      {open && (
        <span onClick={() => setOpen(false)} className="absolute right-0 top-9 z-30 w-64 rounded-2xl bg-ink p-3 text-[12px] font-normal leading-relaxed text-white shadow-xl">
          {text}
        </span>
      )}
    </span>
  );
}

export function Card({
  title,
  color,
  hatch,
  href,
  info,
  actions,
  className,
  dark,
  children,
}: {
  title?: React.ReactNode;
  color?: string;
  hatch?: boolean;
  href?: string;
  info?: string;
  actions?: React.ReactNode;
  className?: string;
  dark?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={clsx(dark ? "card-dark" : "card", "min-w-0", className)}>
      {title && (
        <div className="mb-3 flex items-center gap-2">
          {(color || hatch) && <Dot color={color} hatch={hatch} />}
          <h3 className="text-[13.5px] font-medium">{title}</h3>
          <div className="ml-auto flex items-center gap-2">
            {actions}
            {info && <InfoButton text={info} dark={dark} />}
            {href && <RoundButton href={href} label={`Open ${typeof title === "string" ? title : ""}`} dark={dark} />}
          </div>
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ eyebrow, title, info, children }: { eyebrow?: string; title: string; info?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end gap-3">
      <div>
        {eyebrow && <p className="text-[11px] text-muted">{eyebrow}</p>}
        <div className="flex items-center gap-3">
          <h1 className="text-[30px] font-light tracking-tight">{title}</h1>
          {info && <InfoButton text={info} />}
        </div>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function Segmented<T extends string>({ options, value, onChange, dark }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; dark?: boolean }) {
  return (
    <div className={clsx("flex rounded-full p-[3px] text-[12px]", dark ? "bg-white/10" : "bg-soft")}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={clsx("rounded-full px-3 py-1", value === o.value ? (dark ? "bg-white text-ink" : "bg-white font-medium shadow-sm") : dark ? "text-white/60" : "text-muted")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ToggleChip({ on, onClick, children, color }: { on: boolean; onClick: () => void; children: React.ReactNode; color?: string }) {
  return (
    <button type="button" onClick={onClick} className={clsx("rounded-full px-3 py-1 text-[12px]", on ? "bg-ink text-white" : "bg-soft text-muted")} style={on && color ? { background: color } : undefined}>
      {children}
    </button>
  );
}

export function Btn({ children, onClick, dark, icon, disabled, type = "button" }: { children: React.ReactNode; onClick?: () => void; dark?: boolean; icon?: React.ReactNode; disabled?: boolean; type?: "button" | "submit" }) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={clsx("flex items-center gap-1.5 rounded-full px-3.5 py-[7px] text-[12px] disabled:opacity-50", dark ? "bg-ink text-white" : "bg-white text-ink hover:bg-white/80")}
    >
      {icon}
      {children}
    </button>
  );
}

export const PdfButton = () => (
  <Btn icon={<FileText size={13} />} onClick={() => window.print()}>
    PDF
  </Btn>
);
export const CsvButton = ({ rows, name }: { rows: () => (string | number | null)[][]; name: string }) => (
  <Btn icon={<Download size={13} />} onClick={() => downloadCsv(rows(), name)}>
    CSV
  </Btn>
);
export const HideUnusedButton = ({ on, onClick, label = "Hide unused" }: { on: boolean; onClick: () => void; label?: string }) => (
  <Btn icon={<EyeOff size={13} />} onClick={onClick}>
    {on ? "Show all" : label}
  </Btn>
);

export function downloadCsv(rows: (string | number | null)[][], name: string) {
  const esc = (v: string | number | null) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob([rows.map((r) => r.map(esc).join(",")).join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function Select<T extends string | number>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string }) {
  return (
    <span className={clsx("relative inline-flex items-center", className)}>
      <select
        value={String(value)}
        onChange={(e) => {
          const o = options.find((x) => String(x.value) === e.target.value);
          if (o) onChange(o.value);
        }}
        className="w-full appearance-none rounded-full bg-soft py-1 pl-3 pr-7 text-[12px] outline-none"
      >
        {options.map((o) => (
          <option key={String(o.value)} value={String(o.value)}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown size={12} className="pointer-events-none absolute right-2.5 text-muted" />
    </span>
  );
}

const MONTH_OPTS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((l, i) => ({ value: i + 1, label: l }));

/** "View from  [Jan] [2025]" */
export function ViewFrom({ start, onChange }: { start: string; onChange: (m: string) => void }) {
  const y = Number(start.slice(0, 4));
  const mo = Number(start.slice(5, 7));
  const now = new Date().getFullYear();
  const years = Array.from({ length: 12 }, (_, i) => now - 6 + i).map((v) => ({ value: v, label: String(v) }));
  const set = (yy: number, mm: number) => onChange(`${yy}-${String(mm).padStart(2, "0")}`);
  return (
    <div className="flex items-center gap-1.5 rounded-full bg-white py-1 pl-3 pr-1 text-[12px]">
      <span className="text-muted">View from</span>
      <Select value={mo} onChange={(v) => set(y, v)} options={MONTH_OPTS} />
      <Select value={y} onChange={(v) => set(v, mo)} options={years} />
    </div>
  );
}

export function PctPill({ value, bucket, children }: { value: number; bucket?: Bucket; children?: React.ReactNode }) {
  const color = bucket ? BUCKET_COLOR[bucket] : "#8a8f9c";
  return (
    <span className="flex items-center gap-1.5 text-[11px] text-muted">
      <span className="rounded-full px-1.5 py-[1px] font-medium" style={{ background: `${color}22`, color }}>
        {fmtPct(value)}
      </span>
      {children}
    </span>
  );
}

export function Big({ value, cents, dark, size = 30 }: { value: number; cents?: boolean; dark?: boolean; size?: number }) {
  return (
    <p className={clsx("font-normal tracking-tight", dark ? "text-white" : "text-ink")} style={{ fontSize: size }}>
      {fmtMoney(value, { cents })}
    </p>
  );
}

export function KpiTile({ title, bucket, value, budget, href, suffix = "budgeted" }: { title: string; bucket: Bucket; value: number; budget: number; href?: string; suffix?: string }) {
  return (
    <Card title={title} color={BUCKET_COLOR[bucket]} hatch={bucket === "transfer"} href={href}>
      <Big value={value} size={26} />
      <div className="mt-2">
        <PctPill value={budget ? value / budget : 0} bucket={bucket}>
          of {fmtMoney(budget)} {suffix}
        </PctPill>
      </div>
    </Card>
  );
}

export function ProgressRow({ label, value, share, color, hatch, right }: { label: string; value?: number; share: number; color: string; hatch?: boolean; right?: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 text-[12.5px]">
        <span className={clsx("h-[10px] w-[10px] rounded-[3px]", hatch && "hatch")} style={{ background: hatch ? undefined : color }} />
        <span className="truncate">{label}</span>
        <span className="ml-auto text-muted">{value != null && fmtMoney(value)}</span>
        <span className="w-10 text-right font-medium">{right ?? fmtPct(share)}</span>
      </div>
      <div className="mt-1.5 h-[4px] rounded-full bg-soft">
        <div className={clsx("h-full rounded-full", hatch && "hatch")} style={{ width: `${Math.min(100, Math.max(0, share * 100))}%`, background: hatch ? undefined : color }} />
      </div>
    </div>
  );
}

/** horizontal stacked bar of buckets */
export function StackBar({ parts, height = 22 }: { parts: { key: string; value: number; color: string; hatch?: boolean; label?: string }[]; height?: number }) {
  const pos = parts.filter((p) => p.value > 0);
  const total = pos.reduce((s, p) => s + p.value, 0);
  if (!total) return <div className="rounded-full bg-soft" style={{ height }} />;
  return (
    <div className="flex gap-[3px]" style={{ height }}>
      {pos.map((p) => (
        <div
          key={p.key}
          className={clsx("flex items-center overflow-hidden rounded-full px-2 text-[10px] font-medium text-white", p.hatch && "hatch")}
          style={{ width: `${(p.value / total) * 100}%`, background: p.hatch ? undefined : p.color, minWidth: 6 }}
        >
          {p.label}
        </div>
      ))}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl bg-soft px-4 py-6 text-center text-[12.5px] text-muted">{children}</p>;
}

export function Pager({ page, pages, setPage, perPage, setPerPage }: { page: number; pages: number; setPage: (n: number) => void; perPage: number; setPerPage: (n: number) => void }) {
  return (
    <div className="mt-3 flex items-center justify-center gap-3 text-[11.5px] text-muted">
      Rows per page
      <Select value={perPage} onChange={(v) => { setPerPage(v); setPage(0); }} options={[10, 20, 50, 100].map((v) => ({ value: v, label: String(v) }))} />
      <span>
        Page {page + 1} of {Math.max(1, pages)}
      </span>
      <button className="px-1 disabled:opacity-30" disabled={page === 0} onClick={() => setPage(page - 1)}>
        ‹
      </button>
      <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-white">{page + 1}</span>
      <button className="px-1 disabled:opacity-30" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>
        ›
      </button>
    </div>
  );
}

/** inline editable number/text that commits on blur/enter */
export function InlineInput({ value, onCommit, type = "text", className, placeholder }: { value: string | number; onCommit: (v: string) => void; type?: "text" | "number" | "date"; className?: string; placeholder?: string }) {
  const [v, setV] = useState<string | null>(null);
  return (
    <input
      type={type}
      placeholder={placeholder}
      step={type === "number" ? "0.01" : undefined}
      value={v ?? String(value ?? "")}
      onChange={(e) => setV(e.target.value)}
      onFocus={(e) => setV(e.target.value)}
      onBlur={() => {
        if (v != null && v !== String(value ?? "")) onCommit(v);
        setV(null);
      }}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className={clsx("rounded-lg bg-transparent px-1.5 py-1 outline-none hover:bg-soft focus:bg-soft", className)}
    />
  );
}
