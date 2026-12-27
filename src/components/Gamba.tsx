import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Volume2, VolumeX, X } from 'lucide-react';
import { pickWeighted } from '../lib/insights';
import { playTick, playWin } from '../lib/spinSounds';
import { useEscapeToClose } from './Modal';

type Phase = 'idle' | 'spinning' | 'won';

const MUTE_KEY = 'shisha-spin-muted';
const CELL_WIDTH = 112;
const CELL_STEP = CELL_WIDTH + 8; // width + gap
const START_CELL = 2;
const WINNING_CELL = 38;
const REEL_LENGTH = WINNING_CELL + 5;
const SPIN_MS = 4600;

export interface Tier {
  label: string;
  cell: string;
  text: string;
  glow: string;
}

export const TIERS = {
  legendary: {
    label: 'Legendary',
    cell: 'border-b-amber-400 from-zinc-900 to-amber-500/35',
    text: 'text-amber-300',
    glow: 'rgb(251 191 36 / 0.55)',
  },
  epic: {
    label: 'Epic',
    cell: 'border-b-rose-500 from-zinc-900 to-rose-500/35',
    text: 'text-rose-300',
    glow: 'rgb(244 63 94 / 0.5)',
  },
  rare: {
    label: 'Rare',
    cell: 'border-b-violet-500 from-zinc-900 to-violet-500/35',
    text: 'text-violet-300',
    glow: 'rgb(139 92 246 / 0.5)',
  },
  common: {
    label: 'Common',
    cell: 'border-b-sky-500 from-zinc-900 to-sky-500/30',
    text: 'text-sky-300',
    glow: 'rgb(14 165 233 / 0.4)',
  },
  mystery: {
    label: 'Mystery, not rated yet',
    cell: 'border-b-zinc-400 from-zinc-900 to-zinc-500/35',
    text: 'text-zinc-300',
    glow: 'rgb(161 161 170 / 0.4)',
  },
} satisfies Record<string, Tier>;

export interface GambaItem {
  id: string;
  /** Small line above the name */
  top: string;
  name: string;
  bottom: ReactNode;
  tier: Tier;
  /** Twice the weight is twice the chance */
  weight: number;
}

function fillReel(options: GambaItem[], first?: GambaItem, winner?: GambaItem): GambaItem[] {
  if (options.length === 0) return [];
  const reel = Array.from({ length: REEL_LENGTH }, () => pickWeighted(options)!);
  if (first) reel[START_CELL] = first;
  if (winner) reel[WINNING_CELL] = winner;
  return reel;
}

const reelOffset = (cell: number, nudge = 0) => -(cell * CELL_STEP + CELL_WIDTH / 2 + nudge);

function Bulbs({ fast }: { fast: boolean }) {
  return (
    <div aria-hidden="true" className="flex justify-between px-1">
      {Array.from({ length: 15 }, (_, i) => (
        <span
          key={i}
          className="gamba-bulb h-1.5 w-1.5 rounded-full bg-amber-300"
          style={{
            animationDelay: i % 2 === 0 ? '0s' : fast ? '-0.15s' : '-0.6s',
            animationDuration: fast ? '0.3s' : '1.2s',
          }}
        />
      ))}
    </div>
  );
}

function CoinBurst() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-20">
      {Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2;
        const reach = 110 + (i % 3) * 45;
        return (
          <span
            key={i}
            className="gamba-coin absolute left-1/2 top-1/2 text-lg"
            style={
              {
                '--x': `${Math.cos(angle) * reach}px`,
                '--y': `${Math.sin(angle) * reach * 0.7}px`,
                animationDelay: `${(i % 4) * 40}ms`,
              } as React.CSSProperties
            }
          >
            🪙
          </span>
        );
      })}
    </div>
  );
}

