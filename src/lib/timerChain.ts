import type { AlarmTone, TimerPreset, TimerStep } from '../types/shisha';

export function findStep(steps: TimerStep[], id: string): TimerStep | undefined {
  for (const step of steps) {
    if (step.id === id) return step;
    const found = findStep(step.nextSteps ?? [], id);
    if (found) return found;
  }
  return undefined;
}

/** What starts once a step is confirmed: the next steps, plus the step it loops back to. */
export function stepsAfter(step: TimerStep, chain: TimerStep[]): TimerStep[] {
  const next = step.nextSteps ?? [];
  const back = step.backTo ? findStep(chain, step.backTo) : undefined;
  // A looping step already restarts itself
  if (!back || (back.id === step.id && step.loop)) return next;
  return next.some((s) => s.id === back.id) ? next : [...next, back];
}

const TONES: AlarmTone[] = ['classic', 'chime', 'pulse'];
const MAX_STEPS = 60;
/** Cuts whole characters, never half an emoji */
const short = (text: string) => [...text].slice(0, 80).join('').trim();

type SharedStep = { l: string; s: number; r?: 1; t?: string; b?: number; n?: SharedStep[] };

function base64UrlEncode(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(text: string): string {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

export function encodeTimerLink(preset: Pick<TimerPreset, 'name' | 'steps'>, origin: string): string {
  const order = new Map<string, number>();
  let count = 0;
  const walk = (steps: TimerStep[]) => {
    for (const s of steps) {
      if (!order.has(s.id)) order.set(s.id, count);
      count += 1;
      walk(s.nextSteps ?? []);
    }
  };
  walk(preset.steps);
  const pack = (steps: TimerStep[]): SharedStep[] =>
    steps.map((s) => ({
      l: short(s.label),
      s: s.durationSeconds,
      ...(s.loop ? { r: 1 as const } : {}),
      // A custom sound only exists on the sender's device
      ...(s.tone && s.tone !== 'custom' ? { t: s.tone } : {}),
      ...(s.backTo && order.has(s.backTo) ? { b: order.get(s.backTo) } : {}),
      ...(s.nextSteps?.length ? { n: pack(s.nextSteps) } : {}),
    }));
  return `${origin}#timer=${base64UrlEncode(JSON.stringify({ n: short(preset.name), s: pack(preset.steps) }))}`;
}

/** Reads a shared link. Anything unexpected in it gives null, never a broken timer. */
export function decodeTimerLink(hash: string): Pick<TimerPreset, 'name' | 'steps'> | null {
  const match = /^#timer=([\w-]{1,60000})$/.exec(hash);
  if (!match) return null;
  try {
    const raw = JSON.parse(base64UrlDecode(match[1])) as { n?: unknown; s?: unknown };
    let count = 0;
    /** `before` has the steps leading here, by their position in the link */
    const unpack = (steps: unknown, before: Map<number, string>): TimerStep[] => {
      if (!Array.isArray(steps)) throw new Error('steps');
      return steps.map((entry) => {
        const s = entry as SharedStep;
        if (typeof s?.l !== 'string' || !Number.isFinite(s.s) || count >= MAX_STEPS) {
          throw new Error('step');
        }
        const step: TimerStep = {
          id: crypto.randomUUID(),
          label: short(s.l) || 'Timer',
          durationSeconds: Math.min(24 * 3600, Math.max(5, Math.round(s.s))),
          loop: s.r === 1,
        };
        if (TONES.includes(s.t as AlarmTone)) step.tone = s.t as AlarmTone;
        // Like in the editor, only to a step before it in the same branch
        const back = before.get(s.b as number);
        if (back) step.backTo = back;
        const path = new Map(before).set(count, step.id);
        count += 1;
        if (s.n) step.nextSteps = unpack(s.n, path);
        return step;
      });
    };
    const steps = unpack(raw.s, new Map());
    if (steps.length === 0) return null;
    const name = typeof raw.n === 'string' ? short(raw.n) : '';
    return { name: name || 'Shared timer', steps };
  } catch {
    return null;
  }
}
