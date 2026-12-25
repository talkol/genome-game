// Automated learning: takes a genome, finds out what its body can do, and returns a list of named moves.
// No interface. Runs in a page, in Node, and as a worker: new Worker('motor.js') answers { text, seed, live } with { step } messages and then { result }.
//
//   analyse   masses, muscles, joints, limbs, weapons and organs of the grown body
//   propose   random rhythms: every limb group traces a loop, the spine carries a wave
//   test      reduced physics: a body on spring feet (land), the speed at which water and air forces balance, or
//             a sum of work and grip where no search is needed (jumps, walls)
//   refine    keep the best few for each goal, vary and cross them, repeat
//   select    drop anything another move beats at everything, name what is left by what it was measured to do
//   save      parameters for the game and a small looping or one-shot animation
//
// Nothing here simulates a full body over time. A trial costs well under a millisecond, which is what makes
// thousands of them affordable in a browser. Joint angles are only ever kept for the picture.
//
// Conventions follow genome.js: x runs head to tail (so forward is -x), y to the right, z up. SI units, radians.
if (typeof importScripts === 'function') importScripts('genome.js' + location.search, 'genetics.js' + location.search); // the mark of a published copy
const Motor = (() => {
  const Gn = typeof Genome !== 'undefined' ? Genome : require('./genome.js'), Gt = typeof Genetics !== 'undefined' ? Genetics : require('./genetics.js');
  const G0 = 9.81, AIR = 6, WATER = 1000, K = 16, TAU = Math.PI * 2, DEG = 180 / Math.PI;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, sum = a => a.reduce((x, y) => x + y, 0), sq = x => x * x, frac = x => x - Math.floor(x), ease = t => t * t * (3 - 2 * t);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const normal = r => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(TAU * r());

  // ---- 3x3 matrices, column-major, in flat arrays
  function mulInto(o, k, a, i, b, j) { for (let c = 0; c < 9; c += 3) { const x = b[j + c], y = b[j + c + 1], z = b[j + c + 2]; o[k + c] = a[i] * x + a[i + 3] * y + a[i + 6] * z; o[k + c + 1] = a[i + 1] * x + a[i + 4] * y + a[i + 7] * z; o[k + c + 2] = a[i + 2] * x + a[i + 5] * y + a[i + 8] * z; } }
  const RT = new Float64Array(9), BT = new Float64Array(9);
  function rotInto(o, f, s, t) { // the joint rotation of genome.js: flex, then swing, then twist
    const cf = Math.cos(f), sf = Math.sin(f), cs = Math.cos(s), ss = Math.sin(s); let ct = 1, st = 0; if (t) { ct = Math.cos(t); st = Math.sin(t); }
    o[0] = cf * cs; o[1] = ss; o[2] = -sf * cs; const y0 = -cf * ss, y1 = cs, y2 = sf * ss, z0 = sf, z2 = cf; o[3] = y0 * ct + z0 * st; o[4] = y1 * ct; o[5] = y2 * ct + z2 * st; o[6] = z0 * ct - y0 * st; o[7] = -y1 * st; o[8] = z2 * ct - y2 * st;
  }
  const euler = m => { const s = Math.asin(clamp(m[1], -1, 1)); return [Math.atan2(-m[2], m[0]), s, Math.atan2(-m[7], m[4])]; }; // the inverse of rotInto

  // ======================================================================================================
  // 1. Analyse
  // ======================================================================================================
  const DENSE = { bone: 1.7, muscle: 1.06, cavity: .95, fat: .92, wall: 1.05, shell: 1.4 }, AX = ['flex', 'swing', 'twist'];
  function analyse(text) {
    const G = Gt.read(text), dev = Gn.develop(Gn.parse(text)), E = dev.els, n = E.length, ix = {}; for (const i of G.ins) ix[i.kind + ' ' + i.id] = i;
    const B = { G, dev, E, n, ix, par: new Int16Array(n), RF: new Float64Array(9 * n), RP: new Float64Array(3 * n), F0: new Float64Array(9 * n), P0: new Float64Array(3 * n), m: new Float64Array(n), vol: new Float64Array(n), r: new Float64Array(n), det: new Int8Array(n) };
    E.forEach((e, i) => {
      const P = e.prev || e.host, I = ix['seg ' + e.mod], t = I.tissue, a = [0, .25, .5, .75, 1].map(x => [Gn.stat(e.w, x), Gn.stat(e.h, x)]); B.par[i] = P ? P.id : -1; B.F0.set(e.F, 9 * i); B.P0.set(e.p, 3 * i);
      e.t = t; e.J = I.joint; e.sk = ix['skin ' + I.skin]; B.vol[i] = Math.PI * sum(a.map(q => q[0] * q[1])) / 5 * e.L; B.m[i] = B.vol[i] * 1000 * sum(Object.keys(DENSE).map(k => t[k] * DENSE[k] * (k === 'bone' || k === 'shell' ? 1 + .4 * t.dense : 1)));
      B.r[i] = sum(a.map(q => Math.sqrt(q[0] * q[1]))) / 5; e.hard = clamp((t.shell * 1.6 + t.bone * .9) * (.7 + .6 * t.dense), 0, 1); e.flat = Math.max(...e.w) / Math.max(...e.h); B.det[i] = Math.sign(dot(cross(e.F.slice(0, 3), e.F.slice(3, 6)), e.F.slice(6, 9)));
      if (P) { const f = P.F, T = [f[0], f[3], f[6], f[1], f[4], f[7], f[2], f[5], f[8]]; B.RF.set(Gn.mul(T, e.F), 9 * i); B.RP.set(Gn.app(T, sub(e.p, P.p)), 3 * i); } else { B.RF.set(e.F, 9 * i); B.RP.set(e.p, 3 * i); }
    });
    const amount = ks => sum(E.map((e, i) => sum(ks.map(k => e.t[k] * DENSE[k] * (k === 'bone' || k === 'shell' ? 1 + .4 * e.t.dense : 1))) * B.vol[i])), made = [['muscle'], ['fat'], ['bone', 'shell'], ['wall']].map(amount); B.made = made.map(v => v / (sum(made) || 1)); // what it is made of, as shares of what isn't water or air
    B.M = sum([...B.m]); const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; E.forEach((e, i) => { for (const p of [e.p, e.q]) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a] - B.r[i]); hi[a] = Math.max(hi[a], p[a] + B.r[i]); } });
    B.lo = lo; B.hi = hi; B.size = Math.max(...hi.map((h, a) => h - lo[a])); B.com = [0, 1, 2].map(a => sum(E.map((e, i) => B.m[i] * (e.p[a] + e.q[a]) / 2)) / B.M);

    // ---- muscles: what turns each joint, how hard and how fast
    const mus = G.ins.filter(i => i.kind === 'mus' && !i.off), claim = new Float64Array(n), dofs = B.dofs = []; B.bare = !mus.length; B.of = E.map(() => []);
    E.forEach((e, i) => {
      if (!i) return; const free = AX.map((a, k) => k).filter(k => e.J[AX[k]][1] - e.J[AX[k]][0] >= 5);
      for (const k of free) {
        const [a, b] = e.J[AX[k]], L = B.bare ? [{ build: { origin: 'up1', share: .6 / free.length, lever: .6 }, fibre: { length: .5, twitch: .55, tendon: .4 } }] : mus.filter(m => m.args[0] === e.mod && m.args[1] === AX[k]); if (!L.length) continue; // without a muscle line the joint stays passive; a genome with no muscles at all gets a plain set
        const d = { id: dofs.length, e: i, a: k, lo: a / DEG, hi: b / DEG, src: [] }; for (const m of L) { let o = m.build.origin === 'self' ? i : B.par[i]; if (m.build.origin === 'up2' && B.par[o] >= 0) o = B.par[o]; if (E[o].t.muscle < .02 || B.vol[o] < B.vol[i] * .05) o = i; claim[o] += m.build.share; d.src.push([o, m]); } dofs.push(d); B.of[i].push(d);
      }
    });
    const quick = Math.pow(Math.max(B.M, 1e-5), B.M < 1 ? -.13 : -.1);
    for (const d of dofs) {
      const e = E[d.e]; d.tau = d.pow = d.mm = 0; d.om = 0; d.spring = 0; for (const [o, m] of d.src) {
        const V = B.vol[o] * E[o].t.muscle * m.build.share / Math.max(1, claim[o]), fl = (.15 + .7 * m.fibre.length) * Math.max(E[o].L * .6, B.r[o]), arm = (.25 + m.build.lever) * (.7 * Math.sqrt(e.w[0] * e.h[0]) + .1 * e.L), v = (5 + 14 * m.fibre.twitch) * quick;
        d.tau += 6e5 * V / fl * arm; // a generous 60 N/cm2, to stand in for slanted fibres and springy tendons
        d.om = Math.max(d.om, clamp(v * fl / arm, 3, 90 * quick)); d.mm += V * 1060; d.pow += V * 1060 * (120 + 200 * m.fibre.twitch); d.spring = Math.max(d.spring, m.fibre.tendon);
      }
    }
    B.wet = Math.max(0, B.M - sum([...B.vol]) * WATER * (dev.orgs.some(o => o.type === 'float') ? 1.1 : dev.orgs.some(o => o.type === 'lung') ? 1.05 : 1)) * G0; // weight under water
    { const D = dofs.filter(d => d.tau > 0), T = sum(D.map(d => d.tau)); B.springy = T ? sum(D.map(d => d.tau * d.spring)) / T : 0; }
    B.muscle = sum(E.map((e, i) => B.m[i] * e.t.muscle)); B.pillar = 1 + .35 * Math.log10(1 + B.M); // heavy animals stand on straighter legs than their rest pose shows

    // ---- the spine, the median parts, and the limbs that hang from them
    const root = dev.chains[0], core = new Set([root]); for (const c of dev.chains) if (c.host && c.median && core.has(c.host.ch)) core.add(c); B.core = core; B.root = root;
    const tail = [...core].filter(c => c.host && c.host.ch === root && c.host.k >= root.els.length - 2 && c.sk[0] > .8 && c.els.length > 1 && c.len > root.len * .12).sort((a, b) => b.len - a.len)[0]; B.tail = tail || null; B.spine = [...root.els, ...(tail ? tail.els : [])].map(e => e.id);
    let s = 0; B.s = B.spine.map(i => { const v = s; s += E[i].L; return v; }); B.sl = s; B.s = B.s.map(v => v / s);
    const under = new Map(); for (const c of dev.chains) { let h = c; while (h && !core.has(h) && h.host && !core.has(h.host.ch)) h = h.host.ch; under.set(c, core.has(c) ? null : h); }
    const webbed = new Set(dev.panels.flatMap(p => [p.a, p.b].filter(Boolean)));
    B.limbs = dev.chains.filter(c => !core.has(c)).filter(c => under.get(c) === c).map(c => {
      const els = c.els.map(e => e.id), kids = dev.chains.filter(q => under.get(q) === c), all = kids.flatMap(q => q.els.map(e => e.id)), D = els.flatMap(i => B.of[i]), last = c.els.at(-1), side = c.side === 'left' ? -1 : c.side === 'right' ? 1 : 0, hc = c.host, ctr = add(hc.p, hc.F, hc.L / 2);
      let out = [0, side, 0]; if (!side) { const d = sub(last.q, ctr); d[2] = 0; out = len(d) > c.len * .1 ? unit(d) : [0, 1, 0]; }
      const far = all.map(i => E[i]).reduce((a, e) => len(sub(e.q, c.els[0].p)) > len(sub(a.q, c.els[0].p)) ? e : a, last);
      const plume = all.some(i => { const e = E[i], f = Math.max(...e.w) / Math.max(...e.h); return e.k === 0 && Math.max(f, 1 / f) > 2.4 && e.hard < .4 && e.ch !== c && e.sk && e.sk.cover.cover === 'bristle'; }); return { plume, c, els, all, D, side, out, ring: !side && c.bud.fan[0] > 2, base: c.els[0].p, tip: last.q, last: last.id, far: far.id, reach: c.len, host: hc.id, bud: c.bud.id, mass: sum(all.map(i => B.m[i])), web: kids.some(q => webbed.has(q)), blade: c.els.some(e => e.hard < .6 && Math.max(e.flat, 1 / e.flat) > 3 && e.L * Math.max(...e.w, ...e.h) > .02 * sq(B.size) * .1), low: Math.min(...all.map(i => E[i].q[2] - Math.min(E[i].w[3], E[i].h[3]))) };
    });
    const air = dev.orgs.some(o => o.o.type === 'lung' || o.type === 'lung'); B.limbs.forEach((l, i) => { l.id = i; l.swing = Math.max(0, ...l.D.map(d => d.hi - d.lo)); l.vane = l.web || l.blade || l.plume; l.finny = l.blade && !l.web || !air && (l.vane || l.stiff < .06); if (l.vane) for (const d of l.D) d.om *= Math.pow(Math.min(B.M, 1), -.09); /* small wings beat faster than small legs step */ l.stiff = sq(Math.min(...l.els.map(i => clamp(2.6 * (E[i].t.bone + E[i].t.shell) + .22 * E[i].t.turgor, .05, 1)))); }); // limbs without bone or shell buckle under weight
    // the ground is where the legs reach at rest, or the belly if nothing hangs lower
    const down = B.limbs.filter(l => { const h = E[l.host]; return l.D.length && l.reach > .07 * B.size && l.stiff > .06 && !l.finny && (l.tip[2] < l.base[2] - .3 * l.reach || l.low < h.p[2] - Math.max(...h.h) - .02 * l.reach || l.low < h.p[2] - .3 * Math.max(...h.h) && B.limbs.filter(q => q.bud === l.bud).length > 5); }), sole = Math.min(...down.map(l => l.low)), belly = Math.min(...root.els.slice(0, Math.ceil(root.els.length * .7)).map(e => e.p[2] - Math.max(...e.h)));
    B.gz = down.length ? Math.min(sole, belly) : lo[2]; down.forEach(l => { l.leg = l.low < sole + .45 * Math.max(B.com[2] - sole, .05 * B.size); }); { const pin = l => pincer(B, l).length > 1, ok = down.filter(l => l.leg && !pin(l)); if (ok.length > 3) down.forEach(l => { if (pin(l)) l.leg = false; }); } const legs = B.limbs.filter(l => l.leg); B.legs = legs;
    B.H = Math.max(B.com[2] - B.gz, .06 * B.size); B.t0 = Math.sqrt(B.H / G0); B.v0 = Math.sqrt(B.H * G0);

    // limb groups for rhythm: limbs of one growth rule act together. The three that matter most get their own settings
    const by = new Map(); for (const l of B.limbs) if (l.D.length && l.swing > .14 && !(l.els.length < 3 && !l.leg && l.els.every(i => E[i].hard > .6)) && (l.reach > (l.leg ? .05 : .1) * B.size || l.web && l.reach > .05 * B.size)) by.has(l.bud) ? by.get(l.bud).push(l) : by.set(l.bud, [l]);
    B.groups = [...by.values()].sort((a, b) => sum(b.map(l => l.reach * (l.leg ? 9 : 1) * (l.vane ? 2 : 1))) - sum(a.map(l => l.reach * (l.leg ? 9 : 1) * (l.vane ? 2 : 1)))).slice(0, 3); B.groups.forEach((g, i) => g.forEach(l => { l.g = i; }));
    const act = B.groups.flat(), xs = []; for (const l of act) { if (l.ring) { l.st = 0; l.rg = l.c.fan / l.c.bud.fan[0]; } else { l.rg = 0; let j = xs.findIndex(x => Math.abs(x - l.base[0]) < .02 * B.size); if (j < 0) { xs.push(l.base[0]); j = xs.length - 1; } l.xi = j; } } const rank = xs.map((x, i) => i).sort((a, b) => xs[a] - xs[b]); act.forEach(l => { if (!l.ring) l.st = rank.indexOf(l.xi); l.lr = l.side < 0 ? 1 : 0; });
    for (const l of act) { const w = act.find(q => q !== l && q.id < l.id && q.bud === l.bud && q.host === l.host && q.c.fan === l.c.fan && q.side === -l.side && Math.abs(q.reach / l.reach - 1) < .02 && q.els.length === l.els.length); if (w && l.side) l.twin = w; }
    B.act = act; B.front = B.spine.length > 1 ? lo[0] : -B.size / 2; B.I = [0, 0, 0]; E.forEach((e, i) => { const c = sub(add(e.p, sub(e.q, e.p), .5), B.com), m = B.m[i], o = m * (sq(e.L) / 12 + sq(B.r[i]) / 4); B.I[0] += m * (c[1] ** 2 + c[2] ** 2) + o; B.I[1] += m * (c[0] ** 2 + c[2] ** 2) + o; B.I[2] += m * (c[0] ** 2 + c[1] ** 2) + o; }); B.I = B.I.map(x => Math.max(x, .04 * B.M * sq(B.H)));

    const back = a => { const t = B.spine.flatMap(i => B.of[i].filter(d => d.a === a).map(d => d.tau)).sort((x, y) => y - x); return t.length ? t[t.length >> 2] : 0; }; B.heave = clamp(back(0) / (B.M * G0 * B.sl / 14), 0, 1); B.sway = clamp(back(1) / (B.M * G0 * B.sl / 40), 0, 1); // can the back lift, or drag, its own weight on land?
    organs(B); surfaces(B); contacts(B); B.anchor = anchorOf(B); B.W = workspace(B); return B;
  }

  // a claw is two hard fingers on the end of a limb, one of which can move
  const pincer = (B, l) => { const q = B.dev.chains.filter(q => q.host && l.c.els.at(-1) === q.host && q.len > .15 * l.reach && q.els[0].hard > .4); return q.length > 1 && q.length < 4 && q.some(q => q.els.some(e => B.of[e.id].length)) ? q : []; };

  function organs(B) {
    const { dev, E, ix } = B, O = dev.orgs.map(o => ({ type: o.type, id: o.o.id, e: o.e.id, side: o.side, I: ix['org ' + o.o.id] })), has = t => O.filter(o => o.type === t); B.O = O; B.has = has;
    let wet = 0, dry = 0; const area = E.map((e, i) => TAU * B.r[i] * e.L * 1e4), kg = B.M * 1000; // same measure of breathing as genetics.js
    for (const o of O) if (['skinx', 'gill', 'lung'].includes(o.type)) { const b = area[o.e] * o.I.body.eff * (o.I.spec.area ?? .5); if (o.type === 'skinx') { const p = E[o.e].sk ? E[o.e].sk.coat.perm : .3; wet += b * p; dry += b * p * .5; } else if (o.type === 'gill') wet += 5 * b; else dry += 5 * b; }
    B.breath = { water: wet / kg ** .75, land: dry / kg ** .75 }; B.gills = B.breath.water >= .8; B.lungs = B.breath.land >= .8 || !B.gills && B.breath.land >= B.breath.water;
    const brain = has('brain')[0]; B.brain = brain ? brain.e : 0; B.wit = brain ? clamp(.35 + .65 * (brain.I.spec.cortex ?? .3), 0, 1) : .3;
    // what glands make, and where it comes out
    B.jets = []; const walk = (id, seen = []) => { const i = ix['org ' + id]; if (!i || i.off || seen.includes(id)) return []; return i.args[0] === 'port' ? [id] : i.feeds.flatMap(f => walk(f, [...seen, id])); };
    for (const g of new Set(has('gland').map(o => o.id))) for (const p of new Set(walk(g))) { const I = ix['org ' + g], q = ix['org ' + p], at = O.filter(o => o.id === p).map(o => o.e); if (at.length) B.jets.push({ stuff: I.spec.stuff || 'venom', potency: I.spec.potency ?? .5, throw: q.spec.throw ?? .3, bore: q.spec.bore ?? .3, at, organ: p }); }
    B.aero = 3.5 * B.M ** .75; B.lasting = B.aero * (6 + 8 * clamp(Math.max(B.breath.water, B.breath.land) / 3, 0, 1)) * (has('heart').length ? 1 : .6); B.sprintJ = B.muscle * 4000 + .02 * B.aero * 60; // watts at rest, watts it can keep up, joules it can spend beyond that
  }

  // what water and air push on: two crossed plates per segment, and each membrane in two strips
  function surfaces(B) {
    const S = B.surf = [], { E } = B, big = sq(B.size), lent = new Map();
    E.forEach((e, i) => {
      const w = sum(e.w) / 4, h = sum(e.h) / 4, f = Math.max(w / h, h / w), blade = f > 2.4, Ay = 2 * h * e.L, Az = 2 * w * e.L; if ((Ay + Az) < 4e-5 * big) return;
      const o = { i, x: e.L / 2, Ay, Az, wet: 2 * (Ay + Az) * .8, cy: blade ? (w > h ? .3 : 4) : 1.5, cz: blade ? (w > h ? 4 : .3) : 1.5, sleek: 1, feather: 0, ch: 0, plume: blade && e.sk && e.sk.cover.cover === 'bristle' && !B.core.has(e.ch) ? 3 : 1 }; /* feathers reach well past the bone that carries them */
      if (blade) { const wide = w > h, ax = wide ? e.F.slice(3, 6) : e.F.slice(6, 9); if (Math.abs(ax[0]) > .2) { o.feather = .68 * (1 - .4 * e.hard); o.ch = (wide ? 1 : 2) * Math.sign(ax[0]); } else if (wide && e.F[0] > .6 && e.host && !B.core.has(e.host.ch)) { o.feather = .68 * (1 - .4 * e.hard); o.ch = 3; } } if (o.plume > 1 && e.host && !B.core.has(e.host.ch)) { const q = lent.get(e.host.id) || 0; lent.set(e.host.id, q + Math.max(Ay, Az)); return; } /* feathers lie along the flow, so they count towards the wing bone they grow from */ const l = B.limbs.find(l => l.all.includes(i)); if (l && !blade) o.sleek = l.web || l.leg ? .35 : 1; /* bones inside a membrane and legs held against the body are out of the wind */ S.push(o);
    });
    for (const [i, A] of lent) { const o = S.find(o => o.i === i); if (o) { if (o.Az > o.Ay) o.Az += A; else o.Ay += A; o.wet += 1.6 * A; } }
    { const T = sum(S.map(o => Math.max(o.Ay, o.Az))); B.surf = S.filter(o => Math.max(o.Ay, o.Az) > .003 * T); }
    B.sheets = []; for (const p of B.dev.panels) {
      const w = p.w, W = B.ix['web ' + w.id], at = (c, f) => { let x = f * c.len; for (const e of c.els) { if (x <= e.L + 1e-9) return [e.id, x]; x -= e.L; } return [c.els.at(-1).id, c.els.at(-1).L]; };
      for (const [u, v] of [[0, .5], [.5, 1]]) { const f = x => w.from + (w.upto - w.from) * x, a0 = at(p.a, f(u)), a1 = at(p.a, f(v)), o = { a0, a1, el: W ? W.sheet.elastic : .6 }; if (p.b) { o.b0 = at(p.b, f(u)); o.b1 = at(p.b, f(v)); } else { const t = w.around / DEG; o.ext = w.to === 'host' ? null : [Math.sin(t) * p.a.len * w.reach, Math.cos(t) * p.a.len * w.reach]; o.host = p.a.host.id; o.hl = p.a.len * w.reach * f(v); } B.sheets.push(o); }
    }
    B.front2 = Math.max(...B.root.els.map(e => Math.PI * Math.max(...e.w) * Math.max(...e.h)));
  }

  // points that can touch the ground
  function contacts(B) {
    const C = B.cont = [], { E } = B, limbOf = new Int16Array(B.n).fill(-1); B.limbs.forEach(l => l.all.forEach(i => { limbOf[i] = l.id; })); B.limbOf = limbOf; const leaf = new Set(E.map(e => e.id)); E.forEach((e, i) => { if (B.par[i] >= 0 && E[i].prev) leaf.delete(B.par[i]); });
    const inCore = i => B.core.has(E[i].ch); E.forEach((e, i) => {
      if (inCore(i)) { const r = Math.min(e.h[1], e.h[2]), w = (e.w[1] + e.w[2]) / 2; if (w > r * 1.3) for (const s of [-1, 1]) C.push({ i, o: [e.L / 2, s * (w - r * .8), 0], r, belly: 1 }); else C.push({ i, o: [e.L / 2, 0, 0], r, belly: 1 }); }
      else { const l = limbOf[i], L = B.limbs[l]; if (B.r[i] < .002 * B.size && !leaf.has(i)) return; C.push({ i, o: [e.L, 0, 0], r: Math.min(e.w[3], e.h[3]), belly: 0, l, foot: L && L.leg && (leaf.has(i) || L.last === i) }); }
    });
    B.hops = B.legs.length === 2 && B.legs.every(l => { const D = l.D.filter(d => d.tau > 0), T = sum(D.map(d => d.tau)); return T && sum(D.map(d => d.tau * d.spring)) / T > .6; }); // two legs that are mostly spring: both push together
    const last = Math.max(-1, ...B.legs.map(l => E[l.host].ch === B.root ? E[l.host].k : -1)); let beyond = 0; const rear = new Map(); for (let j = B.spine.length - 1; j >= 0; j--) { const i = B.spine[j]; beyond += B.m[i]; rear.set(i, beyond); } for (const c of C) { const e = E[c.i]; c.cap = c.belly && (e.ch !== B.root || last >= 0 && e.k > last) ? 4 * G0 * (rear.get(c.i) || B.m[c.i]) : 1e9; } // a tail that touches the ground does not carry the body
    const sticky = B.jets.some(j => j.stuff === 'glue' && j.at.some(i => E[i].ch === B.root)), nl = Math.max(2, B.legs.length), nb = Math.max(1, C.filter(c => c.belly).length); for (const c of C) { c.k = c.belly ? 3 / nb : 2 / nl; const s = E[c.i].sk, sc = s && s.cover.cover !== 'bare' ? 1 : 0, slick = s ? s.coat.gloss * (1 - sc) : 0; c.mu = c.belly ? (sc || sticky ? [.28 - .1 * sc - .08 * slick, .5 + .15 * sc, .62 + .1 * sc] : [.42 - .08 * slick, .46, .55]) : null; /* scales and slime slide forwards more easily than back */ const e = E[c.i], cup = !c.belly && e.hard < .2 && e.t.turgor > .3 && c.r > .25 * e.L; const G = c.belly ? null : B.limbs[c.l]; c.grip = c.belly ? (sticky && e.ch === B.root ? .5 : 0) : !G || !G.leg && !G.ring ? 0 : cup ? .6 : c.foot && G.all.length > G.els.length + 1 ? clamp(2 * e.hard - .5, .4, 1) : clamp(2 * e.hard - .5, 0, 1) * clamp(1.2 - 18 * c.r / B.size, 0, 1); }
    B.cling = clamp(Math.cbrt(.5 / B.M), 0, 2.5); // claws and suckers hold small bodies far better than big ones
  }
  // the part of the trunk that stays put when the head or the tail strikes
  function anchorOf(B) { const h = B.limbs.filter(l => l.leg && B.E[l.host].ch === B.root).map(l => B.E[l.host].k); if (h.length) return B.root.els[Math.min(...h)].id; let best = 0, w = 0, t = 0; const m = B.root.els.map(e => B.m[e.id]), T = sum(m); for (let i = 0; i < m.length; i++) { t += m[i]; if (t > T * .42) { best = i; break; } } return B.root.els[best].id; }

  // ---- posing the whole body: angles q (three per segment) to frames F and points P, head segment held
  function workspace(B) { return { F: new Float64Array(9 * B.n), P: new Float64Array(3 * B.n), q: new Float64Array(3 * B.n) }; }
  function pose(B, q, F, P, F0, P0) {
    const { n, par, RF, RP } = B;
    for (let i = 0; i < n; i++) {
      const p = par[i], a = 9 * i, b = 9 * p, c = 3 * i, d = 3 * p;
      if (p < 0) { if (F0) { F.set(F0, a); P.set(P0, c); } else { for (let k = 0; k < 9; k++) F[a + k] = RF[a + k]; for (let k = 0; k < 3; k++) P[c + k] = RP[c + k]; } continue; }
      const x = RP[c], y = RP[c + 1], z = RP[c + 2]; P[c] = P[d] + F[b] * x + F[b + 3] * y + F[b + 6] * z; P[c + 1] = P[d + 1] + F[b + 1] * x + F[b + 4] * y + F[b + 7] * z; P[c + 2] = P[d + 2] + F[b + 2] * x + F[b + 5] * y + F[b + 8] * z;
      const f = q[c], s = q[c + 1], t = q[c + 2]; if (f || s || t) { rotInto(RT, f, s, t); mulInto(BT, 0, F, b, RF, a); mulInto(F, a, BT, 0, RT, 0); } else mulInto(F, a, F, b, RF, a);
    }
  }

  // ---- bringing the end of a limb, the head or the tail to a point. Damped least squares, a few rounds
  // A path runs from the fixed end to the moving end. rev: towards the head, against the direction of growth
  function makePath(B, ids, rev, tipEl, tipX) { const D = ids.flatMap(i => B.of[i].map(d => d)); return { ids, rev, D, tip: tipEl, x: tipX ?? B.E[tipEl].L, F: new Float64Array(9 * (ids.length + 1)), P: new Float64Array(3 * (ids.length + 1)), J: new Float64Array(3 * D.length), len: sum(ids.map(i => B.E[i].L)) }; }
  function runPath(B, p, q, bF, bP, jac) { // returns the tip, and fills the Jacobian
    const { RF, RP, det } = B, F = p.F, P = p.P, m = p.ids.length; for (let k = 0; k < 9; k++) F[k] = bF[k]; for (let k = 0; k < 3; k++) P[k] = bP[k];
    const pre = p.pre ||= new Float64Array(9 * m), piv = p.piv ||= new Float64Array(3 * m);
    for (let j = 0; j < m; j++) {
      const i = p.ids[j], a = 9 * i, c = 3 * i, b = 9 * j, d = 3 * j, x = RP[c], y = RP[c + 1], z = RP[c + 2]; rotInto(RT, q[c], q[c + 1], q[c + 2]);
      if (!p.rev) { for (let k = 0; k < 3; k++) piv[d + k] = P[d + 3 + k] = P[d + k] + F[b + k] * x + F[b + 3 + k] * y + F[b + 6 + k] * z; mulInto(pre, b, F, b, RF, a); mulInto(F, b + 9, pre, b, RT, 0); }
      else { for (let k = 0; k < 3; k++) piv[d + k] = P[d + k]; for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) pre[b + k * 3 + r] = F[b + r] * RT[k] + F[b + 3 + r] * RT[3 + k] + F[b + 6 + r] * RT[6 + k];
        for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) F[b + 9 + k * 3 + r] = pre[b + r] * RF[a + k] + pre[b + 3 + r] * RF[a + 3 + k] + pre[b + 6 + r] * RF[a + 6 + k]; for (let k = 0; k < 3; k++) P[d + 3 + k] = P[d + k] - (F[b + 9 + k] * x + F[b + 12 + k] * y + F[b + 15 + k] * z); }
    }
    const l = 9 * m, e = 3 * m, T = [0, 1, 2].map(k => P[e + k] + F[l + k] * p.x); if (!jac) return T;
    let n = 0; for (let j = 0; j < m; j++) for (const dd of B.of[p.ids[j]]) {
      const b = 9 * j, i = dd.e, c = 3 * i; let ax; if (dd.a === 0) ax = [pre[b + 3], pre[b + 4], pre[b + 5]]; else { const f = q[c], sf = Math.sin(f), cf = Math.cos(f); if (dd.a === 1) ax = [0, 1, 2].map(k => pre[b + k] * sf + pre[b + 6 + k] * cf); else { rotInto(RT, f, q[c + 1], 0); ax = [0, 1, 2].map(k => pre[b + k] * RT[0] + pre[b + 3 + k] * RT[1] + pre[b + 6 + k] * RT[2]); } }
      const s = det[i] * (p.rev ? -1 : 1), rx = T[0] - piv[3 * j], ry = T[1] - piv[3 * j + 1], rz = T[2] - piv[3 * j + 2]; p.J[n++] = s * (ax[1] * rz - ax[2] * ry); p.J[n++] = s * (ax[2] * rx - ax[0] * rz); p.J[n++] = s * (ax[0] * ry - ax[1] * rx);
    } return T;
  }
  function reach(B, p, q, bF, bP, goal, rounds, stop = .01) {
    let T, best = 1e9; const D = p.D, J = p.J, L = p.len || 1e-9, lam = sq(.12 * L);
    for (let r = 0; r <= rounds; r++) {
      T = runPath(B, p, q, bF, bP, r < rounds); const ex = goal[0] - T[0], ey = goal[1] - T[1], ez = goal[2] - T[2], err = Math.hypot(ex, ey, ez); best = err; if (r === rounds || err < stop * L) break;
      let a = lam, b = 0, c = 0, d = lam, e = 0, f = lam; for (let j = 0; j < D.length; j++) { const x = J[3 * j], y = J[3 * j + 1], z = J[3 * j + 2]; a += x * x; b += x * y; c += x * z; d += y * y; e += y * z; f += z * z; }
      const A = d * f - e * e, Bb = c * e - b * f, C = b * e - c * d, det = a * A + b * Bb + c * C || 1e-30, k = Math.min(1, .5 * L / err), ux = (A * ex + Bb * ey + C * ez) / det * k, uy = (Bb * ex + (a * f - c * c) * ey + (b * c - a * e) * ez) / det * k, uz = (C * ex + (b * c - a * e) * ey + (a * d - b * b) * ez) / det * k;
      for (let j = 0; j < D.length; j++) { const o = D[j], i = 3 * o.e + o.a; q[i] = clamp(q[i] + clamp(J[3 * j] * ux + J[3 * j + 1] * uy + J[3 * j + 2] * uz, -.6, .6), o.lo, o.hi); }
    }
    return { T, err: best };
  }
  const frameOf = (F, P, i) => [F.subarray(9 * i, 9 * i + 9), P.subarray(3 * i, 3 * i + 3)];

  // ======================================================================================================
  // 2. Rhythms: a list of numbers between 0 and 1 that any body can read
  // ======================================================================================================
  const GLOBAL = ['tempo', 'duty', 'heading', 'mirror', 'lag', 'ring', 'side', 'sideN', 'sidePh', 'sideGrow', 'arch', 'archN', 'archPh', 'pitch', 'lead'], GROUP = ['stride', 'lift', 'fold', 'turn', 'phase', 'drop', 'fore', 'splay', 'step', 'curl'], NG = GLOBAL.length, NL = GROUP.length;
  const gi = Object.fromEntries(GLOBAL.map((k, i) => [k, i])), li = Object.fromEntries(GROUP.map((k, i) => [k, i]));
  // front and hind legs of one animal mostly agree on how they step, which keeps the search small and the gait tidy
  const gene = (B, g, l, k, dry) => { const v = g[NG + NL * l.g + li[k]]; if (!dry || !l.leg || !l.g || !B.groups[0][0].leg) return v; return lerp(g[NG + li[k]], v, .3); };
  const dims = B => NG + NL * B.groups.length;

  function propose(B, r, medium) { // a wild guess, with the simple patterns (in step, alternating, travelling) more likely than odd ones
    const g = Float64Array.from({ length: dims(B) }, () => r()), one = (...a) => a[Math.floor(r() * a.length)], limbs = B.groups.length > 0, fluid = medium === 'water' || medium === 'air';
    g[gi.mirror] = r() < .85 ? one(0, .5) : r(); g[gi.lag] = r() < .7 ? one(0, .5, .25, .75, .33, .67) : r(); g[gi.ring] = one(0, 0, .5, r()); g[gi.heading] = r() < .75 ? .5 : r(); g[gi.pitch] = fluid ? .5 + (r() - .5) * .5 : r() < (B.legs.length === 2 ? .3 : .7) ? .5 : .5 + (r() - .5) * .8; g[gi.lead] = .5;
    if (limbs && r() < (fluid ? .4 : .65)) g[gi.side] = 0; if (r() < (limbs ? .75 : .5)) g[gi.arch] = 0; if (medium !== 'water' && !limbs && g[gi.side] < .1 && g[gi.arch] < .1) g[one(gi.side, gi.arch)] = .3 + .7 * r();
    B.groups.forEach((G, j) => { const o = NG + NL * j; g[o + li.step] = r() < (fluid ? .12 : .92) ? .8 : .2; g[o + li.drop] = .5 + (r() - .5) * .6; g[o + li.fore] = .5 + (r() - .5) * .6; g[o + li.splay] = .5 + (r() - .5) * (fluid ? 1 : .4); if (r() < .6) g[o + li.phase] = one(0, .5); if (r() < .6) g[o + li.fold] = .5; if (medium === 'land') { if (!G.some(l => l.leg)) { g[o + li.stride] *= .3; g[o + li.lift] *= .3; } } else if (r() < (medium === 'air' && G[0].vane ? .1 : .35)) g[o + li.stride] = g[o + li.lift] = 0; if (medium === 'air' && G[0].vane) { g[o + li.lift] = Math.max(g[o + li.lift], .3 * r() + .2); g[o + li.phase] = 0; g[gi.mirror] = 0; } g[o + li.curl] = fluid && G[0].vane ? r() * .7 : G[0].els.length > 5 ? r() : 0; });
    if (B.hops && !fluid) g[gi.mirror] = 0; return g;
  }

  const leanOf = (B, g) => { if (!B.legs.length) return 0; const v = (g[gi.pitch] - .5) * 1.7; return v < 0 ? .1 * v : v; }; // how far the trunk is held up in front while the feet stay under it. Dipping the nose is only allowed a little

  // turn the numbers into joint angles at K moments of one cycle
  function rhythm(B, g, medium, still) {
    const dry = medium === 'land', n = B.n, Q = new Float64Array(3 * n * K), lean = dry ? leanOf(B, g) : 0, cl = Math.cos(lean), sl = Math.sin(lean), duty = .25 + .6 * g[gi.duty], hd = (g[gi.heading] - .5) * Math.PI * 1.1, fx = -Math.cos(hd), fy = -Math.sin(hd), paths = B.paths ||= new Map();
    // the spine carries a sideways and an up-and-down wave
    const wave = (amp, N, ph, grow, a) => { if (amp < .03) return; const A = amp * 1.15, S = B.spine; for (let k = 0; k < K; k++) { let was = 0; for (let j = 0; j < S.length; j++) { const s = B.s[j], v = A * (1 - grow + grow * s * 1.3) * Math.sin(TAU * (k / K - N * s) + ph); if (j) { const d = B.of[S[j]].find(x => x.a === a); if (d) { const c = v - was, lim = c > 0 ? d.hi : -d.lo; Q[3 * n * k + 3 * S[j] + a] = lim * .92 * Math.tanh(c / (lim * .92 + 1e-9)); } } was = v; } } };
    wave(still ? 0 : g[gi.side] * (dry ? B.sway : 1), .35 + 1.9 * g[gi.sideN], TAU * g[gi.sidePh], g[gi.sideGrow], 1); wave(still ? 0 : g[gi.arch] * (dry ? B.heave : 1), .35 + 2.2 * g[gi.archN], TAU * g[gi.archPh], .3, 0);
    // every limb end traces a loop: pushing back during the stance, coming forward (and up) during the swing
    const loop = new Map(); for (const l of B.act) {
      if (dry && B.legs.length > 1 && !l.leg) continue; /* arms and wings keep still while legs do the walking */ const o = NG + NL * l.g, off = l.st * g[gi.lag] + l.lr * g[gi.mirror] + l.rg * Math.round(2 * g[gi.ring]) + g[o + li.phase]; let L = l.twin && Math.abs(fy) < .02 && loop.get(l.twin); // mirror partners share one solution
      if (!L && !dry && l.vane) { // wings and fins beat from the shoulder, and the bend travels outwards
        const D = l.D.length, bias = [1.6 * (g[o + li.drop] - .5), 1.2 * (g[o + li.fore] - .5), .7 * (g[o + li.splay] - .5)], w = g[o + li.fold]; L = { D: l.D, v: new Float64Array(K * D) };
        l.D.forEach((d, j) => { const i = B.E[d.e].k, up = d.hi, dn = -d.lo, a = i ? .55 : 1; for (let k = 0; k < K; k++) { const th = TAU * k / K - .55 * i; let v = i && d.a ? 0 : bias[d.a] * a * (d.a ? 1 : -1); if (!still) v += d.a === 0 ? (i ? .3 + .7 * w : 1) * g[o + li.lift] * 1.25 * Math.sin(th) * a : d.a === 1 ? (i ? (dn > up ? -1 : 1) * w * .9 * Math.max(0, Math.cos(th)) * g[o + li.lift] : g[o + li.stride] * Math.sin(th + TAU * g[o + li.turn])) : i ? 0 : .8 * g[o + li.curl] * Math.cos(th); L.v[k * D + j] = clamp(v, d.lo, d.hi); } });
      }
      if (!L) {
        const R = l.reach, step = gene(B, g, l, 'step', dry) > .5, Ax = still ? 0 : .75 * R * gene(B, g, l, 'stride', dry), Az = still ? 0 : (step ? .5 : .8) * R * gene(B, g, l, 'lift', dry), Ay = still ? 0 : .8 * R * (g[o + li.fold] - .5), pz = TAU * g[o + li.turn], bz = -.7 * R * (g[o + li.drop] - .5), bx = 1.1 * R * (g[o + li.fore] - .5), by = 1.2 * R * (g[o + li.splay] - .5), curl = still ? 0 : g[o + li.curl] * (l.els.length > 5 ? .5 : 0);
        let p = paths.get(l.id); if (!p) paths.set(l.id, p = makePath(B, l.els, false, l.last)); const [hF, hP] = frameOf(B.F0, B.P0, l.host), D = p.D.length; L = { D: p.D, v: new Float64Array(K * D) }; const q = B.W.q; for (const i of l.els) q[3 * i] = q[3 * i + 1] = q[3 * i + 2] = 0;
        const sx = l.ring ? 0 : fx, sy = l.ring ? 0 : fy; for (let k = -2; k < K; k++) {
          const ps = frac(k / K), th = ps < duty ? Math.PI * ps / duty : Math.PI + Math.PI * (ps - duty) / (1 - duty), u = ps < duty ? 1 - 2 * ps / duty : -Math.cos(th - Math.PI), x = Ax * u, z = step ? Az * Math.max(0, Math.sin(th - Math.PI)) : -Az * Math.cos(th + pz), y = by + Ay * Math.sin(th + pz * .5) + (l.ring ? Ax * u : 0);
          const tuck = medium === 'air' && l.leg && !l.web && !l.blade ? R : 0, X = l.tip[0] + sx * x + bx + l.out[0] * y + .55 * tuck, Z = l.tip[2] + z + bz + .4 * tuck, dx = X - B.com[0], dz = Z - B.com[2]; reach(B, p, q, hF, hP, [B.com[0] + cl * dx - sl * dz, l.tip[1] + sy * x + l.out[1] * y, B.com[2] + sl * dx + cl * dz], k < 0 ? 4 : 2, .015); if (k >= 0) p.D.forEach((d, j) => { let v = q[3 * d.e + d.a]; if (curl) { const w = curl * (d.a ? .5 : 1) * Math.sin(TAU * (ps - 1.1 * B.E[d.e].k / l.els.length)); v = clamp(v + w * Math.min(d.hi, -d.lo, .6), d.lo, d.hi); } L.v[k * D + j] = v; });
        }
      }
      loop.set(l, L); const D = L.D.length; for (let k = 0; k < K; k++) { const x = frac(k / K + off) * K, a = Math.floor(x) % K, b = (a + 1) % K, t = x - Math.floor(x); for (let j = 0; j < D; j++) { const d = L.D[j], c = B.E[d.e], id = l.els[c.k]; Q[3 * n * k + 3 * id + d.a] = L.v[a * D + j] * (1 - t) + L.v[b * D + j] * t; } }
    }
    return Q;
  }

  // ---- how quickly the muscles could run through it: joint speed, and the effort of swinging limbs to and fro
  function fastest(B, Q) {
    const n = B.n; let T = Math.pow(B.M, .25) / 30; B.act.forEach(l => { let sw = 0, tq = 0; for (const d of l.D) { let m = 0, lo = 9, hi = -9; for (let k = 0; k < K; k++) { const v = Q[3 * n * k + 3 * d.e + d.a], w = Q[3 * n * ((k + 1) % K) + 3 * d.e + d.a]; m = Math.max(m, Math.abs(w - v)); if (v < lo) lo = v; if (v > hi) hi = v; } T = Math.max(T, m * K / d.om); if (hi - lo > .02 && B.E[d.e].k <= 1) { sw = Math.max(sw, (hi - lo) / 2); tq += d.tau * (1 + d.spring); } } if (sw && tq) T = Math.max(T, TAU * Math.sqrt(l.mass * sq(l.reach) * .3 * sw / tq)); });
    const S = B.spine; let bend = 0, tq = 0, c = 0; for (const i of S) for (const d of B.of[i]) { let m = 0, a = 0; for (let k = 0; k < K; k++) { const v = Q[3 * n * k + 3 * i + d.a]; m = Math.max(m, Math.abs(Q[3 * n * ((k + 1) % K) + 3 * i + d.a] - v)); a = Math.max(a, Math.abs(v)); } if (a > .01) { T = Math.max(T, m * K / d.om); bend = Math.max(bend, a); tq += d.tau; c++; } } if (c) T = Math.max(T, TAU * Math.sqrt(B.I[2] * .12 * bend / (tq / c * Math.sqrt(c))));
    return T;
  }

  // ---- where everything is, at K moments, seen from the centre of mass and with the recoil of the body taken out
  function track(B, Q) {
    const n = B.n, { F, P } = B.W, M = B.M, FF = new Float32Array(9 * n * K), PP = new Float32Array(3 * n * K), R = Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1), fix = [], prev = new Float64Array(3 * n), cur = new Float64Array(3 * n); let ax = 0, ay = 0, az = 0; const rec = [];
    for (let k = 0; k < K; k++) {
      pose(B, Q.subarray(3 * n * k, 3 * n * (k + 1)), F, P); let cx = 0, cy = 0, cz = 0; for (let i = 0; i < n; i++) { const h = B.E[i].L / 2, m = B.m[i]; cur[3 * i] = P[3 * i] + F[9 * i] * h; cur[3 * i + 1] = P[3 * i + 1] + F[9 * i + 1] * h; cur[3 * i + 2] = P[3 * i + 2] + F[9 * i + 2] * h; cx += m * cur[3 * i]; cy += m * cur[3 * i + 1]; cz += m * cur[3 * i + 2]; } cx /= M; cy /= M; cz /= M;
      let lx = 0, ly = 0, lz = 0; for (let i = 0; i < n; i++) { const m = B.m[i], x = cur[3 * i] -= cx, y = cur[3 * i + 1] -= cy, z = cur[3 * i + 2] -= cz; if (k) { const dx = x - prev[3 * i], dy = y - prev[3 * i + 1], dz = z - prev[3 * i + 2]; lx += m * (y * dz - z * dy); ly += m * (z * dx - x * dz); lz += m * (x * dy - y * dx); } }
      if (k) { ax -= lx / B.I[0]; ay -= ly / B.I[1]; az -= lz / B.I[2]; } prev.set(cur); rec.push([ax, ay, az, cx, cy, cz]); FF.set(F, 9 * n * k); PP.set(P, 3 * n * k);
    }
    // no net turning over a cycle, and turning measured around the average
    const mean = [0, 1, 2].map(a => sum(rec.map(r => r[a])) / K), a0 = [0, 1, 2].map(a => rec[K - 1][a] * K / (K - 1)); const X = [];
    for (let k = 0; k < K; k++) {
      const r = rec[k], [x, y, z] = [0, 1, 2].map(a => clamp(r[a] - mean[a] - a0[a] * (k / K - (K - 1) / 2 / K), -.9, .9)), cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
      const m = [cz * cy, sz * cy, -sy, cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx, cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx]; X.push({ m, c: [r[3], r[4], r[5]] });
      for (let i = 0; i < n; i++) { const a = 9 * (n * k + i), b = 3 * (n * k + i), px = PP[b] - r[3], py = PP[b + 1] - r[4], pz = PP[b + 2] - r[5]; for (let q = 0; q < 3; q++) PP[b + q] = m[q] * px + m[3 + q] * py + m[6 + q] * pz; for (let c = 0; c < 9; c += 3) { const u = FF[a + c], v = FF[a + c + 1], w = FF[a + c + 2]; for (let q = 0; q < 3; q++) FF[a + c + q] = m[q] * u + m[3 + q] * v + m[6 + q] * w; } }
    }
    return { F: FF, P: PP, X };
  }

  // ======================================================================================================
  // 3. Test
  // ======================================================================================================
  // Land. The body is one mass that can rise, sink, pitch and roll. Limbs follow the rhythm and press on the ground like springs,
  // no harder than their muscles allow. A capped balancing reflex stands in for the nervous system.
  function ground(B, g, opt = {}) {
    const lean = leanOf(B, g), Q = opt.Q || rhythm(B, g, 'land'), n = B.n, t = track(B, Q), { M, H, t0, v0 } = B, W = M * G0, A = [], { F, P } = t, cl = Math.cos(lean), sl = Math.sin(lean); let T = opt.T || fastest(B, Q); if (!opt.T) T = Math.max(T, Math.min(12 * t0, T * (opt.tempo || Math.exp(2.2 * g[gi.tempo]))));
    if (!B.legs.length && !opt.T) { let up = 0; for (const e of B.root.els) { let lo = 1e9, hi = -1e9; for (let k = 0; k < K; k++) { const z = P[3 * (n * k + e.id) + 2]; if (z < lo) lo = z; if (z > hi) hi = z; } up = Math.max(up, hi - lo); } T = Math.max(T, TAU * Math.sqrt(up / 2 / G0)); } // a belly that is lifted in waves has to fall back by itself
    // contact points that ever come near the ground
    let low = 1e9; const lowest = B.cont.map(c => { let m = 1e9; for (let k = 0; k < K; k++) { const a = 9 * (n * k + c.i), b = 3 * (n * k + c.i), z = cl * (P[b + 2] + F[a + 2] * c.o[0] + F[a + 5] * c.o[1]) - sl * (P[b] + F[a] * c.o[0] + F[a + 3] * c.o[1]) - c.r; if (z < m) m = z; } if (m < low) low = m; return m; });
    B.cont.forEach((c, j) => { if (lowest[j] > low + (c.belly ? 2.5 : .7) * H) return; const x = new Float64Array(6 * K); for (let k = 0; k < K; k++) { const a = 9 * (n * k + c.i), b = 3 * (n * k + c.i); for (let q = 0; q < 3; q++) x[6 * k + q] = P[b + q] + F[a + q] * c.o[0] + F[a + 3 + q] * c.o[1]; { const u = x[6 * k], v = x[6 * k + 2]; x[6 * k] = cl * u + sl * v; x[6 * k + 2] = cl * v - sl * u - c.r; } x[6 * k + 3] = cl * F[a] + sl * F[a + 2]; x[6 * k + 4] = F[a + 1]; } A.push({ c, x, N: 0, f: [0, 0], hit: 0 }); });
    // what each limb can hold at each moment: the joint with the least strength for its leverage decides
    const caps = new Map(); for (const a of A) if (a.c.l >= 0 && !a.c.belly && !caps.has(a.c.l)) { const l = B.limbs[a.c.l], v = new Float64Array(K), tip = l.last; for (let k = 0; k < K; k++) { let m = 1e9; const e = 9 * (n * k + tip), f = 3 * (n * k + tip), tx = P[f] + F[e] * B.E[tip].L, ty = P[f + 1] + F[e + 1] * B.E[tip].L; for (const d of l.D) { if (d.e === tip && l.els.length > 1 && B.E[tip].L < .4 * l.reach) continue; /* the load moves under a foot, so its joint is spared */ const b = 3 * (n * k + d.e), o = 9 * (n * k + d.e), ax = d.a === 0 ? 3 : 6, arm = Math.abs(F[o + ax] * (ty - P[b + 1]) - F[o + ax + 1] * (tx - P[b])), q = Q[3 * n * k + 3 * d.e + d.a], held = (q < d.lo + .1 || q > d.hi - .1 ? 2 : 1) * B.pillar; m = Math.min(m, d.tau * held * (1 + .5 * d.spring) / Math.max(arm, .06 * l.reach)); } v[k] = l.D.length ? Math.min(m, 6 * W) * l.stiff : 6 * l.mass * G0; } caps.set(a.c.l, { v, N: 0, s: 1 }); }
    const dt = Math.min(.05 * t0, T / 20), cyc = Math.max(1, Math.ceil(3 * t0 / T)), warm = cyc * T, meas = cyc * T, steps = Math.min(1400, Math.ceil((warm + meas) / dt)), d0 = .04 * H;
    let x = 0, y = 0, z = -low, vx = 0, vy = 0, vz = 0, p = 0, r = 0, wp = 0, wr = 0, tm = 0;
    { let c = 0, sx = 0, sy = 0; for (const a of A) for (let k = 0; k < K; k++) if (a.x[6 * k + 2] < low + .06 * H) { const q = 6 * ((k + 1) % K); sx += a.x[q] - a.x[6 * k]; sy += a.x[q + 1] - a.x[6 * k + 1]; c++; } if (c) { vx = -.8 * sx / c * K / T; vy = -.8 * sy / c * K / T; } }
    const m = { x: 0, y: 0, t: 0, air: 0, belly: 0, load: 0, work: 0, tilt: 0, help: 0, thud: 0, slip: 0, moved: 0, steps: 0, zs: 0, yaw: 0 }, use = new Float64Array(B.limbs.length), film = opt.film ? new Float64Array(6 * K) : null, seen = film && new Uint8Array(K); let sx = 0, sy = 0, st = 0;
    for (let s = 0; s < steps; s++) {
      const ph = frac(tm / T) * K, k = Math.floor(ph) % K, k2 = (k + 1) % K, f = ph - Math.floor(ph), dq = K / T, rec = tm >= warm; if (rec && !st) { st = 1; sx = x; sy = y; m.t0 = tm; }
      let Fx = 0, Fy = 0, Fz = -W, Mp = 0, Mr = 0, sup = 0, yaw = 0, wk = 0; for (const c of caps.values()) c.N = 0;
      for (const a of A) {
        const i = 6 * k, j = 6 * k2, X = a.x, px = X[i] + (X[j] - X[i]) * f, py = X[i + 1] + (X[j + 1] - X[i + 1]) * f, pz = X[i + 2] + (X[j + 2] - X[i + 2]) * f, rx = px + p * pz, ry = py - r * pz, rz = pz - p * px + r * py, h = z + rz; a.N = 0; if (h > 0) { a.on = 0; continue; }
        const ux = (X[j] - X[i]) * dq, uy = (X[j + 1] - X[i + 1]) * dq, uz = (X[j + 2] - X[i + 2]) * dq, wz = vz + uz - wp * px + wr * py; a.rx = rx; a.ry = ry; a.rz = rz; a.ux = ux; a.uy = uy; a.uz = uz; a.wx = vx + ux + wp * pz; a.wy = vy + uy - wr * pz; a.wz = wz; a.k = k;
        let N = W * a.c.k * (-h / d0) * clamp(1 - 1.4 * wz / v0, 0, 3); a.N = N; if (!a.on && N > 0) { a.on = 1; if (rec) m.thud = Math.max(m.thud, -wz); } if (a.c.l >= 0 && !a.c.belly && N > 0) caps.get(a.c.l).N += N;
      }
      for (const c of caps.values()) { const q = c.v[k]; c.s = c.N > q ? q / c.N : 1; }
      for (const a of A) {
        if (!a.N) continue; let N = a.N; const c = a.c; if (N > c.cap) N = c.cap; if (N > 0 && c.l >= 0 && !c.belly) N *= caps.get(c.l).s; const press = N; let fx, fy; const sp = Math.hypot(a.wx, a.wy) + .04 * v0;
        if (c.mu) { let X = a.x[6 * k + 3], Y = a.x[6 * k + 4]; const l = Math.hypot(X, Y) || 1; X /= l; Y /= l; const u = a.wx * X + a.wy * Y, v = -a.wx * Y + a.wy * X, mu = u < 0 ? c.mu[0] : c.mu[1], fu = -mu * press * u / sp, fv = -c.mu[2] * press * v / sp; fx = fu * X - fv * Y; fy = fu * Y + fv * X; } else { fx = -.9 * press * a.wx / sp; fy = -.9 * press * a.wy / sp; }
        Fx += fx; Fy += fy; Fz += N; Mp += a.rz * fx - a.rx * N; Mr += a.ry * N - a.rz * fy; yaw += a.rx * fy - a.ry * fx; sup += Math.max(N, 0); wk -= fx * a.ux + fy * a.uy + N * a.uz; if (rec) { if (c.belly) m.belly += N * dt; m.slip += Math.abs(fx * a.wx + fy * a.wy) * dt; if (c.l >= 0) use[c.l] += N * dt; }
      }
      // balance: a reflex that can only push while something is on the ground, and only so hard
      const cap = W * H * (.16 + .3 * B.wit) * clamp(sup / W, .06, 1.4), bal = (a, w, I) => clamp(-(3 * W * H * a + 2 * Math.sqrt(3 * W * H * I) * w), -cap, cap), hp = bal(p, wp, B.I[1]), hr = bal(r, wr, B.I[0]); wp += (Mp + hp) / B.I[1] * dt; wr += (Mr + hr) / B.I[0] * dt; p += wp * dt; r += wr * dt;
      vx += Fx / M * dt; vy += Fy / M * dt; vz += Fz / M * dt; const lim = 12 * v0; vx = clamp(vx, -lim, lim); vy = clamp(vy, -lim, lim); vz = clamp(vz, -lim, lim); x += vx * dt; y += vy * dt; z += vz * dt; tm += dt;
      if (z < -low - 2 * H) { m.fell = 1; break; } if (Math.abs(p) > .9 || Math.abs(r) > .9) { m.fell = 1; p = clamp(p, -.9, .9); r = clamp(r, -.9, .9); wp = wr = 0; if (!opt.film) break; }
      if (rec) { m.steps++; m.zs += z; if (sup < .02 * W) m.air++; m.load += sup * dt; m.work += (wk > 0 ? wk : -.3 * wk) * dt; m.tilt = Math.max(m.tilt, Math.abs(p), Math.abs(r)); m.help += (Math.abs(hp) + Math.abs(hr)) / (W * H); m.yaw += yaw * dt; }
      if (film) { film.set([x - m.x, y, z, p, r, 0], 6 * k); seen[k] = 1; }
    }
    const time = Math.max(tm - m.t0, 1e-9), S = Math.max(1, m.steps), o = { medium: 'land', T, vx: (x - sx) / time, vy: (y - sy) / time, vz: 0, fell: m.fell || !st, air: m.air / S, belly: m.belly / (m.load + 1e-12), tilt: m.tilt, help: m.help / S, thud: m.thud / v0, h: m.zs / S, power: m.work / time, slip: m.slip / time, yaw: Math.abs(m.yaw) / (time * W * H), use, g };
    // the cost of swinging limbs, of holding weight, and of simply being alive
    let sw = 0; for (const l of B.act) { let a = 0; for (const d of l.D) { let lo = 9, hi = -9; for (let k = 0; k < K; k++) { const v = Q[3 * n * k + 3 * d.e + d.a]; if (v < lo) lo = v; if (v > hi) hi = v; } a = Math.max(a, hi - lo); } sw += .3 * l.mass * sq(l.reach * a * 2 / T); } o.power += sw / T * .5 + .04 * W * v0 * (1 - .6 * o.belly) + .25 * M * sq(m.thud) / T * (1 - .6 * B.springy); /* what a hard landing throws away has to be put back by the muscles, unless tendons catch it */ { const v = Math.hypot(o.vx, o.vy); o.power += (B.groups.length ? 9 : 2) * o.belly * M * v * v * v / B.size; } /* bumping along on the belly wastes more the faster it goes */ o.watts = o.power / .25 + B.aero; o.v = Math.hypot(o.vx, o.vy); o.cot = o.watts / (W * Math.max(o.v, 1e-9)); o.track = opt.film ? t : null; o.Q = opt.film ? Q : null; o.film = film; if (film) for (let k = 0; k < K; k++) if (!seen[k]) for (let q = 0; q < 6; q++) film[6 * k + q] = film[6 * ((k + K - 1) % K) + q]; return o;
  }

  // Water and air. Forces are averaged over one cycle, and the steady velocity at which they balance is solved for directly.
  // Flat surfaces give way at their trailing edge, which is what turns flapping into thrust.
  function fluid(B, g, medium, opt = {}) {
    const K0 = K; { const K = opt.still ? 1 : K0; return flow(B, g, medium, opt, K); }
  }
  function flow(B, g, medium, opt, K) {
    const n = B.n, rho = medium === 'air' ? AIR : WATER, still = opt.still, Q = opt.Q || rhythm(B, g, medium, still), t = track(B, Q), { F, P } = t, M = B.M, pitch = (g[gi.pitch] - .5) * 1.6, cp = Math.cos(pitch), sp = Math.sin(pitch), ns = B.surf.length, np = B.sheets.length, thin = medium === 'air'; let T = still ? 1 : opt.T || fastest(B, Q) * (opt.tempo || Math.exp(1.6 * g[gi.tempo]));
    // surfaces as (area vector, velocity) at every moment. Two plates for a segment, one for a strip of membrane
    const D = new Float64Array((ns * 2 + np) * K * 7), E = new Float64Array(ns * K * 7), meta = []; let w = 0, e6 = 0; const spin = (o, i) => { const x = o[i], z = o[i + 2]; o[i] = cp * x + sp * z; o[i + 2] = -sp * x + cp * z; };
    const ctr = (o, k) => { const a = 9 * (n * k + o.i), b = 3 * (n * k + o.i); return [P[b] + F[a] * o.x, P[b + 1] + F[a + 1] * o.x, P[b + 2] + F[a + 2] * o.x]; }, node = (q, k, ext) => { const a = 9 * (n * k + q[0]), b = 3 * (n * k + q[0]), v = [P[b] + F[a] * q[1], P[b + 1] + F[a + 1] * q[1], P[b + 2] + F[a + 2] * q[1]]; if (ext) for (let c = 0; c < 3; c++) v[c] += F[a + 3 + c] * ext[0] + F[a + 6 + c] * ext[1]; return v; };
    for (const o of B.surf) { let was = ctr(o, K - 1), now = ctr(o, 0); for (let k = 0; k < K; k++) { const nx = ctr(o, (k + 1) % K), a = 9 * (n * k + o.i), u = still ? [0, 0, 0] : [0, 1, 2].map(c => (nx[c] - was[c]) * K / 2); was = now; now = nx; const c = o.ch, C = c === 3 ? [F[a], F[a + 1], F[a + 2]] : c ? [0, 1, 2].map(q => F[a + 3 * Math.abs(c) + q] * Math.sign(c)) : null;
      for (const y of [1, 2]) { D[w] = F[a + 3 * y]; D[w + 1] = F[a + 3 * y + 1]; D[w + 2] = F[a + 3 * y + 2]; D[w + 3] = u[0]; D[w + 4] = u[1]; D[w + 5] = u[2]; D[w + 6] = (y === 1 ? o.Ay : o.Az) * (thin ? o.plume * o.sleek : 1); spin(D, w); spin(D, w + 3); let ch = null; if (C && y !== Math.abs(c)) { ch = C.slice(); spin(ch, 0); } meta.push([y === 1 ? o.cy : o.cz, ch, o.feather, k]); w += 7; }
      E[e6] = F[a]; E[e6 + 1] = F[a + 1]; E[e6 + 2] = F[a + 2]; E[e6 + 3] = u[0]; E[e6 + 4] = u[1]; E[e6 + 5] = u[2]; E[e6 + 6] = o.wet; spin(E, e6); spin(E, e6 + 3); e6 += 7; } }
    for (const o of B.sheets) { const at = k => { const a0 = node(o.a0, k), a1 = node(o.a1, k), b0 = o.b0 ? node(o.b0, k) : o.ext ? node(o.a0, k, o.ext) : node([o.host, 0], k), b1 = o.b1 ? node(o.b1, k) : o.ext ? node(o.a1, k, o.ext) : node([o.host, o.hl], k); return [a0, a1, b0, b1]; }, mid = q => [0, 1, 2].map(c => (q[0][c] + q[1][c] + q[2][c] + q[3][c]) / 4); let L = Array.from({ length: K }, (_, k) => at(k)), m = L.map(mid);
      for (let k = 0; k < K; k++) { const [a0, a1, b0, b1] = L[k], nn = cross(sub(b1, a0), sub(a1, b0)), A = len(nn) / 2 || 1e-12, u = still ? [0, 0, 0] : [0, 1, 2].map(c => (m[(k + 1) % K][c] - m[(k + K - 1) % K][c]) * K / 2), ch = unit(sub(add(b0, b1), add(a0, a1))); if (ch[0] < 0) for (let c = 0; c < 3; c++) ch[c] *= -1; D[w] = nn[0] / A / 2; D[w + 1] = nn[1] / A / 2; D[w + 2] = nn[2] / A / 2; D[w + 3] = u[0]; D[w + 4] = u[1]; D[w + 5] = u[2]; D[w + 6] = A; spin(D, w); spin(D, w + 3); spin(ch, 0); meta.push([4, Math.abs(ch[0]) > .3 ? ch : null, .4 + .35 * o.el, k]); w += 7; } }
    const m = w / 7, wt = thin ? M * G0 : 0, sink = thin ? 0 : .15 * B.wet, cdF = .5 * rho * (thin ? .3 : .1) * B.front2;
    const force = (V, s) => { // mean force, a rough derivative, and the work done, at body velocity V with the rhythm run s times a second
      let X = 0, Y = 0, Z = 0, a = 1e-9, b = 0, c = 0, d = 1e-9, e = 0, f = 1e-9, wk = 0, up = 0; for (let i = 0, j = 0; i < m; i++, j += 7) {
        let nx = D[j], ny = D[j + 1], nz = D[j + 2]; const wx = D[j + 3] * s, wy = D[j + 4] * s, wz = D[j + 5] * s, ux = V[0] + wx, uy = V[1] + wy, uz = V[2] + wz, U = Math.hypot(ux, uy, uz); if (U < 1e-9) continue; const q = meta[i]; let sn = (ux * nx + uy * ny + uz * nz) / U;
        if (q[1]) { const h = q[2] * sn, C = q[1]; nx += h * C[0]; ny += h * C[1]; nz += h * C[2]; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l; sn = (ux * nx + uy * ny + uz * nz) / U; }
        const as = Math.abs(sn), co = .5 * rho * D[j + 6] * U * (q[0] < 1 ? q[0] * as : q[0] < 2 && thin ? .08 + 1.1 * as : q[0] / (1 + (q[0] / 1.9 - 1) * as)), G = -co * sn * U, h = co * 1.5; X += G * nx; Y += G * ny; Z += G * nz; wk -= G * (nx * wx + ny * wy + nz * wz); a += h * nx * nx; b += h * nx * ny; c += h * nx * nz; d += h * ny * ny; e += h * ny * nz; f += h * nz * nz;
      }
      for (let j = 0; j < e6; j += 7) { const ux = V[0] + E[j + 3] * s, uy = V[1] + E[j + 4] * s, uz = V[2] + E[j + 5] * s, U = Math.hypot(ux, uy, uz), al = ux * E[j] + uy * E[j + 1] + uz * E[j + 2], G = -.5 * rho * .012 * E[j + 6] * U * al; X += G * E[j]; Y += G * E[j + 1]; Z += G * E[j + 2]; const h = .5 * rho * .012 * E[j + 6] * U * 2; a += h * E[j] ** 2; f += h * E[j + 2] ** 2; d += h * E[j + 1] ** 2; }
      const U = len(V), cd = cdF * U * (1 + 4 * (V[1] ** 2 + V[2] ** 2) / (U * U + 1e-9)) * K; X -= (cd + sink * K / (U + 1e-6)) * V[0]; Y -= cd * V[1]; Z -= cd * V[2]; a += 2 * cd + sink * K / (U + .05); d += 2 * cd; f += 2 * cd; return { f: [X / K, Y / K, Z / K], J: [a / K, b / K, c / K, d / K, e / K, f / K], wk: wk / K };
    };
    const settle = (V, s) => { // steps through time, taking drag implicitly so that the steps can be long
      let r, tau = 0, was = 1e9; const vref = len(V) + 1e-9, acc = Math.max(wt / M, sq(vref) / B.size * .3), h1 = .3 * vref / acc; let h0 = h1; for (let it = 0; it < 26; it++, h0 *= 1.25) {
        r = force(V, s); const h = M * 1.0 / h0, a = r.J[0] + h, b = r.J[1], c = r.J[2], d = r.J[3] + h, e = r.J[4], f = r.J[5] + h, x = r.f[0], y = r.f[1], z = r.f[2] - wt, A = d * f - e * e, Bb = c * e - b * f, C = b * e - c * d, det = a * A + b * Bb + c * C || 1e-30, dx = [(A * x + Bb * y + C * z) / det, (Bb * x + (a * f - c * c) * y + (b * c - a * e) * z) / det, (C * x + (b * c - a * e) * y + (a * d - b * b) * z) / det];
        V = add(V, dx); if (len(dx) < .006 * (len(V) + 1e-6)) break; }
      return { V, r }; };
    let area = 1e-9; for (let i = 0; i < m; i++) if (meta[i][0] > 2 && !meta[i][3]) area += D[7 * i + 6] * Math.abs(D[7 * i + 2]); const V0 = thin ? Math.min(45, Math.sqrt(2 * wt / (rho * area * .7))) : .5 * B.size / T; /* start fast enough for the wings to grip */ let q = settle([-V0, 0, thin ? -.15 * V0 : 0], still ? 0 : 1 / T);
    // muscles can only pour so much power into it
    const have = sum(B.act.flatMap(l => l.D.map(d => d.pow))) + sum(B.spine.flatMap(i => B.of[i].map(d => d.pow))), burst = opt.burst ? 1 : thin ? .65 : .45; if (!still) for (let i = 0; i < 2 && q.r.wk > have * burst; i++) { T *= Math.cbrt(q.r.wk / (have * burst)) * 1.02; q = settle(q.V, 1 / T); }
    const [vx, vy, vz] = q.V, watts = still ? B.aero : Math.max(q.r.wk, 0) / .22 + B.aero, v = Math.hypot(vx, vy), o = { medium, T, vx, vy, vz, v, watts, still: !!still, cot: watts / (M * G0 * Math.max(v, 1e-9)), g, wt, power: q.r.wk, pitch }; if (!isFinite(v + vz)) { o.v = o.vx = 0; o.vz = -99; o.cot = 1e9; }
    if (wt > 0) o.hold = force([vx, vy, 0], still ? 0 : 1 / T).f[2] / wt; if (opt.film) { o.track = t; o.Q = Q; } return o;
  }

  // ======================================================================================================
  // 4. Refine
  // ======================================================================================================
  const WRAP = i => i < NG ? i === gi.mirror || i === gi.lag || i === gi.ring || i === gi.sidePh || i === gi.archPh : (i - NG) % NL === li.turn || (i - NG) % NL === li.phase;
  function vary(B, r, a, b, s) { // a child of one or two rhythms. Whole limb groups are swapped, so that what works together stays together
    const g = a.slice(); if (b) { for (let i = 0; i < NG; i++) if (r() < .3) g[i] = b[i]; for (let j = 0; j < B.groups.length; j++) if (r() < .4) for (let i = NG + NL * j; i < NG + NL * (j + 1); i++) g[i] = b[i]; }
    for (let i = 0; i < g.length; i++) if (r() < .28) { if (WRAP(i)) g[i] = r() < .15 ? [0, .5, .25, .75][Math.floor(r() * 4)] : frac(g[i] + normal(r) * s + 1); else g[i] = clamp(g[i] + normal(r) * s, 0, 1); }
    if (B.hops) g[gi.mirror] = 0; return g;
  }
  function* refine(B, r, goal, pool, n) { // a small population: good ones have children, better children push out the worst
    let P = pool.map(o => ({ o, s: goal.score(o) })).filter(p => p.s > -1e6).sort((a, b) => b.s - a.s).slice(0, 7); if (!P.length) return null;
    for (let i = 0; i < n; i++) {
      const a = P[Math.floor(sq(r()) * P.length)], b = r() < .35 ? P[Math.floor(r() * P.length)] : null, o = goal.test(vary(B, r, a.o.g, b && b !== a ? b.o.g : null, .22 * Math.pow(.2, i / n))), s = goal.score(o);
      if (s > P[P.length - 1].s || P.length < 7) { P.push({ o, s }); P.sort((x, y) => y.s - x.s); if (P.length > 7) P.pop(); } yield P[0];
    }
    // drop every part of the motion that turns out not to matter. What stays is what the body actually uses
    let best = P[0]; const still = B.groups.map((_, j) => NG + NL * j), cuts = [[[gi.side, 0]], [[gi.arch, 0]], ...still.map(o => [[o + li.stride, 0], [o + li.lift, 0], [o + li.fold, .5], [o + li.curl, 0]]), ...still.map(o => [[o + li.fold, .5]]), ...still.map(o => [[o + li.curl, 0]]), ...still.map(o => [[o + li.splay, .5], [o + li.fore, .5]]), [[gi.heading, .5]]];
    for (const c of cuts) { if (c.every(([i, v]) => Math.abs(best.o.g[i] - v) < .02)) continue; const g = best.o.g.slice(); for (const [i, v] of c) g[i] = v; const o = goal.test(g), s = goal.score(o); if (s > best.s - .05) best = { o, s }; yield best; }
    return best;
  }

  // what counts as good. Every score is a sum of logarithms, so that a mouse and a whale are judged alike
  const NO = -1e9, log = Math.log, short = (v, need) => Math.min(0, log(Math.max(v, 1e-9) / need));
  const steady = o => -.8 * o.tilt - .5 * o.help - 3 * o.yaw - .25 * Math.min(2, o.thud);
  const forward = B => { const odd = B.legs.length ? .4 : B.spine.length > 14 ? .25 : 0; return o => o.v * Math.max(0, odd - (1 - odd) * o.vx / Math.max(o.v, 1e-9)); }; // head first is worth more than sideways, and sideways more than backwards
  function goals(B) {
    const ahead = forward(B), crawl = B.legs.length > 1 ? -1.2 : 0; // who has legs should stand on them
    const land = g => ground(B, g), water = g => fluid(B, g, 'water'), air = g => fluid(B, g, 'air'), stiff = g => fluid(B, g, 'air', { still: 1 }), peak = B.muscle * 160, over = o => -1.5 * Math.max(0, log(Math.max(o.power, 1e-12) / peak)), v0 = B.v0, L = B.size;
    const swim = o => -1.5 * Math.abs(o.vz) / (o.v + 1e-9);
    return {
      walk: { medium: 'land', test: land, score: o => o.fell ? NO : crawl * o.belly + -log(o.cot) + 1.6 * short(ahead(o), .22 * v0) + steady(o) - .8 * o.air + over(o) },
      sprint: { medium: 'land', test: land, score: o => o.fell ? NO : crawl * o.belly + log(ahead(o) / v0 + 1e-9) + steady(o) * .5 + over(o) },
      stealth: { medium: 'land', test: land, score: o => o.fell ? NO : 1.2 * short(ahead(o), .07 * v0) - 1.2 * Math.max(0, log(ahead(o) / (.2 * v0))) - 2.5 * o.thud - 2 * o.air - o.tilt - .6 * o.help - .5 * o.h / B.H },
      cruise: { medium: 'water', test: water, score: o => -log(o.cot) + 1.5 * short(ahead(o), .25 * L / (1 + .5 * log(1 + 2 * L))) + swim(o) },
      dart: { medium: 'water', test: g => fluid(B, g, 'water', { burst: 1 }), score: o => log(ahead(o) / L + 1e-9) + swim(o) },
      fly: { medium: 'air', test: air, score: o => o.vz < 0 ? -2 + 2 * short(1 / (1 - o.vz), 1) - .3 * (o.vx > 0) - 1.2 * (o.power < 3 * B.M) : .5 - log(o.cot) + 1.2 * short(ahead(o), .8 * Math.sqrt(G0 * L)) },
      hover: { medium: 'air', test: air, score: o => (o.vz < 0 ? 4 * short(1 / (1 - o.vz), 1) : 0) - 1.2 * log(1 + o.v / Math.sqrt(G0 * L)) - .1 * log(o.watts) },
      glide: { medium: 'air', still: 1, test: stiff, score: o => log((ahead(o) + 1e-9) / Math.max(-o.vz, 1e-9)) - .2 * log(-o.vz + 1e-9) },
      fall: { medium: 'air', still: 1, test: stiff, score: o => -log(Math.max(-o.vz, 1e-9)) - .15 * o.v / Math.max(-o.vz, 1e-9) }
    };
  }

  // ======================================================================================================
  // 5. One-off actions: leaps, attacks and defences
  // ======================================================================================================
  // An action is a few poses with moments in time. The trunk may move; feet stay planted or take a step.
  const N1 = 24, rotY = a => [Math.cos(a), 0, -Math.sin(a), 0, 1, 0, Math.sin(a), 0, Math.cos(a)], rotX = a => [1, 0, 0, 0, Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a)], rotZ = a => [Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1];
  const mul3 = (a, b) => { const o = new Array(9); mulInto(o, 0, a, 0, b, 0); return o; }, tr = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]], app = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
  const turnOf = b => mul3(rotZ(b.yaw || 0), mul3(rotY(-(b.pitch || 0)), rotX(b.roll || 0))); // pitch is nose-down, yaw turns the head to its left
  const blank = B => new Float64Array(3 * B.n);
  // the part of the trunk that moves is held at the anchor, so a striking neck does not throw the hips about
  function place(B, q, b) { // where the first segment has to be for the anchor to sit at its rest place, moved by b
    const { F, P } = B.W, a = B.anchor, R = turnOf(b), p0 = B.P0.slice(3 * a, 3 * a + 3), piv = [B.com[0], B.com[1], B.com[2]]; pose(B, q, F, P); const Fa = [...F.slice(9 * a, 9 * a + 9)], Pa = P.slice(3 * a, 3 * a + 3), want = mul3(R, [...B.F0.slice(9 * a, 9 * a + 9)]), at = add(add(piv, app(R, sub(p0, piv))), [b.x || 0, b.y || 0, b.z || 0]), C = mul3(want, tr(Fa)); return { F: mul3(C, [...B.RF.slice(0, 9)]), P: add(at, app(C, sub([B.RP[0], B.RP[1], B.RP[2]], Pa))) };
  }
  function act(B, keys, opt = {}) { // keys: [{ at, q, body, hold }] with at from 0 to 1. Returns joint angles and body placements at N1 moments, or opt.n
    const n = B.n, N = opt.n || N1, Q = new Float64Array(3 * n * N), roots = [], { F, P } = B.W, busy = opt.busy || new Set(), legs = opt.free ? [] : B.legs.filter(l => !busy.has(l.id) && l.D.length), home = legs.map(l => [...l.tip]); let ik = legs.map(l => makePath(B, l.els, false, l.last));
    for (let k = 0; k < N; k++) {
      const t = k / (N - 1); let j = 0; while (j < keys.length - 2 && t > keys[j + 1].at) j++; const a = keys[j], b = keys[j + 1], u0 = clamp((t - a.at) / Math.max(b.at - a.at, 1e-6), 0, 1), u = b.snap ? Math.pow(u0, 1.7) : ease(u0), q = Q.subarray(3 * n * k, 3 * n * (k + 1)); for (let i = 0; i < 3 * n; i++) q[i] = a.q[i] + (b.q[i] - a.q[i]) * u;
      const m = {}; for (const c of ['x', 'y', 'z', 'pitch', 'yaw', 'roll', 'lift']) m[c] = (a.body?.[c] || 0) * (1 - u) + (b.body?.[c] || 0) * u; const r = place(B, q, m); roots.push(r);
      if (legs.length) { pose(B, q, F, P, r.F, r.P); const R = turnOf({ yaw: m.yaw }), far = Math.hypot(m.x, m.y) + Math.abs(m.yaw) * .3 * B.size; legs.forEach((l, i) => { const [hF, hP] = frameOf(F, P, l.host), go = far > .3 * l.reach ? 1 : 0, s = go ? 1 : 0, g = add(add([B.com[0], B.com[1], 0], app(R, sub(home[i], [B.com[0], B.com[1], 0]))), [m.x, m.y, 0]), T = s ? g : home[i], moving = go && (Math.abs(b.body?.x - a.body?.x || 0) + Math.abs(b.body?.y - a.body?.y || 0) + Math.abs(b.body?.yaw - a.body?.yaw || 0) * B.size * .3) > .1 * l.reach; const up = Math.max(0, m.lift) + (moving ? .2 * l.reach * Math.max(0, Math.sin(Math.PI * u0 + (i % 2) * .9)) : 0); if (k) for (const d of l.D) q[3 * d.e + d.a] = Q[3 * n * (k - 1) + 3 * d.e + d.a]; reach(B, ik[i], q, hF, hP, [T[0], T[1], T[2] + up], k ? 4 : 8); }); }
    }
    return { Q, roots, N };
  }

  // ---- leaping: crouch, push against the ground, fly
  function leapPose(B, p) { // p: crouch, angle, extent, arch, direction
    const n = B.n, Q = new Float64Array(3 * n * K), dir = p[4], R = B.legs.map(l => makePath(B, l.els, false, l.last)), an = .25 + 1.2 * p[1], dx = -Math.cos(dir) * Math.cos(an), dy = -Math.sin(dir) * Math.cos(an), dz = Math.sin(an), W = B.W.q;
    B.legs.forEach((l, i) => { const [hF, hP] = frameOf(B.F0, B.P0, l.host), c = Math.min(.55 * l.reach * p[0], room(B)), e = .8 * l.reach * p[2]; for (const j of l.els) W[3 * j] = W[3 * j + 1] = W[3 * j + 2] = 0; for (let k = -2; k < K; k++) { const u = clamp(k / 6, 0, 1), v = clamp((k - 6) / 4, 0, 1), w = clamp((k - 10) / 4, 0, 1), s = ease(u) * (1 - v), g = v * (1 - w); reach(B, R[i], W, hF, hP, [l.tip[0] - dx * (g * e - s * c * .5) + w * .1 * l.reach, l.tip[1] - dy * (g * e - s * c * .5), l.tip[2] + s * c - dz * g * e + w * .35 * l.reach], k < 0 ? 5 : 3); if (k >= 0) for (const d of l.D) Q[3 * n * k + 3 * d.e + d.a] = W[3 * d.e + d.a]; } });
    if (p[3] > .1) for (const i of B.spine.slice(1)) { const d = B.of[i].find(d => d.a === 0); if (d) for (let k = 0; k < K; k++) { const s = ease(clamp(k / 6, 0, 1)) * (1 - 1.6 * clamp((k - 6) / 4, 0, 1)) * (1 - clamp((k - 10) / 4, 0, 1)); Q[3 * n * k + 3 * i] = clamp(-s * p[3] * .5 * Math.min(d.hi, -d.lo), d.lo, d.hi) * B.heave; } }
    return Q;
  }
  // How far it gets needs no trial and error: the work the legs can do in one push, less what lifting the body costs, is the speed it leaves with.
  // Tendons add to it, because they can be stretched slowly and let go at once. The best angle is the one that suits the purpose.
  function jumping(B, dir, score) {
    const S = B.size, M = B.M, kick = B.legs.filter(l => l.reach > .55 * Math.max(...B.legs.map(q => q.reach))); if (!kick.length) return null;
    const work = Math.pow(1 + M, -.1) * sum(kick.map(l => l.stiff * sum(l.D.map(d => d.a > 1 ? 0 : Math.abs(B.F0[9 * d.e + (d.a ? 7 : 4)]) * d.tau * Math.min(1.1, d.hi - d.lo) * (.4 + 1.5 * d.spring))))), stroke = .5 * sum(kick.map(l => l.reach)) / kick.length, net = work - M * G0 * stroke, area = B.front2 || sq(B.H), drag = .35 * AIR * area / M; if (net <= 0) return { h: 0, d: 0, T: 1, air: 0, tilt: 0, e: { vx: 0, vy: 0 }, p: [1, .5, 1, 0, dir] };
    const v = Math.min(Math.sqrt(2 * net / M), 1.6 * Math.sqrt(G0 * S) + 3), T = .25 * B.t0 + 2 * stroke / v; let best = null;
    for (let i = 0; i <= 10; i++) { const an = .25 + 1.2 * i / 10, up = v * Math.sin(an), h0 = up * up / 2 / G0, h = h0 / (1 + drag * h0), air = Math.sqrt(8 * h / G0), d0 = v * Math.cos(an) * air, d = d0 / (1 + drag * d0) + .4 * stroke * Math.cos(an), s = score({ h, d, T, air }); if (!best || s > best.s) best = { s, h, d, air, T, v, tilt: .1 + (kick.length < 3 ? .1 : 0), e: { vx: v * Math.cos(an) * Math.cos(dir), vy: v * Math.cos(an) * Math.sin(dir) }, p: [clamp(.5 + v / 8, .5, 1), i / 10, 1, B.heave > .4 && B.legs.length > 2 ? .7 : 0, dir] }; }
    return best;
  }

  // ---- weapons: anything that can be swung, thrust, closed or squirted
  const tipR = (B, i) => Math.min(B.E[i].w[3], B.E[i].h[3]), pointed = (B, i) => clamp(1.25 - 9 * tipR(B, i) / Math.max(B.E[i].ch.len, 1e-9), 0, 1);
  function arsenal(B) {
    const { E } = B, W = [], root = B.root.els, head = root[0], hung = B.dev.chains.filter(c => c.host && c.host.ch === B.root && c.host.k === 0), a = E[B.anchor].k, neck = root.slice(1, a + 1).map(e => e.id).reverse(), headM = sum(E.filter(e => { let c = e.ch, h = e; while (c.host && c !== B.root) { h = c.host; c = h.ch; } return c === B.root && h.k <= Math.max(0, a - 1); }).map(e => B.m[e.id])), neckPath = neck.length ? { ids: neck, rev: true, tip: 0, x: 0 } : null;
    const jet = (stuff, on) => B.jets.find(j => (!stuff || j.stuff === stuff) && j.at.some(on)), nearHead = i => { let c = E[i].ch, h = E[i]; while (c.host && c !== B.root) { h = c.host; c = h.ch; } return c === B.root && h.k <= 1; };
    // mouths
    for (const m of B.has('mouth')) {
      const e = E[m.e], onLimb = !B.core.has(e.ch), kids = B.dev.chains.filter(c => c.host && c.host.ch === e.ch && (onLimb || c.host.k <= 1)), jaws = kids.filter(c => c.median && c.len > .02 * B.size && E[c.els[0].id].hard > .15 && (onLimb || c.els[0].F[0] < -.4 && c.els[0].p[0] < head.p[0] + .6 * head.L)), bill = jaws.find(c => c.els[0].hard > .6 && !B.dev.chains.some(q => q.host && q.host.ch === c)), teeth = B.dev.chains.filter(q => q.host && (jaws.includes(q.host.ch) || q.host === e) && q.len < .09 * B.size && q.els[0].hard > .6 && pointed(B, q.els[0].id) > .2 && !q.bud.id.match(/^$/)).length;
      const V = B.vol[e.id] * e.t.muscle + sum(jaws.map(c => sum(c.els.map(q => B.vol[q.id] * q.t.muscle)))), L = Math.max(...jaws.map(c => c.len), e.L * .6), F = 9e5 * Math.pow(V, 2 / 3), poison = jet('venom', i => onLimb ? E[i].ch === e.ch : nearHead(i)); if (W.some(w => w.kind === 'bite' && w.limb && onLimb && w.limb.bud === B.limbs[B.limbOf[e.id]]?.bud)) { W.find(w => w.kind === 'bite' && w.limb).many = true; continue; }
      const limb = onLimb ? B.limbs[B.limbOf[e.id]] : null; W.push({ kind: 'bite', part: bill ? (B.gills && !B.lungs ? 'spike' : 'beak') : jaws.length > 1 ? 'jaws' : 'mouth', path: limb ? { ids: limb.els, rev: false, tip: e.id } : neckPath, limb, hard: bill ? 1 : clamp(.35 + .5 * m.I.spec.tooth + .1 * Math.min(teeth, 6), 0, 1), sharp: clamp((m.I.spec.tooth || 0) * .8 + (teeth ? .4 : 0) + (bill ? .5 : 0), 0, 1), squeeze: F * L * .12 * (.4 + (m.I.spec.gape || .3)), lips: e.id, gape: m.I.spec.gape ?? .4, mass: limb ? limb.mass * .4 : headM, name: poison ? 'Venom Bite' : bill ? (B.gills && !B.lungs ? 'Spike Jab' : F * L < .4 * B.M * G0 * L ? 'Peck' : 'Beak Stab') : L > .1 * B.size && teeth ? 'Jaw Snap' : V < 2e-4 * sum([...B.vol]) || !m.I.spec.tooth && !teeth ? (B.M > 50 ? 'Engulf' : 'Nip') : teeth || m.I.spec.tooth > .5 ? 'Bite' : 'Chomp', status: poison ? ['poison', poison.potency] : null, jaws });
    }
    // horns and hard heads
    const horns = hung.filter(c => c.els.every(e => e.hard > .6) && !c.els.some(e => B.of[e.id].length) && c.len > .035 * B.size && Math.max(...c.els[0].w) / Math.max(...c.els[0].h) < 3 && pointed(B, c.els.at(-1).id) > .3 && Math.max(...c.els[0].h) < 2.5 * Math.max(...c.els[0].w) && !c.bud.where?.jaw && c.els.at(-1).q[0] < head.q[0] + .1 * B.size && c.els.at(-1).q[2] > head.p[2] - .22 * B.size && !(c.median && c.els[0].F[0] > 0) && c.els[0].F[0] < .8 && !(c.median && Math.abs(c.els[0].F[0]) > .8 && c.els[0].F[2] < .15 && c.els[0].p[0] < head.p[0] + head.L * .15));
    if (horns.length) { const L = Math.max(...horns.map(c => c.len)); W.push({ kind: 'horn', part: horns.length > 1 ? 'horns' : 'horn', path: neckPath, hard: 1, sharp: Math.max(...horns.map(c => pointed(B, c.els.at(-1).id))), extra: L, mass: headM + .25 * B.M, name: L > .16 * B.size ? 'Impale' : 'Horn Gore', drive: 1 }); } else if (head.hard > .2 && B.M > .5 && !W.some(w => w.kind === 'bite' && w.sharp > .35) || head.hard > .55) W.push({ kind: 'butt', part: 'head', path: neckPath, hard: clamp(head.hard + .2, 0, 1), sharp: 0, mass: headM + .25 * B.M, name: 'Headbutt', drive: 1 });
    // long soft things on the head
    for (const c of hung) { const l = B.limbs.find(l => l.c === c) || (c.median && c.els.some(e => B.of[e.id].length) ? { c, els: c.els.map(e => e.id), D: c.els.flatMap(e => B.of[e.id]), reach: c.len, base: c.els[0].p, tip: c.els.at(-1).q, last: c.els.at(-1).id, host: c.host.id, mass: sum(c.els.map(e => B.m[e.id])), all: c.els.map(e => e.id), bud: c.bud.id } : null); if (!l || !c.median || c.els.length < 4 || c.els[0].hard > .3 || l.D.length < 3) continue; const glue = jet('glue', i => c.els.some(e => e.id === i)), lamp = B.has('lamp').some(o => c.els.some(e => e.id === o.e)); if (lamp) continue; const thick = B.r[c.els[0].id] / c.len; W.push({ kind: 'lash', part: glue ? 'tongue' : thick > .04 ? 'trunk' : 'proboscis', path: { ids: l.els, rev: false, tip: l.last }, limb: l, hard: glue ? .1 : .3, sharp: !glue && thick < .03 ? .4 : 0, mass: l.mass * .4, name: glue ? 'Tongue Snatch' : thick > .04 ? 'Trunk Slam' : 'Probe Jab', status: glue ? ['stuck', glue.potency] : null, slam: !glue && thick > .04, squeeze: glue ? .02 * B.M * G0 * c.len : 0 }); }
    // limbs, one weapon for each kind
    const seen = new Set(); for (const l of [...B.limbs].sort((x, y) => x.base[0] - y.base[0] || y.reach - x.reach)) {
      if (l.D.length < 2 || l.reach < .1 * B.size || W.some(w => w.limb === l)) continue; const kin = B.limbs.filter(q => q.bud === l.bud), front = kin.every(q => q.base[0] >= l.base[0] - 1e-6), key = l.bud; if (seen.has(key)) continue; seen.add(key);
      const pinch = pincer(B, l), pin = pinch.length > 1, ends = l.all.filter(i => !E.some(e => B.par[e.id] === i)), sting = jet('venom', i => l.all.includes(i)), nails = ends.filter(i => E[i].hard > .5 && pointed(B, i) > .15), spikes = B.dev.chains.filter(q => q.host && l.els.includes(q.host.id) && q.els[0].hard > .6 && q.len < .3 * l.reach).length, pair = kin.length > 1, soft = Math.max(...l.els.map(i => E[i].hard)) < .25 && l.els.length > 4, tipHard = E[l.last].hard, blade = tipHard > .5 && l.reach > .5 * B.size && tipR(B, l.last) < .01 * l.reach, w = { kind: 'limb', limb: l, path: { ids: l.els, rev: false, tip: pin ? l.last : l.last }, mass: l.mass * .4, hard: Math.max(tipHard, nails.length ? .9 : 0), sharp: Math.max(nails.length ? .7 : 0, pointed(B, l.last) * tipHard), part: partName(B, l), pair };
      const wing = !l.leg && l.vane && !l.ring && l.reach > .2 * B.size;
      if (pin) { const V = sum(pinch.map(c => sum(c.els.map(e => B.vol[e.id] * e.t.muscle)))) + B.vol[l.last] * E[l.last].t.muscle; W.push({ ...w, part: 'claws', name: 'Claw Crush', hard: .9, sharp: .35, squeeze: 9e5 * Math.pow(V, 2 / 3) * pinch[0].len * .2, pinch: pinch.map(c => c.els.map(e => e.id)) }); }
      else if (wing) { if (!/wings|fins/.test(w.part)) continue; const air = w.part === 'wings'; if (air || l.reach > .25 * B.size) W.push({ ...w, name: air ? 'Wing Buffet' : 'Fin Slap', hard: .15, sharp: 0, sweep: 1, mass: l.mass * .5 + (!air ? 0 : .5 * AIR * l.reach ** 3 * .3), both: 1, status: ['off balance', .3] }); }
      else if (l.ring || soft) { if (l.ring && kin.length < 3 || l.all.some(i => B.has('lamp').some(o => o.e === i)) || B.O.some(o => o.type === 'gill' && l.all.includes(o.e))) continue; if (l.reach < .2 * B.size) continue; W.push({ ...w, all: kin, name: w.part === 'necks' ? 'Coiling Necks' : sting ? 'Stinging Embrace' : 'Grapple', hard: .2, sharp: 0, squeeze: .15 * sum(kin.map(q => sum(q.D.map(d => d.tau)))), status: sting ? ['poison', sting.potency] : ['held', .6] }); }
      else if (l.leg && B.legs.length === 2) W.push({ ...w, both: 0, name: nails.length ? (l.plumed || B.limbs.some(q => q.plume) ? 'Talon Strike' : 'Claw Kick') : 'Kick', mass: l.mass * .5 + .05 * B.M, kick: 1 });
      else if (l.leg && front && l.base[0] < B.com[0]) W.push(blade || tipHard > .5 && !nails.length && l.els.length > 2 ? { ...w, name: 'Leg Stab', stab: 1 } : B.M > 150 ? { ...w, name: 'Stomp', slam: 1, mass: l.mass + .15 * B.M, both: 0 } : nails.length ? { ...w, name: 'Claw Swipe', sweep: 1 } : { ...w, name: 'Paw Strike', slam: 1 });
      else if (l.leg) { if (l.base[0] > B.com[0] && !E[l.last].hard < .1 && B.M > .3 && l.reach > .2 * B.size) W.push({ ...w, name: 'Back Kick', back: 1, mass: l.mass * .5 + .06 * B.M }); }
      else if (l.base[0] < B.com[0] || l.reach > .4 * B.size) { if (l.mass < 2e-4 * B.M && tipHard < .5) continue; W.push(spikes > 3 && Math.max(...l.D.map(d => d.hi - d.lo)) > 1.4 ? { ...w, name: 'Ambush Snatch', hard: .9, sharp: .8, squeeze: 3e5 * Math.pow(sum(l.els.map(i => B.vol[i] * E[i].t.muscle)), 2 / 3) * l.reach * .1, status: ['held', .7] } : blade ? { ...w, name: l.els.length > 4 ? 'Blade Slash' : 'Spear Jab', sweep: l.els.length > 4 ? 1 : 0 } : nails.length || w.sharp > .4 ? { ...w, name: sting ? 'Fang Stab' : 'Claw Slash', sweep: sting ? 0 : 1, status: sting ? ['poison', sting.potency] : null } : /arms|claws/.test(w.part) && B.lungs && l.reach > .12 * B.size ? { ...w, name: 'Punch' } : null); if (!W.at(-1)) W.pop(); }
      const spur = l.leg && sting; if (spur) W.push({ ...w, name: 'Venom Spur', back: l.base[0] > B.com[0] ? 1 : 0, status: ['poison', sting.potency], sharp: .8, hard: .9 });
    }
    // tails, including the back half of a body that has no legs
    const tailEls = B.tail ? B.tail.els.map(e => e.id) : a < root.length - 3 && !B.legs.length ? root.slice(Math.max(a + 1, Math.floor(root.length * .5))).map(e => e.id) : root.length - 1 - a >= 3 ? root.slice(B.legs.length ? Math.max(a, ...B.legs.map(l => E[l.host].ch === B.root ? E[l.host].k : 0)) + 1 : a + 1).map(e => e.id) : [], tl = sum(tailEls.map(i => E[i].L)), tD = tailEls.flatMap(i => B.of[i]);
    B.tailEls = tailEls; if (tailEls.length > 1 && tl > .16 * B.size && tD.length > 1 && !(B.tail && E[tailEls[0]].t.muscle < .04 && !tD.length)) {
      const last = tailEls.at(-1), spikes = B.dev.chains.filter(c => c.host && tailEls.includes(c.host.id) && c.els.at(-1).hard > .6 && pointed(B, c.els.at(-1).id) > .4 && c.len > .04 * B.size).length, sting = jet('venom', i => i === last), over = sting && tD.filter(d => d.a === 0).reduce((s, d) => s + Math.max(d.hi, -d.lo), 0) > 2.4, m = sum(tailEls.map(i => B.m[i])), w = { kind: 'tail', part: 'tail', path: { ids: tailEls, rev: false, tip: last }, tailBase: tailEls[0], mass: m * .4 + (B.legs.length ? 0 : .1 * B.M), hard: Math.max(E[last].hard, spikes ? .9 : 0, .15), sharp: spikes ? .8 : pointed(B, last) * E[last].hard };
      W.push(sting ? { ...w, name: 'Tail Sting', over, back: over ? 0 : 1, status: ['poison', sting.potency], sharp: 1, hard: 1 } : { ...w, name: spikes > 1 ? 'Spiked Tail Swing' : B.gills && !B.legs.length ? 'Tail Slap' : B.M > 40 ? 'Tail Slam' : 'Tail Whip', back: 1, sweep: 1 });
    }
    return W;
  }
  function partName(B, l) {
    const { E } = B, hard = Math.max(...l.els.map(i => E[i].hard)), atHead = E[l.host].ch === B.root && E[l.host].k === 0 && B.root.els.length > 1; if (B.O.some(o => o.type === 'mouth' && l.els.includes(o.e))) return 'necks'; if (pincer(B, l).length) return 'claws'; if (!l.leg && l.els.length < 3 && hard > .6 && !l.vane) return 'spines'; if (B.O.some(o => o.type === 'gill' && l.all.includes(o.e))) return 'gill plumes';
    if (l.ring) return l.leg ? 'legs' : l.els.length < 3 ? 'fins' : l.els.length > 5 ? 'tentacles' : l.vane ? (B.gills || B.breath.water > B.breath.land ? 'bell' : 'canopy') : hard < .25 ? 'tentacles' : 'arms';
    if (l.leg) { const X = [...new Set(B.legs.map(q => q.bud))]; if (B.legs.length === 4 && X.length === 2) return l.base[0] < B.com[0] ? 'front legs' : 'hind legs'; return 'legs'; } if (atHead && l.vane && l.els.length === 1 && !B.gills && B.has('ear').length) return 'ears'; if (l.vane && !l.leg && E[l.host].ch === B.root && E[l.host].k === B.root.els.length - 1 && B.limbs.some(q => q.leg)) return 'tail'; if (l.vane) return B.gills || l.reach < .16 * B.size || B.M > 1500 || l.blade && !l.plume && !l.web && B.M > 20 ? 'fins' : 'wings'; if (l.reach < .1 * B.size || atHead && (B.r[l.els[0]] < .02 * l.reach || hard < .1 && l.reach < .3 * B.size)) return 'feelers'; return 'arms';
  }

  // ---- learning one strike: where to wind up, where to aim, how far to lunge
  function strike(B, w, p, run, keep) { // p: draw back, draw up, draw sideways, aim up, aim across, extend, lunge, speed
    const n = B.n, qa = blank(B), qb = blank(B), S = B.size, back = w.back ? 1 : 0; let T = .05, tip = 0, L = .25 * S, gain = 0, work = 0;
    if (w.path) {
      const P = w.P ||= makePath(B, w.path.ids, w.path.rev, w.path.tip, w.path.x), from = w.path.rev ? B.anchor : w.kind === 'tail' ? (B.par[w.path.ids[0]]) : w.limb.host, [hF, hP] = frameOf(B.F0, B.P0, from); L = P.len; const rest = runPath(B, P, qa, hF, hP), dir = w.over ? -1 : back ? 1 : -1, reachL = L * (.35 + .6 * p[5]), side = w.limb?.side || 1;
      const goal = w.over ? [B.lo[0] - .1 * S, 0, B.com[2] + .25 * S * p[3]] : w.sweep && back ? [rest[0] - .25 * L, L * .75 * (.5 + .5 * p[4]), rest[2] + L * .4 * (p[3] - .3)] : [rest[0] + dir * reachL * (w.slam ? .5 : 1), rest[1] * (w.path.rev ? 1 : .35) + (w.sweep ? -side * .35 * L * p[4] : 0), w.slam ? Math.max(B.gz, rest[2] - .2 * L) : rest[2] + L * (.7 * p[3] - (w.kick || w.kind === 'limb' ? -.25 : .35))], wind = w.sweep && back ? [rest[0] - .25 * L, -L * .7 * p[2], rest[2] + .2 * L * p[1]] : [rest[0] - dir * L * .45 * p[0], rest[1] + side * L * (w.sweep ? .8 : .3) * p[2], rest[2] + L * (w.slam ? .5 + .4 * p[1] : .5 * p[1])];
      const a = reach(B, P, qa, hF, hP, wind, 7), b0 = P.ids.length; for (const d of P.D) qb[3 * d.e + d.a] = qa[3 * d.e + d.a]; const b = reach(B, P, qb, hF, hP, goal, 9), dist = len(sub(b.T, a.T)); void b0;
      const D = P.D, order = w.path.ids; let t = 0; const I = w.mass / .4; for (const d of D) { const k = order.indexOf(d.e), rest = 1 - k / order.length, dq = Math.abs(qb[3 * d.e + d.a] - qa[3 * d.e + d.a]); if (dq < .02) continue; const r = Math.max(rest * L, .1 * L); t = Math.max(t, dq / d.om * 1.2, Math.sqrt(2 * dq * I * rest * r * r * .33 / (d.tau * (1 + d.spring)))); work += d.tau * dq * .35; }
      T = Math.max(t, .02) * (1.7 - .7 * p[7]); tip = 1.5 * dist / T; gain = w.over ? .45 * L : back ? (w.sweep ? .8 * L : .3 * L + Math.max(0, b.T[0] - rest[0])) : Math.max(0, B.lo[0] - b.T[0]); if (!isFinite(tip)) tip = 0;
    } else T = .1 * B.t0 + .05;
    const can = w.drive ? 1 : .6, lun = (back ? 0 : p[6]) * can, vl = lun * run.v, E = .5 * w.mass * sq(tip + vl) * (w.pair && w.both ? 1.6 : 1) + (w.squeeze || 0), D = E * (.2 + .8 * w.hard) * (1 + 3 * w.sharp * w.hard), far = gain + lun * .7 * S + (w.extra || 0) * .5, wt = T * 1.6 + .12 * B.t0 + lun * .4 * S / Math.max(run.v, .1 * B.v0), cost = work / .25 + .5 * B.M * sq(vl) / .25 + (w.squeeze || 0) / .25;
    const o = { w, p, D, E, tip: tip + vl, T, wind: wt, reach: far, cost, s: log(D + 1e-12) + .5 * log(.05 + far / S) - .35 * log((T + wt) / B.t0) - .1 * log(1 + cost / (B.sprintJ + 1e-9)) }; if (keep) { o.qa = qa; o.qb = qb; o.lun = lun; } return o;
  }
  function* strikes(B, r, run) {
    const out = []; for (const w of arsenal(B)) {
      let best = null; for (let i = 0; i < 44; i++) { const p = Array.from({ length: 8 }, () => r()); if (best && i > 16) for (let j = 0; j < 8; j++) p[j] = r() < .5 ? best.p[j] : clamp(best.p[j] + normal(r) * .2, 0, 1); const o = strike(B, w, p, run); if (!best || o.s > best.s) best = o; if (i % 8 === 7) yield w.name; }
      out.push(strike(B, w, best.p, run, true));
    } return out;
  }

  // ---- shelter: how well a pose hides brain, heart and gut, by casting rays outwards from them
  const RAYS = (() => { const o = []; for (let i = 0; i < 26; i++) { const z = 1 - (2 * i + 1) / 26, a = i * 2.39996, s = Math.sqrt(1 - z * z); o.push([s * Math.cos(a), s * Math.sin(a), z]); } return o; })();
  function bare(B, F, P, v, c) { // how much of what surrounds point c in segment v lets a blow through, from 0 to 1
    const { E, n } = B, own = E[v].hard; let sum0 = 0; for (const d of RAYS) { let open = 1 - .75 * own; for (let i = 0; i < n; i++) { if (i === v || open < .05) continue; const L = E[i].L, r = Math.max(E[i].w[1], E[i].h[1]), ax = [F[9 * i], F[9 * i + 1], F[9 * i + 2]], o = [P[3 * i] - c[0], P[3 * i + 1] - c[1], P[3 * i + 2] - c[2]], b = dot(ax, d), e = dot(o, d), f = dot(o, ax), den = 1 - b * b; let s = den > 1e-6 ? clamp((b * e - f) / den, 0, L) : 0; const t = e + b * s; if (t <= 0) continue; const x = o[0] + ax[0] * s - d[0] * t, y = o[1] + ax[1] * s - d[1] * t, z = o[2] + ax[2] * s - d[2] * t; if (x * x + y * y + z * z < r * r) open *= 1 - clamp(.25 + .65 * E[i].hard, 0, .9); } sum0 += open; } return sum0 / RAYS.length;
  }
  function shelter(B, F, P) {
    const { E } = B, vit = B.vital ||= [B.brain, ...(B.has('heart').slice(0, 1).map(o => o.e)), ...(B.has('gut').slice(0, 1).map(o => o.e))]; let tot = 0; for (const v of vit) {
      tot += bare(B, F, P, v, [0, 1, 2].map(k => P[3 * v + k] + F[9 * v + k] * E[v].L / 2));
    } return 1 - tot / vit.length;
  }
  // the weak spot: brain or heart, whichever is easier to reach through skin, hard tissue, flesh and the parts around it. open: from 0 to 100. More than one heart makes the loss of one less serious
  function weakness(B) {
    const reach = o => { const { e, I } = o, t = B.E[e].t, at = +I.site.along, c = [0, 1, 2].map(k => B.P0[3 * e + k] + B.F0[9 * e + k] * B.E[e].L * at); return { raw: bare(B, B.F0, B.P0, e, c) * (B.E[e].sk && HIDE[B.E[e].sk.cover.cover] || 1) * (1 - .45 * I.site.depth) * (1 - .3 * clamp(t.fat + .6 * t.muscle, 0, 1)) }; };
    const H = B.has('heart').map(reach), all = [...B.has('brain').map(o => ({ organ: 'brain', ...reach(o) })), ...H.map(h => ({ organ: 'heart', ...h, raw: h.raw / Math.sqrt(H.length) }))].sort((a, b) => b.raw - a.raw), w = all[0]; if (!w) return null; const of = k => { const o = all.find(o => o.organ === k); return o ? stretch(o.raw) : 0; }; return { organ: w.organ, open: stretch(w.raw), brain: of('brain'), heart: of('heart') };
  }
  const HIDE = { plate: .8, scale: .9, bristle: .97 }, stretch = v => pct(clamp((v - .13) / .6, .03, 1)); // what the skin holds off, and a scale on which a well covered brain and a bare one lie far apart
  function bulk(B, F, P) { let A = 0; const { E, n } = B; for (let i = 0; i < n; i++) { const ax = Math.abs(F[9 * i]), y = Math.abs(F[9 * i + 3]), z = Math.abs(F[9 * i + 6]), w = Math.max(E[i].w[1], E[i].w[2]), h = Math.max(E[i].h[1], E[i].h[2]); A += Math.PI * w * h * ax + 2 * E[i].L * (h * y + w * z); } for (const o of B.sheets) { const at = q => [P[3 * q[0] + 1] + F[9 * q[0] + 1] * q[1], P[3 * q[0] + 2] + F[9 * q[0] + 2] * q[1]], a = at(o.a0), b = at(o.a1), c = o.b0 ? at(o.b0) : o.ext ? [a[0] + F[9 * o.a0[0] + 4] * o.ext[0] + F[9 * o.a0[0] + 7] * o.ext[1], a[1] + F[9 * o.a0[0] + 5] * o.ext[0] + F[9 * o.a0[0] + 8] * o.ext[1]] : at([o.host, 0]), d = o.b1 ? at(o.b1) : o.ext ? [b[0] + F[9 * o.a1[0] + 4] * o.ext[0] + F[9 * o.a1[0] + 7] * o.ext[1], b[1] + F[9 * o.a1[0] + 5] * o.ext[0] + F[9 * o.a1[0] + 8] * o.ext[1]] : at([o.host, o.hl]); A += Math.abs((d[0] - a[0]) * (b[1] - c[1]) - (d[1] - a[1]) * (b[0] - c[0])) / 2; } return A; }
  // a pose from a few numbers: curl of the back, pull of the neck, how far each limb group folds in or spreads
  function posture(B, p) { // p: back flex, back swing, neck flex, tail flex, crouch, rear, then two per limb group
    const q = blank(B), a = B.E[B.anchor].k, set = (i, ax, v) => { const d = B.of[i].find(d => d.a === ax); if (d) q[3 * i + ax] = clamp(v > 0 ? v * d.hi : -v * d.lo, d.lo, d.hi); };
    for (const e of B.root.els) if (e.k) { const free = e.k <= a; set(e.id, 0, free ? clamp(p[0] + p[2], -1, 1) : p[0]); set(e.id, 1, p[1]); } for (const i of B.tailEls || []) if (B.E[i].ch !== B.root) { set(i, 0, clamp(p[0] + p[3], -1, 1)); set(i, 1, p[1]); }
    B.groups.forEach((G, j) => G.forEach(l => { if (l.leg && !B.free) return; l.D.forEach(d => { const u = p[6 + 2 * j] || 0, v = p[7 + 2 * j] || 0; if (d.a === 0) set(d.e, 0, u * (B.E[d.e].k ? .8 : 1)); else if (d.a === 1) set(d.e, 1, v * (B.E[d.e].k ? .8 : 1)); }); })); return q;
  }
  function* pondering(B, r, score, n, seed) { let best = null; const m = 6 + 2 * B.groups.length; for (let i = 0; i < n; i++) { let p = Array.from({ length: m }, () => r() < .35 ? 0 : 2 * r() - 1); if (i < seed.length) p = seed[i].concat(Array(m).fill(0)).slice(0, m); else if (best && r() < .7) p = best.p.map(v => r() < .35 ? clamp(v + normal(r) * .4, -1, 1) : v); const o = score(p); if (o && (!best || o.s > best.s)) best = { ...o, p }; if (i % 10 === 9) yield i; } return best; }

  // ======================================================================================================
  // 6. Save: a small animation that any player can run
  // ======================================================================================================
  // { seconds, loop, n, root: [[x, y, z, roll, pitch, yaw] x n], bones: [[segment, axis, [degrees x n]] ...], hit, fx }
  // The root row places the first segment: metres from its rest place, and degrees about the world axes.
  // A trial treats a leg as a chain that ends in a point. For the picture, feet are set down flat, roll over their toes as the leg
  // passes behind the hip, and hang while they are carried forward. Joints without muscles take part, because here nobody has to hold weight.
  // Two sets of angles describe every turn. This picks the one closest to where the part was, or it would spin on its way to the next key
  const nearest = (a, was, also = was) => { let best, low = 1e9; for (const c of [a, [a[0] + Math.PI, Math.PI - a[1], a[2] + Math.PI]]) { let s = 0; const t = c.map((v, i) => { v -= TAU * Math.round((v - was[i]) / TAU); s += Math.abs(v - was[i]) + .5 * Math.abs(v - also[i]); return v; }); if (s < low - 1e-9) { low = s; best = t; } } return best; };
  const smooth = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
  function about(v, a) { const [x, y, z] = unit(v), c = Math.cos(a), s = Math.sin(a), k = 1 - c; return [c + x * x * k, y * x * k + z * s, z * x * k - y * s, x * y * k - z * s, c + y * y * k, z * y * k + x * s, x * z * k + y * s, y * z * k - x * s, c + z * z * k]; }
  const swingTo = (a, b) => { const v = cross(a, b), s = len(v), c = dot(a, b); return s < 1e-6 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : about(v, Math.atan2(s, c)); }; // the shortest turn from one direction to another
  function feetOf(B) {
    return B.feet ||= B.legs.map(l => {
      const { E } = B, e = E[l.last], n = l.els.length, R = l.reach, z = e.F[2], bends = c => c.els.some(q => q.S.flex[1] - q.S.flex[0] > 4 || q.S.swing[1] - q.S.swing[0] > 4), toes = B.dev.chains.filter(c => c.host === e && c.sk[0] > .5 && c.len > .035 * R && bends(c)).map(c => { const q = c.els[0], d = q.F.slice(0, 3), f = unit([d[0], d[1], 0]); return { i: q.id, F: mul3(swingTo(d, unit([f[0] * Math.hypot(d[0], d[1]), f[1] * Math.hypot(d[0], d[1]), Math.min(d[2], -.04)])), q.F) }; });
      const kind = n < 2 ? '' : Math.abs(z) < .66 && e.L < .4 * R ? 'sole' : n > 2 && toes.length && e.L < .3 * R ? 'shank' : n > 2 && z < -.8 && e.L < .16 * R ? 'hoof' : ''; return kind || toes.length ? { l, e, kind, toes, up: kind ? makePath(B, l.els.slice(0, -1), false, l.els.at(-2)) : null } : null;
    }).filter(Boolean);
  }
  function setFeet(B, Q, roots, N, heading, busy) {
    const n = B.n, { F, P } = B.W, flat0 = tr([...B.RF.slice(0, 9)]);
    for (const { l, e, kind, toes, up } of feetOf(B)) for (let k = 0; k < N; k++) {
      const q = Q.subarray(3 * n * k, 3 * n * (k + 1)), r = roots[k], R = l.reach, i = e.id; pose(B, q, F, P, r.F, r.P); const M = mul3(r.F, flat0), Y = rotZ(Math.atan2(M[1] - 1.5 * M[3], M[0] + 1.5 * M[4])), u = app(Y, [heading[0], heading[1], 0]), side = cross(u, [0, 0, -1]);
      const hip = [...P.subarray(3 * l.els[0], 3 * l.els[0] + 3)], T = add([...P.subarray(3 * i, 3 * i + 3)], [...F.subarray(9 * i, 9 * i + 3)], e.L), h = T[2] - l.tip[2], back = (dot(sub(l.tip, l.base), [heading[0], heading[1], 0]) - dot(sub(T, hip), u)) / R; // how far the foot is above the ground, and behind its place under the hip
      const down = 1 - smooth(.02, .14, h / R), roll = .95 * smooth(.06, .5, back), hang = .75 * smooth(.03, .2, h / R) * (1 - smooth(0, .4, -back)), w = busy && busy.has(l.id) ? down : 1; if (w < .01) continue;
      const put = (j, m) => { const at = q.slice(3 * j, 3 * j + 3), a = nearest(euler(m), k ? Q.subarray(3 * (n * (k - 1) + j), 3 * (n * (k - 1) + j) + 3) : at, at); for (let x = 0; x < 3; x++) q[3 * j + x] += (a[x] - q[3 * j + x]) * w; }; let Fe = [...F.subarray(9 * i, 9 * i + 9)];
      if (kind) {
        const d = kind === 'sole' ? down * roll + hang : kind === 'shank' ? roll + .8 * hang - .22 * smooth(.08, .5, -back) : .35 * down * roll + 1.1 * hang, want = mul3(about(side, d), mul3(Y, e.F)), ball = [T[0], T[1], l.tip[2] + (h < 0 ? 0 : h < .15 * R ? h * Math.min(1, h / (.06 * R)) : .15 * R + .5 * (h - .15 * R))], ankle = sub(ball, [want[0] * e.L, want[1] * e.L, want[2] * e.L]), [hF, hP] = frameOf(F, P, l.host), was = up.D.map(d => q[3 * d.e + d.a]);
        const got = reach(B, up, q, hF, hP, ankle, 9, .004), m = up.ids.length, Fp = [...up.F.subarray(9 * m, 9 * m + 9)]; Fe = got.err > .01 * R ? mul3(swingTo([want[0], want[1], want[2]], unit(sub(ball, got.T))), want) : want; up.D.forEach((d, j) => { const s = 3 * d.e + d.a; q[s] = was[j] + (q[s] - was[j]) * w; });
        put(i, mul3(tr(mul3(Fp, [...B.RF.slice(9 * i, 9 * i + 9)])), Fe));
      }
      for (const t of toes) put(t.i, mul3(tr(mul3(Fe, [...B.RF.slice(9 * t.i, 9 * t.i + 9)])), mul3(about(side, 1.1 * hang), mul3(Y, t.F))));
    }
  }
  // How long a movement is shown, in seconds. Two things are too fast for the eye: a beat that is very short, and a body that swings far in little time. So a short beat is drawn out, and when the farthest moving tip covers more ground than a calm eye follows, the time grows with that way. What was faster stays faster, only less so
  function shown(B, Q, roots, N, T, loop) {
    const n = B.n, F = B.eyeF ||= new Float64Array(9 * n), P = B.eyeP ||= new Float64Array(3 * n), R0 = tr([...B.RF.slice(0, 9)]), p0 = [B.RP[0], B.RP[1], B.RP[2]], tips = []; let way = 0;
    for (let k = 0; k < N; k++) { pose(B, Q.subarray(3 * n * k, 3 * n * k + 3 * n), F, P); const R = mul3(roots[k].F, R0), at = new Float64Array(3 * n); for (let i = 0; i < n; i++) { const L = B.E[i].L, x = add(app(R, [P[3 * i] + F[9 * i] * L - p0[0], P[3 * i + 1] + F[9 * i + 1] * L - p0[1], P[3 * i + 2] + F[9 * i + 2] * L - p0[2]]), roots[k].P); at.set(x, 3 * i); } tips.push(at); }
    for (let k = loop ? 0 : 1; k < N; k++) { const a = tips[(k + N - 1) % N], b = tips[k]; let m = 0; for (let i = 0; i < 3 * n; i += 3) m = Math.max(m, Math.hypot(b[i] - a[i], b[i + 1] - a[i + 1], b[i + 2] - a[i + 2])); way += m / B.size; }
    const t = T < .5 ? .5 * Math.pow(T / .5, .1) : T > 2.4 ? 2.4 * Math.pow(T / 2.4, .4) : T, calm = way / (loop ? 1.8 : 2.8); return calm > t ? Math.pow(t, .4) * Math.pow(calm, .6) : t; // 1.8 body lengths a second, and 2.8 for a single action, which may snap
  }
  // A body that crouches lower than its limbs can fold would push them into the floor, so it is lifted by as much as they miss. Only legs and heavy parts count: a tail or a wing tip may brush the floor. Gaits already answer to the ground when they are tried, and are only held to it loosely
  const bearers = B => B.bear ||= (legs => { const heavy = B.E.filter(e => !legs.has(e.id) && B.m[e.id] > .02 * B.M); return { heavy, all: [...heavy, ...B.E.filter(e => legs.has(e.id))] }; })(new Set(B.legs.flatMap(l => l.all)));
  const room = B => B.room ??= Math.max(.03 * B.size, lowest(bearers(B).heavy, B.F0, B.P0) - B.gz); // how far down the trunk can go
  function lowest(E, F, P) { let m = 1e9; for (const e of E) { const i = e.id, z = P[3 * i + 2], up = F[9 * i + 2] * e.L; m = Math.min(m, z - Math.min(e.w[0], e.h[0]), z + up - Math.min(e.w[3], e.h[3]), z + .5 * up - Math.min(e.w[1], e.h[1], e.w[2], e.h[2])); } return m; }
  function onFloor(B, Q, roots, N, slack) {
    const n = B.n, { F, P } = B.W, E = bearers(B).all, floor = Math.min(B.gz, lowest(E, B.F0, B.P0)) - slack * B.size; for (let k = 0; k < N; k++) { const r = roots[k]; pose(B, Q.subarray(3 * n * k, 3 * n * (k + 1)), F, P, r.F, r.P); const under = floor - lowest(E, F, P); if (under > 0) roots[k] = { F: r.F, P: [r.P[0], r.P[1], r.P[2] + under] }; }
  }
  function clip(B, Q, roots, N, { busy, ...o }) {
    const land = o.place === 'land' || o.place === 'wall'; if (land && B.legs.length) setFeet(B, Q, roots, N, o.heading || [-1, 0], busy); if (land) onFloor(B, Q, roots, N, o.loop ? .1 : .03);
    const n = B.n, p0 = [B.RP[0], B.RP[1], B.RP[2]], R0 = tr([...B.RF.slice(0, 9)]); let was = [0, 0, 0]; const root = roots.map(r => { const R = mul3(r.F, R0), pitch = Math.asin(clamp(-R[2], -1, 1)), roll = Math.atan2(R[5], R[8]), yaw = Math.atan2(R[1], R[0]), a = nearest([roll, pitch, yaw], was); was = a; return [...sub(r.P, p0).map(v => +(v / B.size).toFixed(4)), ...a.map(v => +(v * DEG).toFixed(1))]; }), bones = [];
    for (let i = 1; i < n; i++) for (let a = 0; a < 3; a++) { const v = []; let lo = 1e9, hi = -1e9; for (let k = 0; k < N; k++) { const x = Math.round(Q[3 * n * k + 3 * i + a] * DEG); v.push(x); if (x < lo) lo = x; if (x > hi) hi = x; } if (hi - lo > 1 || Math.abs(hi) > 1 || Math.abs(lo) > 1) bones.push([i, a, v]); }
    return { ...o, seconds: +shown(B, Q, roots, N, o.seconds, o.loop || o.glide).toFixed(3), size: +B.size.toPrecision(5), n: N, root, bones };
  }
  function gaitClip(B, o) { // from a tested rhythm to a looping clip
    const n = B.n, t = o.track, roots = [], land = o.medium === 'land' || o.medium === 'climb', lean = land ? leanOf(B, o.g) : o.pitch, h0 = B.com[2] - B.gz; let fx = 0; if (o.film) for (let k = 0; k < K; k++) fx += o.film[6 * k] / K;
    for (let k = 0; k < K; k++) {
      const X = t.X[k], f = o.film ? o.film.subarray(6 * k, 6 * k + 6) : null, R = mul3(rotX(f ? clamp(f[4], -.6, .6) : 0), mul3(rotY(lean + (f ? clamp(f[3], -.6, .6) : 0)), X.m)), P = add(add(B.com, app(R, sub([B.RP[0], B.RP[1], B.RP[2]], X.c))), [0, 0, f ? clamp(f[2], .1 * h0, 3 * h0) - h0 : 0]); roots.push({ F: mul3(R, [...B.RF.slice(0, 9)]), P });
    } return clip(B, o.Q, roots, K, { seconds: o.T, real: +o.T.toPrecision(3), loop: !o.still, glide: o.still ? 1 : 0, place: o.medium === 'climb' ? 'wall' : o.medium, heading: [+(o.vx / Math.max(o.v, 1e-9)).toFixed(2), +(o.vy / Math.max(o.v, 1e-9)).toFixed(2)], flow: +(o.v * o.T / B.size).toFixed(3), ...(o.still ? { sink: +(-o.vz * o.T / B.size).toFixed(3) } : {}) });
  }

  // ======================================================================================================
  // 7. Select: name what was found, drop what is no use, write down the numbers the game needs
  // ======================================================================================================
  // How far a way of moving gives the body away, for the senses of others. Both are decibels brought to a scale of 0 to 100, so ten points are about seven decibels.
  // loud: the power of the sound. Landings count by weight, speed and hardness of what lands, then what scrapes over the ground, then the air or water that is beaten. Weight counts for less than it does in physics, or whatever is large would be at the top however softly it treads.
  // shake: what each landing sends through the ground. No sole is soft enough to hide it
  function trace(B, o) {
    const f = B.cont.filter(c => !c.belly), hard = f.length ? sum(f.map(c => B.E[c.i].hard)) / f.length : 0, belly = o.belly || 0, soft = .15 + .85 * hard * (1 - belly), dB = (x, lo, hi) => pct((10 * Math.log10(x + 1e-9) - lo) / (hi - lo)), ground = o.medium === 'land' || o.medium === 'climb', v = (o.thud || 0) * B.v0, slip = o.slip || 0;
    const power = o.leap ? 2 * B.M * G0 * o.leap * soft : ground ? .25 * B.M * v * v / o.T * soft + slip * (.002 + .006 * belly) : o.still ? 0 : (o.medium === 'air' ? .01 : .003) * o.power, jolt = o.medium === 'climb' || !ground ? 0 : o.leap ? B.M * G0 * o.leap : .5 * B.M * v * v + .02 * slip * o.T;
    return { loud: dB(power * Math.pow(B.M, -.3), -40, 29), shake: jolt ? dB(jolt, -55, 42) : 0 };
  }
  const pct = x => Math.round(clamp(x, 0, 1) * 100), fig = x => x === 0 ? 0 : +x.toPrecision(2), list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
  function engineOf(B, o, q) { // which part does the work: leave each one out and see how much is lost
    const g = o.g, parts = [], v0 = Math.abs(o.v) + 1e-9, air = o.medium === 'air', worth = x => air ? Math.max(-x.vz, -.1) : -x.v, base = worth(o); const cut = (name, set, extra) => { const h = g.slice(); let any = 0; for (const [i, v] of set) { if (Math.abs(h[i] - v) > .02) any = 1; h[i] = v; } if (!any) return; const x = q.test(h); parts.push({ name, loss: (worth(x) - base) / (air ? Math.max(.5, v0 * .3) : v0), ...extra }); };
    cut('body', [[gi.side, 0]], { wave: 'side' }); cut('body', [[gi.arch, 0]], { wave: 'arch' }); B.groups.forEach((G, j) => { const z = NG + NL * j; cut(partName(B, G[0]), [[z + li.stride, 0], [z + li.lift, 0], [z + li.fold, .5], [z + li.curl, 0]], { group: j }); }); parts.sort((a, b) => b.loss - a.loss);
    if (parts.length && parts[0].loss < .25) { // the parts can stand in for one another, so see what is left without any of them
      const h = g.slice(); h[gi.side] = h[gi.arch] = 0; B.groups.forEach((G, j) => { const z = NG + NL * j; h[z + li.stride] = h[z + li.lift] = h[z + li.curl] = 0; h[z + li.fold] = .5; }); const all = (worth(q.test(h)) - base) / (air ? Math.max(.5, v0 * .3) : v0); if (all > .5) { const top = Math.max(parts[0].loss, .02); for (const p of parts) if (p.loss > .5 * top) p.loss = Math.max(p.loss, .3); }
    } return parts;
  }
  const near = (a, b) => { const d = Math.abs(frac(a - b + .5) - .5); return d < .13; };
  function nameLand(B, o, parts, goal) {
    const g = o.g, top = parts[0] || {}, legs = B.legs.filter(l => l.g !== undefined && gene(B, g, l, 'stride', true) > .05), fr = o.v / B.v0, side = Math.abs(o.vy) > 1.2 * Math.abs(o.vx), back = o.vx > 0 && !side;
    if (B.gills && !B.lungs && !(B.legs.length > 1 && !B.limbs.some(l => l.ring && l.web) && o.belly < .5) && !B.jets.some(j => j.stuff === 'glue' && B.E[j.at[0]].ch === B.root)) return goal === 'sprint' ? 'Flop' : 'Wriggle'; if (back) return 'Back Away'; if (o.belly > .55 && top.wave !== undefined) return top.wave === 'arch' ? (B.has('lung').length && B.spine.length < 8 ? 'Ripple Glide' : 'Inch Along') : B.jets.some(j => j.stuff === 'glue' && B.E[j.at[0]].ch === B.root) ? 'Slime Glide' : B.groups.length && B.spine.length < 14 ? (goal === 'sprint' ? 'Lurch' : 'Wriggle') : side ? 'Sidewind' : 'Slither'; if (o.belly > .5) return top.group === undefined ? 'Wriggle' : partName(B, B.groups[top.group][0]) === 'legs' || /legs/.test(partName(B, B.groups[top.group][0])) ? (goal === 'stealth' ? 'Belly Crawl' : 'Drag') : 'Haul Along';
    if (!B.legs.length && top.group !== undefined) { const l = B.groups[top.group][0]; return l.ring && l.web ? 'Flop' : 'Creep'; }
    if (goal === 'stealth') return legs.length > 4 ? 'Tiptoe' : B.M > 300 ? 'Soft Step' : 'Stalk'; if (top.wave && !legs.length) return top.wave === 'arch' ? 'Inch Along' : 'Slither'; if (side) return legs.length > 4 ? 'Crab Walk' : 'Sidestep Walk'; const m = g[gi.mirror], pairs = near(m, 0), n = B.legs.length;
    if (n <= 2 || legs.length <= 2 && n <= 4) { if (pairs) return n > 2 ? (goal === 'sprint' ? 'Lurch' : 'Shuffle') : o.air > .15 || goal === 'sprint' ? (o.v > 3 ? 'Bound' : 'Hop') : 'Shuffle Hop'; return goal === 'sprint' ? (fr > .5 ? 'Run' : 'Scurry') : o.tilt > .3 && n < 3 ? 'Waddle' : 'Walk'; }
    if (n <= 4) { const ls = B.legs.filter(l => l.g !== undefined), ph = l => l.st * g[gi.lag] + l.lr * m + g[NG + NL * l.g + li.phase], F = ls.filter(l => l.st === Math.min(...ls.map(q => q.st))), H = ls.filter(l => l.st === Math.max(...ls.map(q => q.st))), fl = F.find(l => l.lr) || F[0], hl = H.find(l => l.lr) || H[0], hr = H.find(l => !l.lr) || H[0]; if (goal === 'sprint' || fr > .55) return B.M > 2000 ? 'Run' : pairs ? (near(ph(fl), ph(hl)) ? 'Pronk' : 'Bound') : near(ph(fl), ph(hr)) ? 'Trot' : near(ph(fl), ph(hl)) ? 'Lope' : fr > .7 ? 'Gallop' : 'Canter'; return pairs ? 'Rocking Walk' : near(ph(fl), ph(hr)) && fr > .35 ? 'Jog' : 'Walk'; }
    return goal === 'sprint' ? (B.M > 50 ? 'Stampede' : 'Scuttle') : B.M > 50 ? 'March' : 'Patter';
  }
  function nameWater(B, o, parts, goal) {
    const top = parts[0] || {}, fast = goal === 'dart'; if (top.wave === 'side') return fast ? (B.gills ? 'Dart' : 'Thrash Swim') : B.spine.length > 14 && !B.tail ? 'Eel Swim' : 'Tail Swim'; if (top.wave === 'arch') return fast ? 'Surge' : 'Dolphin Kick'; if (top.group === undefined) return 'Drift';
    const l = B.groups[top.group][0], p = partName(B, l), sync = near(o.g[gi.mirror], 0), wing = l.vane; if (l.ring && p === 'fins') return fast ? 'Fin Dash' : 'Fin Flutter'; if (l.ring) return p === 'tentacles' || l.web ? (fast ? 'Jet Pulse' : 'Pulse Swim') : 'Ring Paddle'; if (wing) return p === 'wings' ? (fast ? (B.M > 30 * B.size ** 3 ? 'Underwater Flight' : 'Wing Surge') : 'Wing Row') : fast ? 'Fin Dash' : sync ? 'Fin Glide' : 'Fin Row'; return sync ? (fast ? 'Frog Kick' : 'Breaststroke') : fast ? 'Paddle Sprint' : 'Dog Paddle';
  }
  // what the organs give for a fight, 1 for an average body. stamina: how much energy it holds for its size, from muscle and stores. recovery: how fast that comes back, from lungs, gills or skin and from the heart
  function vigour(B) {
    const store = sum(B.has('store').map(o => +o.I.body.vol * (o.I.spec.dense ?? .5))), heart = sum(B.has('heart').map(o => o.I.body.vol * o.I.body.eff * (.6 + .4 * ((o.I.spec.press ?? .5) + (o.I.spec.rate ?? .5))))), air = Math.max(B.breath.water, B.breath.land);
    return { stamina: +clamp(1 + 1.1 * (B.muscle / B.M - .33) + .35 * Math.min(.6, store), .7, 1.4).toFixed(2), recovery: +clamp(Math.pow((1 + .3 * Math.log10(Math.max(.1, air) / 5)) * Math.pow(Math.max(.002, heart) / .065, .25), .6), .7, 1.25).toFixed(2) };
  }
  function trait(B) { return { mass: fig(B.M), length: fig(B.size), legs: B.legs.length, gills: B.gills, lungs: B.lungs, muscle: pct(B.muscle / B.M), armour: pct(sum(B.E.map((e, i) => e.hard * B.r[i] * e.L)) / sum(B.E.map((e, i) => B.r[i] * e.L))), weak: weakness(B), made: B.made, ...vigour(B) }; }

  function* learn(text, opt = {}) {
    const seed = hash(text) + (opt.seed || 0) * 7919 | 0, r = random(seed), B = analyse(text), G = goals(B), S = B.size, moves = [], failed = []; let trials = 0; const count = G => { for (const k in G) { const f = G[k].test; G[k].test = g => { trials++; return f(g); }; } }; count(G);
    const W = { analyse: 1, land: 24, water: 20, air: 22, wall: 6, leap: 4, attack: 12, defence: 8, eat: 5, select: 3 }, all = sum(Object.values(W)); let done = 0; const tell = (stage, part, note, extra) => ({ stage, note, trials, done: clamp((done + W[stage] * part) / all, 0, 1), ...extra }), end = stage => { done += W[stage]; };
    yield tell('analyse', 1, `${B.E.length} segments, ${B.dofs.length} moving joints, ${B.limbs.filter(l => l.D.length).length} limbs that move`); end('analyse');
    const film = (o, q) => q.medium === 'land' ? ground(B, o.g, { film: 1 }) : fluid(B, o.g, q.medium, { still: q.still, film: 1, burst: q.burst });
    const pools = {}, found = {};
    function* seek(stage, key, n, from, to, verb) { // one goal: draw on the medium's pool, then refine
      const q = G[key], pk = q.medium + (q.still ? 's' : ''), pool = pools[pk] ||= []; const size = q.still ? 30 : 110; for (let i = pool.length; i < size; i++) { pool.push(q.test(propose(B, r, q.medium))); if (i % 12 === 11) yield tell(stage, lerp(from, to, .35 * i / size), 'Trying random movements'); }
      const it = refine(B, r, q, pool, n); let v, i = 0, seen = -1e9; while (!(v = it.next()).done) { if (i++ % 12 === 11) { const b = v.value; const show = b.s > seen + .15 && opt.live; if (show) seen = b.s; yield tell(stage, lerp(from, to, .35 + .65 * Math.min(1, i / (n + 8))), verb, { best: rate(b.o, key), ...(show ? { clip: gaitClip(B, film(b.o, q)) } : {}) }); } } if (!v.value) return null; pool.push(v.value.o); v.value.key = key; found[key] = v.value; return v.value;
    }
    const rate = (o, key) => o.medium === 'air' ? (o.vz < -.05 * o.v ? `sinks ${fig(-o.vz)} m/s` : `${fig(o.v)} m/s, holding height`) : `${fig(o.v)} m/s`;

    // ---- getting about
    const gait = (w, name, kind) => {
      const q = G[w.key], o = w.key === 'climb' ? w.o : film(w.o, q), parts = w.parts || engineOf(B, w.o, q), wet = o.medium === 'water', air = o.medium === 'air', used = parts.filter(p => p.loss > .12).map(p => p.name), breath = wet ? B.gills : B.lungs || B.breath.land >= .8, spare = o.watts - B.lasting, beats = air && !o.still /* nothing recovers in the air, so even who could keep it up has to land */, lasts = beats ? B.sprintJ / o.watts : o.still || spare <= 0 ? null : B.sprintJ / spare, hold = 25 * Math.pow(B.M, .3) + 2;
      const m = { kind: 'move', name, medium: kind || (o.medium === 'climb' ? 'wall' : o.medium), params: { speed: fig(o.v), land: !wet && !air && o.medium !== 'climb', water: wet, air, climb: o.medium === 'climb', breathes: breath, ...(breath ? {} : { breath: Math.round(hold) }), energy: fig(o.watts / Math.max(o.v, 1e-6)), endurance: lasts === null ? null : fig(lasts), noise: pct(wet ? .15 + .5 * Math.min(1, o.v / S) * .5 : air ? (o.still ? .05 : .5) : .12 + .5 * o.thud + .35 * o.air + .15 * Math.min(1, o.v / B.v0)), ...trace(B, o), stability: pct(wet || air ? .8 - .3 * Math.abs(o.vz) / (o.v + .1) : 1 - 1.1 * o.tilt - .35 * o.help) }, uses: [...new Set(used)].slice(0, 3), clip: gaitClip(B, o), o, w }; if (air) { m.params.sink = o.still && o.vz < 0 ? fig(-o.vz) : 0; if (beats) { m.params.range = fig(lasts * o.v); m.params.rest = fig(B.sprintJ / (B.lasting - B.aero)); } /* rest: seconds on the ground until all of it is back */ } /* beating wings that nearly hold the height are counted as level flight */ return m;
    };
    let best = { land: null, water: null, air: null };
    { // land
      // the easy pace is sought first, because a sprint can grow out of it; they are judged the other way round
      const names = new Set(), beached = o => o.belly > .5 && B.M > 5000, slow = .035 * B.v0, fish = B.gills && !B.lungs && !B.legs.length, plan = fish ? [['sprint', 90, 0, 1, 'Seeing how it copes on land']] : [['walk', 230, 0, .4, 'Looking for economy'], ['sprint', 260, .4, .8, 'Looking for speed'], ['stealth', 110, .8, 1, 'Looking for silence']]; for (const [key, n, a, b, verb] of plan) yield* seek('land', key, n, a, b, verb);
      for (const key of ['sprint', 'walk', 'stealth']) {
        const w = found[key]; if (!w) continue; const o = w.o; if (o.v < slow * (fish ? 2.5 : 1) || o.fell || beached(o)) continue; w.parts = engineOf(B, o, G[key]); if (!(w.parts[0]?.loss > .12)) continue; let name = nameLand(B, o, w.parts, key);
        if (key !== 'sprint' && best.land) { const f = best.land.o; if (key === 'walk' && (o.cot > .85 * f.cot || o.v > .85 * f.v && o.cot > .6 * f.cot)) continue; if (key === 'stealth' && (o.v > .8 * f.v || o.thud + o.air > .7 * (f.thud + f.air))) continue; } else best.land = w; if (names.has(name)) name = { sprint: 'Fast ', walk: 'Easy ', stealth: 'Quiet ' }[key] + name; names.add(name); moves.push(gait(w, name));
      }
      if (!best.land) { const o = found.sprint?.o; failed.push({ skill: 'Walk', why: !o ? (B.legs.length ? 'It cannot keep itself upright on land.' : 'No movement got it anywhere on land.') : beached(o) ? 'It is far too heavy to drag its belly over land.' : o.v < slow * (fish ? 2.5 : 1) || o.fell ? `On land it only shifts ${fig(o.v * 100)} cm a second.` : 'Nothing it can swing or push with carries it along on land.' }); }
    } end('land');
    { // water
      const names = new Set(); for (const [key, n, a, b, verb] of [['cruise', 200, 0, .5, 'Looking for an easy stroke'], ['dart', 200, .5, 1, 'Looking for speed in water']]) yield* seek('water', key, n, a, b, verb);
      for (const key of ['dart', 'cruise']) {
        const w = found[key]; if (!w) continue; const o = w.o; if (o.v < .1 * S / Math.sqrt(1 + S) || o.v < .004) continue; w.parts = engineOf(B, o, G[key]); if (!(w.parts[0]?.loss > .12)) continue; let name = nameWater(B, o, w.parts, key); if (!best.water) best.water = w; else if (o.cot > .8 * best.water.o.cot) continue; if (names.has(name)) name = 'Slow ' + name; names.add(name); moves.push(gait(w, name));
      }
      const j = B.jets.find(j => j.throw >= .5 && B.gills); if (j) { const cav = sum([...B.vol].map((v, i) => v * B.E[i].t.cavity)), v = .5 * (.5 * cav * WATER / B.M) * (2.5 + 5 * j.throw); if (v > (best.water ? best.water.o.v : 0) * .8) moves.push(jetMove(B, v, j)); }
      if (!moves.some(m => m.params.water)) failed.push({ skill: 'Swim', why: B.wet > .03 * B.M * G0 ? 'It is heavier than water and cannot push hard enough to stay up.' : 'Nothing it moves pushes enough water.' });
    } end('water');
    { // air
      const wing = B.groups.some(G => G[0].vane), drop = yield* seek('air', 'fall', 40, 0, .1, 'Dropping it from a height'), glide = yield* seek('air', 'glide', 70, .1, .3, 'Trying to glide'); let fly = null, hover = null, flies = false; const bare = Math.sqrt(2 * B.M * G0 / (AIR * 1.2 * Math.max(sum(B.surf.filter(o => B.core.has(B.E[o.i].ch)).map(o => o.Az)), 1e-9)));
      if (wing) { fly = yield* seek('air', 'fly', 300, .3, .8, 'Flapping as hard as it can'); flies = fly && fly.o.vz > -.06 * fly.o.v; if (flies) { hover = yield* seek('air', 'hover', 110, .8, 1, 'Trying to hang still'); } }
      if (flies) { best.air = fly; const m = gait({ ...fly, parts: [{ name: 'wings', loss: 1 }] }, fly.o.T < .06 && B.M < .01 ? 'Flutter' : 'Fly'); moves.push(m); if (hover && hover.o.vz > -.08 && hover.o.v < .3 * fly.o.v) moves.push(gait({ ...hover, parts: [{ name: 'wings', loss: 1 }] }, 'Hover')); }
      const ratio = glide ? glide.o.v / Math.max(-glide.o.vz, 1e-9) : 0, soft = drop ? -drop.o.vz : 1e9, safe = 2.6, top = 9 * Math.pow(B.M, 1 / 6); /* gliding faster than this means falling with style */ if (glide && ratio > 1.5 && glide.o.v < top && glide.o.vx < 0 && (B.sheets.length || wing)) { const m = gait({ ...glide, parts: [{ name: B.sheets.length ? 'membranes' : wing ? 'wings' : 'flat body', loss: 1 }] }, ratio > 5 ? 'Soar' : 'Glide'); m.params.ratio = fig(ratio); m.params.energy = 0; m.params.needs = 'a height to leave from'; moves.push(m); }
      if (drop && soft < safe && (soft < .75 * bare || soft < 2) && !(glide && soft > .8 * -glide.o.vz && ratio > 1.5)) { const m = gait({ ...drop, parts: [{ name: B.sheets.length ? 'membranes' : 'body', loss: 1 }] }, 'Parachute'); m.params.energy = 0; m.params.needs = 'a height to fall from'; m.params.speed = fig(drop.o.v); moves.push(m); }
      if (!flies) { const o = fly && fly.o; failed.push({ skill: 'Fly', why: !wing ? 'It has no wings.' : !B.groups.some(G => partName(B, G[0]) === 'wings') ? `It has no wings, and nothing else on it holds enough air: it falls at ${fig(-(o || drop.o).vz)} m a second.` : o && o.power > 3 * B.M ? `Beating as hard as it can, it still sinks ${fig(-o.vz)} m a second.` : `Its wings are too small: it comes down at ${fig(-(o || drop.o).vz)} m a second.` }); }
    } end('air');
    { // walls: the feet that hold on at any moment must carry the whole weight, and the muscles must lift it
      const feet = B.cont.filter(c => c.grip > 0), hold = .62 * sum(feet.map(c => c.grip)) / Math.max(1, feet.length) * Math.min(1, feet.length / 4) * Math.min(1.4, .6 + .1 * Math.max(4, B.legs.length)) * B.cling, own = [found.walk?.parts?.[0]?.loss > .12 && found.walk, best.land].find(w => w && !w.o.fell && w.o.v > .02 * B.v0 && Math.abs(w.o.vx) > Math.abs(w.o.vy)), crawls = best.land && own;
      if (feet.length && hold > .42 && crawls) { const o = film(own.o, G.walk), up = Math.min(.6 * o.v, .3 * B.muscle * 160 / (B.M * G0), 1.2 * B.v0 * Math.min(1, hold)), w = { o: { ...o, medium: 'climb', v: up, vx: -up, vy: 0, film: null, T: o.T * Math.max(1, .6 * o.v / up), watts: (1.2 * B.M * G0 * up) / .25 + .5 * o.watts, tilt: .1 / hold, air: 0, belly: 0, thud: .05 }, key: 'climb', parts: own.parts || engineOf(B, own.o, G.walk) }; trials++; moves.push(gait(w, B.M < .2 ? 'Wall Crawl' : 'Climb')); }
      else failed.push({ skill: 'Climb', why: !feet.length ? 'It has nothing to grip a wall with.' : hold <= .42 ? 'Its grip is too weak for its weight.' : 'It does not walk well enough to go up a wall.' });
    } end('wall');
    let leap = null, dodge = null; if (B.legs.length && best.land) {
      leap = jumping(B, 0, o => log(o.d / S + .6 * o.h / S + 1e-6)); dodge = jumping(B, Math.PI / 2, o => log(o.d / S + 1e-6) - log(o.T + o.air) * .7); trials += 22; yield tell('leap', 1, 'Learning to jump and to dodge');
      if (leap && (leap.h > .12 * B.H + .01 * S || leap.d > .35 * S)) moves.push(leapMove(B, leap, 'move', leap.d > 2.5 * S ? 'Great Leap' : leap.d > .8 * S ? 'Leap' : 'Jump')); else failed.push({ skill: 'Jump', why: leap && leap.h > .005 ? `Its legs lift it only ${fig(Math.max(leap.h, 0) * 100)} cm.` : 'Its legs cannot throw its weight off the ground.' });
    } if (best.water && B.gills) { const v = best.water.o.v, h = v * v / 2 / G0; if (h > .35 * S) moves.push(breachMove(B, best.water, G.dart, film, h)); } end('leap');

    // ---- fighting
    const run = { v: Math.max(best.land ? best.land.o.v : 0, B.gills && best.water ? best.water.o.v : 0, .05 * B.v0), medium: best.land && !(B.gills && !B.lungs) ? 'land' : 'water' }, it = strikes(B, r, run); let v, k = 0; while (!(v = it.next()).done) { trials += 8; yield tell('attack', Math.min(.8, ++k / 30), 'Practising: ' + v.value.toLowerCase()); }
    const attacks = v.value.map(o => attackMove(B, o, run)).concat(special(B, r, run, best, found)); moves.push(...pickAttacks(B, attacks)); trials += attacks.length; end('attack'); yield tell('defence', 0, 'Learning to protect itself');
    const def = yield* guards(B, r, run, best, dodge, { tell, film, G, add: k => { trials += k; } }); moves.push(...def); end('defence');
    moves.push(yield* dine(B, random(hash(text) ^ 0x5EA7), { swims: B.gills && !B.lungs || !!best.water && (!best.land || moves.some(m => m.name === 'Flop')), tell, add: k => { trials += k; } })); end('eat'); // its luck is its own, so that learning to eat changes no other move
    const names = new Set(); for (const m of moves) { while (names.has(m.name)) m.name = 'Swift ' + m.name; names.add(m.name); delete m.o; delete m.w; m.id = m.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'); } yield tell('select', 1, `${moves.length} moves kept`);
    return { version: 1, name: B.G.name, body: trait(B), trials, seed: opt.seed || 0, moves, failed };
  }

  const rated = D => Math.round(clamp(11 * Math.log10(1 + D / 1e-4), 1, 100)); // damage from 1 to 100: every ten points or so is ten times the energy
  const still = (B, body) => ({ at: 0, q: blank(B), body: body || {} });
  const where = B => ({ land: !B.gills || B.lungs, water: true, air: false });

  function leapClip(B, p, d, h, opt = {}) { // crouch, push, arc, land. The ground slides past, so the body stays in view
    const n = B.n, Q0 = leapPose(B, p), Q = new Float64Array(3 * n * N1), roots = [], scroll = [], dir = p[4], an = .25 + 1.2 * p[1], R = Math.max(...B.legs.map(l => l.reach)), c = Math.min(.55 * R * p[0], room(B)), e = .8 * R * p[2], up = Math.min(h, 1.3 * B.size), go = (d + .001) / B.size;
    for (let k = 0; k < N1; k++) {
      const t = k / (N1 - 1), x = t < .34 ? t / .34 * 6 : t < .44 ? 6 + (t - .34) / .1 * 4 : t < .8 ? 10 + (t - .44) / .36 * 4 : 14, a = Math.min(K - 1, Math.floor(x)), b = Math.min(K - 1, a + 1), f = x - a, fly = clamp((t - .44) / .36, 0, 1), land = clamp((t - .8) / .2, 0, 1), s = ease(clamp(x / 6, 0, 1)) * (1 - clamp((x - 6) / 4, 0, 1)), g = clamp((x - 6) / 4, 0, 1), sink = Math.sin(Math.PI * land) * Math.min(.3 * R, room(B)), q = Q.subarray(3 * n * k, 3 * n * k + 3 * n); for (let i = 0; i < 3 * n; i++) q[i] = (Q0[3 * n * a + i] * (1 - f) + Q0[3 * n * b + i] * f) * (1 - ease(land));
      const z = land ? -sink : -s * c + g * e * Math.sin(an) * (1 - fly) + 4 * up * fly * (1 - fly), pitch = (opt.roll ? 0 : 1) * (-.35 * g * (1 - fly) * Math.sin(an) + .25 * Math.sin(TAU * fly) * (fly > 0 && fly < 1 ? -1 : 0)), r = place(B, q, { z, pitch, roll: (opt.roll || 0) * .3 * Math.sin(Math.PI * fly) }); 
      if (land) { const { F, P } = B.W; pose(B, q, F, P, r.F, r.P); for (const l of B.legs) { const [hF, hP] = frameOf(F, P, l.host); reach(B, l.lp ||= makePath(B, l.els, false, l.last), q, hF, hP, l.tip, 6); } }
      roots.push(r); scroll.push(+((g * e * Math.cos(an) / B.size + go * fly)).toFixed(3));
    } return clip(B, Q, roots, N1, { seconds: +clamp(.7 + .45 * Math.sqrt(8 * up / G0) + .35 * Math.sqrt(B.size), .8, 2.4).toFixed(2), loop: false, place: 'land', heading: [+(-Math.cos(dir)).toFixed(2), +(-Math.sin(dir)).toFixed(2)], scroll });
  }
  function leapMove(B, l, kind, name) { const E = B.M * G0 * l.h + .5 * B.M * sq(l.e.vx) + .5 * B.M * sq(l.e.vy); return { kind, name, medium: 'land', params: { speed: fig(l.d / Math.max(l.T + l.air, .05)), land: true, water: false, air: false, climb: false, breathes: B.lungs || B.breath.land >= .8, distance: fig(l.d), height: fig(l.h), energy: fig(E / .25 / Math.max(l.d, .01)), perUse: fig(E / .25), endurance: null, repeats: Math.max(1, Math.round(B.sprintJ / (E / .25 + 1e-9))), noise: 45, ...trace(B, { medium: 'land', leap: l.h }), stability: pct(1 - l.tilt * 1.4) }, uses: [partName(B, B.legs.at(-1))], clip: leapClip(B, l.p, l.d, l.h) }; }
  function breachMove(B, w, q, film, h) { const o = film(w.o, q), c = gaitClip(B, o), n = B.n, Q = new Float64Array(3 * n * N1), roots = [], up = Math.min(h, 1.4 * B.size); for (let k = 0; k < N1; k++) { const t = k / (N1 - 1), f = clamp((t - .3) / .6, 0, 1), x = (t * 3 % 1) * K, a = Math.floor(x) % K; for (let i = 0; i < 3 * n; i++) Q[3 * n * k + i] = o.Q[3 * n * a + i] * (1 - .7 * f); roots.push(place(B, Q.subarray(3 * n * k, 3 * n * k + 3 * n), { z: 4 * up * f * (1 - f) - .1 * B.size * Math.sin(Math.PI * clamp(t / .3, 0, 1)), pitch: t < .3 ? -.6 * ease(t / .3) : -.6 + 1.5 * f - .9 * ease(clamp((t - .85) / .15, 0, 1)) })); } const E = .5 * B.M * sq(o.v); return { kind: 'move', name: 'Breach', medium: 'water', params: { speed: fig(o.v), land: false, water: true, air: false, climb: false, breathes: true, distance: fig(2 * o.v * o.v / G0 * .7), height: fig(h), perUse: fig(E / .22), energy: fig(E / .22 / Math.max(1.4 * o.v * o.v / G0, .01)), endurance: fig(B.sprintJ / (E / .22)), noise: 80, loud: trace(B, { medium: 'land', leap: h }).loud, shake: 0, stability: 60 }, uses: ['body'], clip: clip(B, Q, roots, N1, { seconds: 1.8, loop: false, place: 'water', heading: [-1, 0], scroll: Array.from({ length: N1 }, (_, k) => +(k / (N1 - 1) * 1.2).toFixed(3)), arc: 1 }), clipFrom: c.real }; }
  function jetMove(B, v, j) { const p = Array(6 + 2 * B.groups.length).fill(0), pull = [[-1, 0], [1, 0], [0, 1], [0, -1]].map(([a, b]) => { const u = p.slice(); for (let i = 0; i < B.groups.length; i++) { u[6 + 2 * i] = a; u[7 + 2 * i] = b; } B.free = 1; const q = posture(B, u); B.free = 0; pose(B, q, B.W.F, B.W.P); return { q, s: bulk(B, B.W.F, B.W.P) }; }).sort((a, b) => a.s - b.s), shut = pull[0].q, open = pull.at(-1).q.map(v => v * .35), k = act(B, [{ at: 0, q: open }, { at: .3, q: open }, { at: .5, q: shut, snap: 1 }, { at: .8, q: shut }, { at: 1, q: open }], { free: 1 }); return { kind: 'move', name: 'Jet', medium: 'water', params: { speed: fig(v), land: false, water: true, air: false, climb: false, breathes: true, energy: fig(3 * B.M * v), endurance: fig(B.sprintJ / (3 * B.M * v * v)), noise: 40, ...trace(B, { medium: 'water', power: 3 * B.M * v * v }), stability: 70 }, uses: ['mantle', 'siphon'], clip: clip(B, k.Q, k.roots, N1, { seconds: 1.1, loop: true, place: 'water', heading: [-1, 0], flow: +(v * 1.1 / B.size).toFixed(2), fx: { type: 'jet', from: j.at[0], at: .4 } }) }; }

  // ---- attacks
  // how well an attack can find a brain or a heart: a sting or a horn goes deep in one place, a slam lands all over. many: struck with several parts at once, or in a wide sweep
  const FINDS = { poison: .42, pierce: .37, shock: .22, slash: .2, crush: .19, acid: .11, blunt: .08, trap: 0 }, precise = (B, type, many) => pct(FINDS[type] * (many ? .55 : 1) * (.75 + .3 * sight(B) + .15 * B.wit));
  const kindOf = w => w.status && w.status[0] === 'poison' ? 'poison' : w.sharp * w.hard > .35 ? (w.sweep ? 'slash' : 'pierce') : w.squeeze && !w.tip ? 'crush' : 'blunt';
  function sight(B) { const e = B.has('eye'); return e.length ? clamp(Math.max(...e.map(o => o.I.spec.acuity ?? .5)), 0, 1) : B.has('vibro').length || B.has('electro').length || B.has('touch').length ? .4 : .1; }
  // Jaws: how far each has to turn, from the pose the genome gives them, to gape and to close until the two sides touch.
  // Angles are taken downwards from straight ahead. Joints may go a little past their range: this is only seen, not measured.
  function jawsOf(B, w) {
    const { E } = B, J = (w.jaws || []).map(c => { const e = c.els[0], i = e.id, dip = v => { const q = blank(B); q[3 * i] = v; pose(B, q, B.W.F, B.W.P); return Math.atan2(-B.W.F[9 * i + 2], -B.W.F[9 * i]); }, a = dip(0); return { i, a, sign: Math.sign(dip(.1) - a) || 1, range: e.S.flex[1] - e.S.flex[0], L: c.len, tip: c.els.at(-1).id, r: Math.min(E[c.els.at(-1).id].h[2], E[c.els.at(-1).id].w[2]) }; }).sort((x, y) => x.a - y.a);
    const lower = J.at(-1), upper = J.length > 1 ? J[0] : null; if (!lower || lower.range < 5 || upper && lower.a - upper.a < .05) return null; const gap = lower.a - (upper ? upper.a : 0), shut = upper ? .75 * (upper.r + lower.r) / Math.min(upper.L, lower.L) : .06, wide = clamp(gap + .3, .6, 1.15), share = upper && upper.range >= 5 ? .4 : 0;
    const at = g => [[lower, (g - gap) * (1 - share)], ...(share ? [[upper, (gap - g) * share]] : [])].map(([j, v]) => [3 * j.i, v * j.sign]); return { open: at(Math.max(wide, gap)), shut: at(Math.min(shut, gap)), tip: (upper && upper.L > lower.L ? upper : lower).tip };
  }
  const opening = (B, chain, away) => { const out = []; for (const id of chain.slice(0, 1)) for (const d of B.of[id]) if (d.a < 2) { let best = 0, s = 0; for (const v of [d.lo, d.hi]) { const q = blank(B); q[3 * id + d.a] = v; pose(B, q, B.W.F, B.W.P); const i = chain.at(-1), t = [0, 1, 2].map(k => B.W.P[3 * i + k] + B.W.F[9 * i + k] * B.E[i].L), g = len(sub(t, away)); if (g > s) { s = g; best = v; } } out.push([3 * id + d.a, best]); } return out; };
  function attackMove(B, o, run) {
    const { w, T, wind } = o, S = B.size, H = B.H, back = !!w.back, qa = o.qa, qb = o.qb, total = clamp(wind + T * 1.2 + .35, .75, 2), kin = w.limb ? B.limbs.filter(l => l.bud === w.limb.bud && l !== w.limb && l.els.length === w.limb.els.length) : [], busy = new Set(w.limb ? [w.limb.id] : []);
    if (w.limb && w.limb.g === undefined && !w.limb.c.host) busy.clear(); if (w.both || w.all) for (const l of kin) { busy.add(l.id); l.els.forEach((i, k) => { for (let a = 0; a < 3; a++) { qa[3 * i + a] = qa[3 * w.limb.els[k] + a]; qb[3 * i + a] = qb[3 * w.limb.els[k] + a]; } }); }
    const jaw = w.kind === 'bite' ? jawsOf(B, w) : null, painted = w.kind === 'bite' && !jaw && !w.jaws.length, snout = painted && B.E[w.lips].ch.host, open = jaw ? jaw.open : []; if (w.pinch) for (const c of w.pinch) { const oth = w.pinch.find(q => q !== c); if (B.of[c[0]].length) open.push(...opening(B, c, B.E[oth.at(-1)].q)); } const shut = qb.slice(), wide = qa.slice(), mid = qa.map((v, i) => v + (qb[i] - v) * .85), done = blank(B); for (const [i, v] of open) { wide[i] = v; mid[i] = v; } if (jaw) for (const [i, v] of jaw.shut) shut[i] = v;
    const aft = w.kind === 'bite' && !w.limb && !snout && B.E[w.lips].k > 0, lx = (aft ? .4 : -.55) * o.lun * S, /* a mouth among the arms at the far end strikes that way */ yaw = back ? (w.sweep ? 2.3 : 2.9) : 0, key = t => Math.round(t * (N1 - 1)) / (N1 - 1), tq = key(clamp(wind / total, .3, .62)), th = key(clamp(tq + Math.max(T / total, .09), tq + .09, .82)), held = w.kind === 'bite' ? clamp(.2 / total, .1, .2) : .1, up = w.slam && w.kind === 'limb' ? -.22 : w.kick ? -.2 : w.drive ? .12 : 0, low = w.kind === 'bite' || w.drive ? -.06 * H : 0;
    const keys = [still(B), { at: tq, q: wide, body: { x: back ? 0 : -lx * .18, z: low, yaw, pitch: up } }, ...(open.length ? [{ at: th - 1 / (N1 - 1), q: mid, body: { x: lx * .9, z: low, yaw: yaw + (w.sweep && back ? .8 : 0), pitch: w.slam ? .05 : up * .6 }, snap: 1 }] : []), { at: th, q: shut, body: { x: lx, z: low, yaw: yaw + (w.sweep && back ? .9 : 0), pitch: w.slam ? .06 : up * .6 }, snap: 1 }, { at: Math.min(th + held, .92), q: shut, body: { x: lx * .95, z: low, yaw: yaw + (w.sweep && back ? 1 : 0), pitch: up * .4 } }, { at: 1, q: done, body: { yaw: w.sweep && back ? TAU : 0 } }]; if (back && !w.sweep) keys.at(-1).body.yaw = TAU;
    const swims = B.gills && !B.lungs, a = act(B, keys, { busy, free: swims }), see = sight(B), poison = w.status ? w.status[1] : 0, dmg = rated(o.D), quickness = (wind + T) / Math.max(B.t0, .05), use = where(B); 
    return { kind: 'attack', name: w.name, medium: run.medium, params: { damage: dmg, type: kindOf(w), impact: fig(o.D), reach: fig(o.reach), accuracy: pct(.5 + .28 * see + .2 * B.wit - .05 * Math.min(5, quickness * .5) - (back ? .1 : 0) + (w.sweep ? .06 : 0)), precision: precise(B, kindOf(w), w.all || w.sweep), seconds: fig(wind + T), energy: fig(o.cost), stamina: Math.max(1, pct(o.cost / B.sprintJ)), ...use, ...(w.status ? { effect: w.status[0], effectStrength: pct(w.status[1]) } : {}) }, uses: [w.part], part: w.part, clip: clip(B, a.Q, a.roots, N1, { busy, seconds: +total.toFixed(2), real: +(wind + T).toPrecision(3), loop: false, place: swims ? 'water' : 'land', hit: +th.toFixed(3), ...(painted ? { mouth: [+tq.toFixed(3), +(th - 1 / (N1 - 1)).toFixed(3), +(.4 + .45 * w.gape).toFixed(2), w.lips] } : {}), fx: { type: w.status && w.status[0] === 'poison' ? 'poison' : 'hit', ...(jaw || snout || aft ? { from: jaw ? jaw.tip : w.lips, end: 1 } : { from: w.path ? w.path.tip : 0, end: !w.path || w.path.rev ? 0 : 1 }), ...(w.kind === 'bite' ? { bite: 1 } : {}) } }) };
  }
  function special(B, r, run, best, found) {
    const out = [], S = B.size, M = B.M, use = where(B), see = sight(B), root = B.root.els, mk = (name, D, type, o, c) => { out.push({ kind: 'attack', name, medium: run.medium, params: { damage: rated(D), type, impact: fig(D), reach: fig(o.reach), accuracy: pct(o.acc), precision: o.precise ?? precise(B, type, name === 'Quill Ram'), seconds: fig(o.sec), energy: fig(o.cost), stamina: Math.max(1, pct(o.cost / B.sprintJ)), ...use, ...o.use, ...(o.effect ? { effect: o.effect[0], effectStrength: pct(o.effect[1]) } : {}) }, uses: o.uses, part: o.uses[0], clip: c }); };
    const cyc = (w, n, extra) => { const q = { land: 'sprint', water: 'dart' }[w.o.medium], G = goals(B)[q], o = w.o.medium === 'land' ? ground(B, w.o.g, { film: 1 }) : fluid(B, w.o.g, 'water', { film: 1, burst: 1 }), c = gaitClip(B, o); return { ...c, loop: false, repeat: Math.max(2, Math.round(1.3 / c.seconds)), hit: .93, ...extra, dash: 1, G: undefined }; };
    const fast = run.medium === 'land' ? best.land : best.water; if (fast && fast.o.v > .45 * Math.sqrt(G0 * S) * (run.medium === 'water' ? .5 : .6) && M > .02) { const E = .5 * M * sq(fast.o.v) * .45, h = B.root.els[0].hard; mk(run.medium === 'water' ? 'Torpedo Ram' : M > 400 && B.legs.length > 3 ? 'Trample' : 'Charge', E * (.4 + .6 * h), 'blunt', { reach: 2.5 * S, acc: .45 + .3 * see, sec: 2.5 * S / fast.o.v + .3, cost: 1.3 * M * sq(fast.o.v) / .25, uses: ['body'] }, cyc(fast, 3, { fx: { type: 'hit', from: 0, end: 0 } })); }
    // coils
    const sw = root.slice(1).map(e => [e.id, B.of[e.id].find(d => d.a === 1)]).filter(x => x[1]), turn = sum(sw.map(([, d]) => Math.min(d.hi, -d.lo))); if (!B.legs.length && root.length >= 14 && turn > 5) { const q = blank(B), n = sw.length; sw.forEach(([i, d], k) => { q[3 * i + 1] = k < n * .2 ? 0 : d.hi * clamp(6.6 / turn, .1, .95) * (k < n * .3 ? .5 : 1); }); const a = act(B, [still(B), { at: .5, q, body: { x: -.1 * S } }, { at: .85, q, body: { x: -.1 * S } }, { at: 1, q: blank(B) }], { free: 1 }), D = .5 * sum(sw.map(([, d]) => d.tau)) * 1.2; mk('Constrict', D, 'crush', { reach: .3 * S, acc: .5 + .2 * see, sec: .8 + B.t0 * 4, cost: D * 6, uses: ['body'], effect: ['held', .8] }, clip(B, a.Q, a.roots, N1, { seconds: 1.8, loop: false, place: run.medium, hit: .5, fx: { type: 'squeeze', from: sw[n >> 1][0], end: 1 } })); }
    if (best.air) { const o = fluid(B, best.air.o.g, 'air', { film: 1 }), c = gaitClip(B, o), v = 1.6 * o.v, D = .5 * M * v * v * .3; mk('Swoop', D * (B.limbs.some(l => l.leg && l.all.some(i => B.E[i].hard > .5 && pointed(B, i) > .1)) ? 1.6 : 1), 'blunt', { reach: 5 * S, acc: .4 + .4 * see, sec: 4 * S / v + .4, cost: M * v * v / .22 * .6, uses: ['wings'], use: { land: true, water: false, air: true } }, { ...c, loop: false, repeat: Math.max(2, Math.round(1.6 / c.seconds)), hit: .72, swoop: 1, fx: { type: 'hit', from: 0, end: 0 } }); }
    // things that leave the body
    const lunge = (at, fx, sec = 1.2) => { const q = blank(B), a = act(B, [still(B), { at: .4, q, body: { x: .06 * S, pitch: -.1 } }, { at: .5, q, body: { x: -.06 * S, pitch: .05 }, snap: 1 }, { at: .75, q, body: { x: -.04 * S } }, { at: 1, q }], { free: B.gills && !B.lungs }); return clip(B, a.Q, a.roots, N1, { seconds: sec, loop: false, place: run.medium, hit: .5, fx: { ...fx, from: at } }); };
    const seen = new Set(); for (const j of B.jets) { if (seen.has(j.stuff) || /ink|psi|kinesis/.test(j.stuff) || j.throw < .08 && j.stuff !== 'silk') continue; if (j.stuff === 'glue' && B.E[j.at[0]].ch.els.length > 3 && B.E[j.at[0]].ch !== B.root) continue; if (j.stuff === 'venom' && j.throw < .25) continue; seen.add(j.stuff); const far = S * (.6 + 2.6 * j.throw), hurts = { acid: 60, venom: 25, scent: 2, silk: .3, glue: .3 }[j.stuff] ?? 1, D = hurts * j.potency * Math.pow(M, .8) * .5; mk({ acid: 'Acid Breath', venom: 'Venom Spit', silk: 'Silk Snare', glue: 'Glue Shot', scent: 'Stink Cloud' }[j.stuff] || 'Spray', D, j.stuff === 'acid' ? 'acid' : j.stuff === 'venom' ? 'poison' : 'trap', { reach: far, acc: .4 + .35 * see + .1 * B.wit, sec: .5 + B.t0, cost: .05 * B.sprintJ, uses: [j.stuff === 'silk' ? 'spinnerets' : j.stuff + ' glands'], effect: { acid: ['burning', j.potency], venom: ['poison', j.potency], silk: ['stuck', j.potency], glue: ['stuck', j.potency], scent: ['reeling', j.potency] }[j.stuff], use: { water: j.stuff !== 'silk' && j.stuff !== 'glue' } }, lunge(j.at[0], { type: 'spray', stuff: j.stuff, reach: +(far / S).toFixed(2), end: j.at[0] === 0 ? 0 : 1 })); }
    // two that only aliens have. Neither leaves the body as a substance: one is felt in the other's head, the other takes hold of all of it. It gathers strength first, then lets go
    const will = (j, fx, sec, hit, up) => { const q = blank(B), a = act(B, [still(B), { at: .15, q, body: { x: .03 * S, z: -.04 * H0(B), pitch: .04 } }, { at: .32, q, body: { x: .05 * S, z: .01 * H0(B), pitch: -up } }, { at: hit - .06, q, body: { x: .06 * S, z: .01 * H0(B), pitch: -1.2 * up } }, { at: hit, q, body: { x: -.05 * S, z: -.03 * H0(B), pitch: .07 }, snap: 1 }, { at: hit + .16, q, body: { x: -.03 * S, pitch: .03 } }, { at: 1, q }], { free: B.gills && !B.lungs }); return clip(B, a.Q, a.roots, N1, { seconds: sec, loop: false, place: run.medium, hit, fx: { ...fx, from: j.at[0], end: 1, all: j.at.slice(0, 9) } }); };
    const psi = B.jets.find(j => j.stuff === 'psi'); if (psi) mk('Mind Blast', 3.2 * M * psi.potency * (.5 + .8 * B.wit), 'mind', { reach: S * (1.2 + 2.4 * psi.throw), acc: .55 + .3 * B.wit, precise: pct(.08 + .14 * psi.potency), sec: 1 + B.t0, cost: .05 * B.sprintJ, uses: ['psionic gland'], effect: ['confused', psi.potency], use: { water: true } }, will(psi, { type: 'psi', reach: +(1.2 + 2.4 * psi.throw).toFixed(2) }, 2.3, .58, .1));
    const kin = B.jets.find(j => j.stuff === 'kinesis'); if (kin) mk('Telekinetic Slam', 46 * M * kin.potency, 'blunt', { reach: S * (1 + 2 * kin.throw), acc: .5 + .2 * see + .2 * B.wit, precise: 5, sec: 1.6 + B.t0, cost: .028 * B.sprintJ, uses: ['telekinetic gland'], effect: ['winded', kin.potency], use: { water: true } }, will(kin, { type: 'lift', reach: +(1 + 2 * kin.throw).toFixed(2) }, 3.1, .66, .13));
    const z = B.has('zap'); if (z.length) { const pw = sum(z.map(o => (o.I.spec.power ?? .5) * (o.I.body.vol ?? .2) * B.vol[o.e] * 1000)), D = 260 * pw; mk('Electric Shock', D, 'shock', { reach: S * .9, acc: .92, sec: .35, cost: D * 2.5, uses: ['electric organs'], effect: ['stunned', clamp(.3 + .1 * log(1 + D), 0, 1)], use: { water: true } }, lunge(z[z.length >> 1].e, { type: 'zap', reach: .9, end: 1 }, 1)); }
    const q = quills(B); if (q.length >= 8 && B.legs.length > 1) { const a = act(B, [still(B), { at: .4, q: raised(B, q), body: { yaw: 2.9 } }, { at: .58, q: raised(B, q), body: { yaw: 3.1, x: -.35 * S }, snap: 1 }, { at: .72, q: raised(B, q), body: { yaw: 3.2, x: -.3 * S } }, { at: 1, q: blank(B), body: { yaw: TAU } }]), D = .5 * M * sq(.6 * run.v) * 4 + .02 * q.length * Math.pow(M, .7); mk('Quill Ram', D, 'pierce', { reach: .6 * S, acc: .45 + .2 * see, sec: .7 + B.t0 * 2, cost: M * sq(run.v) * 2 + 1e-6, uses: ['quills'], effect: ['bleeding', .5] }, clip(B, a.Q, a.roots, N1, { seconds: 1.5, loop: false, place: 'land', hit: .58, fx: { type: 'hit', from: q[0].els.at(-1).id, end: 1 } })); }
    const lure = B.has('lamp').find(o => { const c = B.E[o.e].ch; return c.host && c.host.ch === B.root && c.host.k === 0 && c.els.length > 2; }); if (lure) for (const m of out) void m; void found; return out;
  }
  const H0 = B => B.H || B.size;
  const quills = B => B.dev.chains.filter(c => c.host && c.els.every(e => e.hard > .6) && c.els.length < 3 && c.len > .07 * B.size && pointed(B, c.els.at(-1).id) > .5 && B.core.has(c.host.ch) && c.host.k > 0);
  function raised(B, Q) { const q = blank(B); for (const c of Q) { const d = B.of[c.els[0].id].find(d => d.a === 0) || B.of[c.els[0].id][0]; if (!d) continue; const out = c.els[0].F[2] >= 0 ? -1 : 1; q[3 * d.e + d.a] = d.a === 0 ? (out < 0 ? d.lo : d.hi) : 0; } return q; }
  function pickAttacks(B, A) { // the strongest first, no more than two from one part, nothing feeble unless it does something besides damage
    const val = m => m.params.damage + (m.params.effect ? 9 : 0) + 6 * Math.min(1.5, m.params.reach / B.size) + .12 * m.params.accuracy; A = A.filter(m => m.params.reach > .01 * B.size && isFinite(m.params.damage)).sort((a, b) => val(b) - val(a)); if (!A.length) return []; const top = Math.max(...A.map(m => m.params.damage)), by = {}, names = new Set(), out = [];
    for (const m of A) { if (out.length >= 7 || names.has(m.name) || (by[m.part] || 0) >= 2) continue; if (out.length && m.params.damage < .42 * top && !m.params.effect) continue; names.add(m.name); by[m.part] = (by[m.part] || 0) + 1; delete m.part; if (m.clip.fx) m.clip.fx.power = m.params.damage / 100; out.push(m); } return out; // the picture of a hit follows its damage
  }

  // ---- eating: bringing a mouth and a piece of food together. The food lies on the ground in front of it, or floats ahead of a swimmer
  // It tries every way its body offers: the mouth goes down to the food, an arm, a trunk or a tongue brings it, it sucks it up, lunges at it, or settles over it. The way that gets closest with the least trouble is kept
  const BITE = 40; // moments in the clip: chewing is too quick for 24
  const digests = B => { const g = B.has('gut').map(o => o.I.spec), top = k => Math.max(0, ...g.map(s => s[k] || 0)); return { sugar: top('sugar'), plant: top('plant'), flesh: top('flesh') }; };
  const inner = (F, i, v) => [0, 3, 6].map(k => F[9 * i + k] * v[0] + F[9 * i + k + 1] * v[1] + F[9 * i + k + 2] * v[2]), outer = (F, i, v) => [0, 1, 2].map(k => F[9 * i + k] * v[0] + F[9 * i + 3 + k] * v[1] + F[9 * i + 6 + k] * v[2]); // into the frame of a segment, and out of it
  function mouthOf(B, w) { // where its lips are, and which part carries them
    const { E, F0, P0 } = B, o = B.has('mouth').find(o => o.e === w.lips), e = E[w.lips], x = clamp(o.I.site?.along ?? 0, 0, 1), a = (o.I.site?.around ?? 180) / DEG, front = B.root.els[0] === e && x < .3, wide = Math.min(Gn.stat(e.w, front ? .3 : x), Gn.stat(e.h, front ? .3 : x)), tip = front ? 0 : x, down = tip > .02 && tip < .98 ? 1 : .35, at = add(add(e.p, e.F.slice(0, 3), tip * e.L), add(e.F.slice(6, 9).map(v => v * Math.cos(a)), e.F.slice(3, 6), Math.sin(a)), down * wide), seg = w.limb || B.root.els.includes(e) ? e.id : 0;
    const neck = !w.path && !w.limb && e.ch.host && e.k ? e.ch : null, path = w.path ? makePath(B, w.path.ids, w.path.rev, w.path.tip, w.path.x) : neck ? makePath(B, neck.els.slice(0, e.k + 1).map(e => e.id), false, e.id) : null, by = path ? path.tip : seg; return { w, at, by, off: inner(F0, by, sub(at, P0.slice(3 * by, 3 * by + 3))), path, from: path ? (neck ? neck.host.id ?? neck.host : w.path.rev ? B.anchor : w.limb.host) : 0, r: clamp(wide * (.35 + .5 * w.gape), Math.min(.02 * B.size, 1.1 * Math.max(...B.root.els.map(e => B.r[e.id]))) /* long and thin: no more than it is thick */, .042 * B.size), out: unit(sub(at, add(e.p, e.F.slice(0, 3), .5 * e.L))) };
  }
  function bring(B, T, from, off, goal, q) { // turns the joints of path T until the point off on its last part is at goal. The body has been posed before (B.W)
    const { F, P } = B.W, hF = F.slice(9 * from, 9 * from + 9), hP = P.slice(3 * from, 3 * from + 3), l = 9 * T.ids.length; let to = goal; for (let k = 0; k < 4; k++) { reach(B, T, q, hF, hP, to, 5); const lack = outer(T.F.slice(l, l + 9), 0, [off[0] - T.x, off[1], off[2]]); to = sub(goal, lack); }
  }
  const laid = (B, q, body) => { settled(B, q, body); body.z += B.gz - lowest(B.E, B.W.F, B.W.P); }; // lets a body down until it lies on the ground
  const settled = (B, q, body) => { const r = place(B, q, body); pose(B, q, B.W.F, B.W.P, r.F, r.P); }, spotOf = (B, i, off) => add([...B.W.P.slice(3 * i, 3 * i + 3)], outer(B.W.F, i, off));
  function strain(B, afloat) { // how badly a posture fits the ground: heavy parts below it, and legs that no longer reach their feet
    if (afloat) return 0; const { F, P } = B.W, low = lowest(bearers(B).heavy, F, P), far = B.legs.reduce((s, l) => { const i = l.els[0], d = Math.hypot(P[3 * i] - l.tip[0], P[3 * i + 1] - l.tip[1], P[3 * i + 2] - l.tip[2]); return s + Math.max(0, d / l.reach - 1.02); }, 0) / Math.max(1, B.legs.length); return 7 * Math.max(0, B.gz - .02 * B.size - low) / B.size + 2 * far;
  }
  // p: forward, down, nose down, where the food lies, and how high the mouth stays. Each way gives { s: how good, miss, down: pose at the food, home: pose in which it is eaten, food, by, end: the part that carries it }
  const lean = (B, p, afloat) => ({ x: -.1 * B.size * p[0], z: B.legs.length && !afloat ? -.95 * Math.min(room(B), .7 * Math.min(...B.legs.map(l => l.reach))) * p[1] : 0, pitch: B.legs.length ? (B.legs.length < 3 ? 1.1 : .65) * p[2] : afloat ? 0 : .7 * p[2] }), idle = p => .55 * p[2] * p[2] + .7 * p[1] * p[1] + .1 * p[0];
  function stoop(B, m, p) { // the mouth goes to the food
    const S = B.size, q = blank(B), body = lean(B, p), toes = Math.min(1e9, ...B.legs.map(l => l.tip[0])), x = m.at[0] + S * (B.legs.length ? .3 - .45 * p[3] : .02 - .14 * p[3]), food = [x, m.at[1], B.gz + m.r], put = B.legs.length ? settled : laid; put(B, q, body); if (m.path) { bring(B, m.path, m.from, m.off, food, q); put(B, q, body); }
    const miss = len(sub(spotOf(B, m.by, m.off), food)); return { s: -9 * miss / S - strain(B) - idle(p) - 2 * Math.max(0, x + m.r - toes) / S, miss, down: { q, body }, home: null, food };
  }
  function prone(B, m, p) { // it lets itself fall on its belly, legs behind it, and gets up again
    const S = B.size, q = blank(B), body = { x: -.15 * S * p[0], z: 0, pitch: .9 + 1.2 * p[2] }; for (let k = 0; k < 2; k++) { laid(B, q, body); if (m.path) { const at = spotOf(B, m.by, m.off); bring(B, m.path, m.from, m.off, [at[0], m.at[1], B.gz + m.r], q); } } laid(B, q, body);
    const at = spotOf(B, m.by, m.off), miss = Math.abs(at[2] - B.gz - m.r), legs = B.legs.reduce((s, l) => s + Math.max(0, B.W.P[3 * l.last] - at[0] < 0 ? 1 : 0), 0); return { s: -1.6 - 9 * miss / S - .5 * p[0] - legs, miss, down: { q, body }, home: null, food: [at[0], m.at[1], B.gz + m.r], prone: true };
  }
  function hand(B, m, w, p, swims) { // an arm, a trunk or a tongue takes it, and brings it to the mouth unless it is a straw
    const S = B.size, afloat = swims && !B.legs.length, l = w.limb, T = w.T ||= makePath(B, l.els, false, l.last), all = w.all, straw = w.part === 'proboscis', q = blank(B), body = lean(B, p, afloat), end = [B.E[l.last].L, 0, 0], side = all || !l.side ? 0 : l.side * .6 * m.r; let food = all ? add(m.at, m.out, S * (.08 + .3 * p[3])) : [Math.min(l.base[0], m.at[0]) - l.reach * (.1 + .8 * p[3]), m.at[1], 0]; food[2] = afloat ? (all ? food[2] : m.at[2] - .2 * S * p[4]) : B.gz + m.r;
    settled(B, q, body); bring(B, T, l.host, end, add(food, [0, side, 0]), q); settled(B, q, body); const miss = len(sub(spotOf(B, l.last, end), food)); let s = -9 * Math.max(0, miss - m.r) / S - strain(B, afloat) - idle(p); if (straw) return { s, miss, down: { q, body }, food };
    const Q = blank(B), up = { x: 0, z: .4 * body.z, pitch: .3 * body.pitch }; settled(B, Q, up); if (w.part === 'tongue') return { s, miss, down: { q, body }, home: { q: Q, body: up }, food }; const lips = spotOf(B, m.by, m.off); bring(B, T, l.host, end, add(lips, [-.3 * m.r, side, 0]), Q); settled(B, Q, up); const lack = len(sub(spotOf(B, l.last, end), spotOf(B, m.by, m.off))); s -= 7 * Math.max(0, lack - m.r) / S; return { s, miss: Math.max(miss, lack), down: { q, body }, home: { q: Q, body: up }, food };
  }
  const PICK = { trunk: 'Trunk to Mouth', tongue: 'Tongue Pick', proboscis: 'Sip', claws: 'Claws to Mouth', tentacles: 'Gather In', necks: 'Gather In' };
  function* dine(B, r, ctx) {
    const S = B.size, W = arsenal(B), D = digests(B), swims = ctx.swims, fed = i => B.has('mouth').some(o => o.e === i), meat = D.flesh > Math.max(D.plant, D.sugar), bites = W.filter(w => w.kind === 'bite' && w.gape !== undefined), mouths = bites.map(w => mouthOf(B, w)), m0 = mouths[0], tried = [];
    const seek = (name, make, bonus, w, m) => { let best = null; for (let i = 0; i < (best && best.miss > .02 * S ? 150 : 60); i++) { const p = Array.from({ length: 5 }, () => r()); if (best && i > 22) for (let j = 0; j < 5; j++) p[j] = r() < .4 ? best.p[j] : clamp(best.p[j] + normal(r) * .15, 0, 1); const o = make(p); if (isFinite(o.s) && (!best || o.s > best.s)) best = { ...o, p }; } ctx.add(60); if (best) tried.push({ ...best, s: best.s + bonus, way: name, w, m }); };
    for (const m of mouths) if (!swims || B.legs.length) { if (!m.path && !B.legs.length) continue; seek('stoop', p => stoop(B, m, p), 0, m.w, m); if (B.legs.length && B.legs.length < 3 && tried[tried.length - 1].miss > .04 * S) seek('stoop', p => prone(B, m, p), 0, m.w, m); yield ctx.tell('eat', .3, 'Trying to get its mouth to the food'); }
    if (m0) for (const w of W) { const ring = w.all && w.limb.ring, arm = w.kind === 'limb' && !w.limb.leg && !/wings|fins|spines|feelers|bell|canopy/.test(w.part); if (w.kind !== 'lash' && !arm || w.limb.D.length < 2 || w.limb.all.some(fed)) continue; if (w.all && !ring) w.all = null; seek('hand', p => hand(B, m0, w, p, swims), w.kind === 'lash' ? 1.2 : ring ? .9 : w.pinch || w.name === 'Ambush Snatch' ? .7 : 0, w, m0); yield ctx.tell('eat', .6, 'Trying to bring the food to its mouth'); }
    if (m0 && swims && !B.legs.length && m0.out[0] < .3) tried.push({ s: 0, miss: 0, way: 'lunge', w: m0.w, m: m0, food: add(m0.at, [-.34 * S, 0, 0]), down: { q: blank(B), body: { x: -.34 * S } } });
    const fat = Math.max(...B.root.els.map(e => B.r[e.id])), under = m0 ? m0.at : [B.com[0], 0, B.gz], rm = m0 ? m0.r : clamp(.4 * fat, .02 * S, .05 * S); const free = swims && !B.legs.length, floor = B.gz + rm, dive = clamp(floor - under[2], free ? -S : B.legs.length ? -.8 * room(B) : 0, 0), lack = Math.max(0, under[2] + dive - floor);
    tried.push({ s: m0 ? -.75 - 9 * lack / S : -3, miss: lack, way: m0 ? 'settle' : 'soak', w: m0 && m0.w, m: m0, food: [under[0] - .3 * S, under[1], floor], down: { q: blank(B), body: { x: -.3 * S, z: dive } } });
    const o = tried.reduce((a, b) => b.s > a.s ? b : a); yield ctx.tell('eat', .9, 'Learning to swallow'); return mealMove(B, o, D, { swims, meat, r: o.way === 'hand' && o.w.all ? Math.max(rm, .026 * S) : rm });
  }
  function mealMove(B, o, D, { swims, meat, r }) {
    const S = B.size, { E } = B, { w, m, way } = o, bite = w && (m ? m.w : null), jaw = bite ? jawsOf(B, bite) : null, painted = bite && !jaw && !bite.jaws.length, key = t => Math.round(t * (BITE - 1)) / (BITE - 1), tooth = bite ? bite.sharp : 0, grub = B.legs.length || swims ? 0 : 1, keys = [still(B)], mouth = [], eaten = [], gape = bite ? bite.gape : 0, rest = still(B);
    const lift = { q: o.down.q.map(v => -.22 * v), body: { z: 0, pitch: -.3 * (o.down.body.pitch || 0) } }, mix = (a, b, t, more = {}) => { const body = {}; for (const c of ['x', 'y', 'z', 'pitch', 'yaw', 'roll']) body[c] = (a.body[c] || 0) * (1 - t) + (b.body[c] || 0) * t + (more[c] || 0); return { q: a.q.map((v, i) => v + (b.q[i] - v) * t), body }; }, down = (t = 1, more) => mix(rest, o.down, t, more), home = (t = 1, more) => mix(rest, o.home || o.down, t, more);
    // one moment: a pose, how far the mouth is open, and whether it gets there with a jerk
    const at = (t, p, open, snap) => { const q = p.q.slice(); if (jaw) for (let i = 0; i < jaw.open.length; i++) { const [k, v] = jaw.shut[i]; q[k] = v + (jaw.open[i][1] - v) * open; } keys.push({ at: key(t), q, body: p.body, snap }); if (painted) mouth.push([key(t), +(open * (.35 + .5 * gape)).toFixed(2)]); return key(t); };
    let name, grab, gone, waves = 1, from = .7, to = .94, carry = null; const chew = (t, p, n, step = .045) => { for (let i = 0; i < n; i++) { at(t + 2 * i * step, p(i), .38, 0); at(t + (2 * i + 1) * step, p(i + .5), .04, 0); } return t + (2 * n - 1) * step; };
    if (way === 'lunge') { const sift = !tooth && B.M > 500; name = sift ? 'Filter Feed' : tooth > .3 || jaw ? 'Snap Up' : 'Gulp Down'; at(.16, mix(rest, o.down, -.12), .25); at(sift ? .3 : .36, down(sift ? .4 : .85), 1); grab = at(.46, down(1), 1, !sift); gone = at(.52, down(1.02), 0, 1); eaten.push(gone); at(.66, down(.7), .25); at(.72, down(.55), 0); from = .54; to = .9; }
    else if (way === 'settle' || way === 'soak') { name = way === 'soak' ? 'Soak Up' : 'Settle On It'; const high = { x: 0, z: grub || swims ? .04 * S : 0 }; at(.2, down(.6, high), .2); grab = at(.32, down(1), .8); for (let i = 0; i < 4; i++) { at(.4 + .1 * i, down(1, { z: .02 * S }), .2); at(.45 + .1 * i, down(1), .7); } gone = .3; eaten.push(gone); /* it lies underneath */ waves = 3; from = .36; to = .62; at(.84, down(.8), 0); carry = 'stay'; }
    else if (way === 'hand' && w.part === 'proboscis') { name = PICK.proboscis; at(.2, down(.9), 0); grab = at(.28, down(1), 0); for (let i = 0; i < 4; i++) at(.38 + .12 * i, down(i % 2 ? 1 : .97), 0); gone = .78; waves = 4; from = .34; to = .52; carry = 'melt'; }
    else if (way === 'hand') {
      const quick = w.part === 'tongue'; name = PICK[w.part] || (/tentacles|necks/.test(w.part) ? 'Gather In' : 'Hand to Mouth'); if (quick) { at(.14, mix(rest, o.home, 1), .2); at(.24, mix(rest, o.home, 1), .8); grab = at(.3, down(1), 1, 1); at(.4, mix(rest, o.home, 1), .9, 1); gone = at(.46, mix(rest, o.home, .8), 0); eaten.push(gone); chew(.52, () => mix(rest, o.home, .5), 2); from = .62; to = .9; }
      else { at(.16, down(.85), 0); grab = at(.26, down(1), 0); at(.42, home(1), .8); eaten.push(at(.48, home(1), .1)); at(.54, home(1, { pitch: .02 }), .6); eaten.push(at(.59, home(1), .05)); at(.64, home(1, { pitch: .02 }), .5); gone = at(.69, home(1), 0); eaten.push(gone); from = .7; to = .94; at(.8, home(.4), .1); }
    }
    else if (bite.part === 'beak' || bite.part === 'spike') { name = 'Peck Up'; let t = .1; for (let i = 0; i < 3; i++) { at(t, down(.7), .5); at(t + .07, down(1), .7, 1); eaten.push(at(t + .1, down(1), .05)); t += .16; } grab = eaten[0]; gone = eaten[2]; at(.62, lift, .3); at(.7, mix(rest, lift, 1.2), .05); from = .6; to = .86; carry = 'stay'; }
    else if (grub && !jaw && B.M < 1) { name = tooth > .5 ? 'Rasp' : 'Suck In'; at(.12, lift, .1); at(.24, down(.9), .9); grab = at(.3, down(1), 1); for (let i = 0; i < 4; i++) { at(.37 + .11 * i, down(1, { x: .015 * S }), .35); at(.425 + .11 * i, down(1, { x: -.02 * S }), .9); } at(.8, down(.85), 0); gone = .76; waves = 4; from = .36; to = .58; carry = 'melt'; }
    else if (gape >= .75 && meat && !B.legs.length) { name = 'Swallow Whole'; at(.16, mix(rest, lift, .6), .2); at(.28, down(.8), .8); at(.38, down(1), 1); grab = at(.46, down(1, { x: -.03 * S }), 1); gone = at(.54, down(.95, { x: -.05 * S }), 0); eaten.push(gone); at(.66, mix(rest, lift, .7), .1); from = .5; to = .97; }
    else if (meat) { name = tooth > .3 ? 'Tear Off' : 'Gobble'; at(.12, down(.6), .5); at(.19, down(1), 1); grab = at(.24, down(1), .12, 1); at(.31, down(.85, { x: .03 * S, yaw: .1, roll: .06 }), .1); at(.38, down(.85, { x: .04 * S, yaw: -.1, roll: -.06 }), .1); at(.45, down(.4), .1); const t = chew(.5, () => down(.38), 3); eaten.push(key(.5 + .045), key(.5 + .045 * 3), key(t)); gone = key(t); at(.82, mix(rest, lift, .6), 0); from = .72; to = .95; }
    else { name = B.M < .1 ? 'Nibble' : B.legs.length && D.plant >= D.sugar ? 'Graze' : 'Munch'; at(.12, down(.8), .3); at(.18, down(1), .8); eaten.push(at(.24, down(1), .05)); grab = eaten[0]; at(.32, down(.9, { yaw: .05 }), .1); at(.38, down(1), .7); eaten.push(at(.43, down(1), .05)); at(.5, down(.9, { yaw: -.05 }), .1); at(.56, down(1), .7); eaten.push(at(.61, down(1), .05)); gone = eaten[2]; chew(.66, i => down(.62, { yaw: i % 1 ? .02 : -.02 }), 3); from = .76; to = .96; carry = 'stay'; }
    keys.push({ at: 1, q: blank(B), body: {} }); const busy = new Set(); if (way === 'hand') { const kin = w.limb.c.host ? B.limbs.filter(l => w.all ? l.bud === w.limb.bud && l.els.length === w.limb.els.length : l === w.limb || l.bud === w.limb.bud && l.host === w.limb.host && l.side === -w.limb.side && w.limb.side && l.els.length === w.limb.els.length) : []; for (const l of kin) { busy.add(l.id); if (l !== w.limb) for (const k of keys) l.els.forEach((i, j) => { for (let a = 0; a < 3; a++) k.q[3 * i + a] = k.q[3 * w.limb.els[j] + a]; }); } }
    const a = act(B, keys, { busy, free: swims || !B.legs.length || o.prone, n: BITE }), total = clamp(3 * Math.pow(B.M, .06), 1.8, 4.6), guts = B.has('gut').map(g => g.e).filter(i => B.root.els.some(e => e.id === i)), last = guts.length ? E[Math.min(...guts)].k + 1 : B.root.els.length - 1, tube = [...(bite && bite.limb ? [...bite.limb.els].reverse() : []), ...B.root.els.filter(e => bite && bite.limb ? e.k >= E[bite.limb.host].k && e.k <= Math.max(last, E[bite.limb.host].k + 1) : e.k <= Math.max(last, 1)).map(e => e.id)];
    const hold = way === 'hand' && w.part !== 'tongue' ? { from: w.limb.last, end: 1 } : way === 'hand' ? { from: w.limb.last, end: 1 } : jaw ? { from: jaw.tip, end: 1 } : bite && m.by !== bite.lips ? { from: bite.lips, end: 1 } : bite ? { from: m.by, end: m.off[0] > .5 * E[m.by].L ? 1 : 0 } : { from: 0, end: .5 }; const spot = o.food.slice(); if (way === 'lunge' || way === 'stoop') { const q = o.down.q.slice(); if (jaw) for (const [k, v] of way === 'lunge' ? jaw.open : jaw.shut) q[k] = v; settled(B, q, o.down.body); const at = spotOf(B, hold.from, [hold.end * E[hold.from].L, 0, 0]); spot[0] = at[0]; spot[1] = at[1]; if (way === 'lunge') spot[2] = at[2]; }
    const belly = sum(B.has('store').map(s => B.vol[s.e] * E[s.e].t.cavity * (s.I.body.vol ?? .05))) * 1000, kind = meat ? (way === 'lunge' ? 'shoal' : 'meat') : D.sugar >= D.plant ? 'berry' : 'leaf', use = { ...where(B), land: !swims && where(B).land }, seconds = +total.toFixed(2);
    return { kind: 'eat', name, medium: swims ? 'water' : 'land', params: { bite: fig(4 / 3 * Math.PI * r ** 3 * 1000), seconds, belly: fig(belly), sugar: pct(D.sugar), plant: pct(D.plant), flesh: pct(D.flesh), ...use }, uses: [way === 'hand' ? w.part : bite ? bite.part : 'skin'], clip: clip(B, a.Q, a.roots, BITE, { busy, seconds, real: seconds, loop: false, place: swims ? 'water' : 'land', hit: grab, ...(painted ? { mouths: [[0, 0], ...mouth, [1, 0]], lips: bite.lips } : {}), ...(way === 'hand' && w.part === 'tongue' ? { reel: { ids: w.limb.all, at: [[0, 1], [.1, .06], [.22, .06], [grab, 1], [.4, .06], [.87, .06], [.98, 1], [1, 1]] } } : {}), gulp: { ids: tube, from: key(from), to: key(to), waves, size: +clamp(.1 + .22 * gape + (name === 'Swallow Whole' ? .12 : 0) + (grub ? .08 : 0), .1, .5).toFixed(2) }, fx: { type: 'food', kind, at: spot.map(v => +v.toPrecision(4)), r: +r.toPrecision(3), grab, gone: key(gone), eaten: carry === 'melt' ? null : eaten, stay: carry ? 1 : 0, ...hold } }) };
  }

  // ---- defences
  function* guards(B, r, run, best, dodge, ctx) {
    const out = [], S = B.size, { F, P } = B.W, swims = B.gills && !B.lungs, base = shelter(B, B.F0, B.P0), fat0 = bulk(B, B.F0, B.P0), use = where(B), med = swims ? 'water' : 'land', reserve = B.sprintJ;
    const mk = (name, p, c, uses) => { if (c.hold && !c.fx) c.fx = { type: p.intimidate ? 'scare' : 'guard', from: 0, end: 0, at: .2 }; out.push({ kind: 'defence', name, medium: med, params: { block: 0, evade: 0, ...p, stamina: Math.max(1, Math.round(p.stamina)), ...use, ...p.use, use: undefined }, uses, clip: c }); }; const holdClip = (q, body, o = {}) => { const a = act(B, [still(B), { at: .28, q, body }, { at: .78, q, body }, { at: 1, q: blank(B) }], { free: o.free || swims }); return clip(B, a.Q, a.roots, N1, { seconds: 2, loop: false, place: med, hold: 1, ...o.clip }); };
    // poses that hide what matters
    const m = 6 + 2 * B.groups.length, judge = (mask) => p => { const u = p.map((v, i) => mask(i) ? v : 0), q = posture(B, u); pose(B, q, F, P); const s = shelter(B, F, P); return { s: s - .02 * Math.hypot(...u), cover: s, q, u }; }, spineF = sum(B.root.els.flatMap(e => B.of[e.id].filter(d => d.a < 2).map(d => (d.hi - d.lo) / 2))) / (B.root.els.length > 1 ? 2 : 1);
    const hardBack = sum(B.root.els.map(e => e.hard * e.L)) / sum(B.root.els.map(e => e.L));
    const run1 = function* (mask, n, seeds, at) { const it = pondering(B, r, judge(mask), n, seeds); let v; while (!(v = it.next()).done) yield ctx.tell('defence', at, 'Finding a pose that protects it'); ctx.add(n); return v.value; };
    if (spineF > 1.6 && (!B.legs.length || hardBack > .4 || B.M < 40 && B.root.els.length > 9 && B.legs[0].reach < .35 * S)) { const w = yield* run1(B.legs.length ? i => i < 4 : i => i === 1 || i === 3, 46, B.legs.length ? [[1, 0, 0, 1], [-1, 0, 0, -1], [0, 1, 0, 0], [0, -1, 0, 0], [.6, 0, .4, 1]] : [[0, 1, 0, 0], [0, -1, 0, 0], [0, .7, 0, 0], [0, -.7, 0, 0]], .1) /* without legs it can only coil flat on the ground */; if (w && w.cover > base + .04) { const side = Math.abs(w.u[1]) > Math.abs(w.u[0]); mk(side ? 'Coil Up' : 'Curl Up', { block: pct(.15 + w.cover), seconds: fig(.3 + 2 * B.t0), stamina: 2 }, holdClip(w.q, { z: side || !B.legs.length ? 0 : -.35 * (B.com[2] - B.gz) }, { free: true }), ['back']); } }
    const shell = B.dev.chains.find(c => c.host && c.host.ch === B.root && c.els.every(e => e.hard > .7) && c.els.length > 4 && c.len > .3 * S && B.r[c.els[0].id] > .02 * S);
    { const w = yield* run1(i => i === 2 || i === 3 || i > 5, 46, [[0, 0, 1, 0], [0, 0, -1, 0], [0, 0, 1, 1]], .4), arm = B.groups.map((G, j) => ({ G, j, a: w ? Math.hypot(w.u[6 + 2 * j], w.u[7 + 2 * j]) : 0 })).filter(x => !x.G[0].leg).sort((a, b) => b.a * b.G[0].reach - a.a * a.G[0].reach)[0]; if (shell) mk('Withdraw into Shell', { block: 88, seconds: fig(.6 + 4 * B.t0), stamina: 1 }, holdClip(posture(B, [0, 0, .6, .6]), {}, { clip: { tuck: shell.els[0].id } }), ['shell']); else if (w && w.cover > base + .025) { const p = arm && arm.a > .3 ? partName(B, arm.G[0]) : null; mk(p === 'wings' ? 'Wing Shield' : p === 'claws' ? 'Claw Guard' : p === 'arms' || p === 'tentacles' ? 'Arm Guard' : p === 'fins' ? 'Fin Tuck' : 'Tuck In', { block: pct(.12 + w.cover + .2 * hardBack), seconds: fig(.2 + 1.5 * B.t0), stamina: 1 }, holdClip(w.q, { z: B.legs.length && !swims ? -.2 * (B.com[2] - B.gz) : 0 }), [p || 'neck']); } }
    if (B.legs.length > 1 && !swims) mk(hardBack > .55 ? 'Hunker Under Armour' : 'Hunker Down', { block: pct(.1 + base + .35 * hardBack + (B.legs.length > 3 ? .06 : 0)), seconds: fig(.2 + B.t0), stamina: 1, stability: 95 }, holdClip(posture(B, [0, 0, .25, 0]), { z: -.5 * (Math.min(...B.legs.map(l => l.base[2])) - B.gz) }), [partName(B, B.legs[0])]);
    // looking big
    yield ctx.tell('defence', .55, 'Trying to look big'); {
      const q = blank(B), flaps = B.limbs.filter(l => l.D.length && (!l.leg || l.vane)), moved = new Map(), fan = B.dev.chains.filter(c => c.host && c.host.ch === B.root && c.host.k === B.root.els.length - 1 && c.len > .25 * S && !c.els.some(e => e.hard > .3)), seen = new Set(); let now = fat0; const size = () => { pose(B, q, F, P); return bulk(B, F, P); };
      const sets = [...new Map(flaps.map(l => [l.bud, B.limbs.filter(x => x.bud === l.bud)])).values()]; if (fan.length > 4) sets.push(fan.map(c => ({ els: c.els.map(e => e.id), D: c.els.flatMap(e => B.of[e.id]), bud: 'fan', fan: 1, reach: c.len })));
      for (const G of sets) for (const a of [0, 1]) { let pick = null, top = now * 1.012; for (const v of [-1, -.6, .6, 1]) { const old = []; for (const l of G) for (const d of l.D) if (d.a === a) { const i = 3 * d.e + a; old.push([i, q[i]]); q[i] = (v > 0 ? v * d.hi : -v * d.lo) * (B.E[d.e].k ? .7 : 1); } const s = size(); ctx.add(1); if (s > top) { top = s; pick = v; } for (const [i, x] of old) q[i] = x; } if (pick !== null) { for (const l of G) for (const d of l.D) if (d.a === a) q[3 * d.e + a] = (pick > 0 ? pick * d.hi : -pick * d.lo) * (B.E[d.e].k ? .7 : 1); moved.set(G, (moved.get(G) || 0) + top - now); now = top; seen.add(G); } }
      const rear = B.legs.length > 1 && !swims && Math.max(...B.legs.map(l => l.base[0])) > B.com[0] - .05 * S ? -.42 * clamp(1.4 - .12 * log(1 + B.M), .3, 1) : 0, big = [...moved].sort((a, b) => b[1] - a[1])[0], gain = now / fat0 - 1 + (rear ? .14 : 0), G = big && big[0][0], pn = G ? G.fan ? 'tail' : B.E[G.els[0]].hard < .5 && (G.web || B.sheets.some(o => o.a0[0] === G.els[0])) && G.base && G.base[0] < B.com[0] && G.reach < .12 * S ? 'hood' : partName(B, G) : null;
      if (gain > .12) mk(big && big[1] > .05 * fat0 ? { tail: 'Fan Tail', hood: 'Flare Hood', wings: 'Spread Wings', fins: 'Flare Fins', claws: 'Raise Claws', arms: 'Raise Arms', tentacles: 'Spread Arms' }[pn] || 'Loom' : 'Rear Up', { block: 5, evade: 0, intimidate: pct(.25 + .55 * Math.min(1, gain) + .08 * Math.log10(1 + B.M)), seconds: fig(.3 + B.t0), stamina: 2 }, holdClip(q, { pitch: rear, z: rear ? .1 * B.H : 0 }), [pn || 'whole body']);
    }
    // what grows on it
    const qs = quills(B); if (qs.length >= 6) mk(qs.some(c => B.of[c.els[0].id].length) ? 'Raise Quills' : 'Turn Spines', { block: pct(base + .12), retaliate: rated(.05 * Math.pow(B.M, .8) * Math.min(qs.length, 30) / 10), seconds: fig(.15 + B.t0), stamina: 1 }, holdClip(raised(B, qs), { z: -.15 * B.H, roll: qs.some(c => B.of[c.els[0].id].length) ? 0 : .2 }), ['spines']);
    const puff = (fx, sec = 1.6) => { const a = act(B, [still(B), { at: .3, q: blank(B), body: { x: .05 * S, z: -.05 * B.H } }, { at: .8, q: blank(B), body: { x: .12 * S } }, { at: 1, q: blank(B) }], { free: swims }); return clip(B, a.Q, a.roots, N1, { seconds: sec, loop: false, place: med, hold: 1, fx }); };
    const ink = B.jets.find(j => j.stuff === 'ink'); if (ink) mk('Ink Cloud', { evade: pct(.45 + .4 * ink.potency), seconds: .3, stamina: 6, use: { land: false, water: true } }, puff({ type: 'cloud', stuff: 'ink', from: ink.at[0], at: .3, end: 1 }), ['ink sac']);
    const skin = B.jets.find(j => j.stuff === 'venom' && j.throw < .04 && B.E[j.at[0]].ch === B.root); if (skin) mk('Toxic Skin', { block: 5, retaliate: Math.round(25 + 50 * skin.potency), seconds: 0, stamina: 1, effect: 'poison' }, puff({ type: 'cloud', stuff: 'venom', from: skin.at[0], at: .25, end: .5 }), ['skin glands']); const slime = B.jets.find(j => j.stuff === 'glue' && B.E[j.at[0]].ch === B.root); if (slime) mk('Slime Coat', { block: 22, evade: 15, seconds: .5, stamina: 3 }, puff({ type: 'cloud', stuff: 'glue', from: slime.at[0], at: .25, end: .5 }), ['slime glands']);
    const kin = B.jets.find(j => j.stuff === 'kinesis'); if (kin) mk('Force Field', { block: pct(.35 + .42 * kin.potency), seconds: fig(.3 + B.t0), stamina: 5 }, puff({ type: 'field', from: kin.at[0], all: kin.at.slice(0, 9), at: .25, end: 1 }, 1.9), ['telekinetic gland']);
    const lamp = B.has('lamp'); if (lamp.length) mk('Blinding Flash', { evade: pct(.25 + .5 * Math.max(...lamp.map(o => o.I.spec.power ?? .5))), seconds: .2, stamina: 4, effect: 'dazzled' }, puff({ type: 'flash', from: lamp[0].e, at: .4, end: 1 }, 1.3), ['light organs']); const zap = B.has('zap'); if (zap.length) mk('Shock Field', { block: 10, retaliate: rated(120 * sum(zap.map(o => (o.I.spec.power ?? .5) * (o.I.body.vol ?? .2) * B.vol[o.e] * 1000))), seconds: .3, stamina: 9, effect: 'stunned' }, puff({ type: 'zap', from: zap[zap.length >> 1].e, reach: .6, at: .35, end: 1, hold: 1 }), ['electric organs']);
    // getting out of the way
    yield ctx.tell('defence', .85, 'Learning to get out of the way'); if (dodge && !swims) { const t = dodge.T + dodge.air + .12, ev = 1 - Math.exp(-1.5 * dodge.d / S / Math.max(.35, t)); if (ev > .12) mk(dodge.d > .7 * S ? 'Leap Aside' : 'Sidestep', { evade: pct(clamp(ev * .95, 0, .9)), seconds: fig(t), stamina: clamp(100 * (B.M * G0 * dodge.h + .5 * B.M * sq(dodge.d / t)) / .25 / reserve, 1, 60), use: { water: false } }, leapClip(B, dodge.p, dodge.d, dodge.h, { roll: 1 }), [partName(B, B.legs[0])]); }
    if (best.water && best.water.o.v > .45 * S && (B.gills || !best.land)) { const o = ctx.film(best.water.o, ctx.G.dart), c = gaitClip(B, o); mk('Dart Away', { evade: pct(1 - Math.exp(-.9 * o.v / S / Math.max(.4, 1.6 * o.T))), seconds: fig(.1 + o.T), stamina: clamp(100 * o.watts * .6 / reserve, 1, 60), use: { land: false, water: true } }, { ...c, loop: false, repeat: Math.max(2, Math.round(1.9 / c.seconds)), turn: 1 }, best.water.parts.filter(p => p.loss > .12).map(p => p.name).slice(0, 1)); }
    if (best.air) { const o = ctx.film(best.air.o, ctx.G.fly), c = gaitClip(B, o); mk('Take Off', { evade: pct(.45 + .3 * Math.min(1, o.v / (6 * Math.sqrt(S)))), seconds: fig(.3 + 2 * B.t0), stamina: clamp(100 * o.watts * 1.5 / reserve, 1, 60), use: { water: false, air: true } }, { ...c, loop: false, repeat: Math.max(3, Math.round(1.6 / c.seconds)), rise: 1 }, ['wings']); }
    if (out.length < 2) mk('Brace', { block: pct(.12 + base), seconds: .3, stamina: 1 }, holdClip(posture(B, [0, 0, .3, .2]), { x: .05 * S }), ['whole body']);
    const val = m => Math.max(m.params.block, m.params.evade * 1.05, (m.params.retaliate || 0) * .8 + m.params.block * .5, (m.params.intimidate || 0) * .8); return out.sort((a, b) => val(b) - val(a)).slice(0, 6);
  }

  return { learn, analyse, clip, K, AIR, body: text => trait(analyse(text)) }; // body: weight, size and breathing, without any learning
})();
if (typeof module !== 'undefined') module.exports = Motor;
if (typeof importScripts === 'function') onmessage = ({ data }) => {
  try { const it = Motor.learn(data.text, data); let last = 0; for (;;) { const v = it.next(); if (v.done) { postMessage({ result: v.value }); return; } const t = performance.now(); if (v.value.clip || t - last > 50) { last = t; postMessage({ step: v.value }); } } } catch (e) { postMessage({ error: e.message }); }
};
