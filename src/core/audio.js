import { clamp } from './utils.js';

const KEY = 'jc-sound';

/** Root note, scale and rhythm for each island's background tune. */
const TUNES = {
  home: { root: 261.6, scale: [0, 2, 4, 7, 9], bpm: 104, tone: 'mallet', fill: 0.62, amb: 'waves' },
  ascension: { root: 220, scale: [0, 3, 5, 7, 10], bpm: 88, tone: 'bell', fill: 0.45, amb: 'space' },
  hand: { root: 246.9, scale: [0, 2, 3, 7, 9], bpm: 116, tone: 'chip', fill: 0.55, amb: 'hum' },
  duck: { root: 293.7, scale: [0, 2, 4, 7, 9], bpm: 112, tone: 'pluck', fill: 0.6, amb: 'birds' },
  disc: { root: 196, scale: [0, 3, 5, 6, 10], bpm: 84, tone: 'anvil', fill: 0.42, amb: 'lava' },
  skills: { root: 261.6, scale: [0, 2, 4, 5, 9], bpm: 108, tone: 'pluck', fill: 0.58, amb: 'birds' },
  experience: { root: 277.2, scale: [0, 2, 5, 7, 9], bpm: 76, tone: 'pluck', fill: 0.5, amb: 'lake' },
  projects: { root: 246.9, scale: [0, 2, 4, 7, 9], bpm: 100, tone: 'mallet', fill: 0.56, amb: 'waves' },
  contact: { root: 329.6, scale: [0, 2, 4, 7, 11], bpm: 80, tone: 'bell', fill: 0.42, amb: 'wind' },
};

