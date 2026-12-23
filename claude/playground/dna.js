// A genome as DNA. Every instruction is one rung of a double helix, in the colour of its kind, so a longer genome is a longer strand.
// view: one helix to look at. film: two parents' helices come apart, and one half of each becomes the offspring's. Both only say what stands where at a time t; app.js draws it.
// One unit is the distance from rung to rung. x: right, y: away from the eye, z: up
const Dna = (() => {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), mix = (a, b, t) => a + (b - a) * t, mixV = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), soft = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const chance = a => () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32; };
  // the kinds of instruction: what the page calls them, and their colour
  const KIND = { size: ['Size', '#4b4350'], bud: ['Growth', '#4f9a4a'], vary: ['Variant', '#e58a2c'], seg: ['Segment', '#2f6fb0'], mus: ['Muscle', '#c8372f'], org: ['Organ', '#8d4fa8'], web: ['Membrane', '#2aa79b'], skin: ['Skin', '#e3b93a'], mark: ['Marking', '#d9679a'] };
  const COLOUR = Object.fromEntries(Object.entries(KIND).map(([k, [, h]]) => [k, hex(h)])), pale = (c, t = .42) => mixV(c, [1, .97, .9], t);
  const TURN = Math.PI * 2 / 10.5, R = 3, BACK = .5, RUNG = .33, OVER = .7; // as in real DNA: ten and a half rungs to a turn, and a right-handed screw

  // ---- reading. The text lists instructions kind by kind, which would give every creature the same few blocks of colour. The strand follows the body instead: from the head along the trunk, each segment with its muscles and organs, then what grows out of it
  const known = new Map();
  function read(text) {
    if (known.has(text)) return known.get(text); const G = Genetics.read(text), of = k => G.ins.filter(i => i.kind === k), buds = of('bud'), out = [], seen = new Set(), add = i => { if (!seen.has(i)) { seen.add(i); out.push(i); } };
    const seg = id => { const s = of('seg').find(x => x.id === id); if (!s || seen.has(s)) return; add(s); of('mus').filter(m => m.args[0] === id).forEach(add); of('org').filter(o => o.args[1] === id).forEach(add); };
    const bud = b => { if (seen.has(b)) return; add(b); of('vary').filter(v => v.args[0] === b.id).forEach(add); const ids = b.parts.map(p => p.seg); ids.forEach(seg); of('web').filter(w => w.args[0] === b.id).forEach(add); buds.filter(c => ids.includes(c.args[0])).forEach(bud); };
    buds.filter(b => b.args[0] === '-').forEach(bud); buds.forEach(bud); G.ins.forEach(add);
    const s = out.find(i => i.kind === 'seg'), t = ((s && of('skin').find(k => k.id === s.skin) || of('skin')[0] || {}).tone) || { hue: 30, sat: .2, lum: .5 }, r = { rungs: [{ kind: 'size', key: 'size', sig: String(G.size) }, ...out.map(i => ({ kind: i.kind, key: i.kind + ' ' + i.id, sig: JSON.stringify(i) }))], tone: hsl(t.hue, Math.max(t.sat, .12), clamp(t.lum, .3, .62)) };
    if (known.size > 300) known.clear(); known.set(text, r); return r;
  }
  const hsl = (h, s, l) => { h = ((h % 360) + 360) % 360 / 30; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; };
  const count = text => { const n = {}; for (const r of read(text).rungs) n[r.kind] = (n[r.kind] || 0) + 1; return Object.entries(KIND).filter(([k]) => n[k]).map(([k, [name, colour]]) => ({ name, colour, n: n[k] })); };

  // ---- drawing with bars (tubeVS in shaders.js)
  const bag = () => ({ f: new Float32Array(20 * 600), n: 0 });
  function bar(o, p, q, u, v, r0, r1, c, id, light = 0, alpha = 1) {
    if (o.n * 20 >= o.f.length) { const f = new Float32Array(o.f.length * 2); f.set(o.f); o.f = f; } const f = o.f, i = o.n++ * 20;
    f[i] = p[0]; f[i + 1] = p[1]; f[i + 2] = p[2]; f[i + 3] = r0; f[i + 4] = q[0]; f[i + 5] = q[1]; f[i + 6] = q[2]; f[i + 7] = r1; f[i + 8] = u[0]; f[i + 9] = u[1]; f[i + 10] = u[2]; f[i + 11] = id; f[i + 12] = v[0]; f[i + 13] = v[1]; f[i + 14] = v[2]; f[i + 15] = alpha; f[i + 16] = c[0]; f[i + 17] = c[1]; f[i + 18] = c[2]; f[i + 19] = light;
  }
  function rod(o, p, q, c, id, light, alpha, r = RUNG) { const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; bar(o, p, q, d, d, r, r, c, id, light, alpha); }
  // a frame says how a helix stands: where its first rung is, how it is turned at the level mid, and how tightly it is wound. at: a point of it. side -1 and 1 are the two strands, k the way out from the axis
  const at = (F, i, side, k = 1) => { const a = F.spin - F.wind * (i - F.mid), r = side * k * R, x = F.x + Math.cos(a) * r, y = (F.y || 0) + Math.sin(a) * r, z = F.top - i; return F.lean ? [x * F.lean[1] + z * F.lean[0], y, z * F.lean[1] - x * F.lean[0]] : [x, y, z]; };
  function spine(o, F, side, from, to, c, id, alpha = 1) {
    if (to - from < .05) return; const n = Math.max(1, Math.round(to - from)), h = (to - from) / n, way = i => { const a = at(F, i - .01, side), b = at(F, i + .01, side); return [0, 1, 2].map(k => (b[k] - a[k]) * 50 * h); }; let p = at(F, from, side), u = way(from);
    for (let k = 1; k <= n; k++) { const i = from + h * k, q = at(F, i, side), v = way(i); bar(o, p, q, u, v, BACK, BACK, c, id, 0, alpha); p = q; u = v; }
  }
  const half = (o, F, i, side, c, id, light = 0, alpha = 1, k = 1) => { if (k > .02) rod(o, at(F, i, side, 1), at(F, i, side, 1 - k), c, id, light, alpha, RUNG * Math.min(1, k * 3)); };
  const ink = (r, side) => side < 0 ? COLOUR[r.kind] : pale(COLOUR[r.kind]);

  // ---- one helix. strands: the colours of its two sides, the creature's own or those of its parents
  const own = s => [s.tone, pale(s.tone, .3)];
  function view(text, from) { const s = read(text), c = from ? [own(read(from[0]))[0], own(read(from[1] || from[0]))[1]] : own(s), n = s.rungs.length;
    return { n, frame(spin, lean = 0) { const o = bag(), F = { x: 0, top: (n - 1) / 2, spin, wind: TURN, mid: (n - 1) / 2, lean: lean ? [Math.sin(lean), Math.cos(lean)] : null }; for (const side of [-1, 1]) { spine(o, F, side, -OVER, n - 1 + OVER, c[side < 0 ? 0 : 1], side < 0 ? 1 : 2); s.rungs.forEach((r, i) => half(o, F, i, side, ink(r, side), 10 + 2 * i + (side > 0))); } return { solid: o.f, n: o.n, clear: o.f, m: 0 }; } }; }

  // how a helix leans to the side, so that a long one also fills a wide picture: the angle, and the size of one unit in pixels
  function pose(n, W, H, most, least = 0) { const l = n + 2.5, w = 2 * (R + BACK), of = a => Math.min(most / w, W / (l * Math.sin(a) + w * Math.cos(a)), H / (l * Math.cos(a) + w * Math.sin(a))); let best = [least, of(least)]; for (let a = least + .05; a < 1.3; a += .05) if (of(a) > best[1] * 1.03) best = [a, of(a)]; return best; }

  // ---- the film. spec: { base, donor, child: genome texts, spontaneous }. donor is empty for a mutation
  function film(spec) {
    const b = read(spec.base), d = spec.donor ? read(spec.donor) : null, c = read(spec.child), nb = b.rungs.length, nd = d ? d.rungs.length : 0, n = c.rungs.length, was = new Map(b.rungs.map((r, j) => [r.key, j])), cb = own(b), cd = d ? own(d) : cb;
    // what became of each instruction: kept as it was, or changed or new. Those last ones come from the donor, and land when everything else is in place
    const L = c.rungs.map((r, i) => { const j = was.has(r.key) ? was.get(r.key) : -1; return { r, i, j, kept: j >= 0 && b.rungs[j].sig === r.sig }; }), stay = new Set(L.map(x => x.j)), used = new Set();
    // an instruction that the offspring has lost keeps its place until the end, then leaves, and the gap closes
    b.rungs.forEach((r, j) => { if (stay.has(j)) return; let k = -1, top = -1; L.forEach((x, i) => { if (x.j < j && x.j > top) { top = x.j; k = i; } }); L.splice(k + 1, 0, { r, j, kept: false, lost: true }); }); let before = 0; L.forEach((x, m) => { x.i = m; x.shut = before; if (x.lost) before++; }); const N = L.length, fresh = L.filter(x => !x.kept);
    if (d && !spec.spontaneous) for (const x of fresh) if (!x.lost) { let best = 1e9; d.rungs.forEach((r, k) => { const q = Math.abs(k / nd - x.i / N) + (r.kind === x.r.kind ? 0 : 5) + (used.has(k) ? 2 : 0); if (q < best) { best = q; x.k = k; } }); used.add(x.k); }
    // the hours of the film, in seconds
    const T = { loose: d ? [1.1, 2.9] : [.9, 2.6], split: d ? [2.6, 3.6] : [2.3, 3.3], fade: d ? [3.1, 4] : [2.9, 3.8], join: d ? [3.4, 4.8] : [3.2, 4.3], fill: d ? 4.4 : 3.9, spread: clamp(n * .032, 1, 1.8), fly: .95 }; T.full = T.fill + T.spread + T.fly; T.last = T.full - .25; T.land = T.last + 1.15 + .12 * Math.min(6, Math.max(0, fresh.length - 1)); if (before) T.land = Math.max(T.land, T.last + 1.9); T.wind = [T.land + .35, T.land + 2.4]; T.end = T.wind[1] + 1.4;
    for (const x of L) { const g = chance(x.i + n * 7); x.g = [g(), g(), g(), g()]; }
    fresh.forEach((x, k) => { x.t = T.last + .12 * Math.min(6, k); x.dur = 1.15; }); for (const x of L) if (x.kept || x.lost) { x.t = T.fill + T.spread * x.i / n + .12 * x.g[0]; x.dur = T.fly; }
    const focus = fresh.length ? fresh.reduce((a, x) => a + x.i, 0) / fresh.length : (N - 1) / 2, spanF = fresh.length ? Math.max(...fresh.map(x => Math.abs(x.i - focus))) : n;

    function frame(t, D, tilt = 0) { // D: how far each parent stands from the middle. tilt: how far the offspring's helix leans in the end
      const o = bag(), g = bag(), halo = [], loose = 1 - soft(...T.loose, t), wound = soft(...T.wind, t), sway = m => mix(1.3 / m, TURN, t < T.wind[0] ? loose : wound), J = soft(...T.join, t), S = soft(...T.split, t), gone = 1 - soft(...T.fade, t), shut = before ? soft(T.last + 1.1, T.last + 1.8, t) : 0, now = N - before * shut, level = x => x.i - x.shut * shut; // now: how many levels the offspring has at this time
      // the turning slows to a stop while the strands loosen, and starts again when the offspring's are wound
      const calm = Math.min(t, T.loose[1]), turn = -.75 * (T.loose[1] - calm) * (.35 + .65 * (1 - calm / T.loose[1])) , again = t > T.wind[0] ? 2.1 * (t - T.wind[0]) * soft(T.wind[0], T.wind[1], t) : 0, spin = turn - .18 * (1 - loose) * (1 - wound) - again;
      const tip = tilt * wound, F = (x, m) => ({ x, top: (m - 1) / 2, mid: (m - 1) / 2, spin, wind: sway(m), lean: tip > .001 ? [Math.sin(tip), Math.cos(tip)] : null }), child = F(0, now), X = d ? D : 0, apart = R * (d ? .75 : 1.25) * S;
      const slide = (from, m) => { const f = { ...from, long: mix(m, now, J) }; f.x = mix(from.x, 0, J); f.top = f.mid = (f.long - 1) / 2; f.wind = mix(from.wind, child.wind, J); return f; }; // a half on its way to its place in the offspring
      const A = slide({ ...F(-X, nb), x: -X - apart }, nb), left = d ? { ...F(-X, nb), x: -X + apart * (1 - J), y: 3.4 * J } : { ...F(0, nb), x: apart + 2.2 * S };
      // the base: its left half stays, with every instruction that the offspring keeps
      spine(o, A, -1, -OVER, A.long - 1 + OVER, cb[0], 1); for (const x of L) if (x.j >= 0 && !(x.lost && t > T.last)) half(o, A, mix(x.j, level(x), J), -1, ink(b.rungs[x.j], -1), 10 + 2 * x.j, 0, 1, x.kept || x.lost ? 1 : 1 - soft(x.t + .35, x.t + .8, t));
      // its right half fades. What was on it waits, and then goes over one by one
      const fades = (F, side, m, c, id) => { if (gone >= 1) spine(o, F, side, -OVER, m - 1 + OVER, c, id); else if (gone > .01) spine(g, F, side, -OVER, m - 1 + OVER, c, id, gone); };
      fades(left, 1, nb, cb[1], 2); if (gone > .01) b.rungs.forEach((r, j) => { const x = L.find(x => x.j === j); if (!(d && (x.kept || x.lost))) half(gone >= 1 ? o : g, left, j, 1, ink(r, 1), 11 + 2 * j, 0, gone); });
      if (d) {
        const right = { ...F(X, nd), x: X - apart * (1 - J), y: 3.4 * J }, B = slide({ ...F(X, nd), x: X + apart }, nd); fades(right, -1, nd, cd[0], 3); const taken = new Set(fresh.map(x => x.k)); if (gone > .01) d.rungs.forEach((r, k) => { if (!taken.has(k)) half(gone >= 1 ? o : g, right, k, -1, ink(r, -1), 300 + 2 * k, 0, gone); });
        spine(o, B, 1, -OVER, B.long - 1 + OVER, cd[1], 4); d.rungs.forEach((r, k) => half(o, B, k, 1, ink(r, 1), 301 + 2 * k, 0, 1, k > B.long - .5 ? 0 : 1 - soft(T.join[0] - .3 + .4 * k / nd, T.join[0] + .3 + .4 * k / nd, t))); L.forEach(x => { x.home = x.kept || x.lost ? [left, x.j, 1] : x.k >= 0 ? [right, x.k, -1] : null; });
      } else { spine(o, child, 1, -OVER, mix(-OVER, now - 1 + OVER, soft(T.fill, T.full - .3, t)), cb[1], 4); L.forEach(x => { x.home = null; }); }
      // the offspring's instructions on their way
      for (const x of L) for (const side of x.kept || x.lost && t <= T.last ? [1] : [-1, 1]) {
        if (x.lost && t > T.last) { // it leaves: it lights up, comes loose, and is gone
          const e = soft(T.last + .45, T.last + 1.5, t), a = 1 - soft(T.last + .8, T.last + 1.5, t), p = [at(child, x.i - x.shut * shut, side, 1), at(child, x.i - x.shut * shut, side, 0)].map((q, i) => [q[0] + e * R * 3.2, q[1] - 4 * e, q[2] + 1.6 * e + (i ? side : -side) * -.8 * e]); if (a > .01) { rod(a < 1 ? g : o, p[0], p[1], ink(x.r, side), 600 + 2 * x.i + (side > 0), .4 * soft(T.last, T.last + .4, t), a, RUNG * 1.25); halo.push([p[0].map((y, i) => (y + p[1][i]) / 2), .7 * soft(T.last, T.last + .4, t) * a, ink(x.r, -1)]); } continue; }
        const f = clamp((t - x.t) / x.dur, 0, 1), e = f * f * (3 - 2 * f), to = [at(child, level(x), side, 1), at(child, level(x), side, 0)], c1 = ink(x.r, side); let from, c0 = c1, size = 1;
        if (x.home) { const [H, i, s] = x.home; from = [at(H, i, s, 1), at(H, i, s, 0)]; if (H === left) c0 = ink(b.rungs[i], s); else c0 = ink(d.rungs[i], s); const w = (1 - gone) * (1 - e) * .22; from = from.map(p => [p[0], p[1], p[2] + w * Math.sin(t * 2.1 + x.g[1] * 6.3)]); if (!x.kept && !x.lost) { const near = soft(T.fade[1], T.fill + 1.4, t) * .95, q = [R + 3.1, -1.5, child.top - level(x)]; from = from.map(p => { const c = from[0].map((y, i) => (y + from[1][i]) / 2); return p.map((y, i) => y + (q[i] - c[i]) * near); }); if (side > 0 && f <= 0) continue; } }
        else { const a = x.g[0] * 6.28 + t * .4, q = x.g[1] * 2 - 1, r = R * (1.9 + 2.6 * x.g[2]) * (x.kept || x.lost ? 1 : .8), m = [(x.g[0] < .5 ? -1 : 1) * r * (.75 + .25 * Math.cos(a)), Math.sin(a) * r * .5, child.top - level(x) + (x.g[3] - .5) * 9 + .3 * Math.sin(t * 1.7 + a)], v = [Math.cos(a * 2 + t * .6) * Math.sqrt(1 - q * q), Math.sin(a * 2 + t * .6) * Math.sqrt(1 - q * q), q].map(y => y * R / 2 * side); from = [m.map((y, i) => y + v[i]), m.map((y, i) => y - v[i])]; size = soft(T.fade[0] + x.g[2] * .7, T.fade[1] + x.g[2] * .7, t); if (size < .02) continue; }
        const mid = p => p[0].map((y, i) => (y + p[1][i]) / 2), dir = p => { const v = p[1].map((y, i) => y - p[0][i]), l = Math.hypot(...v) || 1; return v.map(y => y / l); }, m0 = mid(from), m1 = mid(to), via = [mix(m0[0], m1[0], .45), Math.min(m0[1], m1[1]) - 4.5 - 2 * x.g[3], mix(m0[2], m1[2], .5) + 2.5 + 2 * x.g[2]], m = [0, 1, 2].map(i => (1 - e) ** 2 * m0[i] + 2 * e * (1 - e) * via[i] + e * e * m1[i]); let v = mixV(dir(from), dir(to), e); const l = Math.hypot(...v) || 1; v = v.map(y => y / l * R / 2 * size);
        const old = x.kept || x.lost, past = t - x.t - x.dur, flash = old ? 0 : f <= 0 ? 0 : past < 0 ? .3 * e : .1 + .25 * Math.exp(-past * 2.2) + .1 * Math.sin(past * 3.2), pop = 1 + (old ? .2 : .3) * Math.exp(-Math.max(0, past) * 5) * soft(.75, 1, f);
        const r = RUNG * size * pop * (old ? 1 : 1 + .15 * e), cut = 1 - Math.max(0, r - .38) / (R / 2); /* a thick one is a little shorter, so that it does not come out through the strand */ rod(o, m.map((y, i) => y - v[i] * cut), m.map((y, i) => y + v[i]), mixV(c0, c1, e), 600 + 2 * x.i + (side > 0), flash, 1, r); if (!old && f > 0) halo.push([m, past < 0 ? .5 * e : .28 + .9 * Math.exp(-past * 2.6) + .1 * Math.sin(past * 3.2), c1]);
      }
      return { strands: { solid: o.f, n: o.n, clear: g.f, m: g.n }, halo };
    }
    // the camera: both parents in full, then the offspring, then close to what has changed, and back
    function eye(t, W, H, top, foot) {
      const free = H - top - foot, two = Math.min(free / (Math.max(nb, nd) + 2.5), (d ? Math.min(W / 2 - 14, 190) : Math.min(W * .5, 230)) / (2 * R + 2 * BACK)), J = soft(...T.join, t), long = mix(Math.max(nb, nd), N, J), one = Math.min(free / (long + 2.5), Math.min(W * .5, 230) / (2 * R + 2 * BACK)), near = Math.max(one, Math.min(one * 1.9, free / (2 * spanF + 7), W / 17)), k = soft(T.last - .5, T.last + .7, t) * (1 - soft(T.land + .1, T.land + 1.5, t)), [tilt, big] = pose(n, W - 28, free, Math.min(W * .5, 240), W < H ? Math.min(.22, (W * .5) / free) : .3);
      const s = mix(mix(mix(two, one, J), near, k), big, soft(...T.wind, t)); return { s, tilt, D: clamp(W / 4, 0, 250) / two, z: ((N - 1) / 2 - focus) * k, names: 1 - soft(T.split[0], T.split[1], t), told: soft(T.land + .9, T.land + 1.5, t), skip: soft(.8, 1.3, t) * (1 - soft(T.last - .6, T.last - .2, t)) };
    }
    return { len: T.end, T, frame, eye, fresh: fresh.length, reach: Math.max(nb, nd, N) / 2 + 4 };
  }
  return { KIND, read, count, view, pose, film };
})();
if (typeof module !== 'undefined') module.exports = Dna;
