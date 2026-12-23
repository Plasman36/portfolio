import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import './ui/styles.css';

import * as THREE from 'three';
import { Gfx, detectTier, hasWebGL2 } from './core/gfx.js';
import { Scroll } from './core/scroll.js';
import { Rig } from './core/rig.js';
import { AudioEngine } from './core/audio.js';
import { clamp, range } from './core/utils.js';
import { STATIONS } from './content.js';
import { createMaterials, PALETTE } from './world/materials.js';
import { Hall, Floor, buildEnvironment, LINE, stationZ } from './world/hall.js';
import { Line, gateZ } from './world/line.js';
import { Lights } from './world/lights.js';
import { Sparks, Dust } from './world/particles.js';
import { STATION_CLASSES } from './world/stations/index.js';
import { Hud, renderPlain } from './ui/hud.js';

const params = new URLSearchParams(location.search);
// ?motion=full|reduce overrides the system setting (handy when testing either mode)
const REDUCED = params.has('motion') ? params.get('motion') === 'reduce' : matchMedia('(prefers-reduced-motion: reduce)').matches;
// ?q=<tier> or ?dpr=<n> pins quality, so the adaptive resolution stays out of the way
const PINNED = params.has('q') || params.has('dpr');
const JUMP = params.has('p') ? parseFloat(params.get('p')) : null;
const html = document.documentElement;

// Reduced motion is honoured by default; this link lets a visitor opt in to (or back out of) the full ride.
const SYSTEM_REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const motionLink = document.getElementById('motion-link');
if (motionLink && (SYSTEM_REDUCED || params.has('motion'))) {
  const q = new URLSearchParams(location.search);
  q.set('motion', REDUCED ? 'full' : 'reduce');
  q.delete('plain');
  motionLink.href = '?' + q.toString();
  motionLink.textContent = REDUCED ? 'Full motion' : 'Reduce motion';
  motionLink.hidden = false;
  // the start screen says why the ride is calm, and offers the way out
  const note = document.getElementById('loader-motion');
  if (note && REDUCED) {
    note.querySelector('a').href = motionLink.href;
    note.dataset.show = '1';
  }
}

// rAF, but never stalls if the tab is in the background while loading
const nextFrame = () =>
  new Promise((r) => {
    let done = false;
    const go = () => {
      if (!done) {
        done = true;
        r();
      }
    };
    requestAnimationFrame(go);
    setTimeout(go, 60);
  });

if (params.has('plain') || !hasWebGL2()) {
  renderPlain({ canRun3d: hasWebGL2() });
} else {
  boot().catch((err) => {
    console.error('[line] failed to start, falling back to plain view', err);
    renderPlain({ canRun3d: false });
  });
}

