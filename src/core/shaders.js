// All shaders. The camera never turns and light only depends on which way a face points, so
// blocks are lit at their corners; pixels only have to look up one shadow and blend two colours.

const HEAD = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
layout(std140) uniform Frame {
  mat4 uView;    // world to screen
  mat4 uSunM;    // world to shadow map
  vec4 uSun;     // sunlight, time
  vec4 uSky;     // light from above, highlight strength
  vec4 uGround;  // light from below, stars
  vec4 uTop;     // backdrop top (display colours), aurora
  vec4 uBot;     // backdrop bottom, screen height in pixels
  vec4 uDir;     // direction to the sun
  vec4 uLit[3];  // light on the three sides of things that never turn: top, front, left
  vec4 uDark[3]; // the same in shadow
};
`;
const MATS = /* glsl */ `
uniform sampler2D uMats; // per object: three rows of its matrix, then settings
vec4 row[3];
vec4 object(int id) {
  ivec2 at = ivec2((id & 255) * 4, id >> 8);
  row[0] = texelFetch(uMats, at, 0);
  row[1] = texelFetch(uMats, at + ivec2(1, 0), 0);
  row[2] = texelFetch(uMats, at + ivec2(2, 0), 0);
  return texelFetch(uMats, at + ivec2(3, 0), 0);
}
vec3 place(vec3 p) {
  vec4 q = vec4(p, 1.0);
  return vec3(dot(row[0], q), dot(row[1], q), dot(row[2], q));
}
vec3 axis(int i) { return vec3(row[0][i], row[1][i], row[2][i]); }
`;
const COLOR = /* glsl */ `
vec3 display(vec3 c) {
  return mix(pow(max(c, 0.0), vec3(0.41666)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}
`;
// The backdrop gradient. Island undersides fade into the same colour. k runs 0..1 up the screen.
const BACKDROP = /* glsl */ `
vec3 backdrop(float k) { return mix(uBot.rgb, uTop.rgb, smoothstep(0.0, 1.0, k)); }
`;
const NOISE = /* glsl */ `
float h21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
`;
// nudge along the normal so faces do not shadow themselves
const SHADOW_AT = /* glsl */ `
vec3 shadowAt(vec3 p, vec3 n) {
  vec3 s = (uSunM * vec4(p + n * 0.035, 1.0)).xyz;
  s.z -= 0.0004;
  return s;
}
`;
const SHADOW_IN = /* glsl */ `
uniform highp sampler2DShadow uShadow;
#ifdef SOFT
float sunlight(vec3 s) {
  vec2 t = SOFT / vec2(textureSize(uShadow, 0));
  return 0.25 * (texture(uShadow, s + vec3(t.x, t.y * 0.4, 0.0)) + texture(uShadow, s + vec3(-t.x, -t.y * 0.4, 0.0)) +
    texture(uShadow, s + vec3(t.x * 0.4, -t.y, 0.0)) + texture(uShadow, s + vec3(-t.x * 0.4, t.y, 0.0)));
}
#else
float sunlight(vec3 s) { return texture(uShadow, s); }
#endif
`;
const SHADE = '0.72'; // how dark a full shadow is

// ---- blocks ----------------------------------------------------------------------------

const VOX_IN = /* glsl */ `
layout(location = 0) in ivec4 aPos;  // 1/1024 units, then object number and glow
layout(location = 1) in uvec4 aCol;  // colour, then face, corner shade and sway
`;
const VOX_OUT = /* glsl */ `
out vec4 vLit;
out vec3 vDark;
out vec3 vSh;
void sway(inout vec3 w, vec3 x, vec3 y, uint bits) {
  float t = uSun.w;
  float g = sin(t * 1.5 + w.x * 0.45 + w.z * 0.3) + 0.45 * sin(t * 3.7 + w.x * 1.3 + w.y);
  w += (x * 0.16 + y * 0.05) * (g * float(bits >> 5) * 0.14118);
}
// the hanging rock fades into the backdrop
void fade(float y) {
  vec3 far = backdrop(gl_Position.y * 0.5 + 0.5);
  float k = (1.0 - smoothstep(-7.5, -2.0, y)) * 0.92;
  vLit.rgb = mix(vLit.rgb, far, k);
  vDark = mix(vDark, far, k);
}
`;
// Colours arrive as the 2.4th root of what they reflect, so "times the light, then to display
// colours" is one multiplication with the 2.4th root of the light.
const ROOT = '0.41666';

/** Things that move, turn or light up. */
export const VOX_VERT = `${HEAD}${VOX_IN}${MATS}${COLOR}${BACKDROP}${SHADOW_AT}${VOX_OUT}` + /* glsl */ `
void main() {
  int tag = aPos.w & 0xffff;
  vec4 set = object(tag & 4095);
  int is = int(set.w);
  vec3 p = vec3(aPos.xyz) / 1024.0;
  vec3 w = place(p);
  uint f = aCol.w & 7u;
  vec3 n = f == 0u ? axis(1) : f == 1u ? axis(2) : f == 2u ? -axis(0) : f == 3u ? axis(0) : f == 4u ? -axis(2) : -axis(1);
  n = normalize(n + vec3(0.0, 1e-9, 0.0));
  if (aCol.w > 31u) sway(w, axis(0), axis(1), aCol.w);
  gl_Position = uView * vec4(w, 1.0);
  vSh = (is & 1) != 0 ? shadowAt(w, n) : vec3(0.0);

  vec3 col = vec3(aCol.rgb) / 255.0;
  if (set.y > 0.5) {
    vLit = vec4(col, set.z);
    vDark = col;
    return;
  }
  vec3 amb = mix(uGround.rgb, uSky.rgb, 0.5 * n.y + 0.5);
  vec3 sun = uSun.rgb * max(dot(n, uDir.xyz), 0.0);
  vec3 lit = amb + sun;
  vec3 dark = amb + sun * (1.0 - ${SHADE});
  if (tag > 4095 || set.x > 0.0) {
    float glow = float(tag >> 12) / 15.0;
    vec3 alb = pow(col, vec3(2.4)) * (1.0 + 0.12 * set.x);
    float hi = 0.07 * uSky.w * set.x;
    lit = display(mix(alb * mix(lit, vec3(1.35), glow), vec3(1.0), hi));
    dark = display(mix(alb * mix(dark, vec3(1.35), glow), vec3(1.0), hi));
  } else {
    lit = max(col * pow(lit, vec3(${ROOT})) * 1.055 - 0.055, 0.0);
    dark = max(col * pow(dark, vec3(${ROOT})) * 1.055 - 0.055, 0.0);
  }
  vLit = vec4(lit, set.z);
  vDark = dark;
  if ((is & 2) != 0) fade(p.y);
}`;

/** Ground and everything standing still on it. */
export const STILL_VERT = `${HEAD}${VOX_IN}${COLOR}${BACKDROP}${SHADOW_AT}${VOX_OUT}` + /* glsl */ `
uniform vec3 uAt;
void main() {
  vec3 p = vec3(aPos.xyz) / 1024.0;
  vec3 w = p + uAt;
  uint f = aCol.w & 7u;
  vec3 n = f == 0u ? vec3(0.0, 1.0, 0.0) : f == 1u ? vec3(0.0, 0.0, 1.0) : vec3(-1.0, 0.0, 0.0);
  if (aCol.w > 31u) sway(w, vec3(1.0, 0.0, 0.0), vec3(0.0, 1.0, 0.0), aCol.w);
  gl_Position = uView * vec4(w, 1.0);
  vSh = shadowAt(w, n);
  vec3 col = vec3(aCol.rgb) / 255.0;
  vLit = vec4(max(col * uLit[f].rgb - 0.055, 0.0), 1.0);
  vDark = max(col * uDark[f].rgb - 0.055, 0.0);
  int tag = aPos.w & 0xffff;
  if (tag > 4095) {
    float glow = float(tag >> 12) / 15.0;
    vec3 alb = pow(col, vec3(2.4));
    vLit.rgb = display(alb * mix(pow(uLit[f].rgb / 1.055, vec3(2.4)), vec3(1.35), glow));
    vDark = display(alb * mix(pow(uDark[f].rgb / 1.055, vec3(2.4)), vec3(1.35), glow));
  }
  if (p.y < -2.0) fade(p.y);
}`;
export const VOX_FRAG = `${HEAD}__${SHADOW_IN}` + /* glsl */ `
in mediump vec4 vLit;
in mediump vec3 vDark;
in vec3 vSh;
out mediump vec4 o;
void main() { o = vec4(mix(vDark, vLit.rgb, sunlight(vSh)), vLit.a); }`;

/** Depth only, seen from the sun. */
const SUN_POS = 'gl_Position = vec4((uSunM * vec4(w, 1.0)).xyz * 2.0 - 1.0, 1.0);';
export const DEPTH_VERT = `${HEAD}
layout(location = 0) in ivec4 aPos;
${MATS}
void main() {
  object(aPos.w & 4095);
  vec3 w = place(vec3(aPos.xyz) / 1024.0);
  ${SUN_POS}
}`;
export const STILL_DEPTH_VERT = `${HEAD}
layout(location = 0) in ivec4 aPos;
uniform vec3 uAt;
void main() {
  vec3 w = vec3(aPos.xyz) / 1024.0 + uAt;
  ${SUN_POS}
}`;
export const DEPTH_FRAG = `#version 300 es
void main() {}`;

// ---- water, lava and waterfalls ---------------------------------------------------------

export const LIQUID_VERT = `${HEAD}${MATS}${SHADOW_AT}` + /* glsl */ `
layout(location = 0) in ivec4 aPos;  // 1/1024 units, then distance to the bank in 1/1000 cells (-1 on falling sheets)
layout(location = 1) in uvec4 aFx;   // object number (two bytes), face
out vec3 vW;
out vec2 vShore;
out vec3 vAmb;
out vec3 vSunC;
out vec3 vSh;
void main() {
  object(int(aFx.x) | (int(aFx.y) << 8));
  vec3 p = vec3(aPos.xyz) / 1024.0;
  vec3 n = normalize((aFx.z == 0u ? axis(1) : aFx.z == 1u ? axis(2) : -axis(0)) + vec3(0.0, 1e-9, 0.0));
  vW = place(p);
  vShore = vec2(float(aPos.w) / 1000.0, p.y);
  vAmb = mix(uGround.rgb, uSky.rgb, 0.5 * n.y + 0.5);
  vSunC = uSun.rgb * max(dot(n, uDir.xyz), 0.0);
  vSh = shadowAt(vW, n);
  gl_Position = uView * vec4(vW, 1.0);
}`;
export const LIQUID_FRAG = `${HEAD}__${SHADOW_IN}${COLOR}${BACKDROP}${NOISE}` + /* glsl */ `
in vec3 vW;
in vec2 vShore;
in vec3 vAmb;
in vec3 vSunC;
in vec3 vSh;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uLight;
uniform vec3 uFoam;
uniform vec2 uLava; // is it lava, how much it glows
out vec4 o;
void main() {
  float tt = floor(uSun.w * 7.0) / 7.0;
  vec3 c;
  float lit = 0.0;
  if (vShore.x < -0.5) {
    vec2 q = vec2(floor((vW.x + vW.z) * 4.0), floor(vW.y * 2.5 + tt * 9.0));
    float r = h21(vec2(q.x, floor(q.y / 3.0) + q.x * 7.0));
    c = mix(uShallow, uDeep, step(0.45, r));
    lit = step(0.78, r);
    c = mix(c, uLight, lit);
    // a pale lip where it goes over the edge
    float lip = step(-0.3 - 0.14 * h21(vec2(q.x, tt)), vShore.y);
    c = mix(c, uLava.x > 0.5 ? uLight : uFoam, lip * 0.85);
  } else {
    vec2 q = floor(vW.xz * 4.0) / 4.0;
    float w1 = sin(q.x * 1.15 + tt * 0.8 + sin(q.y * 1.4 + tt * 0.6) * 1.3);
    float w2 = sin(q.y * 1.9 - tt * 0.7 + sin(q.x * 0.9 - tt * 0.4) * 1.6);
    float w = w1 * w2;
    c = mix(uShallow, uDeep, floor(clamp(vShore.x / 5.0, 0.0, 1.0) * 4.0 + 0.5) / 4.0);
    if (uLava.x > 0.5) {
      c = mix(c, uDeep, step(0.25, w));
      c = mix(c, uLight, step(w, -0.55));
      lit = 1.0;
    } else {
      c = mix(c, uLight, step(0.86, w) * 0.75);
      float edge = 0.55 + 0.35 * sin(tt * 1.4 + h21(q) * 6.28);
      c = mix(c, uFoam, step(vShore.x, edge));
    }
  }
  vec3 l = c * (vAmb + vSunC * mix(1.0 - ${SHADE}, 1.0, sunlight(vSh)));
  l = mix(l, c * 1.1, max(uLava.y, lit * (uLava.x > 0.5 ? 0.9 : 0.35)));
  o = vec4(mix(display(l), backdrop(gl_FragCoord.y / uBot.w), 1.0 - smoothstep(-8.5, -2.0, vShore.y)), 1.0);
}`;

// ---- small things -------------------------------------------------------------------------

export const FLAT_FRAG = `${HEAD}` + /* glsl */ `
in vec3 vCol;
out vec4 o;
void main() { o = vec4(vCol, 1.0); }`;

/** Tumbling cubes, one per instance. */
export const BIT_VERT = `${HEAD}` + /* glsl */ `
layout(location = 0) in vec4 aAt;    // centre, size
layout(location = 1) in float aTurn;
layout(location = 2) in vec4 aTint;
out vec3 vCol;
void main() {
  int b = 1 << gl_VertexID; // a cube as one strip of 14 corners
  vec3 p = vec3((0x287a & b) != 0, (0x02af & b) != 0, (0x31e3 & b) != 0) - 0.5;
  float sx = sin(aTurn), cx = cos(aTurn), sy = sin(aTurn * 0.7), cy = cos(aTurn * 0.7);
  p = vec3(cy * p.x + sy * p.z, p.y, cy * p.z - sy * p.x);
  p = vec3(p.x, cx * p.y - sx * p.z, sx * p.y + cx * p.z);
  vCol = aTint.rgb;
  gl_Position = uView * vec4(aAt.xyz + p * aAt.w, 1.0);
}`;

export const LINE_VERT = `${HEAD}` + /* glsl */ `
layout(location = 0) in vec3 aAt;
uniform mat4 uModel;
uniform vec3 uTint;
out vec3 vCol;
void main() {
  vCol = uTint;
  gl_Position = uView * uModel * vec4(aAt, 1.0);
}`;

/** Photos on the carousel. */
export const PIC_VERT = `${HEAD}` + /* glsl */ `
uniform mat4 uModel;
uniform vec2 uSize;
out vec2 vUv;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vUv = vec2(c.x, 1.0 - c.y);
  gl_Position = uView * uModel * vec4((c - 0.5) * uSize, 0.0, 1.0);
}`;
export const PIC_FRAG = `${HEAD}` + /* glsl */ `
in vec2 vUv;
uniform sampler2D uPic;
out vec4 o;
void main() { o = vec4(texture(uPic, vUv).rgb, 1.0); }`;

// Writing on the ground: the same rectangle, with shadows falling on it. Colours come multiplied by alpha.
export const MAT_VERT = `${HEAD}${SHADOW_AT}` + /* glsl */ `
uniform mat4 uModel;
uniform vec2 uSize;
out vec2 vUv;
out vec3 vSh;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vUv = vec2(c.x, 1.0 - c.y);
  vec4 w = uModel * vec4((c - 0.5) * uSize, 0.0, 1.0);
  vSh = shadowAt(w.xyz, vec3(0.0, 1.0, 0.0));
  gl_Position = uView * w;
}`;
export const MAT_FRAG = `${HEAD}__${SHADOW_IN}` + /* glsl */ `
in vec2 vUv;
in vec3 vSh;
uniform sampler2D uPic;
out vec4 o;
void main() {
  vec4 c = texture(uPic, vUv);
  o = vec4(c.rgb * mix(0.62, 1.0, sunlight(vSh)), c.a);
}`;

// ---- backdrop -------------------------------------------------------------------------------

export const SKY_VERT = /* glsl */ `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 1.0, 1.0); }`;
export const SKY_FRAG = `${HEAD}${BACKDROP}${NOISE}` + /* glsl */ `
out vec4 o;
void main() {
  vec2 px = gl_FragCoord.xy / uBot.w;
  vec3 c = backdrop(px.y);
  float stars = uGround.w;
  float aurora = uTop.w;
  float t = uSun.w;
  if (stars > 0.01) {
    float r = h21(floor(px * 54.0));
    float tw = 0.55 + 0.45 * sin(t * (1.0 + r * 2.0) + r * 40.0);
    vec2 f = abs(fract(px * 54.0) - 0.5);
    c += step(0.972, r) * step(max(f.x, f.y), r > 0.992 ? 0.36 : 0.2) * tw * stars * vec3(0.95, 0.95, 1.0) * 0.75;
  }
  if (aurora > 0.01) {
    float x = floor(px.x * 40.0) / 40.0;
    float a = 0.78 + 0.1 * sin(x * 5.0 + t * 0.3) + 0.05 * sin(x * 13.0 - t * 0.5);
    float band = smoothstep(a - 0.34, a, px.y) * (1.0 - smoothstep(a, a + 0.06, px.y));
    float ray = 0.55 + 0.45 * sin(x * 60.0 + t * 0.8);
    c = mix(c, vec3(0.5, 1.0, 0.82), band * ray * 0.55 * aurora);
  }
  c += (h21(gl_FragCoord.xy) - 0.5) / 255.0;
  o = vec4(c, 1.0);
}`;
