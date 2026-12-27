import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import { useFeatures } from '../store/useFeatures';
import { pickWeighted, smokeSuggestions, type Suggestion } from '../lib/insights';
import { playTick, playWin } from '../lib/spinSounds';
import { useShishaStore } from '../store/useShishaStore';
import { useEscapeToClose } from './Modal';
import { SessionModal } from './SessionModal';
import { RatingText } from './Rating';

type Kind = 'any' | 'mix' | 'tobacco';
type Phase = 'idle' | 'spinning' | 'won';

const KINDS: Array<{ id: Kind; label: string }> = [
  { id: 'any', label: 'Anything' },
  { id: 'mix', label: 'Mixes' },
  { id: 'tobacco', label: 'Tobaccos' },
];

const MUTE_KEY = 'shisha-spin-muted';
const CELL_WIDTH = 112;
const CELL_STEP = CELL_WIDTH + 8; // width + gap
const START_CELL = 2;
const WINNING_CELL = 38;
const REEL_LENGTH = WINNING_CELL + 5;
const SPIN_MS = 4600;

interface Tier {
  label: string;
  cell: string;
  text: string;
  glow: string;
}

const TIERS = {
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

const ratingOf = (s: Suggestion) => s.mix?.rating ?? s.tobacco?.rating ?? 0;
const nameOf = (s: Suggestion) => s.mix?.name ?? s.tobacco?.flavor ?? '';
const makerOf = (s: Suggestion) => (s.mix ? 'Mix' : (s.tobacco?.brand ?? ''));
const idOf = (s?: Suggestion) => s?.mix?.id ?? s?.tobacco?.id;

function tierOf(s: Suggestion): Tier {
  const rating = ratingOf(s);
  if (rating <= 0) return TIERS.mystery;
  if (rating >= 9) return TIERS.legendary;
  if (rating >= 8) return TIERS.epic;
  if (rating >= 7) return TIERS.rare;
  return TIERS.common;
}

/** The star scale already comes with its own star. */
function Score({ rating }: { rating: number }) {
  const { ratingScale } = useShishaStore().data.settings;
  return (
    <>
      {ratingScale !== 'stars' && '★ '}
      <RatingText rating={rating} />
    </>
  );
}

function fillReel(options: Suggestion[], first?: Suggestion, winner?: Suggestion): Suggestion[] {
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

export function SuggestModal({
  onPick,
  onClose,
}: {
  /** Takes the winner instead of opening a new session with it */
  onPick?: (pick: Suggestion) => void;
  onClose: () => void;
}) {
  const { data } = useShishaStore();
  const on = useFeatures();
  const all = useMemo(() => smokeSuggestions(data), [data]);
  const [kind, setKind] = useState<Kind>('any');
  const [phase, setPhase] = useState<Phase>('idle');
  const [reel, setReel] = useState<Suggestion[]>(() => fillReel(all));
  const [result, setResult] = useState<{ pick: Suggestion; chance: number } | null>(null);
  const [spin, setSpin] = useState(0);
  const [logging, setLogging] = useState(false);
  const [muted, setMuted] = useState(() => localStorage.getItem(MUTE_KEY) === '1');

  const stripRef = useRef<HTMLDivElement>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const optionsFor = (k: Kind) => (k === 'any' ? all : all.filter((s) => s.kind === k));
  const options = optionsFor(kind);

  const startSpin = () => {
    // Never land on the same thing twice in a row when there is a choice
    const others = options.filter((s) => idOf(s) !== idOf(result?.pick));
    const pool = others.length > 0 ? others : options;
    const pick = pickWeighted(pool);
    if (!pick) return;
    const total = pool.reduce((sum, s) => sum + s.weight, 0);
    const showing = phase === 'won' ? result?.pick : reel[START_CELL];
    setReel(fillReel(options, showing, pick));
    setResult({ pick, chance: pick.weight / total });
    setPhase('spinning');
    setSpin((n) => n + 1);
  };

  const changeKind = (next: Kind) => {
    setKind(next);
    setPhase('idle');
    setResult(null);
    setSpin(0);
    setReel(fillReel(optionsFor(next)));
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

  // The session form handles Escape itself
  useEscapeToClose(() => {
    if (!logging) onClose();
  });

  const spinning = phase === 'spinning';
  const won = phase === 'won' ? result : null;
  const tier = won ? tierOf(won.pick) : null;
  const detail = won?.pick.mix
    ? won.pick.mix.ingredients.map((i) => `${i.flavor} ${i.percentage}%`).join(' · ')
    : won?.pick.tobacco?.notes;

  if (logging && won) {
    return <SessionModal mix={won.pick.mix} tobacco={won.pick.tobacco} onClose={onClose} />;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="What should I smoke?"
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
            What should I smoke?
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

        <div
          className={`${on.mixes ? 'flex' : 'hidden'} rounded-xl border border-amber-400/25 bg-black/50 p-0.5 text-xs`}
        >
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              disabled={spinning}
              onClick={() => changeKind(k.id)}
              className={`flex-1 rounded-lg px-2.5 py-2 font-semibold transition disabled:cursor-not-allowed ${
                kind === k.id
                  ? 'bg-amber-400 text-zinc-950'
                  : 'text-zinc-300 hover:text-white disabled:opacity-50'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        {options.length === 0 ? (
          <p className="py-16 text-center text-sm text-zinc-300">
            Nothing in your stash fits. Mark some tobaccos as in stash first.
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
                      className={`flex h-28 flex-col items-center justify-center rounded-lg border border-b-4 border-zinc-800 bg-gradient-to-b px-2 text-center ${tierOf(s).cell} ${
                        won && i !== WINNING_CELL ? 'opacity-35' : ''
                      }`}
                    >
                      <span className="w-full truncate text-[10px] font-medium text-zinc-300">
                        {makerOf(s)}
                      </span>
                      <span className="mt-0.5 line-clamp-2 text-sm font-bold leading-tight text-white">
                        {nameOf(s)}
                      </span>
                      <span className={`mt-1.5 text-xs font-bold ${tierOf(s).text}`}>
                        {ratingOf(s) > 0 ? <Score rating={ratingOf(s)} /> : '???'}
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
              {won && tier ? (
                <div className="gamba-win">
                  <div className={`text-xs font-black uppercase tracking-widest ${tier.text}`}>
                    {tier.label}
                  </div>
                  <div
                    className="mt-1 text-3xl font-black text-white"
                    style={{ textShadow: `0 0 28px ${tier.glow}` }}
                  >
                    {nameOf(won.pick)}
                  </div>
                  <div className="mt-1 text-sm text-zinc-300">
                    {makerOf(won.pick)}
                    {ratingOf(won.pick) > 0 && (
                      <>
                        {' · '}
                        <Score rating={ratingOf(won.pick)} />
                      </>
                    )}
                    {` · ${Math.max(1, Math.round(won.chance * 100))}% chance`}
                  </div>
                  {detail && (
                    <p className="mx-auto mt-2 line-clamp-3 max-w-sm text-sm text-zinc-400">
                      {detail}
                    </p>
                  )}
                </div>
              ) : (
                <p className="text-sm text-zinc-300">
                  {spinning ? 'Good luck...' : 'Higher ratings have better odds.'}
                </p>
              )}
            </div>
          </>
        )}

        <div className="flex gap-2">
          {won && (
            <button
              type="button"
              onClick={() => (onPick ? onPick(won.pick) : on.sessions ? setLogging(true) : onClose())}
              className="flex-1 rounded-2xl border-2 border-amber-400/50 px-3 py-3 text-sm font-bold text-amber-100 hover:bg-white/10"
            >
              Smoke this
            </button>
          )}
          <button
            type="button"
            disabled={spinning || options.length === 0}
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
    </div>
  );
}
