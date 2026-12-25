'use strict';
// The letters are grown like the creatures: segments with a changing thickness, blended where they meet,
// and then given depth with a rounded edge. No font is involved.
// A stroke is a list of points [x, y, radius]; a capital is 1 high.
const arc = (cx, cy, rx, ry, a0, a1, r0, r1, n = 22) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, a = (a0 + (a1 - a0) * t) * Math.PI / 180;
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a), r0 + (r1 - r0) * t];
});
const GLYPHS = {
  G: { w: .88, s: [arc(.46, .5, .315, .36, 48, 322, .15, .135), [[.715, .285, .135], [.735, .44, .13], [.50, .455, .115]]] },
  E: { w: .74, s: [[[.17, .86, .14], [.155, .5, .13], [.17, .14, .14]], [[.17, .86, .14], [.42, .872, .118], [.61, .855, .135]], [[.16, .5, .12], [.36, .507, .105], [.53, .50, .125]], [[.17, .14, .14], [.42, .128, .118], [.63, .145, .138]]] },
  N: { w: .88, soft: .14, s: [[[.16, .13, .145], [.15, .5, .125], [.165, .85, .145]], [[.165, .85, .13], [.44, .5, .12], [.715, .15, .13]], [[.715, .15, .145], [.73, .5, .125], [.72, .87, .145]]] },
  O: { w: 1.0, s: [arc(.5, .5, .385, .385, 0, 360, .115, .115, 40)] },
  M: { w: 1.08, soft: .13, s: [[[.14, .13, .145], [.165, .5, .125], [.21, .85, .14]], [[.21, .85, .135], [.37, .56, .115], [.53, .30, .13]], [[.53, .30, .13], [.69, .56, .115], [.85, .85, .135]], [[.85, .85, .14], [.895, .5, .125], [.92, .13, .145]]] },
  L: { w: .72, s: [[[.17, .87, .148], [.155, .5, .13], [.17, .14, .14]], [[.17, .14, .14], [.40, .128, .12], [.61, .148, .14]]] },
  A: { w: .98, s: [[[.145, .125, .14], [.31, .5, .115], [.48, .87, .135]], [[.48, .87, .135], [.65, .5, .115], [.825, .125, .14]], [[.27, .285, .08], [.48, .28, .075], [.70, .285, .08]]] },
  D: { w: .90, s: [[[.17, .86, .14], [.155, .5, .13], [.17, .14, .14]], [[.17, .86, .135], ...arc(.38, .5, .36, .36, 84, -84, .13, .13), [.17, .14, .135]]] }
};
const DEPTH = .27, ROUND = .055, CELL = .025; // half the depth, the rounded edge, the size of a grid cell

function flat(glyph) { // signed distance to the letter in its plane
  const legs = [];
  for (const s of glyph.s) { const l = []; for (let i = 1; i < s.length; i++) l.push([...s[i - 1], ...s[i]]); legs.push(l); }
  const K = glyph.soft || .07; // how far a joint is filled
  return (x, y) => {
    let d = 9;
    for (const l of legs) {
      let e = 9;
      for (const [ax, ay, ar, bx, by, br] of l) {
        const ux = bx - ax, uy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy)));
        e = Math.min(e, Math.hypot(x - ax - ux * t, y - ay - uy * t) - ar - (br - ar) * t);
      }
      const h = Math.max(K - Math.abs(d - e), 0) / K; d = Math.min(d, e) - h * h * K / 4;
    }
    return d;
  };
}

