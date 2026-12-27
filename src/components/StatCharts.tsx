import type { ReactNode } from 'react';

export const CARD = 'rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4';

export function StatTile({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div className={CARD}>
      <div className="text-xs text-zinc-400">{label}</div>
      <div className="mt-1 break-words text-2xl font-semibold text-zinc-100">{value}</div>
      {note && <div className="mt-0.5 text-xs text-zinc-400">{note}</div>}
    </div>
  );
}

export const Tiles = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{children}</div>
);

export function Card({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-zinc-100">{title}</h2>
        {action}
      </div>
      {note && <p className="text-xs text-zinc-400">{note}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Upright bars for something with an order, such as months or ratings. */
export function Columns({
  items,
}: {
  items: Array<{ label: string; count: number; /** Whole sentence for hover and screen readers */ text: string }>;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  return (
    <ol className="flex">
      {items.map((item, i) => (
        <li key={i} tabIndex={0} aria-label={item.text} className="group relative min-w-0 flex-1 outline-none">
          <div className="flex h-32 flex-col items-center justify-end border-b border-zinc-700 group-hover:bg-zinc-800/40 group-focus-visible:bg-zinc-800/40">
            {item.count > 0 && <span className="mb-1 text-xs text-zinc-300">{item.count}</span>}
            <div
              className="w-3/5 max-w-6 rounded-t bg-rose-500"
              style={{ height: `${(item.count / max) * 80}%` }}
            />
          </div>
          <div className="mt-1.5 text-center text-xs tabular-nums text-zinc-400">{item.label}</div>
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -top-1 z-10 hidden whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs text-zinc-200 shadow-lg group-hover:block group-focus-visible:block ${
              i < items.length / 2 ? 'left-0' : 'right-0'
            }`}
          >
            {item.text}
          </div>
        </li>
      ))}
    </ol>
  );
}

export interface BarRow {
  name: string;
  /** Length of the bar */
  size: number;
  value: ReactNode;
  note?: string;
}

/** Lying bars to compare names. `max` is the size of a full bar, by default the largest row. */
export function BarList({ rows, max }: { rows: BarRow[]; max?: number }) {
  const full = max ?? Math.max(1, ...rows.map((r) => r.size));
  return (
    <ol className="space-y-2.5">
      {rows.map((row) => (
        <li key={row.name} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-zinc-200" title={row.name}>
              {row.name}
            </span>
            <span className="flex shrink-0 items-baseline gap-3">
              {row.note && <span className="text-xs text-zinc-400">{row.note}</span>}
              <span className="min-w-8 text-right font-semibold tabular-nums text-zinc-100">{row.value}</span>
            </span>
          </div>
          <div aria-hidden="true" className="mt-1 h-1.5 rounded-r bg-zinc-800">
            <div
              className="h-full rounded-r bg-rose-500"
              style={{ width: `${Math.min(100, (row.size / full) * 100)}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Names with a value, where bars would add nothing. */
export function RankList({ rows }: { rows: Array<{ key: string; name: ReactNode; value: ReactNode }> }) {
  return (
    <ol className="space-y-1.5">
      {rows.map((row, i) => (
        <li key={row.key} className="flex items-center justify-between gap-3 text-sm">
          <span className="min-w-0 truncate text-zinc-200">
            <span className="tabular-nums text-zinc-400">{i + 1}.</span> {row.name}
          </span>
          <span className="shrink-0 font-semibold tabular-nums text-zinc-100">{row.value}</span>
        </li>
      ))}
    </ol>
  );
}
