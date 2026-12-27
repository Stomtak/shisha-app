import { useId, useState } from 'react';
import { MAX_SESSION_MINUTES, packedSessions, runningSessions } from '../lib/runningSession';
import { useShishaStore } from '../store/useShishaStore';
import { useTimers } from '../store/useTimerStore';
import { Modal } from './Modal';
import { RatingSlider } from './Rating';

const FIELD =
  'w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none';
const LABEL = 'mb-1 block text-xs font-medium text-zinc-400';

/** Asks for the rating right after a session ended. The session is already saved without it. */
export function EndSessionModal({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const formId = useId();
  const { data, patchSession } = useShishaStore();
  const { timers, stopAll } = useTimers();
  const session = data.sessions.find((s) => s.id === sessionId && !s.deleted);
  const [rating, setRating] = useState(session?.rating ?? 0);
  const [minutes, setMinutes] = useState(String(session?.minutes ?? ''));
  const [sets, setSets] = useState(String(session?.coalSets ?? 1));
  const [notes, setNotes] = useState(session?.notes ?? '');
  // Another bowl may still need them
  const [stopTimers, setStopTimers] = useState(
    () => runningSessions(data.sessions).length + packedSessions(data.sessions).length === 0,
  );
  if (!session) return null;

  return (
    <Modal
      title="How was it?"
      subtitle={session.title}
      size="sm"
      onClose={onClose}
      footer={
        <div className="flex justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              patchSession(session.id, { running: true, minutes: undefined });
              onClose();
            }}
            className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Keep smoking
          </button>
          <button
            type="submit"
            form={formId}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500"
          >
            {rating > 0 ? 'Save rating' : 'Save without rating'}
          </button>
        </div>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          patchSession(session.id, {
            rating,
            minutes: Number(minutes) || undefined,
            coalSets: Number(sets) || undefined,
            notes: notes.trim(),
          });
          if (stopTimers && timers.length > 0) stopAll();
          onClose();
        }}
        className="space-y-4"
      >
        <RatingSlider label="Your rating" value={rating} onChange={setRating} />
        <div className="grid grid-cols-2 gap-3">
          <label className="block min-w-0">
            <span className={LABEL}>Length in minutes</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_SESSION_MINUTES}
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
              className={FIELD}
            />
          </label>
          <label className="block min-w-0">
            <span className={LABEL}>Sets of coals</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={50}
              value={sets}
              onChange={(e) => setSets(e.target.value)}
              className={FIELD}
            />
          </label>
        </div>
        <label className="block">
          <span className={LABEL}>Notes</span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Heat, taste, what to change next time..."
            className={FIELD}
          />
        </label>
        {timers.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={stopTimers}
              onChange={(e) => setStopTimers(e.target.checked)}
              className="h-4 w-4 accent-rose-500"
            />
            Stop the {timers.length === 1 ? 'running timer' : `${timers.length} running timers`} too
          </label>
        )}
      </form>
    </Modal>
  );
}
