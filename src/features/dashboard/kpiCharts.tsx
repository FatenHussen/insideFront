import type { ReactNode } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart,
  Pie, PieChart, PolarAngleAxis, RadialBar, RadialBarChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { GUTTER, Section, SectionHeader } from '@/components/ui/Section';
import { fmtCompact, fmtNumber, fmtPercent } from '@/lib/format';

const axisTick = (value: number) => fmtCompact(Number(value));
import { cn } from '@/lib/cn';

export const CHART = {
  ink: 'var(--color-ink-900)',
  brand: 'var(--color-brand-500)',
  mute: 'var(--color-ink-300)',
  green: 'var(--color-green-600)',
  red: 'var(--color-red-500)',
  amber: 'var(--color-amber-500)',
} as const;

const PIE = [CHART.ink, CHART.brand, CHART.green, CHART.amber, CHART.mute, CHART.red];

export function ChartSection({ title, description, aside, children, className }: {
  title: ReactNode; description?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <Section>
      <SectionHeader title={title} description={description} aside={aside} />
      <div className={cn('chart pb-5', GUTTER, className)} dir="ltr">{children}</div>
    </Section>
  );
}

export function ChartEmpty({ message }: { message: string }) {
  return <p className="py-10 text-center text-[13px] text-ink-400">{message}</p>;
}

function tooltipStyle() {
  return {
    background: 'var(--color-raised)',
    border: '1px solid var(--color-line)',
    borderRadius: 10,
    fontSize: 12,
  };
}

export function TrendChart({ data, series, height = 300, decimals = false }: {
  data: Record<string, string | number | null>[];
  series: { key: string; name: string; color: string; kind?: 'area' | 'line' }[];
  height?: number;
  decimals?: boolean;
}) {
  if (!data.length) return null;
  const Chart = series.some((s) => s.kind === 'line') && !series.some((s) => s.kind !== 'line') ? LineChart : AreaChart;
  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <Chart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tickLine={false} axisLine={false} width={56} allowDecimals={decimals} tickFormatter={axisTick} />
          <Tooltip contentStyle={tooltipStyle()} formatter={(value) => fmtNumber(Number(value ?? 0))} />
          <Legend />
          {series.map((s) => (
            Chart === LineChart ? (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={false} connectNulls={false} />
            ) : (
              <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} fill={s.color} fillOpacity={0.12} strokeWidth={2} connectNulls={false} />
            )
          ))}
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}

export function CompareBars({ data, currentLabel, previousLabel, showPrevious }: {
  data: { name: string; current: number; previous: number }[];
  currentLabel: string; previousLabel: string; showPrevious: boolean;
}) {
  return (
    <div className="h-[380px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" barGap={3} barCategoryGap="16%" margin={{ left: 8, right: 12 }}>
          <CartesianGrid horizontal={false} />
          <XAxis type="number" tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={axisTick} />
          <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={132} tick={{ fontSize: 11 }} />
          <Tooltip cursor={{ fill: 'var(--color-ink-100)' }} contentStyle={tooltipStyle()} formatter={(value) => fmtNumber(Number(value ?? 0))} />
          <Legend />
          <Bar dataKey="current" name={currentLabel} fill={CHART.ink} radius={[0, 6, 6, 0]} />
          {showPrevious && <Bar dataKey="previous" name={previousLabel} fill={CHART.brand} radius={[0, 6, 6, 0]} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HorizontalBars({ data, color = CHART.ink }: { data: { name: string; value: number }[]; color?: string }) {
  return (
    <div style={{ height: Math.max(180, data.length * 42) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16 }}>
          <CartesianGrid horizontal={false} />
          <XAxis type="number" tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={axisTick} />
          <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={128} tick={{ fontSize: 11 }} />
          <Tooltip cursor={{ fill: 'var(--color-ink-100)' }} contentStyle={tooltipStyle()} formatter={(value) => fmtNumber(Number(value ?? 0))} />
          <Bar dataKey="value" fill={color} radius={[0, 6, 6, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function GroupedBars({ data, keys }: {
  data: Record<string, string | number>[];
  keys: { key: string; name: string; color: string }[];
}) {
  return (
    <div className="h-[260px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="name" tickLine={false} axisLine={false} />
          <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={axisTick} />
          <Tooltip contentStyle={tooltipStyle()} />
          <Legend />
          {keys.map((k) => <Bar key={k.key} dataKey={k.key} name={k.name} fill={k.color} radius={[6, 6, 0, 0]} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DonutChart({ data, empty }: { data: { name: string; value: number }[]; empty: string }) {
  const total = data.reduce((sum, row) => sum + row.value, 0);
  if (total === 0) return <ChartEmpty message={empty} />;
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[220px_1fr]">
      <div className="h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={2} stroke="var(--color-surface)">
              {data.map((row, i) => <Cell key={row.name} fill={PIE[i % PIE.length]} />)}
            </Pie>
            <Tooltip contentStyle={tooltipStyle()} formatter={(value) => fmtNumber(Number(value ?? 0))} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-2">
        {data.map((row, i) => (
          <li key={row.name} className="flex items-center justify-between gap-3 text-[13px]">
            <span className="flex min-w-0 items-center gap-2 text-ink-700">
              <span className="size-2.5 shrink-0 rounded-sm" style={{ background: PIE[i % PIE.length] }} aria-hidden />
              <span className="truncate">{row.name}</span>
            </span>
            <span className="num shrink-0 font-medium text-ink-950">
              {fmtNumber(row.value)}
              <span className="ms-2 text-ink-400">{fmtPercent(row.value / total, 0)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Gauge({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <div className="relative mx-auto h-[168px] w-[168px]">
      <ResponsiveContainer width="100%" height="100%">
        <RadialBarChart data={[{ name: label, value: pct * 100 }]} innerRadius="74%" outerRadius="100%" startAngle={90} endAngle={-270}>
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
          <RadialBar dataKey="value" cornerRadius={8} fill={CHART.brand} background={{ fill: 'var(--color-ink-100)' }} />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div className="text-center">
          <div className="num text-[22px] font-semibold tracking-tight text-ink-950">{fmtPercent(pct, 0)}</div>
          <div className="mt-0.5 max-w-[7.5rem] text-[11px] text-ink-500">{label}</div>
        </div>
      </div>
    </div>
  );
}
