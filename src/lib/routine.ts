import type { ActiveTimer } from '../store/useTimerStore';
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
  /** Finished and skipped steps in the order it happened */
  order?: string[];
  /** 'mix:<id>' or 'tobacco:<id>' chosen by the gamba step */
  pick?: string;
  /** Bowl and packing chosen by the pack step */
  setup?: BowlSetupValue;
  /** Bowls packed before that one */
  bowls?: RoutineBowl[];
  /** The step the user chose to do next, out of order */
  focus?: string;
  /** What was started by timer steps, by step id. `first` is the timer that has to ring. */
  runs?: Record<string, { run: string; first?: string }>;
  /** Timer steps whose timer has rung */
  rung?: string[];
  /** Steps the user decided not to wait for */
  forced?: string[];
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
      order: Array.isArray(p.order) ? ids(p.order) : undefined,
      pick: typeof p.pick === 'string' ? p.pick : undefined,
      setup: parseSetup(p.setup),
      bowls: (Array.isArray(p.bowls) ? (p.bowls as unknown[]) : []).flatMap((b) => {
        const { pick, setup } = (b ?? {}) as Record<string, unknown>;
        const parsed = parseSetup(setup);
        return typeof pick === 'string' && parsed ? [{ pick, setup: parsed }] : [];
      }),
      focus: typeof p.focus === 'string' ? p.focus : undefined,
      runs: Object.fromEntries(
        Object.entries((p.runs as Record<string, unknown> | undefined) ?? {}).flatMap(([id, v]) => {
          const { run, first } = (v ?? {}) as Record<string, unknown>;
          return typeof run === 'string'
            ? [[id, { run, first: typeof first === 'string' ? first : undefined }]]
            : [];
        }),
      ),
      rung: ids(p.rung),
      forced: ids(p.forced),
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
  runs: {},
  rung: [],
  forced: [],
  startedAt: now,
});

export const isHandled = (p: RoutineProgress, id: string) =>
  p.done.includes(id) || p.skipped.includes(id);

/** What the routine needs to know about a running timer */
export type RunningTimer = Pick<ActiveTimer, 'runId' | 'step' | 'round' | 'status' | 'remainingSeconds'>;

/** The timer a finished timer step is still waiting for, or nothing once it has rung or was stopped. */
export function timerOf(p: RoutineProgress, stepId: string, timers: RunningTimer[]) {
  const started = p.runs?.[stepId];
  if (!started || p.rung?.includes(stepId)) return undefined;
  return timers.find(
    (t) =>
      t.runId === started.run &&
      (!started.first || t.step.id === started.first) &&
      t.status !== 'ringing' &&
      t.round <= 1,
  );
}

/** Timer steps whose timer has rung by now. Kept, because a chain may come back to its first timer. */
export function newlyRung(p: RoutineProgress, timers: RunningTimer[]): string[] {
  return Object.keys(p.runs ?? {}).filter((id) => !p.rung?.includes(id) && !timerOf(p, id, timers));
}

export interface Block {
  step: RoutineStep;
  /** Until the timer rings */
  seconds?: number;
}

/** What a step still waits for. Nothing means it can be done. A skipped step holds nobody up. */
export function blocksOf(
  step: RoutineStep,
  routine: Routine,
  p: RoutineProgress,
  timers: RunningTimer[],
): Block[] {
  if (p.forced?.includes(step.id)) return [];
  return (step.waitFor ?? []).flatMap(({ stepId, until }): Block[] => {
    // Steps that were removed, or belong to a part that is turned off, don't count
    const other = routine.steps.find((s) => s.id === stepId);
    if (!other || other === step) return [];
    if (!isHandled(p, stepId)) return [{ step: other }];
    const timer = until === 'timer' && !p.skipped.includes(stepId) && timerOf(p, stepId, timers);
    return timer ? [{ step: other, seconds: timer.remainingSeconds }] : [];
  });
}

export const openSteps = (routine: Routine, p: RoutineProgress) =>
  routine.steps.filter((s) => !isHandled(p, s.id));

/** The chosen step, or the first one that can be done. Undefined when all are done or have to wait. */
export function currentStep(
  routine: Routine,
  p: RoutineProgress,
  timers: RunningTimer[] = [],
): RoutineStep | undefined {
  const ready = openSteps(routine, p).filter((s) => blocksOf(s, routine, p, timers).length === 0);
  return ready.find((s) => s.id === p.focus) ?? ready[0];
}

/** When every open step has to wait: the one that is ready first, and what holds it up the longest. */
export function nextUp(
  routine: Routine,
  p: RoutineProgress,
  timers: RunningTimer[],
): { step: RoutineStep; block: Block } | undefined {
  const waiting = openSteps(routine, p).flatMap((step) => {
    const blocks = blocksOf(step, routine, p, timers);
    if (blocks.length === 0) return [];
    // Steps that wait for other steps come after those that only wait for a timer
    const time = (b: Block) => b.seconds ?? Infinity;
    const block = blocks.reduce((a, b) => (time(b) > time(a) ? b : a));
    return [{ step, block, time: time(block) }];
  });
  return waiting.reduce<(typeof waiting)[number] | undefined>(
    (best, w) => (!best || w.time < best.time ? w : best),
    undefined,
  );
}

export function finishStep(p: RoutineProgress, id: string, how: 'done' | 'skipped'): RoutineProgress {
  const next = reopenStep(p, id);
  return { ...next, focus: undefined, [how]: [...next[how], id], order: [...(next.order ?? []), id] };
}

export function reopenStep(p: RoutineProgress, id: string): RoutineProgress {
  const without = (list: string[] | undefined) => (list ?? []).filter((x) => x !== id);
  const { [id]: _run, ...runs } = p.runs ?? {};
  return {
    ...p,
    focus: id,
    done: without(p.done),
    skipped: without(p.skipped),
    order: without(p.order),
    rung: without(p.rung),
    runs,
  };
}

/** The step handled last, for "Back" */
export function previousStep(routine: Routine, p: RoutineProgress): RoutineStep | undefined {
  const last = (p.order ?? [...p.done, ...p.skipped]).filter((id) => isHandled(p, id)).at(-1);
  return routine.steps.find((s) => s.id === last);
}

/** The steps this one may wait for: all but itself and those that already wait for it. */
export function possibleWaits(step: RoutineStep, steps: RoutineStep[]): RoutineStep[] {
  const waitsForStep = (s: RoutineStep, seen = new Set<string>()): boolean => {
    if (s.id === step.id) return true;
    if (seen.has(s.id)) return false;
    seen.add(s.id);
    return (s.waitFor ?? []).some((w) => {
      const next = steps.find((x) => x.id === w.stepId);
      return next !== undefined && waitsForStep(next, seen);
    });
  };
  return steps.filter((s) => !waitsForStep(s));
}
