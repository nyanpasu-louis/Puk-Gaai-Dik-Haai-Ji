// 声音：程序化发动机、风噪、刹车、喇叭与碰撞（Web Audio API）
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.paused = false;
    this._noiseBuffer = null;
    this._lastGearShift = 0;
  }

  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this._build();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  _build() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(ctx.destination);

    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this._noiseBuffer = buf;

    // 发动机：锯齿 + 方波，经低通
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineFilter.Q.value = 2.5;

    this.osc1 = ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc1.frequency.value = 60;
    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'square';
    this.osc2.frequency.value = 90;
    this.osc2.detune.value = 9;

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.45;

    this.osc1.connect(this.engineFilter);
    this.osc2.connect(osc2Gain);
    osc2Gain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.osc1.start();
    this.osc2.start();

    // 风噪
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 950;
    windFilter.Q.value = 0.5;
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;
    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    windSrc.start();

    // 刹车啸叫
    this.brakeGain = ctx.createGain();
    this.brakeGain.gain.value = 0;
    const squealFilter = ctx.createBiquadFilter();
    squealFilter.type = 'bandpass';
    squealFilter.frequency.value = 2100;
    squealFilter.Q.value = 7;
    const squealSrc = ctx.createBufferSource();
    squealSrc.buffer = buf;
    squealSrc.loop = true;
    squealSrc.connect(squealFilter);
    squealFilter.connect(this.brakeGain);
    this.brakeGain.connect(this.master);
    squealSrc.start();
  }

  update(state, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const speed = state.speedKmh / 3.6;
    const norm = Math.min(1, speed / 58);
    const rpm = 780 + norm * 5200;
    const baseFreq = (rpm / 60) * 2;
    const pausedFactor = this.paused ? 0 : 1;

    this.osc1.frequency.setTargetAtTime(baseFreq, t, 0.06);
    this.osc2.frequency.setTargetAtTime(baseFreq * 1.505, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(420 + rpm * 0.26, t, 0.1);
    this.engineGain.gain.setTargetAtTime(
      pausedFactor * (0.022 + state.throttle * 0.032 + norm * 0.022),
      t, 0.09,
    );
    this.windGain.gain.setTargetAtTime(
      pausedFactor * Math.min(0.07, norm * norm * 0.075),
      t, 0.25,
    );
    const braking = (state.speed > 2.5 && state.reverse > 0.15)
      || (state.speed < -2.5 && state.throttle > 0.15);
    const squeal = braking ? Math.min(0.05, norm * 0.06) : 0;
    this.brakeGain.gain.setTargetAtTime(pausedFactor * squeal, t, 0.06);
    void dt;
  }

  horn() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
    gain.gain.setValueAtTime(0.14, t + 0.5);
    gain.gain.linearRampToValueAtTime(0, t + 0.62);
    gain.connect(this.master);

    for (const [freq, detune] of [[415, 0], [523, 4]]) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(gain);
      osc.start(t);
      osc.stop(t + 0.65);
    }
  }

  crash(intensity = 1) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + 0.32);
    const gain = ctx.createGain();
    const level = Math.min(0.4, 0.12 * intensity + 0.08);
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + 0.42);
  }

  shiftClick() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.03, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + 0.08);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85;
    return this.muted;
  }

  setPaused(paused) {
    this.paused = paused;
  }
}
