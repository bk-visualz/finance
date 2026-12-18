"use client";

import { useMemo } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { sankey, sankeyLinkHorizontal } from "d3-sankey";
import { fmtCompact, fmtMoney } from "@/lib/finance";

const axis = { fontSize: 10, fill: "#9aa0ab" };

function MoneyTip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; dataKey?: string }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl bg-ink px-3 py-2 text-[11px] text-white shadow-lg">
      {label && <p className="mb-1 text-white/60">{label}</p>}
      {payload.map((p, i) => (
        <p key={i}>
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: p.color }} />
          {p.name ?? p.dataKey}: {fmtMoney(p.value ?? 0, { cents: true })}
        </p>
      ))}
    </div>
  );
}

export function Donut({ data, total, label = "Total expenses", size = 170 }: { data: { name: string; value: number; color: string; hatch?: boolean }[]; total: number; label?: string; size?: number }) {
  const pos = data.filter((d) => d.value > 0);
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width="0" height="0">
        <defs>
          <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="#eef0f3" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="#cdd1d8" strokeWidth="2" />
          </pattern>
        </defs>
      </svg>
      <ResponsiveContainer>
        <PieChart>
          <Pie data={pos.length ? pos : [{ name: "none", value: 1, color: "#eef0f3" }]} dataKey="value" innerRadius="62%" outerRadius="100%" paddingAngle={1.5} stroke="none" startAngle={90} endAngle={-270} isAnimationActive={false}>
            {(pos.length ? pos : [{ color: "#eef0f3" } as { color: string; hatch?: boolean }]).map((d, i) => (
              <Cell key={i} fill={d.hatch ? "url(#hatch)" : d.color} />
            ))}
          </Pie>
          {pos.length > 0 && <Tooltip content={<MoneyTip />} />}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-[10px] text-muted">{label}</p>
          <p className="text-[15px] font-medium">{fmtMoney(total)}</p>
        </div>
      </div>
    </div>
  );
}

