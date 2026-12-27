import { useEffect, useState } from 'react';
import { withFeature } from '../lib/features';
import { formatLength } from '../lib/runningSession';
import { decodeSessionLink, type SharedSession } from '../lib/sessionLink';
import { pickOfNew } from '../lib/sessions';
import { findMatchingTobacco } from '../lib/stash';
import { offerUndo, onceOnly } from '../lib/undo';
import { useFeatures } from '../store/useFeatures';
import { useAddToDiary } from '../store/useLogBowl';
import { useShishaStore } from '../store/useShishaStore';
import { MixSwatch } from './MixDonut';
import { Modal } from './Modal';
import { RatingSlider } from './Rating';

const PREFIX = '#session=';

function clearHash() {
  if (window.location.hash.startsWith(PREFIX)) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

const readHash = () =>
  window.location.hash.startsWith(PREFIX) ? (decodeSessionLink(window.location.hash) ?? 'broken') : null;

/** Opens by itself when the address holds a session that someone shared. */
export function SharedSessionModal() {
  const [shared, setShared] = useState<SharedSession | 'broken' | null>(readHash);

  useEffect(() => {
    const onHashChange = () => {
      const next = readHash();
      if (next) setShared(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  if (!shared) return null;
  const close = () => {
    clearHash();
    setShared(null);
  };
  if (shared === 'broken') {
    return (
      <Modal title="This session link does not work" size="sm" onClose={close}>
        <p className="text-sm text-zinc-300">Part of the link may be missing. Ask for it again.</p>
      </Modal>
    );
  }
  return <Offer key={shared.id} shared={shared} onClose={close} />;
}

function Offer({ shared, onClose }: { shared: SharedSession; onClose: () => void }) {
  const { data, upsertSession, deleteSession, updateSettings } = useShishaStore();
  const addToDiary = useAddToDiary();
  const sessionsOn = useFeatures().sessions;
  const single = shared.items.length === 1;
  const [rating, setRating] = useState(0);
  /** A mix would bring several tobaccos to rate, so that is up to the user */
  const [withTobaccos, setWithTobaccos] = useState(single);
  const [already] = useState(() => data.sessions.some((s) => s.id === shared.id && !s.deleted));
  const over = !shared.running && !shared.packed;

  const save = () =>
    onceOnly(() => {
      const undo: Array<() => void> = [];
      const items = shared.items.map((item) => {
        const own = findMatchingTobacco({ ...item, percentage: 0 }, data.tobaccos);
        if (own && !own.wishlist) return { ...item, tobaccoId: own.id };
        if (!withTobaccos) return { ...item, tobaccoId: own?.id };
        const added = addToDiary(own ? `tobacco:${own.id}` : pickOfNew(item));
        if (added.undo) undo.push(added.undo);
        return { ...item, tobaccoId: own?.id ?? added.id };
      });
      // Someone else's bowl never takes grams out of this stash
      upsertSession({ ...shared, items, rating, notes: '' }, false);
      undo.unshift(() => deleteSession(shared.id));
      // Adding one is asking for sessions, otherwise it would be nowhere to be found
      if (!sessionsOn) updateSettings(withFeature(data.settings, 'sessions', 'on'));
      offerUndo('Session added to your diary', () => undo.forEach((run) => run()));
      onClose();
    });

  const details = [
    shared.bowl,
    shared.pack,
    shared.coals && `coals ${shared.coals}`,
    shared.minutes && formatLength(shared.minutes),
  ].filter(Boolean);

  return (
    <Modal
      title={already ? 'You already have this session' : 'Add this session?'}
      subtitle={shared.packedBy && `Packed by ${shared.packedBy}`}
      size="sm"
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
          >
            {already ? 'Close' : 'No thanks'}
          </button>
          {!already && (
            <button
              type="button"
              onClick={save}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500"
            >
              Add to my diary
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <h3 className="break-words text-base font-semibold text-zinc-100">{shared.title}</h3>
          <p className="text-xs text-zinc-400">
            {new Date(shared.smokedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            {shared.running && ', smoking now'}
            {shared.packed && ', packed and waiting'}
          </p>
          {details.length > 0 && <p className="mt-0.5 break-words text-xs text-zinc-400">{details.join(' · ')}</p>}
        </div>
        <ul className="space-y-1.5">
          {shared.items.map((item, i) => (
            <li key={i} className="flex items-center justify-between gap-2 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <MixSwatch index={i} />
                <span className="truncate text-zinc-200">
                  <span className="text-zinc-400">{item.brand}</span> {item.flavor}
                </span>
              </span>
              <span className="shrink-0 tabular-nums text-zinc-300">{item.grams}g</span>
            </li>
          ))}
        </ul>
        {!already && (
          <>
            {over ? (
              <RatingSlider label="Your rating (you can add it later)" value={rating} onChange={setRating} />
            ) : (
              <p className="text-sm text-zinc-300">
                {shared.running ? 'The time counts from when it started. ' : ''}You end and rate it yourself. Coal
                timers are not shared.
              </p>
            )}
            <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
              <input
                type="checkbox"
                checked={withTobaccos}
                onChange={(e) => setWithTobaccos(e.target.checked)}
                className="h-4 w-4 shrink-0 accent-rose-500"
              />
              {single ? 'Add the tobacco to my diary too' : 'Add the tobaccos to my diary too'}
            </label>
          </>
        )}
      </div>
    </Modal>
  );
}
