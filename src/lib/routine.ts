import type { BowlSetupValue, Routine, RoutineAction, RoutineStep } from '../types/shisha';

export const ROUTINE_ACTIONS: Array<{ id: RoutineAction; label: string }> = [
  { id: 'check', label: 'Just check it off' },
  { id: 'timer', label: 'Start a timer' },
  { id: 'gamba', label: 'What should I smoke?' },
  { id: 'pack', label: 'Pack the bowl' },
  { id: 'session', label: 'Start the session' },
];

/** A packed bowl: what is in it ('mix:<id>', 'tobacco:<id>' or 'new:...') and how */
export interface RoutineBowl {
  pick: string;
  setup: BowlSetupValue;
}

/** Where the user is in a routine. Kept on this device, so a phone that unloads the page can go on. */
export interface RoutineProgress {
  routineId: string;
  /** Ids of finished and skipped steps */
  done: string[];
  skipped: string[];
  /** 'mix:<id>' or 'tobacco:<id>' chosen by the gamba step */
  pick?: string;
  /** Bowl and packing chosen by the pack step */
  setup?: BowlSetupValue;
  /** Bowls packed before that one */
  bowls?: RoutineBowl[];
  startedAt: number;
}

const KEY = 'shisha-routine-v1';
/** Nobody comes back to a hookah from yesterday */
const FORGET_AFTER_MS = 12 * 60 * 60 * 1000;

function parseSetup(v: unknown): BowlSetupValue | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const { bowl, pack, packing, gramsText } = v as Record<string, unknown>;
  if (typeof bowl !== 'string' || typeof pack !== 'string' || typeof gramsText !== 'string') {
    return undefined;
  }
  const known = packing === 'mixed' || packing === 'layers' || packing === 'sections';
  return { bowl, pack, gramsText, packing: known ? packing : undefined };
}

export function parseProgress(raw: string | null, now = Date.now()): RoutineProgress | null {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as Partial<RoutineProgress> | null;
    const ids = (v: unknown) =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    if (!p || typeof p.routineId !== 'string' || typeof p.startedAt !== 'number') return null;
    if (now - p.startedAt > FORGET_AFTER_MS) return null;
    return {
      routineId: p.routineId,
      done: ids(p.done),
      skipped: ids(p.skipped),
      pick: typeof p.pick === 'string' ? p.pick : undefined,
      setup: parseSetup(p.setup),
      bowls: (Array.isArray(p.bowls) ? (p.bowls as unknown[]) : []).flatMap((b) => {
        const { pick, setup } = (b ?? {}) as Record<string, unknown>;
        const parsed = parseSetup(setup);
        return typeof pick === 'string' && parsed ? [{ pick, setup: parsed }] : [];
      }),
      startedAt: p.startedAt,
    };
  } catch {
    return null;
  }
}

export function loadProgress(): RoutineProgress | null {
  try {
    return parseProgress(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function saveProgress(progress: RoutineProgress | null): void {
  try {
    if (progress) localStorage.setItem(KEY, JSON.stringify(progress));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: the routine still works until the page is closed
  }
}

/** Everything that was packed, in order. */
export const packedBowls = (p: RoutineProgress): RoutineBowl[] => [
  ...(p.bowls ?? []),
  ...(p.pick && p.setup ? [{ pick: p.pick, setup: p.setup }] : []),
];

export const startRoutine = (routine: Routine, now = Date.now()): RoutineProgress => ({
  routineId: routine.id,
  done: [],
  skipped: [],
  bowls: [],
  startedAt: now,
});

const handled = (p: RoutineProgress, id: string) => p.done.includes(id) || p.skipped.includes(id);

/** The first step that is neither done nor skipped, or undefined when everything is. */
export const currentStep = (routine: Routine, p: RoutineProgress): RoutineStep | undefined =>
  routine.steps.find((s) => !handled(p, s.id));

export function finishStep(p: RoutineProgress, id: string, how: 'done' | 'skipped'): RoutineProgress {
  const next = reopenStep(p, id);
  return { ...next, [how]: [...next[how], id] };
}

export const reopenStep = (p: RoutineProgress, id: string): RoutineProgress => ({
  ...p,
  done: p.done.filter((x) => x !== id),
  skipped: p.skipped.filter((x) => x !== id),
});

/** The last handled step before the current one, for "Back" */
export function previousStep(routine: Routine, p: RoutineProgress): RoutineStep | undefined {
  const now = currentStep(routine, p);
  const at = now ? routine.steps.indexOf(now) : routine.steps.length;
  return routine.steps[at - 1];
}
