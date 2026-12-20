import {
  ArrowRight,
  Bell,
  BellRing,
  Check,
  Edit3,
  Flame,
  Link2,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
import { alarmEngine } from '../lib/alarm';
import { useShishaStore } from '../store/useShishaStore';
import { formatSeconds, getCurrentStep, getNextStep, useTimers } from '../store/useTimerStore';
import type { TimerPreset } from '../types/shisha';
import { TimerPresetModal } from './TimerPresetModal';

export function TimersView() {
  const { data, upsertTimerPreset, deleteTimerPreset } = useShishaStore();
  const {
    timers,
    wakeLockActive,
    startFromPreset,
    startCustom,
    pauseTimer,
    resumeTimer,
    adjustTimerSeconds,
    acknowledgeTimer,
    skipToNextStep,
    dismissTimer,
    resetTimer,
  } = useTimers();

  const [quickName, setQuickName] = useState('Ash Coals');
  const [quickMinutes, setQuickMinutes] = useState('15');
  const [quickLoop, setQuickLoop] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<TimerPreset | undefined>();
  const [notifPerm, setNotifPerm] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  const activePresets = data.timerPresets.filter((p) => !p.deleted);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">Coal &amp; Session Timers</h1>
          <p className="text-xs text-zinc-400">
            Single timers, repeating ashing loops, and multi-step chained sequences
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingPreset(undefined);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
          >
            <Link2 className="h-3.5 w-3.5" /> Build Timer Chain
          </button>

          <button
            type="button"
            onClick={() => {
              alarmEngine.unlock();
              alarmEngine.playPattern(data.settings.alarmTone, data.settings.alarmVolume);
            }}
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
              const step = getCurrentStep(timer);
              const nextStep = getNextStep(timer);
              const progress =
                timer.durationSeconds > 0
                  ? ((timer.durationSeconds - timer.remainingSeconds) / timer.durationSeconds) * 100
                  : 100;
              const isRinging = timer.status === 'ringing';

              return (
                <div
                  key={timer.id}
                  className={`rounded-2xl border p-4 transition ${
                    isRinging
                      ? 'animate-pulse border-rose-500 bg-rose-950/40 shadow-lg shadow-rose-950/50'
                      : 'border-zinc-800 bg-zinc-900/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        {isRinging ? (
                          <BellRing className="h-4 w-4 text-rose-400" />
                        ) : (
                          <Flame className="h-4 w-4 text-amber-400" />
                        )}
                        <h3 className="text-sm font-semibold text-zinc-100">{step.label}</h3>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                        {timer.steps.length > 1 && (
                          <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-violet-300">
                            Step {timer.stepIndex + 1}/{timer.steps.length}
                          </span>
                        )}
                        <span>Round {timer.round}</span>
                        {step.loop && (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
                            <Repeat className="h-3 w-3" /> Loop on Done
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="font-mono text-3xl font-bold tracking-tight text-zinc-100">
                      {formatSeconds(timer.remainingSeconds)}
                    </div>
                  </div>

                  {/* Visual Chain Steps */}
                  {timer.steps.length > 1 && (
                    <div className="mt-3 flex flex-wrap items-center gap-1 text-[11px]">
                      {timer.steps.map((s, idx) => (
                        <div key={s.id} className="flex items-center gap-1">
                          <span
                            className={`rounded-md px-2 py-0.5 ${
                              idx === timer.stepIndex
                                ? 'bg-amber-500/20 font-semibold text-amber-200 ring-1 ring-amber-500/50'
                                : idx < timer.stepIndex
                                  ? 'bg-zinc-800/60 text-zinc-500 line-through'
                                  : 'bg-zinc-950 text-zinc-400'
                            }`}
                          >
                            {s.label} ({formatSeconds(s.durationSeconds)}
                            {s.loop ? ' ↻' : ''})
                          </span>
                          {idx < timer.steps.length - 1 && (
                            <ArrowRight className="h-3 w-3 text-zinc-600" />
                          )}
                        </div>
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
                    {isRinging ? (
                      <>
                        <button
                          type="button"
                          onClick={() => acknowledgeTimer(timer.id)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <Check className="h-4 w-4" />
                          {step.loop
                            ? `Done — Start Round ${timer.round + 1}`
                            : nextStep
                              ? `Done — Start ${nextStep.label} (${formatSeconds(nextStep.durationSeconds)})`
                              : 'Done'}
                        </button>
                        {step.loop && nextStep && (
                          <button
                            type="button"
                            onClick={() => skipToNextStep(timer.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                          >
                            <SkipForward className="h-3.5 w-3.5" /> Next: {nextStep.label}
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
                    ) : (
                      <>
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
                        {nextStep && (
                          <button
                            type="button"
                            onClick={() => skipToNextStep(timer.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 px-2.5 py-1.5 text-xs text-violet-300 hover:bg-zinc-800"
                            title={`Jump to ${nextStep.label}`}
                          >
                            <SkipForward className="h-3.5 w-3.5" /> Next Step
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => resetTimer(timer.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                          title="Restart current step"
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
              Create a new chain or click Edit on any preset to chain multiple timers together
            </p>
          </div>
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
          {activePresets.map((preset) => (
            <div
              key={preset.id}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {preset.steps.length > 1 && (
                        <span className="inline-flex items-center gap-1 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
                          <Link2 className="h-3 w-3" /> {preset.steps.length}-step chain
                        </span>
                      )}
                      <h3 className="truncate text-sm font-semibold text-zinc-100">{preset.name}</h3>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startFromPreset(preset)}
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
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
                      title="Edit preset / chain"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTimerPreset(preset.id)}
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                      title="Delete preset"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Clear step-by-step visualization */}
                <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                  {preset.steps.map((s, idx) => (
                    <div key={s.id} className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-zinc-300">
                        <span className="text-[10px] font-bold text-zinc-500">{idx + 1}.</span>
                        <span>{s.label}</span>
                        <span className="font-mono text-amber-300">
                          {formatSeconds(s.durationSeconds)}
                        </span>
                        {s.loop && (
                          <Repeat
                            className="h-3 w-3 text-emerald-400"
                            aria-label="Repeats on Done"
                          />
                        )}
                      </span>
                      {idx < preset.steps.length - 1 && (
                        <ArrowRight className="h-3.5 w-3.5 text-zinc-600" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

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
