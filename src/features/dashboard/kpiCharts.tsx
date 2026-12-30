import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { fmtCompact, fmtNumber, fmtPercent } from '@/lib/format';
import { cn } from '@/lib/cn';

/** Categorical colours in fixed order: a series keeps its slot whatever else is shown. */
export const SERIES = ['var(--color-series-1)', 'var(--color-series-2)', 'var(--color-series-3)', 'var(--color-series-4)'] as const;
const REST = 'var(--color-ink-300)';

const axisTick = (value: number) => fmtCompact(Number(value));

export function ChartEmpty({ message }: { message: string }) {
  return <p className="py-10 text-center text-[13px] text-ink-500">{message}</p>;
}

/** `key` reads the current value of a row; `prev_<key>` the same position in the previous period. */
export function TrendChart({ data, series, previousName, height = 280, decimals = false }: {
  data: Record<string, string | number | null>[];
  series: { key: string; name: string; color: string }[];
  /** With a single series, also draws the previous period under this name. */
  previousName?: string;
  height?: number;
  decimals?: boolean;
}) {
  if (!data.length) return null;
  const only = series.length === 1 ? series[0]! : null;
  const compare = only !== null && previousName !== undefined;
  const legend = [
    ...series.map((s) => ({ ...s, dashed: false })),
    ...(compare ? [{ key: 'previous', name: previousName, color: 'var(--color-ink-400)', dashed: true }] : []),
  ];
  return (
    <div>
      {legend.length > 1 && (
        <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] text-ink-700">
          {legend.map((s) => (
            <li key={s.key} className="flex items-center gap-2">
              <span aria-hidden className={cn('w-4', s.dashed ? 'border-t-2 border-dashed' : 'border-t-[3px]')} style={{ borderColor: s.color }} />{s.name}
            </li>
          ))}
        </ul>
      )}
      <div className="chart" dir="ltr" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
            {only
              ? <Area key={only.key} type="monotone" dataKey={only.key} name={only.name} stroke={only.color} fill={only.color} fillOpacity={0.1} strokeWidth={2}
                  dot={false} activeDot={{ r: 4, strokeWidth: 2 }} connectNulls={false} isAnimationActive="auto" animationDuration={700} />
              : series.map((s) => (
                <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} strokeLinecap="round"
                  dot={false} activeDot={{ r: 4, strokeWidth: 2 }} connectNulls={false} isAnimationActive="auto" animationDuration={700} />
              ))}
            {compare && (
              <Line type="monotone" dataKey={`prev_${only.key}`} name={previousName} stroke="var(--color-ink-400)" strokeWidth={1.5} strokeDasharray="4 4"
                dot={false} activeDot={{ r: 3, strokeWidth: 2 }} connectNulls={false} isAnimationActive={false} />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Shape of a series beside its figure. Decorative: the trend chart and its table carry the values. */
export function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const points = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(2)},${(27 - (v / max) * 25).toFixed(2)}`).join(' ');
  return (
    <svg aria-hidden viewBox="0 0 100 28" preserveAspectRatio="none" className="h-7 w-full overflow-visible">
      <polygon points={`0,28 ${points} 100,28`} fill="var(--color-ink-100)" />
      <polyline points={points} fill="none" stroke="var(--color-ink-400)" strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export interface MovementRow { key: string; label: string; change: number; notable: boolean; value: string; detail: string }

const UP = 'var(--color-series-2)';
const DOWN = 'var(--color-red-500)';

/** Relative change per metric around a zero line. Colour marks only changes that stand out from chance. */
export function MovementChart({ rows, legend }: { rows: MovementRow[]; legend: { up: string; down: string; normal: string } }) {
  // One runaway percentage must not flatten the rest: bars stop at ±200%, the number stays exact.
  const max = Math.min(2, Math.max(0.1, ...rows.map((r) => (Number.isFinite(r.change) ? Math.abs(r.change) : 0))));
  return (
    <div>
      <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] text-ink-700">
        {([[legend.up, UP], [legend.down, DOWN], [legend.normal, REST]] as const).map(([name, color]) => (
          <li key={name} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: color }} />{name}</li>
        ))}
      </ul>
      <ul>
        {rows.map((row) => {
          const size = Number.isFinite(row.change) ? Math.min(1, Math.abs(row.change) / max) * 50 : 0;
          return (
            <li key={row.key} title={row.detail} className="-mx-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_4.25rem] items-center gap-3 rounded-md px-2 py-2 text-[13px] hover:bg-paper">
              <span className="truncate text-ink-800">{row.label}</span>
              <span aria-hidden className="relative h-3">
                <span className="absolute -inset-y-2 start-1/2 w-px bg-line-strong" />
                <span className={cn('absolute inset-y-0', row.change >= 0 ? 'start-1/2 rounded-e-[4px]' : 'end-1/2 rounded-s-[4px]')}
                  style={{ width: `${size}%`, background: row.notable ? (row.change > 0 ? UP : DOWN) : REST }} />
              </span>
              <span className={cn('num text-end font-medium', row.notable ? 'text-ink-950' : 'text-ink-500')}>{row.value}</span>
            </li>
          );
        })}
      </ul>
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
