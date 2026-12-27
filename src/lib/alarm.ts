import type { AlarmTone } from '../types/shisha';
import { loadSound, saveSound } from './blobStore';

interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
}

export interface RingOptions {
  /** One entry per ringing timer. They are played in turn. */
  tones: AlarmTone[];
  volume: number;
  title: string;
  /** Read aloud on top of the sound, when given */
  speech?: { text: string; language: string };
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_SOUND_SECONDS = 30;
/** With several timers ringing, a long sound of one must not hold up the others */
const MAX_TURN_SECONDS = 6;
const SPEAK_EVERY_MS = 10_000;
const VIBRATION = [350, 150, 350, 150, 500];

/** The alarm must never throw into React */
function quietly(work: () => void): void {
  try {
    work();
  } catch {
    // Sound, speech and vibration are all optional browser features
  }
}

async function decodeSound(data: ArrayBuffer): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(1, 1, 44100);
  // decodeAudioData empties the buffer it gets, so hand it a copy
  const full = await ctx.decodeAudioData(data.slice(0));
  const frames = Math.min(full.length, MAX_SOUND_SECONDS * full.sampleRate);
  const sound = ctx.createBuffer(full.numberOfChannels, frames, full.sampleRate);
  for (let c = 0; c < full.numberOfChannels; c++) {
    sound.getChannelData(c).set(full.getChannelData(c).subarray(0, frames));
  }
  return sound;
}

function isAudible(sound: AudioBuffer): boolean {
  for (let c = 0; c < sound.numberOfChannels; c++) {
    if (sound.getChannelData(c).some((v) => Math.abs(v) > 0.01)) return true;
  }
  return false;
}

/** A speech setting is a language ("cs-CZ") or one voice with its language ("cs-CZ|voice id"). */
export function pickVoice(
  voices: SpeechSynthesisVoice[],
  setting: string,
): SpeechSynthesisVoice | undefined {
  const [lang, ...uri] = setting.split('|');
  const short = lang.slice(0, 2).toLowerCase();
  return (
    (uri.length > 0 ? voices.find((v) => v.voiceURI === uri.join('|')) : undefined) ??
    voices.find((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase()) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(short))
  );
}