function growLetter(glyph) { // a smooth mesh by surface nets
  const f2 = flat(glyph), pad = .06, nx = Math.ceil((glyph.w + 2 * pad) / CELL) + 1, ny = Math.ceil((1 + 2 * pad) / CELL) + 1, nz = Math.ceil((2 * DEPTH + 2 * pad) / CELL) + 1;
  const X = i => i * CELL - pad, Z = k => (k - (nz - 1) / 2) * CELL;
  const solid = (d2, z) => { const a = d2 + ROUND, b = Math.abs(z) - DEPTH + ROUND; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - ROUND; };
  const f = (x, y, z) => solid(f2(x, y), z);
  const F = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const d = f2(X(i), X(j)); for (let k = 0; k < nz; k++) F[at(i, j, k)] = solid(d, Z(k)); }
  const pos = [], nor = [], idx = [], id = new Int32Array(nx * ny * nz).fill(-1), H = .013;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let n = 0, sx = 0, sy = 0, sz = 0;
    for (let e = 0; e < 12; e++) { // the twelve edges of the cell
      const ax = e >> 2, u = e & 1, v = e >> 1 & 1, a = [0, 0, 0], b = [0, 0, 0];
      a[(ax + 1) % 3] = b[(ax + 1) % 3] = u; a[(ax + 2) % 3] = b[(ax + 2) % 3] = v; b[ax] = 1;
      const p = F[at(i + a[0], j + a[1], k + a[2])], q = F[at(i + b[0], j + b[1], k + b[2])];
      if (p < 0 === q < 0) continue;
      const t = p / (p - q); n++; sx += a[0] + (b[0] - a[0]) * t; sy += a[1] + (b[1] - a[1]) * t; sz += a[2] + (b[2] - a[2]) * t;
    }
    if (!n) continue;
    let x = X(i) + sx / n * CELL, y = X(j) + sy / n * CELL, z = Z(k) + sz / n * CELL, g;
    for (let s = 0; s < 2; s++) { // onto the true surface
      const d = f(x, y, z); g = [f(x + H, y, z) - f(x - H, y, z), f(x, y + H, z) - f(x, y - H, z), f(x, y, z + H) - f(x, y, z - H)];
      const l = Math.hypot(...g) || 1; g = g.map(v => v / l); if (!s) { x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    }
    id[at(i, j, k)] = pos.length / 3; pos.push(x - glyph.w / 2, y - .5, z); nor.push(...g);
  }
  const S = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const c = at(i, j, k);
    for (let ax = 0; ax < 3; ax++) {
      if (F[c] < 0 === F[c + S[ax]] < 0) continue;
      const u = S[(ax + 1) % 3], v = S[(ax + 2) % 3], q = [id[c - u - v], id[c - v], id[c], id[c - u]];
      if (F[c] < 0) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint16Array(idx), n: idx.length };
}

