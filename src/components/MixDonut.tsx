export interface MixShare {
  name: string;
  percentage: number;
}

/** Fixed order, so an ingredient has the same color in the donut, the list and the bowl. */
const COLORS = [
  '#338ced',
  '#e76624',
  '#00a888',
  '#d28e05',
  '#e24d8b',
  '#0aac23',
  '#9887ef',
  '#eb6263',
];
const EXTRA_COLOR = '#8b8b94';
const GAP = 2;

export const mixColor = (index: number) => COLORS[index] ?? EXTRA_COLOR;

export const listShares = (shares: MixShare[]) =>
  shares.map((s) => `${s.name} ${Math.round(s.percentage)}%`).join(', ');

export function MixSwatch({ index }: { index: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
      style={{ backgroundColor: mixColor(index) }}
    />
  );
}

/** Slices of a ring, clockwise from the top. The gaps let the surface show through. */
export function RingSlices({
  shares,
  center,
  radius,
  width,
}: {
  shares: MixShare[];
  center: number;
  radius: number;
  width: number;
}) {
  const total = shares.reduce((sum, s) => sum + Math.max(0, s.percentage), 0);
  if (total <= 0) return null;
  const around = 2 * Math.PI * radius;
  const gap = shares.filter((s) => s.percentage > 0).length > 1 ? GAP : 0;
  let before = 0;
  return (
    <g transform={`rotate(-90 ${center} ${center})`}>
      {shares.map((s, i) => {
        if (s.percentage <= 0) return null;
        const start = (before / total) * around + gap / 2;
        const length = Math.max(0.75, (s.percentage / total) * around - gap);
        before += s.percentage;
        return (
          <circle
            key={i}
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={mixColor(i)}
            strokeWidth={width}
            strokeDasharray={gap > 0 ? `${length} ${around - length}` : undefined}
            strokeDashoffset={-start}
          >
            <title>{`${s.name} ${s.percentage}%`}</title>
          </circle>
        );
      })}
    </g>
  );
}

export function MixDonut({ shares, size = 96 }: { shares: MixShare[]; size?: number }) {
  const width = Math.round(size * 0.19);
  return (
    <svg
      role="img"
      aria-label={`Shares: ${listShares(shares)}`}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="shrink-0"
    >
      <RingSlices shares={shares} center={size / 2} radius={(size - width) / 2} width={width} />
    </svg>
  );
}
