import { useId, useMemo } from 'react';
import {
  BOWL_BOTTOM,
  BOWL_TYPES,
  bowlTypeFor,
  crumbs,
  fillTop,
  layerEdges,
  PACK_TYPES,
  packTypeOf,
  spansAt,
  type BowlType,
  type PackType,
} from '../lib/bowls';
import { normalizeShares } from '../lib/mixing';
import { useShishaStore } from '../store/useShishaStore';
import type { Packing } from '../types/shisha';
import { listShares, mixColor, RingSlices, type MixShare } from './MixDonut';

const CLAY = '#52525b';
const INSIDE = '#09090b';

/** The tighter the pack, the bigger the crumbs and the fewer gaps between them */
const CRUMB: Record<PackType, { width: number; height: number; tilt: number }> = {
  fluff: { width: 2.4, height: 5.5, tilt: 2.2 },
  'semi-dense': { width: 3.4, height: 7.5, tilt: 1 },
  dense: { width: 5, height: 9.4, tilt: 0.15 },
  overpack: { width: 4, height: 9, tilt: 0.8 },
};

/** Outline of the free space between two heights, one closed shape per part. */
function spacePath(type: BowlType | undefined, from: number, to: number): string {
  const heights: number[] = [];
  for (let y = to; y < from; y += 1) heights.push(y);
  heights.push(from);
  return spansAt(type, from)
    .map((_, part) => {
      const left = heights.map((y) => `${spansAt(type, y)[part][0].toFixed(1)} ${y}`);
      const right = heights.map((y) => `${spansAt(type, y)[part][1].toFixed(1)} ${y}`).reverse();
      return `M${[...left, ...right].join('L')}Z`;
    })
    .join('');
}

/** Dark specks for the air in a loosely packed layer */
function Air({ type, pack, top }: { type?: BowlType; pack?: PackType; top: number }) {
  if (pack !== 'fluff' && pack !== 'semi-dense') return null;
  const every = pack === 'fluff' ? 1 : 3;
  return (
    <g fill={INSIDE} opacity={0.75}>
      {crumbs(type, top)
        .filter((c) => c.percent % every === 0)
        .map((c) => (
          <circle key={c.percent} cx={c.x + c.tilt / 8} cy={c.y + c.tilt / 7} r={1.1} />
        ))}
    </g>
  );
}

/** Holes that let the smoke into the stem, by type of bowl */
function Holes({ type }: { type?: BowlType }) {
  if (type === 'killer' || type === 'classic') {
    const xs = type === 'killer' ? [34, 50, 66, 82, 98] : [54, 66, 78];
    return (
      <g fill={INSIDE}>
        {xs.map((x) => (
          <rect key={x} x={x - 1.5} y={BOWL_BOTTOM - 1} width={3} height={8} />
        ))}
        <path d={type === 'killer' ? 'M30 69H102L74 76V82H58V76Z' : 'M50 69H82L74 75V82H58V75Z'} />
      </g>
    );
  }
  if (type === 'phunnel') return <rect x={62} y={5} width={8} height={78} rx={2} fill={INSIDE} />;
  if (type === 'vortex') {
    return (
      <g fill={INSIDE}>
        <rect x={62} y={16} width={8} height={67} rx={3} />
        <rect x={52} y={19} width={28} height={3} rx={1.5} />
        <rect x={52} y={27} width={28} height={3} rx={1.5} />
      </g>
    );
  }
  return null;
}

/** Holes seen from above */
function HolesFromAbove({ type }: { type?: BowlType }) {
  const around = (count: number, radius: number, r: number) =>
    Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      return (
        <circle
          key={`${radius}-${i}`}
          cx={44 + Math.cos(angle) * radius}
          cy={44 + Math.sin(angle) * radius}
          r={r}
        />
      );
    });
  if (type === 'killer') {
    return (
      <g fill={INSIDE} opacity={0.8}>
        {around(6, 13, 1.7)}
        {around(12, 26, 1.7)}
        <circle cx={44} cy={44} r={1.7} />
      </g>
    );
  }
  if (type === 'classic') {
    return (
      <g fill={INSIDE} opacity={0.8}>
        {around(4, 9, 2.4)}
        <circle cx={44} cy={44} r={2.4} />
      </g>
    );
  }
  if (type === 'vortex') {
    return (
      <>
        <circle cx={44} cy={44} r={10} fill={CLAY} />
        <g fill={INSIDE}>{around(5, 7.5, 1.6)}</g>
      </>
    );
  }
  return (
    <>
      <circle cx={44} cy={44} r={8} fill={CLAY} />
      <circle cx={44} cy={44} r={4.5} fill={INSIDE} />
    </>
  );
}