/** Every sound on the site is made here from oscillators and noise. No audio files. */
export class Audio {
  constructor() {
    this.on = localStorage.getItem(KEY) !== 'off';
    this.ac = null;
    this.pan = 0;
    this.voices = 0;
    this.last = {};
    this.tune = TUNES.home;
    const wake = () => {
      if (this.on) this.unlock();
    };
    addEventListener('pointerdown', wake, { capture: true });
    addEventListener('keydown', wake, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ac) return;
      if (document.hidden) this.ac.suspend();
      else if (this.on) this.ac.resume();
    });
  }

  unlock() {
    if (this.ac) {
      if (this.ac.state === 'suspended') this.ac.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const a = (this.ac = new AC());
    this.master = a.createGain();
    this.master.gain.value = this.on ? 0.8 : 0;
    const comp = a.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    this.master.connect(comp).connect(a.destination);
    this.out = comp;

    this.sfx = a.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);
    this.music = a.createGain();
    this.music.gain.value = 0.27;
    this.music.connect(this.master);
    this.amb = a.createGain();
    this.amb.gain.value = 0.55;
    this.amb.connect(this.master);

    // small bright room
    const len = Math.floor(a.sampleRate * 1.1);
    const ir = a.createBuffer(2, len, a.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4);
    }
    const room = a.createConvolver();
    room.buffer = ir;
    this.send = a.createGain();
    this.send.gain.value = 0.22;
    this.send.connect(room).connect(this.master);

    const nl = a.sampleRate * 2;
    this.noise = a.createBuffer(1, nl, a.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;

    this.beds = {};
    this.next = a.currentTime + 0.2;
    this.beat = 0;
    this.setIsland(this.island || 'home');
  }

  toggle() {
    this.on = !this.on;
    localStorage.setItem(KEY, this.on ? 'on' : 'off');
    if (this.on) this.unlock();
    if (this.ac) this.master.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ac.currentTime, 0.06);
    return this.on;
  }

  get live() {
    return this.on && this.ac && this.ac.state === 'running';
  }

  /** Skip a sound that fired a moment ago. */
  gate(k, ms) {
    const n = performance.now();
    if (n - (this.last[k] || 0) < ms) return false;
    this.last[k] = n;
    return this.live;
  }

  tone({ f, to, type = 'sine', t = 0, a = 0.003, d = 0.2, v = 0.3, bus, wet = 0.4, lp, pan = this.pan, vib }) {
    if (!this.live || this.voices > 42) return;
    const c = this.ac;
    const at = Math.max(c.currentTime, t || c.currentTime);
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + d);
    const g = c.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(v, at + a);
    g.gain.exponentialRampToValueAtTime(0.0001, at + a + d);
    let n = o.connect(g);
    if (vib) {
      const l = c.createOscillator();
      const lg = c.createGain();
      l.frequency.value = vib[0];
      lg.gain.value = vib[1];
      l.connect(lg).connect(o.frequency);
      l.start(at);
      l.stop(at + a + d + 0.05);
    }
    if (lp) {
      const q = c.createBiquadFilter();
      q.type = 'lowpass';
      q.frequency.value = lp;
      n = n.connect(q);
    }
    this.place(n, pan, bus, wet);
    o.start(at);
    o.stop(at + a + d + 0.05);
    this.voices++;
    o.onended = () => this.voices--;
  }

  hiss({ f = 1200, to, q = 0.8, type = 'bandpass', t = 0, a = 0.004, d = 0.2, v = 0.3, bus, wet = 0.3, pan = this.pan }) {
    if (!this.live || this.voices > 42) return;
    const c = this.ac;
    const at = Math.max(c.currentTime, t || c.currentTime);
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const b = c.createBiquadFilter();
    b.type = type;
    b.Q.value = q;
    b.frequency.setValueAtTime(f, at);
    if (to) b.frequency.exponentialRampToValueAtTime(Math.max(30, to), at + a + d);
    const g = c.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(v, at + a);
    g.gain.exponentialRampToValueAtTime(0.0001, at + a + d);
    s.connect(b).connect(g);
    this.place(g, pan, bus, wet);
    s.start(at, Math.random() * 1.5);
    s.stop(at + a + d + 0.05);
    this.voices++;
    s.onended = () => this.voices--;
  }

  place(node, pan, bus, wet) {
    const p = this.ac.createStereoPanner();
    p.pan.value = clamp(pan, -0.8, 0.8);
    node.connect(p);
    p.connect(bus || this.sfx);
    if (wet) {
      const w = this.ac.createGain();
      w.gain.value = wet * (bus === this.music ? 0.35 : 1);
      p.connect(w).connect(this.send);
    }
  }

  // ---- instruments ---------------------------------------------------------------

  hz(semi) {
    return this.tune.root * Math.pow(2, semi / 12);
  }
  note(semi, v = 0.5, kind = 'mallet', t = 0, bus) {
    if (!this.live) return;
    this.play(this.hz(semi), v, kind, t, bus);
  }
  play(f, v, kind, t = 0, bus) {
    const o = { t, bus };
    if (kind === 'pop') {
      this.tone({ ...o, f: f * 1.2, to: f * 2.2, d: 0.09, v: v * 0.5 });
    } else if (kind === 'bell') {
      this.tone({ ...o, f: f * 2, d: 0.9, v: v * 0.26, wet: 0.8 });
      this.tone({ ...o, f: f * 5.4, d: 0.35, v: v * 0.08, wet: 0.8 });
    } else if (kind === 'chip') {
      this.tone({ ...o, f, type: 'square', d: 0.16, v: v * 0.12, lp: 2400 });
      this.tone({ ...o, f: f * 2, type: 'square', d: 0.05, v: v * 0.05, lp: 3200 });
    } else if (kind === 'anvil') {
      this.tone({ ...o, f, type: 'triangle', d: 0.3, v: v * 0.3 });
      this.tone({ ...o, f: f * 2.76, d: 0.5, v: v * 0.1 });
      this.tone({ ...o, f: f * 5.4, d: 0.25, v: v * 0.05 });
    } else if (kind === 'pluck') {
      this.tone({ ...o, f, type: 'triangle', d: 0.34, v: v * 0.36, lp: 2600 });
      this.tone({ ...o, f: f * 3, d: 0.08, v: v * 0.08 });
    } else {
      this.tone({ ...o, f, d: 0.36, v: v * 0.42 });
      this.tone({ ...o, f: f * 4, d: 0.09, v: v * 0.14 });
      this.hiss({ ...o, f: 2600, d: 0.02, v: v * 0.08, wet: 0 });
    }
  }

  // ---- effects ---------------------------------------------------------------------

  /** A chunk of ground slotting into place. */
  thud(v = 0.5, pan = 0) {
    if (!this.gate('thud', 26)) return;
    const f = 84 + Math.random() * 34;
    this.tone({ f: f * 1.9, to: f * 0.6, d: 0.16, v: v * 0.55, pan, wet: 0.2 });
    this.hiss({ f: 420, type: 'lowpass', d: 0.09, v: v * 0.42, pan, wet: 0.2 });
  }
  knock(v = 0.5) {
    if (!this.gate('knock', 40)) return;
    const f = 300 + Math.random() * 90;
    this.tone({ f, to: f * 0.7, type: 'triangle', d: 0.07, v: v * 0.5 });
    this.hiss({ f: 1500, d: 0.03, v: v * 0.25 });
  }
  hover(n = 0) {
    if (!this.gate('hover', 45)) return;
    const s = this.tune.scale;
    this.note(s[n % s.length] + 12, 0.34, 'mallet');
  }
  click() {
    if (!this.gate('click', 40)) return;
    this.tone({ f: 520, to: 260, type: 'triangle', d: 0.06, v: 0.3, wet: 0.1 });
    this.hiss({ f: 3000, d: 0.02, v: 0.14, wet: 0 });
  }
  tick(v = 0.3) {
    if (!this.gate('tick', 30)) return;
    this.tone({ f: 1500, to: 1100, type: 'square', d: 0.018, v: v * 0.16, lp: 4000, wet: 0.1 });
  }
  whoosh(v = 0.4) {
    if (!this.gate('whoosh', 90)) return;
    this.hiss({ f: 500, to: 1900, q: 1.1, a: 0.08, d: 0.2, v: v * 0.5 });
  }
  rustle(v = 0.4) {
    if (!this.gate('rustle', 110)) return;
    for (let i = 0; i < 4; i++)
      this.hiss({ f: 3600 + Math.random() * 1800, t: this.ac.currentTime + i * 0.045, d: 0.05, v: v * 0.2, q: 0.6 });
  }
  splash(v = 0.5) {
    if (!this.gate('splash', 90)) return;
    this.hiss({ f: 1400, to: 500, q: 0.7, a: 0.01, d: 0.32, v: v * 0.6 });
    for (let i = 0; i < 3; i++) {
      const f = 500 + Math.random() * 700;
      this.tone({ f, to: f * 1.7, t: this.ac.currentTime + 0.05 + i * 0.06, d: 0.06, v: v * 0.16 });
    }
  }
  boing(v = 0.5, f = 190) {
    if (!this.gate('boing', 70)) return;
    this.tone({ f, to: f * 2.1, d: 0.22, v: v * 0.55, vib: [24, 26] });
  }
  chirp(v = 0.4) {
    if (!this.gate('chirp', 160)) return;
    for (let i = 0; i < 3; i++) {
      const t = this.ac.currentTime + i * 0.085;
      this.tone({ f: 1900 + i * 240, to: 2700 + i * 160, t, d: 0.055, v: v * 0.22, wet: 0.7 });
    }
  }
  coin() {
    if (!this.live) return;
    const t = this.ac.currentTime;
    [0, 4, 7, 12].forEach((s, i) => this.note(s + 12, 0.42, 'chip', t + i * 0.06));
    this.note(24, 0.4, 'bell', t + 0.24);
  }
  fanfare() {
    if (!this.gate('fanfare', 500)) return;
    const t = this.ac.currentTime;
    [[0, 0], [4, 0.1], [7, 0.2], [12, 0.34], [7, 0.44], [12, 0.54]].forEach(([s, d]) => this.note(s, 0.55, 'pluck', t + d));
  }
  quack(v = 0.5) {
    if (!this.gate('quack', 110)) return;
    const t = this.ac.currentTime;
    const f = 330 + Math.random() * 60;
    for (const [d, k] of [[0, 1], [0.012, 1.01]]) {
      this.tone({ f: f * 1.5 * k, to: f * 0.8, type: 'sawtooth', t: t + d, a: 0.012, d: 0.15, v: v * 0.2, lp: 1700, vib: [38, 30] });
    }
    this.hiss({ f: 1150, q: 5, d: 0.12, v: v * 0.3 });
  }
  buzz(v = 0.4) {
    if (!this.gate('buzz', 180)) return;
    this.tone({ f: 215, to: 265, type: 'sawtooth', a: 0.05, d: 0.36, v: v * 0.15, lp: 1100, vib: [31, 24] });
  }
  croak(v = 0.5) {
    if (!this.gate('croak', 220)) return;
    const t = this.ac.currentTime;
    for (const d of [0, 0.16]) this.tone({ f: 150, to: 118, type: 'sawtooth', t: t + d, a: 0.02, d: 0.1, v: v * 0.24, lp: 900, vib: [46, 60] });
  }
  squeak(v = 0.4, f = 900) {
    if (!this.gate('squeak', 120)) return;
    this.tone({ f, to: f * 1.5, d: 0.08, v: v * 0.26, vib: [28, 50] });
  }
  honk(v = 0.4) {
    if (!this.gate('honk', 200)) return;
    this.tone({ f: 420, to: 360, type: 'square', a: 0.01, d: 0.13, v: v * 0.16, lp: 1500 });
    this.tone({ f: 640, to: 520, type: 'triangle', a: 0.01, d: 0.12, v: v * 0.2 });
  }
  shot(v = 0.4) {
    if (!this.gate('shot', 60)) return;
    this.tone({ f: 330, to: 70, type: 'triangle', d: 0.09, v: v * 0.55 });
    this.hiss({ f: 2100, to: 500, d: 0.07, v: v * 0.4 });
  }
  zap(v = 0.35) {
    if (!this.gate('zap', 60)) return;
    const f = 700 + Math.random() * 500;
    this.tone({ f: f * 1.8, to: f * 0.5, type: 'square', d: 0.08, v: v * 0.14, lp: 3600 });
  }
  servo(v = 0.4, up = true) {
    if (!this.gate('servo', 80)) return;
    this.tone({ f: up ? 260 : 420, to: up ? 430 : 250, type: 'sawtooth', a: 0.02, d: 0.2, v: v * 0.13, lp: 1500 });
  }
  clang(v = 0.5) {
    if (!this.gate('clang', 70)) return;
    const f = 520 + Math.random() * 60;
    [1, 1.51, 2.42, 3.13, 4.7].forEach((k, i) => this.tone({ f: f * k, d: 0.5 / (i * 0.5 + 1), v: (v * 0.17) / (i * 0.6 + 1), wet: 0.6 }));
    this.hiss({ f: 4200, d: 0.03, v: v * 0.25 });
  }
  steam(v = 0.4) {
    if (!this.gate('steam', 200)) return;
    this.hiss({ f: 5200, type: 'highpass', a: 0.05, d: 0.6, v: v * 0.18 });
  }
  twang(v = 0.4, n = 0) {
    if (!this.gate('twang', 40)) return;
    const s = this.tune.scale;
    const f = this.hz(s[n % s.length] + 12 * Math.floor(n / s.length));
    this.tone({ f, to: f * 0.985, type: 'triangle', d: 0.32, v: v * 0.35, lp: 3000, vib: [17, f * 0.012] });
  }
  paper(v = 0.4) {
    if (!this.gate('paper', 120)) return;
    this.hiss({ f: 2400, to: 4300, q: 0.5, a: 0.05, d: 0.11, v: v * 0.3, wet: 0.1 });
    this.hiss({ f: 3600, to: 1600, q: 0.5, t: this.ac.currentTime + 0.1, a: 0.03, d: 0.1, v: v * 0.2, wet: 0.1 });
  }

  // ---- background ------------------------------------------------------------------

  setIsland(id) {
    this.island = id;
    const t = TUNES[id];
    if (!t) return;
    this.tune = t;
    if (!this.ac) return;
    for (const [k, b] of Object.entries(this.beds)) b.gain.setTargetAtTime(k === t.amb ? 1 : 0, this.ac.currentTime, 0.9);
    if (!this.beds[t.amb]) {
      const g = this.ac.createGain();
      g.gain.value = 0;
      g.connect(this.amb);
      BEDS[t.amb]?.(this.ac, this.noise, g);
      g.gain.setTargetAtTime(1, this.ac.currentTime, 0.9);
      this.beds[t.amb] = g;
    }
  }

  /** Called every frame: keeps a short tune going a little ahead of the clock. */
  update() {
    if (!this.live) return;
    const now = this.ac.currentTime;
    if (this.next < now - 0.5) this.next = now + 0.05;
    const T = this.tune;
    while (this.next < now + 0.18) {
      const b = this.beat;
      const bar = Math.floor(b / 8);
      const s = b % 8;
      const chord = [0, 3, 1, 4][bar % 4];
      const at = this.next;
      const deg = (n) => T.scale[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5);
      const r = Math.sin(b * 12.9898 + (bar % 8) * 4.1) * 43758.5453;
      const rnd = r - Math.floor(r);
      if (s === 0) this.play(this.hz(deg(chord) - 12), 0.7, 'pluck', at, this.music);
      if (s === 4) this.play(this.hz(deg(chord + 2) - 12), 0.45, 'pluck', at, this.music);
      if (rnd < T.fill * (s % 2 ? 0.55 : 1)) {
        const step = chord + [0, 2, 4, 1, 3, 5, 2, 4][(s + Math.floor(rnd * 9)) % 8];
        this.play(this.hz(deg(step)), 0.42 + (s % 4 === 0 ? 0.16 : 0), T.tone, at, this.music);
      }
      this.next += 30 / T.bpm;
      this.beat++;
    }
    if (T.amb === 'birds' && Math.random() < 0.0035) this.chirp(0.16);
    if (T.amb === 'lake' && Math.random() < 0.0025) this.croak(0.12);
    if (T.amb === 'hum' && Math.random() < 0.004) this.zap(0.1);
    if (T.amb === 'lava' && Math.random() < 0.006) this.tone({ f: 90 + Math.random() * 60, to: 200, d: 0.12, v: 0.09, pan: Math.random() - 0.5 });
  }
}