/** The spinning reel. Give it a new `key` to start over with other items. */
export function Gamba({
  title,
  items,
  hint,
  empty,
  filter,
  details,
  takeLabel,
  onTake,
  onClose,
}: {
  title: string;
  items: GambaItem[];
  /** Shown before the first spin */
  hint: string;
  /** Shown when there is nothing to spin */
  empty: string;
  /** Choices above the reel */
  filter?: (spinning: boolean) => ReactNode;
  /** Under the name of the winner */
  details: (won: GambaItem) => ReactNode;
  takeLabel: string;
  onTake: (won: GambaItem) => void;
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [reel, setReel] = useState<GambaItem[]>(() => fillReel(items));
  const [result, setResult] = useState<{ item: GambaItem; chance: number } | null>(null);
  const [spin, setSpin] = useState(0);
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === '1');

  const stripRef = useRef<HTMLDivElement>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const startSpin = () => {
    // Never land on the same thing twice in a row, unless that would leave nothing to chance
    const others = items.filter((s) => s.id !== result?.item.id);
    const pool = others.length > 1 ? others : items;
    const item = pickWeighted(pool);
    if (!item) return;
    const total = pool.reduce((sum, s) => sum + s.weight, 0);
    const showing = phase === 'won' ? result?.item : reel[START_CELL];
    setReel(fillReel(items, showing, item));
    setResult({ item, chance: item.weight / total });
    setPhase('spinning');
    setSpin((n) => n + 1);
  };

  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (spin === 0 || !strip) return undefined;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const nudge = (Math.random() - 0.5) * CELL_WIDTH * 0.7;
    const animation = strip.animate(
      [
        { transform: `translateX(${reelOffset(START_CELL)}px)` },
        { transform: `translateX(${reelOffset(WINNING_CELL, nudge)}px)` },
      ],
      {
        duration: reducedMotion ? 1 : SPIN_MS,
        easing: 'cubic-bezier(0.1, 0.75, 0.12, 1)',
        fill: 'forwards',
      },
    );

    let frame = 0;
    let lastCell = START_CELL;
    const tick = () => {
      const x = new DOMMatrixReadOnly(getComputedStyle(strip).transform).m41;
      const cell = Math.floor(-x / CELL_STEP);
      if (cell !== lastCell) {
        lastCell = cell;
        if (!mutedRef.current) playTick();
      }
      frame = requestAnimationFrame(tick);
    };
    if (!reducedMotion) frame = requestAnimationFrame(tick);

    animation.onfinish = () => {
      cancelAnimationFrame(frame);
      setPhase('won');
      if (!mutedRef.current) playWin();
    };
    return () => {
      cancelAnimationFrame(frame);
      animation.onfinish = null;
      animation.cancel();
    };
  }, [spin]);

  useEffect(() => {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  }, [muted]);

  useEscapeToClose(onClose);

  const spinning = phase === 'spinning';
  const won = phase === 'won' ? result : null;

  // Outside of the form or dialog it was opened from, so nothing there clips it
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative max-h-[95vh] w-full max-w-xl overflow-y-auto overflow-x-hidden rounded-3xl border-2 border-amber-400/70 bg-gradient-to-b from-rose-950 via-zinc-950 to-zinc-950 p-4 shadow-[0_0_60px_rgb(251_191_36/0.25)] sm:p-5"
      >
        <Bulbs fast={spinning} />

        <div className="my-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
            className="rounded-lg p-2 text-amber-200/80 hover:bg-white/10 hover:text-amber-100"
          >
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
          <h2 className="bg-gradient-to-b from-amber-100 to-amber-500 bg-clip-text text-center text-xl font-black uppercase tracking-wide text-transparent sm:text-2xl">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 text-amber-200/80 hover:bg-white/10 hover:text-amber-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {filter?.(spinning)}

        {items.length === 0 ? (
          <p className="py-16 text-center text-sm text-zinc-300">
            {empty}
          </p>
        ) : (
          <>
            <div className="relative mt-4">
              <div
                aria-hidden="true"
                className="relative h-32 overflow-hidden rounded-xl border border-amber-400/40 bg-black shadow-[inset_0_0_30px_rgb(0_0_0/0.9)]"
              >
                <div
                  ref={stripRef}
                  className="absolute left-1/2 top-2 flex w-max gap-2"
                  style={{ transform: `translateX(${reelOffset(START_CELL)}px)` }}
                >
                  {reel.map((s, i) => (
                    <div
                      key={i}
                      style={{ width: CELL_WIDTH }}
                      className={`flex h-28 flex-col items-center justify-center rounded-lg border border-b-4 border-zinc-800 bg-gradient-to-b px-2 text-center ${s.tier.cell} ${
                        won && i !== WINNING_CELL ? 'opacity-35' : ''
                      }`}
                    >
                      <span className="w-full truncate text-[10px] font-medium text-zinc-300">
                        {s.top}
                      </span>
                      <span className="mt-0.5 line-clamp-2 text-sm font-bold leading-tight text-white">
                        {s.name}
                      </span>
                      <span className={`mt-1.5 text-xs font-bold ${s.tier.text}`}>
                        {s.bottom}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-black to-transparent" />
                <div className="absolute inset-y-0 right-0 w-14 bg-gradient-to-l from-black to-transparent" />
              </div>
              <div
                aria-hidden="true"
                className="absolute -inset-y-1.5 left-1/2 z-10 w-0.5 -translate-x-1/2 bg-amber-300 shadow-[0_0_10px_2px_rgb(251_191_36/0.7)]"
              />
              {won && <CoinBurst key={spin} />}
            </div>

            <div
              aria-live="polite"
              className="flex min-h-40 flex-col items-center justify-center py-4 text-center"
            >
              {won ? (
                <div className="gamba-win">
                  <div className={`text-xs font-black uppercase tracking-widest ${won.item.tier.text}`}>
                    {won.item.tier.label}
                  </div>
                  <div
                    className="mt-1 text-3xl font-black text-white"
                    style={{ textShadow: `0 0 28px ${won.item.tier.glow}` }}
                  >
                    {won.item.name}
                  </div>
                  <div className="mt-1 text-sm text-zinc-300">
                    {won.item.top}
                    {` · ${Math.max(1, Math.round(won.chance * 100))}% chance`}
                  </div>
                  {details(won.item)}
                </div>
              ) : (
                <p className="text-sm text-zinc-300">
                  {spinning ? 'Good luck...' : hint}
                </p>
              )}
            </div>
          </>
        )}

        <div className="flex gap-2">
          {won && (
            <button
              type="button"
              onClick={() => onTake(won.item)}
              className="flex-1 rounded-2xl border-2 border-amber-400/50 px-3 py-3 text-sm font-bold text-amber-100 hover:bg-white/10"
            >
              {takeLabel}
            </button>
          )}
          <button
            type="button"
            disabled={spinning || items.length === 0}
            onClick={startSpin}
            className="flex-1 rounded-2xl border-b-4 border-amber-700 bg-gradient-to-b from-amber-300 to-amber-500 px-3 py-3 text-lg font-black uppercase tracking-wide text-zinc-950 transition hover:brightness-110 active:translate-y-0.5 active:border-b-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {spinning ? 'Spinning' : won ? 'Spin again' : 'Spin'}
          </button>
        </div>

        <div className="mt-4">
          <Bulbs fast={spinning} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
