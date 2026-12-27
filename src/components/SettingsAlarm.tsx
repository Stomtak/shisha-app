import { BellRing, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { alarmEngine, pickVoice } from '../lib/alarm';
import { useShishaStore } from '../store/useShishaStore';
import { ToneSelect, useCustomSoundName } from './SettingsTone';

function CustomSound() {
  const name = useCustomSoundName();
  const { data, updateSettings } = useShishaStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      await alarmEngine.importCustomSound(file);
      updateSettings({ alarmTone: 'custom' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This file could not be used.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 text-xs">
          <div className="text-zinc-300">My sound</div>
          <div className="truncate text-zinc-500">{name ?? 'No file chosen'}</div>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 focus-within:border-amber-500 hover:bg-zinc-800">
          <Upload className="h-3.5 w-3.5" />
          {busy ? 'Checking...' : name ? 'Change file' : 'Choose audio file'}
          <input
            type="file"
            accept="audio/*"
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              void pick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <p className="text-[11px] text-zinc-500">
        Up to 5 MB, the first 30 seconds are used. The file stays on this device.
      </p>
      {error && (
        <p role="alert" className="text-xs text-rose-300">
          {error}
        </p>
      )}
      {!name && data.settings.alarmTone === 'custom' && (
        <p className="text-xs text-amber-300">
          There is no sound of yours on this device, so the Classic Alarm rings instead.
        </p>
      )}
    </div>
  );
}

function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return undefined;
    // Many browsers load the list late and only then report it
    const read = () => setVoices(synth.getVoices());
    read();
    synth.addEventListener?.('voiceschanged', read);
    return () => synth.removeEventListener?.('voiceschanged', read);
  }, []);
  return voices;
}

function SpokenAlarm() {
  const { data, updateSettings } = useShishaStore();
  const { speakAlarms, speechLanguage, alarmVolume } = data.settings;
  const voices = useVoices();

  if (voices.length === 0) {
    return (
      <p className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-500">
        This browser has no voices, so it cannot read the timer name aloud. The alarm sound works as
        usual.
      </p>
    );
  }

  const language = speechLanguage.slice(0, 2).toLowerCase();
  const matching = pickVoice(voices, speechLanguage);
  const known =
    speechLanguage === 'en-US' ||
    speechLanguage === 'cs-CZ' ||
    voices.some((v) => `${v.lang}|${v.voiceURI}` === speechLanguage);

  return (
    <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
      <label className="flex cursor-pointer items-center justify-between gap-3 text-xs text-zinc-300">
        <span>Read the timer name aloud, on top of the alarm sound</span>
        <input
          type="checkbox"
          checked={speakAlarms}
          onChange={(e) => updateSettings({ speakAlarms: e.target.checked })}
          className="h-4 w-4 shrink-0 accent-amber-500"
        />
      </label>
      {speakAlarms && (
        <>
          <div className="flex gap-1.5">
            <select
              aria-label="Voice for the spoken alarm"
              value={speechLanguage}
              onChange={(e) => updateSettings({ speechLanguage: e.target.value })}
              className="min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            >
              <option value="en-US">English</option>
              <option value="cs-CZ">Czech</option>
              {!known && <option value={speechLanguage}>Voice from another device</option>}
              <optgroup label="Voices in this browser">
                {voices.map((v, i) => (
                  <option key={`${v.voiceURI}-${i}`} value={`${v.lang}|${v.voiceURI}`}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </optgroup>
            </select>
            <button
              type="button"
              onClick={() =>
                alarmEngine.speak(
                  language === 'cs' ? 'Uhlíky jsou hotové' : 'Your coals are ready',
                  speechLanguage,
                  alarmVolume,
                )
              }
              className="shrink-0 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
            >
              Test voice
            </button>
          </div>
          {!matching && (
            <p className="text-xs text-amber-300">
              This browser has no voice for this language. It may use a wrong accent or stay quiet.
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function SettingsAlarm() {
  const { data, updateSettings } = useShishaStore();
  const { settings } = data;

  return (
    <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
      <div className="flex items-center gap-2">
        <BellRing className="h-4 w-4 text-amber-400" />
        <h2 className="text-base font-semibold text-zinc-100">Alarm</h2>
      </div>

      <div>
        <div className="mb-1 text-xs text-zinc-400">Alarm Sound</div>
        <ToneSelect
          label="Alarm sound"
          value={settings.alarmTone}
          onChange={(alarmTone) => updateSettings({ alarmTone })}
        />
        <p className="mt-1 text-[11px] text-zinc-500">
          A timer in a chain can also have its own sound. Set it when you edit the chain.
        </p>
      </div>

      <CustomSound />

      <label className="block">
        <span className="mb-1 flex justify-between text-xs text-zinc-400">
          <span>Alarm Volume</span>
          <span>{Math.round(settings.alarmVolume * 100)}%</span>
        </span>
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={settings.alarmVolume}
          onChange={(e) => updateSettings({ alarmVolume: Number(e.target.value) })}
          className="w-full accent-amber-500"
        />
      </label>

      <SpokenAlarm />

      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300">
        <span>Keep screen awake while timers are running</span>
        <input
          type="checkbox"
          checked={settings.keepScreenAwake}
          onChange={(e) => updateSettings({ keepScreenAwake: e.target.checked })}
          className="h-4 w-4 shrink-0 accent-amber-500"
        />
      </label>
    </section>
  );
}