const LETTER_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
uniform mat4 uM; uniform vec2 uRes, uC; uniform float uS, uD, uLine;
out vec3 vP, vN, vO;
void main(){
  vec4 p = uM * vec4(aP, 1.); vec3 n = normalize(mat3(uM) * aN);
  float w = (uD - p.z) / uD;
  vec2 c = (2. * uC / uRes - 1.) * w + p.xy * 2. * uS / uRes;
  c += normalize(n.xy + 1e-5) * min(1., length(n.xy) * 1.6) * uLine * 2. / uRes * w;
  gl_Position = vec4(c, -p.z * .08 * w, w);
  vP = aP; vN = n; vO = aN;
}`;
const LETTER_FS = `#version 300 es
precision highp float;
in vec3 vP, vN, vO; uniform vec3 uL; uniform int uMode; uniform float uPx, uSeed; out vec4 o;
const vec3 INK = vec3(.165, .118, .172);
float cut(float a, float x){ float w = fwidth(x) * .75 + 1e-5; return smoothstep(a - w, a + w, x); }
void main(){
  if (uMode == 1){ o = vec4(1.); return; }
  if (uMode == 2){ if (uSeed == 3. && length(vP.xy) < .34) discard; o = vec4(INK, 1.); return; } // no outline inside the O, where the womb is
  vec3 n = normalize(vN), b = normalize(vO);
  float d = dot(n, uL), face = cut(.62, b.z);
  // the sides, coral in three steps
  vec3 side = mix(vec3(.404, .165, .259), vec3(.671, .259, .255), cut(-.12, d));
  side = mix(side, vec3(.878, .400, .298), cut(.30, d));
  // the front, bone with a wavy darker foot
  float wave = vP.y + .030 * sin(vP.x * 9. + uSeed * 2.4) + .012 * sin(vP.x * 23. + uSeed);
  vec3 front = mix(vec3(.945, .776, .569), vec3(.988, .902, .761), cut(-.27, wave));
  front = mix(front, vec3(.996, .957, .878), cut(.10, wave));
  vec3 edge = mix(vec3(.800, .522, .380), vec3(1., .992, .957), cut(.52, d));  // the rounded rim catches the light
  front = mix(edge, front, cut(.90, b.z));
  vec3 c = mix(side, front, face);
  float line = 1. - smoothstep(.35, 1.35, abs(b.z - .62) / max(fwidth(b.z), 1e-4) / max(uPx * .75, 1.));
  c = mix(c, INK, line * .8);
  o = vec4(c, 1.);
}`;
// What the O holds: an embryo in its amber womb, as in Mother
const WOMB_VS = `#version 300 es
uniform mat4 uM; uniform vec2 uRes, uC; uniform float uS, uD; out vec2 q;
void main(){
  q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec4 p = uM * vec4(q * .30, .06, 1.); float w = (uD - p.z) / uD;
  gl_Position = vec4((2. * uC / uRes - 1.) * w + p.xy * 2. * uS / uRes, -p.z * .08 * w, w);
}`;
const WOMB_FS = `#version 300 es
precision highp float;
in vec2 q; uniform float uT; out vec4 o;
const vec3 INK = vec3(.165, .118, .172);
float cut(float a, float x){ float w = fwidth(x) * .75 + 1e-5; return smoothstep(a - w, a + w, x); }
float cap(vec2 p, vec2 a, vec2 b, float r0, float r1){ vec2 u = b - a; float t = clamp(dot(p - a, u) / dot(u, u), 0., 1.); return length(p - a - u * t) - mix(r0, r1, t); }
float mn(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
void main(){
  float r = length(q); if (r > 1.) discard;
  float beat = .5 + .5 * sin(uT * 1.7);
  vec3 c = mix(vec3(.780, .373, .180), vec3(.929, .580, .216), 1. - cut(.80, r));
  c = mix(c, vec3(.973, .722, .314), 1. - cut(.60 + .03 * beat, length(q - vec2(.02, .02))));
  c = mix(c, vec3(1., .831, .459), 1. - cut(.40 + .05 * beat, length(q - vec2(.02, .04))));
  float a = .10 * sin(uT * .7), s = sin(a), k = cos(a); vec2 p = mat2(k, -s, s, k) * q * .86;
  float d = length((p - vec2(-.07, .22)) * vec2(1., 1.06)) - .235;            // the head, bowed
  d = mn(d, cap(p, vec2(.10, .14), vec2(.20, -.04), .13, .15), .16);          // the back
  d = mn(d, cap(p, vec2(.20, -.04), vec2(.12, -.24), .15, .14), .12);
  d = mn(d, cap(p, vec2(.12, -.24), vec2(-.08, -.36), .13, .085), .10);       // the tail, curled in
  d = mn(d, cap(p, vec2(-.08, -.36), vec2(-.26, -.32), .08, .055), .08);
  d = mn(d, cap(p, vec2(-.26, -.32), vec2(-.33, -.18), .052, .03), .05);
  d = mn(d, cap(p, vec2(.10, -.06), vec2(-.08, -.10), .07, .055), .03);       // the bud of a limb
  c = mix(c, vec3(.686, .345, .196), 1. - cut(0., d));
  c = mix(c, vec3(.792, .435, .235), (1. - cut(0., d)) * (1. - cut(-.055, d + .05 * dot(p, vec2(.8, -.8)))));
  c = mix(c, INK, .75 * (1. - smoothstep(.4, 1.3, abs(d) / fwidth(d))));
  c = mix(c, INK, .9 * (1. - cut(.034, length(p - vec2(-.17, .20)))));
  float shine = cut(.70, r) * (1. - cut(.80, r)) * cut(.80, dot(normalize(q), normalize(vec2(-.75, .66))));
  c = mix(c, vec3(1., .973, .894), max(shine, 1. - cut(.055, length(q - vec2(-.24, .73) * .98))));
  o = vec4(c, 1.);
}`;
