import * as THREE from 'three';
import '@fontsource-variable/rubik/wght.css';
import './ui/styles.css';
import './ui/cv.css';
import { Stage } from './core/stage.js';
import { Scroll } from './core/scroll.js';
import { Audio } from './core/audio.js';
import { Pointer } from './core/pointer.js';
import { MAT, U, flat } from './core/materials.js';
import { Spring, clamp, damp, lerp } from './core/utils.js';
import { World } from './world/world.js';
import { Particles } from './world/particles.js';
import { Creatures } from './world/creatures.js';
import { BUILDERS } from './islands/index.js';
import { Hud } from './ui/hud.js';
import { GALLERY, ISLANDS } from './content.js';

const root = document.documentElement;
const Q = new URLSearchParams(location.search);
const reduced = root.classList.contains('is-reduced');
const small = Math.min(screen.width, screen.height) < 700;
const quality = Q.get('q') || (small || (navigator.hardwareConcurrency || 4) <= 4 ? 'mid' : 'high');
const plain = './resume.html';

boot().catch((e) => {
  // no WebGL (or something broke while building): the text version always works
  console.error(e);
  if (!import.meta.env.DEV) location.replace(plain);
});

async function boot() {
  history.scrollRestoration = 'manual';
  const ctx = { reduced, quality };
  const stage = (ctx.stage = new Stage(document.getElementById('gl'), { quality, dpr: +Q.get('dpr') || 0 }));
  const audio = (ctx.audio = new Audio());
  const particles = (ctx.particles = new Particles(stage.scene));
  const wide = !stage.portrait;
  ctx.burst = (isl, x, y, z, n, color, opts) => {
    if (reduced || !isl.near) return;
    const p = isl.group.position;
    particles.burst(p.x + x, y, p.z + z, n, color, opts);
  };

  // ---- build, one island per frame so the loading blocks can fill in -------------------
  const blocks = [...document.querySelectorAll('#load li')];
  const breathe = () => new Promise((r) => setTimeout(r));
  const islands = [];
  const built = [];
  for (const [i, b] of BUILDERS.entries()) {
    await breathe();
    const t0 = performance.now();
    islands.push(b.build(ctx, i));
    built.push(Math.round(performance.now() - t0));
    blocks[i]?.classList.add('is-on');
  }
  await breathe();

  const world = (ctx.world = new World(ctx, islands));
  const scroll = (ctx.scroll = new Scroll(document.getElementById('track'), { smooth: !reduced }));
  const pointer = (ctx.pointer = new Pointer(ctx, world));
  const hud = (ctx.hud = new Hud(ctx, (i) => scroll.go(i)));
  const beasts = (ctx.creatures = new Creatures(ctx, world, ISLANDS.map((d) => d.creature)));

  // ---- pictures ----------------------------------------------------------------------
  world.root.visible = true;
  islands.forEach((isl, i) => {
    const g = beasts.portrait(i);
    g.position.set(900, 0, 900);
    stage.scene.add(g);
    hud.setPortrait(i, stage.shoot({ x: 900, y: 0.55, z: 900, span: 1.9, w: 96, h: 96, mood: isl.def.mood, show: [g] }));
    g.removeFromParent();
  });
  const home = islands[0];
  if (home.carousel) {
    hud.linkCarousel(home.carousel);
    GALLERY.forEach((it, i) => {
      const put = (img) => {
        const t = new THREE.CanvasTexture(img);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        home.carousel.setPicture(i, t);
      };
      if (it.src) {
        const im = new Image();
        im.onload = () => put(cover(im, 832, 624));
        im.src = it.src;
        return;
      }
      const isl = islands.find((s) => s.shots?.[it.shot]);
      if (!isl) return;
      const s = isl.shots[it.shot];
      for (const o of islands) o.group.visible = o === isl;
      isl.expose(true);
      put(stage.shoot({ x: isl.group.position.x + s.x, y: s.y, z: isl.group.position.z + s.z, span: s.span, w: 832, h: 624, mood: isl.def.mood, show: [world.root] }));
      isl.expose(false);
    });
  }
  for (const c of world.clouds) c.m.visible = true;

  // ---- layout ------------------------------------------------------------------------
  function layout() {
    stage.resize();
    if (stage.portrait === wide) {
      // turned the phone round: the islands themselves are arranged differently
      location.reload();
      return;
    }
    hud.layout(world);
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
    beasts.place();
    const stops = [0];
    for (let i = 0; i < islands.length - 1; i++) stops.push(stops[i] + gaps[i] * stage.ppu);
    if (stops.length < 2) stops.push(1);
    const u = scroll.setStops(stops);
    scroll.go(u, { now: true });
  }
  const at = +Q.get('p') || Math.max(0, ISLANDS.findIndex((d) => `#${d.id}` === location.hash));
  scroll.u = at;
  layout();
  scroll.go(at, { now: true });
  addEventListener('hashchange', () => {
    const i = ISLANDS.findIndex((d) => `#${d.id}` === location.hash);
    if (i >= 0) scroll.go(i);
  });

  // ---- pointer feedback --------------------------------------------------------------
  const corners = brackets();
  stage.scene.add(corners.g);
  const tile = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5).rotateX(-Math.PI / 2), flat(0xffffff, { transparent: true, opacity: 0.38, depthWrite: false }));
  tile.visible = false;
  stage.scene.add(tile);

  const partHot = (i, k) => islands[i]?.hots.find((h) => h.part === k);
  let dwell = 0;
  ctx.onHover = (h) => {
    clearTimeout(dwell);
    if (!h || h.quiet) {
      hud.label('');
      return;
    }
    audio.hover(h.note || h.part || 0);
    const t = typeof h.label === 'function' ? h.label() : h.label;
    hud.label(t);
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
    const h = partHot(i, k);
    if (!h) return;
    h.k.kick(9);
    h.onEnter?.();
  };
  ctx.onCollect = (i) => hud.collect(i);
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
    if (reduced) return;
    const p = isl.group.position;
    stage.shake = Math.min(1, stage.shake + 0.1);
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

  function step(dt, ms, wall = dt) {
    time += dt;
    ctx.wall = wall;
    U.uTime.value = reduced ? 0 : time;
    scroll.update(ms);
    const u = scroll.u;
    const [x, z] = world.at(u);
    stage.look(x, z, time);
    stage.mood(...world.moodAt(u));
    const n = Math.round(u);
    if (n !== here) {
      here = n;
      hud.setCurrent(n);
      audio.setIsland(ISLANDS[n].id);
    }
    pointer.cast();
    audio.pan = clamp((pointer.x / stage.width - 0.5) * 1.1, -0.6, 0.6);
    const h = pointer.hot;
    U.uHi.value = damp(U.uHi.value, h ? 1 : 0, 10, dt);
    corners.show(h && !h.quiet && !h.creature ? h : null, dt);
    const g = pointer.onGround;
    tile.visible = !!g?.isl && !h && !g.wet && !pointer.touch && !pointer.overUi && !pointer.away;
    if (tile.visible) {
      const q = g.isl.group.position;
      tile.position.set(q.x + (Math.floor(g.lx * 2) + 0.5) / 2, g.h + 0.03, q.z + (Math.floor(g.lz * 2) + 0.5) / 2);
    }
    world.update(dt, time, u);
    beasts.update(dt, time, here);
    particles.update(dt, time);
    hud.update(world);
    audio.update();
  }

  function frame(ms) {
    requestAnimationFrame(frame);
    const raw = (ms - last) / 1000 || 0.016;
    last = ms;
    if (stage.width !== innerWidth || Math.abs(stage.height - innerHeight) > 90) layout();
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
  }

  world.live = true;
  root.classList.remove('is-booting');
  root.classList.add('is-ready');
  requestAnimationFrame((ms) => {
    last = ms;
    frame(ms);
  });

  if (import.meta.env.DEV) {
    // test hook: run the world forward without drawing
    const ff = (s) => {
      for (let i = 0; i < s * 30; i++) step(1 / 30, performance.now());
      stage.render();
    };
    const go = (i) => {
      scroll.go(i, { now: true });
      ff(5);
    };
    window.__p = { ctx, world, stage, scroll, islands, hud, beasts, pointer, ff, go, built, ready: performance.now(), THREE, MAT };
  }
}

/** Four corner marks that frame whatever the pointer is on. */
function brackets() {
  const g = new THREE.Group();
  const m = flat(0xffffff);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const arms = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const c = new THREE.Group();
    const a = new THREE.Mesh(box, m);
    a.scale.set(0.5, 0.1, 0.12);
    a.position.set(-sx * 0.19, 0, 0);
    const b = new THREE.Mesh(box, m);
    b.scale.set(0.12, 0.1, 0.5);
    b.position.set(0, 0, -sz * 0.19);
    c.add(a, b);
    g.add(c);
    arms.push([c, sx, sz]);
  }
  g.visible = false;
  const k = new Spring(0, 300, 15);
  k.to = 1;
  return {
    g,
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
}

function cover(im, w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const s = Math.max(w / im.width, h / im.height);
  c.getContext('2d').drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s);
  return c;
}
