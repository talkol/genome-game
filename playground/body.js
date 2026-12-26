// Turns a developed genome into one skinned mesh.
// Each chain of segments becomes a smooth loft. Where a limb meets its host, both lofts are
// projected onto a smoothly blended distance field, so the joint reads as continuous skin.
const Body = (() => {
  const V = {
    add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], len: a => Math.hypot(a[0], a[1], a[2]),
    norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  };
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hsl = (h, s, l) => { h = ((h % 360) + 360) % 360 / 30; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; };
  const STRIDE = 36, KIND = { flesh: 0, hard: 1, blade: 2, web: 3, eye: 4, vessel: 5, organ: 6, bone: 7 };
  const FORMS = { stripe: 1, ring: 2, spot: 3, eyespot: 4, blotch: 5, gradient: 6, edge: 7 }, COVERS = { bare: 0, scale: 1, plate: 2, bristle: 3 };
  const ORGAN = { brain: [.93, .62, .66], ganglion: [.9, .7, .55], gut: [.88, .58, .52], lung: [.9, .55, .58], gill: [.88, .36, .36], heart: [.78, .16, .2], store: [.95, .82, .45], gland: [.55, .72, .35], sac: [.45, .62, .38], port: [.4, .5, .35], float: [.7, .85, .9], lamp: [1, .92, .5], zap: [.45, .75, .95], mouth: [.75, .3, .35], ear: [.75, .6, .8] };
  // each kind of organ has a texture of its own (organ in shaders.js), and most have a shape: a point of the unit ball, x along the body, y to the side, z up, is moved
  const ORGANS = [...Object.keys(ORGAN), 'bowel'], BOWEL = [.88, .66, .48], bell = (x, w) => Math.exp(-x * x / (w * w)), swell = (l, k) => l.map(x => x * k);
  const MOLD = {
    gut: ([x, y, z]) => { const k = 1.06 - .34 * smooth(.35, 1, Math.abs(x)) + .06 * z; return [x * 1.06, y * k, z * k + .16 * (1 - 2.2 * x * x)]; }, bowel: ([x, y, z]) => [x * 1.04, y, z],
    brain: ([x, y, z]) => swell([x, y, z], 1.04 - .24 * bell(y, .16) * smooth(-.35, .35, z) - .13 * bell(x - .62 + .2 * z, .11) * smooth(.3, -.2, z)),
    ganglion: ([x, y, z]) => [x * 1.05, y * (.62 + .55 * Math.abs(x)), z * (.62 + .55 * Math.abs(x))],
    lung: ([x, y, z]) => { const k = (.7 + .3 * smooth(-1, .2, x)) * (1.06 - .2 * bell(x * .8 + z * .55 - .12, .09) - .15 * bell(x * .5 - z * .8 + .55, .08)); return [x * 1.12, y * k, z * k]; },
    heart: ([x, y, z]) => { const t = .42 * x - .907 * z, q = Math.max(t, 0), k = 1.08 - .5 * q ** 1.6 - .1 * bell(y + .25 * x, .12) * smooth(-.6, .1, t), g = t * (t > 0 ? .28 : -.1); return [x * k + .42 * g + .42 * t * (1 - k), y * k, z * k - .907 * g - .907 * t * (1 - k)]; },
    gill: ([x, y, z]) => [x * 1.05, y * .55, z * 1.05 - .28 * x * x],
    sac: ([x, y, z]) => { const k = 1 - .5 * smooth(-.1, -1, x); return [x * 1.12, y * k, z * k]; },
    port: ([x, y, z]) => { const k = 1 - .3 * smooth(-.2, -1, x); return [x > .55 ? .55 + (x - .55) * -.5 : x, y * k * 1.05, z * k * 1.05]; },
    float: ([x, y, z]) => { const k = .92 - .22 * bell(x - .15, .16); return [x * 1.12, y * k, z * k]; },
    mouth: ([x, y, z]) => { const k = 1.02 - .12 * smooth(.2, -1, x); return [x > .6 ? .6 + (x - .6) * -.9 : x, y * k, z * k]; },
    zap: ([x, y, z]) => { const k = Math.min(1.12, .82 / Math.max(Math.hypot(y, z), .6)); return [x * .95, y * k, z * k]; },
    ear: ([x, y, z]) => [x, y * .7, z]
  };

  function build(dev, opts) {
    const LOD = opts.lod || 1, fine = (n, least) => LOD === 1 ? n : Math.max(least, Math.round(n * LOD)); // a body that is only seen from afar needs fewer points, and nothing inside that does not show: opts.lod, the share of them it gets (detail.js)
    const { chains, els, skins, marks } = dev, vb = [], lists = { solid: [], clear: [], inner: [], anatomy: [] };
    let nv = 0; const bones = els.map(e => e);
    const DEFSKIN = { id: '', cover: 'bare', grain: .2, relief: .2, clear: 0, gloss: .1, hue: 100, sat: .15, lum: .55, shade: 0 };
    const skinOf = id => skins[id] || DEFSKIN;
    // ---- marking sets: one row per (skin, module) pair
    const sets = [[]], setKey = new Map([['', 0]]);
    const setFor = (skinId, mod, i, n, webId) => {
      const m = marks.filter(k => (k.args[0] === skinId || (webId && k.args[0] === webId)) && (!k.where || (mod && k.where[0] === mod && Genome.pick(k.where[1], n).has(i)))).slice(0, 5), key = m.map(k => k.id).join();
      if (!setKey.has(key)) { setKey.set(key, sets.length); sets.push(m); }
      return setKey.get(key);
    };
    // ---- 1. smooth samples along every chain
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const e of els) for (const p of [e.p, e.q]) for (let a = 0; a < 3; a++) { const r = Math.max(...e.w, ...e.h) * .6; lo[a] = Math.min(lo[a], p[a] - r); hi[a] = Math.max(hi[a], p[a] + r); }
    const R = V.len(V.sub(hi, lo)) / 2;
    const cat = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (const c of chains) {
      const E = c.els, n = E.length; c.smp = [];
      const flat0 = Math.max(...E[0].w) / Math.max(...E[0].h); c.flat = Math.max(flat0, 1 / flat0);
      const M = fine(n === 1 ? 14 : n <= 3 ? 10 : n < 14 ? 7 : 5, 2);
      const prof = E.map((e, k) => {
        const hard = e.S.tis.shell > .15 && c.flat < 3, P = E[k - 1], N = E[k + 1], f = key => {
          const s = e[key].slice(); let g0, g5;
          if (P) { if (hard) s[0] *= .9; else { s[0] = (s[0] + P[key][3]) / 2; } }
          if (N) { if (hard) s[3] *= 1.03; else { s[3] = (s[3] + N[key][0]) / 2; } }
          g0 = P && !hard ? P[key][2] : 2 * s[0] - s[1]; g5 = N && !hard ? N[key][1] : 2 * s[3] - s[2]; return [g0, ...s, g5];
        };
        return { hard, w: f('w'), h: f('h') };
      });
      c.hard = prof[0].hard || E[0].S.tis.shell > .15;
      const rad = (e, x) => Math.sqrt(Genome.stat(e.w, x) * Genome.stat(e.h, x));
      for (let k = 0; k < n; k++) {
        const e = E[k], P = E[k - 1], N = E[k + 1], pr = prof[k];
        const RA = P ? Math.min(.48 * P.L, .48 * e.L, rad(e, 0) * (pr.hard ? .6 : 1.4)) : 0, RB = N ? Math.min(.48 * N.L, .48 * e.L, rad(e, 1) * (pr.hard ? .6 : 1.4)) : 0;
        for (let j = 0; j <= M; j++) {
          if (j === M && N && !pr.hard) continue;
          const u = j / M, x = u * e.L, X = e.F.slice(0, 3), Y = e.F.slice(3, 6), Z = e.F.slice(6, 9); let p = V.add(e.p, X, x), y = Y, z = Z;
          const bend = (O, d, r, sgn) => { // round the corner between neighbouring segments
            const t = .5 - .5 * d / r, a = V.add(e.p, X, sgn < 0 ? r : e.L - r), o = O.F, ox = [o[0], o[1], o[2]], joint = sgn < 0 ? e.p : e.q, b = V.add(joint, ox, sgn * r);
            p = V.add(V.add([a[0] * (1 - t) ** 2, a[1] * (1 - t) ** 2, a[2] * (1 - t) ** 2], joint, 2 * t * (1 - t)), b, t * t); y = V.mix(Y, o.slice(3, 6), t); z = V.mix(Z, o.slice(6, 9), t);
          };
          if (P && x < RA) bend(P, x, RA, -1); else if (N && e.L - x < RB) bend(N, e.L - x, RB, 1);
          const q = Math.min(u * 3, 2.9999), s = Math.floor(q), t = q - s, f = a => Math.max(cat(a[s], a[s + 1], a[s + 2], a[s + 3], t), Math.min(a[s + 1], a[s + 2]) * .8);
          c.smp.push({ p, y, z, w: f(pr.w), h: f(pr.h), sq: e.S.sq, e, u, s: e.s0 + x });
        }
      }
      const S = c.smp, m = S.length;
      for (let i = 0; i < m; i++) {
        const a = S[Math.max(0, i - 1)], b = S[Math.min(m - 1, i + 1)]; let t = V.sub(b.p, a.p); if (V.len(t) < 1e-9) t = S[i].e.F.slice(0, 3); t = V.norm(t);
        const s = S[i]; s.x = t; s.z = V.norm(V.add(s.z, t, -V.dot(s.z, t))); const y = V.cross(s.z, t); s.y = V.dot(y, s.y) < 0 ? [-y[0], -y[1], -y[2]] : y;
      }
      // let the silhouette flow from segment to segment instead of pinching at every joint
      if (n > 1 && opts.flow > .01 && c.flat < 5) {
        const W = S.map(s => s.w), Hh = S.map(s => s.h), Q = S.map(s => s.sq);
        for (let i = 0; i < m; i++) { const e = S[i].e, a = E[e.k - 1], b = E[e.k + 1], hard = prof[e.k].hard, L = Math.min(e.L, a ? a.L : 1e9, b ? b.L : 1e9), sg = L * opts.flow * clamp(1.45 - 1.6 * e.S.tis.turgor, .2, 1) * (hard ? .06 : c.host ? .22 : .5); let w = 0, x = 0, y = 0, z = 0;
          const end = Math.min(S[i].s - S[0].s, S[m - 1].s - S[i].s), g = Math.min(sg, .25 * sg + end * .8);
          for (let j = i; j >= 0 && S[i].s - S[j].s < g * 2.6; j--) { const k = Math.exp(-.5 * ((S[i].s - S[j].s) / (g + 1e-9)) ** 2); w += k; x += k * W[j]; y += k * Hh[j]; z += k * Q[j]; }
          for (let j = i + 1; j < m && S[j].s - S[i].s < g * 2.6; j++) { const k = Math.exp(-.5 * ((S[i].s - S[j].s) / (g + 1e-9)) ** 2); w += k; x += k * W[j]; y += k * Hh[j]; z += k * Q[j]; }
          S[i].w = Math.max(x / w, W[i] * .72) * .75 + .25 * Math.max(x / w, W[i]); S[i].h = Math.max(y / w, Hh[i] * .72) * .75 + .25 * Math.max(y / w, Hh[i]); S[i].sq = z / w; }
      }
      c.r0 = Math.sqrt(S[Math.min(2, m - 1)].w * S[Math.min(2, m - 1)].h); c.rMax = Math.max(...S.map(s => Math.sqrt(s.w * s.h))); c.kids = [];
      // hooves, nails and studs: seat them in the skin so only the working end shows
      if (c.host && n === 1 && c.hard && E[0].L < c.r0 * 2.6 && c.r0 < .45 * Math.min(...c.host.h, ...c.host.w)) { c.stud = 1; const d = E[0].L * .5 + c.r0 * .25; for (const s of S) s.p = V.add(s.p, s.x, -d); }
    }
    // ---- 2. which chains fuse, and how softly
    for (const c of chains) {
      if (c.host) {
        const h = c.host, hr = Math.sqrt(Genome.stat(h.w, .5) * Genome.stat(h.h, .5)); c.host.ch.kids.push(c);
        const soft = !c.hard && !(h.S.tis.shell > .2); c.soft = soft && c.flat < 5;
        c.k = Math.max((soft ? 1.15 : .3) * opts.blend, .04) * Math.min(c.r0, hr * .8) * (c.flat > 3 ? .8 : 1); c.group = c.soft ? h.ch.group : c.id + 1;
      } else { c.group = 1; c.k = 0; }
    }
    const pieceDist = (S, i, p) => { // signed distance to a tapered elliptical piece
      const a = S[i], b = S[i + 1] || a, dx = b.p[0] - a.p[0], dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2], L2 = dx * dx + dy * dy + dz * dz || 1e-12;
      let t = ((p[0] - a.p[0]) * dx + (p[1] - a.p[1]) * dy + (p[2] - a.p[2]) * dz) / L2, ct = clamp(t, 0, 1);
      const qx = p[0] - a.p[0] - dx * ct, qy = p[1] - a.p[1] - dy * ct, qz = p[2] - a.p[2] - dz * ct;
      const w = a.w + (b.w - a.w) * ct, h = a.h + (b.h - a.h) * ct, r = Math.min(w, h);
      const yy = qx * a.y[0] + qy * a.y[1] + qz * a.y[2], zz = qx * a.z[0] + qy * a.z[1] + qz * a.z[2], xx = (t - ct) * Math.sqrt(L2);
      const k1 = Math.hypot(yy / w, zz / h, xx / r), k2 = Math.hypot(yy / (w * w), zz / (h * h), xx / (r * r)); return k2 < 1e-9 ? -r : k1 * (k1 - 1) / k2;
    };
    const dist = (c, p, a, b) => { let d = 1e9; const S = c.smp; for (let i = Math.max(0, a); i < Math.min(S.length - 1, b); i++) d = Math.min(d, pieceDist(S, i, p)); return d; };
    for (const c of chains) { let a = 0; c.rng = new Map(); c.smp.forEach((s, i) => { const r = c.rng.get(s.e.id); if (r) r[1] = i + 1; else c.rng.set(s.e.id, [i, i + 1]); }); }
    const hostRange = c => { const h = c.host, H = h.ch, r = H.rng.get(h.id), m = r[1] - r[0]; return [r[0] - m, r[1] + m]; };
    chains.forEach(c => { if (c.host) c.hr = hostRange(c); c.sr = [0, Math.min(c.smp.length, 14)]; c.base = c.smp[0].p; c.reach = V.len(V.sub(c.smp[Math.min(c.smp.length - 1, 7)].p, c.base)) + c.rMax + c.k; });

    const push = v => { vb.push(...v); return nv++; };
    const vert = (pos, ang, n, fil, col, own, uEl, s, r, uPart, b, w, wrapN, set, id, cover, kind, sk, emb) =>
      push([pos[0], pos[1], pos[2], ang, n[0], n[1], n[2], fil, col[0], col[1], col[2], own, uEl, s, r, uPart, b[0], b[1], b[2], 0, w[0], w[1], w[2], wrapN, set, id, cover, kind, sk.gloss, sk.clear, sk.grain, sk.relief, emb[0], emb[1], emb[2], emb[3]]);

    const glow = new Set(dev.orgs.filter(o => o.type === 'lamp').map(o => o.e.id));
    const mouthOrg = dev.orgs.find(o => o.type === 'mouth' && !o.e.host), mouthEl = mouthOrg?.e, toothed = o => (o.o.spec.tooth || 0) > .45 ? 1 : 0; // a mouth is drawn on the skin, and can open along that line
    const mouths = [], lips = {}; for (const o of dev.orgs) if (o.type === 'mouth') { // mouths that can open: at the front of the body, or at the end of a neck or snout
      const e = o.e, main = o === mouthOrg, X = e.F.slice(0, 3).map(v => main ? v : -v), Z = e.F.slice(6), z = e.L * .55, lip = main ? e.p : e.q; if (main ? e.k : !e.host && !e.ch.host || e.k < e.ch.els.length - 1) continue; const n = main ? 0 : mouths.filter(m => m.n).length + 1;
      mouths.push({ id: e.id, n, hinge: V.add(V.add(lip, X, .82 * z), Z, -.3 * Genome.stat(e.h, main ? .45 : .7)), x: X, z: Z }); if (n) lips[e.ch.id] = [-1e3, e.s0 + e.L, z, 2 * n + toothed(o)]; }
    const root = chains[0], shoulder = (() => { const c = root.els.filter(e => e.k > 0 || root.els.length < 3); if (!c.length) return root.els[0]; const w = e => Math.max(...e.h) * Math.max(...e.w), top = Math.max(...c.map(w)), far = root.len * (root.els.length > 12 ? .13 : 0); return c.find(e => w(e) > top * .62 && e.s0 >= far) || c[0]; })(), emS = Math.min(Math.max(...shoulder.h), Math.max(...shoulder.w), (root.els.length > 12 ? 9 : 1.2) * shoulder.L) * (.36 + .3 * smooth(12, 30, root.els.length));

    const fades = id => marks.some(k => k.form === 'gradient' && k.args[0] === id);
    // ---- 3. loft every chain
    for (const c of chains) {
      if (LOD < .2 && c.host && V.len(V.sub(c.smp[c.smp.length - 1].p, c.smp[0].p)) + 2 * c.rMax < .09 * R) continue; // smaller than two or three dots at the size this level is for
      const S = c.smp, rows = [], rel = Math.sqrt(c.rMax / R), blade = c.flat > 3.2, N = 2 * fine(Math.round(clamp(8 + 46 * rel, 8, 44) / 2), 3) + (blade ? 6 : 0);
      const wrapN = Math.max(4, Math.round(6.283 * c.rMax / R / (.012 + .05 * skinOf(c.els[0].S.skin).grain)));
      const first = S[0], last = S[S.length - 1], capL = s => c.flat > 2.5 ? Math.max(s.w, s.h) * .75 : Math.sqrt(s.w * s.h) * (c.hard ? .5 : .85);
      const round = fine(5, 2); if (!c.host) for (let j = round; j > 0; j--) { const f = j / round * Math.PI / 2; rows.push({ ...first, p: V.add(first.p, first.x, -capL(first) * Math.sin(f)), sc: Math.max(Math.cos(f), .02), s: first.s - capL(first) * Math.sin(f) }); }
      else { const h = c.host, hr = Math.min(...h.w.slice(1, 3), ...h.h.slice(1, 3)), bury = Math.min(hr * .7, Math.max(c.r0 * 1.1, c.k * .6)); for (const q of [1, .5]) rows.push({ ...first, p: V.add(first.p, first.x, -bury * q), sc: 1, s: first.s - bury * q }); }
      S.forEach(s => rows.push({ ...s, sc: 1 }));
      for (let j = 1; j <= round; j++) { const f = j / round * Math.PI / 2; rows.push({ ...last, p: V.add(last.p, last.x, capL(last) * Math.sin(f)), sc: Math.max(Math.cos(f), .02), s: last.s + capL(last) * Math.sin(f) }); }
      const kids = c.kids.filter(k => !k.stud && !(k.rMax < c.rMax * .1)), sibs = c.host ? c.host.ch.kids.filter(k => k !== c && k.host === c.host && V.len(V.sub(k.base, c.base)) < k.reach + c.reach) : [];
      const grid = rows.map(row => {
        const out = []; for (let i = 0; i <= N; i++) {
          const a = i / N * Math.PI * 2, sq = 2 / row.sq, sa = Math.sin(a), ca = Math.cos(a), ex = v => Math.sign(v) * Math.abs(v) ** sq;
          out.push(V.add(V.add(row.p, row.y, row.w * row.sc * ex(sa)), row.z, row.h * row.sc * ex(ca)));
        } return out;
      });
      const nr = grid.length, base = nv, flip = V.dot(V.cross(S[0].x, S[0].y), S[0].z) < 0;
      const col0 = {}, colOf = e => col0[e.S.skin] ??= hsl(skinOf(e.S.skin).hue, skinOf(e.S.skin).sat, skinOf(e.S.skin).lum), deep = new Uint8Array(nr * (N + 1));
      c.ends = [rows[0].s, rows[nr - 1].s];
      for (let j = 0; j < nr; j++) for (let i = 0; i <= N; i++) {
        const row = rows[j], e = row.e, sk = skinOf(e.S.skin); let p = grid[j][i];
        const du = V.sub(grid[j][(i + 1) % N], grid[j][(i + N - 1) % N]), dv = V.sub(grid[Math.min(nr - 1, j + 1)][i], grid[Math.max(0, j - 1)][i]);
        let nn = V.norm(V.cross(du, dv)); if (V.dot(nn, V.sub(p, row.p)) < 0) nn = [-nn[0], -nn[1], -nn[2]]; if (row.sc < .05) nn = j < nr / 2 ? [-row.x[0], -row.x[1], -row.x[2]] : row.x;
        let fil = 0, own = 1, oth = null, kk = 0;
        // candidates that may fuse here
        const cand = []; // none in a rough body: its parts only touch, which is enough for a picture in dots and takes a tenth of the time
        if (!opts.rough && c.host && !c.stud && row.s < c.smp[0].s + c.k * 2.5 + c.r0 * 1.5 && c.k > 0) cand.push([c.host.ch, c.hr[0], c.hr[1], c.k]);
        if (!opts.rough) for (const k of kids) if (Math.abs(k.host.k - e.k) <= 1 && V.len(V.sub(p, k.base)) < k.reach) cand.push([k, k.sr[0], k.sr[1], k.k]);
        if (cand.length) for (const k of sibs) if (k.soft && c.soft && V.len(V.sub(p, k.base)) < k.reach) cand.push([k, k.sr[0], k.sr[1], Math.min(k.k, c.k)]);
        if (cand.length) {
          const ei = c.rng.get(e.id), m = ei[1] - ei[0], me = [c, ei[0] - m, ei[1] + m, c.k], all = [me, ...cand].sort((a, b) => a[0].id - b[0].id);
          let best = 1e9; for (const q of cand) { const d = dist(q[0], p, q[1], q[2]); if (d < best) { best = d; oth = q; } }
          kk = oth[3];
          if (best < kk && best > -kk * 1.2) {
            const F = x => { let d = null; for (const q of all) { const v = dist(q[0], x, q[1], q[2]); if (d === null) d = v; else { const k = q[3], h = Math.max(k - Math.abs(d - v), 0) / k; d = Math.min(d, v) - h * h * k * .25; } } return d; };
            const g = x => { const s = kk * .06; const f0 = F(x); return [f0, (F([x[0] + s, x[1], x[2]]) - f0) / s, (F([x[0], x[1] + s, x[2]]) - f0) / s, (F([x[0], x[1], x[2] + s]) - f0) / s]; };
            let G; for (let it = 0; it < 3; it++) { G = g(p); const l2 = Math.max(G[1] ** 2 + G[2] ** 2 + G[3] ** 2, .15), st = clamp(G[0] / l2, -kk * .5, kk * .5); p = [p[0] - G[1] * st, p[1] - G[2] * st, p[2] - G[3] * st]; if (Math.abs(st) < kk * .01) break; }
            const dO = dist(oth[0], p, oth[1], oth[2]), dM = dist(c, p, me[1], me[2]); G = g(p); const gn = V.norm([G[1], G[2], G[3]]);
            fil = clamp(1 - Math.max(dO, 0) / kk, 0, 1); own = clamp(.5 + .5 * (dO - dM) / kk, 0, 1);
            nn = V.norm(V.mix(nn, gn, smooth(0, .3, fil))); p = V.add(p, gn, -.07 * kk * smooth(.52, .3, own));
          } else if (best <= -kk * 1.2) { deep[j * (N + 1) + i] = 1; own = 0; fil = 1; }
        }
        let col = colOf(e); const nx = c.els[e.k + 1], pv = c.els[e.k - 1], t = row.u;
        if (nx && nx.S.skin !== e.S.skin && t > .8 && !fades(e.S.skin)) col = V.mix(col, colOf(nx), (t - .8) / .4); if (pv && pv.S.skin !== e.S.skin && t < .2 && !fades(pv.S.skin)) col = V.mix(col, colOf(pv), (.2 - t) / .4);
        if (oth && own < 1 && (c.soft || oth[0].soft)) { const oe = oth[0] === c.host?.ch ? c.host : oth[0].smp[0].e; col = V.mix(colOf(oe), col, own); }
        if (sk.shade) { const top = .5 + .5 * Math.cos(i / N * Math.PI * 2); col = col.map(v => v * (1 - sk.shade * .55 * top)); }
        // skin weights: soften across the joint, and towards the host where fused
        const zone = clamp(c.rMax * 1.6 / e.L, .1, .5); let b1 = e.id, w1 = 0; if (pv && t < zone) { b1 = pv.id; w1 = .5 * (1 - t / zone); } else if (nx && t > 1 - zone) { b1 = nx.id; w1 = .5 * (1 - (1 - t) / zone); }
        const ob = oth ? (oth[0] === c.host?.ch ? c.host.id : oth[0].smp[0].e.id) : e.id, hard = e.S.tis.shell > .15, r = Math.sqrt(row.w * row.h);
        const kind = (blade ? KIND.blade : hard ? KIND.hard : KIND.flesh) + (glow.has(e.id) ? .5 : 0);
        const emb = [c === root && Math.abs(row.s - shoulder.s0 - shoulder.L * .45) < Math.max(emS * 4, shoulder.L * 1.6) ? shoulder.s0 + shoulder.L * .45 : -1e3, emS, mouthEl && e.ch === mouthEl.ch && e.k <= mouthEl.k + 1 ? mouthEl.L * .55 : -1, mouthOrg ? toothed(mouthOrg) : 0]; if (lips[c.id]) emb.splice(0, 4, ...(e.k >= c.els.length - 2 ? lips[c.id] : [-1e3, 0, -1, lips[c.id][3]]));
        vert(p, i / N, nn, fil, col, own, e.k + clamp((row.s - e.s0) / e.L, .0005, .9995), row.s, r, (e.i + clamp((row.s - e.s0) / e.L, 0, 1)) / e.n, [e.id, b1, ob], [own * (1 - w1), own * w1, 1 - own], wrapN, setFor(e.S.skin, e.mod, e.i, e.n), c.group, COVERS[sk.cover] ?? 0, kind, sk, emb); if (c === root) vb[vb.length - STRIDE + 19] = 1; // the trunk's skin starts out as a smooth bean
      }
      const list = skinOf(c.els[0].S.skin).clear >= .3 ? lists.clear : lists.solid;
      for (let j = 0; j < nr - 1; j++) for (let i = 0; i < N; i++) {
        const a = base + j * (N + 1) + i, b = a + 1, d = a + N + 1, f = d + 1, A = a - base; if (list === lists.clear && deep[A] && deep[A + 1] && deep[A + N + 1] && deep[A + N + 2]) continue;
        list.push(a, d, b, b, d, f);
      }
    }
    // ---- 4. membranes
    const at = (c, f) => { const S = c.smp, x = f * S[S.length - 1].s; let i = 1; while (i < S.length - 1 && S[i].s < x) i++; const a = S[i - 1], b = S[i], t = clamp((x - a.s) / (b.s - a.s || 1), 0, 1); return { p: V.mix(a.p, b.p, t), e: t < .5 ? a.e : b.e, r: a.h, z: a.z, y: a.y }; };
    let pn = 0;
    for (const { w, a, b } of dev.panels) {
      const sk = skinOf(w.skin), col = hsl(sk.hue, sk.sat, sk.lum), set = setFor(w.skin, null, 0, 1, w.id), span = w.upto - w.from, La = a.len, NU = 2 * fine(7, 2), NV = 2 * fine(9, 2), id = 300 + dev.G.ins.indexOf(w); pn++;
      const tipGap = b ? V.len(V.sub(at(a, w.upto).p, at(b, w.upto).p)) : La * .8, sc = b ? clamp(.05 + .2 * tipGap / (La * span + 1e-9), .05, .26) : .16, hx = a.host.F.slice(0, 3);
      const g = []; for (let j = 0; j <= NV; j++) { const row = []; for (let i = 0; i <= NU; i++) {
        const u = i / NU, v = j / NV, f = w.from + span * v * (1 - sc * 4 * u * (1 - u) * v), A = at(a, f), ch = 4 * u * (1 - u); let B;
        if (b) B = at(b, f); else if (w.to === 'host') B = { p: V.add(a.smp[0].p, hx, La * w.reach * f), e: a.host }; else { const t = w.around * Math.PI / 180; B = { p: V.add(V.add(A.p, A.y, Math.sin(t) * La * w.reach), A.z, Math.cos(t) * La * w.reach), e: A.e }; }
        row.push({ p: V.mix(A.p, B.p, u), a: A.e, b: B.e, sag: ch * v, up: A.z });
      } g.push(row); }
      const nrm = (i, j) => V.norm(V.cross(V.sub(g[j][Math.min(NU, i + 1)].p, g[j][Math.max(0, i - 1)].p), V.sub(g[Math.min(NV, j + 1)][i].p, g[Math.max(0, j - 1)][i].p)));
      const mid = nrm(NU / 2, NV / 2), sg = mid[2] < 0 ? -1 : 1, gap = tipGap; for (const r of g) for (const q of r) q.p = V.add(q.p, mid, sg * q.sag * gap * (.04 + .1 * w.slack));
      const ctr = g[Math.round(NV * .56)][NU / 2].p, wide = Math.min(V.len(V.sub(g[Math.round(NV * .56)][0].p, g[Math.round(NV * .56)][NU].p)), V.len(V.sub(g[1][NU / 2].p, g[NV][NU / 2].p)));
      const base = nv; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const q = g[j][i], u = i / NU; vert(q.p, u, nrm(i, j), 0, col, 1, j / NV, wide, tipGap, La * span, [q.a.id, q.b.id, q.a.id], [1 - u, u, 0], 1, set, id, 0, KIND.web, sk, [...ctr, pn % 7]); }
      const list = sk.clear >= .3 ? lists.clear : lists.solid; for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const k = base + j * (NU + 1) + i; list.push(k, k + NU + 1, k + 1, k + 1, k + NU + 1, k + NU + 2); }
    }
    // ---- 5. eyes and lids
    const blob = (list, c, ax, ay, az, col, bone, id, kind, sk, NU = 18, NV = 12, keep, mold, long = 0) => { if (LOD < 1) { if (list === lists.anatomy && !(opts.xray > .01)) return; NU = fine(NU, 6); NV = fine(NV, 5); }
      const at = l => { const m = mold(l); return V.add(V.add(V.add(c, ax, m[0]), ay, m[1]), az, m[2]); };
      const base = nv; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const t = j / NV * Math.PI, f = i / NU * Math.PI * 2, l = [Math.cos(t), Math.sin(t) * Math.cos(f), Math.sin(t) * Math.sin(f)];
        let p = V.add(V.add(V.add(c, ax, l[0]), ay, l[1]), az, l[2]), q = v => V.dot(v, v) || 1, n = V.norm(V.add(V.add([ax[0] * l[0] / q(ax), ax[1] * l[0] / q(ax), ax[2] * l[0] / q(ax)], ay, l[1] / q(ay)), az, l[2] / q(az)));
        if (mold) { const a = V.norm(V.cross(l, Math.abs(l[0]) < .8 ? [1, 0, 0] : [0, 1, 0])), b = V.cross(l, a), go = (v, k) => at(V.norm(V.add(l, v, k))), m = V.norm(V.cross(V.sub(go(a, .05), go(a, -.05)), V.sub(go(b, .05), go(b, -.05)))); p = at(l); n = V.dot(m, n) < 0 ? scale3(m, -1) : m; }
        vert(p, i / NU, n, 0, col, 1, l[0], l[1], V.len(ax), l[2], [bone, bone, bone], [1, 0, 0], 4, 0, id, 0, kind, sk, [-1e3, 0, -1, long]); }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { if (keep && !keep((j + .5) / NV * Math.PI, (i + .5) / NU * Math.PI * 2)) continue; const k = base + j * (NU + 1) + i; list.push(k, k + NU + 1, k + 1, k + 1, k + NU + 1, k + NU + 2); }
    };
    const near = (e, x) => { const r = e.ch.rng.get(e.id); return e.ch.smp[clamp(Math.round(r[0] + x * (r[1] - r[0] - 1)), r[0], r[1] - 1)]; };
    const place = o => { const { e } = o, S = near(e, o.o.along), th = o.o.around * Math.PI / 180, sy = Math.sin(th) * (o.side === 'left' ? -1 : 1), cz = Math.cos(th), rr = 1 / Math.hypot(sy / S.w, cz / S.h), n = V.norm(V.add([S.y[0] * sy, S.y[1] * sy, S.y[2] * sy], S.z, cz)); return { S, n, rr }; };
    const scale3 = (v, k) => [v[0] * k, v[1] * k, v[2] * k]; let eid = 600; const pins = []; // eyes on the trunk: while a body grows up, each hangs on a bone of its own, after the 256 of the segments
    const pin = (from, n) => { for (let v = from; v < nv; v++) { vb[v * STRIDE + 17] = 256 + n; vb[v * STRIDE + 19] = 2; } };
    const vol = e => Math.PI * e.L * [0, .25, .5, .75, 1].reduce((s, x) => s + Genome.stat(e.w, x) * Genome.stat(e.h, x), 0) / 5;
    for (const o of dev.orgs) if (o.type === 'eye' && o.o.depth < .4) {
      const { S, n, rr } = place(o), e = o.e, tip = o.o.along > .97, hr = Math.sqrt(S.w * S.h), rad = clamp(Math.cbrt(Math.max(o.o.vol, .002) * vol(e)) * .5, hr * .07, hr * (tip ? 1.15 : .42)), flesh = dev.orgs.some(x => x.type === 'gut' && (x.o.spec.flesh || 0) > .5);
      const ax = tip ? S.x : V.norm(V.add(V.add(n, S.x, -.25), S.z, .06)), c = tip ? V.add(S.p, S.x, rad * .5) : V.add(S.p, n, rr - rad * .32);
      const up = V.norm(V.add([0, 0, 1], ax, -ax[2])), sd = V.cross(up, ax), id = eid++, H = rad / R > .03, v0 = nv;
      blob(lists.solid, c, scale3(ax, rad), scale3(up, rad), scale3(sd, rad), flesh ? [.93, .69, .2] : [.36, .2, .16], e.id, id, KIND.eye, { gloss: H ? 1 : .8, clear: 0, grain: flesh ? 1 : 0, relief: 0 }, 22, 16);
      const sk = skinOf(e.S.skin), hc = hsl(sk.hue, sk.sat, sk.lum * .92), k = 1.13;
      if (!tip && sk.clear < .3) blob(lists.solid, V.add(c, up, rad * .02), scale3(V.norm(V.add(ax, up, .1)), rad * k), scale3(up, rad * k), scale3(sd, rad * k), hc, e.id, root.group, KIND.flesh, { ...sk, grain: 0, relief: 0 }, 22, 16, (t, f) => { const l0 = Math.cos(t), l1 = Math.sin(t) * Math.cos(f); return l1 > .34 + l0 * .1 || l1 < -.72; });
      if (!e.host && pins.length < 64) { pin(v0, pins.length); pins.push({ e, c }); }
    }
    // ---- 6. what shows inside: vessels for translucent bodies, organs and bones for the anatomy view
    const tube = (list, P, rs, col, bs, id, kind, NS = 7) => { if (LOD < 1) { if (list === lists.anatomy && !(opts.xray > .01)) return; NS = fine(NS, 4); }
      const base = nv; let y = Math.abs(V.sub(P[1], P[0])[2]) < .8 * V.len(V.sub(P[1], P[0])) ? [0, 0, 1] : [0, 1, 0];
      P.forEach((p, j) => { const t = V.norm(V.sub(P[Math.min(P.length - 1, j + 1)], P[Math.max(0, j - 1)])), a = V.norm(V.cross(t, y)), b = V.cross(a, t); y = b;
        for (let i = 0; i <= NS; i++) { const f = i / NS * Math.PI * 2, n = V.add(scale3(a, Math.cos(f)), b, Math.sin(f)); vert(V.add(p, n, rs[j]), i / NS, n, 0, col, 1, j / P.length, 0, rs[j], 0, [bs[j], bs[j], bs[j]], [1, 0, 0], 4, 0, id, 0, kind, { gloss: .3, clear: 0, grain: 0, relief: 0 }, [-1e3, 0, -1, 0]); } });
      for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < NS; i++) { const k = base + j * (NS + 1) + i; list.push(k, k + NS + 1, k + 1, k + 1, k + NS + 1, k + NS + 2); }
    };
    const rnd = rng(7), coral = [.98, .56, .5];
    if (skinOf(root.els[0].S.skin).clear >= .3 && LOD > .4) {
      const S = root.smp, st = Math.max(1, Math.floor(S.length / 26)), P = [], rs = [], bs = [];
      for (let i = 1; i < S.length; i += st) { const s = S[i], r = Math.min(s.w, s.h), q = i / S.length; P.push(V.add(V.add(s.p, s.z, r * .22 * Math.sin(i * .7)), s.y, r * .15 * Math.sin(i * .5 + 1))); rs.push(Math.min(1, .25 + .25 * P.length) * r * .13 * (1 - q * .6) + r * .02 * rnd()); bs.push(s.e.id); }
      tube(lists.inner, P, rs, coral, bs, 900, KIND.vessel, 9);
      P.forEach((p, i) => { if (!i || i > P.length - 2) return; const s = S[1 + i * st], r = Math.min(s.w, s.h);
        for (let b = 0; b < 3; b++) { const f = rnd() * 6.283, go = (from, f, len, r0, dep) => { const Q = [from], rr = [r0]; let d = V.norm(V.add(V.add(scale3(s.y, Math.cos(f)), s.z, Math.sin(f)), s.x, rnd() * 1.6 - .5)), c = from; const n = 5;
            for (let j = 1; j <= n; j++) { d = V.norm([d[0] + (rnd() - .5) * .7, d[1] + (rnd() - .5) * .7, d[2] + (rnd() - .5) * .7]); c = V.add(c, d, len / n); const off = V.sub(c, s.p), y = V.dot(off, s.y) / s.w, z = V.dot(off, s.z) / s.h, k = Math.hypot(y, z); if (k > .8) c = V.add(V.add(c, s.y, -y * s.w * (1 - .8 / k)), s.z, -z * s.h * (1 - .8 / k)); Q.push(c); rr.push(r0 * (1 - .8 * j / n)); }
            tube(lists.inner, Q, rr, coral, Q.map(() => s.e.id), 900, KIND.vessel, 5); if (dep) for (const j of [2, 3, 4]) go(Q[j], f + (rnd() - .5) * 2.4, len * .55, rr[j] * .85, dep - 1); };
          go(p, f, r * (.55 + rnd() * .5), rs[i] * .62, 1); } });
    }
    for (const c of chains) if (c.els[0].S.tis.bone > .07 && c.flat < 5 && c.rMax / R > .006) {
      const P = c.smp.map(s => s.p), rs = c.smp.map(s => Math.sqrt(s.w * s.h) * (.1 + .35 * s.e.S.tis.bone) * (1 + .7 * Math.pow(Math.abs(2 * s.u - 1), 5))); tube(lists.anatomy, P, rs, [.96, .92, .82], c.smp.map(s => s.e.id), 901 + c.id % 50, KIND.bone, 8);
    }
    const guts = dev.orgs.filter(o => o.type === 'gut' && !o.e.host).sort((a, b) => a.e.k - b.e.k || a.o.along - b.o.along); // the first piece of gut is drawn as the stomach, the others as bowel
    for (const o of dev.orgs) { const type = o.type === 'gut' && o !== guts[0] ? 'bowel' : o.type, col = type === 'bowel' ? BOWEL : ORGAN[type]; if (!col) continue; const { S, n, rr } = place(o), e = o.e, r = Math.cbrt(Math.max(o.o.vol, .01) * e.S.tis.cavity * vol(e) * .24) * 1.15, thru = o.o.mode === 'thru', d = clamp(rr * (1 - o.o.depth), 0, Math.max(rr - r, 0));
      const hearts = o.type === 'gut' && dev.orgs.some(x => x.type === 'heart' && x.e === e) ? .2 * e.L : 0; // makes room for a heart in the same segment
      const C = V.add(V.add(S.p, n, d), S.x, hearts), front = o.type === 'mouth' && !e.host ? -1 : 1, out = o.type === 'port', X = out ? n : scale3(S.x, front), long = thru ? e.L * .56 : r * 1.3, wide = thru ? Math.min(r, e.L) * .8 : r; let Z = out ? S.x : S.z, Y = out ? V.cross(Z, X) : S.y;
      if (o.type === 'heart') { const w = V.sub(S.p, C); if (V.len(w) > .15 * r) { Z = V.norm(w); Y = V.norm(V.cross(Z, X)); } // its broad end, where the vessels leave, faces the middle of the body
        const Q = (l, w, c, id) => tube(lists.anatomy, l.map(q => V.add(V.add(V.add(C, X, q[0] * r), Y, q[1] * r), Z, q[2] * r)), l.map((_, i) => r * w * (i === l.length - 1 ? .7 : 1)), c, l.map(() => e.id), id, KIND.vessel, 9);
        Q([[-.1, .05, .55], [-.18, .05, 1.0], [.02, .04, 1.32], [.4, 0, 1.4], [.8, -.05, 1.22], [1.3, -.05, 1.12]], .2, [.86, .2, .18], 902); Q([[-.5, .3, .35], [-.62, .34, .8], [-.72, .36, 1.25]], .16, [.32, .42, .78], 903); Q([[.12, -.12, .6], [.26, -.3, .95], [.5, -.62, 1.1]], .15, [.42, .5, .82], 904); }
      blob(lists.anatomy, C, scale3(X, long), scale3(Y, wide), scale3(Z, wide), col, e.id, eid++, KIND.organ + (o.type === 'lamp' ? .5 : 0), { gloss: .5, clear: 0, grain: ORGANS.indexOf(type) + 1, relief: o.type === 'mouth' ? toothed(o) : 0 }, 30, 20, null, MOLD[type] || (l => l), long / wide); }

    // what lies inside the trunk remembers its place in it, so that it can fit into the bean a body starts as
    for (const L of [lists.inner, lists.anatomy]) for (const v of new Set(L)) { const o = v * STRIDE, e = els[vb[o + 16]]; if (e.host) continue; vb[o + 19] = 3; [vb[o + 32], vb[o + 33], vb[o + 34]] = inTrunk(e, vb.slice(o, o + 3)); }

    // ---- 7. bounds and tables
    const data = new Float32Array(vb); lo = [1e9, 1e9, 1e9]; hi = [-1e9, -1e9, -1e9];
    for (const L of [lists.solid, lists.clear]) for (const i of L) for (let a = 0; a < 3; a++) { const v = data[i * STRIDE + a]; if (v < lo[a]) lo[a] = v; if (v > hi[a]) hi[a] = v; }
    const center = V.mix(lo, hi, .5), hull = []; for (const L of [lists.solid, lists.clear]) for (let i = 0; i < L.length; i += 61) hull.push([data[L[i] * STRIDE], data[L[i] * STRIDE + 1], data[L[i] * STRIDE + 2]]);
    let radius = 0; for (const p of hull) radius = Math.max(radius, V.len(V.sub(p, center)));
    const tex = new Float32Array(16 * 4 * Math.max(sets.length, 1));
    sets.forEach((m, r) => m.forEach((k, i) => { const o = (r * 16 + i * 3) * 4; tex.set([FORMS[k.form] || 0, k.count, k.width, k.phase, ...hsl(k.hue, k.sat, k.lum), k.alpha, k.sharp, k.jitter || 0, 0, 0], o); }));
    const feet = chains.filter(c => c.host && c.side !== 'mid').map(c => Math.min(...c.smp.map(s => s.p[2] - Math.min(s.w, s.h) * .9))), fz = feet.length ? Math.min(...feet) : 1e9, ground = fz < lo[2] + (hi[2] - lo[2]) * .3 ? fz : lo[2];
    const wit = dev.orgs.find(o => o.type === 'brain'), seat = wit && place(wit), mind = seat ? { id: wit.e.id, p: V.add(seat.S.p, seat.n, seat.rr * (1 - wit.o.depth)), r: (seat.S.w + seat.S.h) / 2 } : { id: els[0].id, p: els[0].p, r: (els[0].w[1] + els[0].h[1]) / 2 }; // where it thinks, and how big the head is there
    return { mind, ground, data, stride: STRIDE, lists: Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, new Uint32Array(v)])), marks: tex, markRows: sets.length, mouths, center, radius, lo, hi, hull, chains, els, shoulder, nv, rig: rig(dev, [lo[0], lo[1], ground], hi, pins) };
  }

  // ---- idle motion: breathing, swaying necks and tails, slow wingbeats
  // a point of the trunk as length along it, angle around it, and how far out, 1 at the skin
  function inTrunk(e, p) { const d = V.sub(p, e.p), f = e.F, x = V.dot(d, f.slice(0, 3)), q = clamp(x / e.L, 0, 1), y = V.dot(d, f.slice(3, 6)) / Genome.stat(e.w, q), z = V.dot(d, f.slice(6, 9)) / Genome.stat(e.h, q); return [e.s0 + x, Math.atan2(y, z), Math.min(1, Math.hypot(y, z))]; }
  function rig(dev, lo, hi, pins) {
    const { els, chains } = dev, H = hi[2] - lo[2] || 1, planted = new Set();
    for (const c of chains) if (c.host && c.els.some(e => Math.min(e.q[2], e.p[2]) - lo[2] < H * .08) && c.depth <= 3) { for (let h = c; h && h.host; h = h.host.ch) planted.add(h.id); }
    const hosts = chains.filter(c => planted.has(c.id) && !c.host.host).map(c => c.host.k), a0 = hosts.length ? Math.min(...hosts) : -1, a1 = hosts.length ? Math.max(...hosts) : -1;
    const R = [0]; const rel = els.map(e => { const P = e.prev || e.host; if (!P) return null; const f = P.F, d = [e.p[0] - P.p[0], e.p[1] - P.p[1], e.p[2] - P.p[2]], t = [f[0], f[3], f[6], f[1], f[4], f[7], f[2], f[5], f[8]]; return { P: P.id, F: Genome.mul(t, e.F), p: Genome.app(t, d) }; }), straight = rel.map((r, i) => r && els[i].curl ? Genome.mul(r.F, Genome.rot(0, -els[i].curl, 0)) : r && r.F); // learned moves start from the uncurled body
    const flap = chains.map(c => c.host && !planted.has(c.id) && c.side !== 'mid' && !c.host.host && c.bud.around < 85 && c.len > (hi[0] - lo[0]) * .28);
    const anchor = a0 >= 0 ? a0 : Math.floor(chains[0].els.length * .4), root = chains[0].els, out = new Float32Array(320 * 12), F = [], P = [], det = els.map(e => e);
    const unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
    // parts that hang loose when a move does not drive them: tails, trunks, ears, feelers, arms, and legs that carry nothing. player.js moves them
    const bends = e => e.S.flex[1] - e.S.flex[0] > 4 || e.S.swing[1] - e.S.swing[0] > 4, sheet = new Set(dev.panels.flatMap(p => [p.a, p.b]).filter(Boolean).map(c => c.id)), up = (c, f) => { for (let h = c; h; h = h.host && h.host.ch) if (f(h)) return true; return false; }, parts = [];
    { const from = a1 >= 0 ? a1 + 1 : Math.ceil(root.length * .45), tail = root.slice(from); if (tail.length > 1 && tail.some(bends)) parts.push({ ids: tail.map(e => e.id), tail: 1 }); }
    for (const c of chains) { if (!c.host || !c.els.some(bends) || c.median && c.host.ch === chains[0] && c.host.k === 0 && c.els.length < 4 && c.els[0].F[0] < -.3) continue; /* jaws are held shut or open, not loose */ parts.push({ ids: c.els.map(e => e.id), leg: up(c, h => planted.has(h.id)), vane: up(c, h => sheet.has(h.id) || flap[h.id]) || chains.some(k => sheet.has(k.id) && up(k, h => h === c)), on: c.host.id, tail: c.median && c.host.ch === chains[0] && c.host.k >= root.length - 2 }); }
    // ---- growing up: every segment matures in the order its genome gives, from a bean curled on its belly to the finished body
    const ease = x => { x = clamp(x, 0, 1); /* soft start and end, steady between */ return x < .3 ? x * x / .42 : x > .7 ? 1 - (1 - x) ** 2 / .42 : (x - .15) / .7; }, one = els.map(() => [1, 1, 1]), avg = a => (a[0] + a[1] + a[2] + a[3]) / 4; let young = null, S = one, size = 1, reeled = false;
    function seed() {
      const A = chains[0].len, big = Math.max(hi[0] - lo[0], hi[1] - lo[1], H), long = big * .085, wide = long / 3.3, late = Math.max(...els.map(e => e.tau), .01), head = Math.max(0, ...dev.orgs.filter(o => o.type === 'brain' && !o.e.host).map(o => o.e.k));
      return { big: long / big, age: els.map(e => {
        const u = (e.s0 + e.L / 2) / A, round = wide * Math.max(.42, Math.sqrt(1 - (2 * u - 1) ** 2)), start = e.host ? .14 + .2 * e.tau / late + .03 * Math.min(3, e.depth - 2) + .08 * e.k / e.ch.els.length : .06 + .08 * u;
        return { start, span: e.host ? .49 : .86 - .08 * u, from: [long / A, round / avg(e.w), round / avg(e.h)].map(Math.log), head: !e.host && e.k <= head, turn: e.k ? (e.host ? Math.min(34, 170 / e.ch.els.length) : Math.min(38, 150 * e.L / A)) : 0 };
      }) };
    }
    function mature(T, time) { // sizes of every segment at stage T, 0 to 1
      young ||= seed(); const body = Math.exp(Math.log(young.big) * (1 - ease((T - .06) / .94))), beat = 1 + .05 * (1 - ease(T / .7)) * Math.sin(time * 9) ** 3; size = body; S = els.map((e, i) => {
        const a = young.age[i]; a.m = ease((T - a.start) / a.span); if (e.host) { const l = Math.max(1e-4, a.m ** 1.25), g = Math.max(1e-4, a.m ** .8); return [body * l, body * g, body * g]; }
        const g = ease((T - a.start) / (a.span * .94)), bulb = a.head ? 1 + .9 * g * (1 - g) : 1; return [Math.exp(a.from[0] * (1 - a.m)), Math.exp(a.from[1] * (1 - g)) * bulb * beat, Math.exp(a.from[2] * (1 - g)) * bulb * beat];
      });
    }
    const lie = A => { // an embryo lies level and evenly curled, whatever way the finished body stands
      let half = 0, here = 0; for (const e of root) { const t = young.age[e.id].turn * (1 - young.age[e.id].m); half += t / 2; if (e.k <= A.k) here += t; } return Genome.mul(between(A.F, young.age[A.id].m), Genome.rot(here - half, 0, 0)); };
    const between = (m, t) => { // part of the way from no turn to the turn m, about one axis, so that even a half turn goes smoothly
      if (t >= 1) return m; const g = Math.acos(clamp((m[0] + m[4] + m[8] - 1) / 2, -1, 1)); if (g < 1e-5) return m;
      let a = [m[5] - m[7], m[6] - m[2], m[1] - m[3]]; if (g > 3.1) { const d = [m[0], m[4], m[8]], i = d.indexOf(Math.max(...d)), b = [0, 1, 2].map(k => (m[3 * i + k] + m[3 * k + i]) / 2 + (k === i ? 1 : 0)); a = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < 0 ? b.map(x => -x) : b; }
      const [x, y, z] = unit(a), c = Math.cos(g * t), n = Math.sin(g * t), o = 1 - c; return [c + x * x * o, x * y * o + z * n, x * z * o - y * n, x * y * o - z * n, c + y * y * o, y * z * o + x * n, x * z * o + y * n, y * z * o - x * n, c + z * z * o]; };
    // the smooth bean that the trunk's skin melts out of: an arc through the middle of the trunk. shaders.js holds the same shape
    let bean = null; const mid = root.find(e => e.s0 + e.L >= chains[0].len / 2) || root[root.length - 1], [s0, s1] = chains[0].ends;
    function shape(T, f, p) { // f and p: turn and place of the middle segment
      const w = 1 - ease((T - .16) / .5); if (w <= 0) return null; let L = 0, turn = 0, y = 0, z = 0; for (const e of root) { const s = S[e.id], l = e.L * s[0]; L += l; turn += young.age[e.id].turn * (1 - young.age[e.id].m) * Math.PI / 180; y += avg(e.w) * s[1] * l; z += avg(e.h) * s[2] * l; }
      const x = (chains[0].len / 2 - mid.s0) * S[mid.id][0]; return { w, L, bend: turn / L, y: y / L * 1.2, z: z / L * 1.2, M: [p[0] + f[0] * x, p[1] + f[1] * x, p[2] + f[2] * x], X: f.slice(0, 3), Y: f.slice(3, 6), Z: f.slice(6, 9) };
    }
    function onBean(s, a, r) { // the point at length s along the trunk and angle a around it, r of the way out from the middle
      const b = bean, u = clamp((s - s0) / (s1 - s0), 0, 1), t = (u - .5) * b.L, k = Math.max(b.bend, 1e-6), q = k * t, c = Math.cos(q), n = Math.sin(q), v = Math.sqrt(Math.max(0, 1 - Math.abs(2 * u - 1) ** 2.3)) * (1.1 - .2 * u) * r, y = Math.sin(a) * b.y * v, z = Math.cos(a) * b.z * v, h = n / k + n * z, d = -(1 - c) / k + c * z;
      return [0, 1, 2].map(i => b.M[i] + b.X[i] * h + b.Y[i] * y + b.Z[i] * d);
    }
    // play: { w: how far a learned move has taken over, 0 to 1, angles: flex, swing and twist of every segment, root: place and turn of the first segment, size, off, yaw, pitch, roll }
    const self = { planted: planted.size > 1, spine: root.map(e => e.id), front: a0, back: a1, /* the first and the last segment of the trunk that carry legs, -1 without legs */ pose(time, amt, play, young1) {
      if (young1) { mature(young1.T, time); amt *= ease((young1.T - .55) / .45); } else { S = one; size = 1; reeled = false; if (play && play.reel) { reeled = true; const k = 1 - (1 - play.reel.k) * play.w, m = .3 + .7 * Math.min(1, 2.5 * k); S = one.slice(); for (const i of play.reel.ids) S[i] = [k, m, m]; } /* a tongue that is drawn in */ }
      const pw = play ? play.w : 0; amt *= 1 - pw;
      for (const e of els) {
        const c = e.ch, r = rel[e.id]; let f = 0, s = 0, tw = 0; const j = e.S;
        if (amt && !planted.has(c.id) && (c.host || a0 < 0 || e.k <= a0 || e.k > a1)) {
          const n = c.els.length, q = e.k / n, lim = (v, g) => Math.max(-g[1], Math.min(g[1], v)) * .8, sw = Math.min(j.swing[1], -j.swing[0]), fl = Math.min(j.flex[1], -j.flex[0]);
          if (n > 3 && !flap[c.id]) { s = lim(Math.sin(time * 1.1 - e.k * Math.min(.7, 7 / n) + c.id) * 26 / n * (.4 + q), [0, sw]); f = lim(Math.sin(time * .8 - e.k * Math.min(.6, 6 / n) + c.id * 2) * 14 / n, [0, fl]); if (!c.host && e.k <= 1) { s *= .5; f = lim(Math.sin(time * .7) * 2.2, [0, fl]); } if (c.median && c.host) s *= .8; if (c.median && !c.host && e.k === 0) s = f = 0; }
          else if (flap[c.id]) f = lim(Math.sin(time * 1.5 - e.k * .5) * (e.k ? 14 / n : 8), [0, Math.max(fl, e.k ? 4 : 8)]);
          else if (n <= 3 && c.host && !c.hard && e.k === 0) { s = lim(Math.sin(time * .9 + c.id * 1.7) * 2.5, [0, sw]); f = lim(Math.sin(time * 1.2 + c.id) * 2, [0, fl]); }
          f *= amt; s *= amt;
        }
        if (pw) { const i = 3 * e.id; f += play.angles[i] * pw; s += play.angles[i + 1] * pw + (e.curl || 0) * (1 - pw); tw = play.angles[i + 2] * pw; }
        if (young1) { const a = young.age[e.id], w = 1 - a.m; f += a.turn * w; if (!e.host && e.k) s += Math.sin(time * 3.4 - e.k * .5) * Math.min(5, 26 / c.els.length) * 4 * a.m * w; }
        const dl = f || s || tw ? Genome.rot(f, s, tw) : null;
        if (!r) { F[e.id] = e.F; P[e.id] = e.p; } else { let m = Genome.mul(F[r.P], pw ? straight[e.id] : young1 && e.k ? between(r.F, young.age[e.id].m) : r.F); if (dl) m = Genome.mul(m, dl); const z = S[r.P], d = Genome.app(F[r.P], [r.p[0] * z[0], r.p[1] * z[1], r.p[2] * z[2]]); F[e.id] = m; P[e.id] = [P[r.P][0] + d[0], P[r.P][1] + d[1], P[r.P][2] + d[2]]; }
      }
      // hold the shoulders still so planted feet stay planted
      const A = root[anchor], T = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]], hold = young1 ? lie(A) : A.F, still = Genome.mul(hold, T(F[A.id])), cp = Genome.app(still, P[A.id]), rest = [A.p[0] - cp[0], A.p[1] - cp[1], A.p[2] - cp[2] + (young1 ? young1.lift || 0 : 0)]; let C = still, co = rest;
      if (pw) { // a move places the head end instead
        const q = play.root, D = Math.PI / 180, a = (q[3] + play.roll) * D, b = (q[4] + play.pitch) * D, g = (q[5] + play.yaw) * D, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g), M = [cg * cb, sg * cb, -sb, cg * sb * sa - sg * ca, sg * sb * sa + cg * ca, cb * sa, cg * sb * ca + sg * sa, sg * sb * ca - cg * sa, cb * ca], p0 = root[0].p, L = M.map((x, i) => still[i] * (1 - pw) + x * pw);
        const X = unit(L.slice(0, 3)), y = L.slice(3, 6), d = X[0] * y[0] + X[1] * y[1] + X[2] * y[2], Y = unit([y[0] - d * X[0], y[1] - d * X[1], y[2] - d * X[2]]); C = [...X, ...Y, X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
        const h = Genome.app(still, p0), k = Genome.app(C, p0), to = [0, 1, 2].map(i => (h[i] + rest[i]) * (1 - pw) + (p0[i] + q[i] * play.size + play.off[i]) * pw); co = [to[0] - k[0], to[1] - k[1], to[2] - k[2]];
      }
      bean = null; if (young1) { const f = Genome.mul(C, F[mid.id]), p = Genome.app(C, P[mid.id]); bean = shape(young1.T, f, [p[0] + co[0], p[1] + co[1], p[2] + co[2]]); } const shift = [];
      if (pw && play.loose) { // loose parts lag behind, and carry whatever hangs from them along
        const L = play.loose, F0 = F.slice(), moved = []; for (const e of els) {
          const i = e.id, r = rel[i], g = r && L.weight(i); if (!r || !g && !moved[r.P]) continue; let f = F[i];
          if (moved[r.P]) { f = Genome.mul(F[r.P], Genome.mul(T(F0[r.P]), F0[i])); const d = Genome.app(F[r.P], r.p); P[i] = [P[r.P][0] + d[0], P[r.P][1] + d[1], P[r.P][2] + d[2]]; }
          if (g) { const p = Genome.app(C, P[i]), W = Genome.mul(C, f), M = L.follow(i, W, [p[0] + co[0], p[1] + co[1], p[2] + co[2]]); f = Genome.mul(T(C), Genome.mul(M, W)); } F[i] = f; moved[i] = 1;
        } L.done();
      }
      const br = amt * (.5 + .5 * Math.sin(time * 1.9)) * .022;
      for (const e of els) {
        const f = Genome.mul(C, F[e.id]), pp = Genome.app(C, P[e.id]), p = [pp[0] + co[0], pp[1] + co[1], pp[2] + co[2]], b = (!e.host && e.S.tis.cavity > .25 ? 1 + br : 1) * (1 + (pw && play.fat ? pw * play.fat[e.id] : 0) /* what it swallows */ + (play && play.bulk ? play.bulk[e.id] : 0) /* thin from hunger, or a full belly */), z = S[e.id], g = [f[0] * z[0], f[1] * z[0], f[2] * z[0], f[3] * b * z[1], f[4] * b * z[1], f[5] * b * z[1], f[6] * b * z[2], f[7] * b * z[2], f[8] * b * z[2]];
        if (bean && e.host) { // limbs, and all that grows on them, keep their place on the bean's surface
          const c = e.ch; if (!e.k) { if (e.host.host) shift[c.id] = shift[e.host.ch.id]; else { const at = onBean(...inTrunk(e.host, e.p)); shift[c.id] = at.map((v, i) => (v - p[i]) * bean.w); } } for (let i = 0; i < 3; i++) p[i] += shift[c.id][i];
        }
        const m = Genome.mul(g, T(e.F)), q = Genome.app(m, e.p), o = e.id * 12; out.set([m[0], m[3], m[6], p[0] - q[0], m[1], m[4], m[7], p[1] - q[1], m[2], m[5], m[8], p[2] - q[2]], o);
      }
      if (young1) pins.forEach(({ e, c }, i) => { // eyes stay round, and sit on the skin
        const o = e.id * 12, n = (256 + i) * 12, f = Genome.mul(C, F[e.id]), z = S[e.id], k = Math.sqrt(z[1] * z[2]) * (.3 + .7 * ease((young1.T - .06) / .42)), m = Genome.mul(f.map(x => x * k), T(e.F)); let p = [0, 1, 2].map(j => out[o + 4 * j] * c[0] + out[o + 4 * j + 1] * c[1] + out[o + 4 * j + 2] * c[2] + out[o + 4 * j + 3]);
        if (bean) p = V.mix(p, onBean(...inTrunk(e, c)), bean.w); const q = Genome.app(m, c); out.set([m[0], m[3], m[6], p[0] - q[0], m[1], m[4], m[7], p[1] - q[1], m[2], m[5], m[8], p[2] - q[2]], n);
      });
      if (pw && play.tuck > .001) { // the soft body shrinks into its shell, and the shell settles on the ground
        const c0 = els[play.shell].ch, inside = e => { for (let c = e.ch; c; c = c.host && c.host.ch) if (c === c0) return true; return false; }, w = play.tuck * pw, k = 1 - .86 * w, at = self.tip(play.shell, .6), low = (f, rest) => els.reduce((m, e) => f(e) ? Math.min(m, (rest ? Math.min(e.p[2], e.q[2]) : Math.min(self.tip(e.id, 0)[2], self.tip(e.id, 1)[2])) - .8 * Math.max(e.w[1], e.h[1])) : m, 1e9), fall = (low(inside) - low(() => true, true)) * w;
        for (const e of els) { const o = e.id * 12; if (!inside(e)) for (let i = 0; i < 3; i++) { for (let j = 0; j < 4; j++) out[o + 4 * i + j] *= k; out[o + 4 * i + 3] += at[i] * (1 - k); } out[o + 11] -= fall; }
      }
      return out;
    },
    // where a point of a segment is in the last pose: f runs from its start to its end
    tip(i, f) { const e = els[i] || els[0], o = e.id * 12, x = [0, 1, 2].map(k => e.p[k] + (e.q[k] - e.p[k]) * f); return [0, 1, 2].map(k => out[o + 4 * k] * x[0] + out[o + 4 * k + 1] * x[1] + out[o + 4 * k + 2] * x[2] + out[o + 4 * k + 3]); },
    // points around the whole body in the last pose, for framing
    points() {
      const P = []; if (S !== one && !reeled) { // growing: the skin itself, so that the body rests on the ground
        for (const e of els) for (const f of [0, 1]) for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, y = Math.sin(a) * Genome.stat(e.w, f), z = Math.cos(a) * Genome.stat(e.h, f), o = e.id * 12, x = [0, 1, 2].map(k => e.p[k] + e.F[k] * e.L * f + e.F[3 + k] * y + e.F[6 + k] * z), q = [0, 1, 2].map(k => out[o + 4 * k] * x[0] + out[o + 4 * k + 1] * x[1] + out[o + 4 * k + 2] * x[2] + out[o + 4 * k + 3]); P.push(bean && !e.host ? V.mix(q, onBean(e.s0 + f * e.L, a, 1), bean.w) : q); }
        return P;
      }
      for (const e of els) { const r = Math.max(e.w[1], e.h[1]); for (const f of [0, 1]) { const p = self.tip(e.id, f); for (let a = 0; a < 3; a++) for (const s of [-r, r]) { const q = p.slice(); q[a] += s; P.push(q); } } } return P; }, count: els.length, parts, joints: els.map(e => [Math.max(-e.S.swing[0], e.S.swing[1]), Math.max(-e.S.flex[0], e.S.flex[1])]), get size() { return size; }, grown: i => young && S !== one && !reeled ? young.age[i].m : 1, get bean() { const b = bean; return b && { uBean: new Float32Array([...b.M, b.w, ...b.X, b.L, ...b.Y, b.y, ...b.Z, b.z]), uEnds: [s0, s1, Math.max(b.bend, 1e-6)] }; } };
    return self;
  }
  // growing up on the ground, for everyone who shows it: how much a body has to be lifted at each of n + 1 stages so that the lowest part of it lies on the ground, and in the end stands there as the finished one does. Without this it hangs in the air until its legs are there, because it grows around its shoulders. floats: the middle stays where it is instead. see: is given the points of each stage
  const GROW = 3.7 /* seconds from a bean to the finished body */, even = L => { for (let k = 0; k < 4; k++) L = L.map((v, i) => i && i < L.length - 1 ? (L[i - 1] + 2 * v + L[i + 1]) / 4 : v); return L; };
  function rise({ rig, ground }, floats, see, n = 44) {
    const z = []; for (let i = 0; i <= n; i++) { rig.pose(0, 0, null, { T: i / n }); const P = rig.points(), h = P.map(p => p[2]), lo = Math.min(...h); z.push(floats ? (lo + Math.max(...h)) / 2 : lo); if (see) see(P); }
    const low = floats ? z[n] : ground; return even(z.map((v, i) => low + (z[n] - low) * smooth(.5, 1, i / n) - v));
  }
  const at = (L, T) => { const q = clamp(T, 0, 1) * (L.length - 1), i = Math.min(L.length - 2, Math.floor(q)); return L[i] + (L[i + 1] - L[i]) * (q - i); }; // the value at stage T
  // the skin of a young body: soft at first, and its drawings come in as it fills out
  const tender = (L, T) => { const k = smooth(.45, .92, T); return { fresh: .85 * (1 - smooth(.2, .8, T)), look: { ...L, pebbles: L.pebbles * smooth(.4, .9, T), marks: L.marks * k, emblem: L.emblem * k, mottle: L.mottle * k, relief: L.relief * k, veins: L.veins * smooth(.3, .8, T), detail: L.detail * smooth(.25, .85, T) } }; };
  return { build, GROW, rise, even, at, tender };
})();
if (typeof module !== 'undefined') module.exports = Body;