/** Monthly bars, actual vs hatched budget behind */
export function MonthBars({ data, color, height = 190, highlight }: { data: { label: string; actual: number; budget: number }[]; color: string; height?: number; highlight?: string }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} barGap={-14} margin={{ left: -12, right: 4, top: 6 }}>
        <defs>
          <pattern id="bhatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="5" height="5" fill="#f1f2f5" />
            <line x1="0" y1="0" x2="0" y2="5" stroke="#cfd3da" strokeWidth="2" />
          </pattern>
        </defs>
        <CartesianGrid vertical={false} stroke="#f0f1f4" />
        <XAxis dataKey="label" tick={(p) => <text x={p.x} y={Number(p.y) + 10} textAnchor="middle" fontSize={10} fill={p.payload.value === highlight ? "#16181d" : "#9aa0ab"} fontWeight={p.payload.value === highlight ? 600 : 400}>{p.payload.value}</text>} axisLine={false} tickLine={false} interval={0} />
        <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={fmtCompact} width={40} />
        <Tooltip content={<MoneyTip />} cursor={{ fill: "#f4f5f7" }} />
        <Bar dataKey="budget" name="Budget" fill="url(#bhatch)" radius={[8, 8, 8, 8]} barSize={14} isAnimationActive={false} />
        <Bar dataKey="actual" name="Actual" fill={color} radius={[8, 8, 8, 8]} barSize={14} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function AreaTrend({ data, color, height = 150, dark, keyName = "value", name = "Value" }: { data: Record<string, number | string | null>[]; color: string; height?: number; dark?: boolean; keyName?: string; name?: string }) {
  const id = `g${color.replace("#", "")}${dark ? "d" : ""}`;
  let lastIdx = -1;
  data.forEach((d, i) => d[keyName] != null && (lastIdx = i));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ left: -8, right: 10, top: 8 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={dark ? 0.35 : 0.25} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={dark ? "#ffffff14" : "#f0f1f4"} />
        <XAxis dataKey="label" tick={{ ...axis, fill: dark ? "#ffffff80" : axis.fill }} axisLine={false} tickLine={false} interval={0} />
        <YAxis tick={{ ...axis, fill: dark ? "#ffffff80" : axis.fill }} axisLine={false} tickLine={false} tickFormatter={fmtCompact} width={44} domain={["auto", "auto"]} />
        <Tooltip content={<MoneyTip />} />
        <Area
          type="monotone"
          dataKey={keyName}
          name={name}
          stroke={color}
          strokeWidth={2}
          fill={`url(#${id})`}
          isAnimationActive={false}
          connectNulls={false}
          dot={(p) => (p.index === lastIdx ? <circle key="last" cx={p.cx} cy={p.cy} r={5} fill={dark ? "#141a2e" : "white"} stroke={color} strokeWidth={2.5} /> : <g key={p.index} />)}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function MultiLine({ data, series, height = 210 }: { data: Record<string, number | string | null>[]; series: { key: string; name: string; color: string; dashed?: boolean }[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ left: -8, right: 10, top: 8 }}>
        <CartesianGrid vertical={false} stroke="#f0f1f4" />
        <XAxis dataKey="label" tick={axis} axisLine={false} tickLine={false} />
        <YAxis tick={axis} axisLine={false} tickLine={false} tickFormatter={fmtCompact} width={44} />
        <Tooltip content={<MoneyTip />} />
        {series.map((s) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} dot={false} isAnimationActive={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

/** semicircle gauge 0..1 */
export function Gauge({ value, size = 120 }: { value: number; size?: number }) {
  const v = Math.max(0, Math.min(1, value));
  const ticks = 28;
  const r = size / 2 - 6;
  const cx = size / 2,
    cy = size / 2;
  return (
    <svg width={size} height={size / 2 + 16} viewBox={`0 0 ${size} ${size / 2 + 16}`}>
      {Array.from({ length: ticks }, (_, i) => {
        const a = Math.PI - (i / (ticks - 1)) * Math.PI;
        const on = i / (ticks - 1) <= v && v > 0;
        return <line key={i} x1={cx + Math.cos(a) * (r - 12)} y1={cy - Math.sin(a) * (r - 12)} x2={cx + Math.cos(a) * r} y2={cy - Math.sin(a) * r} stroke={on ? "#1aa572" : "#e3e5ea"} strokeWidth={3} strokeLinecap="round" />;
      })}
      <text x={cx} y={cy + 2} textAnchor="middle" fontSize={18} fill="#16181d">
        {Math.round(v * 100)}%
      </text>
      <text x={8} y={cy + 14} fontSize={8} fill="#9aa0ab">0</text>
      <text x={size - 8} y={cy + 14} fontSize={8} fill="#9aa0ab" textAnchor="end">100</text>
    </svg>
  );
}

export interface FlowNode {
  name: string;
  color: string;
}
/** cash flow sankey: sources (income categories) -> Income -> buckets -> categories */
export function Sankey({ nodes, links, height = 360, zoom = 1 }: { nodes: FlowNode[]; links: { source: number; target: number; value: number }[]; height?: number; zoom?: number }) {
  const width = 1000;
  const layout = useMemo(() => {
    if (!links.length) return null;
    const gen = sankey<FlowNode, { source: number; target: number; value: number }>()
      .nodeWidth(10)
      .nodePadding(10)
      .nodeSort(null)
      .extent([
        [200, 8],
        [width - 240, height - 8],
      ]);
    return gen({ nodes: nodes.map((n) => ({ ...n })), links: links.map((l) => ({ ...l })) });
  }, [nodes, links, height]);
  if (!layout) return <div className="grid h-[120px] place-items-center rounded-2xl bg-soft text-[12px] text-muted">No data available</div>;
  return (
    <div className="overflow-auto">
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: `${zoom * 100}%`, minWidth: "100%" }}>
        {layout.links.map((l, i) => (
          <path key={i} d={sankeyLinkHorizontal()(l) ?? ""} fill="none" stroke={(l.target as FlowNode).color} strokeOpacity={0.22} strokeWidth={Math.max(1, l.width ?? 1)}>
            <title>{`${(l.source as FlowNode).name} → ${(l.target as FlowNode).name}: ${fmtMoney(l.value, { cents: true })}`}</title>
          </path>
        ))}
        {layout.nodes.map((n, i) => {
          const left = (n.x0 ?? 0) < width / 2;
          const mid = ((n.y0 ?? 0) + (n.y1 ?? 0)) / 2;
          return (
            <g key={i}>
              <rect x={n.x0} y={n.y0} width={(n.x1 ?? 0) - (n.x0 ?? 0)} height={Math.max(1, (n.y1 ?? 0) - (n.y0 ?? 0))} rx={3} fill={n.color} />
              <text x={left ? (n.x0 ?? 0) - 6 : (n.x1 ?? 0) + 6} y={mid} dy="0.35em" textAnchor={left ? "end" : "start"} fontSize={11} fill="#16181d">
                {n.name} <tspan fill="#8a8f9c">{fmtMoney(n.value ?? 0)}</tspan>
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
