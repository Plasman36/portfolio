import * as THREE from 'three';
import { Kit } from '../kit.js';
import { rng } from '../../core/utils.js';

const XR = Math.PI / 2;

/** Half-extents of the protective cage, relative to the drone's centre. */
export const CAGE = { hx: 1.0, hz: 1.0, y0: -0.4, y1: 0.34 };

/**
 * The gunner drone: a 2 m x 2 m quad with a hopper, indexer, launcher and a
 * net cage. Built as separate parts so the station can explode and reassemble it.
 * Each part carries { away, win } - where it starts and when it flies in.
 */
export function buildDrone(mats) {
  const root = new THREE.Group();
  root.name = 'drone';
  const parts = [];
  const part = (name, fn, away, win, parent = root) => {
    const k = new Kit();
    fn(k);
    const g = k.build(mats);
    g.name = name;
    g.userData.away = new THREE.Vector3(...away);
    g.userData.win = win;
    g.userData.home = new THREE.Vector3();
    parent.add(g);
    parts.push(g);
    return g;
  };

  const M = 0.62; // motor offset on each axis

  // lower plate, battery, skids
  part(
    'lower',
    (k) => {
      k.cyl('carbon', 0.3, 0.012, 0, -0.05, 0, 0, Math.PI / 8, 0, 8);
      k.rbox('black', 0.2, 0.07, 0.34, 0.012, 0, -0.1, -0.02);
      k.box('orange', 0.202, 0.02, 0.06, 0, -0.1, -0.1);
      for (const sx of [-1, 1]) {
        k.tube('carbon', 0.012, [sx * 0.2, -0.06, 0.16], [sx * 0.3, -0.36, 0.2], 8);
        k.tube('carbon', 0.012, [sx * 0.2, -0.06, -0.16], [sx * 0.3, -0.36, -0.2], 8);
        k.capsule('rubber', 0.018, 0.62, sx * 0.3, -0.37, 0, XR, 0, 0);
      }
    },
    [0, -1.5, 0.3],
    [0.0, 0.3]
  );

  // four arms, each with motor, ESC and prop guard
  const corners = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];
  const props = [];
  corners.forEach(([sx, sz], i) => {
    const arm = part(
      `arm${i}`,
      (k) => {
        const mx = sx * M;
        const mz = sz * M;
        k.tube('carbon', 0.02, [sx * 0.1, 0, sz * 0.1], [mx, 0, mz], 10);
        k.cyl('alu', 0.062, 0.016, mx, 0.02, mz, 0, 0, 0, 16);
        k.cyl('black', 0.05, 0.05, mx, 0.052, mz, 0, 0, 0, 18);
        k.cyl('alu', 0.052, 0.012, mx, 0.082, mz, 0, 0, 0, 18);
        k.cyl('steel', 0.008, 0.03, mx, 0.1, mz, 0, 0, 0, 8);
        k.rbox('black', 0.06, 0.018, 0.11, 0.004, sx * 0.34, 0.026, sz * 0.34, 0, (sx * sz * Math.PI) / 4, 0);
        k.torus('carbon', 0.345, 0.011, mx, 0.03, mz, XR, 0, 0, 40);
        for (let s = 0; s < 3; s++) {
          const a = (s / 3) * Math.PI * 2 + (sx * sz > 0 ? 0.6 : -0.6);
          k.tube('carbon', 0.006, [mx + Math.cos(a) * 0.06, 0.012, mz + Math.sin(a) * 0.06], [mx + Math.cos(a) * 0.34, 0.03, mz + Math.sin(a) * 0.34], 6);
        }
      },
      [sx * 1.9, 0.5, sz * 1.9],
      [0.1 + i * 0.05, 0.42 + i * 0.05]
    );
    // navigation light at the arm tip
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), sz > 0 ? mats.glowOrange : mats.glowWhite);
    led.position.set(sx * (M + 0.05), -0.012, sz * (M + 0.05));
    arm.add(led);

    const prop = part(
      `prop${i}`,
      (k) => {
        k.box('black', 0.62, 0.004, 0.045, 0, 0, 0, 0.1, 0, 0);
        k.cyl('alu', 0.018, 0.016, 0, 0, 0, 0, 0, 0, 10);
      },
      [sx * 2.2, 1.6, sz * 2.2],
      [0.5 + i * 0.03, 0.72 + i * 0.03]
    );
    prop.userData.home.set(sx * M, 0.108, sz * M);
    prop.userData.dir = sx * sz;
    // translucent disc that fades in once the blade is too fast to see
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.31, 32),
      new THREE.MeshBasicMaterial({ color: 0x9aa4b0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })
    );
    disc.rotation.x = -XR;
    disc.position.copy(prop.userData.home);
    root.add(disc);
    prop.userData.disc = disc;
    props.push(prop);
  });

  // upper plate, flight stack, antennas
  part(
    'upper',
    (k) => {
      k.cyl('carbon', 0.3, 0.012, 0, 0.05, 0, 0, Math.PI / 8, 0, 8);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        k.cyl('alu', 0.008, 0.1, Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25, 0, 0, 0, 6);
      }
      k.rbox('pcb', 0.1, 0.03, 0.1, 0.004, 0.0, 0.0, -0.17);
      k.rbox('black', 0.07, 0.035, 0.05, 0.004, 0.14, 0.075, -0.14);
      k.cyl('black', 0.004, 0.2, 0.14, 0.18, -0.16, 0.2, 0, 0, 5);
      k.cyl('black', 0.004, 0.2, -0.14, 0.18, -0.16, 0.2, 0, 0, 5);
    },
    [0, 1.3, -0.4],
    [0.3, 0.6]
  );

  // gimbal and launcher, slung underneath
  const gimbal = new THREE.Group();
  gimbal.position.set(0, -0.19, 0.12);
  root.add(gimbal);
  const launcher = part(
    'launcher',
    (k) => {
      k.cyl('black', 0.05, 0.05, 0, 0.04, 0, 0, 0, 0, 16);
      k.rbox('alu', 0.2, 0.014, 0.05, 0.004, 0, 0.006, 0);
      for (const sx of [-1, 1]) k.rbox('alu', 0.014, 0.12, 0.05, 0.004, sx * 0.1, -0.05, 0);
      k.rbox('black', 0.13, 0.09, 0.2, 0.012, 0, -0.07, 0.03);
      k.cyl('steel', 0.017, 0.26, 0, -0.07, 0.24, XR, 0, 0, 12);
      k.cyl('black', 0.024, 0.05, 0, -0.07, 0.36, XR, 0, 0, 12);
      for (const sx of [-1, 1]) k.cyl('orange', 0.034, 0.03, sx * 0.082, -0.07, 0.07, 0, 0, XR, 16);
    },
    [0, -1.4, 1.6],
    [0.45, 0.8],
    gimbal
  );
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, -0.07, 0.39);
  launcher.add(muzzle);

  // indexer: the paddle wheel that meters balls out of the hopper
  const indexer = new THREE.Group();
  indexer.position.set(0, 0.105, 0.04);
  root.add(indexer);
  const wheel = part(
    'indexer',
    (k) => {
      k.cyl('orange', 0.03, 0.046, 0, 0, 0, 0, 0, 0, 14);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        k.rbox('orange', 0.085, 0.04, 0.012, 0.003, Math.cos(a) * 0.07, 0, Math.sin(a) * 0.07, 0, -a, 0);
      }
      k.cyl('steel', 0.012, 0.06, 0, 0.005, 0, 0, 0, 0, 8);
    },
    [1.5, 1.4, 0.8],
    [0.55, 0.85],
    indexer
  );
  part(
    'indexer-housing',
    (k) => {
      k.cyl('alu', 0.125, 0.008, 0, 0.076, 0.04, 0, 0, 0, 28);
      k.torus('alu', 0.122, 0.006, 0, 0.13, 0.04, XR, 0, 0, 32);
      k.cyl('black', 0.03, 0.04, 0.0, 0.07, -0.05, 0, 0, 0, 12); // drive motor
    },
    [1.2, 1.1, 0.6],
    [0.52, 0.82]
  );

  // feed tube from the indexer down to the launcher
  part(
    'feed',
    (k) => {
      k.tube('glass', 0.016, [0.085, 0.085, 0.085], [0.085, -0.02, 0.1], 10);
      k.tube('glass', 0.016, [0.085, -0.02, 0.1], [0.0, -0.2, 0.14], 10);
      k.torus('alu', 0.018, 0.004, 0.085, 0.07, 0.085, XR, 0, 0, 14);
    },
    [-1.4, 0.2, 1.4],
    [0.6, 0.9]
  );

  // six hopper designs: heavy first attempts on the left, the final one on the right
  const hoppers = [];
  const hopperSlot = new THREE.Vector3(0, 0.135, 0.04);
  const hopper = (fn) => {
    const k = new Kit();
    fn(k);
    const g = k.build(mats);
    g.position.copy(hopperSlot);
    g.visible = false;
    root.add(g);
    hoppers.push(g);
    return g;
  };
  hopper((k) => {
    // v1: a tall solid bin
    k.cyl('grey', 0.2, 0.32, 0, 0.16, 0, 0, 0, 0, 20);
    k.cyl('steelDark', 0.21, 0.02, 0, 0.33, 0, 0, 0, 0, 20);
    for (let i = 0; i < 4; i++) k.box('steelDark', 0.02, 0.32, 0.02, Math.cos(i * XR) * 0.2, 0.16, Math.sin(i * XR) * 0.2);
  });
  hopper((k) => {
    // v2: boxed, with a bolted lid
    k.rbox('grey', 0.36, 0.26, 0.36, 0.02, 0, 0.13, 0);
    k.rbox('steelDark', 0.38, 0.02, 0.38, 0.008, 0, 0.27, 0);
    k.box('steelDark', 0.37, 0.03, 0.03, 0, 0.14, 0.18);
  });
  hopper((k) => {
    // v3: a funnel
    k.cyl('white', 0.09, 0.2, 0, 0.1, 0, 0, 0, 0, 24, 0.2);
    k.cyl('white', 0.2, 0.08, 0, 0.24, 0, 0, 0, 0, 24);
    k.torus('steelDark', 0.2, 0.008, 0, 0.28, 0, XR, 0, 0, 28);
  });
  hopper((k) => {
    // v4: thinner walls, ribs for stiffness
    k.cyl('white', 0.13, 0.2, 0, 0.1, 0, 0, 0, 0, 24, 0.19);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.box('white', 0.008, 0.19, 0.03, Math.cos(a) * 0.165, 0.1, Math.sin(a) * 0.165, 0, -a + XR, 0.3 * 0);
    }
    k.torus('white', 0.19, 0.006, 0, 0.2, 0, XR, 0, 0, 28);
  });
  hopper((k) => {
    // v5: a shallow bowl, clear walls
    k.cyl('glass', 0.13, 0.13, 0, 0.065, 0, 0, 0, 0, 24, 0.2);
    k.torus('white', 0.2, 0.006, 0, 0.13, 0, XR, 0, 0, 28);
    k.torus('white', 0.13, 0.006, 0, 0.0, 0, XR, 0, 0, 24);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      k.tube('white', 0.005, [Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13], [Math.cos(a) * 0.2, 0.13, Math.sin(a) * 0.2], 5);
    }
  });
  hopper((k) => {
    // v6: the one that flew. A skeletal cage with a film wall and a low lid.
    k.cyl('glass', 0.125, 0.11, 0, 0.055, 0, 0, 0, 0, 28, 0.185);
    k.torus('orange', 0.186, 0.006, 0, 0.11, 0, XR, 0, 0, 32);
    k.torus('carbon', 0.126, 0.005, 0, 0.0, 0, XR, 0, 0, 24);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3;
      k.tube('carbon', 0.004, [Math.cos(a) * 0.126, 0, Math.sin(a) * 0.126], [Math.cos(a) * 0.186, 0.11, Math.sin(a) * 0.186], 5);
    }
  });

  // balls resting in the hopper
  const rand = rng(31);
  const ballGeo = new THREE.SphereGeometry(0.0085, 10, 8);
  const pile = new THREE.InstancedMesh(ballGeo, mats.glowOrangeSoft, 90);
  const m = new THREE.Matrix4();
  for (let i = 0; i < pile.count; i++) {
    const layer = Math.floor(i / 30);
    const r = Math.sqrt(rand()) * (0.105 + layer * 0.022);
    const a = rand() * Math.PI * 2;
    m.makeTranslation(Math.cos(a) * r, 0.012 + layer * 0.019 + rand() * 0.008, Math.sin(a) * r);
    pile.setMatrixAt(i, m);
  }
  pile.position.copy(hopperSlot);
  pile.visible = false;
  root.add(pile);

  // cage frame
  const { hx, hz, y0, y1 } = CAGE;
  const cage = part(
    'cage',
    (k) => {
      for (const y of [y0, y1]) {
        for (const s of [-1, 1]) {
          k.tube('carbon', 0.012, [-hx, y, s * hz], [hx, y, s * hz], 8);
          k.tube('carbon', 0.012, [s * hx, y, -hz], [s * hx, y, hz], 8);
        }
      }
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          k.tube('carbon', 0.012, [sx * hx, y0, sz * hz], [sx * hx, y1, sz * hz], 8);
          k.sphere('orange', 0.026, sx * hx, y1, sz * hz, 10);
          k.sphere('orange', 0.026, sx * hx, y0, sz * hz, 10);
          k.tube('carbon', 0.008, [sx * M * 1.1, 0.03, sz * M * 1.1], [sx * hx, y1, sz * hz], 6);
          k.tube('carbon', 0.008, [sx * M * 1.1, 0.0, sz * M * 1.1], [sx * hx, y0, sz * hz], 6);
        }
      }
    },
    [0, 2.4, 0],
    [0, 1]
  );
  cage.userData.manual = true; // the station times this one itself

  return { root, parts, props, gimbal, launcher, muzzle, indexer, wheel, hoppers, hopperSlot, pile, cage };
}

