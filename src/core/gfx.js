import * as THREE from 'three';
import {
  EffectComposer,
  RenderPass,
  EffectPass,
  BloomEffect,
  VignetteEffect,
  NoiseEffect,
  ChromaticAberrationEffect,
  ToneMappingEffect,
  ToneMappingMode,
  SMAAEffect,
  SMAAPreset,
  BlendFunction,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

/** Quality tiers. The loop in main.js also scales DPR down live if frames run long. */
export const TIERS = {
  high: { dpr: 1.75, ao: true, refl: 0.5, shadow: 2048, particles: 1.0, smaa: true, ca: true },
  mid: { dpr: 1.35, ao: true, refl: 0.4, shadow: 1024, particles: 0.6, smaa: true, ca: true },
  low: { dpr: 1.1, ao: false, refl: 0.3, shadow: 1024, particles: 0.3, smaa: false, ca: false },
};

export function hasWebGL2() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

export function detectTier() {
  const forced = new URLSearchParams(location.search).get('q');
  if (forced && TIERS[forced]) return forced;
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) gpu = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '';
  } catch {
    /* ignore */
  }
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'low';
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 820;
  if (coarse && small) return 'low';
  const mem = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 8;
  if (coarse || mem <= 4 || cores <= 4) return 'mid';
  if (/intel/i.test(gpu) && !/arc|iris\(r\) xe|iris xe/i.test(gpu)) return 'mid';
  return 'high';
}

export class Gfx {
  constructor(canvas, tierName) {
    this.tierName = tierName;
    this.tier = { ...TIERS[tierName] };

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    renderer.toneMapping = THREE.NoToneMapping; // tone mapping happens in post
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x06080a, 1);
    this.renderer = renderer;

    this.dpr = Math.min(window.devicePixelRatio || 1, this.tier.dpr);
    renderer.setPixelRatio(this.dpr);
    this.measure();
    renderer.setSize(this.width, this.height, false);
  }

  /**
   * The canvas, not the window, is the source of truth for size. On phones its CSS height is
   * the largest viewport, so the address bar sliding away does not resize (or stretch) the scene.
   */
  measure() {
    const c = this.renderer.domElement;
    const w = c.clientWidth || window.innerWidth;
    const h = c.clientHeight || window.innerHeight;
    const changed = w !== this.width || h !== this.height;
    this.width = w;
    this.height = h;
    return changed;
  }

  setup(scene, camera) {
    const { renderer, tier } = this;
    const composer = new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 0,
    });
    composer.addPass(new RenderPass(scene, camera));

    if (tier.ao) {
      const ao = new N8AOPostPass(scene, camera, this.width, this.height);
      ao.configuration.aoRadius = 0.9;
      ao.configuration.distanceFalloff = 1.1;
      ao.configuration.intensity = 2.6;
      ao.configuration.halfRes = true;
      ao.configuration.depthAwareUpsampling = true;
      ao.configuration.gammaCorrection = false;
      ao.configuration.color = new THREE.Color(0x000000);
      ao.setQualityMode(this.tierName === 'high' ? 'Medium' : 'Low');
      composer.addPass(ao);
      this.ao = ao;
    }

    this.bloom = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 1.5,
      luminanceSmoothing: 0.3,
      intensity: 0.8,
      radius: 0.78,
      levels: 7,
    });
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    this.vignette = new VignetteEffect({ offset: 0.3, darkness: 0.66 });
    composer.addPass(new EffectPass(camera, this.bloom, this.tone, this.vignette));

    if (tier.smaa) {
      composer.addPass(new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.MEDIUM })));
    }

    this.noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
    this.noise.blendMode.opacity.value = 0.14;
    if (tier.ca) {
      this.caOffset = new THREE.Vector2(0.0005, 0.0005);
      this.ca = new ChromaticAberrationEffect({
        offset: this.caOffset,
        radialModulation: true,
        modulationOffset: 0.2,
      });
      composer.addPass(new EffectPass(camera, this.ca, this.noise));
    } else {
      composer.addPass(new EffectPass(camera, this.noise));
    }

    this.composer = composer;
    this.resize();
  }

  /** Scroll speed (0..1) smears the lens a little: more aberration, a touch more bloom. */
  setKinetic(k) {
    if (this.caOffset) this.caOffset.setScalar(0.0005 + k * 0.0032);
    if (this.bloom) this.bloom.intensity = 0.8 + k * 0.45;
  }

  setDpr(dpr) {
    if (Math.abs(dpr - this.dpr) < 0.01) return;
    this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.resize();
  }

  resize() {
    this.measure();
    const w = this.width;
    const h = this.height;
    this.renderer.setSize(w, h, false);
    if (this.composer) this.composer.setSize(w, h, false);
  }

  render(dt) {
    this.composer.render(dt);
  }
}
