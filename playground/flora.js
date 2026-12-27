// What grows and lies on the ground of a biome: moss, mossy stones and pebbles, ferns, mushrooms, a fallen log. Each shape is worked out here from a few curves, once, and then drawn many times, every time turned, sized and coloured a little differently.
// It only makes the shapes. Where they stand is in biome.js, how they are drawn in renderer.js (flora) and in floraVS and floraFS of shaders.js. No interface, also runs in Node.
// A shape stands on the origin with z up. Lengths are in cells for a thing of the size 1.
const Flora = (() => {
  const { TAU, clamp, lerp, soft, ease, curve: cat, random, add, sub, times: mul, dot, cross, unit } = typeof module !== 'undefined' ? require('./kit.js') : Kit;
  const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const dice = seed => random(seed >>> 0 || 1);
  // a smooth random value in space, from 0 to 1
  const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  function noise(x, y, z = 0) { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = ease(x - X), v = ease(y - Y), w = ease(z - Z), f = (i, j, k) => hash(X + i, Y + j, Z + k); return lerp(lerp(lerp(f(0, 0, 0), f(1, 0, 0), u), lerp(f(0, 1, 0), f(1, 1, 0), u), v), lerp(lerp(f(0, 0, 1), f(1, 0, 1), u), lerp(f(0, 1, 1), f(1, 1, 1), u), v), w); }

  // what a surface is, so that the shader can draw its veins, bark, gills or grain
  const LEAF = 0, WOOD = 1, CAP = 2, STONE = 3, MOSS = 4, FRUIT = 5, STEM = 6, BUD = 7, CUT = 8, EARTH = 9;
  const STRIDE = 16; // place 3, how much the wind moves it, normal 3, which part, colour 3, what it is, u, v, how thick or wide, gloss
  function mesh() {
    const v = [], ix = []; let part = 0; const m = {
      v, ix, next: () => ++part, at: () => v.length / STRIDE,
      put(p, n, c, kind, u = 0, w = 0, wide = 0, gloss = 0, bend = 0) { v.push(p[0], p[1], p[2], bend, n[0], n[1], n[2], part, c[0], c[1], c[2], kind, u, w, wide, gloss); return v.length / STRIDE - 1; },
      quad(a, b, c, d) { ix.push(a, b, c, b, d, c); },
      done(name) { let r = 0, high = 0; for (let i = 0; i < v.length; i += STRIDE) { r = Math.max(r, Math.hypot(v[i], v[i + 1])); high = Math.max(high, v[i + 2]); } return { name, data: new Float32Array(v), index: new Uint32Array(ix), r, high }; }
    }; return m;
  }
  const cols = (c, t) => typeof c === 'function' ? c(t) : c;

  // a round bar along points. radius and colour: a number or colour, or what they are at t from 0 to 1. shape: how much further out it reaches at an angle
  function bar(m, pts, radius, colour, kind, { around = 7, bend = 0, gloss = 0, shape = null, ends = true, wide = 0 } = {}) {
    m.next(); const n = pts.length, T = pts.map((p, i) => unit(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]))); let A = unit(cross(T[0], Math.abs(T[0][2]) < .9 ? [0, 0, 1] : [1, 0, 0])); const rows = []; let long = 0;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), r = typeof radius === 'function' ? radius(t) : radius, c = cols(colour, t), b = typeof bend === 'function' ? bend(t) : bend; if (i) long += Math.hypot(...sub(pts[i], pts[i - 1])); A = unit(sub(A, mul(T[i], dot(A, T[i])))); const B = cross(T[i], A), row = [];
      for (let k = 0; k <= around; k++) { const a = k / around * TAU, q = add(mul(A, Math.cos(a)), B, Math.sin(a)), e = shape ? shape(a, t) : 1; row.push(m.put(add(pts[i], q, r * e), q, c, kind, long, k / around, wide || r, gloss, b)); } rows.push(row);
    }
    for (let i = 1; i < n; i++) for (let k = 0; k < around; k++) m.quad(rows[i - 1][k], rows[i][k], rows[i - 1][k + 1], rows[i][k + 1]);
    if (ends) for (const i of [0, n - 1]) { const r = typeof radius === 'function' ? radius(i ? 1 : 0) : radius; if (r < .004) continue; const N = mul(T[i], i ? 1 : -1), c = cols(colour, i ? 1 : 0), o = m.put(add(pts[i], N, r * .35), N, c, kind, long * (i ? 1 : 0), 0, r, gloss, 0); for (let k = 0; k < around; k++) m.ix.push(o, rows[i][i ? k : k + 1], rows[i][i ? k + 1 : k]); }
    return T;
  }
  // a thin leaf. at(t): its middle rib, side(t): to its right, wide(t): from the rib to the edge, fold: how far the edges rise above the rib, as part of the width
  function blade(m, at, side, wide, colour, { rows = 6, cols: K = 2, fold = .25, bend = 0, gloss = .1, kind = LEAF, wave = 0, scale = 1, flip = 1 } = {}) {
    m.next(); const G = [], P = []; for (let i = 0; i <= rows; i++) { const t = i / rows, p = at(t), q = at(Math.min(1, t + .01)), o = at(Math.max(0, t - .01)), T = unit(sub(q, o)), S = unit(sub(side(t), mul(T, dot(side(t), T)))), N = mul(cross(S, T), flip), w = Math.max(1e-4, wide(t)), row = []; for (let k = -K; k <= K; k++) { const x = k / K, h = w * (fold * Math.abs(x) + wave * Math.sin(t * 9 + k * 2) * x * x); row.push({ p: add(add(p, S, x * w), N, h), n: null, t, x, w }); } P.push(row); }
    for (let i = 0; i <= rows; i++) G.push(P[i].map((q, k) => { const u = sub(P[Math.min(rows, i + 1)][k].p, P[Math.max(0, i - 1)][k].p), v = sub(P[i][Math.min(2 * K, k + 1)].p, P[i][Math.max(0, k - 1)].p); let n = unit(cross(v, u)); if (n[2] * flip < -.2 && Math.abs(q.t - 1) < .01) n = [0, 0, flip]; return m.put(q.p, n, cols(colour, q.t), kind, q.t, q.x, q.w * scale, gloss, typeof bend === 'function' ? bend(q.t) : bend); }));
    for (let i = 0; i < rows; i++) for (let k = 0; k < 2 * K; k++) m.quad(G[i][k], G[i + 1][k], G[i][k + 1], G[i + 1][k + 1]);
  }
  // a shape turned round an upright line. line: [[distance from it, height], ...], lean: how far the top is shifted, rough: how far the outline strays
  function turned(m, o, line, colour, kind, { around = 14, lean = [0, 0], gloss = .1, rough = 0, seed = 1, bend = 0, wide = 0, split = null } = {}) {
    m.next(); const n = line.length, high = line[n - 1][1] - line[0][1] || 1, rows = []; for (let i = 0; i < n; i++) {
      const [r, z] = line[i], a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nr = (b[1] - a[1]) / d, nz = -(b[0] - a[0]) / d, f = (z - line[0][1]) / high, row = []; if (split && split.includes(i)) m.next();
      for (let k = 0; k <= around; k++) { const t = k % around / around * TAU, e = 1 + rough * (noise(Math.cos(t) * 1.6 + seed, Math.sin(t) * 1.6, z * 2 + seed) - .5) * 2; row.push(m.put([o[0] + Math.cos(t) * r * e + lean[0] * f, o[1] + Math.sin(t) * r * e + lean[1] * f, o[2] + z * (1 + rough * .4 * (e - 1))], [Math.cos(t) * nr, Math.sin(t) * nr, nz], cols(colour, i / (n - 1)), kind, i / (n - 1), k / around, wide || r, gloss, bend)); } rows.push(row);
    }
    for (let i = 1; i < n; i++) for (let k = 0; k < around; k++) m.quad(rows[i - 1][k], rows[i - 1][k + 1], rows[i][k], rows[i][k + 1]);
  }
  // a lump: a ball with an uneven skin, flat where it lies on the ground
  function lump(m, o, size, colour, kind, { rough = .3, seed = 1, rows = 12, around = 18, gloss = .05, low = -.25, sharp = 0 } = {}) {
    m.next(); const at = (i, k) => { const a = k / around * TAU, b = i / rows * Math.PI, d = [Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), Math.cos(b)]; let e = 1 + rough * (noise(d[0] * 1.4 + seed, d[1] * 1.4 + seed * 3, d[2] * 1.4) - .5) * 2 + rough * .4 * (noise(d[0] * 3.7 + seed, d[1] * 3.7, d[2] * 3.7 + seed) - .5) * 2; if (sharp) for (let j = 0; j < 7; j++) { const c = unit([hash(j, seed, 1) - .5, hash(j, seed, 2) - .5, hash(j, seed, 3) * .9 - .1]), h = .72 + .2 * hash(j, seed, 4), q = dot(d, c) * e; if (q > h) e *= lerp(1, h / q, sharp); } const p = mul(d, e); return [o[0] + p[0] * size[0], o[1] + p[1] * size[1], o[2] + Math.max(low, p[2]) * size[2]]; };
    const G = []; for (let i = 0; i <= rows; i++) { const row = []; for (let k = 0; k <= around; k++) { const p = at(i, k % around), u = sub(at(Math.min(rows, i + .6), k % around), at(Math.max(0, i - .6), k % around)), v = sub(at(clamp(i, .3, rows - .3), k % around + .6), at(clamp(i, .3, rows - .3), k % around - .6)); let n = unit(cross(u, v)); if (!(Math.hypot(...n) > .5)) n = [0, 0, i ? -1 : 1]; row.push(m.put(p, n, cols(colour, i / rows), kind, i / rows, k / around, Math.max(...size), gloss)); } G.push(row); }
    for (let i = 0; i < rows; i++) for (let k = 0; k < around; k++) m.quad(G[i][k], G[i + 1][k], G[i][k + 1], G[i + 1][k + 1]);
  }

  // ---- plants
  const FERN = [.34, .52, .2], FRESH = [.56, .7, .26];
  // a fern: fronds in a circle that rise and bend over, each with pairs of leaflets that get shorter towards the tip
  function fern(seed, { fronds = 9, long = 3.3, high = 2.1, pairs = 13, young = 0 } = {}) {
    const m = mesh(), R = dice(seed); for (let f = 0; f < fronds; f++) {
      const a = (f + .6 * (R() - .5)) / fronds * TAU, L = long * (.78 + .34 * R()), H = high * (.75 + .5 * R()), out = [Math.cos(a), Math.sin(a), 0], turn = (R() - .5) * .5, tone = mix(FERN, FRESH, R() * .55 + young);
      const rib = t => { const x = t * L * (.55 + .45 * t), z = H * (1.9 * t - 1.32 * t * t * t) * .92 + .04, s = turn * L * t * t * .5; return [out[0] * x - out[1] * s, out[1] * x + out[0] * s, Math.max(.05, z)]; }, sway = t => t * t * .9 + .05;
      bar(m, Array.from({ length: 13 }, (_, i) => rib(i / 12)), t => .042 * (1 - .82 * t), t => mix([.42, .3, .16], tone, soft(0, .5, t)), STEM, { around: 5, bend: sway, ends: false });
      for (let i = 0; i < pairs; i++) { const t = .16 + .8 * Math.pow(i / (pairs - 1), .92), p = rib(t), T = unit(sub(rib(Math.min(1, t + .02)), rib(t - .02))), S = unit(cross(T, [0, 0, 1])), U = cross(S, T), l = L * .29 * Math.pow(Math.sin(Math.PI * clamp(.13 + .87 * t, 0, 1)), .72) * (.92 + .16 * R()) + .05, w = Math.min(.15, L * .8 / pairs * .52);
        for (const s of [-1, 1]) { const D = unit(add(add(mul(S, s), T, .42 + .5 * t), U, .05)), sag = .2 + .18 * R(), c = mix(tone, FRESH, .3 * t + .14 * R()); blade(m, u => add(add(p, D, l * u), U, l * (.13 * u - sag * u * u)), () => T, u => w * Math.pow(Math.sin(Math.PI * clamp(.1 + .9 * u, 0, 1)), .55) * (1 - .3 * u) * (1 + .16 * Math.sin(u * 26)), v => mix(mul(c, .82), c, v), { rows: 5, cols: 1, fold: .28, bend: sway(t), gloss: .16, flip: s }); } }
      blade(m, u => add(rib(.955 + .045 * u), [0, 0, 0]), () => [-out[1], out[0], 0], u => .05 * (1 - u), tone, { rows: 2, cols: 1, bend: sway(1) });
    } return m.done('fern');
  }
  // young fronds that are still rolled up
  function crozier(seed) {
    const m = mesh(), R = dice(seed); for (let f = 0; f < 3; f++) { const a = R() * TAU, h = .9 + .9 * R(), o = [(R() - .5) * .35, (R() - .5) * .35, 0], d = [Math.cos(a), Math.sin(a), 0], P = [], N = 34, turns = 1.6 + .5 * R(), r0 = .17 + .05 * R(); for (let i = 0; i <= 9; i++) { const t = i / 9; P.push(add(add(o, d, -.16 * Math.sin(t * Math.PI * .8)), [0, 0, 1], h * t)); }
      const top = P[9]; for (let i = 1; i <= N; i++) { const t = i / N, g = t * turns * TAU, r = r0 * (1 - .78 * t), c = add(top, d, r0); P.push([c[0] - d[0] * Math.cos(g) * r, c[1] - d[1] * Math.cos(g) * r, c[2] + Math.sin(g) * r]); }
      bar(m, P, t => .06 * (1 - .45 * t), t => mix([.5, .42, .2], FRESH, soft(0, .35, t)), STEM, { around: 7, bend: t => .5 * Math.min(1, t * 3), gloss: .2 }); for (let i = 12; i < P.length - 6; i += 2) { const p = P[i], T = unit(sub(P[i + 1], P[i - 1])), S = cross(T, d); for (const s of [-1, 1]) blade(m, u => add(add(p, S, 0), unit(add(mul([-d[1], d[0], 0], s), T, .3)), .13 * u), () => T, u => .035 * Math.sin(Math.PI * clamp(.15 + .85 * u, 0, 1)), FRESH, { rows: 2, cols: 1, bend: .5 }); }
    } return m.done('crozier');
  }
  // wood sorrel: thin stalks, each with three heart-shaped leaves that hang a little
  function sorrel(seed) {
    const m = mesh(), R = dice(seed); for (let f = 0; f < 6; f++) { const a = R() * TAU, r = .12 + .5 * R(), h = .34 + .42 * R(), top = [Math.cos(a) * r, Math.sin(a) * r, h], root = [top[0] * .35, top[1] * .35, 0], c = mix([.42, .62, .26], [.62, .76, .34], R()), b0 = R() * TAU, l = .27 + .1 * R(); bar(m, [0, .3, .6, .85, 1].map(t => [lerp(root[0], top[0], t * t), lerp(root[1], top[1], t * t), h * t]), .014, [.6, .5, .3], STEM, { around: 4, bend: t => .5 * t, ends: false });
      for (let k = 0; k < 3; k++) { const g = b0 + k / 3 * TAU, D = [Math.cos(g), Math.sin(g), 0], S = [-D[1], D[0], 0]; blade(m, u => add(add(top, D, l * u), [0, 0, 1], l * (.1 * u - .34 * u * u)), () => S, u => l * .56 * (u < .86 ? Math.pow(u / .86, .8) : 1 - .5 * Math.pow((u - .86) / .14, 2)), v => mix(mul(c, 1.12), c, v), { rows: 5, cols: 2, fold: -.32, bend: .5, gloss: .15, flip: 1 }); }
    } return m.done('sorrel');
  }
  // a broad plant with a few large leaves close to the ground
  function broad(seed) {
    const m = mesh(), R = dice(seed), n = 5 + Math.floor(R() * 3); for (let f = 0; f < n; f++) { const a = (f + .5 * R()) / n * TAU, L = 1.25 * (.75 + .5 * R()), D = [Math.cos(a), Math.sin(a), 0], S = [-D[1], D[0], 0], H = .5 + .5 * R(), c = mix([.3, .5, .28], [.48, .63, .3], R()); blade(m, u => add(mul(D, L * u + .04), [0, 0, 1], H * (1.7 * u - 1.75 * u * u) + .03), () => S, u => L * .3 * Math.pow(Math.sin(Math.PI * Math.pow(u, .72)), .85) + .012, v => mix(mix([.62, .5, .4], c, soft(0, .3, v)), mul(c, 1.1), v), { rows: 9, cols: 3, fold: .22, wave: .1, bend: t => .4 * t, gloss: .35 }); } return m.done('broad');
  }
  // moss: plump cushions that grew into each other, like pillows. lobes: [x, y, how wide, how high] each. It is one skin over all of them, so that only a soft crease shows where two meet
  function pillow(m, lobes, colour, { around = 26, rows = 9, z0 = 0, sink = .16, scale = 1, knobs = .22 } = {}) {
    m.next(); const up = (x, y) => { let s = 0; for (const [a, b, r, h] of lobes) { const d = ((x - a) ** 2 + (y - b) ** 2) / (r * r); if (d < 1) s += (h * Math.pow(1 - d * d, .5)) ** 7; } return s ** (1 / 7) * (1 + knobs * (noise(x * 3.4 + 7, y * 3.4) - .5) + .5 * knobs * (noise(x * 8.2, y * 8.2 + 3) - .5)); }, X = lobes.reduce((a, l) => a + l[0] * l[2], 0) / lobes.reduce((a, l) => a + l[2], 0), Y = lobes.reduce((a, l) => a + l[1] * l[2], 0) / lobes.reduce((a, l) => a + l[2], 0), high = Math.max(...lobes.map(l => l[3]));
    const reach = a => { const C = Math.cos(a), S = Math.sin(a); let far = .02; for (const [p, q, r] of lobes) { const u = (p - X) * C + (q - Y) * S, v = (p - X) * S - (q - Y) * C, k = r * r - v * v; if (k > 0) far = Math.max(far, u + Math.sqrt(k)); } return far; }, G = [];
    for (let i = 0; i <= rows + 1; i++) { const t = Math.min(1, i / rows), row = []; for (let k = 0; k <= around; k++) { const a = k % around / around * TAU, R = [-.5, 0, .5].reduce((s, d) => s + reach(a + d * TAU / around), 0) / 3, r = Math.sin(t * Math.PI / 2) * R, x = X + Math.cos(a) * r, y = Y + Math.sin(a) * r, z = i > rows ? -sink : up(x, y), e = .03; let n = [up(x - e, y) - up(x + e, y), up(x, y - e) - up(x, y + e), 2 * e]; if (i >= rows) n = [Math.cos(a), Math.sin(a), .12]; row.push(m.put([x, y, z0 + z], unit(n), cols(colour, clamp(z / high, 0, 1)), MOSS, i / (rows + 1), k / around, scale, .03)); } G.push(row); }
    for (let i = 0; i <= rows; i++) for (let k = 0; k < around; k++) m.quad(G[i][k], G[i + 1][k], G[i][k + 1], G[i + 1][k + 1]); return up;
  }
  const DEEP = [.14, .185, .07], BRIGHT = [.43, .49, .20], furry = (R, k = 0) => { const a = mix(DEEP, BRIGHT, .1 * R() + k), b = mix(DEEP, BRIGHT, .75 + .3 * R()); return t => mix(a, b, soft(0, .85, t)); };
  // the thin red stalks that moss sends up, on some cushions only
  function stalks(m, R, up, x, y, r, many) { for (let i = 0; i < many; i++) { const a = R() * TAU, d = r * Math.sqrt(R()), p = [x + Math.cos(a) * d, y + Math.sin(a) * d, 0], h = .1 + .1 * R(); p[2] = up(p[0], p[1]) - .02; const t = [p[0] + (R() - .5) * .07, p[1] + (R() - .5) * .07, p[2] + h]; bar(m, [p, add(mix(p, t, .55), [0, 0, 1], .01), t], .008, [.70, .30, .13], STEM, { around: 4, bend: u => .3 * u, ends: false }); lump(m, t, [.02, .02, .034], [.80, .42, .16], FRUIT, { rough: 0, rows: 4, around: 5, low: -1 }); } }
  function cushion(seed) { const m = mesh(), R = dice(seed), n = 1 + Math.floor(R() * 3), L = [[0, 0, .5, .3]]; for (let i = 0; i < n; i++) { const a = R() * TAU, r = .24 + .16 * R(); L.push([Math.cos(a) * .48, Math.sin(a) * .48, r, r * .62]); } pillow(m, L, furry(R)); return m.done('cushion'); }
  // a mound: a hump of old earth and stone with cushions of many sizes on it. They touch here and there, and between them the hump looks out
  function mound(seed, red = 0) {
    const m = mesh(), R = dice(seed), S = [.86, .78 + .14 * R(), .46 + .1 * R()], EARTH = [.34, .27, .20]; lump(m, [0, 0, 0], S, EARTH, STONE + .12 /* earth: hardly any lichen */, { rough: .22, seed, rows: 14, around: 24, low: -.3 }); const skin = (x, y) => S[2] * .94 * Math.sqrt(Math.max(0, 1 - (x / S[0]) ** 2 - (y / S[1]) ** 2)), put = []; let best = null;
    for (let i = 0, k = 0; i < 11 && k < 90; k++) { const big = i < 4, r = big ? .3 + .14 * R() : .11 + .12 * R(), a = R() * TAU, d = big ? .12 + .62 * R() : 1.02 * Math.sqrt(R()), x = Math.cos(a) * d * S[0], y = Math.sin(a) * d * S[1]; if (put.some(p => Math.hypot(p[0] - x, p[1] - y) < (p[2] + r) * (big ? .74 : .92))) continue; put.push([x, y, r]); i++;
      const b = R() * TAU, q = r * (.55 + .3 * R()), u = x + Math.cos(b) * r * .75, v = y + Math.sin(b) * r * .75, z0 = Math.max(0, Math.min(skin(x, y), skin(u, v) + .12) - .05), up = pillow(m, [[x, y, r, r * .62], [u, v, q, q * .6]], furry(R), { around: big ? 24 : 14, rows: big ? 8 : 5, z0, sink: .3 }); if (big && (!best || r > best.r)) best = { x, y, r, up: (p, q) => z0 + up(p, q) }; }
    if (red) stalks(m, R, best.up, best.x, best.y, best.r * .8, 14); return m.done('mound');
  }

  // ---- mushrooms. A cap on a stem, with gills under it
  function cap(m, o, r, h, colour, { tall = 1, lean = [0, 0], flat = .5, seed = 1, stem = [.9, .84, .7] } = {}) {
    const z = h * tall; turned(m, o, [[r * .26, 0], [r * .2, z * .15], [r * .16, z * .5], [r * .17, z * .86], [r * .24, z]], t => mix(mul(stem, .78), stem, t), STEM, { around: 10, lean, wide: r * .2, gloss: .1 });
    const c = [o[0] + lean[0], o[1] + lean[1], o[2] + z], d = r * flat; turned(m, c, [[r * .18, -.02 * r], [r * .55, -.05 * r], [r * .92, -.16 * r]], mix(stem, [.7, .52, .4], .35), CAP + .5, { around: 20, wide: r }); turned(m, c, [[r * .92, -.16 * r], [r * 1.0, -.09 * r], [r * .97, .05 * d], [r * .84, .42 * d], [r * .6, .76 * d], [r * .32, .95 * d], [0, d]], t => mix(mul(colour, 1.12), colour, t), CAP, { around: 20, gloss: .4, rough: .05, seed, wide: r });
  }
  function mushrooms(seed, colour, { many = 4, size = .5, tall = 1, flat = .5 } = {}) {
    const m = mesh(), R = dice(seed); for (let i = 0; i < many; i++) { const a = R() * TAU, k = i ? .4 + .45 * R() : 1, d = i ? size * (.75 + .85 * R()) : 0; cap(m, [Math.cos(a) * d, Math.sin(a) * d, 0], size * k * .62, size * k * (1.1 + .5 * R()), mix(colour, [.86, .66, .4], .25 * R()), { tall, flat: flat * (.85 + .4 * R()), lean: [Math.cos(a) * d * .22, Math.sin(a) * d * .22], seed: seed + i }); } return m.done('mushrooms');
  }
  // the ones that are food: a fat golden one with a small one beside it
  function plump(seed) { const m = mesh(), gold = [1, .64, .17]; cap(m, [0, 0, 0], .5, .62, gold, { flat: .68, lean: [-.05, .03], seed }); cap(m, [.5, -.2, 0], .24, .34, mix(gold, [1, .8, .45], .4), { flat: .7, lean: [.06, -.03], seed: seed + 1 }); return m.done('mushrooms'); }
  // bonnets: many small pale ones on thin stems
  function bonnets(seed) {
    const m = mesh(), R = dice(seed); for (let i = 0; i < 9; i++) { const a = R() * TAU, d = .42 * Math.sqrt(R()), r = .07 + .06 * R(), h = .3 + .42 * R(), o = [Math.cos(a) * d, Math.sin(a) * d, 0], t = [o[0] * 1.35, o[1] * 1.35, h]; bar(m, [o, add(mix(o, t, .5), [0, 0, 1], .03), t], .013, [.72, .62, .5], STEM, { around: 5, bend: u => .25 * u, ends: false }); turned(m, t, [[r, -r * .9], [r * .94, -r * .3], [r * .7, r * .35], [r * .3, r * .75], [0, r * .82]], u => mix([.93, .87, .76], [.72, .56, .44], u), CAP, { around: 12, wide: r, bend: .25, gloss: .25 }); } return m.done('bonnets');
  }
  // brackets that grow out of dead wood, one above the other. They look along x
  function brackets(seed) {
    const m = mesh(), R = dice(seed); for (let i = 0; i < 4; i++) { const r = .2 + .2 * R(), z = .16 + .27 * i, y = (R() - .5) * .5, half = (e, w) => Array.from({ length: 13 }, (_, k) => { const a = (k / 12 - .5) * Math.PI; return [Math.cos(a) * r * e, y + Math.sin(a) * r * e, z + w]; }), rows = [[0, .1], [.45, .105], [.8, .075], [1, .02], [.94, -.02], [.4, -.05], [0, -.06]].map(([e, w], j) => [half(e, w * 1.1 * r / .3), j]); m.next(); const G = rows.map(([row, j]) => row.map(p => m.put(p, unit([p[0] * .6 * (j > 2 ? 1 : .5), (p[1] - y) * .6, j < 3 ? .9 : j < 4 ? .2 : -.9]), mix([.86, .72, .5], [.5, .28, .16], [.95, .6, .35, 0, 0, .1, .2][j]), CAP, j / 6, 0, r, .2))); for (let j = 1; j < G.length; j++) for (let k = 0; k < 12; k++) m.quad(G[j - 1][k], G[j][k], G[j - 1][k + 1], G[j][k + 1]); } return m.done('brackets');
  }

  // ---- what has fallen
  function twig(seed) {
    const m = mesh(), R = dice(seed), P = []; let a = 0, p = [-.9, 0, .05]; for (let i = 0; i <= 9; i++) { P.push(p); a += (R() - .5) * .5; p = [p[0] + .2 * Math.cos(a), p[1] + .2 * Math.sin(a), .05 + .05 * R()]; } bar(m, P, t => .05 * (1 - .6 * t), [.46, .36, .28], WOOD, { around: 6 }); for (let k = 0; k < 2; k++) { const o = P[3 + 3 * k], g = (k ? -1 : 1) * (.6 + .4 * R()); bar(m, [0, .5, 1].map(t => [o[0] + .45 * t * Math.cos(g), o[1] + .45 * t * Math.sin(g), o[2] + .16 * t]), t => .028 * (1 - .6 * t), [.46, .36, .28], WOOD, { around: 5 }); } return m.done('twig');
  }
  // a stone with cushions of moss on it. Its colour is multiplied with that of the place, so the moss is made as much brighter
  function stone(seed, sharp = .8) {
    const m = mesh(), R = dice(seed), S = [1, .74 + .2 * R(), .62 + .2 * R()], GREY = .55; lump(m, [0, 0, 0], S, [1, 1, 1], STONE, { rough: .2, seed, rows: 16, around: 24, sharp, low: -.3 }); const skin = (x, y) => S[2] * .9 * Math.sqrt(Math.max(0, 1 - (x / S[0]) ** 2 - (y / S[1]) ** 2));
    for (let i = 0; i < 2 + seed % 2; i++) { const a = R() * TAU, d = .3 + .25 * R(), x = Math.cos(a) * d, y = Math.sin(a) * d * S[1], c = furry(R), r = .4 + .16 * R(), b = a + 1 + R(), u = x + Math.cos(b) * r * .8, v = y + Math.sin(b) * r * .7, q = r * (.6 + .25 * R()), w = x - Math.cos(b + .7) * r * .8, k = y - Math.sin(b + .7) * r * .7; pillow(m, [[x, y, r, r * .42], [u, v, q, q * .42], [w, k, q * .8, q * .32]], t => mul(c(t), 1 / GREY), { around: 22, rows: 7, z0: Math.min(skin(x, y), skin(u, v) + .1) - .04, sink: .3 }); } return m.done('stone');
  }
  // pebbles: a few smooth ones that lie together on bare earth, washed grey and brown
  function pebbles(seed) {
    const m = mesh(), R = dice(seed), L = [], n = 5 + Math.floor(R() * 4); for (let i = 0, k = 0; i < n && k < 60; k++) { const r = i < 2 ? .16 + .08 * R() : .05 + .08 * R(), a = R() * TAU, d = .75 * Math.sqrt(R()), x = Math.cos(a) * d, y = Math.sin(a) * d; if (L.some(q => Math.hypot(q[0] - x, q[1] - y) < (q[2] + r) * .95)) continue; L.push([x, y, r]); const c = R(), b = R(); lump(m, [x, y, r * .2], [r, r * (.7 + .25 * R()), r * (.5 + .15 * R())], mul(c < .7 ? [.38, .39, .41] : c < .93 ? [.38, .33, .29] : [.47, .46, .44], .75 + .4 * b), STONE + .5, { rough: .12, seed: seed + i * 5, rows: 8, around: 14, low: -.6, gloss: .25 }); i++; } return m.done('pebbles');
  }
  // ---- by a brook. A flat stone that the water has made smooth: whoever stands on it stands TOP times its radius above the ground
  const TOP = .25; function slab(seed) {
    const m = mesh(); turned(m, [0, 0, 0], [[.98, -.5], [1.03, -.12], [1.04, .03], [1.0, .13], [.92, .2], [.78, .238], [.45, TOP], [0, TOP]], [1, 1, 1], STONE + .5, { around: 30, rough: .055, seed, gloss: .16 }); return m.done('slab');
  }
  function boulder(seed) { const m = mesh(), R = dice(seed); lump(m, [0, 0, .06], [1, .76 + .18 * R(), .56 + .16 * R()], [1, 1, 1], STONE + .5, { rough: .17, seed, rows: 14, around: 22, low: -.4, gloss: .14 }); return m.done('boulder'); }
  // a low cushion of small leaves with many sky-blue flowers over it, five round petals each. Their hearts are white, since yellow stands for food
  function posy(seed) {
    const m = mesh(), R = dice(seed), n = 11, GREEN = [.33, .5, .24], BLUE = [.27, .58, .9]; for (let i = 0; i < 15; i++) { const a = (i + .7 * R()) / 15 * TAU * 2.6, l = .3 + .28 * R(), D = [Math.cos(a), Math.sin(a), 0], S = [-D[1], D[0], 0], c = mix(GREEN, FRESH, .5 * R()); blade(m, u => add(mul(D, .06 + l * u), [0, 0, 1], .02 + l * (.75 * u - .62 * u * u)), () => S, u => l * .24 * Math.pow(Math.sin(Math.PI * clamp(.06 + .9 * u, 0, 1)), .7), v => mix(mul(c, .7), c, v), { rows: 3, cols: 1, fold: .3, bend: t => .2 * t, gloss: .2 }); }
    for (let i = 0; i < n; i++) { const a = i * 2.4 + R(), d = .5 * Math.sqrt((i + .4) / n), h = .24 + .2 * R() - .12 * d, o = [Math.cos(a) * d, Math.sin(a) * d, h], up = unit([o[0] * .9, o[1] * .9, .8]), X = unit(cross(up, [0, 1, .2])), Y = cross(up, X), r = .125 + .03 * R(), c = mix(BLUE, [.45, .72, .97], .7 * R()), t0 = R() * TAU; bar(m, [[o[0] * .5, o[1] * .5, 0], add(mul(o, .8), [0, 0, 1], .02), o], .011, GREEN, STEM, { around: 4, bend: u => .35 * u, ends: false });
      for (let k = 0; k < 5; k++) { const g = t0 + k / 5 * TAU, D = add(mul(X, Math.cos(g)), Y, Math.sin(g)), S = add(mul(X, -Math.sin(g)), Y, Math.cos(g)); blade(m, u => add(add(o, D, .02 + r * u), up, .16 * r * Math.sin(u * 2.4)), () => S, u => r * .52 * Math.pow(Math.sin(Math.PI * clamp(.1 + .82 * u, 0, 1)), .6), v => mix([.8, .9, 1], c, soft(.05, .4, v)), { rows: 3, cols: 1, fold: .1, bend: .35, gloss: .1 }); } lump(m, add(o, up, .012), [.032, .032, .024], [.97, .97, .92], FRUIT, { rough: 0, rows: 4, around: 6, low: -1 }); }
    return m.done('posy');
  }
  function cloudberry(seed) { // food: a berry of a dozen plump golden beads, on two small leaves
    const m = mesh(), R = dice(seed), r = .2; for (let i = 0; i < 17; i++) { const z = 1 - 1.75 * (i + .5) / 17, a = i * 2.4, q = Math.sqrt(Math.max(0, 1 - z * z)), k = .078 + .012 * R(); lump(m, [Math.cos(a) * q * r * .72, Math.sin(a) * q * r * .72, r * 1.02 + z * r * .7], [k, k, k], mix([1, .66, .2], [1, .52, .13], R()), FRUIT, { rough: .02, seed: seed + i, rows: 6, around: 9, low: -1, gloss: .75 }); }
    for (const a of [.5, 2.9]) { const D = [Math.cos(a), Math.sin(a), 0], S = [-D[1], D[0], 0]; blade(m, u => add(mul(D, .06 + .3 * u), [0, 0, 1], .03 + .1 * u - .1 * u * u), () => S, u => .13 * Math.pow(Math.sin(Math.PI * clamp(.08 + .9 * u, 0, 1)), .7), [.42, .5, .22], { rows: 4, cols: 1, fold: .2, gloss: .15 }); } return m.done('cloudberry');
  }
  function barrow(seed) { // a mound of loose, bare earth, as wide as Mother's foot, where nobody stands yet. A ring of small stones lies around it
    const m = mesh(), R = dice(seed); turned(m, [0, 0, 0], [[2.5, -.06], [2.24, .06], [2, .3], [1.72, .66], [1.36, 1], [.9, 1.2], [.45, 1.28], [0, 1.3]], t => mix([.66, .64, .64], [1.22, 1.2, 1.16], soft(.1, .8, t)), EARTH + .3, { around: 34, rough: .07, seed }); for (let i = 0; i < 26; i++) { const a = R() * TAU, d = .3 + 1.7 * Math.sqrt(R()), k = .05 + .07 * R(), z = 1.27 * Math.pow(Math.max(0, 1 - (d / 2.3) ** 2), .95); lump(m, [Math.cos(a) * d, Math.sin(a) * d, z], [k, k * .8, k * .7], [.92, .9, .9], EARTH, { rough: .3, seed: seed + i, rows: 5, around: 7, low: -.6 }); }
    for (let i = 0; i < 13; i++) { const a = (i + .25 * R()) / 13 * TAU, d = 2.42 + .12 * R(), k = .15 + .07 * R(); lump(m, [Math.cos(a) * d, Math.sin(a) * d, .03], [k, k * .8, k * .62], mul([.74, .7, .64], .85 + .3 * R()), STONE + .5, { rough: .13, seed: seed + 40 + i, rows: 7, around: 10, low: -.6, gloss: .15 }); } return m.done('barrow');
  }
  function fruit(seed) { // a small wild plum, with the dimple where it hung
    const m = mesh(), r = .3; turned(m, [0, 0, r * .92], [[0, -r * .95], [r * .5, -r * .84], [r * .87, -r * .45], [r, 0], [r * .9, r * .48], [r * .58, r * .82], [r * .22, r * .88], [0, r * .76]], [1, 1, 1], FRUIT, { around: 20, gloss: .8, rough: .03, seed }); bar(m, [[0, 0, r * 1.7], [.02, 0, r * 2], [.08, .02, r * 2.35]], .014, [.4, .3, .2], WOOD, { around: 5 }); return m.done('fruit');
  }
  function nut(seed) { // an acorn that lies on its side, with its cup
    const m = mesh(), r = .2; turned(m, [0, 0, 0], [[0, -r * 1.75], [r * .16, -r * 1.6], [r * .3, -r * 1.42], [r * .72, -r * 1.05], [r * .96, -r * .45], [r, .1 * r], [r * .94, r * .5]], t => mix([.52, .34, .18], [.8, .58, .32], t), FRUIT, { around: 16, gloss: .7, rough: .02, seed }); turned(m, [0, 0, 0], [[r * .9, r * .28], [r * 1.16, r * .34], [r * 1.14, r * .66], [r * .8, r * 1.02], [r * .3, r * 1.2], [r * .1, r * 1.24], [r * .08, r * 1.6], [0, r * 1.62]], [.44, .34, .22], WOOD, { around: 16, wide: .3, seed });
    const { v } = m; for (let i = 0; i < v.length; i += STRIDE) { const [y, z, b, c] = [v[i + 1], v[i + 2], v[i + 5], v[i + 6]]; v[i + 1] = -z; v[i + 2] = y + r * 1.02; v[i + 5] = -c; v[i + 6] = b; } return m.done('nut');
  }
  function egg(seed) { const m = mesh(), r = .24; turned(m, [0, 0, r * .98], [[0, -r], [r * .42, -r * .92], [r * .8, -r * .62], [r, -r * .08], [r * .95, r * .4], [r * .74, r * .88], [r * .42, r * 1.24], [r * .16, r * 1.4], [0, r * 1.44]], [1, 1, 1], FRUIT, { around: 20, gloss: .45, rough: .015, seed }); return m.done('egg'); }
  function bone(seed) { // long, thin in the middle, with two knobs at each end
    const m = mesh(), long = .5, thick = t => .055 + .05 * Math.pow(Math.abs(2 * t - 1), 3), c = [.93, .89, .78], z = .1; bar(m, [0, .12, .3, .5, .7, .88, 1].map(t => [(2 * t - 1) * long, .05 * Math.sin(t * Math.PI), z]), thick, c, STEM, { around: 9, gloss: .2, ends: false }); for (const s of [-1, 1]) for (const e of [-1, 1]) lump(m, [s * (long + .02), e * .085, z], [.12, .1, .1], c, STEM, { rough: .06, seed: seed + s + 2 * e, rows: 8, around: 12, gloss: .2, low: -1 }); return m.done('bone');
  }
  // a fallen log, from one end to the other along x. long and r in cells, so it is made for its place. Its ends are broken, moss grows on its back
  function log(seed, long, r) {
    const m = mesh(), R = dice(seed), N = Math.ceil(long * 2.2), A = 30, bow = .5 * (R() - .5), at = t => [(t - .5) * long, bow * Math.sin(t * Math.PI), r * .8], girth = (a, t) => 1 + .09 * (noise(Math.cos(a) * 2 + seed, Math.sin(a) * 2, t * long * .5) - .5) * 2 + .035 * Math.sin(a * 9 + 4 * noise(t * long * .6, a)) ;
    m.next(); const rows = []; for (let i = 0; i <= N; i++) { const t = i / N, row = []; for (let k = 0; k <= A; k++) { const a = k % A / A * TAU, e = girth(a, t) * r * (1 - .1 * t), jag = i === 0 || i === N ? (i ? 1 : -1) * r * .55 * (noise(Math.cos(a) * 3 + i, Math.sin(a) * 3, seed) - .3) : 0, p = at(t); row.push(m.put([p[0] + jag, p[1] + Math.cos(a) * e, p[2] + Math.sin(a) * e], [0, Math.cos(a), Math.sin(a)], mix([.4, .31, .24], [.5, .41, .32], noise(t * 6, a)), WOOD, t * long, k / A, r, .05)); } rows.push(row); }
    for (let i = 1; i <= N; i++) for (let k = 0; k < A; k++) m.quad(rows[i - 1][k + 1], rows[i][k + 1], rows[i - 1][k], rows[i][k]);
    for (const i of [0, N]) { m.next(); const t = i / N, p = at(t), s = i ? 1 : -1, e = r * (1 - .1 * t), ring = [[1, 0], [.84, -.12], [.6, -.3], [.46, -.75], [0, -1]].map(([q, d]) => Array.from({ length: A + 1 }, (_, k) => { const a = k % A / A * TAU, g = q > .9 ? girth(a, t) : q, jag = q > .9 ? r * .55 * (noise(Math.cos(a) * 3 + i, Math.sin(a) * 3, seed) - .3) : 0; return m.put([p[0] + s * (d * r + jag), p[1] + Math.cos(a) * e * g, p[2] + Math.sin(a) * e * g], q > .5 ? unit([s, -Math.cos(a) * .25, -Math.sin(a) * .25]) : unit([s * .3, -Math.cos(a), -Math.sin(a)]), q > .5 ? [.72, .56, .38] : [.24, .17, .13], CUT, q, k / A, r, 0); })); for (let j = 1; j < ring.length; j++) for (let k = 0; k < A; k++) i ? m.quad(ring[j - 1][k], ring[j][k], ring[j - 1][k + 1], ring[j][k + 1]) : m.quad(ring[j - 1][k + 1], ring[j][k + 1], ring[j - 1][k], ring[j][k]); } // the hollow ends
    for (let i = 0; i < 3; i++) { const t = .2 + .3 * i + .1 * R(), p = at(t), a = .5 + 2 * R(), d = [.3 * (R() - .5), Math.cos(a), Math.sin(a)], o = add(p, [0, Math.cos(a), Math.sin(a)], r * .85); bar(m, [0, .5, 1].map(u => add(o, d, (.25 + .3 * r) * u)), u => r * .16 * (1 - .35 * u), [.42, .33, .25], WOOD, { around: 8 }); } return m.done('log'); // stumps of its branches
  }
  // the root of a great tree, that runs through the ground along points [x, y, thickness]. It is made for its place as well
  function root(pts, seed) {
    const m = mesh(), n = pts.length - 1, N = n * 9, P = [], W = []; for (let i = 0; i <= N; i++) { const f = i / N * n, k = Math.min(n - 1, Math.floor(f)), t = f - k, q = j => pts[clamp(k + j, 0, n)], v = c => cat(q(-1)[c], q(0)[c], q(1)[c], q(2)[c], t), r = Math.max(.05, v(2)); P.push([v(0), v(1), r * .22 - .3 * r * noise(i * .3, seed)]); W.push(r); }
    bar(m, P, t => W[Math.round(t * N)], t => mix([.42, .33, .26], [.5, .4, .3], noise(t * 9, seed)), WOOD, { around: 18, shape: (a, t) => 1 + .1 * Math.sin(a * 5 + 5 * noise(t * 8, seed)) + .12 * (noise(Math.cos(a) * 2 + t * 14, Math.sin(a) * 2, seed) - .5) }); return m.done('root');
  }
  // ---- Mother's own: long roots that run from her feet to the edge of what she senses, and the amber buds that come up there.
  // They go through the land like a thread through cloth: they sink into it, go on below, and come out again, where a clod of earth or two lies that they have pushed up. dry: whether the land at x, y is dry, because in water there are none. Returns their shape and tips: where they end, gaps: where they run below, as [x, y, x, y], and from: for each of its bars the one that it belongs to, or -1
  function threads(reach, foot, seed, dry = () => true) {
    const m = mesh(), R = dice(seed), tips = [], gaps = [], from = [], n = 13, N = 36, far = reach - foot, skin = t => mix([.56, .54, .6], [.62, .5, .52], t) /* as grey as her own roots: they are not from this forest */, down = r => -1.5 * r - .07;
    const way = (P, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); }, spot = (P, t) => { const e = clamp(t, 0, 1) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(e)); return [lerp(P[i][0], P[i + 1][0], e - i), lerp(P[i][1], P[i + 1][1], e - i)]; };
    // P: points on the ground as [x, y]. under: the stretches below, as [from, to] along it, from 0 to 1. thick: at t. z0: how high it starts, long: in cells, of: the bar that it leaves. It sinks slowly, so that less and less of it is seen
    const lay = (P, under, thick, long, of, around, z0) => {
      const last = P.length - 1, r0 = 9 * R(), slope = Math.min(.45, .12 * long), Z = P.map((p, i) => { const t = i / last, r = thick(t), deep = Math.max(0, ...under.map(([a, b]) => soft(-slope, slope, Math.min(t - a, b - t) * long))); return lerp(r * (.9 * noise(t * long * .8, r0 + 3) - .1), down(r), deep); });
      for (let i = 0; i <= last; i++) Z[i] = lerp(z0, Z[i], soft(0, .16, i / last)); from.push(of); const id = from.length - 1;
      bar(m, P.map((p, i) => [p[0], p[1], Z[i]]), t => thick(t) * (.84 + .36 * noise(t * long * 1.5, r0)), skin, WOOD, { around, shape: around > 6 ? (a, t) => 1 + .07 * Math.sin(3 * a + 7 * noise(t * long * .9, r0 + 5)) + .1 * (noise(Math.cos(a) * 1.5 + t * long * 2, Math.sin(a) * 1.5, r0) - .5) : null });
      for (const [a, b] of under) { const twig = b > 1; if (!twig) gaps.push([...spot(P, a), ...spot(P, b)]);
        for (const [t, on] of twig ? [[a, 1]] : [[a, 1], [b, -1]]) { const p = spot(P, t), g = way(P, Math.round(t * last)), r = thick(t), put = (odds, along, side, wide, turn, long) => clod(odds, p[0] + Math.cos(g) * along * on - Math.sin(g) * side, p[1] + Math.sin(g) * along * on + Math.cos(g) * side, turn, wide, long, id); // on: the way it goes down
          for (const e of [-1, 1]) if (!twig || R() < .6) put(.45, .02 + .16 * R(), e * (1.05 * r + .02 + .03 * R()), (.4 + .4 * R()) * r + .03, g - e * on * (.2 + .4 * R()), 1.3 + .8 * R()); if (R() < .75) put(.2, .26 + .12 * R(), (R() - .5) * r, (.4 + .3 * R()) * r + .025, g + 1.57 + (R() - .5), 1.2 + .6 * R()); if (!twig) put(.15, .05 + .4 * R(), (R() < .5 ? -1 : 1) * (2 * r + .1 + .16 * R()), .03 + .03 * R(), 9 * R(), 1.2); }
        if (!twig) for (let k = 0, many = Math.round((b - a) * long * 1.5); k < many; k++) { const t = lerp(a, b, (k + .3 + .4 * R()) / many), p = spot(P, t), r = thick(t), g = way(P, Math.round(t * last)), d = (R() - .5) * 2.4 * r; clod(.08, p[0] - Math.sin(g) * d, p[1] + Math.cos(g) * d, g + (R() - .5), .03 + .3 * r * R(), 1.4, id); } // hardly any along the way
      }
      return { P, Z, id };
    };
    // a piece of loose earth, half in the ground. odds: how likely it is to be there at all, wide: how wide to each side, long: how much longer than wide
    function clod(odds, x, y, turn, wide, long, of) {
      const o = R(), q = 9 * o / odds, k = wide < .07 ? 2 : 4, l = wide * long; if (o > odds || !dry(x, y)) return;
      from.push(of); bar(m, Array.from({ length: k + 1 }, (_, i) => { const u = lerp(-l, l, i / k); return [x + Math.cos(turn) * u, y + Math.sin(turn) * u, -.25 * wide]; }), t => Math.max(.3, Math.sqrt(1 - .95 * (2 * t - 1) ** 2)) * wide, [1, 1, 1], EARTH, { around: k + 3, shape: (a, t) => .7 + .6 * noise(Math.cos(a) * 1.8 + t * 3, Math.sin(a) * 1.8, q) });
    }
    const twig = (root, t, thick) => { // a small one that leaves it to the side, runs along for a while and goes into the ground
      const i = Math.round(t * (root.P.length - 1)), p = root.P[i], side = R() < .5 ? -1 : 1, g0 = way(root.P, i) + side * (.4 + .35 * R()), l = .9 + .8 * R(), w = 9 * R(), T = []; let [x, y] = p; for (let k = 0; k <= 9; k++) { T.push([x, y]); const g = g0 + side * .5 * k / 9 + 1.6 * (noise(k * .5, w) - .5); x += Math.cos(g) * l / 9; y += Math.sin(g) * l / 9; }
      const r = .5 * thick(t); lay(T, [[.8, 2]], u => lerp(r, .35 * r, u), l, root.id, 6, root.Z[i]);
    };
    for (let i = 0; i < n; i++) {
      const a = (i + .5 * (R() - .5)) / n * TAU, w = 2.2 + R(), s = R() * 9, P = []; for (let k = 0; k <= N; k++) { const t = k / N, r = lerp(foot, reach, t), g = a + .16 * Math.sin(t * 5 * w * .5 + s) * (1 - .3 * t) + .05 * Math.sin(t * 17 + s) + .12 * (noise(t * 7, i * 3.7) - .5); P.push([Math.cos(g) * r, Math.sin(g) * r]); }
      const two = i % 3 > 0, gap = (at, long) => [at - long / 2, at + long / 2], under = two ? [gap(.30 + .1 * R(), .11 + .05 * R()), gap(.68 + .08 * R(), .11 + .05 * R())] : [gap(.44 + .16 * R(), .17 + .07 * R())], thick = t => lerp(.17, .055, Math.pow(t, .6)) * (.7 + .3 * soft(0, .14, t)), root = lay(P, under, thick, far, -1, 9, down(.12)) /* it comes up from under her */; tips.push([...P[N], root.Z[N]]);
      if (R() < .6) twig(root, under[0][0] - .1, thick); if (R() < .5) twig(root, under[under.length - 1][1] + .1, thick); if (!(i % 2)) continue;
      const o = Math.round(lerp(two ? .5 : under[0][0] - .1, two ? .52 : under[0][0] - .06, R()) * N), Q = P.slice(o).map((p, k) => { const t = k / (N - o), g = Math.atan2(p[1], p[0]) + .3 * t * (1.2 - .2 * t) + .1 * t * (noise(t * 5, i) - .5), r = Math.hypot(p[0], p[1]) - .3 * t; return [Math.cos(g) * r, Math.sin(g) * r]; }), long = far * (1 - o / N), t0 = thick(o / N), slim = t => lerp(.72 * t0, .05, t), kid = lay(Q, [gap(.5 + .14 * R(), .2 + .1 * R())], slim, long, root.id, 8, root.Z[o]); tips.push([...Q[Q.length - 1], kid.Z[Q.length - 1]]);
    }
    return { ...m.done('threads'), tips, gaps, from };
  }
  function bud(seed) { // where one of Mother's roots ends: it swells and glows like her chamber
    const m = mesh(), r = .1 + .03 * dice(seed)(); turned(m, [0, 0, r * .45], [[0, -r * .8], [r * .8, -r * .5], [r, 0], [r * .8, r * .45], [r * .4, r * .72], [0, r * .8]], [.98, .62, .16], BUD, { around: 14, gloss: .9 }); return m.done('bud');
  }

  // the shapes that are the same everywhere, several of each kind. Whatever is made for one place (log, root, threads) comes from biome.js
  const SHAPES = {
    fern: [1, 2, 3].map(s => () => fern(s * 17, { fronds: 8 + s % 3 })), small: [1, 2].map(s => () => fern(s * 31, { fronds: 6, long: 1.7, high: 1.1, pairs: 9, young: .25 })), crozier: [1, 2].map(s => () => crozier(s * 5)), sorrel: [1, 2, 3].map(s => () => sorrel(s * 11)), broad: [1, 2].map(s => () => broad(s * 7)), cushion: [1, 2, 3, 4].map(s => () => cushion(s * 3)), mound: [1, 2, 3, 4, 5].map(s => () => mound(s * 41, s === 2 || s === 5)), pebbles: [1, 2, 3, 4].map(s => () => pebbles(s * 59)),
    boletes: [1, 2].map(s => () => mushrooms(s * 19, [.66, .4, .22], { many: 3 + s, size: .85, flat: .62 })), russet: [1, 2].map(s => () => mushrooms(s * 23, [.8, .42, .2], { many: 5, size: .5, flat: .38 })), bonnets: [1, 2].map(s => () => bonnets(s * 29)), brackets: [1, 2].map(s => () => brackets(s * 37)),
    twig: [1, 2].map(s => () => twig(s * 43)), stone: [1, 2, 3].map(s => () => stone(s * 47, s === 3 ? .4 : .85)), fruit: [() => fruit(1)], edible: [() => plump(5)], nut: [() => nut(3)], egg: [() => egg(5)], bone: [() => bone(7)], bud: [1, 2].map(s => () => bud(s * 53)),
    slab: [1, 2, 3, 4].map(s => () => slab(s * 61)), boulder: [1, 2, 3, 4].map(s => () => boulder(s * 67)), posy: [1, 2, 3].map(s => () => posy(s * 71)), cloudberry: [() => cloudberry(3)], barrow: [() => barrow(9)]
  }, made = new Map();
  function get(kind, i = 0) { const L = SHAPES[kind], k = kind + i % L.length; if (!made.has(k)) made.set(k, L[i % L.length]()); return made.get(k); } // worked out when it is first asked for
  // the same shape with about a third of its triangles, for shadows and for a view from far away. Every part of a shape is a net of rows and columns. Of these only every second one stays, and the points of the others move onto it
  const lighter = new Map(); function light(s) {
    if (lighter.has(s)) return lighter.get(s); const V = s.data, n = V.length / STRIDE, to = Uint32Array.from({ length: n }, (_, i) => i), keep = (N, m, r) => { const L = Array.from({ length: m + 1 }, (_, i) => r(i * N / m)); return Array.from({ length: N + 1 }, (_, i) => L.reduce((a, b) => Math.abs(b - i) < Math.abs(a - i) ? b : a)); };
    for (let i = 0; i < n;) {
      const id = V[STRIDE * i + 7]; let j = i, w = 1; while (j < n && V[STRIDE * j + 7] === id) j++; const u = k => V[STRIDE * k + 12]; while (i + w < j && Math.abs(u(i + w) - u(i)) < 1e-6) w++; const rows = Math.floor((j - i) / w); let even = w > 2 && rows > 2 && j - i - rows * w <= 2; for (let r = 0; even && r < rows; r++) for (let c = 1; c < w; c++) if (Math.abs(u(i + r * w + c) - u(i + r * w)) > 1e-6) { even = false; break; }
      if (even) { const a = STRIDE * (i + w), b = a + STRIDE * (w - 1), round = Math.hypot(V[a] - V[b], V[a + 1] - V[b + 1], V[a + 2] - V[b + 2]) < 1e-5, C = keep(w - 1, Math.max(round ? 3 : 2, Math.ceil((w - 1) / 2)), Math.round), R = keep(rows - 1, Math.max(2, Math.floor((rows - 1) / 2)), Math.floor); for (let r = 0; r < rows; r++) for (let c = 0; c < w; c++) to[i + r * w + c] = i + R[r] * w + C[c]; } i = j;
    }
    const at = new Int32Array(n).fill(-1), data = [], index = [], put = i => { if (at[i] < 0) { at[i] = data.length / STRIDE; for (let k = 0; k < STRIDE; k++) data.push(V[STRIDE * i + k]); } return at[i]; }; for (let i = 0; i < s.index.length; i += 3) { const a = to[s.index[i]], b = to[s.index[i + 1]], c = to[s.index[i + 2]]; if (a !== b && b !== c && a !== c) index.push(put(a), put(b), put(c)); }
    const o = { ...s, data: new Float32Array(data), index: new Uint32Array(index) }; lighter.set(s, o); return o;
  }
  return { STRIDE, TOP, SHAPES, get, light, log, root, threads, noise, dice };
})();
if (typeof module !== 'undefined') module.exports = Flora;
