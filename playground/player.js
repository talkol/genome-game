// Plays a learned move: turns a clip (see motor.js) into joint angles, a place for the body and effects at one moment in time.
// It only reads clips, so a game can use this file without the learning engine. loose() lets tails and other idle parts trail behind the body.
// The drawing half paints effects on a flat canvas over the 3D view, with lines like those of a pen.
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
    const k = cyc ? frac(tt / c.seconds) * N : u * (N - 1), out = { angles: new Float32Array(3 * n), root: [0, 0, 0, 0, 0, 0], off: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, go: [0, 0, 0], u, after, round: m, total };
    let amp = 1; if (c.repeat) amp = c.rise ? 1 : ease(tt / .18) * (1 - ease((tt - total + .1) / .35)); // a running attack starts from standing and comes to a stop
    for (const [i, a, v] of c.bones) if (i < n) out.angles[3 * i + a] = between(j => v[j], k, N, cyc) * amp;
    for (let q = 0; q < 6; q++) out.root[q] = between(j => c.root[j][q], k, N, cyc) * amp;
    const H = c.heading || [-1, 0], S = c.size; let far = 0, down = 0; // how far it has come and sunk, in body lengths
    if (c.scroll) far = m * c.scroll.at(-1) + between(j => c.scroll[j], u * (N - 1), N, false);
    else if (c.loop || c.glide) { const v = Math.hypot(c.flow || 0, c.sink || 0), k = Math.min(1, 2.6 * c.seconds / (v || 1)) * t / c.seconds; far = (c.flow || 0) * k; down = (c.sink || 0) * k; }
    if (c.glide) { out.off[2] = .025 * S * Math.sin(t * 1.7); out.roll = 3 * Math.sin(t * 1.1); out.pitch = 1.5 * Math.sin(t * 1.7 + 1); }
    if (c.mouth && !after) { const [o, s, wide] = c.mouth, d = 1 / (N - 1); out.mouth = wide * ease(u / o) * (1 - ease((u - s) / d)); out.lips = c.mouth[3]; } // open for the wind-up, shut at the hit
    const along = M => { let i = 0; while (i < M.length - 2 && u > M[i + 1][0]) i++; const [a, x] = M[i], [b, y] = M[i + 1]; return x + (y - x) * ease((u - a) / Math.max(b - a, 1e-6)); }; // a list of [moment, value]
    if (c.mouths && !after) { out.mouth = along(c.mouths); out.lips = c.lips; } // a mouth that chews
    if (c.reel && !after) out.reel = { ids: c.reel.ids, k: along(c.reel.at) }; // how much of the tongue is out
    if (c.gulp && !after) out.fat = swallow(c.gulp, u, n);
    if (c.tuck) out.tuck = ease(u / .28) * (1 - ease((u - .76) / .22)); // how far the body has gone into its shell
    if (c.dash) { // rush, strike, bounce back a little
      const h = c.hit || .93, D = clamp((c.flow || .4) * (c.repeat || 2), .8, 3.5), s = u < h ? Math.pow(u / h, 1.7) : 1; far = m * D * .8 + D * .8 * s; const x = u < h ? .3 * Math.pow(u / h, 2) - .12 * ease(u / .3) * (1 - u / h) : .3 - .1 * ease((u - h) / (1 - h)); out.off[0] = -S * x * (1 - ease(after)); out.pitch += u > h ? -5 * Math.sin(Math.PI * (u - h) / (1 - h)) : 0;
    }
    if (c.swoop) { const h = c.hit || .72, up = u < .4 ? ease(u / .4) : u < h ? 1 - Math.pow((u - .4) / (h - .4), 1.6) : .55 * Math.sin(Math.PI * .5 * (u - h) / (1 - h)); out.off[2] = S * .75 * up * (1 - ease(after)); out.pitch = u < .4 ? -14 * Math.sin(Math.PI * u / .4) : u < h ? 30 * Math.sin(Math.PI * (u - .4) / (h - .4)) : -16 * Math.sin(Math.PI * (u - h) / (1 - h)); far = (m + u) * 2.4; }
    if (c.turn) { const y = 172 * ease(u / .22) + 188 * ease((u - .72) / .28); out.yaw = y; far = 0; const D = 1.1 * ease((u - .12) / .5) * (1 - ease((u - .7) / .3)); out.off[0] = S * D * .9; out.off[1] = S * .16 * Math.sin(TAU * u); out.go = [S * 1.6 * ease((u - .1) / .6), 0, 0]; }
    if (c.rise) { const z = ease(u / .8) * (1 - ease(after)); out.off[2] = S * .75 * z; out.off[0] = -S * .12 * z; out.pitch = -12 * Math.sin(Math.PI * clamp(u / .8, 0, 1)); far = (m + u) * 1.2; }
    if (!c.turn) out.go = [H[0] * far * S, H[1] * far * S, -down * S]; out.pitch *= -1; return out; // above, a positive pitch dips the nose
  }

  // what is swallowed goes down as a lump, from the mouth to the stomach. Returns how much thicker each segment is
  function swallow({ ids, from, to, waves, size }, u, n) {
    const fat = new Float32Array(n), m = ids.length, wide = Math.max(.75, .11 * m), gap = waves > 1 ? .5 * (to - from) : 0; for (let k = 0; k < waves; k++) { const t = (u - from - k * gap) / (to - from); if (t <= 0 || t >= 1) continue; const at = t * (m + 1.4 * wide) - .7 * wide - .5, v = size * Math.min(1, 5 * t, 3 * (1 - t)); ids.forEach((i, j) => { if (i < n) fat[i] += v * Math.exp(-(((j - at) / wide) ** 2)); }); } return fat;
  }

  // ---- loose parts. Every segment of a tail, an ear or an idle limb is a small pendulum: it wants to stay in line with the one before it,
  // is pulled down by its weight and back by the air or water rushing past, and takes a moment to follow.
  // Call use(clip) when a move starts and step(state, dt) once per frame, then hand the object to the rig as play.loose.
  //                  how stiff, weight, push of the flow, eddies, quickness, damping
  const FEEL = { land: [1, .02, .1, .05, 10, .34], air: [.62, .5, .62, .25, 7.5, .22], water: [.5, .13, .62, .42, 4.2, .4] };
  function loose(rig) {
    const n = rig.count, now = new Float32Array(n), want = new Float32Array(n), far = new Float32Array(n), id = new Float32Array(n), U = new Float32Array(3 * n), V = new Float32Array(3 * n), B = new Float32Array(3 * n), M = new Float32Array(3 * n), seen = new Uint8Array(n), feel = FEEL.land.slice(); rig.parts.forEach((p, j) => p.ids.forEach((i, k) => { far[i] = (k + 1) / p.ids.length; id[i] = j * 1.7; }));
    let S = 1, aim = FEEL.land, dt = 0, time = 0, go = null, flow = [0, 0, 0], fresh = true;
    const self = {
      use(c) {
        const span = new Float32Array(n), wet = c.place === 'water' || c.place === 'air'; for (const [i, , v] of c.bones) if (i < n) span[i] = Math.max(span[i], Math.max(...v) - Math.min(...v)); S = c.size; aim = FEEL[c.place] || FEEL.land; want.fill(0); go = null;
        for (const p of rig.parts) { const driven = p.ids.reduce((s, i) => s + span[i], 0), held = p.on !== undefined && span[p.on] > 25, idle = 1 - ease((driven - 8) / 24); for (const i of p.ids) want[i] = idle * (p.leg ? (wet ? .6 : 0) : p.vane ? (c.place === 'water' ? .35 : .1) : 1) * (held ? .5 : 1); } // a part the move itself swings is left alone, and wings hold against the wind
        if (fresh) { now.set(want); aim.forEach((v, i) => { feel[i] = v; }); fresh = false; } return self;
      },
      step(s, t) {
        dt = Math.min(t, .1); if (!dt) return self; time += dt; const k = 1 - Math.exp(-dt * 7), q = 1 - Math.exp(-dt * 9); for (let i = 0; i < 6; i++) feel[i] += (aim[i] - feel[i]) * k; for (let i = 0; i < n; i++) now[i] += (want[i] - now[i]) * k;
        if (go) for (let a = 0; a < 3; a++) flow[a] += (clamp((go[a] - s.go[a]) / S / dt, -3, 3) - flow[a]) * q; go = s.go.slice(); return self; // the medium streams past against the way it goes
      },
      weight: i => now[i] > .01 ? now[i] : 0,
      follow(i, W, p) { // W: the frame it would have, p: where it starts. Returns the turn that bends it
        const o = 3 * i, w = now[i], f = far[i]; if (!seen[i]) { for (let a = 0; a < 3; a++) { U[o + a] = W[a]; V[o + a] = M[o + a] = 0; B[o + a] = p[a]; } seen[i] = 1; }
        if (dt) {
          const [ks, kg, kw, eddy, quick, damp] = feel, q = 1 - Math.exp(-dt * 14); for (let a = 0; a < 3; a++) { M[o + a] += (clamp((p[a] - B[o + a]) / S / dt, -1.6, 1.6) - M[o + a]) * q; B[o + a] = p[a]; }
          const rush = Math.hypot(...flow), e = eddy * (.35 + .65 * f) * (1 + .45 * rush), T = time * (1 + .55 * rush) * (.4 + .08 * quick), c = id[i], stiff = ks * (1 - .5 * f), G = [stiff * W[0] + kw * (flow[0] - M[o]), stiff * W[1] + kw * (flow[1] - M[o + 1]) + e * (.62 * Math.sin(2.1 * T - 4.2 * f + c) + .38 * Math.sin(3.7 * T - 6.3 * f + 2.1 * c)), stiff * W[2] + kw * (flow[2] - M[o + 2]) - kg + e * (.6 * Math.sin(1.7 * T - 3.8 * f + 1.3 * c + 1) + .4 * Math.sin(4.1 * T - 6.9 * f + c))], gl = Math.hypot(G[0], G[1], G[2]) || 1;
          const om = quick * (1.15 - .4 * f), m = Math.ceil(dt / .012), h = dt / m; for (let j = 0; j < m; j++) { for (let a = 0; a < 3; a++) { V[o + a] += (om * om * (G[a] / gl - U[o + a]) - 2 * damp * om * V[o + a]) * h; U[o + a] += V[o + a] * h; } const l = Math.hypot(U[o], U[o + 1], U[o + 2]) || 1; let r = 0; for (let a = 0; a < 3; a++) { U[o + a] /= l; r += U[o + a] * V[o + a]; } for (let a = 0; a < 3; a++) V[o + a] -= r * U[o + a]; }
        }
        // no further than the joint can give, with a soft stop
        const J = rig.joints[i], most = d => Math.sin(clamp(1.1 * d, 3, 40) * Math.PI / 180), y = U[o] * W[3] + U[o + 1] * W[4] + U[o + 2] * W[5], z = U[o] * W[6] + U[o + 1] * W[7] + U[o + 2] * W[8], a = most(J[0]), b = most(J[1]), Y = a * Math.tanh(y / a) * w, Z = b * Math.tanh(z / b) * w, X = Math.sqrt(Math.max(.05, 1 - Y * Y - Z * Z));
        const u = [0, 1, 2].map(k => X * W[k] + Y * W[3 + k] + Z * W[6 + k]), ax = [W[1] * u[2] - W[2] * u[1], W[2] * u[0] - W[0] * u[2], W[0] * u[1] - W[1] * u[0]], co = W[0] * u[0] + W[1] * u[1] + W[2] * u[2], k = 1 / (1 + Math.max(co, -.9)); return [ax[0] * ax[0] * k + co, ax[0] * ax[1] * k + ax[2], ax[0] * ax[2] * k - ax[1], ax[0] * ax[1] * k - ax[2], ax[1] * ax[1] * k + co, ax[1] * ax[2] * k + ax[0], ax[0] * ax[2] * k + ax[1], ax[1] * ax[2] * k - ax[0], ax[2] * ax[2] * k + co];
      },
      done() { dt = 0; } // a frame may be drawn more than once
    };
    return self;
  }

  // ---- drawing as by hand. Nothing is quite straight, round or even, and lines swell and thin out
  const COL = { acid: ['#c9d44a', '#6f7a1c'], venom: ['#a9c46a', '#57743a'], silk: ['#fffaf0', '#8d7d78'], glue: ['#e6c069', '#8a6428'], scent: ['#c7a56b', '#7a5c37'], ink: ['#2b2638', '#15121f'], squeeze: ['#b5402f', '#b5402f'] };
  const mix = (a, b, t) => a + (b - a) * t, wave = (s, x) => Math.sin(x * 2.3 + s * 7.1) * .5 + Math.sin(x * 5.1 + s * 3.3) * .3 + Math.sin(x * 9.7 + s) * .2, show = (d, life, i = .08, o = .16) => ease(d / i) * (1 - ease((d - life + o) / o)); // fades in and out quickly
  const less = (d, life, o = .16) => 1 - .4 * clamp((d - life + o) / o, 0, 1); // and gets a little smaller while it fades out
  function pen(g, P, w, s, ink, o = {}) { // a stroke through points, of about width w. ends: how thin it gets at its start and its end
    const [e0, e1] = o.ends || [.15, .1], n = P.length, L = [], R = []; let len = 0; for (let i = 1; i < n; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); const m = clamp(Math.round(len / 5), o.least || 8, 44), at = t => { const k = t * (n - 1), a = Math.min(n - 2, Math.floor(k)), f = k - a, q = i => P[clamp(i, 0, n - 1)]; if (o.sharp || n < 3) return [0, 1].map(j => mix(P[a][j], P[a + 1][j], f)); const p0 = q(a - 1), p1 = q(a), p2 = q(a + 1), p3 = q(a + 2); return [0, 1].map(j => p1[j] + .5 * f * (p2[j] - p0[j] + f * (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j] + f * (3 * (p1[j] - p2[j]) + p3[j] - p0[j])))); };
    const bend = (o.bend ?? .06) * len * (rnd(s + 5) < .5 ? -1 : 1) * (.5 + rnd(s + 6)), step = o.sharp ? n - 1 : 0, M = step ? Math.max(m, step * 3) : m; for (let i = 0; i <= M; i++) {
      const t = i / M, a = at(Math.max(0, t - .02)), b = at(Math.min(1, t + .02)), p = at(t), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, sway = bend * 4 * t * (1 - t) + (o.shake ?? .35) * w * wave(s, t * len / 40), v = .5 * w * Math.min(mix(e0, 1, ease(t / .3)), mix(e1, 1, ease((1 - t) / .45))) * (1 + .38 * wave(s + 3, t * 2.2 + len / 90)); L.push([p[0] + nx * (sway + v), p[1] + ny * (sway + v)]); R.push([p[0] + nx * (sway - v), p[1] + ny * (sway - v)]);
    } g.beginPath(); L.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]); g.closePath(); g.fillStyle = ink; g.fill();
  }
  const oval = (x, y, r, s, rough = .1, tall = 1, turn = 0) => { const m = clamp(Math.round(r * .9), 9, 26), c = Math.cos(turn), q = Math.sin(turn); return Array.from({ length: m }, (_, i) => { const a = i / m * TAU, k = r * (1 + rough * (Math.sin(2 * a + s) * .5 + Math.sin(3 * a + s * 2.3) * .35 + Math.sin(5 * a + s * 1.7) * .25)), u = Math.cos(a) * k, v = Math.sin(a) * k * tall; return [x + u * c - v * q, y + u * q + v * c]; }); };
  function trace(g, P) { const n = P.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; g.beginPath(); g.moveTo(...m(P[n - 1], P[0])); for (let i = 0; i < n; i++) g.quadraticCurveTo(...P[i], ...m(P[i], P[(i + 1) % n])); g.closePath(); }
  function thread(g, P, s, weight, a, v) { // silk wound round something: one run of it, as wide as suits its length
    if (P.length === 2) P = [P[0], [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2], P[1]]; let l = 0; for (let i = 1; i < P.length; i++) l += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (l < 2) return; const w = clamp(l * .03, .8, Math.max(.8, 1.9 * v)) * (.8 + .4 * rnd(s + 40)); g.globalAlpha = a; if (l > 14) pen(g, P, 1.5 * w + 1.1 * weight, s, COL.silk[1], { bend: 0, shake: .1, ends: [.5, .5] }); pen(g, P, 1.5 * w, s, COL.silk[0], { bend: 0, shake: .1, ends: [.6, .6] }); g.globalAlpha = 1;
  }
  function blob(g, x, y, r, s, fill, line, w, o = {}) { // a drop: the outline is the ink left showing round a fill that sits a little off centre
    r = Math.max(.8, r); if (line) { trace(g, oval(x, y, r + w * .6, s, o.rough ?? .12, o.tall, o.turn)); g.fillStyle = line; g.fill(); } trace(g, oval(x + w * .22 * Math.cos(s), y + w * .22 * Math.sin(s), Math.max(.5, r - w * .4), s + .5, o.rough ?? .12, o.tall, o.turn)); g.fillStyle = fill; g.fill();
  }
  function bubble(g, x, y, r, s, w, ink, light) { const P = oval(x, y, r, s, .09, .94, s); P.push(P[0], P[1]); pen(g, P, w, s, ink, { ends: [.35, .2], bend: 0, shake: .2, least: 26 }); if (r > 2.6) pen(g, [0, 1, 2].map(i => [x + Math.cos(3.7 + i * .42) * r * .56, y + Math.sin(3.7 + i * .42) * r * .56]), w * .9, s + 2, light, { bend: 0 }); }
  function puff(g, x, y, r, rgb, a) { const q = g.createRadialGradient(x, y, 0, x, y, Math.max(1, r)); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(.55, `rgba(${rgb},${a * .7})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.beginPath(); g.arc(x, y, Math.max(1, r), 0, TAU); g.fill(); }
  function burst(g, x, y, r, s, ink, w, fill, core) { // an impact: a lopsided star with bowed sides, each inked with a stroke of its own
    const n = 8 + Math.floor(rnd(s) * 3), tips = [], pits = []; let a = rnd(s + 1) * TAU; for (let i = 0; i < n; i++) { const d = TAU / n * (.72 + .56 * rnd(s + i * 3 + 2)); tips.push([a, r * (.74 + .5 * rnd(s + i * 5 + 3))]); pits.push([a + d * (.42 + .16 * rnd(s + i + 9)), r * (.36 + .13 * rnd(s + i * 7 + 4))]); a += d; } const k = TAU / (a - tips[0][0]), a0 = tips[0][0], P = ([q, l], m = 1) => [x + Math.cos(a0 + (q - a0) * k) * l * m, y + Math.sin(a0 + (q - a0) * k) * l * m];
    const side = (A, B, i, m) => { const p = P(A, m), q = P(B, m), t = .08 + .1 * rnd(s + i * 2 + 30); return [p, [mix((p[0] + q[0]) / 2, x, t), mix((p[1] + q[1]) / 2, y, t)], q]; }, E = m => tips.flatMap((t, i) => [side(t, pits[i], 2 * i, m), side(pits[i], tips[(i + 1) % n], 2 * i + 1, m)]), body = (m, c, ox, oy) => { g.beginPath(); E(m).forEach(([p, c, q], i) => { if (!i) g.moveTo(p[0] + ox, p[1] + oy); g.quadraticCurveTo(c[0] + ox, c[1] + oy, q[0] + ox, q[1] + oy); }); g.closePath(); g.fillStyle = c; g.fill(); };
    body(1, fill, w * .5, w * .35); body(.56, core, -w * .3, w * .2); E(1).forEach(([p, c, q], i) => { const m = [.25 * p[0] + .5 * c[0] + .25 * q[0], .25 * p[1] + .5 * c[1] + .25 * q[1]]; pen(g, [p, m, q], w * (.8 + .45 * rnd(s + i + 60)), s + i, ink, { ends: i % 2 ? [.75, .3] : [.3, .75], bend: .012 }); });
  }

  // the mark of a hit at x, y. r: its size, w: the weight of its line, q: seconds since the hit, seed: which of many shapes
  const LIFE = .46;
  function impact(g, x, y, r, w, q, seed, poison, ink) {
    const t = q / LIFE, grow = t < .22 ? mix(.55, 1.08, ease(t / .22)) : mix(1.08, .96, ease((t - .22) / .3)); g.globalAlpha = show(q, LIFE, .07, .2); const s = less(q, LIFE, .2); r *= s; w *= s;
    burst(g, x, y, r * grow, seed, ink, w, poison ? '#b9c95f' : '#f0a04b', poison ? '#e6eba6' : '#fbd98a');
    for (let i = 0; i < 9; i++) { if (rnd(seed + i * 3) < .18) continue; const b = (i + .6 * rnd(seed + i + 40)) / 9 * TAU, r0 = r * (1.28 + .2 * rnd(seed + i + 9) + .35 * t), l = r * (.28 + .4 * rnd(seed + i + 19)) * (1 - .5 * t), at = (a, d) => [x + Math.cos(a) * d, y + Math.sin(a) * d]; pen(g, [at(b, r0), at(b + .05 * (rnd(seed + i) - .5), r0 + l)], w * .85, seed + i, ink, { ends: [.8, .1], bend: .09 }); }
    if (poison) for (let i = 0; i < 7; i++) { const b = rnd(seed + i + 5) * TAU, l = r * (.6 + 1.1 * t) * (.6 + .6 * rnd(i + 15)); blob(g, x + Math.cos(b) * l, y + Math.sin(b) * l + r * t * t, r * .1 * (.7 + .7 * rnd(i + 25)), i, ...COL.venom, w * .5, { tall: 1.25 }); } g.globalAlpha = 1;
  }

  // ---- blood, for the battle: drops that fly from the wound, fall and stay on the ground. Under water they hardly fall, and cloud the water instead. There are as many as the damage calls for, all of them small, so that they never hide what happens
  const GORE = ['#b21f29', '#43101a'], drops = damage => damage > 0 ? Math.max(1, Math.round(.7 * damage)) : 0;
  // damage: in hundredths of the full health, at: the wound in the world, out: the way along x that it faces, 1 or -1, q: seconds since the hit, size: how much of the world the picture holds, from its middle to its edge, v: how large to draw, project: from the world to the picture. The ground is at 0
  function blood(g, { at, out, damage, q, size, wet, project, v, weight, seed }) {
    const n = drops(damage), hard = clamp(damage / 60, 0, 1), w = (.8 + .7 * hard) * v * (weight || 1), G = 2.8 * size; if (q <= 0) return;
    for (let i = 0; i < n; i++) {
      const R = k => rnd(seed * 7 + i * 13 + k), t = q - .13 * R(1) * R(2), push = size * (.3 + .7 * R(3)) * (.6 + .5 * hard), a = -.5 + 2.3 * R(4), V = [out * Math.cos(a) * push, -push * (.05 + .8 * R(5) * R(5)), (.15 + Math.sin(Math.max(.1, a)) * (.6 + .5 * R(6))) * push], r = v * (1.7 + 3.6 * R(7) * R(8)) * (.9 + .5 * hard); if (t <= 0) continue;
      if (wet) { // the water slows it down and it hardly sinks. The drop draws out into a strand, and the strand dissolves into a cloud that spreads and thins
        const P = u => { u = Math.max(0, u); const k = (1 - Math.exp(-3 * u)) / 1.9, c = .045 * size * (Math.sin((4 + 4 * R(10)) * u + 9 * R(9)) - Math.sin(9 * R(9))); return project([at[0] + V[0] * k + c, at[1] + V[1] * k, Math.max(0, at[2] + (V[2] - .3 * push) * k - .045 * size * u * u + c * .7)]); }, p = P(t), wide = size * (.012 + .1 * (1 - Math.exp(-1.3 * t)) * (.5 + .8 * R(11))), px = Math.abs(project([at[0], at[1], at[2] + wide])[1] - project(at)[1]), haze = Math.min(1, t / .5) * clamp((3 - t) / 1.6, 0, 1), line = clamp((t - .07) / .2, 0, 1) * clamp(1.25 - 1.15 * t, 0, 1);
        if (haze > 0) puff(g, p[0], p[1], Math.max(r * 2, px), '150,24,36', (.22 * haze / (1 + n / 60))); if (line > .02) { g.globalAlpha = .75 * line; pen(g, [0, 1, 2, 3].map(j => P(t - .1 * j * Math.min(1, 2 * t))), r * mix(.8, 1.7, clamp(t, 0, 1)), seed + i, GORE[0], { ends: [.5, .05], bend: .12 }); } g.globalAlpha = clamp(1.4 - 4.5 * t, 0, 1); if (g.globalAlpha > .02) blob(g, p[0], p[1], r * .8, seed + i, GORE[0], GORE[1], w * .8); g.globalAlpha = 1; continue;
      }
      const land = (V[2] + Math.sqrt(V[2] * V[2] + 2 * G * Math.max(0, at[2]))) / G, fly = u => project([at[0] + V[0] * u, at[1] + V[1] * u, Math.max(0, at[2] + V[2] * u - G * u * u / 2)]);
      if (t < land) { const p = fly(t), b = fly(Math.max(0, t - .03)), dx = p[0] - b[0], dy = p[1] - b[1], s = clamp(Math.hypot(dx, dy) / (6 * r), 0, 1); blob(g, p[0], p[1], r * (1 + .5 * s), seed + i, GORE[0], GORE[1], w, { tall: 1 - .5 * s, turn: Math.atan2(dy, dx) }); }
      else { g.globalAlpha = clamp((2.6 - (t - land)) / .6, 0, 1); const p = fly(land); blob(g, p[0], p[1], r * mix(1, 1.7, clamp((t - land) / .08, 0, 1)), seed + i, GORE[0], GORE[1], w * .8, { tall: .42, rough: .2 }); g.globalAlpha = 1; }
    }
    if (!wet && q < .26) { const m = Math.min(8, Math.ceil(n / 5)); g.globalAlpha = show(q, .26, .03, .14); for (let i = 0; i < m; i++) { const a = -.3 + 2 * rnd(seed + i * 5 + 3), l = size * (.1 + .16 * rnd(seed + i + 8)) * (.5 + .7 * hard), u = Math.min(1, q / .12), P = [.15, .6, 1].map(f => project([at[0] + out * Math.cos(a) * l * f * u, at[1] - .1 * l, Math.max(0, at[2] + Math.sin(a) * l * f * u)])); pen(g, P, (1.4 + 2.4 * hard) * v, seed + i, GORE[0], { ends: [.9, .1], bend: .08 }); } g.globalAlpha = 1; } // the first spurt
  }

  // strokes that close in on x, y in three waves: something is being squeezed. d: seconds since the grip closed
  function press(g, x, y, unit, w, d) {
    const q = (d + .1) / .85; if (q <= 0 || q >= 1) return; const k = frac(q * 3), n = Math.floor(q * 3), at = (a, r) => [x + Math.cos(a) * r, y + Math.sin(a) * r]; g.globalAlpha = show(d + .1, .85, .1, .2) * Math.min(1, 4 * k, 4 * (1 - k)); unit *= less(d + .1, .85, .2);
    for (let i = 0; i < 9; i++) { const a = (i + .5 * rnd(i + n * 9)) / 9 * TAU, r1 = unit * (2.7 - 1.1 * k + .3 * rnd(i + 5)); pen(g, [at(a, r1), at(a + .04, r1 - unit * (.4 + .3 * rnd(i + n)))], w, i + n * 9, COL.squeeze[0], { ends: [.15, .9], bend: .09 }); } g.globalAlpha = 1;
  }

  // the food of a creature that eats: it lies there, is taken, gets smaller with every bite, and lies there again before the next round
  const FOOD = { berry: ['#9d3f63', '#5f1f3c'], leaf: ['#8fb457', '#46602a'], meat: ['#c4604f', '#712c28'], shoal: ['#f0a184', '#93492f'] };
  function morsel(g, s, lw) {
    const o = s.state, f = s.clip.fx, S = s.clip.size, bites = f.eaten, left = o.after ? 0 : bites ? 1 - bites.filter(b => o.u >= b).length / bites.length : 1 - clamp((o.u - f.grab) / (f.gone - f.grab), 0, 1), k = Math.cbrt(left) * ease(o.u / .07 + .02); if (k < .05) return;
    const [a, b] = FOOD[f.kind] || FOOD.berry, to = f.stay ? 0 : ease((o.u - f.grab) / .02), tip = s.tip(f.from, f.end), at = f.at.map((v, i) => v + (tip[i] - v) * to), p = s.project(at), r = Math.max(2.5, f.r * s.unit * k), w = lw * 1.1, on = (x, y) => [p[0] + x * r, p[1] + y * r];
    if (f.kind === 'leaf') { for (const [i, t] of [[0, -.5], [1, .45], [2, -.05]]) { if (i > 3 * left) continue; const C = Math.cos(t - Math.PI / 2), D = Math.sin(t - Math.PI / 2), q = (x, y) => on(1.7 * (x * C - y * D), .8 + 1.7 * (x * D + y * C)); g.beginPath(); g.moveTo(...q(0, 0)); g.quadraticCurveTo(...q(.5, .52), ...q(1.25, 0)); g.quadraticCurveTo(...q(.5, -.52), ...q(0, 0)); g.closePath(); g.fillStyle = a; g.fill(); g.lineWidth = w; g.strokeStyle = b; g.stroke(); pen(g, [q(.08, 0), q(.55, .03), q(1.05, 0)], .8 * w, i, b, { bend: .01 }); } return; }
    if (f.kind === 'shoal') { for (let i = 0; i < 9; i++) { const d = left * (1 - ease((o.u - f.grab + .12) / .14)), t = rnd(i + 4) * TAU + .4 * Math.sin(s.t * 1.3 + i), l = 1.9 * d * Math.sqrt(rnd(i + 14)), [x, y] = on(l * Math.cos(t), l * Math.sin(t)), z = .34 * r * (.7 + .6 * rnd(i + 24)), c = Math.cos(.5 * Math.sin(s.t * 2 + i)), q = Math.sin(.5 * Math.sin(s.t * 2 + i)); pen(g, [[x - z * c, y - z * q], [x, y + .25 * z], [x + z * c, y + z * q]], .8 * z, i, a, { ends: [.8, .1] }); pen(g, [[x - z * c, y - z * q - .3 * z], [x, y - .1 * z], [x + z * c, y + z * q - .2 * z]], .7 * w, i, b, { ends: [.5, .1] }); } return; }
    blob(g, p[0], p[1], r, 5, a, b, w, f.kind === 'meat' ? { tall: .72, rough: .16 } : { tall: .96, rough: .03 }); if (f.kind === 'berry') { trace(g, oval(p[0] - .32 * r, p[1] - .38 * r, .24 * r, 2, .05, .65, -.6)); g.fillStyle = 'rgba(255,240,236,.75)'; g.fill(); pen(g, [on(0, -.85), on(.08, -1.2), on(.3, -1.45)], 1.1 * w, 3, '#5b4a2e', { ends: [.9, .5] }); } else pen(g, [on(-.55, .05), on(-.1, -.2), on(.5, -.05)], 1.3 * w, 7, '#f3d9c4', { bend: .06 });
  }

  // g: 2D context in CSS pixels, w and h its size. s: { clip, state, t, project(point) -> [x, y, depth], tip(segment, end) -> point, centre, unit: pixels per metre, w: how far the move has faded in, mark: { tip, centre } at the moment of the hit, dark, weight }
  function draw(g, W, H, s) {
    const c = s.clip, o = s.state, S = c.size, ink = s.dark ? '#eef4f6' : '#34262f', px = s.unit * S, lw = Math.max(1, Math.min(2.2, px * .006)) * (s.weight || 1), P = s.project, beat = Math.floor(s.t * 8), far = (x, y, a, r) => [x + Math.cos(a) * r, y + Math.sin(a) * r]; // beat: held marks are redrawn a few times a second, like a cartoon
    // the medium: bubbles for water, streaks of wind for air
    if (c.place === 'water' || c.place === 'air' || c.swoop || c.rise) {
      const water = c.place === 'water', n = water ? 26 : 18, box = [3.2 * S, 2 * S, 1.5 * S], fwd = o.go, tone = s.dark ? ink : water ? '#2c4350' : '#5f7f95';
      for (let i = 0; i < n; i++) { const a = [rnd(i + 1), rnd(i + 51), rnd(i + 101)], q = [(frac(a[0] - fwd[0] / box[0]) - .5) * box[0], (frac(a[1] - fwd[1] / box[1]) - .5) * box[1], (frac(a[2] - fwd[2] / box[2] + (water ? s.t * .05 : 0)) - .5) * box[2]], edge = Math.min(1, 6 * (.5 - Math.abs(q[0] / box[0])), 6 * (.5 - Math.abs(q[2] / box[2]))), at = (x, z) => P([s.centre[0] + q[0] + x * S, s.centre[1] + q[1], s.centre[2] + q[2] + z * S]); g.globalAlpha = clamp(edge, 0, 1) * s.w * (water ? .6 : .5);
        if (water) { const p = at(.006 * Math.sin(s.t * 2 + i), 0), r = Math.max(1.8, px * (.006 + .013 * a[1])); bubble(g, p[0], p[1], r, i * 1.3, lw * (.8 + .5 * a[2]), tone, s.dark ? ink : '#f2fafc'); }
        else { const l = .12 + .2 * a[1], z = .012 * (a[2] - .5); pen(g, [at(0, 0), at(l * .35, z + .008), at(l * .7, z - .006), at(l, z * .5)], lw * (.9 + .8 * a[2]), i, tone, { ends: [.1, .1], bend: .02 }); } } g.globalAlpha = 1;
    }
    if (c.dash && o.u < (c.hit || .9) && !o.after) { const v = clamp(o.u * 2 - .3, 0, 1); for (let i = 0; i < 9; i++) { const k = i + 43 + Math.floor(s.t * 9), y = (rnd(i + 3) - .5) * .5 * S, z = (rnd(i + 23) - .35) * .3 * S, x = .5 * S + .25 * S * rnd(k), p = d => P([s.centre[0] + x + d * S * v, s.centre[1] + y, s.centre[2] + z]); g.globalAlpha = .5 * v * s.w; pen(g, [p(0), p(.26)], lw * (1.2 + rnd(k + 9)), k, ink, { ends: [.7, .05], bend: .05 }); } g.globalAlpha = 1; }
    const f = c.fx; if (!f || s.w < .5) return;
    // the harder the attack, the bigger the mark and the thicker its line, between a smallest and a largest size that can be read on any screen
    const hard = f.power ?? .5, view = clamp(Math.min(W, H) / 640, .62, 1.25), T = o.total * o.u + o.after * REST, hit = (f.at ?? c.hit ?? .5) * o.total, d = T - hit, src = P(s.tip(f.from, f.end ?? 1)), unit = clamp(px * .16, 16, 70) * mix(.62, 1.25, hard), thick = lw * mix(.8, 2, hard);
    if (f.type === 'hit' || f.type === 'poison') {
      const q = d + .05; if (q > 0 && q < LIFE) {
        const hold = s.mark, src = P(hold ? hold.tip : s.tip(f.from, f.end ?? 1)), r = Math.min(mix(14, 72, Math.pow(hard, 1.25)) * view, .25 * px + 8), w = mix(1.3, 5.2, Math.pow(hard, 1.3)) * view * (s.weight || 1), mid = P(hold ? hold.centre : s.centre), a = Math.atan2(src[1] - mid[1], src[0] - mid[0]), out = r * (f.bite ? .95 : .4); impact(g, src[0] + Math.cos(a) * out, src[1] + Math.sin(a) * out, r, w, q, 11 * o.round + 3 + f.from, f.type === 'poison', ink);
      }
    }
    else if (f.type === 'food') morsel(g, s, lw);
    else if (f.type === 'spray') {
      const [a, b] = COL[f.stuff] || COL.venom, L = .5; if (d > -.05 && d < L + .45) {
        const m = s.tip(f.from, f.end ?? 1), way = f.end === 0 ? -1 : 1, thread = f.stuff === 'silk'; for (let i = 0; i < (thread ? 9 : 54); i++) {
          const t0 = rnd(i + 2) * L * .7, age = d - t0; if (age < 0) continue; const q = clamp(age / .42, 0, 1), at = q => { const l = Math.min(f.reach, SPRAY) * S * (.55 + .45 * rnd(i + 60)) * Math.sin(q * Math.PI / 2), sp = .34 * l; return P([m[0] + way * l, m[1] + (rnd(i + 80) - .5) * sp, m[2] + (rnd(i + 90) - .45) * sp - .12 * l * q]); }, p = at(q); g.globalAlpha = Math.min(ease(age / .05), clamp(3 * (1 - q), 0, 1));
          if (thread) { const h = [src, [(src[0] + p[0]) / 2, (src[1] + p[1]) / 2 + unit * .3 * (rnd(i + 33) - .3) * (1 + Math.sin(s.t * 14 + i))], p]; pen(g, h, thick * 2.3, i, b, { bend: .02, ends: [.5, .3] }); pen(g, h, thick * 1.1, i, a, { bend: .02, ends: [.5, .3] }); }
          else { const e = at(Math.max(0, q - .06)); blob(g, p[0], p[1], unit * (f.stuff === 'scent' ? .46 : .12) * (.5 + rnd(i + 70)) * (.7 + q) * less(q, 1, .33), i, a, b, thick * (.6 + .6 * rnd(i + 21)), { tall: f.stuff === 'scent' ? .85 : .72, turn: Math.atan2(p[1] - e[1], p[0] - e[0]), rough: f.stuff === 'scent' ? .2 : .14 }); }
        } g.globalAlpha = 1;
      }
    }
    else if (f.type === 'cloud') {
      const [a, b] = COL[f.stuff] || COL.venom, big = f.stuff === 'ink'; if (d > 0) {
        const life = big ? 1.5 : 1.1, q = clamp(d / life, 0, 1), at = big ? s.tip(f.from, 1) : s.centre, v = show(d, life, .1, .5); for (let i = 0; i < (big ? 26 : 16); i++) { const th = rnd(i + 1) * TAU + (big ? .5 * q : 0), r = S * (big ? .5 : .55) * Math.sqrt(rnd(i + 31)) * (big ? ease(q * 2.2) : .7 + .3 * q), p = P([at[0] + Math.cos(th) * r - (big ? .12 * S : 0), at[1] + Math.sin(th) * r * .8, at[2] + (rnd(i + 61) - .45) * r]); g.globalAlpha = v; if (big) { puff(g, p[0], p[1], unit * 1.7 * (.5 + .8 * rnd(i + 91)), '43,38,56', .5); if (i % 3 === 0) { const R = unit * (.5 + .7 * rnd(i + 71)), t = th + q * 2; g.globalAlpha = .55 * v; pen(g, [0, 1, 2, 3, 4].map(k => far(p[0], p[1], t + k * .75, R * (1 - .16 * k))), lw * 2.2, i, '#1b1726', { ends: [.1, .1], bend: 0 }); } } else { g.globalAlpha = .7 * v; blob(g, p[0], p[1], unit * .16 * (.5 + .8 * rnd(i + 91)) * less(d, life, .5), i, a, b, lw * 1.1, { tall: 1.15 }); } } g.globalAlpha = 1;
      }
    }
    else if (f.type === 'flash') { if (d > 0 && d < .8) { const q = d / .8, r = Math.hypot(W, H) * .5 * Math.sqrt(q), v = show(d, .8, .05, .5), G = g.createRadialGradient(src[0], src[1], 0, src[0], src[1], r + 1); G.addColorStop(0, `rgba(255,252,225,${.95 * v})`); G.addColorStop(.5, `rgba(255,240,170,${.6 * v})`); G.addColorStop(1, 'rgba(255,240,170,0)'); g.fillStyle = G; g.fillRect(0, 0, W, H); g.globalAlpha = v; for (let i = 0; i < 14; i++) { const a = (i + .5 * rnd(i)) / 14 * TAU, r0 = unit * (1 + 2.5 * q + .3 * rnd(i + 30)); pen(g, [far(src[0], src[1], a, r0), far(src[0], src[1], a, r0 + unit * (.7 + 1.1 * rnd(i + 7)))], lw * 2.1, i, ink, { ends: [.8, .1], bend: .07 }); } g.globalAlpha = 1; } }
    else if (f.type === 'guard' || f.type === 'scare') { // marks in the air: a screen in front of a guarded body, strokes around one that looks big
      const v = ease((o.u - .18) / .14) * (1 - ease((o.u - .72) / .14)) * (o.after ? 0 : 1); if (v < .01) return; const m = P(s.centre), sh = less(o.u, .86, .14);
      if (f.type === 'guard') { const fr = P([s.centre[0] - S / 2, s.centre[1], s.centre[2]]), dx = fr[0] - m[0], dy = fr[1] - m[1], l = Math.hypot(dx, dy) || 1, a = Math.atan2(dy, dx); let R = px * .22; for (let i = 0; i < s.count; i++) { const p = P(s.tip(i, 1)), x = p[0] - m[0], y = p[1] - m[1], q = (x * dx + y * dy) / l; if (q > R && q > .8 * Math.hypot(x, y)) R = q; } R += unit * (.3 + .2 * v); for (let i = 0; i < 3; i++) { const w = .42 - .09 * i, r = R + i * unit * .22, k = beat + i * 17, j = .05 * (rnd(k) - .5); g.globalAlpha = v * (.85 - .24 * i); pen(g, [-1, -.5, 0, .5, 1].map(q => far(m[0], m[1], a + w * sh * q + j, r * (1 + .012 * wave(k, q)))), lw * sh * (2.6 - .5 * i), k, ink, { ends: [.12, .12], bend: 0 }); } }
      else { g.globalAlpha = .85 * v; for (let i = 0; i < 16; i++) { const k = beat * 3 + i, a = (i + .5 * rnd(i + 3)) / 16 * TAU + .03 * (rnd(k) - .5), r = px * (.52 + .05 * rnd(i + 23)) + unit * .12 * Math.sin(s.t * 9 + i * 2), l = unit * sh * (.4 + .4 * rnd(i + 43)), at = q => [m[0] + Math.cos(a) * q, m[1] + Math.sin(a) * q * .7]; pen(g, [at(r), at(r + l)], lw * (1.7 + 1.1 * rnd(i + 53)), k, ink, { ends: [.85, .1], bend: .09 }); } } g.globalAlpha = 1;
    }
    else if (f.type === 'zap') { const L = f.hold ? 1.1 : .7; if (d > 0 && d < L) { const tick = Math.floor(s.t * 16), m = s.tip(f.from, 1), v = show(d, L, .05, .2); for (let i = 0; i < 9; i++) { const k = tick * 13 + i, th = rnd(k) * TAU, a = P(s.tip(Math.floor(rnd(k + 5) * s.count), 1)), r = f.reach * S * (.5 + .5 * rnd(k + 3)), b = P([m[0] + Math.cos(th) * r, m[1] + Math.sin(th) * r, m[2] + (rnd(k + 8) - .4) * r * .8]), dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, Z = Array.from({ length: 7 }, (_, j) => { const q = j / 6, off = j % 6 ? (rnd(k * 31 + j) - .5) * Math.min(unit * .8, l * .34) : 0; return [a[0] + dx * q - dy / l * off, a[1] + dy * q + dx / l * off]; }); g.globalAlpha = v; const fat = thick * less(d, L, .2) * (.6 + .7 * rnd(k + 17)); pen(g, Z, fat * 1.35 + lw * 1.5, k, s.dark ? '#103050' : '#34262f', { sharp: 1, bend: .05, shake: 0, ends: [.8, .12] }); pen(g, Z, fat * 1.35, k, '#ffe07a', { sharp: 1, bend: .05, shake: 0, ends: [.8, .04] }); } g.globalAlpha = 1; } }
    else if (f.type === 'squeeze') { const m = P(s.tip(f.from, .5)); press(g, m[0], m[1], unit, thick * 2, d); }
    else if (f.type === 'jet') { const m = s.tip(f.from, .5); for (let i = 0; i < 16; i++) { const age = frac(o.u - (f.at || 0) + .25 * rnd(i)), q = age / .55; if (q > 1) continue; const p = P([m[0] + S * .8 * q * (.6 + .5 * rnd(i + 9)), m[1] + (rnd(i + 19) - .5) * .3 * S * q, m[2] + (rnd(i + 29) - .5) * .3 * S * q]); g.globalAlpha = Math.min(1, 8 * q) * (1 - q) * .9; bubble(g, p[0], p[1], unit * (.08 + .16 * q), i, lw * 1.2, s.dark ? ink : '#2c4350', s.dark ? ink : '#f2fafc'); } g.globalAlpha = 1; }
  }
  // places outside the body that should be in the picture as well, given the pose in which the effect happens
  function around(c, tip, centre) {
    const f = c.fx, S = c.size; if (!f) return []; const p = tip(f.from, f.end ?? 1), box = (q, r) => [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]].map(d => d.map((v, i) => q[i] + v * r * S)); if (f.type === 'spray') return box([p[0] + (f.end === 0 ? -1 : 1) * .8 * Math.min(f.reach, SPRAY) * S, p[1], p[2]], .08); if (f.type === 'hit' || f.type === 'poison') { const r = .06 + .1 * (f.power ?? .5), d = p.map((v, i) => v - centre[i]), l = Math.hypot(...d) || 1; return box(p.map((v, i) => v + d[i] / l * r * S * (f.bite ? 1 : .4)), 1.35 * r); } if (f.type === 'guard') return [[p[0] - .16 * S, p[1], p[2]]]; if (f.type === 'food') return box(f.at, 1.6 * f.r / S); return [];
  }
  return { rnd, pen, puff, blob, oval, impact, thread, at, loose, draw, blood, drops, length, around, REST };
})();
if (typeof module !== 'undefined') module.exports = Player;