const describe = (shares: MixShare[], packing: Packing, type?: BowlType, pack?: PackType) => {
  const kind = [
    PACK_TYPES.find((p) => p.id === pack)?.label,
    BOWL_TYPES.find((b) => b.id === type)?.label,
  ]
    .filter(Boolean)
    .join(', ');
  const where = `Bowl${kind ? ` (${kind})` : ''}`;
  const list = listShares(shares);
  if (packing === 'layers') return `${where} in layers, from the bottom up: ${list}`;
  if (packing === 'sections') return `${where} in sections, seen from above: ${list}`;
  return `${where} with everything mixed together: ${list}`;
};

/** From the side for mixed and layers, from above for sections. */
export function BowlDrawing({
  shares,
  packing,
  bowl,
  pack: packText,
}: {
  shares: MixShare[];
  packing: Packing;
  /** Free text from the mix, e.g. "Oblako Phunnel M" */
  bowl?: string;
  pack?: string;
}) {
  const clipId = `bowl${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const type = bowlTypeFor(bowl, useShishaStore().data.settings.bowls ?? []);
  const pack = packTypeOf(packText);
  const label = describe(shares, packing, type, pack);
  const top = fillTop(pack);
  const all = useMemo(() => crumbs(type, top), [type, top]);

  if (packing === 'sections') {
    const whole = type === 'killer' || type === 'classic';
    return (
      <svg role="img" aria-label={label} width={88} height={88} viewBox="0 0 88 88" className="shrink-0">
        <circle cx={44} cy={44} r={43} fill={CLAY} />
        <circle cx={44} cy={44} r={37} fill={INSIDE} />
        <RingSlices shares={shares} center={44} radius={whole ? 17.5 : 22} width={whole ? 35 : 27} />
        <HolesFromAbove type={type} />
      </svg>
    );
  }

  const whole = normalizeShares(shares.map((s) => s.percentage));
  const owner = whole.flatMap((share, i) => Array.from({ length: share }, () => i));
  const crumb = CRUMB[pack ?? 'semi-dense'];
  const edges = layerEdges(type, whole, top);
  const space = spacePath(type, BOWL_BOTTOM, 4);
  return (
    <svg
      role="img"
      aria-label={label}
      width={132}
      height={92}
      viewBox="0 -8 132 92"
      className="h-auto max-w-full"
    >
      <path
        d="M4 8Q4 4 8 4H124Q128 4 128 8V14L123 58Q121 71 108 71H80V82H52V71H24Q11 71 9 58L4 14Z"
        fill={CLAY}
      />
      <path d={space} fill={INSIDE} />
      <Holes type={type} />
      <clipPath id={clipId}>
        <path d={spacePath(type, BOWL_BOTTOM, top)} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        {packing === 'layers' ? (
          <>
            {whole.map((_, i) => {
              const height = edges[i] - edges[i + 1];
              const gap = i < whole.length - 1 ? Math.min(2, height / 2) : 0;
              return (
                <rect
                  key={i}
                  x={0}
                  y={edges[i + 1] + gap}
                  width={132}
                  height={Math.max(0, height - gap)}
                  fill={mixColor(i)}
                />
              );
            })}
            <Air type={type} pack={pack} top={top} />
          </>
        ) : (
          all.map((c) => (
            <rect
              key={c.percent}
              x={c.x - crumb.width / 2}
              y={c.y - crumb.height / 2}
              width={crumb.width}
              height={crumb.height}
              rx={1}
              fill={mixColor(owner[c.percent])}
              transform={`rotate(${c.tilt * crumb.tilt} ${c.x} ${c.y})`}
            />
          ))
        )}
      </g>
    </svg>
  );
}
