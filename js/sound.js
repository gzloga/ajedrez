// Efectos de sonido suaves usando Web Audio API (sin archivos externos)

class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  ensureContext() {
    if (this.muted) return null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  playTone(freq, duration = 0.08, type = 'sine', volume = 0.12, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignorar si el navegador bloquea el audio
    }
  }

  playMove() {
    this.playTone(320, 0.06, 'triangle', 0.11);
    this.playTone(220, 0.05, 'sine', 0.07, 0.02);
  }

  playCapture() {
    this.playTone(260, 0.08, 'triangle', 0.15);
    this.playTone(170, 0.09, 'sawtooth', 0.06, 0.02);
  }

  playCheck() {
    this.playTone(540, 0.1, 'triangle', 0.14);
    this.playTone(680, 0.14, 'triangle', 0.12, 0.07);
  }

  playSuccess() {
    this.playTone(523.25, 0.11, 'sine', 0.13, 0);
    this.playTone(659.25, 0.15, 'sine', 0.14, 0.08);
  }

  playError() {
    this.playTone(210, 0.11, 'triangle', 0.12, 0);
    this.playTone(165, 0.14, 'triangle', 0.11, 0.09);
  }

  playComplete() {
    this.playTone(523.25, 0.12, 'sine', 0.13, 0);
    this.playTone(659.25, 0.12, 'sine', 0.13, 0.09);
    this.playTone(783.99, 0.14, 'sine', 0.14, 0.18);
    this.playTone(1046.5, 0.28, 'sine', 0.16, 0.27);
  }
}

export const SoundFX = new SoundManager();
