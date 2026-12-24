/** Small synthesised metal sounds. The context is created on first use, inside a user gesture. */
export class Sound {
  muted = false;
  private ctx?: AudioContext;
  private noise?: AudioBuffer;

  private ready(): AudioContext | null {
    if (this.muted) return null;
    try {
      this.ctx ??= new AudioContext();
    } catch {
      return null;
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
    if (!this.noise) {
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.1, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return this.ctx;
  }

  private envelope(ctx: AudioContext, at: number, peak: number, length: number) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    gain.connect(ctx.destination);
    return gain;
  }

  private click(freq: number, peak: number, length: number) {
    const ctx = this.ready();
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise!;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = freq * (0.94 + Math.random() * 0.12);
    band.Q.value = 2.5;
    src.connect(band).connect(this.envelope(ctx, ctx.currentTime, peak, length));
    src.start();
    src.stop(ctx.currentTime + length);
  }

  private tone(from: number, to: number, peak: number, length: number, delay = 0) {
    const ctx = this.ready();
    if (!ctx) return;
    const at = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    osc.connect(this.envelope(ctx, at, peak, length));
    osc.start(at);
    osc.stop(at + length);
  }

  /** Passing a notch while sliding. */
  tick() {
    this.click(2600, 0.1, 0.02);
  }

  /** Running into another block or the frame. */
  bump() {
    this.click(700, 0.22, 0.05);
    this.tone(150, 85, 0.12, 0.07);
  }

  /** Dropping into a cell. */
  snap() {
    this.click(1700, 0.24, 0.035);
    this.tone(230, 120, 0.12, 0.06);
  }

  win() {
    this.click(900, 0.2, 0.09);
    [523.25, 783.99, 1174.66].forEach((f, i) => {
      this.tone(f, f, 0.09, 0.7, 0.08 + i * 0.09);
      this.tone(f * 2.76, f * 2.76, 0.018, 0.3, 0.08 + i * 0.09);
    });
  }
}
