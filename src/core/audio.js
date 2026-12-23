/**
 * Every sound on the site is synthesised here with the Web Audio API.
 * No samples, no downloads: oscillators, filtered noise and a generated
 * hall reverb. Nothing plays until the visitor starts the line with sound on.
 */

const CHORDS = [
  [73.42, 110.0, 174.61, 220.0], // D2 A2 F3 A3
  [65.41, 98.0, 164.81, 196.0], // C2 G2 E3 G3
  [58.27, 87.31, 146.83, 220.0], // Bb1 F2 D3 A3
  [73.42, 110.0, 164.81, 246.94], // D2 A2 E3 B3
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.last = new Map();
    this.layers = {};
  }

  get ready() {
    return !!this.ctx;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC({ latencyHint: 'interactive' });
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -16;
    limiter.knee.value = 10;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.22;
    this.bus = ctx.createGain();
    this.bus.connect(limiter);
    limiter.connect(this.master);
    this.master.connect(ctx.destination);

    // generated impulse response: a big, dark, concrete room
    const irLen = Math.floor(ctx.sampleRate * 2.6);
    const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < irLen; i++) {
        const t = i / irLen;
        const n = Math.random() * 2 - 1;
        lp += (n - lp) * (0.55 - t * 0.42);
        d[i] = lp * Math.pow(1 - t, 2.6) * (i < 400 ? i / 400 : 1);
      }
    }
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = ir;
    this.send = ctx.createGain();
    this.send.gain.value = 1;
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    this.send.connect(this.reverb);
    this.reverb.connect(wet);
    wet.connect(this.bus);

    // shared noise buffers
    const len = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, len, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    this.crackle = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = this.white.getChannelData(0);
    const b = this.brown.getChannelData(0);
    const c = this.crackle.getChannelData(0);
    let acc = 0;
    let burst = 0;
    for (let i = 0; i < len; i++) {
      const n = Math.random() * 2 - 1;
      w[i] = n;
      acc = (acc + 0.02 * n) / 1.02;
      b[i] = acc * 3.5;
      if (Math.random() < 0.0016) burst = 0.4 + Math.random() * 0.6;
      burst *= 0.9965;
      c[i] = n * burst * (Math.random() < 0.6 ? 1 : 0.2);
    }

    this.buildLayers();
  }

  noise(buffer = this.white, loop = true) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    return src;
  }

  buildLayers() {
    const ctx = this.ctx;
    const mk = (gain = 0) => {
      const g = ctx.createGain();
      g.gain.value = gain;
      g.connect(this.bus);
      return g;
    };
    const filter = (type, freq, q = 0.7) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    };

    // room tone: mains hum, air handling, distant rumble
    {
      const out = mk(0);
      const rumble = this.noise(this.brown);
      const lp = filter('lowpass', 150);
      const rg = ctx.createGain();
      rg.gain.value = 0.5;
      rumble.connect(lp).connect(rg).connect(out);
      rumble.start();
      for (const [f, g] of [
        [50, 0.05],
        [100, 0.022],
        [150, 0.006],
      ]) {
        const o = ctx.createOscillator();
        o.frequency.value = f;
        const og = ctx.createGain();
        og.gain.value = g;
        o.connect(og).connect(out);
        o.start();
      }
      const air = this.noise(this.white);
      const bp = filter('bandpass', 2600, 0.4);
      const ag = ctx.createGain();
      ag.gain.value = 0.012;
      air.connect(bp).connect(ag).connect(out);
      air.start();
      this.layers.room = out;
    }

    // pad: four soft voices that drift from chord to chord as stations change
    {
      const out = mk(0);
      const lp = filter('lowpass', 520, 0.6);
      lp.connect(out);
      const toVerb = ctx.createGain();
      toVerb.gain.value = 0.7;
      lp.connect(toVerb).connect(this.send);
      this.pad = CHORDS[0].map((f, i) => {
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        o1.type = 'sawtooth';
        o2.type = 'triangle';
        o1.frequency.value = f;
        o2.frequency.value = f * 2.005;
        o1.detune.value = (i - 1.5) * 5;
        const g = ctx.createGain();
        g.gain.value = 0.16;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.05 + i * 0.023;
        const lg = ctx.createGain();
        lg.gain.value = 0.07;
        lfo.connect(lg).connect(g.gain);
        o1.connect(g);
        o2.connect(g);
        g.connect(lp);
        o1.start();
        o2.start();
        lfo.start();
        return { o1, o2 };
      });
      this.padFilter = lp;
      this.layers.pad = out;
    }

    // conveyor: tracks scroll speed
    {
      const out = mk(0);
      const n = this.noise(this.white);
      const bp = filter('bandpass', 300, 1.1);
      n.connect(bp).connect(out);
      n.start();
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 42;
      const lp = filter('lowpass', 220);
      const og = ctx.createGain();
      og.gain.value = 0.5;
      o.connect(lp).connect(og).connect(out);
      o.start();
      this.beltFilter = bp;
      this.beltOsc = o;
      this.layers.belt = out;
    }

    // servo whine: robot arms and fingers
    {
      const out = mk(0);
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 220;
      const o2 = ctx.createOscillator();
      o2.type = 'square';
      o2.frequency.value = 331;
      const bp = filter('bandpass', 900, 2.2);
      const g2 = ctx.createGain();
      g2.gain.value = 0.35;
      o.connect(bp);
      o2.connect(g2).connect(bp);
      bp.connect(out);
      o.start();
      o2.start();
      this.servoOsc = [o, o2];
      this.servoFilter = bp;
      this.layers.servo = out;
    }

    // weld: crackle and arc buzz
    {
      const out = mk(0);
      const n = this.noise(this.crackle);
      const hp = filter('highpass', 1700);
      n.connect(hp).connect(out);
      n.start();
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = 120;
      const lp = filter('lowpass', 900);
      const og = ctx.createGain();
      og.gain.value = 0.12;
      o.connect(lp).connect(og).connect(out);
      o.start();
      const v = ctx.createGain();
      v.gain.value = 0.3;
      out.connect(v).connect(this.send);
      this.layers.weld = out;
    }

    // rush: air past the camera in the gate tunnels
    {
      const out = mk(0);
      const n = this.noise(this.white);
      const bp = filter('bandpass', 700, 0.8);
      n.connect(bp).connect(out);
      n.start();
      this.rushFilter = bp;
      this.layers.rush = out;
    }

    // rotor wash for the drone
    {
      const out = mk(0);
      const n = this.noise(this.brown);
      const bp = filter('bandpass', 180, 1.4);
      const trem = ctx.createGain();
      trem.gain.value = 0.6;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 46;
      const lg = ctx.createGain();
      lg.gain.value = 0.4;
      lfo.connect(lg).connect(trem.gain);
      n.connect(bp).connect(trem).connect(out);
      n.start();
      lfo.start();
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 92;
      const lp = filter('lowpass', 420);
      const og = ctx.createGain();
      og.gain.value = 0.2;
      o.connect(lp).connect(og).connect(out);
      o.start();
      this.rotorOsc = o;
      this.layers.rotor = out;
    }
  }

  setEnabled(on) {
    this.enabled = on;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (on && this.ctx.state === 'suspended') this.ctx.resume();
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(on ? 0.9 : 0, t, on ? 0.25 : 0.08);
    this.layer('room', on ? 0.5 : 0, 1.2);
    this.layer('pad', on ? 0.05 : 0, 2.5);
  }

  /** Smoothly set a continuous layer's level. */
  layer(name, level, tc = 0.08) {
    const g = this.layers[name];
    if (!g) return;
    g.gain.setTargetAtTime(level, this.ctx.currentTime, tc);
  }

  /** Per-frame mix of the continuous layers. All inputs 0..1. */
  mix({ belt = 0, servo = 0, servoPitch = 0.5, weld = 0, rush = 0, rotor = 0 }) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    this.layer('belt', 0.012 + belt * 0.07);
    this.beltFilter.frequency.setTargetAtTime(260 + belt * 620, t, 0.1);
    this.beltOsc.frequency.setTargetAtTime(38 + belt * 34, t, 0.1);
    this.layer('servo', servo * 0.03, 0.04);
    const f = 170 + servoPitch * 420;
    this.servoOsc[0].frequency.setTargetAtTime(f, t, 0.05);
    this.servoOsc[1].frequency.setTargetAtTime(f * 1.505, t, 0.05);
    this.servoFilter.frequency.setTargetAtTime(600 + servoPitch * 1500, t, 0.05);
    this.layer('weld', weld * 0.16, 0.03);
    this.layer('rush', rush * 0.13, 0.12);
    this.rushFilter.frequency.setTargetAtTime(420 + rush * 1500, t, 0.15);
    this.layer('rotor', rotor * 0.11, 0.2);
    this.rotorOsc.frequency.setTargetAtTime(70 + rotor * 44, t, 0.3);
  }

  /** Move the pad to the chord for a station. */
  chord(index) {
    if (!this.ctx) return;
    const notes = CHORDS[index % CHORDS.length];
    const t = this.ctx.currentTime;
    this.pad.forEach((v, i) => {
      v.o1.frequency.setTargetAtTime(notes[i], t, 1.4);
      v.o2.frequency.setTargetAtTime(notes[i] * 2.005, t, 1.4);
    });
    this.padFilter.frequency.setTargetAtTime(460 + (index % 3) * 90, t, 2);
  }

  // ---- one-shots ---------------------------------------------------------

  env(gainNode, t, attack, peak, decay) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  tone({ type = 'sine', f0, f1 = f0, dur, gain, attack = 0.004, verb = 0, delay = 0 }) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    this.env(g, t, attack, gain, dur);
    o.connect(g).connect(this.bus);
    if (verb) {
      const v = ctx.createGain();
      v.gain.value = verb;
      g.connect(v).connect(this.send);
    }
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  burst({ type = 'bandpass', f0, f1 = f0, q = 1, dur, gain, attack = 0.002, verb = 0, delay = 0, buffer }) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const n = this.noise(buffer || this.white, true);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    const g = ctx.createGain();
    this.env(g, t, attack, gain, dur);
    n.connect(f).connect(g).connect(this.bus);
    if (verb) {
      const v = ctx.createGain();
      v.gain.value = verb;
      g.connect(v).connect(this.send);
    }
    n.start(t, Math.random() * 1.5);
    n.stop(t + attack + dur + 0.05);
  }

  /**
   * Fire a named sound. opts: gain (multiplier), rate (pitch multiplier), delay (s).
   * Each sound has a minimum retrigger gap so fast scrubbing cannot stack hundreds of voices.
   */
  play(name, { gain = 1, rate = 1, delay = 0 } = {}) {
    if (!this.ctx || !this.enabled) return;
    const now = performance.now() + delay * 1000;
    const gap = GAPS[name] ?? 45;
    if (now - (this.last.get(name) ?? -1e9) < gap) return;
    this.last.set(name, now);
    const r = rate * (0.96 + Math.random() * 0.08);
    const T = (o) => this.tone({ delay, ...o, gain: o.gain * gain });
    const B = (o) => this.burst({ delay, ...o, gain: o.gain * gain });

    switch (name) {
      case 'tick':
        T({ f0: 2100 * r, f1: 1500 * r, dur: 0.03, gain: 0.035 });
        break;
      case 'reveal':
        T({ type: 'triangle', f0: 520 * r, f1: 780 * r, dur: 0.09, gain: 0.03, verb: 0.5 });
        B({ type: 'highpass', f0: 5000, dur: 0.05, gain: 0.012 });
        break;
      case 'confirm':
        T({ type: 'triangle', f0: 880, dur: 0.14, gain: 0.06, verb: 0.6 });
        T({ type: 'triangle', f0: 1318.5, dur: 0.22, gain: 0.06, verb: 0.6, delay: delay + 0.09 });
        break;
      case 'chime':
        [587.33, 880, 1174.66].forEach((f, i) =>
          T({ type: 'sine', f0: f * rate, dur: 0.9, gain: 0.035, attack: 0.01, verb: 0.9, delay: delay + i * 0.11 })
        );
        break;
      case 'clank': {
        const base = 380 * r;
        [1, 2.76, 5.4, 8.93].forEach((m, i) =>
          T({ f0: base * m, dur: 0.32 / (i + 1), gain: 0.07 / (i + 1), attack: 0.001, verb: 0.5 })
        );
        B({ type: 'highpass', f0: 2500, dur: 0.02, gain: 0.08 });
        break;
      }
      case 'lock':
        T({ f0: 170 * r, f1: 70 * r, dur: 0.09, gain: 0.16, attack: 0.001 });
        T({ type: 'square', f0: 1900 * r, dur: 0.012, gain: 0.03, attack: 0.001 });
        B({ type: 'bandpass', f0: 3200, q: 2, dur: 0.03, gain: 0.05, verb: 0.3 });
        break;
      case 'hiss':
        B({ type: 'highpass', f0: 3200, f1: 5200, dur: 0.3, gain: 0.05, attack: 0.006, verb: 0.3 });
        break;
      case 'stamp':
        T({ f0: 120, f1: 36, dur: 0.42, gain: 0.6, attack: 0.002, verb: 0.7 });
        B({ type: 'lowpass', f0: 1400, f1: 200, dur: 0.16, gain: 0.35, verb: 0.8 });
        [1, 2.4, 4.1].forEach((m, i) => T({ f0: 210 * m, dur: 0.5 / (i + 1), gain: 0.05 / (i + 1), attack: 0.001, verb: 0.8 }));
        break;
      case 'power':
        B({ type: 'highpass', f0: 1800, dur: 0.012, gain: 0.12 });
        T({ f0: 95 * r, f1: 52, dur: 0.14, gain: 0.3, attack: 0.001, verb: 0.6 });
        T({ type: 'sawtooth', f0: 100, f1: 104, dur: 0.5, gain: 0.012, attack: 0.2 });
        break;
      case 'whoosh':
        B({ type: 'bandpass', f0: 260, f1: 2400, q: 0.9, dur: 0.5, gain: 0.1, attack: 0.25, verb: 0.4 });
        break;
      case 'pop':
        T({ f0: 560 * r, f1: 250 * r, dur: 0.05, gain: 0.07, attack: 0.001 });
        B({ type: 'bandpass', f0: 1800, q: 3, dur: 0.02, gain: 0.03 });
        break;
      case 'zap':
        B({ type: 'highpass', f0: 4200, dur: 0.05, gain: 0.05, verb: 0.2 });
        break;
      case 'knock':
        B({ type: 'bandpass', f0: 820 * r, q: 7, dur: 0.05, gain: 0.3, attack: 0.001, verb: 0.3 });
        T({ f0: 230 * r, f1: 150 * r, dur: 0.05, gain: 0.07, attack: 0.001 });
        break;
      case 'jam':
        T({ type: 'square', f0: 185, dur: 0.07, gain: 0.035 });
        T({ type: 'square', f0: 185, dur: 0.07, gain: 0.035, delay: delay + 0.12 });
        break;
      case 'clear':
        T({ type: 'triangle', f0: 660, f1: 990, dur: 0.12, gain: 0.04, verb: 0.4 });
        break;
      case 'thump':
        T({ f0: 150 * r, f1: 55, dur: 0.16, gain: 0.3, attack: 0.002, verb: 0.5 });
        B({ type: 'lowpass', f0: 700, dur: 0.06, gain: 0.12 });
        break;
      case 'shutter': {
        // roller door: rattling slats over a motor drone
        for (let i = 0; i < 16; i++) {
          B({ type: 'bandpass', f0: 900 + Math.random() * 900, q: 3, dur: 0.05, gain: 0.05, delay: delay + i * 0.075, verb: 0.5 });
        }
        T({ type: 'sawtooth', f0: 62, f1: 70, dur: 1.2, gain: 0.03, attack: 0.1 });
        T({ f0: 80, f1: 40, dur: 0.3, gain: 0.3, attack: 0.002, delay: delay + 1.2, verb: 0.7 });
        break;
      }
      case 'blip':
        T({ type: 'square', f0: 1240 * r, dur: 0.03, gain: 0.018 });
        break;
      case 'laser':
        T({ type: 'sawtooth', f0: 1400 * r, f1: 320, dur: 0.11, gain: 0.03 });
        break;
      default:
        break;
    }
  }
}

const GAPS = {
  tick: 60,
  reveal: 120,
  clank: 70,
  lock: 55,
  hiss: 150,
  stamp: 300,
  power: 50,
  whoosh: 500,
  pop: 40,
  zap: 40,
  knock: 50,
  jam: 400,
  chime: 800,
  blip: 30,
  laser: 60,
};
