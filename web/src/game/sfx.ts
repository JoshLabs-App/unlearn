let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, durationSec: number, startOffset = 0, gainVal = 0.08, type: OscillatorType = 'sine') {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  } catch {
    /* ignore */
  }
}

export function playCorrectSfx() {
  playTone(587.33, 0.12, 0, 0.07, 'triangle');
  playTone(880, 0.18, 0.09, 0.08, 'triangle');
}

export function playWrongSfx() {
  playTone(260, 0.16, 0, 0.06, 'sawtooth');
  playTone(210, 0.2, 0.1, 0.05, 'sawtooth');
}

export function playLevelUpSfx() {
  playTone(523.25, 0.14, 0, 0.08, 'triangle');
  playTone(659.25, 0.14, 0.1, 0.08, 'triangle');
  playTone(783.99, 0.16, 0.2, 0.08, 'triangle');
  playTone(1046.5, 0.28, 0.3, 0.09, 'triangle');
}
