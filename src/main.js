import '@fontsource-variable/rubik/wght.css';
import './ui/font.css';
import './ui/styles.css';
import './ui/cv.css';
import { Stage } from './core/stage.js';
import { Scroll } from './core/scroll.js';
import { Audio } from './core/audio.js';
import { Pointer } from './core/pointer.js';
import { Group } from './core/three.js';
import { Batch, cube } from './core/batch.js';
import { Spring, clamp, damp, ease, lerp } from './core/utils.js';
import { World } from './world/world.js';
import { Particles } from './world/particles.js';
import { Creatures } from './world/creatures.js';
import { BUILDERS } from './islands/index.js';
import { Hud } from './ui/hud.js';
import { GALLERY, ISLANDS } from './content.js';

const root = document.documentElement;
const Q = new URLSearchParams(location.search);
const plain = './resume.html';

boot().catch((e) => {
  // no WebGL (or something broke while building): the text version always works
  console.error(e);
  if (!import.meta.env.DEV) location.replace(plain);
});

async function boot() {
  history.scrollRestoration = 'manual';
  let font = Promise.all(['Rubik Variable', 'Blocks'].map((f) => document.fonts.load(`1em "${f}"`))).then(() => (font = null), () => {});
  // reduced: islands are simply there instead of flying in, and nothing shakes the view
  const ctx = { reduced: root.classList.contains('is-reduced'), quality: window.start.quality };
  const stage = (ctx.stage = new Stage(window.start));
  const audio = (ctx.audio = new Audio());
  const particles = (ctx.particles = stage.bits = new Particles(stage));
  const wide = !stage.portrait;
  ctx.burst = (isl, x, y, z, n, color, opts) => {
    if (!isl.near) return;
    const p = isl.group.position;
    particles.burst(p.x + x, y, p.z + z, n, color, opts);
  };
  const from = +Q.get('p') || Math.max(0, ISLANDS.findIndex((d) => `#${d.id}` === location.hash));

  // ---- build ---------------------------------------------------------------------------
  // Everything is built in short turns by the generators in `jobs`. Each island first says
  // where it wants to be. The one in view is then finished before anything is shown, and the
  // others a little at a time between frames, faster when one of them is in view already.
  const jobs = BUILDERS.map((b, i) => b.build(ctx, i));
  const islands = jobs.map((j) => j.next().value);
  const world = (ctx.world = new World(ctx, islands));
  const scroll = (ctx.scroll = new Scroll(document.getElementById('track')));
  const pointer = (ctx.pointer = new Pointer(ctx, world));
  const hud = (ctx.hud = new Hud(ctx, (i) => scroll.go(i)));
  const beasts = (ctx.creatures = new Creatures(ctx, world, ISLANDS.map((d) => d.creature)));
  const marks = pointerMarks();
  const extras = new Batch(stage, marks.root);
  extras.casts = false;
  const always = [world.sky, beasts.batch, extras].map((b) => {
    b.seen = true;
    return jobs.push(b.build()) - 1;
  });
  const work = (i, until = Infinity) => {
    while (jobs[i]) {
      if (jobs[i].next().done) {
        jobs[i] = null;
        if (islands[i]) finished(i);
      }
      if (performance.now() > until) return;
    }
  };
  let wanted = false;
  /** Is island i finished? If not, it is now in a hurry. */
  ctx.need = (i) => {
    if (!jobs[i]) return true;
    wanted = true;
    return false;
  };
  const finished = (i) => {
    list();
    beasts.place();
    if (world.live) hud.layout(world, [i]);
    if (i === 0) hud.linkCarousel(islands[0].carousel);
  };
  // nearest things first: whatever is hidden behind them is then skipped
  const list = () => {
    const ground = islands.filter((isl) => isl.built).map((isl) => isl.batch);
    stage.batches = [beasts.batch, ...ground, ...world.paths, extras, world.sky];
  };

  // ---- layout ------------------------------------------------------------------------
  function layout() {
    stage.resize();
    if (stage.portrait === wide) {
      // turned the phone round: the islands themselves are arranged differently
      location.reload();
      return;
    }
    document.documentElement.style.setProperty('--u', `${stage.ppu.toFixed(2)}px`);
    if (world.live) hud.layout(world, islands.keys());
    const gaps = [];
    const shifts = [];
    if (wide) islands.forEach(() => gaps.push(24));
    else {
      const size = islands.map((isl, i) => {
        const e = isl.extent(stage.upv);
        const f = isl.def.focus;
        isl.dock = e.down + 1.4;
        isl.tail = hud.dockHeight(i) / stage.ppu;
        const up = e.up + 3;
        const all = up + isl.dock + isl.tail + 62 / stage.ppu;
        // centred when it fits; otherwise it rests with its top in view and the rest scrolls past
        const view = stage.height / stage.ppu;
        // (the last one rests on its end, so nothing is left below the fold)
        const rest = all <= view ? all / 2 : i === islands.length - 1 ? all - view / 2 : view / 2;
        shifts.push(rest - up + f[0] * stage.upv.x + f[1] * stage.upv.z);
        return { all, rest };
      });
      for (let i = 0; i < size.length - 1; i++) gaps.push(size[i].all - size[i].rest + size[i + 1].rest);
    }
    world.layout(gaps, shifts, !wide);
    list();
    beasts.place();
    const { u } = scroll;
    scroll.setStops(world.stops.map((s) => s.v * stage.ppu), world.first);
    scroll.to(u, { now: true });
  }
  layout();
  scroll.go(from, { now: true });
  let stale = false;
  addEventListener('resize', () => (stale = true));
  addEventListener('hashchange', () => {
    const i = ISLANDS.findIndex((d) => `#${d.id}` === location.hash);
    if (i >= 0) scroll.go(i);
  });

  // ---- pointer feedback --------------------------------------------------------------
  const { corners, tile } = marks;

  const partHot = (i, k) => islands[i]?.hots.find((h) => h.part === k);
  let dwell = 0;
  ctx.onHover = (h) => {
    clearTimeout(dwell);
    if (!h || h.quiet || h.creature) return;
    audio.hover(h.note || h.part || 0);
    corners.k.x = 0.5;
    corners.k.v = 0;
    if (h.part !== undefined) dwell = setTimeout(() => hud.select(h.island.index, h.part), 130);
  };
  ctx.onPick = (h) => {
    if (h.creature || h.letter) return;
    audio.click();
    h.k?.kick(-7);
    if (h.part !== undefined) hud.select(h.island.index, h.part);
  };
  ctx.onChip = (i, k, on) => {
    const h = partHot(i, k);
    if (!h || h === pointer.hot) return;
    h.on = on;
    if (on) h.onEnter?.();
    else h.onLeave?.();
  };
  ctx.onPart = (i, k) => {
    islands[i]?.show?.(k);
    const h = partHot(i, k);
    if (!h) return;
    h.k.kick(9);
    h.onEnter?.();
  };
  ctx.onCollect = (i, quiet) => hud.collect(i, quiet);
  ctx.setMotion = (full) => {
    ctx.reduced = !full;
    root.classList.toggle('is-reduced', !full);
    localStorage.setItem('jc-motion', full ? 'full' : 'reduce');
    if (!full) return;
    audio.whoosh(0.7);
    islands[here].ripple(0, 0, 1.4);
  };
  ctx.onGround = (g) => {
    if (!g.isl) return;
    if (g.wet) {
      audio.splash(0.6);
      ctx.burst(g.isl, g.lx, 0, g.lz, 12, [0xffffff, 0xaef0ff], { speed: 2, up: 4.5, size: 0.13 });
      return;
    }
    audio.thud(0.6);
    g.isl.ripple(g.lx, g.lz, 0.55);
    ctx.burst(g.isl, g.lx, g.h, g.lz, 7, 0xffffff, { speed: 1.8, up: 2.6, size: 0.16, g: 6 });
  };
  ctx.onLand = (isl, c) => {
    if (ctx.reduced) return;
    const p = isl.group.position;
    // the very first island arrives with force: the view shakes and rubble flies
    if (isl.grand) {
      stage.shake = Math.min(1, stage.shake + 0.2);
      particles.burst(p.x + c.cx, 0.4, p.z + c.cz + 1.5, 5, [0xffffff, 0xe6cb98, 0xa9784f], { speed: 4.5, up: 9, size: 0.3, life: 1.1, g: 20, spread: 3 });
    }
    audio.thud(0.5, clamp((c.cx * stage.ppu) / stage.width, -0.7, 0.7));
    for (let i = 0; i < 3; i++)
      particles.burst(p.x + c.cx + (Math.random() - 0.5) * 4.6, 0.2, p.z + c.cz + 2.4, 1, 0xffffff, { speed: 1.2, up: 1.6, size: 0.34, g: 3 });
  };
  ctx.onRise = () => audio.whoosh(0.6);

  // ---- run -----------------------------------------------------------------------------
  let last = 0;
  let time = 0;
  let here = -1;
  let slow = 0;
  let count = 0;

  // and the view starts close by, then draws back to take it all in
  let intro = ctx.reduced ? 1 : 0;
  islands[from].grand = !ctx.reduced;

  function step(dt, ms, wall = dt) {
    time += dt;
    if (intro < 1) {
      intro = Math.min(1, intro + wall / 2.7);
      stage.zoom = 1 + (wide ? 0.6 : 0.3) * (1 - ease.inOutCubic(intro));
      if (intro < 0.6) stage.shake = Math.max(stage.shake, 0.22);
    }
    ctx.wall = wall;
    stage.time = time;
    scroll.update(ms, wall);
    const u = scroll.u;
    const [x, z] = world.at(u);
    stage.look(x, z, time);
    stage.mood(...world.moodAt(u));
    const n = world.isleAt(u);
    if (n !== here) {
      here = n;
      hud.setCurrent(n);
      audio.setIsland(ISLANDS[n].id);
    }
    pointer.cast();
    audio.pan = clamp((pointer.x / stage.width - 0.5) * 1.1, -0.6, 0.6);
    const h = pointer.hot;
    stage.hi = damp(stage.hi, h ? 1 : 0, 10, dt);
    // only things that do something when clicked, and the photos, say what they are
    hud.label(!h?.tip ? '' : typeof h.label === 'function' ? h.label() : h.label);
    corners.show(h && !h.quiet && !h.creature ? h : null, dt);
    const g = pointer.onGround;
    tile.visible = !!g?.isl && !h && !g.wet && !pointer.touch && !pointer.overUi && !pointer.away;
    if (tile.visible) {
      const q = g.isl.group.position;
      tile.position.set(q.x + (Math.floor(g.lx * 2) + 0.5) / 2, g.h + 0.03, q.z + (Math.floor(g.lz * 2) + 0.5) / 2);
    }
    world.update(dt, time, u);
    if (!asked && islands[0].built && islands[0].near) {
      asked = true;
      photos(islands[0].carousel);
    }
    beasts.update(dt, time, here);
    particles.update(dt, time);
    hud.update(world);
    audio.update();
  }

  function frame(ms) {
    requestAnimationFrame(frame);
    const raw = (ms - last) / 1000 || 0.016;
    last = ms;
    if (stale) {
      // phones resize a little whenever the address bar slides away; ignore that
      stale = false;
      if (stage.width !== stage.canvas.clientWidth || Math.abs(stage.height - innerHeight) > 90) layout();
    }
    step(Math.min(0.05, raw), ms, Math.min(0.25, raw));
    stage.render();
    // trade sharpness for speed on slower machines
    if (raw < 0.4) {
      slow = lerp(slow || raw, raw, 0.06);
      if (++count > 50 && slow > 0.024) {
        stage.setDpr(stage.dpr * 0.84);
        count = 0;
      }
    }
    // build the other islands in the gaps, nearest first
    if (left && ++warm > 3) {
      const i = order(here).find((k) => jobs[k]);
      if (i === undefined) left = false;
      else work(i, performance.now() + clamp(raw * 200, wanted ? 9 : 3, 40)); // more per frame when frames are few
      wanted = false;
    }
  }
  let asked = false; // for the photos
  let left = true;
  let warm = 0;
  const order = (u) => islands.map((_, k) => k).sort((a, b) => Math.abs(a - u - 0.1) - Math.abs(b - u - 0.1));

  // ---- start ---------------------------------------------------------------------------
  const blocks = [...document.querySelectorAll('#load li')];
  const { port1, port2 } = new MessageChannel(); // like a timer of 0 ms, but without the browser's 4 ms minimum
  const pause = () => new Promise((r) => ((port1.onmessage = r), port2.postMessage(0)));
  for (const i of [from, ...always])
    while (jobs[i]) {
      work(i, performance.now() + 14);
      blocks.shift()?.classList.add('is-on');
      await pause();
    }
  // the shaders have been compiling in the background all this time
  while (!stage.ready) await new Promise((r) => setTimeout(r, 2));
  world.live = true;
  last = performance.now();
  step(0.001, last);
  stage.render();
  document.body.prepend(stage.canvas);
  root.classList.replace('is-booting', 'is-ready');
  requestAnimationFrame(frame);
  // the graphics card can drop the page (sleep, a driver update): start again, unless it keeps doing it
  stage.canvas.addEventListener('webglcontextlost', () => (performance.now() > 8000 ? location.reload() : location.replace(plain)));
  // the flat text joins in once there is a picture
  setTimeout(() => {
    hud.layout(world, islands.keys());
    font?.then(layout); // text sizes change if the font was late
  });

  if (import.meta.env.DEV) {
    // test hook: run the world forward without drawing
    const ff = (s) => {
      for (let i = 0; i < s * 30; i++) step(1 / 30, performance.now());
      stage.render();
    };
    const isle = (id) => (typeof id === 'string' ? ISLANDS.findIndex((d) => d.id === id) : id);
    const go = (id) => {
      const i = isle(id);
      work(i);
      scroll.go(i, { now: true });
      ff(5);
    };
    const __step = (dt) => step(dt, performance.now());
    window.__p = { ctx, world, stage, scroll, islands, hud, beasts, pointer, ff, go, isle, jobs, work, ready: performance.now(), __step };
  }
}

