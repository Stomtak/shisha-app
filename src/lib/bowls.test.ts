import { describe, expect, it } from 'vitest';
import {
  BOWL_BOTTOM,
  BOWL_TYPES,
  bowlTypeOf,
  crumbs,
  fillTop,
  layerEdges,
  PACK_TYPES,
  packTypeOf,
  spansAt, bowlOptions } from './bowls';

const TYPES = [undefined, ...BOWL_TYPES.map((b) => b.id)];
const PACKS = [undefined, ...PACK_TYPES.map((p) => p.id)];
const EVERY = TYPES.flatMap((type) => PACKS.map((pack) => [type, fillTop(pack)] as const));

describe('bowls', () => {
  it('finds the type in whatever was typed', () => {
    expect(bowlTypeOf('Oblako Phunnel M')).toBe('phunnel');
    expect(bowlTypeOf('funnel')).toBe('phunnel');
    expect(bowlTypeOf('KILLER')).toBe('killer');
    expect(bowlTypeOf('Turkish clay')).toBe('classic');
    expect(bowlTypeOf('Vortex')).toBe('vortex');
    expect(bowlTypeOf('My bowl')).toBeUndefined();
    expect(bowlTypeOf(undefined)).toBeUndefined();
    for (const b of BOWL_TYPES) expect(bowlTypeOf(b.label)).toBe(b.id);
  });

  it('finds the packing in older free text', () => {
    expect(packTypeOf('Fluff pack')).toBe('fluff');
    expect(packTypeOf('semi dense')).toBe('semi-dense');
    expect(packTypeOf('Dense')).toBe('dense');
    expect(packTypeOf('over-packed')).toBe('overpack');
    expect(packTypeOf('by feel')).toBeUndefined();
    for (const p of PACK_TYPES) expect(packTypeOf(p.label)).toBe(p.id);
  });

  it('gives every layer its share of the space, not just of the height', () => {
    const area = (type: (typeof TYPES)[number], from: number, to: number) => {
      let sum = 0;
      for (let y = to; y < from; y += 0.05) for (const [a, b] of spansAt(type, y)) sum += Math.max(0, b - a) * 0.05;
      return sum;
    };
    for (const [type, top] of EVERY) {
      const edges = layerEdges(type, [50, 30, 20], top);
      expect(edges[0]).toBe(BOWL_BOTTOM);
      expect(edges.at(-1)).toBe(top);
      const all = area(type, BOWL_BOTTOM, top);
      expect(area(type, edges[0], edges[1]) / all).toBeCloseTo(0.5, 1);
      expect(area(type, edges[2], edges[3]) / all).toBeCloseTo(0.2, 1);
    }
  });

  it('places exactly 100 crumbs inside the bowl', () => {
    for (const [type, top] of EVERY) {
      const all = crumbs(type, top);
      expect(all).toHaveLength(100);
      expect(new Set(all.map((c) => c.percent)).size).toBe(100);
      for (const c of all) {
        expect(spansAt(type, c.y).some(([a, b]) => c.x >= a && c.x <= b)).toBe(true);
      }
    }
  });
});

it('spins own bowls, and general ones only when there is too little to choose from', () => {
  const own = (name: string) => ({ id: name, name, grams: 20 });
  expect(bowlOptions([own('A'), own('B')], []).map((b) => b.name)).toEqual(['A', 'B']);
  expect(bowlOptions([own('A')], ['killer', 'vortex'])).toEqual([{ name: 'A', grams: 20 }, { name: 'Phunnel' }, { name: 'Classic' }]);
  expect(bowlOptions([], ['phunnel', 'killer', 'classic', 'vortex'])).toEqual([]);
});
