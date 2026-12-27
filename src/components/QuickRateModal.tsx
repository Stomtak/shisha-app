import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Leaf, SkipForward, Undo2 } from 'lucide-react';
import { ratingFromDrag, waitingForRating } from '../lib/insights';
import { ratingStep } from '../lib/rating';
import { useShishaStore } from '../store/useShishaStore';
import type { Tobacco } from '../types/shisha';
import { Modal } from './Modal';
import { RatingSlider, RatingText } from './Rating';
import { useTobaccoPhoto } from './TobaccoPhoto';

/** Less than this is an accidental touch */
const ARM_PX = 30;
const SKIP_PX = 80;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Photo of the tobacco, or a leaf when there is none. */
export function TobaccoPicture({ tobaccoId, className }: { tobaccoId: string; className: string }) {
  const photo = useTobaccoPhoto(tobaccoId);
  return photo ? (
    <img src={photo} alt="" draggable={false} className={`object-cover ${className}`} />
  ) : (
    <span className={`flex items-center justify-center bg-zinc-800/60 ${className}`}>
      <Leaf aria-hidden="true" className="h-10 w-10 text-zinc-600" />
    </span>
  );
}

interface Drag {
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  /** Half the way a card can go, in px */
  reach: number;
  /** Moved far enough to count */
  armed: boolean;
}

function RateCard({
  tobacco,
  onRate,
  onSkip,
}: {
  tobacco: Tobacco;
  onRate: (rating: number) => void;
  onSkip: () => void;
}) {
  const { ratingScale } = useShishaStore().data.settings;
  const cardRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  useLayoutEffect(() => {
    if (reducedMotion()) return;
    cardRef.current?.animate(
      [{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }],
      { duration: 180, easing: 'ease-out' },
    );
  }, []);

  const moved = (d: Drag, e: React.PointerEvent): Drag => {
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    return { ...d, dx, dy, armed: d.armed || Math.abs(dx) >= ARM_PX };
  };
  const skips = (d: Drag) => -d.dy >= SKIP_PX && -d.dy > Math.abs(d.dx);
  const ratingOf = (d: Drag) => ratingFromDrag(d.dx, d.reach, ratingStep(ratingScale));

  const release = (e: React.PointerEvent) => {
    if (!drag) return;
    const end = moved(drag, e);
    setDrag(null);
    if (skips(end)) onSkip();
    else if (end.armed) onRate(ratingOf(end));
  };

  const skipping = drag !== null && skips(drag);
  const rating = drag?.armed && !skipping ? ratingOf(drag) : null;

  return (
    <div className="relative">
      <div
        ref={cardRef}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const reach = Math.max(90, e.currentTarget.offsetWidth * 0.4);
          setDrag({ startX: e.clientX, startY: e.clientY, dx: 0, dy: 0, reach, armed: false });
        }}
        onPointerMove={(e) => e.isPrimary && setDrag((d) => d && moved(d, e))}
        onPointerUp={release}
        onPointerCancel={() => setDrag(null)}
        style={{
          transform: drag
            ? `translate(${drag.dx}px, ${Math.min(0, drag.dy)}px) rotate(${reducedMotion() ? 0 : drag.dx / 25}deg)`
            : undefined,
        }}
        className={`relative cursor-grab touch-none select-none overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-950 shadow-xl active:cursor-grabbing ${
          drag ? '' : 'transition-transform duration-200 motion-reduce:transition-none'
        }`}
      >
        <TobaccoPicture tobaccoId={tobacco.id} className="h-44 w-full" />
        <div className="p-4 text-center">
          <div className="text-sm text-zinc-400">
            {tobacco.brand}
            {tobacco.line && ` · ${tobacco.line}`}
          </div>
          <div className="mt-0.5 break-words text-xl font-bold text-zinc-100">{tobacco.flavor}</div>
        </div>
      </div>
      {(rating !== null || skipping) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 flex h-44 items-center justify-center"
        >
          <span className="rounded-2xl bg-zinc-950/90 px-5 py-2 text-5xl font-bold tabular-nums text-rose-400">
            {rating !== null ? <RatingText rating={rating} /> : <span className="text-zinc-200">Skip</span>}
          </span>
        </div>
      )}
    </div>
  );
}

