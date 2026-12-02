"use client";

/**
 * Erste Öffnungen je Stunde nach dem Versandstart (eine Reihe, ohne
 * Legende). Farben nur aus Tokens (docs/design-regeln.md, Abschnitt 15).
 */

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface OpensPoint {
  /** Achse, z. B. „Mi 16“. */
  label: string;
  /** Tooltip, z. B. „Mi 02.12., 16–17 Uhr“. */
  title: string;
  count: number;
}

const nf = new Intl.NumberFormat("de-DE");

function OpensTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: OpensPoint }> }) {
  const p = active ? payload?.[0]?.payload : null;
  if (!p) return null;
  return (
    <div className="rounded-xl border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm">
      <p className="font-medium">{p.title}</p>
      <p className="tabular-nums">{nf.format(p.count)} zum ersten Mal geöffnet</p>
    </div>
  );
}

export function OpensChart({ data }: { data: OpensPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap={1}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
          minTickGap={24}
        />
        <YAxis
          tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
          tickLine={false}
          axisLine={false}
          allowDecimals={false}
          width={36}
          tickFormatter={(v: number) => nf.format(v)}
        />
        <Tooltip content={<OpensTooltip />} cursor={{ fill: "var(--muted)", opacity: 0.4 }} />
        <Bar dataKey="count" name="Geöffnet" fill="var(--chart-1)" radius={[3, 3, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
