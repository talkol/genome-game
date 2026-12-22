// Plays a learned move: turns a clip (see motor.js) into joint angles, a place for the body and effects at one moment in time.
// It only reads clips, so a game can use this file without the learning engine. The drawing half paints effects on a flat canvas over the 3D view.
const Player = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, frac = x => x - Math.floor(x), TAU = Math.PI * 2, REST = .9;
  const SPRAY = 1; // body lengths of a spray that are drawn: some go much further
  const rnd = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

  // a value between keys. Loops wrap around, one-shots stop at their ends; the curve passes through every key
  function between(get, k, n, loop) {
    const a = Math.floor(k), f = k - a, at = i => get(loop ? ((i % n) + n) % n : clamp(i, 0, n - 1)); if (n < 2) return at(0); const p0 = at(a - 1), p1 = at(a), p2 = at(a + 1), p3 = at(a + 2);
    return p1 + .5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));
  }

  const length = c => c.loop ? c.seconds : c.seconds * (c.repeat || 1); // of one performance
  // everything about a clip at t seconds after its start, for a body of n segments
  function at(c, t, n) {
    const N = c.n, cyc = !!(c.loop || c.repeat), total = length(c), round = total + (c.loop ? 0 : REST), m = c.loop ? 0 : Math.floor(t / round), tt = c.loop ? t : t - m * round, u = c.loop ? frac(t / c.seconds) : clamp(tt / total, 0, 1), after = c.loop ? 0 : clamp((tt - total) / REST, 0, 1);
    const k = cyc ? frac(tt / c.seconds) * N : u * (N - 1), out = { angles: new Float32Array(3 * n), root: [0, 0, 0, 0, 0, 0], off: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, go: [0, 0], u, after, round: m, total };
    let amp = 1; if (c.repeat) amp = c.rise ? 1 : ease(tt / .18) * (1 - ease((tt - total + .1) / .35)); // a running attack starts from standing and comes to a stop
    for (const [i, a, v] of c.bones) if (i < n) out.angles[3 * i + a] = between(j => v[j], k, N, cyc) * amp;
    for (let q = 0; q < 6; q++) out.root[q] = between(j => c.root[j][q], k, N, cyc) * amp;
    const H = c.heading || [-1, 0], S = c.size; let far = 0; // how far it has come, in body lengths
    if (c.scroll) far = m * c.scroll.at(-1) + between(j => c.scroll[j], u * (N - 1), N, false);
    else if (c.loop) far = Math.min(c.flow || 0, 2.6 * c.seconds) * t / c.seconds;
    if (c.glide) { out.off[2] = .025 * S * Math.sin(t * 1.7); out.roll = 3 * Math.sin(t * 1.1); out.pitch = 1.5 * Math.sin(t * 1.7 + 1); }
    if (c.tuck) out.tuck = ease(u / .28) * (1 - ease((u - .76) / .22)); // how far the body has gone into its shell
    if (c.dash) { // rush, strike, bounce back a little
      const h = c.hit || .93, D = clamp((c.flow || .4) * (c.repeat || 2), .8, 3.5), s = u < h ? Math.pow(u / h, 1.7) : 1; far = m * D * .8 + D * .8 * s; const x = u < h ? .3 * Math.pow(u / h, 2) - .12 * ease(u / .3) * (1 - u / h) : .3 - .1 * ease((u - h) / (1 - h)); out.off[0] = -S * x * (1 - ease(after)); out.pitch += u > h ? -5 * Math.sin(Math.PI * (u - h) / (1 - h)) : 0;
    }
    if (c.swoop) { const h = c.hit || .72, up = u < .4 ? ease(u / .4) : u < h ? 1 - Math.pow((u - .4) / (h - .4), 1.6) : .55 * Math.sin(Math.PI * .5 * (u - h) / (1 - h)); out.off[2] = S * .75 * up * (1 - ease(after)); out.pitch = u < .4 ? -14 * Math.sin(Math.PI * u / .4) : u < h ? 30 * Math.sin(Math.PI * (u - .4) / (h - .4)) : -16 * Math.sin(Math.PI * (u - h) / (1 - h)); far = (m + u) * 2.4; }
    if (c.turn) { const y = 172 * ease(u / .22) + 188 * ease((u - .72) / .28); out.yaw = y; far = 0; const D = 1.1 * ease((u - .12) / .5) * (1 - ease((u - .7) / .3)); out.off[0] = S * D * .9; out.off[1] = S * .16 * Math.sin(TAU * u); out.go = [S * 1.6 * ease((u - .1) / .6), 0]; }
    if (c.rise) { const z = ease(u / .8) * (1 - ease(after)); out.off[2] = S * .75 * z; out.off[0] = -S * .12 * z; out.pitch = -12 * Math.sin(Math.PI * clamp(u / .8, 0, 1)); far = (m + u) * 1.2; }
    if (!c.turn) out.go = [H[0] * far * S, H[1] * far * S]; out.pitch *= -1; return out; // above, a positive pitch dips the nose
  }

  // ---- effects. draw() gets a projector from places on the body to the canvas
  const COL = { acid: ['#c9d44a', '#6f7a1c'], venom: ['#a9c46a', '#57743a'], silk: ['#fffaf0', '#8d7d78'], glue: ['#e6c069', '#8a6428'], scent: ['#c7a56b', '#7a5c37'], ink: ['#2b2638', '#15121f'], squeeze: ['#b5402f', '#b5402f'] };
  function burst(g, x, y, r, f, ink, fill) { // a printed impact star
    const n = 11, a = clamp(1 - f, 0, 1), R = r * (.35 + .75 * Math.sqrt(f)); g.globalAlpha = clamp(a * 1.6, 0, 1); g.beginPath(); for (let i = 0; i < 2 * n; i++) { const th = i / n * Math.PI + .2, q = i % 2 ? R * .45 : R * (.8 + .4 * rnd(i)); g.lineTo(x + Math.cos(th) * q, y + Math.sin(th) * q); } g.closePath(); g.fillStyle = fill; g.fill(); g.lineWidth = Math.max(1.2, r * .05); g.strokeStyle = ink; g.stroke();
    for (let i = 0; i < n; i++) { const th = (i + .5 * rnd(i + 40)) / n * TAU, q = R * (1.25 + .3 * rnd(i + 9)), e = q + r * .5 * (1 - f); g.beginPath(); g.moveTo(x + Math.cos(th) * q, y + Math.sin(th) * q); g.lineTo(x + Math.cos(th) * e, y + Math.sin(th) * e); g.stroke(); } g.globalAlpha = 1;
  }
  function blob(g, x, y, r, fill, line, w) { g.beginPath(); g.arc(x, y, Math.max(.5, r), 0, TAU); g.fillStyle = fill; g.fill(); if (line) { g.lineWidth = w; g.strokeStyle = line; g.stroke(); } }
  function puff(g, x, y, r, rgb, a) { const q = g.createRadialGradient(x, y, 0, x, y, Math.max(1, r)); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(.55, `rgba(${rgb},${a * .7})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.beginPath(); g.arc(x, y, Math.max(1, r), 0, TAU); g.fill(); }
  function bolt(g, a, b, seed, wob) { g.beginPath(); g.moveTo(...a); const n = 7, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; for (let i = 1; i < n; i++) { const f = i / n, o = (rnd(seed * 31 + i) - .5) * wob; g.lineTo(a[0] + dx * f - dy / l * o, a[1] + dy * f + dx / l * o); } g.lineTo(...b); g.stroke(); }

  // g: 2D context in CSS pixels, w and h its size. s: { clip, state, t, project(point) -> [x, y, depth], tip(segment, end) -> point, centre, unit: pixels per metre, w: how far the move has faded in, dark, weight }
  function draw(g, W, H, s) {
    const c = s.clip, o = s.state, S = c.size, ink = s.dark ? '#eef4f6' : '#34262f', paper = s.dark ? '#dfeaf0' : '#fff6e4', px = s.unit * S, lw = Math.max(1, Math.min(2.2, px * .006)) * (s.weight || 1), P = s.project; g.lineCap = g.lineJoin = 'round';
    // the medium: bubbles for water, streaks of wind for air
    if (c.place === 'water' || c.place === 'air' || c.swoop || c.rise) {
      const water = c.place === 'water', n = water ? 26 : 18, box = [3.2 * S, 2 * S, 1.5 * S], fwd = [o.go[0], o.go[1]]; g.strokeStyle = ink;
      for (let i = 0; i < n; i++) { const a = [rnd(i + 1), rnd(i + 51), rnd(i + 101)], q = [(frac(a[0] - fwd[0] / box[0]) - .5) * box[0], (frac(a[1] - fwd[1] / box[1]) - .5) * box[1], (frac(a[2] + (water ? s.t * .05 : 0)) - .5) * box[2]], edge = Math.min(1, 6 * (.5 - Math.abs(q[0] / box[0])), 6 * (.5 - Math.abs(q[2] / box[2]))), p = P([s.centre[0] + q[0], s.centre[1] + q[1], s.centre[2] + q[2]]); g.globalAlpha = clamp(edge, 0, 1) * s.w * (water ? .42 : .3); g.lineWidth = lw;
        if (water) { const r = Math.max(1.5, px * (.006 + .012 * a[1])); g.beginPath(); g.arc(p[0], p[1], r, 0, TAU); g.stroke(); g.beginPath(); g.arc(p[0], p[1], r * .55, 3.6, 4.6); g.stroke(); }
        else { const e = P([s.centre[0] + q[0] + S * (.1 + .16 * a[1]), s.centre[1] + q[1], s.centre[2] + q[2]]); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(e[0], e[1]); g.stroke(); } } g.globalAlpha = 1;
    }
    if (c.dash && o.u < (c.hit || .9) && !o.after) { g.strokeStyle = ink; g.lineWidth = lw; const v = clamp(o.u * 2 - .3, 0, 1); for (let i = 0; i < 9; i++) { const y = (rnd(i + 3) - .5) * .5 * S, z = (rnd(i + 23) - .35) * .3 * S, x = .5 * S + .25 * S * rnd(i + 43 + Math.floor(s.t * 9)), a = P([s.centre[0] + x, s.centre[1] + y, s.centre[2] + z]), b = P([s.centre[0] + x + .22 * S * v, s.centre[1] + y, s.centre[2] + z]); g.globalAlpha = .4 * v * s.w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } g.globalAlpha = 1; }
    const f = c.fx; if (!f || s.w < .5) return; const T = o.total * o.u + o.after * REST, hit = (f.at ?? c.hit ?? .5) * o.total, d = T - hit, src = P(s.tip(f.from, f.end ?? 1)), unit = clamp(px * .16, 16, 70);
    if (f.type === 'hit' || f.type === 'poison') { if (d > -.02 && d < .32) { const q = clamp(d / .32, 0, 1); burst(g, src[0], src[1], unit, q, ink, f.type === 'poison' ? '#c4d07a' : '#f0a04b'); if (f.type === 'poison') for (let i = 0; i < 7; i++) { const a = rnd(i + 5) * TAU, r = unit * (.5 + 1.2 * q) * (.6 + .6 * rnd(i + 15)); g.globalAlpha = 1 - q; blob(g, src[0] + Math.cos(a) * r, src[1] + Math.sin(a) * r + unit * q * q, unit * .09, COL.venom[0], COL.venom[1], lw); } g.globalAlpha = 1; } }
    else if (f.type === 'spray') { const [a, b] = COL[f.stuff] || COL.venom, L = .5; if (d > -.05 && d < L + .45) { const m = s.tip(f.from, f.end ?? 1), way = f.end === 0 ? -1 : 1, thread = f.stuff === 'silk'; for (let i = 0; i < (thread ? 9 : 54); i++) { const t0 = rnd(i + 2) * L * .7, age = d - t0; if (age < 0) continue; const q = clamp(age / .42, 0, 1), far = Math.min(f.reach, SPRAY) * S * (.55 + .45 * rnd(i + 60)) * Math.sin(q * Math.PI / 2), sp = .34 * far, w = [m[0] + way * far, m[1] + (rnd(i + 80) - .5) * sp, m[2] + (rnd(i + 90) - .45) * sp - .12 * far * q], p = P(w); g.globalAlpha = clamp(3 * (1 - q), 0, 1); if (thread) { g.strokeStyle = b; g.lineWidth = lw * 1.8; g.beginPath(); g.moveTo(src[0], src[1]); g.lineTo(p[0], p[1]); g.stroke(); g.strokeStyle = a; g.lineWidth = lw * .9; g.stroke(); } else blob(g, p[0], p[1], unit * (f.stuff === 'scent' ? .5 : .13) * (.5 + rnd(i + 70)) * (.7 + q), a, b, lw); } g.globalAlpha = 1; } }
    else if (f.type === 'cloud') { const [a, b] = COL[f.stuff] || COL.venom, big = f.stuff === 'ink'; if (d > 0) { const life = big ? 1.5 : 1.1, q = clamp(d / life, 0, 1), at = big ? s.tip(f.from, 1) : s.centre; for (let i = 0; i < (big ? 26 : 16); i++) { const th = rnd(i + 1) * TAU, r = S * (big ? .5 : .55) * Math.sqrt(rnd(i + 31)) * (big ? ease(q * 2.2) : .7 + .3 * q), p = P([at[0] + Math.cos(th) * r - (big ? .12 * S : 0), at[1] + Math.sin(th) * r * .8, at[2] + (rnd(i + 61) - .45) * r]); if (big) puff(g, p[0], p[1], unit * 1.7 * (.5 + .8 * rnd(i + 91)), '43,38,56', .5 * clamp((1 - q) * 2, 0, 1)); else { g.globalAlpha = clamp((1 - q) * 2, 0, 1) * .55; blob(g, p[0], p[1], unit * .16 * (.5 + .8 * rnd(i + 91)), a, b, lw); } } g.globalAlpha = 1; } }
    else if (f.type === 'flash') { if (d > 0 && d < .8) { const q = d / .8, r = Math.hypot(W, H) * .5 * Math.sqrt(q), G = g.createRadialGradient(src[0], src[1], 0, src[0], src[1], r + 1); G.addColorStop(0, `rgba(255,252,225,${.95 * (1 - q)})`); G.addColorStop(.5, `rgba(255,240,170,${.6 * (1 - q)})`); G.addColorStop(1, 'rgba(255,240,170,0)'); g.fillStyle = G; g.fillRect(0, 0, W, H); g.strokeStyle = ink; g.lineWidth = lw * 1.4; g.globalAlpha = 1 - q; for (let i = 0; i < 14; i++) { const a = (i + .3 * rnd(i)) / 14 * TAU, r0 = unit * (1 + 2.5 * q), r1 = r0 + unit * (.8 + rnd(i + 7)); g.beginPath(); g.moveTo(src[0] + Math.cos(a) * r0, src[1] + Math.sin(a) * r0); g.lineTo(src[0] + Math.cos(a) * r1, src[1] + Math.sin(a) * r1); g.stroke(); } g.globalAlpha = 1; } }
    else if (f.type === 'guard' || f.type === 'scare') { // marks in the air: a screen in front of a guarded body, strokes around one that looks big
      const v = ease((o.u - .18) / .14) * (1 - ease((o.u - .72) / .14)) * (o.after ? 0 : 1); if (v < .01) return; const m = P(s.centre); g.strokeStyle = ink; g.lineWidth = lw * 1.5; g.globalAlpha = .75 * v;
      if (f.type === 'guard') { const fr = P([s.centre[0] - S / 2, s.centre[1], s.centre[2]]), dx = fr[0] - m[0], dy = fr[1] - m[1], l = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx); let R = px * .22; for (let i = 0; i < s.count; i++) { const p = P(s.tip(i, 1)), x = p[0] - m[0], y = p[1] - m[1], q = (x * dx + y * dy) / l; if (q > R && q > .8 * Math.hypot(x, y)) R = q; } R += unit * (.3 + .2 * v); for (let i = 0; i < 3; i++) { const w = .42 - .09 * i, r = R + i * unit * .2; g.globalAlpha = v * (.8 - .24 * i); g.beginPath(); g.arc(m[0], m[1], r, a - w, a + w); g.stroke(); } }
      else for (let i = 0; i < 16; i++) { const a = (i + .5 * rnd(i + 3)) / 16 * TAU, r = px * (.52 + .05 * rnd(i + 23)) + unit * .12 * Math.sin(s.t * 9 + i * 2), l = unit * (.4 + .35 * rnd(i + 43)); g.beginPath(); g.moveTo(m[0] + Math.cos(a) * r, m[1] + Math.sin(a) * r * .7); g.lineTo(m[0] + Math.cos(a) * (r + l), m[1] + Math.sin(a) * (r + l) * .7); g.stroke(); } g.globalAlpha = 1;
    }
    else if (f.type === 'zap') { const L = f.hold ? 1.1 : .7; if (d > 0 && d < L) { const q = d / L, tick = Math.floor(s.t * 16), m = s.tip(f.from, 1); for (let i = 0; i < 9; i++) { const sd = tick * 13 + i, th = rnd(sd) * TAU, a = P(s.tip(Math.floor(rnd(sd + 5) * s.count), 1)), r = f.reach * S * (.5 + .5 * rnd(sd + 3)), b = P([m[0] + Math.cos(th) * r, m[1] + Math.sin(th) * r, m[2] + (rnd(sd + 8) - .4) * r * .8]); g.globalAlpha = 1 - q * .7; g.strokeStyle = s.dark ? '#103050' : '#34262f'; g.lineWidth = lw * 3.4; bolt(g, a, b, sd, unit * .8); g.strokeStyle = '#ffe98a'; g.lineWidth = lw * 1.7; bolt(g, a, b, sd, unit * .8); } g.globalAlpha = 1; } }
    else if (f.type === 'squeeze') { if (d > -.1 && d < .75) { const q = clamp((d + .1) / .85, 0, 1), m = P(s.tip(f.from, .5)), k = frac(q * 3); g.strokeStyle = COL.squeeze[0]; g.lineWidth = lw * 1.6; g.globalAlpha = Math.sin(Math.PI * q); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, r1 = unit * (2.6 - 1.1 * k), r0 = r1 - unit * .5; g.beginPath(); g.moveTo(m[0] + Math.cos(a) * r1, m[1] + Math.sin(a) * r1); g.lineTo(m[0] + Math.cos(a) * r0, m[1] + Math.sin(a) * r0); g.stroke(); } g.globalAlpha = 1; } }
    else if (f.type === 'jet') { const m = s.tip(f.from, .5); g.strokeStyle = ink; g.lineWidth = lw; for (let i = 0; i < 16; i++) { const age = frac(o.u - (f.at || 0) + .25 * rnd(i)), q = age / .55; if (q > 1) continue; const p = P([m[0] + S * .8 * q * (.6 + .5 * rnd(i + 9)), m[1] + (rnd(i + 19) - .5) * .3 * S * q, m[2] + (rnd(i + 29) - .5) * .3 * S * q]); g.globalAlpha = (1 - q) * .8; g.beginPath(); g.arc(p[0], p[1], unit * (.08 + .16 * q), 0, TAU); g.stroke(); } g.globalAlpha = 1; }
  }
  // places outside the body that should be in the picture as well, given the pose in which the effect happens
  function around(c, tip) {
    const f = c.fx, S = c.size; if (!f) return []; const p = tip(f.from, f.end ?? 1), box = (q, r) => [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]].map(d => d.map((v, i) => q[i] + v * r * S)); if (f.type === 'spray') return box([p[0] + (f.end === 0 ? -1 : 1) * .8 * Math.min(f.reach, SPRAY) * S, p[1], p[2]], .08); if (f.type === 'hit' || f.type === 'poison') return box(p, .14); if (f.type === 'guard') return [[p[0] - .16 * S, p[1], p[2]]]; return [];
  }
  return { at, draw, length, around, REST };
})();
if (typeof module !== 'undefined') module.exports = Player;
