import {
  ArrowRight,
  Bell,
  BellRing,
  Check,
  CornerUpLeft,
  Edit3,
  Flame,
  GitBranch,
  Hourglass,
  Link2,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Share2,
  ShieldAlert,
  SkipForward,
  Square,
  Trash2,
  Undo2,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
import { alarmEngine } from '../lib/alarm';
import { offerUndo, onceOnly } from '../lib/undo';
import { useShishaStore } from '../store/useShishaStore';
import {
  backStep,
  countTreeSteps,
  doneLabel,
  formatSeconds,
  hasFollowUp,
  upcomingSteps,
  useTimerClock,
  useTimers,
} from '../store/useTimerStore';
import type { TimerPreset, TimerStep } from '../types/shisha';
import { decodeTimerLink, encodeTimerLink, findStep } from '../lib/timerChain';
import { CoalTimerModal } from './CoalTimerModal';
import { Modal } from './Modal';
import { TimerPresetModal } from './TimerPresetModal';

function StepChip({ step, chain }: { step: TimerStep; chain: TimerStep[] }) {
  const back = !step.loop && step.backTo ? findStep(chain, step.backTo) : undefined;
  return (
    <>
      <span className="inline-flex min-w-0 items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-zinc-200">
        <span className="min-w-0 break-words">{step.label}</span>
        <span className="font-mono text-amber-300">{formatSeconds(step.durationSeconds)}</span>
        {step.loop && <Repeat className="h-3 w-3 shrink-0 text-emerald-400" aria-label="Repeats" />}
      </span>
      {back && (
        <span className="inline-flex min-w-0 items-center gap-1 rounded-lg bg-emerald-500/15 px-2 py-1 text-emerald-300">
          <CornerUpLeft className="h-3 w-3 shrink-0" />
          <span className="min-w-0 break-words">back to {back.label}</span>
        </span>
      )}
    </>
  );
}

export function StepTreePreview({
  steps,
  chain = steps,
  depth = 0,
}: {
  steps: TimerStep[];
  /** The whole chain, to name the step a timer goes back to */
  chain?: TimerStep[];
  depth?: number;
}) {
  return (
    <div className={depth > 0 ? 'mt-1.5 ml-3 space-y-1.5 border-l border-zinc-800 pl-2.5' : 'space-y-1.5'}>
      {steps.map((step) => {
        const children = step.nextSteps ?? [];
        const isSingleLinear = children.length === 1 && !(children[0].nextSteps?.length ?? 0);

        return (
          <div key={step.id}>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <StepChip step={step} chain={chain} />
              {isSingleLinear && (
                <>
                  <ArrowRight className="h-3.5 w-3.5 text-zinc-600" />
                  <StepChip step={children[0]} chain={chain} />
                </>
              )}
            </div>

            {children.length > 0 && !isSingleLinear && (
              <StepTreePreview steps={children} chain={chain} depth={depth + 1} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function ShareTimerButton({ preset }: { preset: TimerPreset }) {
  const [done, setDone] = useState('');
  const [blockedLink, setBlockedLink] = useState('');

  const share = async () => {
    const link = encodeTimerLink(preset, window.location.origin + window.location.pathname);
    if (!decodeTimerLink(new URL(link).hash)) {
      setDone('This chain is too long to share');
      window.setTimeout(() => setDone(''), 4000);
      return;
    }
    let result = '';
    if (navigator.share) {
      try {
        await navigator.share({ title: preset.name, url: link });
        result = 'Shared';
      } catch (err) {
        // The user closed the share sheet
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    if (!result) {
      try {
        await navigator.clipboard.writeText(link);
        result = 'Link copied';
      } catch {
        setBlockedLink(link);
        return;
      }
    }
    setDone(result);
    window.setTimeout(() => setDone(''), 2500);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void share()}
        aria-label={`Share ${preset.name}`}
        className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
      >
        {done ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5" />}
        <span role="status">{done || 'Share'}</span>
      </button>
      {blockedLink && (
        <Modal
          title="Share this timer"
          subtitle="The browser did not allow copying. Copy the link yourself."
          size="sm"
          onClose={() => setBlockedLink('')}
        >
          <textarea
            readOnly
            rows={5}
            aria-label="Timer link"
            value={blockedLink}
            onFocus={(e) => e.target.select()}
            className="w-full rounded-xl border border-zinc-700 bg-zinc-950 p-3 font-mono text-xs break-all text-zinc-200"
          />
        </Modal>
      )}
    </>
  );
}

export function TimersView() {
  const { data, upsertTimerPreset, deleteTimerPreset } = useShishaStore();
  const {
    timers,
    ringingTimers,
    inProgressTimers,
    wakeLockActive,
    startFromPreset,
    startCustom,
    pauseTimer,
    resumeTimer,
    adjustTimerSeconds,
    markInProgress,
    acknowledgeTimer,
    revertTimer,
    triggerNextSteps,
    dismissTimer,
    resetTimer,
  } = useTimers();
  const now = useTimerClock(ringingTimers.length > 0 || inProgressTimers.length > 0);

  const [quickName, setQuickName] = useState('Ash Coals');
  const [quickMinutes, setQuickMinutes] = useState('15');
  const [quickLoop, setQuickLoop] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<TimerPreset | undefined>();
  const [coalOpen, setCoalOpen] = useState(false);
  const [savedName, setSavedName] = useState('');
  const [notifPerm, setNotifPerm] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  const activePresets = data.timerPresets.filter((p) => !p.deleted);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">Coal Timers</h1>
          <p className="text-xs text-zinc-400">
            Single timers, repeating timers, and chains that branch or start over
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCoalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-500"
          >
            <Flame className="h-3.5 w-3.5" /> Start by coal type
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingPreset(undefined);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
          >
            <GitBranch className="h-3.5 w-3.5" /> Build Timer Chain
          </button>

          <button
            type="button"
            onClick={() => alarmEngine.preview(data.settings.alarmTone, data.settings.alarmVolume)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
          >
            <Volume2 className="h-3.5 w-3.5 text-amber-400" /> Test Sound
          </button>

          {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
            <button
              type="button"
              onClick={async () => {
                const res = await alarmEngine.requestNotificationPermission();
                setNotifPerm(res);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
            >
              <Bell className="h-3.5 w-3.5 text-rose-400" /> Enable Notifications
            </button>
          )}
        </div>
      </div>

      {/* Wake Lock / PWA info banner */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-400">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div>
          <span className="font-medium text-zinc-200">
            Screen Wake Lock: {wakeLockActive ? 'Active (screen stays awake)' : 'Idle'}
          </span>{' '}
          — Web PWA alarms ring continuously while the app is open. Keep this tab in the foreground
          during your session so mobile OS power-saving does not suspend audio.
        </div>
      </div>

      {/* Active Timers */}
      {timers.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
            Active Timers ({timers.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {timers.map((timer) => {
              const step = timer.step;
              const nextSteps = upcomingSteps(timer);
              const back = backStep(timer);
              const isRinging = timer.status === 'ringing';
              const isInProgress = timer.status === 'in_progress';
              const follows = hasFollowUp(timer);
              const progress = isInProgress
                ? 100
                : timer.durationSeconds > 0
                  ? ((timer.durationSeconds - timer.remainingSeconds) / timer.durationSeconds) * 100
                  : 100;

              return (
                <div
                  key={timer.id}
                  className={`rounded-2xl border p-4 transition ${
                    isRinging
                      ? 'animate-pulse border-rose-500 bg-rose-950/40 shadow-lg shadow-rose-950/50'
                      : isInProgress
                        ? 'border-amber-500/70 bg-amber-950/30 shadow-md shadow-amber-950/30'
                        : 'border-zinc-800 bg-zinc-900/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        {isRinging ? (
                          <BellRing className="h-4 w-4 text-rose-400" />
                        ) : isInProgress ? (
                          <Hourglass className="h-4 w-4 text-amber-400" />
                        ) : (
                          <Flame className="h-4 w-4 text-amber-400" />
                        )}
                        <h3 className="text-sm font-semibold text-zinc-100">{step.label}</h3>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                        {timer.presetName && (
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
                            {timer.presetName}
                          </span>
                        )}
                        <span>Round {timer.round}</span>
                        {isInProgress && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-medium text-amber-300">
                            In progress
                          </span>
                        )}
                        {step.loop && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
                            <Repeat className="h-3 w-3" /> Repeats
                          </span>
                        )}
                        {back && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
                            <CornerUpLeft className="h-3 w-3" /> Back to {back.label}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      {isInProgress ? (
                        <>
                          <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                            In progress
                          </div>
                          {timer.inProgressSince !== undefined && (
                            <div className="mt-0.5 font-mono text-2xl font-bold tracking-tight text-zinc-100 tabular-nums">
                              +{formatSeconds(Math.max(0, Math.floor((now - timer.inProgressSince) / 1000)))}
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="font-mono text-3xl font-bold tracking-tight text-zinc-100">
                            {formatSeconds(timer.remainingSeconds)}
                          </div>
                          {isRinging && timer.finishedAt && now - timer.finishedAt > 5000 && (
                            <div className="text-[11px] font-medium text-rose-300">
                              Finished {formatSeconds(Math.floor((now - timer.finishedAt) / 1000))} ago
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Upcoming branches preview */}
                  {nextSteps.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                      <span className="inline-flex items-center gap-1 text-violet-300">
                        <GitBranch className="h-3 w-3" /> Next:
                      </span>
                      {nextSteps.map((ns) => (
                        <span
                          key={ns.id}
                          className="rounded-md bg-zinc-950 px-2 py-0.5 text-zinc-300"
                        >
                          {ns === back && '↩ '}
                          {ns.label} ({formatSeconds(ns.durationSeconds)}
                          {ns.loop ? ' ↻' : ''})
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isRinging ? 'bg-rose-500' : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, progress)}%` }}
                    />
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {timer.undo && (
                      <button
                        type="button"
                        onClick={() => revertTimer(timer.id)}
                        aria-label={`Back to ${timer.undo.before[0].step.label}`}
                        title={`Not done yet: back to ${timer.undo.before[0].step.label}`}
                        className="rounded-xl border border-zinc-800 p-2 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {isRinging ? (
                      <>
                        {follows ? (
                          <button
                            type="button"
                            onClick={() => markInProgress(timer.id)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                          >
                            <Hourglass className="h-4 w-4" />
                            In progress
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => acknowledgeTimer(timer.id)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                          >
                            <Check className="h-4 w-4" />
                            {doneLabel(timer)}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => dismissTimer(timer.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                        >
                          <Square className="h-3.5 w-3.5" /> Stop
                        </button>
                      </>
                    ) : isInProgress ? (
                      <>
                        <button
                          type="button"
                          onClick={() => acknowledgeTimer(timer.id)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-4 w-4" />
                          {doneLabel(timer)}
                        </button>
                        {step.loop && nextSteps.length > 0 && (
                          <button
                            type="button"
                            onClick={() => triggerNextSteps(timer.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 px-2.5 py-2 text-xs text-violet-300 hover:bg-zinc-800"
                            title="Skip ahead and start next step(s)"
                          >
                            <SkipForward className="h-3.5 w-3.5" /> Next
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => resetTimer(timer.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 px-2.5 py-2 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                          title="Restart current timer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissTimer(timer.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                        >
                          <Square className="h-3.5 w-3.5" /> Stop
                        </button>
                      </>
                    ) : (
                      <>
                        {follows ? (
                          <button
                            type="button"
                            onClick={() => markInProgress(timer.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/35"
                          >
                            <Hourglass className="h-3.5 w-3.5" />
                            In progress
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => acknowledgeTimer(timer.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600/20 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-600/40"
                          >
                            <Check className="h-4 w-4" />
                            {doneLabel(timer)}
                          </button>
                        )}
                        {timer.status === 'running' ? (
                          <button
                            type="button"
                            onClick={() => pauseTimer(timer.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                          >
                            <Pause className="h-3.5 w-3.5" /> Pause
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => resumeTimer(timer.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                          >
                            <Play className="h-3.5 w-3.5" /> Resume
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => adjustTimerSeconds(timer.id, -60)}
                          className="rounded-xl border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                          title="Subtract 1 minute"
                        >
                          -1m
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustTimerSeconds(timer.id, 60)}
                          className="rounded-xl border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                          title="Add 1 minute"
                        >
                          +1m
                        </button>
                        <button
                          type="button"
                          onClick={() => adjustTimerSeconds(timer.id, 300)}
                          className="rounded-xl border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
                          title="Add 5 minutes"
                        >
                          +5m
                        </button>
                        {/* Done repeats this one, Next leaves the repeating */}
                        {step.loop && nextSteps.length > 0 && (
                          <button
                            type="button"
                            onClick={() => triggerNextSteps(timer.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 px-2.5 py-1.5 text-xs text-violet-300 hover:bg-zinc-800"
                            title="Skip ahead and start next step(s)"
                          >
                            <SkipForward className="h-3.5 w-3.5" /> Next
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => resetTimer(timer.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                          title="Restart current timer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissTimer(timer.id)}
                          className="ml-auto inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Quick Launch */}
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4">
        <h2 className="mb-3 text-sm font-semibold text-zinc-200">Quick Single Timer</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[160px]">
            <label className="mb-1 block text-xs text-zinc-400">Label</label>
            <input
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div className="w-28">
            <label className="mb-1 block text-xs text-zinc-400">Minutes</label>
            <input
              type="number"
              min={0.1}
              max={240}
              step="any"
              value={quickMinutes}
              onChange={(e) => setQuickMinutes(e.target.value)}
              className="w-full rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={quickLoop}
              onChange={(e) => setQuickLoop(e.target.checked)}
              className="accent-amber-500"
            />
            Repeat on Done
          </label>
          <button
            type="button"
            disabled={!quickMinutes.trim() || !(Number(quickMinutes) > 0)}
            onClick={() => {
              const mins = Number(quickMinutes);
              if (Number.isFinite(mins) && mins > 0) {
                startCustom(quickName, mins * 60, quickLoop);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-40"
          >
            <Play className="h-4 w-4" /> Start
          </button>
        </div>
      </section>

      {/* Presets & Chains */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
              Timer Presets &amp; Chains
            </h2>
            <p className="text-xs text-zinc-500">
              Build linear or branching chains, or edit any preset below
            </p>
          </div>
          {savedName && (
            <p role="status" className="inline-flex items-center gap-1 text-xs text-emerald-300">
              <Check className="h-3.5 w-3.5" /> Saved “{savedName}”
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingPreset(undefined);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
          >
            <Plus className="h-4 w-4" /> New Timer / Chain
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {activePresets.map((preset) => {
            const totalSteps = countTreeSteps(preset.steps);
            return (
              <div
                key={preset.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {totalSteps > 1 && (
                      <span className="inline-flex items-center gap-1 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
                        <Link2 className="h-3 w-3" /> {totalSteps} timers
                      </span>
                    )}
                    <h3 className="min-w-0 text-sm font-semibold break-words text-zinc-100">
                      {preset.name}
                    </h3>
                  </div>

                  <div className="mt-3">
                    <StepTreePreview steps={preset.steps} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startFromPreset(preset)}
                    aria-label={`Start ${preset.name}`}
                    className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500"
                  >
                    <Play className="h-3.5 w-3.5" /> Start
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPreset(preset);
                      setModalOpen(true);
                    }}
                    aria-label={`Edit ${preset.name}`}
                    className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Edit
                  </button>
                  <ShareTimerButton preset={preset} />
                  <button
                    type="button"
                    onClick={() =>
                      onceOnly(() => {
                        deleteTimerPreset(preset.id);
                        offerUndo(`${preset.name} deleted`, () => upsertTimerPreset(preset));
                      })
                    }
                    aria-label={`Delete ${preset.name}`}
                    className="ml-auto rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {coalOpen && <CoalTimerModal onClose={() => setCoalOpen(false)} onSaved={setSavedName} />}

      {modalOpen && (
        <TimerPresetModal
          initial={editingPreset}
          existingPresets={activePresets}
          onSave={upsertTimerPreset}
          onClose={() => setModalOpen(false)}
        />
      )}
    </div>
  );
}
