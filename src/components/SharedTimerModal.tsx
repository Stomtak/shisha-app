import { useEffect, useState } from 'react';
import { withFeature } from '../lib/features';
import { useFeatures } from '../store/useFeatures';
import { decodeTimerLink } from '../lib/timerChain';
import { useShishaStore } from '../store/useShishaStore';
import type { TimerPreset } from '../types/shisha';
import { Modal } from './Modal';
import { StepTreePreview } from './TimersView';

type Shared =
  | { state: 'offer'; preset: Pick<TimerPreset, 'name' | 'steps'> }
  | { state: 'saved'; name: string }
  | { state: 'broken' };

function readHash(): Shared | null {
  if (!window.location.hash.startsWith('#timer=')) return null;
  const preset = decodeTimerLink(window.location.hash);
  return preset ? { state: 'offer', preset } : { state: 'broken' };
}

function clearHash() {
  if (window.location.hash.startsWith('#timer=')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
}

/** Opens by itself when the address holds a shared timer. */
export function SharedTimerModal() {
  const { data, upsertTimerPreset, updateSettings } = useShishaStore();
  const timersOn = useFeatures().timers;
  const [shared, setShared] = useState<Shared | null>(readHash);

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

  if (shared.state !== 'offer') {
    return (
      <Modal
        title={shared.state === 'saved' ? 'Timer saved' : 'This timer link does not work'}
        size="sm"
        onClose={close}
        footer={
          <button
            type="button"
            onClick={close}
            className="w-full rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500"
          >
            OK
          </button>
        }
      >
        <p className="text-sm break-words text-zinc-300">
          {shared.state === 'saved'
            ? `You can start “${shared.name}” in Timers.`
            : 'Part of the link may be missing. Ask for it again.'}
        </p>
      </Modal>
    );
  }

  const { preset } = shared;
  return (
    <Modal
      title="Someone shared a timer with you"
      onClose={close}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={close}
            className="rounded-xl border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
          >
            No thanks
          </button>
          <button
            type="button"
            onClick={() => {
              upsertTimerPreset(preset);
              // Saving one is asking for timers, otherwise it would be nowhere to be found
              if (!timersOn) updateSettings(withFeature(data.settings, 'timers', 'on'));
              clearHash();
              setShared({ state: 'saved', name: preset.name });
            }}
            className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500"
          >
            Save
          </button>
        </div>
      }
    >
      <h3 className="mb-3 text-sm font-semibold break-words text-zinc-100">{preset.name}</h3>
      <StepTreePreview steps={preset.steps} />
    </Modal>
  );
}