/** Looping noise beds, one per biome. */
const bed = (ac, noise, out, { type = 'lowpass', f = 500, q = 0.6, v = 0.1, rate = 0.12, depth = 0.6, sweep = 0 }) => {
  const s = ac.createBufferSource();
  s.buffer = noise;
  s.loop = true;
  const b = ac.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  const g = ac.createGain();
  g.gain.value = v * (1 - depth / 2);
  const l = ac.createOscillator();
  l.frequency.value = rate;
  const lg = ac.createGain();
  lg.gain.value = (v * depth) / 2;
  l.connect(lg).connect(g.gain);
  if (sweep) {
    const sg = ac.createGain();
    sg.gain.value = sweep;
    l.connect(sg).connect(b.frequency);
  }
  s.connect(b).connect(g).connect(out);
  s.start();
  l.start();
};
const drone = (ac, out, fs, v, type = 'sine') => {
  for (const f of fs) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const g = ac.createGain();
    g.gain.value = v / fs.length;
    o.connect(g).connect(out);
    o.start();
  }
};
const BEDS = {
  waves: (a, n, o) => {
    bed(a, n, o, { f: 620, v: 0.16, rate: 0.13, depth: 0.95, sweep: 260 });
    bed(a, n, o, { type: 'highpass', f: 3800, v: 0.014, rate: 0.13, depth: 0.95 });
  },
  space: (a, n, o) => {
    drone(a, o, [55, 82.4, 110.6], 0.09);
    bed(a, n, o, { f: 180, v: 0.1, rate: 0.05, depth: 0.5 });
  },
  hum: (a, n, o) => {
    drone(a, o, [60, 120.4, 180], 0.035, 'triangle');
    bed(a, n, o, { type: 'bandpass', f: 2600, q: 4, v: 0.02, rate: 0.3, depth: 0.8 });
  },
  birds: (a, n, o) => bed(a, n, o, { type: 'bandpass', f: 700, q: 0.4, v: 0.06, rate: 0.09, depth: 0.8, sweep: 200 }),
  lava: (a, n, o) => {
    bed(a, n, o, { f: 150, v: 0.4, rate: 0.21, depth: 0.6 });
    bed(a, n, o, { type: 'highpass', f: 5000, v: 0.012, rate: 0.4, depth: 0.7 });
  },
  lake: (a, n, o) => bed(a, n, o, { type: 'bandpass', f: 520, q: 0.7, v: 0.09, rate: 0.17, depth: 0.7, sweep: 120 }),
  wind: (a, n, o) => bed(a, n, o, { type: 'bandpass', f: 520, q: 2.2, v: 0.17, rate: 0.08, depth: 0.85, sweep: 240 }),
};
