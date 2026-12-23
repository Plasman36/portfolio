import * as THREE from 'three';
import { rng } from '../core/utils.js';

export const PALETTE = {
  bg: 0x06080a,
  fog: 0x080b0f,
  accent: 0xff6a1f,
  ink: 0xeef0f2,
};

export const FONT_DISPLAY = '"Archivo Variable", "Archivo", system-ui, sans-serif';
export const FONT_MONO = '"Geist Mono Variable", ui-monospace, monospace';

/** Tileable multi-octave value noise. R: fine grain, G: broad wear, B: streaks. */
export function noiseTexture(size = 256, seed = 11) {
  const rand = rng(seed);
  const lattice = (n) => {
    const a = new Float32Array(n * n);
    for (let i = 0; i < a.length; i++) a[i] = rand();
    return a;
  };
  const sample = (grid, n, x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const g = (i, j) => grid[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
    return (
      g(xi, yi) * (1 - u) * (1 - v) + g(xi + 1, yi) * u * (1 - v) + g(xi, yi + 1) * (1 - u) * v + g(xi + 1, yi + 1) * u * v
    );
  };
  const octs = [4, 8, 16, 32, 64].map((n) => ({ n, grid: lattice(n) }));
  const streak = lattice(64);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = x / size;
      const fy = y / size;
      let fine = 0;
      let broad = 0;
      let amp = 1;
      let total = 0;
      for (let o = 0; o < octs.length; o++) {
        const v = sample(octs[o].grid, octs[o].n, fx * octs[o].n, fy * octs[o].n);
        if (o < 3) broad += v * amp;
        fine += v * (o >= 2 ? 1 : 0.25);
        total += amp;
        amp *= 0.55;
      }
      broad /= 1 + 0.55 + 0.3025;
      fine /= 3.5;
      const st = sample(streak, 64, fx * 2.0, fy * 64);
      const i = (y * size + x) * 4;
      data[i] = Math.max(0, Math.min(255, fine * 255));
      data[i + 1] = Math.max(0, Math.min(255, broad * 255));
      data[i + 2] = Math.max(0, Math.min(255, st * 255));
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Roughness map for metals: mostly smooth with wear patches and fine brushed streaks. */
function roughnessTexture(noise) {
  const src = noise.image.data;
  const size = noise.image.width;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const broad = src[i * 4 + 1] / 255;
    const streak = src[i * 4 + 2] / 255;
    const fine = src[i * 4] / 255;
    const r = 0.62 + broad * 0.3 + (streak - 0.5) * 0.22 + (fine - 0.5) * 0.1;
    const v = Math.max(0, Math.min(255, r * 255));
    data[i * 4] = v;
    data[i * 4 + 1] = v; // three reads roughness from G
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function canvasTexture(w, h, draw, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

/** Turn a greyscale height canvas into a tangent-space normal map. */
function normalFromHeight(w, h, draw, strength = 2) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const src = g.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  const H = (x, y) => src[((((y % h) + h) % h) * w + (((x % w) + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out[i] = (-dx / len) * 127 + 128;
      out[i + 1] = (dy / len) * 127 + 128;
      out[i + 2] = (1 / len) * 127 + 128;
      out[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function hazardTexture() {
  return canvasTexture(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#101214';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff6a1f';
      for (let i = -2; i < 6; i++) {
        g.beginPath();
        g.moveTo(i * 64, 0);
        g.lineTo(i * 64 + 32, 0);
        g.lineTo(i * 64 + 32 + h, h);
        g.lineTo(i * 64 + h, h);
        g.closePath();
        g.fill();
      }
      // scuffs so the paint reads as used, not printed
      const r = rng(5);
      g.globalAlpha = 0.25;
      g.fillStyle = '#0b0c0e';
      for (let i = 0; i < 260; i++) g.fillRect(r() * w, r() * h, 1 + r() * 14, 1);
    },
    { repeat: true }
  );
}

function beltTexture() {
  return canvasTexture(
    256,
    512,
    (g, w, h) => {
      g.fillStyle = '#121416';
      g.fillRect(0, 0, w, h);
      const r = rng(9);
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = `rgba(255,255,255,${r() * 0.035})`;
        g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
      }
      // slat seams
      for (let y = 0; y < h; y += 64) {
        g.fillStyle = 'rgba(0,0,0,0.75)';
        g.fillRect(0, y, w, 3);
        g.fillStyle = 'rgba(255,255,255,0.07)';
        g.fillRect(0, y + 3, w, 1);
      }
      // travel chevrons
      g.strokeStyle = 'rgba(255,255,255,0.085)';
      g.lineWidth = 6;
      for (let y = 32; y < h; y += 128) {
        g.beginPath();
        g.moveTo(w * 0.36, y - 12);
        g.lineTo(w * 0.5, y + 12);
        g.lineTo(w * 0.64, y - 12);
        g.stroke();
      }
      // edge wear
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0.55)');
      grad.addColorStop(0.08, 'rgba(0,0,0,0)');
      grad.addColorStop(0.92, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    },
    { repeat: true }
  );
}

function treadNormal() {
  return normalFromHeight(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      const cell = 64;
      for (let y = 0; y < h; y += cell) {
        for (let x = 0; x < w; x += cell) {
          for (const [ox, oy, rot] of [
            [16, 16, Math.PI / 4],
            [48, 48, Math.PI / 4],
            [48, 16, -Math.PI / 4],
            [16, 48, -Math.PI / 4],
          ]) {
            g.save();
            g.translate(x + ox, y + oy);
            g.rotate(rot);
            g.beginPath();
            g.ellipse(0, 0, 15, 4.2, 0, 0, Math.PI * 2);
            g.fill();
            g.restore();
          }
        }
      }
      g.filter = 'blur(1.2px)';
      g.drawImage(g.canvas, 0, 0);
    },
    3.2
  );
}

function ribNormal() {
  return normalFromHeight(
    64,
    8,
    (g, w, h) => {
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#000');
      grad.addColorStop(0.3, '#fff');
      grad.addColorStop(0.5, '#fff');
      grad.addColorStop(0.8, '#000');
      grad.addColorStop(1, '#000');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    },
    5
  );
}

export function createMaterials() {
  const noise = noiseTexture(256, 11);
  const rough = roughnessTexture(noise);
  const hazard = hazardTexture();
  const belt = beltTexture();
  const tread = treadNormal();
  const rib = ribNormal();

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);
  const glow = (r, g, b) => {
    const m = new THREE.MeshBasicMaterial();
    m.color.setRGB(r, g, b);
    return m;
  };

  const mats = {
    steelDark: std({ color: 0x1d2126, metalness: 0.82, roughness: 0.62, roughnessMap: rough }),
    steel: std({ color: 0x7a828b, metalness: 1.0, roughness: 0.5, roughnessMap: rough }),
    alu: std({ color: 0xc4c9cf, metalness: 1.0, roughness: 0.42, roughnessMap: rough }),
    chrome: std({ color: 0xe6e9ec, metalness: 1.0, roughness: 0.12 }),
    orange: phys({
      color: 0xff5e14,
      metalness: 0.05,
      roughness: 0.46,
      clearcoat: 0.7,
      clearcoatRoughness: 0.28,
    }),
    orangeMatte: std({ color: 0xf2621e, metalness: 0.0, roughness: 0.7 }),
    rubber: std({ color: 0x0c0d0f, metalness: 0.0, roughness: 0.9 }),
    white: std({ color: 0xc2c5c5, metalness: 0.0, roughness: 0.5 }),
    grey: std({ color: 0x5c636b, metalness: 0.1, roughness: 0.6 }),
    black: std({ color: 0x121417, metalness: 0.1, roughness: 0.56 }),
    carbon: phys({ color: 0x0d0f11, metalness: 0.35, roughness: 0.4, clearcoat: 0.9, clearcoatRoughness: 0.2 }),
    brass: std({ color: 0xc9a14a, metalness: 1.0, roughness: 0.32, roughnessMap: rough }),
    copper: std({ color: 0xc8744a, metalness: 1.0, roughness: 0.3 }),
    pcb: std({ color: 0x0c1a14, metalness: 0.2, roughness: 0.5 }),
    wood: std({ color: 0xc89a5c, metalness: 0.0, roughness: 0.72 }),
    crate: std({ color: 0x4a4238, metalness: 0.0, roughness: 0.85 }),
    glass: phys({
      color: 0xbfd4ea,
      metalness: 0.0,
      roughness: 0.06,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
      envMapIntensity: 1.8,
    }),
    hazard: std({ map: hazard, metalness: 0.1, roughness: 0.62 }),
    tread: std({
      color: 0x22262b,
      metalness: 0.85,
      roughness: 0.55,
      roughnessMap: rough,
      normalMap: tread,
      normalScale: new THREE.Vector2(0.9, 0.9),
    }),
    wall: std({
      color: 0x14171b,
      metalness: 0.55,
      roughness: 0.7,
      normalMap: rib,
      normalScale: new THREE.Vector2(0.8, 0.8),
    }),
    belt: std({ map: belt, metalness: 0.0, roughness: 0.82 }),
    glowWhite: glow(3.4, 3.6, 4.0),
    glowSoft: glow(1.25, 1.3, 1.45),
    glowOrange: glow(7.0, 1.25, 0.14),
    glowOrangeSoft: glow(2.2, 0.42, 0.05),
    glowBlue: glow(0.09, 0.16, 0.3),
  };

  // Tread plates and belts need their own tiling.
  mats.tread.normalMap.repeat.set(22, 22);
  mats.hazard.map.repeat.set(6, 1);

  for (const [name, m] of Object.entries(mats)) m.name = name;

  return { mats, tex: { noise, rough, hazard, belt, tread, rib } };
}
