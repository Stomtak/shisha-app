import { useId, useRef, useState } from 'react';
import { useFeatures } from '../store/useFeatures';
import { useAddToDiary } from '../store/useLogBowl';
import { MAX_SESSION_MINUTES } from '../lib/runningSession';
import { countNames } from '../lib/stats';
import { nameOfPick } from '../lib/smokeSearch';
import { itemsOfPick, newPick, rescaleItems, sessionGrams, tookFromStash } from '../lib/sessions';
import { offerUndo } from '../lib/undo';
import { useShishaStore } from '../store/useShishaStore';
import { useTimers } from '../store/useTimerStore';
import type { BowlSetupValue, Mix, SessionItem, SmokeSession, Tobacco } from '../types/shisha';
import { BowlSetup, bowlSize, useBowlDefaults } from './BowlSetup';
import { SmokeSelect } from './SmokeSelect';
import { Modal } from './Modal';
import { RatingSlider } from './Rating';
import { withoutEmpty } from './RoutinePack';

const FIELD =
  'w-full min-w-0 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none';
const LABEL = 'mb-1 block text-xs font-medium text-zinc-400';

function toLocalInput(iso: string): string {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function SessionModal({
  session,
  again,
  mix,
  tobacco,
  pick,
  setup,
  onSaved,
  onClose,
}: {
  /** Existing session to edit */
  session?: SmokeSession;
  /** Existing session to repeat as a new one */
  again?: SmokeSession;
  mix?: Mix;
  tobacco?: Tobacco;
  /** Any of these as 'mix:<id>', 'tobacco:<id>' or 'new:...' */
  pick?: string;
  /** Bowl and packing already chosen, e.g. in a routine */
  setup?: BowlSetupValue;
  onSaved?: () => void;
  onClose: () => void;
}) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const { data, upsertSession, deleteSession, updateSettings } = useShishaStore();
  const addToDiary = useAddToDiary();
  const { startFromPreset, stopRun } = useTimers();
  const { settings } = data;
  const gramsMode = settings.stashMode === 'grams';
  const from = session ?? again;

  const mixes = data.mixes.filter((m) => !m.deleted);
  /** Who packed before, most often first */
  const packers = countNames(data.sessions.map((s) => (s.deleted ? undefined : s.packedBy)), 20).map((c) => c.name);
  const timersOn = useFeatures().timers;
  const presets = timersOn ? data.timerPresets.filter((p) => !p.deleted) : [];

  /** 'mix:<id>', 'tobacco:<id>', 'new:...', or 'keep' for what the given session already holds */
  const [choice, setChoice] = useState(
    from ? 'keep' : mix ? `mix:${mix.id}` : tobacco ? `tobacco:${tobacco.id}` : (pick ?? ''),
  );
  const firstMix = mix ?? mixes.find((m) => `mix:${m.id}` === pick);
  const defaultsFor = useBowlDefaults();
  const [bowlSetup, setBowlSetup] = useState<BowlSetupValue>(() =>
    from
      ? {
          bowl: from.bowl ?? '',
          pack: from.pack ?? '',
          packing: from.packing,
          gramsText: String(sessionGrams(from)),
        }
      : (setup ?? defaultsFor(firstMix)),
  );
  const [smokedAt, setSmokedAt] = useState(() =>
    toLocalInput(session?.smokedAt ?? new Date().toISOString()),
  );
  const [firstSmokedAt] = useState(smokedAt);
  /** A new session starts now, unless it is written down afterwards */
  const [over, setOver] = useState(false);
  const [minutes, setMinutes] = useState(String(session?.minutes ?? ''));
  const [coalSets, setCoalSets] = useState(String(session?.coalSets ?? ''));
  /** The end is still to come, so there is nothing to rate or to measure yet */
  const goingOn = session ? session.running === true || session.packed === true : !over;
  const [rating, setRating] = useState(session?.rating ?? 0);
  const [coals, setCoals] = useState(from?.coals ?? firstMix?.coals ?? '');
  const [company, setCompany] = useState(session?.company ?? '');
  const [packedBy, setPackedBy] = useState(session?.packedBy ?? '');
  const [notes, setNotes] = useState(session?.notes ?? '');
  const [timerId, setTimerId] = useState(() =>
    session || !presets.some((p) => p.id === settings.sessionTimerId) ? '' : settings.sessionTimerId,
  );
  /** null until the user decides: on in grams mode, unless someone else packed it */
  const [deductChoice, setDeductChoice] = useState<boolean | null>(
    session ? tookFromStash(session) : null,
  );
  const deduct = gramsMode
    ? (deductChoice ?? !packedBy.trim())
    : session !== undefined && tookFromStash(session); // checkmarks: leave it as it was

  const size = bowlSize(bowlSetup.gramsText);
  const chosenMix = mixes.find((m) => `mix:${m.id}` === choice);
  const keeps = from !== undefined && choice === 'keep';
  const items = keeps ? rescaleItems(from.items, size) : itemsOfPick(choice, data, size);
  const title = keeps
    ? from.title
    : nameOfPick(choice, data);
  const added = keeps ? undefined : newPick(choice);

  /** In the stash right now, plus what this session already took */
  const available = (item: SessionItem) =>
    (data.tobaccos.find((t) => t.id === item.tobaccoId && !t.deleted)?.grams ?? 0) +
    (session?.items ?? [])
      .filter((i) => i.tobaccoId === item.tobaccoId)
      .reduce((sum, i) => sum + (i.deductedGrams ?? 0), 0);

  const pickWhat = (next: string) => {
    setChoice(next);
    const picked = mixes.find((m) => `mix:${m.id}` === next);
    if (!picked) return;
    setBowlSetup((now) => ({ ...now, ...withoutEmpty(defaultsFor(picked)) }));
    if (picked.coals) setCoals(picked.coals);
  };

  const save = (later: boolean) => {
    if (items.length === 0 || size <= 0 || !smokedAt) return;
    const diary = keeps ? {} : addToDiary(choice);
    if (diary.id) items[0].tobaccoId = diary.id;
    const savedId = upsertSession(
      {
        id: session?.id,
        // The field has no seconds, so an untouched one means exactly now or what it was
        smokedAt:
          smokedAt === firstSmokedAt
            ? (session?.smokedAt ?? new Date().toISOString())
            : new Date(smokedAt).toISOString(),
        title,
        packedBy: packedBy.trim() || undefined,
        mixId: keeps ? from.mixId : chosenMix?.id,
        items,
        bowl: bowlSetup.bowl.trim() || undefined,
        pack: bowlSetup.pack.trim() || undefined,
        packing: items.length > 1 ? bowlSetup.packing : undefined,
        coals: coals.trim() || undefined,
        company: company.trim() || undefined,
        rating: goingOn ? (session?.rating ?? 0) : rating,
        running: (session ? session.running : goingOn && !later) || undefined,
        packed: (session ? session.packed : later) || undefined,
        minutes: goingOn ? undefined : Number(minutes) || undefined,
        coalSets: goingOn ? (session?.coalSets ?? 1) : Number(coalSets) || undefined,
        notes: notes.trim(),
      },
      deduct,
    );
    if (!session) {
      const sessionTimerId = timersOn ? timerId : settings.sessionTimerId;
      if (sessionTimerId !== settings.sessionTimerId || size !== settings.lastBowlGrams) {
        updateSettings({ sessionTimerId, lastBowlGrams: size });
      }
      const preset = later ? undefined : presets.find((p) => p.id === timerId);
      const run = preset && startFromPreset(preset);
      const done = later ? 'Bowl saved for later' : over ? 'Session logged' : 'Session started';
      offerUndo(preset ? `${done}, timer started` : done, () => {
        deleteSession(savedId);
        diary.undo?.();
        if (run) stopRun(run);
      });
    }
    onSaved?.();
    onClose();
  };

  return (
    <Modal
      title={session ? 'Edit session' : 'New session'}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </button>
          {!session && !over && (
            <button
              type="button" // not a submit button, or Enter in a field would press it
              onClick={() => {
                if (formRef.current?.reportValidity()) save(true);
              }}
              className="rounded-lg border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800"
            >
              Start later
            </button>
          )}
          <button
            type="submit"
            form={formId}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500"
          >
            {session ? 'Save session' : over ? 'Log session' : 'Start session'}
          </button>
        </div>
      }
    >
      <form
        ref={formRef}
        id={formId}
        onSubmit={(e) => {
          e.preventDefault();
          save(false);
        }}
        className="space-y-4"
      >
        <SmokeSelect value={choice} onChange={pickWhat} keep={from?.title} />
        <BowlSetup
          items={items}
          value={bowlSetup}
          onChange={(patch) => setBowlSetup((now) => ({ ...now, ...patch }))}
          noteFor={(item) =>
            added ? (
              added.brand && (
                <span className="block text-xs text-zinc-400">New, it will be added to your diary</span>
              )
            ) : deduct &&
            available(item) < item.grams ? (
              <span className="block text-xs text-amber-300">
                Only {available(item)}g in your stash
              </span>
            ) : null
          }
        >
          {gramsMode ? (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                <input
                  type="checkbox"
                  checked={deduct}
                  onChange={(e) => setDeductChoice(e.target.checked)}
                  className="h-4 w-4 accent-rose-500"
                />
                Take these grams out of my stash
              </label>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <span className="min-w-0 flex-1">
                  Your stash only has checkmarks, so nothing is subtracted.
                </span>
                <button
                  type="button"
                  onClick={() => updateSettings({ stashMode: 'grams' })}
                  className="rounded-lg border border-zinc-700 px-2.5 py-1.5 font-medium text-zinc-200 hover:bg-zinc-800"
                >
                  Switch to grams
                </button>
              </div>
            )}
        </BowlSetup>

        {!session && presets.length > 0 && (
          <label className="block">
            <span className={LABEL}>Start a timer right away</span>
            <select value={timerId} onChange={(e) => setTimerId(e.target.value)} className={FIELD}>
              <option value="">No timer</option>
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {!session && (
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
            <input
              type="checkbox"
              checked={over}
              onChange={(e) => setOver(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-rose-500"
            />
            <span className="text-sm text-zinc-200">
              I already smoked it
              <span className="block text-xs text-zinc-400">
                Otherwise the time is counted and you rate it at the end.
              </span>
            </span>
          </label>
        )}

        {!goingOn && (
          <RatingSlider label="Rating (you can add it later)" value={rating} onChange={setRating} />
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 block min-w-0">
            <span className={LABEL}>When</span>
            <input
              type="datetime-local"
              required
              value={smokedAt}
              onChange={(e) => setSmokedAt(e.target.value)}
              className={FIELD}
            />
          </label>
          <label className="block min-w-0">
            <span className={LABEL}>Coals</span>
            <input
              value={coals}
              onChange={(e) => setCoals(e.target.value)}
              placeholder="3x 26mm"
              className={FIELD}
            />
          </label>
          <label className="block min-w-0">
            <span className={LABEL}>With</span>
            <input
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Who joined"
              className={FIELD}
            />
          </label>
          <label className="col-span-2 block min-w-0">
            <span className={LABEL}>Packed by</span>
            <input
              value={packedBy}
              maxLength={60}
              list={`${formId}-packers`}
              autoComplete="off"
              onChange={(e) => setPackedBy(e.target.value)}
              placeholder="Leave empty if it was you"
              className={FIELD}
            />
            <span className="mt-1 block text-xs text-zinc-400">
              A friend or a lounge. Then it doesn&apos;t come out of your stash.
            </span>
            <datalist id={`${formId}-packers`}>
              {packers.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </label>
        </div>

        {!goingOn && (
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
                placeholder="75"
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
                value={coalSets}
                onChange={(e) => setCoalSets(e.target.value)}
                placeholder="2"
                className={FIELD}
              />
            </label>
          </div>
        )}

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
      </form>
    </Modal>
  );
}