export class AlarmEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private playing = new Set<AudioScheduledSourceNode>();
  private soundTimer: ReturnType<typeof setTimeout> | undefined;
  private speechTimer: ReturnType<typeof setTimeout> | undefined;
  private vibrateTimer: ReturnType<typeof setInterval> | undefined;
  private wakeLock: WakeLockSentinelLike | null = null;
  /** Goes up on every stop, so that nothing started before it can make a sound after it */
  private generation = 0;
  private quietUntil = 0;
  // Held on to because Chrome drops an utterance that nothing refers to
  utterance: SpeechSynthesisUtterance | null = null;

  private custom: AudioBuffer | null = null;
  private customName: string | null = null;
  private customLoad: Promise<void> | null = null;
  private customListeners = new Set<() => void>();

  private ensureContext(): { ctx: AudioContext; out: GainNode } | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx || this.ctx.state === 'closed') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = null;
      }
      if (!this.masterGain) {
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 1;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state !== 'running') {
        void this.ctx.resume().catch(() => undefined);
      }
      return { ctx: this.ctx, out: this.masterGain };
    } catch {
      return null;
    }
  }

  /** Call on user gesture (e.g. Start Timer button) to unlock iOS/Android Web Audio. */
  unlock(): void {
    const audio = this.ensureContext();
    if (!audio) return;
    quietly(() => {
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(audio.out);
      osc.start();
      osc.stop(audio.ctx.currentTime + 0.02);
    });
  }

  private track(node: AudioScheduledSourceNode): void {
    this.playing.add(node);
    node.onended = () => this.playing.delete(node);
  }

  private stopNodes(): void {
    for (const node of this.playing) {
      quietly(() => node.disconnect());
      quietly(() => node.stop());
    }
    this.playing.clear();
  }

  /** Full volume, or lower for a moment while the step name is read aloud */
  private openGain(ctx: AudioContext, out: GainNode): void {
    const now = ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    if (this.quietUntil > now) {
      out.gain.setValueAtTime(0.35, now);
      out.gain.setValueAtTime(1, this.quietUntil);
    } else {
      out.gain.setValueAtTime(1, now);
    }
  }

  /** Plays a tone once and returns its length in seconds. */
  private playTone(tone: AlarmTone, volume: number, maxSeconds: number): number {
    // Also keeps rounds from piling up while the browser holds the audio back
    this.stopNodes();
    const audio = this.ensureContext();
    if (!audio) return 0;
    const vol = Math.max(0.05, Math.min(1, volume));
    quietly(() => this.openGain(audio.ctx, audio.out));

    if (tone === 'custom' && this.custom) {
      try {
        const source = audio.ctx.createBufferSource();
        const gain = audio.ctx.createGain();
        const seconds = Math.min(this.custom.duration, maxSeconds);
        source.buffer = this.custom;
        gain.gain.value = vol;
        source.connect(gain);
        gain.connect(audio.out);
        source.start(0, 0, seconds);
        this.track(source);
        return seconds;
      } catch {
        // Rings with the classic tone below
      }
    }
    try {
      return this.playBeeps(tone, vol, audio.ctx, audio.out);
    } catch {
      return 0;
    }
  }

  private playBeeps(tone: AlarmTone, vol: number, ctx: AudioContext, out: GainNode): number {
    const now = ctx.currentTime;
    const beep = (freq: number, startOffset: number, dur: number, type: OscillatorType) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(vol * 0.45, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
      this.track(osc);
    };

    if (tone === 'chime') {
      beep(523.25, 0.0, 0.28, 'triangle');
      beep(659.25, 0.18, 0.28, 'triangle');
      beep(783.99, 0.36, 0.42, 'triangle');
    } else if (tone === 'pulse') {
      beep(740, 0.0, 0.35, 'sawtooth');
      beep(587.33, 0.42, 0.35, 'sawtooth');
    } else {
      // Classic, and what 'custom' falls back to: an alarm is never silent
      beep(880, 0.0, 0.16, 'square');
      beep(880, 0.22, 0.16, 'square');
      beep(1174, 0.44, 0.26, 'square');
    }
    return 0.8;
  }

  /** Plays a tone once, for the test buttons. */
  preview(tone: AlarmTone, volume: number): void {
    this.unlock();
    if (tone !== 'custom') {
      this.playTone(tone, volume, MAX_TURN_SECONDS);
      return;
    }
    const generation = this.generation;
    void this.loadCustomSound().then(() => {
      if (generation === this.generation) this.playTone(tone, volume, MAX_TURN_SECONDS);
    });
  }

  startRinging({ tones, volume, title, speech }: RingOptions): void {
    this.stopRinging();
    if (tones.length === 0) return;
    const generation = this.generation;
    if (tones.includes('custom')) void this.loadCustomSound();

    let turn = 0;
    const playNext = () => {
      if (generation !== this.generation) return;
      const seconds = this.playTone(
        tones[turn % tones.length],
        volume,
        tones.length > 1 ? MAX_TURN_SECONDS : MAX_SOUND_SECONDS,
      );
      turn += 1;
      this.soundTimer = setTimeout(playNext, Math.max(1400, seconds * 1000 + 500));
    };
    playNext();

    if (speech) {
      const speakNext = () => {
        if (generation !== this.generation) return;
        this.speak(speech.text, speech.language, volume);
        this.speechTimer = setTimeout(speakNext, SPEAK_EVERY_MS);
      };
      // The sound comes first, then the name
      this.speechTimer = setTimeout(speakNext, 900);
    }

    const vibrate = () => quietly(() => void navigator.vibrate?.(VIBRATION));
    vibrate();
    this.vibrateTimer = setInterval(vibrate, 2000);

    quietly(() => this.notify(title, generation));
  }

  /** Silences every sound, speech and vibration at once. Safe to call at any time. */
  stopRinging(): void {
    this.generation += 1;
    this.quietUntil = 0;
    clearTimeout(this.soundTimer);
    clearTimeout(this.speechTimer);
    clearInterval(this.vibrateTimer);
    quietly(() => {
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      }
    });
    this.stopNodes();
    this.utterance = null;
    quietly(() => window.speechSynthesis?.cancel());
    quietly(() => void navigator.vibrate?.(0));
  }

  speak(text: string, language: string, volume: number): void {
    quietly(() => {
      const synth = window.speechSynthesis;
      if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return;
      const voices = synth.getVoices();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language.split('|')[0];
      utterance.volume = Math.max(0.05, Math.min(1, volume));
      const voice = pickVoice(voices, language);
      if (voice) utterance.voice = voice;
      // A stuck sentence would hold up all later ones
      if (synth.speaking || synth.pending) synth.cancel();
      synth.resume();
      this.utterance = utterance;
      synth.speak(utterance);
      if (voices.length > 0 && this.ctx && this.masterGain) {
        // Timed, not waiting for the end of speech: not every browser reports that
        this.quietUntil = this.ctx.currentTime + 2.5;
        this.openGain(this.ctx, this.masterGain);
      }
    });
  }

  /** For useSyncExternalStore */
  onCustomSoundChange = (listener: () => void): (() => void) => {
    this.customListeners.add(listener);
    return () => this.customListeners.delete(listener);
  };

  /** File name of the user's own sound, null when this device has none */
  getCustomSoundName = (): string | null => this.customName;

  private setCustomSound(sound: AudioBuffer, name: string): void {
    this.custom = sound;
    this.customName = name;
    this.customListeners.forEach((l) => l());
  }

  /** Gets the user's own sound ready. Never rejects: without it the classic tone rings. */
  loadCustomSound(): Promise<void> {
    this.customLoad ??= loadSound()
      .then(async (stored) => {
        if (!stored) return;
        const sound = await decodeSound(stored.data);
        // A file chosen in the meantime wins
        if (!this.custom) this.setCustomSound(sound, stored.name);
      })
      .catch(() => {
        this.customLoad = null; // try again next time
      });
    return this.customLoad;
  }

  /** Checks and stores an audio file. Throws an Error with a message for the user. */
  async importCustomSound(file: File): Promise<void> {
    if (file.size > MAX_FILE_BYTES) {
      throw new Error('This file is too big. The limit is 5 MB.');
    }
    let data: ArrayBuffer;
    let sound: AudioBuffer;
    try {
      data = await file.arrayBuffer();
      sound = await decodeSound(data);
    } catch {
      throw new Error('This browser cannot play this file. Try an MP3 or WAV file.');
    }
    if (!isAudible(sound)) {
      throw new Error('There is no sound in the first 30 seconds of this file.');
    }
    try {
      await saveSound({ name: file.name, data });
    } catch {
      throw new Error('The sound could not be saved on this device. The storage may be full.');
    }
    this.setCustomSound(sound, file.name);
  }

  private notify(title: string, generation: number): void {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const options: NotificationOptions = {
      body: title,
      icon: './icon.svg',
      tag: 'shisha-timer-alarm',
      requireInteraction: true,
    };
    const showDirectly = () => quietly(() => void new Notification('Shisha Timer', options));

    // Android Chrome/Brave throws on `new Notification()`; use ServiceWorkerRegistration first.
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (generation !== this.generation) return undefined;
          if (reg) return reg.showNotification('Shisha Timer', options);
          showDirectly();
          return undefined;
        })
        .catch(showDirectly);
      return;
    }
    showDirectly();
  }

  async requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    try {
      return await Notification.requestPermission();
    } catch {
      return 'denied';
    }
  }

  async acquireWakeLock(): Promise<boolean> {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
      };
      if (!nav.wakeLock) return false;
      if (this.wakeLock && !this.wakeLock.released) return true;
      this.wakeLock = await nav.wakeLock.request('screen');
      return true;
    } catch {
      return false;
    }
  }

  async releaseWakeLock(): Promise<void> {
    try {
      if (this.wakeLock && !this.wakeLock.released) {
        await this.wakeLock.release();
      }
    } catch {
      // Already gone
    } finally {
      this.wakeLock = null;
    }
  }
}

export const alarmEngine = new AlarmEngine();
