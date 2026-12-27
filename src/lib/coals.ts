import type { TimerStep } from '../types/shisha';

export interface CoalType {
  id: string;
  name: string;
  heatMinutes: number;
  ashMinutes: number;
}

/** Usual starting points. Burners and bowls differ, so every time can be changed before starting. */
export const COAL_TYPES: CoalType[] = [
  { id: 'coco-22', name: 'Coconut cubes 22 mm', heatMinutes: 9, ashMinutes: 12 },
  { id: 'coco-25', name: 'Coconut cubes 25 mm', heatMinutes: 11, ashMinutes: 15 },
  { id: 'coco-26', name: 'Coconut cubes 26 mm', heatMinutes: 12, ashMinutes: 15 },
  { id: 'coco-27', name: 'Coconut cubes 27 to 28 mm', heatMinutes: 14, ashMinutes: 18 },
  { id: 'coco-flat', name: 'Coconut flats', heatMinutes: 9, ashMinutes: 12 },
  { id: 'bamboo', name: 'Bamboo or wood sticks', heatMinutes: 6, ashMinutes: 10 },
  { id: 'quick', name: 'Quick-light', heatMinutes: 2, ashMinutes: 10 },
];

export const BOWL_HEAT_MINUTES = 7;

export function coalSteps(heat: number, bowl: number, ash: number): TimerStep[] {
  const step = (label: string, minutes: number, loop = false): TimerStep => ({
    id: crypto.randomUUID(),
    label,
    durationSeconds: Number.isFinite(minutes) ? Math.max(5, Math.round(minutes * 60)) : 5,
    loop,
  });
  return [
    {
      ...step('Coal Heat-up', heat),
      nextSteps: [{ ...step('Bowl Heat-up', bowl), nextSteps: [step('Ash Coals', ash, true)] }],
    },
  ];
}
