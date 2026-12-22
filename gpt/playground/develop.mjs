// Genome language v3: parser and development (text -> elements in space).
// Conventions: x runs head to tail, z is up, units are metres.
const Genome = (() => {
  const TIS = ['bone', 'muscle', 'cavity', 'fat', 'wall', 'shell'];
  const DEF = {
    seg: () => ({ len: 1, w: [.3, .3, .3, .3], h: null, sq: 2, arc: [0, 0, 0], tis: { bone: 0, muscle: .25, cavity: .45, fat: 0, wall: .3, shell: 0, dense: .2, turgor: .5 }, flex: [-20, 20], swing: [-20, 20], twist: [0, 0], rest: [0, 0, 0], skin: null }),
    bud: () => ({ sel: 'all', sides: 'both', fan: [1, 0, 0], along: .5, around: 90, depth: 0, lean: 0, cant: 0, roll: 0, scale: 1, grade: [1, 0], onset: .1, span: .4, grow: .25, row: null, parts: [] }),
    vary: () => ({ sel: 'all', side: 'any', mode: 'host', scale: 1, len: 1, girth: 1, flat: 1, along: 0, around: 0, lean: 0, cant: 0, bend: 0, swap: [], omit: false }),
    mus: () => ({}),
    org: () => ({ sel: 'all', sides: 'mid', mode: 'each', along: .5, around: 0, depth: .5, vol: .05, eff: .5, spec: {}, feeds: [] }),
    web: () => ({ to: 'next', from: 0, upto: 1, reach: .5, around: 0, slack: .3, thick: .2, skin: null }),
    skin: () => ({ cover: 'bare', grain: 0, relief: 0, perm: .3, clear: 0, gloss: .1, hue: 100, sat: .3, lum: .5, shade: 0 }),
    mark: () => ({ form: 'stripe', count: 3, width: .3, phase: 0, sharp: .5, jitter: 0, hue: 30, sat: .6, lum: .5, alpha: 1, where: null })
  };
  const HEAD = { skin: 0, seg: 0, bud: 1, vary: 1, mus: 2, org: 2, web: 1, mark: 1 };
  const GROUPS = { seg: ['shape', 'tissue', 'joint', 'skin'], bud: ['where', 'site', 'time', 'row', 'part'], vary: ['where', 'size', 'pose', 'swap', 'omit'], mus: ['build', 'fibre'], org: ['where', 'site', 'body', 'spec', 'feeds'], web: ['span', 'sheet', 'skin'], skin: ['cover', 'coat', 'tone'], mark: ['form', 'ink', 'where'] };
  // clamps used by the canonical form
  const LIM = { len: [.05, 8], w: [.01, 4], h: [.01, 4], sq: [1, 6], arc: [-45, 45], rest: [-90, 90], depth: [0, 1], lean: [-90, 90], cant: [-90, 90], roll: [-180, 180], onset: [0, .9], span: [0, 8], grow: [.05, .6], vol: [0, 1], eff: [0, 1], from: [0, 1], upto: [0, 1] };
  const num = s => /^-?(\d+\.?\d*|\.\d+)$/.test(s);
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const isSel = s => /^(all|-?\d+|-?\d+\.\.-?\d+(\/\d+)?|[\d.]+%\.\.[\d.]+%)$/.test(s);

  function readFields(o, t, kind) {
    for (let i = 0; i < t.length;) {
      const f = t[i++]; let v = [];
      while (i < t.length && num(t[i])) v.push(+t[i++]);
      if (!v.length) {
        if (i >= t.length) throw Error(`"${f}" has no value`);
        const s = t[i++], r = /^(-?[\d.]+)\.\.(-?[\d.]+)$/.exec(s);
        if (!r && !['stuff', 'to', 'along'].includes(f)) throw Error(`"${f}" needs a number, found "${s}"`);
        o[f] = r ? [clamp(+r[1], -170, 0), clamp(+r[2], 0, 170)] : s; continue;
      }
      const L = kind === 'vary' ? (['scale', 'len', 'girth', 'flat'].includes(f) ? [.2, 5] : null) : f === 'scale' ? [.05, 2] : f === 'around' ? [0, 180] : LIM[f];
      if (L) v = v.map(x => clamp(x, L[0], L[1]));
      const many = f === 'w' || f === 'h' ? 4 : f === 'arc' || f === 'rest' ? 3 : f === 'grade' ? 2 : 1;
      if (many > 1 && v.length === 1) v = Array(many).fill(v[0]);
      if (v.length !== many) throw Error(`"${f}" wants ${many} value${many > 1 ? 's' : ''}, found ${v.length}`);
      o[f] = many > 1 ? v : v[0];
    }
  }

  function parse(text) {
    const G = { name: 'unnamed', size: .01, ins: [] }; let cur = null, seen = false;
    text.replace(/\r/g, '').split('\n').forEach((raw, n) => {
      const l = raw.split('#')[0].trimEnd(); if (!l.trim()) return;
      const t = l.trim().split(/\s+/);
      try {
        const flush = !/^\s/.test(l);
        if (flush && t[0] === 'genome') { G.name = t[1] || 'unnamed'; seen = true; return; }
        if (flush && t[0] === 'size') { G.size = clamp(+t[1] || .01, .0005, .5); return; }
        const top = flush && Object.hasOwn(HEAD,t[0]) && t.length > 1;
        if (top) {
          let a = t.slice(2); const off = a[0] === 'off'; if (off) a = a.slice(1);
          if (a.length < HEAD[t[0]]) throw Error(`"${t[0]} ${t[1]}" is missing its ${t[0] === 'org' ? 'type or host' : 'target'}`);
          cur = Object.assign(DEF[t[0]](), { kind: t[0], id: t[1], off, args: a }); G.ins.push(cur); return;
        }
        if (!cur) throw Error('expected "genome", "size" or an instruction');
        const g = t[0], a = t.slice(1), k = cur.kind;
        if (!GROUPS[k].includes(g)) throw Error(`"${g}" is not a group of "${k}"`);
        if (g === 'where' && k === 'mark') cur.where = [a[0], a[1] || 'all'];
        else if (g === 'where') {
          let b = a; const f = a.indexOf('fan');
          if (f >= 0) { const q = a.slice(f + 1).map(Number); cur.fan = [clamp(Math.round(q[0] || 1), 1, 16), q[1] || 0, q[2] || 0]; b = a.slice(0, f); }
          if (b[0]) { if (!isSel(b[0])) throw Error(`"${b[0]}" is not a selector`); cur.sel = b[0]; }
          if (b[1]) cur[k === 'vary' ? 'side' : 'sides'] = b[1];
          if (b[2]) cur.mode = b[2];
        }
        else if (g === 'tissue') { readFields(cur.tis, a); const s = TIS.reduce((m, x) => m + cur.tis[x], 0) || 1; TIS.forEach(x => cur.tis[x] /= s); }
        else if (g === 'skin') cur.skin = a[0];
        else if (g === 'row') cur.row = a[0];
        else if (g === 'part') {
          const p = { seg: a[0], n: 1, taper: [1, 1], bulge: 0 };
          for (let i = 1; i < a.length;) {
            if (/^x\d+$/.test(a[i])) p.n = clamp(+a[i++].slice(1), 1, 60);
            else if (a[i] === 'taper') { p.taper = [clamp(+a[i + 1], .2, 3), clamp(+a[i + 2], .2, 3)]; i += 3; }
            else if (a[i] === 'bulge') { p.bulge = clamp(+a[i + 1], -.5, 1); i += 2; }
            else throw Error(`"${a[i]}" is not part of "part"`);
          }
          if (cur.parts.length < 6) cur.parts.push(p);
        }
        else if (g === 'swap') for (let i = 0; i + 1 < a.length; i += 2) cur.swap.push([a[i], a[i + 1]]);
        else if (g === 'omit') cur.omit = true;
        else if (g === 'feeds') cur.feeds = a;
        else if (g === 'spec') readFields(cur.spec, a);
        else if (g === 'cover' || g === 'form') { cur[g] = a[0]; readFields(cur, a.slice(1)); }
        else readFields(cur, a, k);
      } catch (e) { throw Error(`Line ${n + 1}: ${e.message}`); }
    });
    if (!seen) throw Error('This does not look like a genome. The first line should read "genome <name> lang 3".');
    for (const i of G.ins) { if (i.kind === 'seg' && !i.h) i.h = i.w.slice(); if (i.kind === 'bud' && !i.row) i.row = i.id; }
    return G;
  }

  function pick(s, n) {
    const r = new Set();
    if (s === 'all') { for (let i = 0; i < n; i++) r.add(i); return r; }
    if (s.includes('%')) {
      const [a, b] = s.replace(/%/g, '').split('..').map(x => x / 100);
      for (let i = 0; i < n; i++) { const p = n > 1 ? i / (n - 1) : .5; if (p >= a - 1e-9 && p <= b + 1e-9) r.add(i); }
      return r;
    }
    let m = 1; if (s.includes('/')) { const q = s.split('/'); s = q[0]; m = Math.max(1, +q[1]); }
    let [a, b] = s.includes('..') ? s.split('..').map(Number) : [+s, +s];
    if (a < 0) a += n; if (b < 0) b += n;
    if (a < 0) a = (a % m + m) % m;
    for (let i = a; i <= Math.min(b, n-1); i += m) r.add(i);
    return r;
  }

  // ---- small 3x3 helpers, column-major
  const D = Math.PI / 180;
  const mul = (a, b) => { const o = Array(9); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]; return o; };
  const app = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
  const rot = (f, s, t) => {
    const cf = Math.cos(f * D), sf = Math.sin(f * D), cs = Math.cos(s * D), ss = Math.sin(s * D), ct = Math.cos(t * D), st = Math.sin(t * D);
    return mul(mul([cf, 0, -sf, 0, 1, 0, sf, 0, cf], [cs, ss, 0, -ss, cs, 0, 0, 0, 1]), [1, 0, 0, 0, ct, st, 0, -st, ct]);
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const sc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const stat = (v, x) => { const q = clamp(x, 0, 1) * 3, i = Math.min(2, Math.floor(q)); return v[i] + (v[i + 1] - v[i]) * (q - i); };
  const ell = (w, h, c, s) => 1 / Math.hypot(s / w, c / h);

  // opts.curl bends long, straight bodies sideways within their joint range (display only)
  function develop(G, opts = {}) {
    const notes = [], els = [], chains = [];
    const on = k => G.ins.filter(i => i.kind === k && !i.off);
    const segs = Object.create(null); G.ins.forEach(i => { if (i.kind === 'seg') segs[i.id] = i; });
    const buds = on('bud'), vs = on('vary'), skins = {}; G.ins.forEach(i => { if (i.kind === 'skin') skins[i.id] = i; });
    const roots = buds.filter(b => b.args[0] === '-');
    if (roots.length !== 1) throw Error(roots.length ? 'This genome has more than one root growth rule.' : 'This genome has no active root growth rule (a "bud" hosted on "-").');
    const byHost = Object.create(null); buds.forEach(b => (byHost[b.args[0]] ??= []).push(b));
    const makes = b => [...b.parts.map(p => p.seg), ...vs.filter(v => v.args[0] === b.id).flatMap(v => v.swap.map(s => s[1]))];
    const safe = new Set();
    function cyc(s, st) {
      if (safe.has(s)) return false;
      if ((byHost[s] || []).some(b => makes(b).some(m => st.includes(m) || cyc(m, [...st, m])))) return true;
      safe.add(s);
      return false;
    }
    if (Object.keys(segs).some(s => cyc(s, [s]))) throw Error('A segment module grows itself, directly or through another rule, so this body would never finish.');

    function chain(b, host, F0, pos, unit, tauB, side, fan, extra, median, depth, sk) {
      const sz = { scale: 1, len: 1, girth: 1, flat: 1 };
      for (const v of extra) for (const k in sz) sz[k] *= v[k];
      unit *= sz.scale;
      const swap = Object.fromEntries(extra.flatMap(v => v.swap)), N = b.parts.reduce((s, p) => s + p.n, 0);
      const own = vs.filter(v => v.args[0] === b.id && v.mode === 'own'), ch = { id: chains.length, els: [], host, bud: b, side, fan, median, sk, depth };
      const curl = !host && opts.curl && N >= 16;
      let k = 0, F = F0, prev = null, along = 0;
      outer: for (const p of b.parts) for (let i = 0; i < p.n; i++) {
        if (els.length > 256) break outer;
        let m = swap[p.seg] || p.seg, l = 1, g = 1, fl = 1, bend = 0;
        for (const v of own) if ((v.side === 'any' || v.side === side) && pick(v.sel, N).has(k)) { l *= v.len; g *= v.girth; fl *= v.flat; bend += v.bend; const s = v.swap.find(x => x[0] === m); if (s) m = s[1]; }
        const S = segs[m]; if (!S) { notes.push(`"${b.id}" asks for a segment "${m}" that is not in the genome.`); break outer; }
        const tau = tauB + (1 - tauB) * b.span * k / N, mat = (1 - tau) / b.grow; if (mat < .15) break outer;
        const gk = Math.min(mat, 1), q = p.n > 1 ? i / (p.n - 1) : 0;
        if (k > 0) {
          const a = prev.S.arc, r = S.rest;
          F = mul(F, median ? mul(rot(a[0], 0, 0), rot(r[0] + bend, 0, 0)) : mul(rot(...a), rot(r[0] + bend, r[1], r[2])));
          if (curl) {
            const w = Math.min(S.swing[1], -S.swing[0]), ramp = clamp((k - 5) / 5, 0, 1), sweep = 300 / N * 1.35;
            F = mul(F, rot(0, clamp(Math.sin((k - 4) / (N - 4) * Math.PI * 2 * 1.12 + .5) * sweep * ramp, -w * .8, w * .8), 0));
          }
        }
        const e = { id: els.length, S, mod: m, bud: b, side, host, prev, k, i, n: p.n, ch, gk, tau, F, median, depth, unit: unit * gk };
        e.L = e.unit * S.len * (1 + (p.taper[0] - 1) * q) * l * sz.len;
        const gg = (1 + (p.taper[1] - 1) * q) * (1 + p.bulge * Math.sin(Math.PI * q)) * g * sz.girth * e.unit;
        e.w = S.w.map(x => x * gg); e.h = S.h.map(x => x * gg * fl * sz.flat);
        e.p = pos; pos = add(pos, F, e.L); e.q = pos; e.s0 = along; along += e.L;
        els.push(e); ch.els.push(e); prev = e; k++;
      }
      if (ch.els.length) { ch.len = along; chains.push(ch); }
    }
    chain(roots[0], null, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0], G.size, 0, 'mid', 0, [], true, 1, [0, 0, 0]);
    for (let j = 0; j < els.length && els.length <= 256; j++) {
      const h = els[j];
      for (const b of byHost[h.mod] || []) {
        if (!pick(b.sel, h.n).has(h.i) || h.depth >= 5) continue;
        for (const side of b.sides === 'both' ? ['left', 'right'] : [b.sides]) {
          const hv = vs.filter(v => v.args[0] === b.id && v.mode === 'host' && (v.side === 'any' || v.side === side) && pick(v.sel, h.n).has(h.i));
          if (hv.some(v => v.omit)) continue;
          const [nf, fa, fr] = b.fan;
          for (let f = 0; f < nf; f++) {
            let { along, around, depth, lean, cant, roll } = b; const cap = along === 'A' || along === 'P';
            for (const v of hv) { around += v.around; lean += v.lean; cant += v.cant; if (!cap) along = clamp(along + v.along, 0, 1); }
            const med = h.median && side === 'mid' && nf === 1;
            if (med) { around = around < 90 ? 0 : 180; cant = roll = 0; }
            if (nf > 1) { if (!fa && !fr) around += f * (side === 'mid' ? 360 : 180) / nf; else { around += f * fr; if (!cap) along = Math.min(along + f * fa, 1); } }
            const H = side === 'left' ? [h.F[0], h.F[1], h.F[2], -h.F[3], -h.F[4], -h.F[5], h.F[6], h.F[7], h.F[8]] : h.F;
            const s = Math.sin(around * D), c = Math.cos(around * D), r = [0, s, c], t = [0, c, -s], cl = Math.cos(lean * D), sl = Math.sin(lean * D);
            let d, z, bp;
            if (cap) {
              const P = along === 'P', n = [P ? 1 : -1, 0, 0]; d = add(sc(n, cl), r, sl); z = add(sc(r, cl), n, -sl);
              const rad = ell(h.w[P ? 3 : 0], h.h[P ? 3 : 0], c, s); bp = add([P ? h.L : 0, 0, 0], r, rad * sl * (1 - depth)); bp = add(bp, n, -depth * Math.min(h.L, rad));
            } else {
              const cc = Math.cos(cant * D), cs = Math.sin(cant * D), r2 = add(sc(r, cc), t, cs), t2 = add(sc(t, cc), r, -cs);
              d = add(sc(r2, cl), [1, 0, 0], sl); z = med ? add(sc(r2, sl), [1, 0, 0], -cl) : sc(t2, -1);
              const rad = ell(stat(h.w, along), stat(h.h, along), c, s); bp = add([h.L * along, 0, 0], r, rad * (1 - depth));
            }
            const F = mul([...d, ...cross(z, d), ...z], rot(0, 0, roll));
            const q = h.n > 1 ? h.i / (h.n - 1) : 0, gr = (1 + (b.grade[0] - 1) * q) * (1 + b.grade[1] * Math.sin(Math.PI * q));
            chain(b, h, mul(H, F), add(h.p, app(H, bp)), h.unit * b.scale * gr, h.tau + b.onset * (1 - h.tau), side, f, hv, med, h.depth + 1, [cap ? (along === 'P' ? 1 : 0) : along, around]);
          }
        }
      }
    }
    if (els.length > 256) { notes.push('This body passes the 256-segment limit; the last segments were left out.'); els.length = 256; for (const c of chains) c.els = c.els.filter(e => e.id < 256); }
    const live = chains.filter(c => c.els.length); live.forEach((c, i) => c.id = i);

    const orgs = [];
    for (const o of on('org')) for (const e of els) if (e.mod === o.args[1] && pick(o.sel, e.n).has(e.i))
      for (const sd of o.sides === 'both' ? ['left', 'right'] : [o.sides]) orgs.push({ o, e, side: sd, type: o.args[0] });
    const brains = orgs.filter(x => x.type === 'brain').length;
    if (brains !== 1) notes.push(`A living body needs exactly one brain. This one has ${brains || 'none'}.`);
    if (!orgs.some(x => x.type === 'mouth')) notes.push('This body has no mouth.');

    // membranes: pairs of rails, each { ch, from, upto }
    const panels = [];
    for (const w of on('web')) {
      if (panels.length > 512) throw Error("Too many membranes");
      const rows = w.args[0].split(','), R = live.filter(c => c.host && rows.includes(c.bud.row)), gp = new Map();
      const put = (key, c) => gp.has(key) ? gp.get(key).push(c) : gp.set(key, [c]);
      if (w.to === 'next') {
        R.forEach(c => put(c.host.ch.id + c.side, c));
        for (const g of gp.values()) { g.sort((a, b) => a.host.k - b.host.k || a.sk[0] - b.sk[0] || a.fan - b.fan || a.sk[1] - b.sk[1]); for (let i = 1; i < g.length; i++) panels.push({ w, a: g[i - 1], b: g[i] }); }
      } else if (w.to === 'ring') {
        R.forEach(c => put(c.host.id, c)); const an = c => c.side === 'left' ? 360 - c.sk[1] : c.sk[1];
        for (const g of gp.values()) if (g.length > 2) { g.sort((a, b) => an(a) - an(b)); g.forEach((c, i) => panels.push({ w, a: c, b: g[(i + 1) % g.length] })); }
      } else if (w.to === 'mirror') {
        for (const a of R) for (const b of R) if (a.side === 'right' && b.side === 'left' && a.host === b.host && a.bud === b.bud && a.fan === b.fan) panels.push({ w, a, b });
      } else R.forEach(c => panels.push({ w, a: c, b: null }));
    }
    return { G, els, chains: live, orgs, panels, skins, notes: [...new Set(notes)], marks: on('mark') };
  }
  return { parse, develop, pick, mul, app, rot, stat };
})();
export default Genome
