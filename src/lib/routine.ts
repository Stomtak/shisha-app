import type { ActiveTimer } from '../store/useTimerStore';
import type {
  BowlSetupValue,
  Routine,
  RoutineAction,
  RoutineBowl,
  RoutineProgress,
  RoutineStep,
  RoutineTimerRun,
} from '../types/shisha';

export type { RoutineBowl, RoutineProgress, RoutineTimerRun };

export const ROUTINE_ACTIONS: Array<{ id: RoutineAction; label: string }> = [
  { id: 'check', label: 'Just check it off' },
  { id: 'timer', label: 'Start a timer' },
  { id: 'gamba', label: 'What should I smoke?' },
  { id: 'pack', label: 'Pack the bowl' },
  { id: 'session', label: 'Start the session' },
];

const KEY = 'shisha-routine-v1';
/** Nobody comes back to a hookah from yesterday */
export const FORGET_AFTER_MS = 12 * 60 * 60 * 1000;

function parseSetup(v: unknown): BowlSetupValue | undefined {
  if (typeof v !== 'object' || v === null) return undefined;
  const { bowl, pack, packing, gramsText } = v as Record<string, unknown>;
  if (typeof bowl !== 'string' || typeof pack !== 'string' || typeof gramsText !== 'string') {
    return undefined;
  }
  const known = packing === 'mixed' || packing === 'layers' || packing === 'sections';
  return { bowl, pack, gramsText, packing: known ? packing : undefined };
}

export function repairProgress(raw: unknown, now = Date.now()): RoutineProgress | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const p = raw as Partial<RoutineProgress>;
  const ids = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  if (typeof p.routineId !== 'string' || typeof p.startedAt !== 'number') return null;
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
        const { run, first, endsAt, device } = (v ?? {}) as Record<string, unknown>;
        if (typeof run !== 'string') return [];
        const entry: RoutineTimerRun = {
          run,
          ...(typeof first === 'string' ? { first } : {}),
          ...(typeof endsAt === 'number' && Number.isFinite(endsAt) ? { endsAt } : {}),
          ...(typeof device === 'string' && device ? { device } : {}),
        };
        return [[id, entry]];
      }),
    ),
    rung: ids(p.rung),
    forced: ids(p.forced),
    startedAt: p.startedAt,
  };
}

export function parseProgress(raw: string | null, now = Date.now()): RoutineProgress | null {
  if (!raw) return null;
  try {
    return repairProgress(JSON.parse(raw), now);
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
export function timerOf(
  p: RoutineProgress,
  stepId: string,
  timers: RunningTimer[],
  now = Date.now(),
  currentDevice?: string,
): { remainingSeconds: number } | undefined {
  const started = p.runs?.[stepId];
  if (!started || p.rung?.includes(stepId)) return undefined;
  const local = timers.find(
    (t) =>
      t.runId === started.run &&
      (!started.first || t.step.id === started.first) &&
      t.status !== 'ringing' &&
      t.status !== 'in_progress' &&
      t.round <= 1,
  );
  if (local) return local;
  // Timer started on another synced device: count down using its saved end timestamp
  if (started.endsAt && started.device && currentDevice && started.device !== currentDevice) {
    const remainingSeconds = Math.ceil((started.endsAt - now) / 1000);
    if (remainingSeconds > 0) return { remainingSeconds };
  }
  return undefined;
}

/** Timer steps whose timer has rung by now. Kept, because a chain may come back to its first timer. */
export function newlyRung(
  p: RoutineProgress,
  timers: RunningTimer[],
  now = Date.now(),
  currentDevice?: string,
): string[] {
  return Object.keys(p.runs ?? {}).filter(
    (id) => !p.rung?.includes(id) && !timerOf(p, id, timers, now, currentDevice),
  );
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
  now = Date.now(),
  currentDevice?: string,
): Block[] {
  if (p.forced?.includes(step.id)) return [];
  return (step.waitFor ?? []).flatMap(({ stepId, until }): Block[] => {
    // Steps that were removed, or belong to a part that is turned off, don't count
    const other = routine.steps.find((s) => s.id === stepId);
    if (!other || other === step) return [];
    if (!isHandled(p, stepId)) return [{ step: other }];
    const timer =
      until === 'timer' &&
      !p.skipped.includes(stepId) &&
      timerOf(p, stepId, timers, now, currentDevice);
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
  now = Date.now(),
  currentDevice?: string,
): RoutineStep | undefined {
  const ready = openSteps(routine, p).filter(
    (s) => blocksOf(s, routine, p, timers, now, currentDevice).length === 0,
  );
  return ready.find((s) => s.id === p.focus) ?? ready[0];
}

/** When every open step has to wait: the one that is ready first, and what holds it up the longest. */
export function nextUp(
  routine: Routine,
  p: RoutineProgress,
  timers: RunningTimer[],
  now = Date.now(),
  currentDevice?: string,
): { step: RoutineStep; block: Block } | undefined {
  const waiting = openSteps(routine, p).flatMap((step) => {
    const blocks = blocksOf(step, routine, p, timers, now, currentDevice);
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
