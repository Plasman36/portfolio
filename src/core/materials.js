import * as THREE from 'three';

/** Uniforms shared by everything that is drawn. */
export const U = {
  uTime: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) },
  uTop: { value: new THREE.Color() },
  uBot: { value: new THREE.Color() },
  uHi: { value: 0 },
  uWind: { value: 1 },
};

// The backdrop gradient, in display space. Island undersides fade into the same colour.
export const SKY_GLSL = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uBot;
  uniform vec2 uRes;
  uniform float uTime;
  vec3 backdrop() {
    float k = gl_FragCoord.y / uRes.y;
    return mix(uBot, uTop, smoothstep(0.0, 1.0, k));
  }
  float h21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
`;

const VERT_HEAD = /* glsl */ `
  attribute vec4 aCol;
  attribute vec4 aFx;
  varying vec4 vCol;
  varying float vAo;
  varying vec3 vLocal;
  uniform float uWind;
  uniform float uTimeV;
`;

function patch(material, { fade }) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, { uTimeV: U.uTime });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vCol = aCol;
        vAo = aFx.x;
        vLocal = position;
        if (aFx.y > 0.0) {
          vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
          float g = sin(uTimeV * 1.5 + wp.x * 0.45 + wp.z * 0.3) + 0.45 * sin(uTimeV * 3.7 + wp.x * 1.3 + wp.y);
          transformed.x += g * aFx.y * 0.16 * uWind;
          transformed.y += g * aFx.y * 0.05 * uWind;
        }`
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${SKY_GLSL}\nvarying vec4 vCol;\nvarying float vAo;\nvarying vec3 vLocal;\nuniform float uHi;`
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        vec3 base = pow(vCol.rgb, vec3(2.2));
        // shade corners towards a deeper, more saturated version of the same colour, never to grey
        vec3 deep = pow(vCol.rgb, vec3(3.1)) * vec3(0.72, 0.72, 0.9);
        diffuseColor.rgb = mix(deep, base, vAo);`
      )
      .replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        outgoingLight = mix(outgoingLight, base * 1.35, vCol.a);
        ${material.userData.hi ? 'outgoingLight = mix(outgoingLight * 1.12, vec3(1.0), 0.16 * uHi);' : ''}
        #include <opaque_fragment>`
      )
      .replace(
        '#include <colorspace_fragment>',
        `#include <colorspace_fragment>\n${
          fade ? 'gl_FragColor.rgb = mix(gl_FragColor.rgb, backdrop(), smoothstep(-2.0, -7.5, vLocal.y) * 0.92);' : ''
        }`
      );
  };
  material.customProgramCacheKey = () => `vox-${fade ? 1 : 0}-${material.userData.hi ? 1 : 0}`;
  return material;
}

const lambert = (hi) => {
  const m = new THREE.MeshLambertMaterial();
  m.userData.hi = hi;
  m.shadowSide = THREE.DoubleSide;
  return m;
};

export const MAT = {
  /** parts that move */
  vox: patch(lambert(false), { fade: false }),
  /** the same, while hovered */
  hi: patch(lambert(true), { fade: false }),
  /** island chunks: undersides melt into the backdrop */
  land: patch(lambert(false), { fade: true }),
};

const cache = new Map();
/** Flat self-lit colour, for beams, net threads and other thin things. */
export function flat(color, opts = {}) {
  const k = `${color}|${JSON.stringify(opts)}`;
  if (!cache.has(k)) cache.set(k, new THREE.MeshBasicMaterial({ color, ...opts }));
  return cache.get(k);
}

/**
 * Water, lava and waterfalls. One material per pool so each biome has its own colours.
 * Geometry carries aShore: distance to the bank in cells, or -1 on falling sheets.
 */
export function liquid({ deep, shallow, light, foam, lava = false, glow = 0 }) {
  const m = new THREE.MeshLambertMaterial();
  const own = {
    uDeep: { value: new THREE.Color(deep) },
    uShallow: { value: new THREE.Color(shallow) },
    uLight: { value: new THREE.Color(light) },
    uFoam: { value: new THREE.Color(foam) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, own);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aShore;\nvarying float vShore;\nvarying vec3 vW;\nvarying vec3 vLocal;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvShore = aShore;\nvLocal = position;\nvW = (modelMatrix * vec4(position, 1.0)).xyz;'
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${SKY_GLSL}\nvarying float vShore;\nvarying vec3 vW;\nvarying vec3 vLocal;\nuniform vec3 uDeep;\nuniform vec3 uShallow;\nuniform vec3 uLight;\nuniform vec3 uFoam;`
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        float tt = floor(uTime * 7.0) / 7.0;
        vec3 wc;
        float lit = 0.0;
        if (vShore < -0.5) {
          vec2 q = vec2(floor((vW.x + vW.z) * 4.0), floor(vW.y * 2.5 + tt * 9.0));
          float r = h21(vec2(q.x, floor(q.y / 3.0) + q.x * 7.0));
          wc = mix(uShallow, uDeep, step(0.45, r));
          wc = mix(wc, uLight, step(0.78, r));
          lit = step(0.78, r);
        } else {
          vec2 q = floor(vW.xz * 4.0) / 4.0;
          float w1 = sin(q.x * 1.15 + tt * 0.8 + sin(q.y * 1.4 + tt * 0.6) * 1.3);
          float w2 = sin(q.y * 1.9 - tt * 0.7 + sin(q.x * 0.9 - tt * 0.4) * 1.6);
          float w = w1 * w2;
          float d = clamp(vShore / 5.0, 0.0, 1.0);
          wc = mix(uShallow, uDeep, floor(d * 4.0 + 0.5) / 4.0);
          ${
            lava
              ? `wc = mix(wc, uDeep, step(0.25, w));
                 wc = mix(wc, uLight, step(w, -0.55));
                 lit = 1.0;`
              : `wc = mix(wc, uLight, step(0.86, w) * 0.75);
                 float edge = 0.55 + 0.35 * sin(tt * 1.4 + h21(q) * 6.28);
                 wc = mix(wc, uFoam, step(vShore, edge));`
          }
        }
        diffuseColor.rgb = wc;`
      )
      .replace(
        '#include <opaque_fragment>',
        `outgoingLight = mix(outgoingLight, wc * 1.1, max(${glow.toFixed(2)}, lit * ${lava ? '0.9' : '0.35'}));\n#include <opaque_fragment>`
      )
      .replace(
        '#include <colorspace_fragment>',
        '#include <colorspace_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, backdrop(), smoothstep(-2.0, -8.5, vLocal.y));'
      );
  };
  m.customProgramCacheKey = () => `liquid-${lava ? 1 : 0}-${glow}`;
  return m;
}
