import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtCompact, fmtNumber, fmtPercent } from '@/lib/format';

/** Categorical colours in fixed order: a series keeps its slot whatever else is shown. */
export const SERIES = ['var(--color-series-1)', 'var(--color-series-2)', 'var(--color-series-3)', 'var(--color-series-4)'] as const;
const REST = 'var(--color-ink-300)';

const axisTick = (value: number) => fmtCompact(Number(value));

export function ChartEmpty({ message }: { message: string }) {
  return <p className="py-10 text-center text-[13px] text-ink-500">{message}</p>;
}

export function TrendChart({ data, series, height = 280, decimals = false }: {
  data: Record<string, string | number | null>[];
  series: { key: string; name: string; color: string }[];
  height?: number;
  decimals?: boolean;
}) {
  if (!data.length) return null;
  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] text-ink-700">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span aria-hidden className="h-[3px] w-3.5 rounded-full" style={{ background: s.color }} />{s.name}
            </li>
          ))}
        </ul>
      )}
      <div className="chart" dir="ltr" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={28} tickMargin={8} />
            <YAxis tickLine={false} axisLine={false} width={44} allowDecimals={decimals} tickFormatter={axisTick} />
            <Tooltip
              content={({ active, label, payload }) => (active && payload?.length ? (
                <div dir="auto" className="rounded-[10px] border border-line bg-raised px-3 py-2 text-[12.5px] shadow-[var(--shadow-pop)]">
                  <p className="mb-1 text-ink-500">{label}</p>
                  {payload.map((p) => (
                    <p key={String(p.dataKey)} className="flex items-center gap-2 py-px text-ink-700">
                      <span aria-hidden className="h-[3px] w-3 rounded-full" style={{ background: p.color }} />
                      <span className="flex-1">{p.name}</span>
                      <span className="num ms-4 font-semibold text-ink-950">{p.value == null ? '—' : fmtNumber(Number(p.value))}</span>
                    </p>
                  ))}
                </div>
              ) : null)}
            />
            {series.map((s) => (
              <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} strokeLinecap="round"
                dot={false} activeDot={{ r: 4, strokeWidth: 2 }} connectNulls={false} isAnimationActive="auto" animationDuration={700} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Parts of one total as a single segmented bar, with every value written out beneath it. */
export function ShareBar({ data, empty }: { data: { name: string; value: number }[]; empty: string }) {
  const total = data.reduce((sum, row) => sum + row.value, 0);
  if (total === 0) return <ChartEmpty message={empty} />;
  const color = (i: number) => SERIES[i] ?? REST;
  return (
    <div>
      <div aria-hidden className="grow-bar flex h-3 gap-[2px] overflow-hidden rounded-[4px]">
        {data.map((row, i) => row.value > 0 && (
          <div key={row.name} title={`${row.name}: ${fmtNumber(row.value)}`} style={{ flexGrow: row.value, background: color(i) }} />
        ))}
      </div>
      <ul className="mt-4 space-y-2.5">
        {data.map((row, i) => (
          <li key={row.name} className="flex items-center gap-2.5 text-[13px]">
            <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color(i) }} />
            <span className="min-w-0 flex-1 truncate text-ink-700">{row.name}</span>
            <span className="num w-10 text-end text-ink-500">{fmtPercent(row.value / total, 0)}</span>
            <span className="num w-10 text-end font-semibold text-ink-950">{fmtNumber(row.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Progress towards a target. */
export function Meter({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}
      className="h-2.5 overflow-hidden rounded-[4px] bg-brand-100">
      <div className="grow-bar h-full rounded-[4px] bg-brand-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}
