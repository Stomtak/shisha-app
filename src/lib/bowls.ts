import type { Bowl, BowlType } from '../types/shisha';

export type { BowlType };

export const BOWL_TYPES: Array<{ id: BowlType; label: string; hint: string }> = [
  { id: 'phunnel', label: 'Phunnel', hint: 'One raised hole in the middle, so the juice stays in the bowl.' },
  { id: 'killer', label: 'Killer', hint: 'Straight walls and a flat bottom with holes. Heats hard, made for strong tobacco.' },
  { id: 'classic', label: 'Classic', hint: 'The rounded Turkish or Egyptian bowl with a few holes at the bottom.' },
  { id: 'vortex', label: 'Vortex', hint: 'A closed spire in the middle with holes around its side.' },
];

export type PackType = 'fluff' | 'semi-dense' | 'dense' | 'overpack';

export const PACK_TYPES: Array<{ id: PackType; label: string; hint: string }> = [
  { id: 'fluff', label: 'Fluff', hint: 'Sprinkled in loosely, a little under the rim.' },
  { id: 'semi-dense', label: 'Semi-dense', hint: 'Sprinkled in, then pressed down lightly.' },
  { id: 'dense', label: 'Dense', hint: 'Pressed down firmly, just under the rim.' },
  { id: 'overpack', label: 'Overpack', hint: 'Heaped above the rim, touching the foil or HMD.' },
];

const PACK_PATTERNS: Array<[PackType, RegExp]> = [
  ['overpack', /over/i],
  ['semi-dense', /semi|medium/i],
  ['fluff', /fluff|loose|light/i],
  ['dense', /dense|tight|press/i],
];

/** Finds the way of packing in free text from older mixes. */
export function packTypeOf(text: string | undefined): PackType | undefined {
  return PACK_PATTERNS.find(([, pattern]) => pattern.test(text ?? ''))?.[0];
}

const PATTERNS: Array<[BowlType, RegExp]> = [
  ['vortex', /vortex/i],
  ['phunnel', /ph?unn?el|funnel|fanel/i],
  ['killer', /killer|evil|ubiv|straight/i],
  ['classic', /classic|turk|egypt|tradition|regular/i],
];

/** A mix stores its bowl as text ("Oblako Phunnel M"). This finds the type in it. */
export function bowlTypeOf(name: string | undefined): BowlType | undefined {
  return PATTERNS.find(([, pattern]) => pattern.test(name ?? ''))?.[0];
}

/** Like bowlTypeOf, but the user's own bowls know their type whatever they are called. */
export function bowlTypeFor(name: string | undefined, bowls: Bowl[]): BowlType | undefined {
  const key = (name ?? '').trim().toLowerCase();
  const own = key ? bowls.find((b) => b.name.trim().toLowerCase() === key) : undefined;
  return own?.type ?? bowlTypeOf(name);
}

export interface BowlOption {
  name: string;
  /** Only the user's own bowls have a size */
  grams?: number;
}

/** What the gamba can land on: the user's own bowls, or with fewer than two also the general types. */
export function bowlOptions(bowls: Bowl[], hidden: BowlType[]): BowlOption[] {
  const own = bowls.map(({ name, grams }) => ({ name, grams }));
  if (own.length >= 2) return own;
  return [...own, ...BOWL_TYPES.filter((b) => !hidden.includes(b.id)).map((b) => ({ name: b.label }))];
}

/** Inside of the bowl in the side view. The rim is at 4, smaller numbers are above it. */
export const BOWL_RIM = 4;
export const BOWL_TOP = 14;
export const BOWL_BOTTOM = 62;
const CENTER = 66;

/** How high the tobacco reaches */
export function fillTop(pack: PackType | undefined): number {
  if (pack === 'fluff') return 20;
  if (pack === 'semi-dense') return 16;
  if (pack === 'overpack') return -4;
  return BOWL_TOP;
}

type Span = [from: number, to: number];

