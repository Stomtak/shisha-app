import { Volume2 } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { alarmEngine } from '../lib/alarm';
import { useShishaStore } from '../store/useShishaStore';
import type { AlarmTone } from '../types/shisha';

export function useCustomSoundName(): string | null {
  return useSyncExternalStore(alarmEngine.onCustomSoundChange, alarmEngine.getCustomSoundName);
}

/** Alarm sound picker with a play button. With `onDefault` it also offers the sound from Settings. */
export function ToneSelect({
  label,
  value,
  onChange,
  onDefault,
  small = false,
}: {
  label: string;
  value: AlarmTone | undefined;
  onChange: (tone: AlarmTone) => void;
  onDefault?: () => void;
  small?: boolean;
}) {
  const { alarmTone, alarmVolume } = useShishaStore().data.settings;
  const customName = useCustomSoundName();
  const size = small ? 'rounded-lg px-2 py-1.5 text-xs' : 'rounded-xl px-3 py-2 text-sm';

  return (
    <div className="flex min-w-0 gap-1.5">
      <select
        aria-label={label}
        value={value ?? ''}
        onChange={(e) => (e.target.value ? onChange(e.target.value as AlarmTone) : onDefault?.())}
        className={`min-w-0 flex-1 border border-zinc-700 bg-zinc-950 text-zinc-100 ${size}`}
      >
        {onDefault && <option value="">Sound from Settings</option>}
        <option value="classic">Classic Alarm</option>
        <option value="chime">Bright Chime</option>
        <option value="pulse">Coal Pulse</option>
        <option value="custom">{customName ? `My sound (${customName})` : 'My sound (none yet)'}</option>
      </select>
      <button
        type="button"
        aria-label={`Play: ${label}`}
        onClick={() => alarmEngine.preview(value ?? alarmTone, alarmVolume)}
        className={`inline-flex shrink-0 items-center gap-1 border border-zinc-700 bg-zinc-950 font-medium text-zinc-200 hover:bg-zinc-800 ${size}`}
      >
        <Volume2 className="h-3.5 w-3.5 text-amber-400" /> Play
      </button>
    </div>
  );
}
