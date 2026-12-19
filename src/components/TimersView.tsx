import {
  Bell,
  BellRing,
  Check,
  Flame,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  ShieldAlert,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
import { alarmEngine } from '../lib/alarm';
import { useShishaStore } from '../store/useShishaStore';
import { formatSeconds, useTimers } from '../store/useTimerStore';
import type { TimerCategory } from '../types/shisha';

export function TimersView() {
  const { data, upsertTimerPreset, deleteTimerPreset } = useShishaStore();
  const {
    timers,
    wakeLockActive,
    startFromPreset,
    startCustom,
    pauseTimer,
    resumeTimer,
    acknowledgeTimer,
    dismissTimer,
    resetTimer,
  } = useTimers();

  const [quickName, setQuickName] = useState('Ash Coals');
  const [quickMinutes, setQuickMinutes] = useState(15);
  const [quickLoop, setQuickLoop] = useState(true);

  const [showPresetForm, setShowPresetForm] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [presetMinutes, setPresetMinutes] = useState(15);
  const [presetCategory, setPresetCategory] = useState<TimerCategory>('ashing');
  const [presetLoop, setPresetLoop] = useState(true);
  const [notifPerm, setNotifPerm] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  const activePresets = data.timerPresets.filter((p) => !p.deleted);

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!presetName.trim() || presetMinutes <= 0) return;
    upsertTimerPreset({
      name: presetName.trim(),
      category: presetCategory,
      durationSeconds: Math.round(presetMinutes * 60),
      autoRestartOnAck: presetLoop,
    });
    setPresetName('');
    setShowPresetForm(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-100">Coal &amp; Session Timers</h1>
          <p className="text-xs text-zinc-400">
            Heat-up, bowl warm-up, and repeating coal-ashing timers with looping alarm
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
                        <h3 className="text-sm font-semibold text-zinc-100">{timer.name}</h3>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-400">
                        <span>Round {timer.round}</span>
                        {timer.autoRestartOnAck && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                            <Repeat className="h-3 w-3" /> Auto-restarts on Done
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="font-mono text-3xl font-bold tracking-tight text-zinc-100">
                      {formatSeconds(timer.remainingSeconds)}
                    </div>
                  </div>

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
                          {timer.autoRestartOnAck
                            ? `Done — Start Round ${timer.round + 1}`
                            : timer.nextPresetId
                              ? 'Done — Start Next Phase'
                              : 'Done'}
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
                          onClick={() => resetTimer(timer.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                          title="Restart current round"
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
        <h2 className="mb-3 text-sm font-semibold text-zinc-200">Quick Timer</h2>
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
              min={0.5}
              max={240}
              step={0.5}
              value={quickMinutes}
              onChange={(e) => setQuickMinutes(Number(e.target.value))}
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
            onClick={() => startCustom(quickName, quickMinutes * 60, quickLoop)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-500"
          >
            <Play className="h-4 w-4" /> Start
          </button>
        </div>
      </section>

      {/* Presets */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
            Timer Presets
          </h2>
          <button
            type="button"
            onClick={() => setShowPresetForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Plus className="h-3.5 w-3.5" /> New Preset
          </button>
        </div>

        {showPresetForm && (
          <form
            onSubmit={handleSavePreset}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:grid-cols-4"
          >
            <input
              required
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Preset name (e.g. 20m Ash Loop)"
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 sm:col-span-2 focus:border-rose-500 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={240}
              value={presetMinutes}
              onChange={(e) => setPresetMinutes(Number(e.target.value))}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            />
            <select
              value={presetCategory}
              onChange={(e) => setPresetCategory(e.target.value as TimerCategory)}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            >
              <option value="ashing">Coal Ashing</option>
              <option value="heatup">Coal Heat-up</option>
              <option value="warmup">Bowl Warm-up</option>
              <option value="session">Session</option>
              <option value="custom">Custom</option>
            </select>
            <label className="flex items-center gap-2 text-xs text-zinc-300 sm:col-span-3">
              <input
                type="checkbox"
                checked={presetLoop}
                onChange={(e) => setPresetLoop(e.target.checked)}
                className="accent-amber-500"
              />
              Auto-restart next round when I click Done
            </label>
            <button
              type="submit"
              className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500"
            >
              Save Preset
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {activePresets.map((preset) => (
            <div
              key={preset.id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-800/90 bg-zinc-900/70 p-4"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-zinc-100">{preset.name}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                  <span className="font-mono text-amber-300">
                    {formatSeconds(preset.durationSeconds)}
                  </span>
                  {preset.autoRestartOnAck && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-400">
                      <Repeat className="h-3 w-3" /> Loop on Done
                    </span>
                  )}
                  {preset.nextPresetId && (
                    <span className="text-[11px] text-violet-400">Chained</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => startFromPreset(preset)}
                  className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-500"
                >
                  <Play className="h-3.5 w-3.5" /> Start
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
          ))}
        </div>
      </section>
    </div>
  );
}