/** Free space at a given height, from left to right. A spire in the middle leaves two parts. */
export function spansAt(type: BowlType | undefined, y: number): Span[] {
  if (y < BOWL_RIM) {
    // The heap of an overpacked bowl gets narrower towards the top
    const rim = spansAt(type, BOWL_RIM);
    const keep = Math.sqrt(Math.max(0, 1 - ((BOWL_RIM - y) / 11) ** 2));
    const [left, right] = [rim[0][0], rim[rim.length - 1][1]];
    const [from, to] = [CENTER - (CENTER - left) * keep, CENTER + (right - CENTER) * keep];
    return rim.map(([a, b]) => [Math.max(a, from), Math.min(b, to)]);
  }
  const depth = Math.min(1, Math.max(0, (y - BOWL_TOP) / (BOWL_BOTTOM - BOWL_TOP)));
  if (type === 'killer') return [[20, 112]];
  if (type === 'classic') {
    const half = 52 * Math.sqrt(1 - 0.82 * depth ** 2.2);
    return [[CENTER - half, CENTER + half]];
  }
  const corner = Math.max(0, y - (BOWL_BOTTOM - 10));
  const inset = 10 - Math.sqrt(Math.max(0, 100 - corner ** 2));
  const [left, right] = [14 + inset, 118 - inset];
  if (type === undefined) return [[left, right]];
  const spire = 9 + depth * 5;
  return [
    [left, CENTER - spire],
    [CENTER + spire, right],
  ];
}

const widthAt = (type: BowlType | undefined, y: number) =>
  spansAt(type, y).reduce((sum, [from, to]) => sum + Math.max(0, to - from), 0);

/** Heights between the layers, bottom first, so that each layer fills its share of the space. */
export function layerEdges(
  type: BowlType | undefined,
  shares: number[],
  top = BOWL_TOP,
): number[] {
  const step = 0.25;
  const total = shares.reduce((sum, s) => sum + s, 0);
  let area = 0;
  for (let y = BOWL_BOTTOM; y > top; y -= step) area += widthAt(type, y - step / 2);
  const edges = [BOWL_BOTTOM];
  let filled = 0;
  let wanted = 0;
  let y = BOWL_BOTTOM;
  for (const share of shares) {
    wanted += (share / total) * area;
    while (y > top && filled < wanted - 1e-6) {
      filled += widthAt(type, y - step / 2);
      y -= step;
    }
    edges.push(y);
  }
  edges[edges.length - 1] = top;
  return edges;
}

export interface Crumb {
  x: number;
  y: number;
  tilt: number;
  /** 0..99, which percent of the mix this crumb stands for */
  percent: number;
}

/** 100 crumbs spread evenly over the free space, one per percent, always the same way. */
export function crumbs(type: BowlType | undefined, top = BOWL_TOP): Crumb[] {
  const rows = top < BOWL_RIM ? 6 : 5;
  const height = (BOWL_BOTTOM - top) / rows;
  const ys = Array.from({ length: rows }, (_, r) => top + (r + 0.5) * height);
  const widths = ys.map((y) => widthAt(type, y));
  const total = widths.reduce((sum, w) => sum + w, 0);
  const counts = widths.map((w) => Math.floor((w / total) * 100));
  for (let r = 0; counts.reduce((sum, c) => sum + c, 0) < 100; r = (r + 1) % rows) counts[r] += 1;

  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const order = Array.from({ length: 100 }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }

  const out: Crumb[] = [];
  ys.forEach((y, r) => {
    for (let n = 0; n < counts[r]; n += 1) {
      let along = ((n + 0.5) / counts[r]) * widths[r];
      let x = 0;
      for (const [from, to] of spansAt(type, y)) {
        x = from + along;
        if (along <= to - from) break;
        along -= to - from;
      }
      out.push({ x, y, tilt: Math.round(random() * 50 - 25), percent: order[out.length] });
    }
  });
  return out;
}