/**
 * One panel of tensioned netting. Unlit, drawn as fine cord; it can roll out
 * (uDeploy) and ripples around the last impact (uHit: u, v in metres, start time).
 */
export function makeNetPanel(w, h, ctx) {
  const uniforms = {
    uTime: ctx.uTime,
    uDeploy: { value: 0 },
    uHit: { value: new THREE.Vector3(0, 0, -100) },
    uSize: { value: new THREE.Vector2(w, h) },
    uFlash: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uHit;
      uniform vec2 uSize;
      varying vec2 vM;
      varying float vWave;
      void main() {
        vM = uv * uSize;
        float age = uTime - uHit.z;
        float r = distance(vM, uHit.xy);
        float env = exp(-age * 2.4) * exp(-r * 1.6) * step(0.0, age);
        // pinned at the frame, free in the middle
        vec2 e = min(uv, 1.0 - uv) * uSize;
        float pin = smoothstep(0.0, 0.25, min(e.x, e.y));
        float wave = sin(r * 15.0 - age * 22.0) * env;
        float bulge = exp(-r * r * 5.0) * exp(-age * 5.0) * step(0.0, age);
        vWave = (abs(wave) + bulge * 2.0) * pin;
        vec3 p = position + normal * -(wave * 0.07 + bulge * 0.22) * pin;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uDeploy;
      uniform float uFlash;
      uniform vec2 uSize;
      varying vec2 vM;
      varying float vWave;
      void main() {
        if (vM.x / uSize.x > uDeploy) discard;
        vec2 g = vM / 0.07;
        // diamond mesh: two families of diagonal cords
        vec2 d = vec2(g.x + g.y, g.x - g.y);
        vec2 f = abs(fract(d) - 0.5);
        vec2 fw = fwidth(d);
        vec2 l = 1.0 - smoothstep(fw * 0.6, fw * 1.6, f);
        float line = max(l.x, l.y);
        float veil = clamp(1.0 - max(fw.x, fw.y) * 1.4, 0.0, 1.0);
        float a = mix(0.07, line * 0.5, veil);
        float edge = smoothstep(uDeploy - 0.04, uDeploy, vM.x / uSize.x);
        vec3 c = vec3(0.42, 0.45, 0.5) + vec3(4.0, 1.4, 0.4) * (vWave * 1.4 + edge * 2.0 + uFlash);
        gl_FragColor = vec4(c, a + vWave * 0.3 + edge * 0.5);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 28, 14), mat);
  mesh.userData.uniforms = uniforms;
  mesh.renderOrder = 5;
  return mesh;
}