async function boot() {
  html.classList.add('is-locked');
  const loaderEl = document.getElementById('loader');
  const countEl = document.getElementById('loader-count');
  const statusEl = document.getElementById('loader-status');
  let shown = 0;
  let goal = 0;
  const progress = (p, label) => {
    goal = p;
    if (label) statusEl.textContent = label;
  };
  const countTimer = setInterval(() => {
    shown += Math.max(1, (goal - shown) * 0.2);
    shown = Math.min(goal, shown);
    countEl.textContent = String(Math.round(shown)).padStart(3, '0');
  }, 30);

  // scroll track: one spacer per station
  const track = document.getElementById('track');
  for (const s of STATIONS) {
    const d = document.createElement('div');
    d.style.height = `${s.len * 100}vh`;
    track.appendChild(d);
  }

  const canvas = document.getElementById('gl');
  const tierName = detectTier();
  const gfx = new Gfx(canvas, tierName);
  if (params.has('dpr')) gfx.setDpr(clamp(parseFloat(params.get('dpr')) || 1, 0.5, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.bg);
  scene.fog = new THREE.FogExp2(PALETTE.fog, 0.0205);
  const camera = new THREE.PerspectiveCamera(40, gfx.width / gfx.height, 0.1, 420);
  camera.layers.enable(1); // layer 1: things the floor mirror should skip

  progress(6, 'Pouring the floor');
  await nextFrame();

  const { mats, tex } = createMaterials();
  scene.environment = buildEnvironment(gfx.renderer);
  scene.environmentIntensity = 0.55;

  const audio = new AudioEngine();
  const pointer = { x: 0, y: 0, down: false, moved: 0 };
  const ctx = {
    scene,
    camera,
    gfx,
    mats,
    tex,
    tier: gfx.tier,
    audio,
    pointer,
    reduced: REDUCED,
    time: 0,
    dt: 0,
    velocity: 0,
    intro: 0,
    mix: { servo: 0, servoPitch: 0.5, weld: 0, rotor: 0 },
    // shared uniforms: every particle shader reads the same clock and point scale
    uTime: { value: 0 },
    uPointScale: { value: 1000 },
  };

  const hall = new Hall(ctx);
  scene.add(hall.group);
  const floor = new Floor(ctx);
  scene.add(floor.mesh);
  const line = new Line(ctx);
  scene.add(line.group);
  ctx.hall = hall;
  ctx.line = line;

  const sparks = new Sparks(ctx);
  scene.add(sparks.object);
  ctx.sparks = sparks;
  const dust = new Dust(ctx);
  scene.add(dust.object);

  progress(18, 'Raising the steel');
  await nextFrame();

  const rig = new Rig(camera);
  ctx.rig = rig;

  const labels = ['Casting the letters', 'Loading the tool wall', 'Assembling the drone', 'Stacking the blocks', 'Wiring the hand', 'Training the bots', 'Opening the dock'];
  const stations = [];
  for (let i = 0; i < STATION_CLASSES.length; i++) {
    progress(18 + ((i + 1) / STATION_CLASSES.length) * 56, labels[i]);
    await nextFrame();
    const s = new STATION_CLASSES[i](ctx, i);
    if (s.init) await s.init();
    scene.add(s.group);
    stations.push(s);
    rig.addShots(i, s.origin, s.shots());
  }
  ctx.stations = stations;
  rig.finalize(camera.aspect);

  const lights = new Lights(scene, stations, gfx.tier);
  ctx.lights = lights;

  progress(80, 'Painting the signs');
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('800 64px "Archivo Variable"'),
        document.fonts.load('500 32px "Geist Mono Variable"'),
        document.fonts.ready,
      ]),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {
    /* fall back to system fonts on the signs */
  }
  line.addSigns();
  for (const s of stations) s.addFloorMark();
  for (const s of stations) s.onFonts?.();

  progress(88, 'Warming the lamps');
  await nextFrame();
  gfx.setup(scene, camera);
  floor.resize(gfx.width, gfx.height, gfx.dpr);

  const scroll = new Scroll({ track, smooth: !REDUCED });
  scroll.stop();

  const hud = new Hud({
    onNav: (k) => {
      const target = k === 0 ? 0 : k + 0.1;
      const far = Math.abs(target - scroll.u);
      scroll.toU(target, { immediate: REDUCED, duration: clamp(1.1 + far * 0.55, 1.2, 3.4) });
      audio.play('confirm');
    },
    onSound: () => {
      if (!audio.ready) audio.init();
      audio.setEnabled(!audio.enabled);
      hud.setSound(audio.enabled);
    },
    onTick: (name) => audio.play(name),
  });

  // compile every shader up front so the first scroll is smooth
  camera.position.set(0, 3, 14);
  camera.lookAt(0, 2, 0);
  try {
    await gfx.renderer.compileAsync(scene, camera);
  } catch {
    /* older drivers: shaders compile lazily instead */
  }
  floor.render(gfx.renderer, scene, camera);
  gfx.render(0.016);

  // ------------------------------------------------------------------ state
  const zones = new Array(LINE.count).fill(false);
  const powerZone = (k, time, instant) => {
    if (zones[k]) return;
    zones[k] = true;
    const zHi = k === 0 ? LINE.zStart : stationZ(k) + LINE.spacing / 2;
    const zLo = k === LINE.count - 1 ? LINE.zEnd : stationZ(k) - LINE.spacing / 2;
    const times = hall.powerBank(zHi, zLo, time, { instant });
    if (!instant) {
      const seen = new Set();
      for (const t0 of times) {
        const key = Math.round(t0 * 20);
        if (seen.has(key)) continue;
        seen.add(key);
        audio.play('power', { delay: Math.max(0, t0 - time), gain: 0.8 });
      }
    }
  };

  let state = 'loading'; // loading -> ready -> intro -> live
  let introStart = 0;
  let prevU = 0;
  let prevStation = -1;
  let prevCamZ = 0;
  let snap = false; // debug jumps land instantly
  let free = null;

  const goLive = (instant) => {
    state = 'live';
    ctx.intro = 1;
    html.classList.remove('is-booting', 'is-locked');
    scroll.start();
    hud.enabled = true;
    if (instant) loaderEl.hidden = true;
  };

  const startIntro = (withSound) => {
    if (state !== 'ready') return;
    if (withSound) {
      audio.init();
      audio.setEnabled(true);
      hud.setSound(true);
    }
    loaderEl.classList.add('is-open');
    audio.play('shutter');
    setTimeout(() => (loaderEl.hidden = true), 1500);
    state = 'intro';
    introStart = performance.now() / 1000;
    if (REDUCED) {
      powerZone(0, introStart, true);
      goLive(false);
    }
  };

  document.getElementById('start-sound').addEventListener('click', () => startIntro(true));
  document.getElementById('start-muted').addEventListener('click', () => startIntro(false));

  // ------------------------------------------------------------------ input
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
    pointer.moved = performance.now();
  });
  canvas.addEventListener('pointerdown', (e) => {
    pointer.down = true;
    for (const s of stations) if (s.active) s.onPointerDown?.(e);
  });
  window.addEventListener('pointerup', () => (pointer.down = false));

  let resizeTimer = 0;
  const onResize = () => {
    scroll.measure();
    // a phone's address bar fires resize without changing the canvas: nothing to rebuild
    if (!gfx.measure()) return;
    camera.aspect = gfx.width / gfx.height;
    camera.updateProjectionMatrix();
    gfx.resize();
    floor.resize(gfx.width, gfx.height, gfx.dpr);
    rig.finalize(camera.aspect);
  };
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(onResize, 120);
  });

  // ------------------------------------------------------------------ loop
  let last = performance.now();
  let slow = 0;
  let fast = 0;
  let acc = 0;
  let frames = 0;

  function frame(ms) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (ms - last) / 1000));
    const rawDt = (ms - last) / 1000;
    last = ms;
    const time = ms / 1000;
    ctx.time = time;
    ctx.dt = dt;
    ctx.uTime.value = time;
    ctx.uPointScale.value = canvas.height / (2 * Math.tan((camera.fov * Math.PI) / 360));

    scroll.update(ms, dt);
    const u = scroll.u;
    const jumped = Math.abs(u - prevU) > 0.4 || snap;
    snap = false;
    prevU = u;
    ctx.velocity = scroll.velocity;
    ctx.u = u;

    if (state === 'intro') {
      const e = time - introStart;
      if (e > 0.45) powerZone(0, time, false);
      ctx.intro = clamp((e - 0.7) / 3.6);
      if (e > 3.9) goLive(false);
    }

    // bring each bank of lights up as the camera heads toward it
    if (state === 'live') {
      for (let k = 0; k < LINE.count; k++) {
        if (!zones[k] && u > k - 0.14) powerZone(k, time, jumped || u > k + 0.2);
      }
    }
    hall.update(time);
    floor.uniforms.uPowerZ.value = hall.powerZ;

    ctx.mix.servo = 0;
    ctx.mix.weld = 0;
    ctx.mix.rotor = 0;

    const camZ = camera.position.z;
    line.update(dt, time, scroll.velocity, camZ);

    for (let i = 0; i < stations.length; i++) {
      const s = stations[i];
      const t = u - i;
      const near = t > -0.62 && t < 1.5;
      s.group.visible = Math.abs(s.origin.z - camZ) < 160;
      s.setActive(near);
      if (near) {
        s.cues.muted = jumped;
        s.update(t, dt, time);
      }
    }

    rig.update(u, dt, time, {
      velocity: scroll.velocity,
      pointer,
      immediate: jumped || state !== 'live',
      calm: REDUCED,
    });
    if (free) {
      // debug: park the camera in station-local coordinates (see window.__line.view)
      const o = stations[free.k].origin;
      camera.position.set(free.p[0] + o.x, free.p[1] + o.y, free.p[2] + o.z);
      camera.lookAt(free.l[0] + o.x, free.l[1] + o.y, free.l[2] + o.z);
      camera.fov = free.fov || 40;
      camera.updateProjectionMatrix();
    }
    lights.update(u, camera.position.z, hall.powerZ, time, dt);
    sparks.update(dt);
    dust.update(dt, time, camera, scroll.velocity);
    gfx.setKinetic(REDUCED ? 0 : rig.kinetic);

    // one-shots tied to where the camera is
    const speed = Math.abs(scroll.velocity);
    let rush = 0;
    for (let k = 0; k < LINE.count - 1; k++) {
      const gz = gateZ(k);
      rush = Math.max(rush, clamp(1 - Math.abs(camera.position.z - gz) / 9));
      if (!jumped && (prevCamZ - gz) * (camera.position.z - gz) < 0) audio.play('whoosh');
    }
    prevCamZ = camera.position.z;
    const stationNow = clamp(Math.floor(u + 0.06), 0, LINE.count - 1);
    if (stationNow !== prevStation) {
      if (prevStation >= 0 && state === 'live') audio.play('chime', { rate: 1 + (stationNow % 3) * 0.12 });
      audio.chord(stationNow);
      prevStation = stationNow;
    }
    audio.mix({
      belt: clamp(speed / 2.4),
      rush: rush * clamp(0.25 + speed * 0.6),
      servo: clamp(ctx.mix.servo),
      servoPitch: ctx.mix.servoPitch,
      weld: clamp(ctx.mix.weld),
      rotor: clamp(ctx.mix.rotor),
    });

    floor.render(gfx.renderer, scene, camera);
    gfx.render(dt);
    hud.update(u, line.speed);

    // adaptive resolution: trade pixels for frame rate, never the other way round too eagerly
    if (!PINNED && !document.hidden && rawDt < 0.25) {
      acc += rawDt;
      frames++;
      if (frames >= 50) {
        const avg = acc / frames;
        acc = 0;
        frames = 0;
        if (avg > 1 / 44) {
          fast = 0;
          if (++slow >= 2) {
            slow = 0;
            gfx.setDpr(Math.max(0.7, gfx.dpr - 0.15));
            floor.resize(gfx.width, gfx.height, gfx.dpr);
          }
        } else if (avg < 1 / 57) {
          slow = 0;
          const cap = Math.min(window.devicePixelRatio || 1, gfx.tier.dpr);
          if (++fast >= 6 && gfx.dpr < cap) {
            fast = 0;
            gfx.setDpr(Math.min(cap, gfx.dpr + 0.1));
            floor.resize(gfx.width, gfx.height, gfx.dpr);
          }
        }
      }
    }
  }

  // ------------------------------------------------------------------ go
  window.__line = { scroll, rig, gfx, hall, line, stations, scene, camera, ctx, to: (v) => {
      snap = true;
      scroll.toU(v, { immediate: true });
    },
    view: (k, p, l, fov) => {
      free = p ? { k, p, l, fov } : null;
    },
  };

  clearInterval(countTimer);
  countEl.textContent = '100';
  if (JUMP !== null && !Number.isNaN(JUMP)) {
    // deep link (also how the site is tested): skip the intro and land mid-line
    const now = performance.now() / 1000;
    for (let k = 0; k <= Math.min(LINE.count - 1, Math.floor(JUMP + 0.2)); k++) powerZone(k, now, true);
    goLive(true);
    scroll.toU(JUMP, { immediate: true });
    prevU = scroll.u;
    snap = true; // land on the shot instead of flying there from the origin
  } else {
    state = 'ready';
    statusEl.textContent = 'Line ready';
    document.getElementById('loader-actions').hidden = false;
    document.getElementById('loader-note').hidden = false;
    const motionNote = document.getElementById('loader-motion');
    if (motionNote.dataset.show) motionNote.hidden = false;
    document.getElementById('start-sound').focus({ preventScroll: true });
  }
  requestAnimationFrame(frame);
}