interface Step {
  position: number;
  tobacco: Tobacco;
  /** null = skipped */
  rating: number | null;
}

export function QuickRateModal({ onClose }: { onClose: () => void }) {
  const { data, patchTobacco } = useShishaStore();
  const { ratingScale } = data.settings;
  const waiting = useMemo(
    () => new Map(waitingForRating(data.tobaccos).map((t) => [t.id, t])),
    [data.tobaccos],
  );
  const [queue, setQueue] = useState(() => [...waiting.keys()]);
  const [position, setPosition] = useState(0);
  const [steps, setSteps] = useState<Step[]>([]);
  const [slider, setSlider] = useState(0);

  // A sync may have rated or removed some in the meantime
  let index = position;
  while (index < queue.length && !waiting.has(queue[index])) index += 1;
  const current = waiting.get(queue[index]);

  const last = steps.at(-1);
  const ratedCount = steps.filter((s) => s.rating !== null).length;
  const skipped = queue.filter((id) => waiting.has(id));

  const goOn = (tobacco: Tobacco, rating: number | null) => {
    if (rating !== null) patchTobacco(tobacco.id, { rating });
    setSteps((all) => [...all, { position: index, tobacco, rating }]);
    setPosition(index + 1);
    setSlider(0);
  };

  const undo = () => {
    if (!last) return;
    if (last.rating !== null) {
      patchTobacco(last.tobacco.id, { rating: 0, ratingHistory: last.tobacco.ratingHistory });
    }
    setSteps((all) => all.slice(0, -1));
    setPosition(last.position);
    setSlider(0);
  };

  const lastLine = (
    <div className="flex min-h-9 items-center justify-between gap-3 text-xs text-zinc-400">
      <span aria-live="polite" className="flex min-w-0 gap-1">
        {last && (
          <>
            <span className="truncate">{last.tobacco.flavor}:</span>
            <span className="shrink-0 font-semibold text-zinc-200">
              {last.rating === null ? 'skipped' : <RatingText rating={last.rating} />}
            </span>
          </>
        )}
      </span>
      {last && (
        <button
          type="button"
          onClick={undo}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-2 font-medium text-zinc-200 hover:bg-zinc-800"
        >
          <Undo2 className="h-3.5 w-3.5" /> Undo
        </button>
      )}
    </div>
  );

  return (
    <Modal
      title="Quick rating"
      subtitle={current ? `${index + 1} of ${queue.length}` : undefined}
      size="sm"
      onClose={onClose}
    >
      {current ? (
        <div className="space-y-3 overflow-x-clip">
          <RateCard
            key={current.id}
            tobacco={current}
            onRate={(rating) => goOn(current, rating)}
            onSkip={() => goOn(current, null)}
          />
          <div>
            <div aria-hidden="true" className="flex justify-between text-xs tabular-nums text-zinc-400">
              <span>
                ← <RatingText rating={ratingStep(ratingScale)} />
              </span>
              <RatingText rating={5} />
              <span>
                <RatingText rating={10} /> →
              </span>
            </div>
            <p className="mt-1 text-center text-xs text-zinc-400">
              Drag the card left or right and let go. Swipe up to skip.
            </p>
          </div>
          <RatingSlider label="Or use the slider" value={slider} onChange={setSlider} />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => goOn(current, null)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
            >
              <SkipForward className="h-4 w-4" /> Skip
            </button>
            <button
              type="button"
              disabled={slider <= 0}
              onClick={() => goOn(current, slider)}
              className="flex-1 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Save
            </button>
          </div>
          {lastLine}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="py-6 text-center">
            <p className="text-lg font-semibold text-zinc-100">
              {steps.length === 0 ? 'Nothing to rate' : skipped.length > 0 ? 'End of the list' : 'All done'}
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              {steps.length === 0
                ? 'Every tobacco in your diary has a rating.'
                : `${ratedCount} rated${skipped.length > 0 ? `, ${skipped.length} skipped` : ''}`}
            </p>
          </div>
          <div className="flex gap-2">
            {skipped.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setQueue(skipped);
                  setPosition(0);
                  setSteps([]);
                }}
                className="flex-1 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
              >
                Rate skipped
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-rose-500"
            >
              Close
            </button>
          </div>
          {lastLine}
        </div>
      )}
    </Modal>
  );
}
