class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicInterval: number | null = null;

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx?.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainVal, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  public playTick(enabled: boolean) {
    if (!enabled) return;
    this.playTone(880, 0.06, 'triangle', 0.05);
  }

  public playSubmit(enabled: boolean) {
    if (!enabled) return;
    this.playTone(523.25, 0.1, 'sine', 0.08);
    setTimeout(() => this.playTone(659.25, 0.14, 'sine', 0.08), 70);
  }

  public playCorrect(enabled: boolean) {
    if (!enabled) return;
    this.playTone(523.25, 0.12, 'triangle', 0.1);
    setTimeout(() => this.playTone(659.25, 0.12, 'triangle', 0.1), 90);
    setTimeout(() => this.playTone(783.99, 0.25, 'triangle', 0.1), 180);
  }

  public playWrong(enabled: boolean) {
    if (!enabled) return;
    this.playTone(220, 0.18, 'sawtooth', 0.07);
    setTimeout(() => this.playTone(185, 0.28, 'sawtooth', 0.07), 150);
  }

  public playJoin(enabled: boolean) {
    if (!enabled) return;
    this.playTone(440, 0.09, 'triangle', 0.08);
    setTimeout(() => this.playTone(587.33, 0.1, 'triangle', 0.08), 70);
    setTimeout(() => this.playTone(880, 0.16, 'triangle', 0.09), 140);
  }

  public playReaction(enabled: boolean) {
    if (!enabled) return;
    this.playTone(740, 0.07, 'sine', 0.05);
    setTimeout(() => this.playTone(987.77, 0.1, 'sine', 0.05), 55);
  }

  public playStart(enabled: boolean) {
    if (!enabled) return;
    this.playTone(523.25, 0.1, 'triangle', 0.09);
    setTimeout(() => this.playTone(659.25, 0.1, 'triangle', 0.09), 90);
    setTimeout(() => this.playTone(783.99, 0.1, 'triangle', 0.09), 180);
    setTimeout(() => this.playTone(1046.5, 0.28, 'triangle', 0.11), 270);
  }

  public setLobbyMusic(enabled: boolean) {
    if (!enabled) {
      if (this.musicInterval) {
        window.clearInterval(this.musicInterval);
        this.musicInterval = null;
      }
      return;
    }
    if (this.musicInterval) return;
    const notes = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63];
    let step = 0;
    this.musicInterval = window.setInterval(() => {
      this.playTone(notes[step % notes.length], 0.22, 'sine', 0.03);
      step++;
    }, 450);
  }
}

export const soundEngine = new SoundEngine();
