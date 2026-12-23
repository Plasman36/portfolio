import Lenis from 'lenis';
import { clamp } from './utils.js';

/**
 * Turns the page scroll into one "line position" u:
 *   integer part  = station index
 *   fraction      = progress through that station
 * Station lengths come from real DOM spacers, so the native scrollbar,
 * keyboard, touch and deep links all keep working.
 */
export class Scroll {
  constructor({ track, smooth = true }) {
    this.track = track;
    this.spans = [...track.children];
    this.bounds = [];
    this.y = 0;
    this.u = 0;
    this.velocity = 0; // screens per second, signed
    this.lenis = null;

    if (smooth) {
      this.lenis = new Lenis({
        lerp: 0.085,
        wheelMultiplier: 0.9,
        smoothWheel: true,
        syncTouch: false,
      });
    }
    this.measure();
  }

  measure() {
    const limit = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    this.limit = limit;
    this.bounds = this.spans.map((s) => s.offsetTop);
    this.bounds.push(limit);
    this.lenis?.resize();
  }

  /** Call once per frame with the rAF timestamp (ms). */
  update(time, dt) {
    if (this.lenis) this.lenis.raf(time);
    const y = this.lenis ? this.lenis.scroll : window.scrollY;
    const vh = window.innerHeight || 1;
    const v = dt > 0 ? (y - this.y) / vh / dt : 0;
    this.velocity += (v - this.velocity) * Math.min(1, dt * 10);
    this.y = y;
    this.u = this.yToU(y);
  }

  yToU(y) {
    const b = this.bounds;
    const n = b.length - 1;
    if (y <= b[0]) return 0;
    if (y >= b[n]) return n;
    for (let i = 0; i < n; i++) {
      if (y < b[i + 1]) return i + (y - b[i]) / Math.max(1, b[i + 1] - b[i]);
    }
    return n;
  }

  uToY(u) {
    const b = this.bounds;
    const n = b.length - 1;
    const c = clamp(u, 0, n);
    const i = Math.min(n - 1, Math.floor(c));
    return b[i] + (c - i) * (b[i + 1] - b[i]);
  }

  /** Jump (immediate) or glide to a line position. */
  toU(u, { immediate = false, duration = 2.2 } = {}) {
    const y = this.uToY(u);
    if (this.lenis) {
      this.lenis.scrollTo(y, {
        immediate,
        duration,
        force: true,
        easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
      });
    } else {
      window.scrollTo({ top: y, behavior: immediate ? 'instant' : 'smooth' });
    }
    if (immediate) {
      this.y = y;
      this.u = this.yToU(y);
      this.velocity = 0;
    }
  }

  stop() {
    this.lenis?.stop();
  }
  start() {
    this.lenis?.start();
  }
}