/** What the page draws under the pointer: four corner marks, and a tile on bare ground. */
function pointerMarks() {
  const root = new Group();
  const g = new Group();
  const arms = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const c = new Group();
    const a = cube(0xffffff);
    a.scale.set(0.5, 0.1, 0.12);
    a.position.set(-sx * 0.19, 0, 0);
    const b = cube(0xffffff);
    b.scale.set(0.12, 0.1, 0.5);
    b.position.set(0, 0, -sz * 0.19);
    c.add(a, b);
    g.add(c);
    arms.push([c, sx, sz]);
  }
  g.visible = false;
  const k = new Spring(0, 300, 15);
  k.to = 1;
  const tile = cube(0xffffff, 0.38);
  tile.scale.set(0.5, 0.0001, 0.5);
  tile.visible = false;
  root.add(g, tile);
  const corners = {
    k,
    show(h, dt) {
      g.visible = !!h;
      if (!h) return;
      const s = k.step(dt);
      const p = h.island.group.position;
      const pad = 0.22 + (1 - s) * 0.8;
      for (const [c, sx, sz] of arms) {
        c.position.set(
          p.x + (sx < 0 ? h.min[0] - pad : h.max[0] + pad),
          h.min[1] + 0.08,
          p.z + (sz < 0 ? h.min[2] - pad : h.max[2] + pad)
        );
      }
    },
  };
  return { root, corners, tile };
}

/** Load the carousel photos, cropped to 4:3, away from the main thread. */
function photos(carousel) {
  GALLERY.forEach(async (it, i) => {
    try {
      let im = await createImageBitmap(await (await fetch(it.src)).blob());
      const { width: w, height: h } = im;
      const s = Math.min(w / 4, h / 3);
      if (w > 1000 || Math.abs(w / h - 4 / 3) > 0.01) {
        const size = Math.min(208, s);
        im = await createImageBitmap(im, (w - s * 4) / 2, (h - s * 3) / 2, s * 4, s * 3, { resizeWidth: size * 4, resizeHeight: size * 3, resizeQuality: 'high' });
      }
      carousel.setPicture(i, im);
    } catch {
      // a missing photo leaves its board plain
    }
  });
}
