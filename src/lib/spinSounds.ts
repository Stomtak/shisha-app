let ctx: AudioContext | null = null;

function blip(frequency: number, delay: number, length: number, volume: number, type: OscillatorType) {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + length);
  } catch {
    // Sound is decoration, the reel works without it
  }
}

export function playTick(): void {
  blip(1100, 0, 0.035, 0.06, 'square');
}

export function playWin(): void {
  [523, 659, 784, 1047].forEach((note, i) => blip(note, i * 0.09, 0.35, 0.12, 'triangle'));
}
