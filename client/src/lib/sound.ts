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

  public playMessage(enabled: boolean) {
    if (!enabled) return;
    this.playTone(660, 0.06, 'sine', 0.06);
    setTimeout(() => this.playTone(880, 0.09, 'sine', 0.06), 55);
  }

  public playLobbyAction(
    action: 'durian' | 'fruit' | 'laser' | 'claw' | 'pie' | 'splash',
    enabled: boolean
  ) {
    if (!enabled) return;
    const ctx = this.getCtx();
    if (!ctx) return;

    if (action === 'laser') {
      // Retro arcade pew-pew downward pitch sweep
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1150, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
      return;
    }

    if (action === 'claw') {
      // Rapid triple slash zip
      this.playTone(580, 0.05, 'sawtooth', 0.05);
      setTimeout(() => this.playTone(460, 0.06, 'sawtooth', 0.05), 55);
      setTimeout(() => this.playTone(340, 0.08, 'sawtooth', 0.06), 110);
      return;
    }

    if (action === 'durian') {
      // Spin whoosh -> heavy cartoon bonk!
      this.playTone(360, 0.08, 'sine', 0.05);
      setTimeout(() => this.playTone(190, 0.16, 'triangle', 0.1), 360);
      setTimeout(() => this.playTone(280, 0.09, 'triangle', 0.07), 420);
      return;
    }

    if (action === 'splash') {
      // Bubbly arc -> splash pop
      this.playTone(420, 0.08, 'sine', 0.05);
      setTimeout(() => {
        this.playTone(520, 0.07, 'triangle', 0.06);
        setTimeout(() => this.playTone(680, 0.09, 'sine', 0.05), 45);
      }, 360);
      return;
    }

    // fruit / pie -> playful throw + cartoon splat
    this.playTone(480, 0.07, 'sine', 0.05);
    setTimeout(() => this.playTone(230, 0.13, 'square', 0.05), 370);
  }

  public playDrumroll(enabled: boolean) {
    if (!enabled) return;
    // Rapid rising game-show snare / tension build
    for (let i = 0; i < 8; i++) {
      setTimeout(() => {
        this.playTone(170 + i * 24, 0.05, 'triangle', 0.045 + i * 0.005);
      }, i * 65);
    }
    setTimeout(() => this.playTone(523.25, 0.22, 'triangle', 0.1), 540);
  }

  public playAirhorn(enabled: boolean) {
    if (!enabled) return;
    // Playful arcade hype fanfare brass chord
    const burst = (delay: number, dur: number) => {
      setTimeout(() => {
        this.playTone(440, dur, 'sawtooth', 0.045);
        this.playTone(554.37, dur, 'sawtooth', 0.04);
        this.playTone(659.25, dur, 'sawtooth', 0.04);
      }, delay);
    };
    burst(0, 0.11);
    burst(130, 0.11);
    burst(260, 0.34);
  }

  public playCheer(enabled: boolean) {
    if (!enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => {
      setTimeout(() => this.playTone(n, 0.14, 'triangle', 0.07), i * 65);
    });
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
