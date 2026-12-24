import Lenis from 'lenis';
import { clamp, damp } from './utils.js';

/**
 * Turns page scroll into a position along the chain of stops: whole numbers are stops,
 * fractions are the way between them. An island has one stop, or two when it is long enough
 * to scroll along. The page has real height, so the scrollbar, keyboard and touch all behave
 * normally.
 */
export class Scroll {
  constructor(track) {
    this.track = track;
    this.y = 0;
    this.u = 0;
    this.stops = [0, 1];
    this.first = [0, 1];
    // The visitor drives this motion themselves, so it stays smooth in calm mode too.
    this.lenis = new Lenis({ lerp: 0.1, smoothWheel: true, syncTouch: false, respectReducedMotion: false });
    this.finger = matchMedia('(hover: none)').matches; // the view has to stick to a finger
  }
  /** stops: scroll offset in pixels of each stop. first: the stop each island begins at. */
  setStops(stops, first) {
    this.stops = stops;
    this.first = first;
    this.track.style.height = `${Math.ceil(stops[stops.length - 1] + window.innerHeight)}px`;
    this.lenis.resize();
  }
  toY(u) {
    const s = this.stops;
    const c = clamp(u, 0, s.length - 1);
    const i = Math.min(s.length - 2, Math.floor(c));
    return s[i] + (c - i) * (s[i + 1] - s[i]);
  }
  toU(y) {
    const s = this.stops;
    for (let i = 0; i < s.length - 1; i++) if (y < s[i + 1]) return i + Math.max(0, y - s[i]) / (s[i + 1] - s[i]);
    return s.length - 1;
  }
  update(ms, dt) {
    this.lenis.raf(ms);
    const to = this.lenis.animatedScroll;
    // a second, short ease on top rounds off the start of every wheel step and key press
    this.y = this.finger || Math.abs(to - this.y) < 0.05 ? to : damp(this.y, to, 13, dt);
    this.u = this.toU(this.y);
  }
  /** Glide to island i. */
  go(i, o) {
    this.to(this.first[i], o);
  }
  to(u, { now = false } = {}) {
    const y = this.toY(u);
    const far = Math.abs(u - this.u);
    this.lenis.scrollTo(y, {
      immediate: now,
      force: true,
      duration: clamp(0.9 + far * 0.45, 0.9, 3.4),
      easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    });
    if (now) {
      this.y = y;
      this.u = u;
    }
  }
  stop() {
    this.lenis.stop();
  }
  start() {
    this.lenis.start();
  }
}
