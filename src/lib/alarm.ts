import type { AlarmTone } from '../types/shisha';

interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
}

class AlarmEngine {
  private ctx: AudioContext | null = null;
  private loopHandle: number | null = null;
  private vibrateHandle: number | null = null;
  private wakeLock: WakeLockSentinelLike | null = null;
  private ringing = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /** Call on user gesture (e.g. Start Timer button) to unlock iOS/Android Web Audio. */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.02);
  }

  playPattern(tone: AlarmTone, volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = Math.max(0.05, Math.min(1, volume));

    const playBeep = (freq: number, startOffset: number, dur: number, type: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(vol * 0.45, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (tone === 'classic') {
      playBeep(880, 0.0, 0.16, 'square');
      playBeep(880, 0.22, 0.16, 'square');
      playBeep(1174, 0.44, 0.26, 'square');
    } else if (tone === 'chime') {
      playBeep(523.25, 0.0, 0.28, 'triangle');
      playBeep(659.25, 0.18, 0.28, 'triangle');
      playBeep(783.99, 0.36, 0.42, 'triangle');
    } else {
      playBeep(740, 0.0, 0.35, 'sawtooth');
      playBeep(587.33, 0.42, 0.35, 'sawtooth');
    }
  }

  startRinging(tone: AlarmTone, volume: number, title: string): void {
    if (this.ringing) return;
    this.ringing = true;

    this.playPattern(tone, volume);
    this.loopHandle = window.setInterval(() => {
      this.playPattern(tone, volume);
    }, 1400);

    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([350, 150, 350, 150, 500]);
      this.vibrateHandle = window.setInterval(() => {
        navigator.vibrate([350, 150, 350, 150, 500]);
      }, 2000);
    }

    this.notify(title);
  }

  stopRinging(): void {
    this.ringing = false;
    if (this.loopHandle !== null) {
      window.clearInterval(this.loopHandle);
      this.loopHandle = null;
    }
    if (this.vibrateHandle !== null) {
      window.clearInterval(this.vibrateHandle);
      this.vibrateHandle = null;
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(0);
    }
  }

  private notify(title: string): void {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission === 'granted') {
      new Notification('Shisha Timer', {
        body: title,
        icon: './icon.svg',
        tag: 'shisha-timer-alarm',
        requireInteraction: true,
      });
    }
  }

  async requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    return Notification.requestPermission();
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
    } finally {
      this.wakeLock = null;
    }
  }
}

export const alarmEngine = new AlarmEngine();
