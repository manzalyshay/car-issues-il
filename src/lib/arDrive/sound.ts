/** All sounds are made here, no files. Create it inside a tap: phones keep a page silent otherwise. */
export class DriveSound {
  private ctx: AudioContext;
  private out: GainNode;
  private engine: GainNode;
  private tone: BiquadFilterNode;
  private osc: OscillatorNode[];
  private pause = () => { if (this.ctx.state !== 'closed') void (document.hidden ? this.ctx.suspend() : this.ctx.resume()).catch(() => {}); };

  constructor(muted: boolean) {
    const c = this.ctx = new AudioContext();
    void c.resume().catch(() => {});
    this.out = c.createGain();
    this.out.gain.value = muted ? 0 : 1;
    this.out.connect(c.destination);
    this.engine = c.createGain();
    this.engine.gain.value = 0;
    this.tone = c.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.connect(this.engine).connect(this.out);
    this.osc = [1, 1.51].map(k => {
      const o = c.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = 48 * k;
      o.connect(this.tone); o.start();
      return o;
    });
    document.addEventListener('visibilitychange', this.pause);
  }

  mute(on: boolean) { this.out.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.02); }

  /** Every frame. pace and gas are 0..1; on is false while there is no car on the floor. */
  run(on: boolean, pace: number, gas: number) {
    const t = this.ctx.currentTime, hz = 48 + 95 * pace + 14 * gas;
    this.osc[0].frequency.setTargetAtTime(hz, t, 0.06);
    this.osc[1].frequency.setTargetAtTime(hz * 1.51, t, 0.06);
    this.tone.frequency.setTargetAtTime(260 + 900 * pace + 500 * gas, t, 0.06);
    this.engine.gain.setTargetAtTime(on ? 0.035 + 0.04 * pace + 0.035 * gas : 0, t, 0.08);
  }

  private note(hz: number, at: number, seconds: number, gain: number, type: OscillatorType, to = hz) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.setValueAtTime(gain, t + seconds * 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + seconds);
  }

  honk(at = 0) { this.note(415, at, 0.28, 0.07, 'square'); this.note(523, at, 0.28, 0.07, 'square'); }
  land() { this.note(140, 0, 0.18, 0.35, 'sine', 45); }
  bump() { this.note(190, 0, 0.16, 0.4, 'triangle', 50); this.honk(0.16); }
  win() { [523, 659, 784, 1047].forEach((hz, i) => this.note(hz, i * 0.11, 0.3, 0.12, 'triangle')); }

  close() {
    document.removeEventListener('visibilitychange', this.pause);
    void this.ctx.close().catch(() => {});
  }
}
