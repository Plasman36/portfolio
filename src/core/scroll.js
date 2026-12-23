import Lenis from 'lenis';
import { clamp } from './utils.js';

/**
 * Turns page scroll into a position along the island chain: whole numbers are islands,
 * fractions are the way between them. The page has real height, so the scrollbar,
 * keyboard and touch all behave normally.
 */
export class Scroll {
  constructor(track, { smooth = true } = {}) {
    this.track = track;
    this.y = 0;
    this.u = 0;
    this.stops = [0, 1];
    this.lenis = smooth ? new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true, syncTouch: false }) : null;
  }
  /** stops: scroll offset in pixels at which each island is centred. */
  setStops(stops) {
    const u = this.u;
    this.stops = stops;
    this.track.style.height = `${Math.ceil(stops[stops.length - 1] + window.innerHeight)}px`;
    this.lenis?.resize();
    return u;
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
  update(ms) {
    this.lenis?.raf(ms);
    this.y = this.lenis ? this.lenis.animatedScroll : window.scrollY;
    this.u = this.toU(this.y);
  }
  go(u, { now = false } = {}) {
    const y = this.toY(u);
    if (this.lenis) {
      const far = Math.abs(u - this.u);
      this.lenis.scrollTo(y, {
        immediate: now,
        force: true,
        duration: clamp(0.9 + far * 0.45, 0.9, 3.4),
        easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
      });
    } else window.scrollTo({ top: y, behavior: 'instant' });
    if (now) {
      this.y = y;
      this.u = u;
    }
  }
  stop() {
    this.lenis?.stop();
  }
  start() {
    this.lenis?.start();
  }
}
