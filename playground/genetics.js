// Breeding, after sections 5.5 to 7.7 of the genetic language v3.
// read and write keep every field of a genome; study measures the body it grows; breed changes one thing about it.
const Genetics = (() => {
  const Gn = typeof Genome !== 'undefined' ? Genome : require('./genome.js');
  const KIND = ['skin', 'seg', 'bud', 'vary', 'mus', 'org', 'web', 'mark'], TIS = ['bone', 'muscle', 'cavity', 'fat', 'wall', 'shell'];
  // fields: name, type, default, low, high. l: log scale, w: four log values, n: plain, 3 and 2: vectors, r: range, a: hue, c: choice, p: leading choice, s: number or end cap
  const u = (...k) => k.map(([n, d]) => [n, 'n', d, 0, 1]);
  const T = {
    seg: { shape: [['len', 'l', 1, .05, 8], ['w', 'w', .3, .01, 4], ['h', 'w', null, .01, 4], ['sq', 'n', 2, 1, 6], ['arc', '3', 0, -45, 45]], tissue: u(['bone', 0], ['muscle', .25], ['cavity', .45], ['fat', 0], ['wall', .3], ['shell', 0], ['dense', .2], ['turgor', .5]), joint: [['flex', 'r', [-20, 20], -170, 170], ['swing', 'r', [-20, 20], -170, 170], ['twist', 'r', [0, 0], -170, 170], ['rest', '3', 0, -90, 90], ...u(['stiff', .3], ['damp', .4])] },
    bud: { site: [['along', 's', .5, 0, 1], ['around', 'n', 90, 0, 180], ['depth', 'n', 0, 0, 1], ['lean', 'n', 0, -90, 90], ['cant', 'n', 0, -90, 90], ['roll', 'n', 0, -180, 180], ['scale', 'l', 1, .05, 2], ['grade', '2', [1, 0], -.9, 9]], time: [['onset', 'n', .1, 0, .9], ['span', 'n', .4, 0, 8], ['grow', 'n', .25, .05, .6]] },
    vary: { size: ['scale', 'len', 'girth', 'flat'].map(n => [n, 'l', 1, .2, 5]), pose: [['along', 'n', 0, -1, 1], ...['around', 'lean', 'cant', 'bend'].map(n => [n, 'n', 0, -180, 180])] },
    mus: { build: [['origin', 'c', 'up1', ['up1', 'up2', 'self']], ...u(['share', .2], ['lever', .6]), ['bias', 'n', 0, -1, 1]], fibre: u(['length', .5], ['twitch', .5], ['tendon', .3]) },
    org: { site: [['along', 'n', .5, 0, 1], ['around', 'n', 0, 0, 180], ['depth', 'n', .5, 0, 1]], body: u(['vol', .05], ['eff', .5]) },
    web: { span: [['to', 'c', 'next', ['next', 'mirror', 'ring', 'host', 'free']], ['from', 'n', 0, 0, 1], ['upto', 'n', 1, 0, 1], ['reach', 'n', .5, 0, 8], ['around', 'n', 0, 0, 180], ['slack', 'n', .3, 0, 1]], sheet: u(['thick', .2], ['tension', .4], ['elastic', .6], ['perm', .1], ['tough', .5]) },
    skin: { cover: [['cover', 'p', 'bare', ['bare', 'scale', 'plate', 'bristle']], ...u(['grain', 0], ['relief', 0])], coat: u(['perm', .3], ['clear', 0], ['gloss', .1]), tone: [['hue', 'a', 100, 0, 360], ...u(['sat', .3], ['lum', .5], ['shade', 0])] },
    mark: { form: [['form', 'p', 'stripe', ['stripe', 'ring', 'spot', 'eyespot', 'blotch', 'gradient', 'edge']], ['axis', 'c', 'along', ['along']], ['count', 'n', 3, 1, 60], ...u(['width', .3], ['phase', 0], ['sharp', .5], ['jitter', 0])], ink: [['hue', 'a', 30, 0, 360], ...u(['sat', .6], ['lum', .5], ['alpha', 1])] }
  };
  const LEN = { w: 4, 3: 3, 2: 2 }, ARGS = { skin: 0, seg: 0, bud: 1, vary: 1, mus: 2, org: 2, web: 1, mark: 1 };
  const VITAL = ['brain', 'mouth', 'gut'], SENSE = ['eye', 'ear', 'chemo', 'touch', 'vibro', 'electro'], AIR = ['skinx', 'gill', 'lung'];
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b), r3 = x => { const y = Math.round(x * 1000) / 1000; return y === 0 ? 0 : y; }, sum = a => a.reduce((x, y) => x + y, 0), mean = a => a.length ? sum(a) / a.length : 0, uniq = a => [...new Set(a)];
  const isNum = s => /^-?(\d+\.?\d*|\.\d+)$/.test(s);

  // ---- text
  function fill(kind, g) { const o = {}; for (const [n, t, d] of T[kind][g]) o[n] = LEN[t] ? (d === null ? o.w.slice() : Array.isArray(d) ? d.slice() : Array(LEN[t]).fill(d)) : Array.isArray(d) ? d.slice() : d; return o; }
  function tidy(t) { // tissue shares sum to one, with at least 3% wall
    t.wall = Math.max(t.wall, .03); const s = sum(TIS.map(k => t[k])); for (const k of TIS) t[k] = r3(t[k] / s); if (t.wall < .03) t.wall = .03; const m = TIS.reduce((a, b) => t[b] > t[a] ? b : a); t[m] = r3(t[m] + 1 - sum(TIS.map(k => t[k])));
  }
  function read(text) {
    const G = { name: 'unnamed', size: .01, ins: [] }; let c = null; const seen = new Set();
    for (const raw of text.replace(/\r/g, '').split('\n')) {
      const l = raw.split('#')[0].trimEnd(); if (!l.trim()) continue; const t = l.trim().split(/\s+/);
      if (!/^\s/.test(l)) {
        if (t[0] === 'genome') { G.name = t[1] || G.name; continue; } if (t[0] === 'size') { G.size = clamp(+(+t[1]).toFixed(5) || .01, .0005, .5); continue; }
        const k = t[0]; if (!T[k]) continue; let a = t.slice(2); const off = a[0] === 'off'; if (off) a = a.slice(1);
        if (seen.has(k + ' ' + t[1])) throw Error(`Two instructions are both called "${k} ${t[1]}". Rename one to breed this genome.`); seen.add(k + ' ' + t[1]);
        c = { kind: k, id: t[1], off, args: a.slice(0, ARGS[k]) }; for (const g in T[k]) c[g] = fill(k, g);
        if (k === 'bud') Object.assign(c, { sel: 'all', sides: 'both', fan: [1, 0, 0], row: c.id, parts: [] }); if (k === 'vary') Object.assign(c, { sel: 'all', side: 'any', mode: 'host', swap: [], omit: false }); if (k === 'org') Object.assign(c, { sel: 'all', sides: 'mid', mode: 'each', spec: {}, feeds: [] });
        if (k === 'seg' || k === 'web') c.skin = null; if (k === 'mark') c.where = null; G.ins.push(c); continue;
      }
      if (!c) continue; const k = c.kind, g = t[0], a = t.slice(1);
      if (T[k][g]) {
        const o = c[g], F = T[k][g]; let i = 0, h = false; if (F[0][1] === 'p' && F[0][3].includes(a[0])) { o[F[0][0]] = a[0]; i = 1; }
        while (i < a.length) {
          const f = F.find(x => x[0] === a[i]); if (!f) { i++; continue; } const [n, ty, , lo, hi] = f; i++;
          if (ty === 'c') { if (lo.includes(a[i])) o[n] = a[i]; i++; }
          else if (ty === 'r') { const q = (a[i++] || '').split('..').map(Number), x = clamp(q[0] || 0, -170, 0), y = clamp(q[1] || 0, 0, 170); o[n] = y - x < 5 ? [0, 0] : [r3(x), r3(y)]; }
          else if (ty === 's' && /^[AP]$/.test(a[i])) o[n] = a[i++];
          else { const v = []; while (i < a.length && isNum(a[i]) && v.length < (LEN[ty] || 1)) v.push(r3(clamp(+a[i++], lo, hi))); if (!v.length) continue; o[n] = LEN[ty] ? (v.length === 1 ? Array(LEN[ty]).fill(v[0]) : v) : v[0]; if (n === 'h') h = true; }
        }
        if (g === 'shape' && !h) o.h = o.w.slice(); if (g === 'tissue') tidy(o); if (g === 'form') o.count = Math.round(o.count); if (g === 'site' && k === 'bud') o.grade[0] = Math.max(.2, o.grade[0]);
      }
      else if (g === 'skin') c.skin = a[0]; else if (g === 'row') c.row = a[0]; else if (g === 'omit') c.omit = true; else if (g === 'feeds') c.feeds = a;
      else if (g === 'where' && k === 'mark') c.where = [a[0], a[1] || 'all'];
      else if (g === 'where') { let b = a; const j = a.indexOf('fan'); if (j >= 0) { const f = a.slice(j + 1).map(Number); c.fan = [clamp(Math.round(f[0] || 1), 1, 16), r3(f[1] || 0), r3(f[2] || 0)]; b = a.slice(0, j); } if (b[0]) c.sel = b[0]; if (b[1]) c[k === 'vary' ? 'side' : 'sides'] = b[1]; if (b[2]) c.mode = b[2]; }
      else if (g === 'part') { const p = { seg: a[0], n: 1, taper: [1, 1], bulge: 0 }; for (let i = 1; i < a.length; i++) { if (/^x\d+$/.test(a[i])) p.n = clamp(+a[i].slice(1), 1, 60); else if (a[i] === 'taper') { p.taper = [a[i + 1], a[i + 2]].map(x => r3(clamp(+x || 1, .2, 3))); i += 2; } else if (a[i] === 'bulge') p.bulge = r3(clamp(+a[++i] || 0, -.5, 1)); } if (c.parts.length < 6) c.parts.push(p); }
      else if (g === 'swap') { for (let i = 0; i + 1 < a.length && c.swap.length < 4; i += 2) c.swap.push([a[i], a[i + 1]]); }
      else if (g === 'spec') for (let i = 0; i + 1 < a.length; i += 2) c.spec[a[i]] = isNum(a[i + 1]) ? r3(clamp(+a[i + 1], 0, 1)) : a[i + 1];
    }
    return G;
  }
  const same = (a, b) => Array.isArray(a) ? a.every((x, i) => x === b[i]) : a === b, fmt = x => typeof x === 'string' ? x : String(r3(x)), vec = v => v.every(x => fmt(x) === fmt(v[0])) ? fmt(v[0]) : v.map(fmt).join(' ');
  function groupText(I, g) {
    const d = fill(I.kind, g), o = I[g], s = [];
    for (const [n, t] of T[I.kind][g]) {
      if (t === 'p') { if (g === 'form' || Object.keys(d).some(k => !same(o[k], d[k]))) s.push(o[n]); continue; }
      if (n === 'h' ? vec(o.h) === vec(o.w) : same(o[n], d[n])) continue; s.push(n, t === 'r' ? o[n].map(fmt).join('..') : LEN[t] ? vec(o[n]) : fmt(o[n]));
    }
    if (g === 'cover' && s.join() === 'bare') return ''; if (g === 'shape' && !s.length) return 'shape len 1'; return s.length ? g + ' ' + s.join(' ') : '';
  }
  function write(G) {
    const L = [`genome ${G.name} lang 3`, `size ${+G.size.toFixed(5)}`], put = s => { if (s) L.push('  ' + s); };
    const ins = G.ins.slice().sort((a, b) => KIND.indexOf(a.kind) - KIND.indexOf(b.kind) || (a.id < b.id ? -1 : 1));
    for (const I of ins) {
      const k = I.kind; L.push([k, I.id, ...(I.off ? ['off'] : []), ...I.args].join(' '));
      if (k === 'bud' || k === 'vary' || k === 'org') {
        const w = [I.sel, k === 'vary' ? I.side : I.sides, ...(k === 'bud' ? [] : [I.mode])], d = { bud: ['all', 'both'], vary: ['all', 'any', 'host'], org: ['all', 'mid', 'each'] }[k]; while (w.length && w.at(-1) === d[w.length - 1]) w.pop();
        if (k === 'bud' && !same(I.fan, [1, 0, 0])) { const f = I.fan.map(fmt); while (f.length > 1 && f.at(-1) === '0') f.pop(); w.push('fan', ...f); } put(w.length ? 'where ' + w.join(' ') : '');
      }
      for (const g in T[k]) put(groupText(I, g));
      if (k === 'bud') { if (I.row !== I.id) put('row ' + I.row); for (const p of I.parts) put(`part ${p.seg}${p.n > 1 ? ' x' + p.n : ''}${same(p.taper, [1, 1]) ? '' : ' taper ' + p.taper.map(fmt).join(' ')}${p.bulge ? ' bulge ' + fmt(p.bulge) : ''}`); }
      if (k === 'vary') { if (I.swap.length) put('swap ' + I.swap.flat().join(' ')); if (I.omit) put('omit'); }
      if (k === 'org') { const s = Object.keys(I.spec).sort(); if (s.length) put('spec ' + s.map(n => n + ' ' + fmt(I.spec[n])).join(' ')); if (I.feeds.length) put('feeds ' + I.feeds.join(' ')); }
      if (I.skin) put('skin ' + I.skin); if (k === 'mark' && I.where) put('where ' + (I.where[1] === 'all' ? I.where[0] : I.where.join(' ')));
    }
    return L.join('\n') + '\n';
  }
  const canon = G => read(write(G)), get = (G, kind, id) => G.ins.find(i => i.kind === kind && i.id === id), hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; return h >>> 0; };
  const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  // ---- the body a genome grows: what is expressed, whether it could live, and what it measures
  const DENSE = { bone: 1.7, muscle: 1.06, cavity: .95, fat: .92, wall: 1.05, shell: 1.4 };
  const rgb = (h, s, l) => [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); });
  function study(G) {
    const text = write(G), d = Gn.develop(Gn.parse(text)), E = d.els, used = new Set(), use = (k, id) => used.add(k + ' ' + id), has = (k, id) => used.has(k + ' ' + id), ix = {}; for (const i of G.ins) ix[i.kind + ' ' + i.id] = i;
    const seg = id => ix['seg ' + id], ins = k => G.ins.filter(i => i.kind === k && !i.off), bad = new Map(), flag = (k, v = 1) => bad.set(k, Math.max(v, bad.get(k) || 0));
    for (const n of d.notes) if (/asks for a segment/.test(n)) flag('missing ' + n); else if (/256/.test(n)) flag('long'); if (G.ins.length > 256) flag('limit');
    for (const e of E) { use('bud', e.bud.id); use('seg', e.mod); }
    for (const c of d.chains) c.N = sum(c.bud.parts.map(p => p.n));
    for (const v of ins('vary')) { const b = ix['bud ' + v.args[0]]; if (!b || b.off) continue; if (v.mode === 'own') { if (d.chains.some(c => c.bud.id === b.id && (v.side === 'any' || v.side === c.side) && c.els.some(e => Gn.pick(v.sel, c.N).has(e.k)))) use('vary', v.id); } else if (E.some(h => h.mod === b.args[0] && h.depth < 5 && Gn.pick(b.sel, h.n).has(h.i) && Gn.pick(v.sel, h.n).has(h.i))) use('vary', v.id); }
    for (const o of d.orgs) use('org', o.o.id); for (const p of d.panels) use('web', p.w.id);
    for (const m of ins('mus')) if (has('seg', m.args[0])) use('mus', m.id);
    for (const i of G.ins) if ((i.kind === 'seg' || i.kind === 'web') && i.skin && has(i.kind, i.id)) use('skin', i.skin); for (const m of ins('mark')) if (has('skin', m.args[0]) || has('web', m.args[0])) use('mark', m.id);

    const X = [0, .125, .25, .375, .5, .625, .75, .875, 1];
    for (const e of E) { e.I = seg(e.mod); const a = X.map(x => [Gn.stat(e.w, x), Gn.stat(e.h, x)]), t = e.I.tissue; e.V = Math.PI * mean(a.map(q => q[0] * q[1])) * e.L * 1e6; e.A = 2 * Math.PI * mean(a.map(q => Math.sqrt((q[0] ** 2 + q[1] ** 2) / 2))) * e.L * 1e4; e.m = e.V * sum(TIS.map(k => t[k] * DENSE[k] * (k === 'bone' || k === 'shell' ? 1 + .4 * t.dense : 1))); e.r = mean(e.w.map((w, i) => Math.sqrt(w * e.h[i]))); e.c = e.p.map((x, i) => (x + e.q[i]) / 2); e.R = e.L / 2 + Math.max(...e.w.map((w, i) => w + e.h[i])); }
    const mass = sum(E.map(e => e.m)), vol = sum(E.map(e => e.V)), area = sum(E.map(e => e.A)), root = d.chains.find(c => !c.host), thick = sum(root.els.map(e => e.r * e.L)) / root.len;

    // could it live
    const org = t => d.orgs.filter(o => o.type === t), nb = Math.max(org('brain').length, ins('org').filter(o => o.args[0] === 'brain').length); if (org('brain').length !== 1 || nb !== 1) flag('brain', 1 + Math.abs(org('brain').length - 1));
    const guts = new Set(org('gut').map(o => o.o.id)); if (!org('mouth').some(o => ix['org ' + o.o.id].feeds.some(f => guts.has(f)))) flag('gut'); if (!d.orgs.some(o => SENSE.includes(o.type))) flag('sense');
    const load = new Map(); for (const o of d.orgs) load.set(o.e, (load.get(o.e) || 0) + ix['org ' + o.o.id].body.vol); for (const v of load.values()) if (v > 1.0001) flag('fit', v);
    let wet = 0, dry = 0; for (const o of d.orgs) if (AIR.includes(o.type)) { const I = ix['org ' + o.o.id], b = o.e.A * I.body.eff * (I.spec.area ?? .5); if (o.type === 'skinx') { const s = ix['skin ' + o.e.I.skin], p = s ? s.coat.perm : .3; wet += b * p; dry += b * p * .5; } else if (o.type === 'gill') wet += 5 * b; else dry += 5 * b; }
    const breath = Math.max(wet, dry) / mass ** .75; if (breath < 1) flag('breath', 2 - breath);
    const fat = Math.max(...E.map(e => Math.min(Math.max(...e.w), Math.max(...e.h)))); if (!org('heart').length && fat > .004) flag('transport', 1);
    const where = e => (e.host ? where(e.host) + '/' : '') + e.bud.id, cloud = e => e.cloud ||= X.flatMap(x => { const w = Gn.stat(e.w, x), h = Gn.stat(e.h, x), o = []; for (const f of [0, .5, 1]) for (let a = 0; a < (f ? 10 : 1); a++) { const q = Gn.app(e.F, [x * e.L, f * w * Math.cos(a * .6283), f * h * Math.sin(a * .6283)]); o.push([q[0] + e.p[0], q[1] + e.p[1], q[2] + e.p[2]]); } return o; });
    const into = (a, b) => { let best = 0; const F = b.F; for (const P of cloud(a)) { const v = [P[0] - b.p[0], P[1] - b.p[1], P[2] - b.p[2]], x = v[0] * F[0] + v[1] * F[1] + v[2] * F[2]; if (x <= 0 || x >= b.L) continue; const y = v[0] * F[3] + v[1] * F[4] + v[2] * F[5], z = v[0] * F[6] + v[1] * F[7] + v[2] * F[8], r = Math.hypot(y, z) + 1e-12, R = 1 / Math.hypot(y / r / Gn.stat(b.w, x / b.L), z / r / Gn.stat(b.h, x / b.L)); best = Math.max(best, Math.min(R - r, x, b.L - x)); } return best; };
    for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length; j++) {
      const a = E[i], b = E[j], sib = a.host && a.host === b.host && !a.k && !b.k, m = Math.min(a.r, b.r);
      if (sib) { if (Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]) < .25 * m && a.F[0] * b.F[0] + a.F[1] * b.F[1] + a.F[2] * b.F[2] > .97) flag('same place ' + where(a) + ' ' + where(b)); continue; }
      if (b.prev === a || a.prev === b || b.host === a && !b.k || a.host === b && !a.k || Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]) > a.R + b.R) continue; const q = Math.max(into(a, b), into(b, a)) / m; if (q > .25) flag('overlap ' + where(a) + ' ' + where(b), q);
    }

    // one feature per expressed growth rule
    const F = new Map(); for (const c of d.chains) {
      let f = F.get(c.bud.id); if (!f) F.set(c.bud.id, f = { id: c.bud.id, I: ix['bud ' + c.bud.id], host: c.host ? c.host.bud.id : null, depth: c.depth, chains: [], kids: false }); f.chains.push(c); if (c.host) { const p = F.get(c.host.bud.id); if (p) p.kids = true; }
      c.x = c.host ? (c.host.k + c.sk[0]) / c.host.ch.els.length : 0; const a = ((c.sk[1] % 360) + 360) % 360; c.a = a > 180 ? 360 - a : a;
    }
    for (const f of F.values()) { const C = f.chains, e = C.flatMap(c => c.els), v = sum(e.map(x => x.V)); Object.assign(f, { x: mean(C.map(c => c.x)), a: mean(C.map(c => c.a)), n: Math.max(...C.map(c => c.els.length)), len: mean(C.map(c => c.len)) / thick, girth: mean(e.map(x => x.r)) / thick, tis: TIS.map(k => sum(e.map(x => x.I.tissue[k] * x.V)) / v), share: v / vol, unit: mean(C.map(c => c.host ? c.host.unit : G.size)), stations: uniq(C.map(c => c.host && c.host.id)).length }); f.all = f.share; }
    for (const f of [...F.values()].sort((a, b) => b.depth - a.depth)) if (f.host && F.has(f.host)) F.get(f.host).all += f.all;
    const tally = {}; for (const e of root.els) if (e.I.skin) tally[e.I.skin] = (tally[e.I.skin] || 0) + e.A; const hide = Object.keys(tally).sort((a, b) => tally[b] - tally[a])[0] || null;
    const S = { G, text, d, E, ix, used, has, bad, F, thick, mass, vol, area, breath, hide, root, segs: E.length, limbs: d.chains.length - 1, panels: d.panels.length }; S.head = Math.max(-1, ...d.orgs.filter(o => o.type === 'brain' && o.e.ch === root).map(o => o.e.k)); S.sheet = webArea(S); S.size = extent(E); S.M = measure(S); return S;
  }
  const at = (c, f) => { let x = f * c.len; for (const e of c.els) { if (x <= e.L + 1e-12) return [0, 1, 2].map(i => e.p[i] + e.F[i] * x); x -= e.L; } return c.els.at(-1).q; };
  function webArea(S) { const by = {}; let t = 0; for (const p of S.d.panels) { const w = p.w, m = (w.from + w.upto) / 2, A = at(p.a, m), l = p.a.len * Math.max(0, w.upto - w.from), B = p.b ? at(p.b, m) : null, s = l * (B ? Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) : p.a.len * w.reach) * 1e4; by[w.id] = (by[w.id] || 0) + s; t += s; } S.webs = by; return t / S.area; }
  function extent(E) { const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (const e of E) for (const [p, r] of [[e.p, Math.max(e.w[0], e.h[0])], [e.q, Math.max(e.w[3], e.h[3])]]) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - r); hi[i] = Math.max(hi[i], p[i] + r); } return hi.map((x, i) => x - lo[i]); }

  // the nine groups of section 7.5
  const lg = (x, k = 1) => Math.log(Math.max(x, 1e-6)) * k;
  function measure(S) {
    const { E, d, ix } = S, L = d.chains.filter(c => c.host), w = k => sum(E.map(e => k(e) * e.V)) / S.vol, skins = {}; for (const e of E) skins[e.I.skin] = (skins[e.I.skin] || 0) + e.A / S.area; for (const id in S.webs) { const s = ix['web ' + id].skin; skins[s] = (skins[s] || 0) + S.webs[id] / S.area; }
    const sk = Object.entries(skins).map(([id, a]) => [ix['skin ' + id], a]).filter(x => x[0]), tot = sum(sk.map(x => x[1])) || 1, mix = f => sum(sk.map(([s, a]) => f(s) * a)) / tot, col = s => rgb(s.tone.hue, s.tone.sat, s.tone.lum), marks = S.G.ins.filter(i => i.kind === 'mark' && S.has('mark', i.id));
    const bins = Array(6).fill(0); for (const c of L) if (c.depth === 2) bins[Math.min(5, Math.floor(c.x * 6))] += 1 / Math.max(1, L.filter(q => q.depth === 2).length); const lm = f => L.length ? mean(L.map(f)) : 0, cap = {}; for (const o of d.orgs) { const I = ix['org ' + o.o.id]; cap[o.type] = (cap[o.type] || 0) + .15 + I.body.vol * I.body.eff * 2; }
    const J = e => e.I.joint, mus = S.G.ins.filter(i => i.kind === 'mus' && S.has('mus', i.id));
    return [
      [lg(S.segs, .5), lg(S.limbs + 1, .5), lg(S.panels + 1, .5)],
      [lg(S.mass, .2), lg(S.root.len / S.thick, .5), lm(c => lg(c.len / S.thick, .4)), lm(c => lg(mean(c.els.map(e => e.r)) / S.thick, .4)), w(e => lg(mean(e.w) / mean(e.h), .5))],
      [...bins, lm(c => c.a / 180), lm(c => (c.bud.lean + 90) / 180), lm(c => (c.bud.cant + 90) / 180)],
      TIS.map(k => w(e => e.I.tissue[k]) * 2),
      Object.fromEntries(Object.entries(cap)),
      [Math.sqrt(S.sheet)],
      [0, 1, 2].map(i => mix(s => col(s)[i]) * 1.5).concat([marks.length * .08, ...[0, 1, 2].map(i => marks.length ? mean(marks.map(m => rgb(m.ink.hue, m.ink.sat, m.ink.lum)[i] * m.ink.alpha)) * .4 : 0)]),
      [...['scale', 'plate', 'bristle'].map(c => mix(s => +(s.cover.cover === c))), mix(s => s.cover.grain) * .5, mix(s => s.cover.relief) * .5, mix(s => s.coat.clear), mix(s => s.coat.gloss) * .5, mix(s => s.coat.perm) * .5],
      [w(e => (J(e).flex[1] - J(e).flex[0]) / 180), w(e => (J(e).swing[1] - J(e).swing[0]) / 180), w(e => J(e).rest[0] / 60), mean(E.map(e => Math.abs(J(e).rest[1]) / 60)), w(e => J(e).stiff) * .4, lg(1 + mus.length, .2), mean(mus.map(m => m.build.share)) * .6, mean(mus.map(m => m.fibre.twitch)) * .3]
    ];
  }
  function apart(a, b) { let t = 0; a.forEach((x, i) => { const y = b[i]; let s = 0; if (Array.isArray(x)) x.forEach((v, j) => { s += Math.min(1, Math.abs(v - y[j])); }); else for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) s += .4 * Math.min(1, Math.abs((x[k] || 0) - (y[k] || 0))); t += Math.min(1, s); }); return t; }
  function seen(A, B) { // how different two bodies look from outside, 0 when they look the same
    if (A.segs !== B.segs || A.panels !== B.panels || A.limbs !== B.limbs) return 1; let m = 0; const L = Math.max(...A.size), k = Math.max(...B.size) / L;
    for (let i = 0; i < A.E.length; i++) { const a = A.E[i], b = B.E[i]; m = Math.max(m, Math.hypot(a.q[0] - b.q[0], a.q[1] - b.q[1], a.q[2] - b.q[2]) / L / .02, ...a.w.map((w, j) => Math.max(Math.abs(w - b.w[j]), Math.abs(a.h[j] - b.h[j])) / Math.max(L * .06, a.r) / .12)); const s = A.ix['skin ' + a.I.skin], t = B.ix['skin ' + b.I.skin]; if (s && t && a.A > A.area * .01) m = Math.max(m, skinGap(s, t)); }
    for (const id in A.webs) { const p = A.ix['web ' + id], q = B.ix['web ' + id]; if (q) m = Math.max(m, Math.abs(p.span.upto - q.span.upto) / .08, Math.abs(p.span.from - q.span.from) / .08, Math.abs(p.span.reach - q.span.reach) / .1, Math.abs(p.span.slack - q.span.slack) / .25, skinGap(A.ix['skin ' + p.skin], B.ix['skin ' + q.skin])); }
    const out = S => S.G.ins.filter(i => (i.kind === 'mark' && S.has('mark', i.id)) || (i.kind === 'org' && S.has('org', i.id) && ['eye', 'lamp', 'port', 'mouth'].includes(i.args[0]))).map(i => write({ name: '', size: 1, ins: [i] })).sort().join(); if (out(A) !== out(B)) m = Math.max(m, .6); return Math.min(1, m * Math.max(1, k > 1.1 || k < .9 ? 1.2 : 1) / 1);
  }
  const skinGap = (s, t) => { if (!s || !t) return s === t ? 0 : 1; const a = rgb(s.tone.hue, s.tone.sat, s.tone.lum), b = rgb(t.tone.hue, t.tone.sat, t.tone.lum); return Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / .06, s.cover.cover !== t.cover.cover ? 1 : 0, Math.abs(s.coat.clear - t.coat.clear) / .12, Math.abs(s.cover.grain - t.cover.grain) / .3, Math.abs(s.cover.relief - t.cover.relief) / .3); };
  // An embryo may not be worse than its base at anything a body needs. Bases that already break a rule can still be bred.
  const viable = (B, E) => { for (const [k, v] of E.bad) if (!B.bad.has(k) || v > B.bad.get(k) * 1.1 + .02) return false; return true; };

  // ---- comparing two bodies (section 6)
  const kin = (a, b) => { const p = a.split('~'), q = b.split('~'); if (p[0] !== q[0]) return 0; const x = p.slice(1), y = q.slice(1); return 2 ** -(x.filter(t => !y.includes(t)).length + y.filter(t => !x.includes(t)).length); };
  const ratio = (a, b, k) => Math.min(1, Math.abs(Math.log(Math.max(a, 1e-6) / Math.max(b, 1e-6))) / k);
  function cost(b, d, hosts) { return .3 * (1 - kin(b.id, d.id)) + .25 * ((hosts ? 0 : .5) + .3 * Math.min(1, Math.abs(b.x - d.x)) + .2 * Math.abs(b.a - d.a) / 180) + .2 * (ratio(b.len, d.len, 1.6) + ratio(b.girth, d.girth, 1.6)) / 2 + .15 * (ratio(b.n, d.n, 1.4) + (b.I.sides === d.I.sides ? 0 : 1) + (b.kids === d.kids ? 0 : 1) + ratio(b.chains.length, d.chains.length, 1.4)) / 4 + .1 * sum(b.tis.map((x, i) => Math.abs(x - d.tis[i]))) / 2; }
  function match(B, D) {
    const m = new Map(), back = new Map(), put = (b, d) => { m.set(d, b); back.set(b, d); }; put(B.root.bud.id, D.root.bud.id);
    for (let z = 2; z <= 6; z++) { const L = []; for (const b of B.F.values()) for (const d of D.F.values()) if (b.depth === z && d.depth === z) L.push([cost(b, d, m.get(d.host) === b.host), b.id, d.id]); L.sort((a, b) => a[0] - b[0]); for (const [c, b, d] of L) if (c < .4 && !m.has(d) && !back.has(b)) put(b, d); }
    const org = S => S.G.ins.filter(i => i.kind === 'org' && S.has('org', i.id)).map(I => { const o = S.d.orgs.find(x => x.o.id === I.id); return { I, bud: o.e.bud.id, x: (o.e.k + I.site.along) / o.e.ch.els.length }; }), bo = org(B), od = org(D), om = new Map(), ob = new Map(), L = [];
    for (const b of bo) for (const d of od) if (b.I.args[0] === d.I.args[0] && b.I.spec.stuff === d.I.spec.stuff) L.push([.4 * (1 - kin(b.I.id, d.I.id)) + (m.get(d.bud) === b.bud ? 0 : .3) + .3 * Math.abs(b.x - d.x), b.I.id, d.I.id]); L.sort((a, b) => a[0] - b[0]); for (const [c, b, d] of L) if (c < .5 && !om.has(d) && !ob.has(b)) { om.set(d, b); ob.set(b, d); }
    return { m, back, om, ob, bo, od };
  }

  // ---- words for the player
  const ORG = { ganglion: 'ganglion', skinx: 'skin breathing', gill: 'gills', lung: 'lungs', heart: 'heart', store: 'food store', eye: 'eyes', ear: 'ears', chemo: 'scent organ', touch: 'touch organ', vibro: 'vibration sense', electro: 'electric sense', gland: 'gland', sac: 'sac', port: 'nozzle', float: 'float', lamp: 'lamp', zap: 'shock organ', brain: 'brain', mouth: 'mouth', gut: 'gut' };
  const cap = s => s[0].toUpperCase() + s.slice(1);
  function noun(S, id) {
    const f = S.F.get(id); if (!f || !f.host) return 'body'; const c = f.chains[0], rootHost = f.host === S.root.bud.id, end = f.x > .97 && (f.I.site.along === 'P' || c.host.k === c.host.ch.els.length - 1);
    if (rootHost && !end && c.host.k <= S.head) return (f.stations * f.I.fan[0] * (f.I.sides === 'both' ? 2 : 1) > 1 ? 'head growths' : c.sk[0] === 0 && c.host.k === 0 ? 'snout' : 'head growth');
    if (!rootHost) { const p = noun(S, f.host); return f.I.fan[0] > 1 && f.I.site.along === 'P' ? 'digits on the ' + p : 'growths on the ' + p; }
    if (f.I.fan[0] > 2 && f.I.sides === 'mid') return 'ring of arms'; if (f.I.sides === 'mid') return c.sk[0] === 0 && c.host.k === 0 ? 'snout' : end ? 'tail' : f.a < 60 ? (f.stations > 1 ? 'back spines' : 'back growth') : f.a > 120 ? 'belly growth' : 'side growth';
    const n = f.n > 1 || f.len > .8 ? 'limbs' : 'side growths'; return (f.stations > 2 ? '' : f.x < .33 ? 'front ' : f.x > .66 ? 'rear ' : 'middle ') + n;
  }
  const WHAT = { shape: 'shape', tissue: 'tissue', joint: 'joints', site: 'placement', time: 'growth timing', cover: 'skin texture', coat: 'skin coat', tone: 'colour', body: 'size', spec: 'function', size: 'proportions', pose: 'posture', span: 'reach', sheet: 'material', build: 'attachment', fibre: 'fibres', form: 'pattern', ink: 'colour' };

  // ---- editing
  const mix = (a, b, l) => a + (b - a) * l, lmix = (a, b, l) => Math.exp(mix(Math.log(a), Math.log(b), l)), hue = (a, b) => ((b - a) % 360 + 540) % 360 - 180, isRound = s => vec(s.h) === vec(s.w);
  function blend(kind, g, a, b, l, skip = []) {
    const round = g === 'shape' && isRound(a) && isRound(b);
    for (const [n, t] of T[kind][g]) { if (skip.includes(n)) continue; const x = a[n], y = b[n]; a[n] = t === 'l' ? lmix(x, y, l) : t === 'w' ? x.map((v, i) => lmix(v, y[i], l)) : t === 'a' ? (x + hue(x, y) * l + 360) % 360 : t === 'c' || t === 'p' ? (l >= .5 ? y : x) : t === 's' && typeof x + typeof y !== 'numbernumber' ? (l >= .5 ? y : x) : Array.isArray(x) ? x.map((v, i) => mix(v, y[i], l)) : mix(x, y, l); }
    if (round) a.h = a.w.slice();
  }
  function gap(kind, g, a, b, skip = []) {
    const L = []; for (const [n, t, , lo, hi] of T[kind][g]) { if (skip.includes(n)) continue; const x = a[n], y = b[n]; L.push(t === 'l' ? ratio(x, y, 2) : t === 'w' ? mean(x.map((v, i) => ratio(v, y[i], 2))) : t === 'a' ? Math.abs(hue(x, y)) / 180 : t === 'c' || t === 'p' ? +(x !== y) : typeof x === 'string' || typeof y === 'string' ? +(x !== y) : Array.isArray(x) ? mean(x.map((v, i) => Math.min(1, Math.abs(v - y[i]) / (t === '2' ? 1 : 90)))) : Math.min(1, Math.abs(x - y) / (n === 'span' ? 1 : hi - lo))); }
    return L.length ? (mean(L) + Math.max(...L)) / 2 : 0;
  }
  const specGap = (a, b) => { const k = uniq([...Object.keys(a), ...Object.keys(b)]); return k.length ? mean(k.map(n => typeof a[n] === 'number' && typeof b[n] === 'number' ? Math.abs(a[n] - b[n]) : +(a[n] !== b[n]))) : 0; };
  const fork = (G, kind, id, salt) => { if (!get(G, kind, id)) return id; let n = 0, t; do { t = id.split('~').slice(0, 4).join('~') + '~' + hash(salt + id + n++).toString(36).padStart(3, '0').slice(-3); } while (get(G, kind, t)); return t; };
  const fresh = (G, kind, c, salt) => { let n = 0, t; do t = c + hash(salt + n++).toString(16).padStart(4, '0').slice(-4); while (get(G, kind, t)); return t; }, copy = x => JSON.parse(JSON.stringify(x));
  function selText(is, n) { is = uniq(is).sort((a, b) => a - b); if (is.length === n) return 'all'; const a = is[0], b = is.at(-1), tail = b === n - 1; if (is.length === 1) return tail && n > 1 ? '-1' : String(a); const m = Math.max(1, Math.round((b - a) / (is.length - 1))); if (m > 1) return `${a}..${tail ? -1 : b}/${m}`; return tail ? `${a ? a - n : 0}..-1` : `${a}..${b}`; }
  function land(chain, xs) { const N = chain.els.length, by = new Map(); for (const x of xs) { const e = chain.els[Math.min(N - 1, Math.max(0, Math.floor(x * N + 1e-6)))]; if (!by.has(e.mod)) by.set(e.mod, []); by.get(e.mod).push([e, clamp(x * N - e.k, 0, 1)]); } const L = [...by.values()].sort((a, b) => b.length - a.length)[0]; return { mod: L[0][0].mod, sel: selText(L.map(q => q[0].i), L[0][0].n), along: mean(L.map(q => q[1])), unit: mean(L.map(q => q[0].unit)), stations: uniq(L.map(q => q[0].id)).length }; }
  const system = (S, id) => { const O = S.G.ins.filter(i => i.kind === 'org' && S.has('org', i.id) && !VITAL.includes(i.args[0])), out = new Set([id]); for (let go = true; go;) { go = false; for (const o of O) if (!out.has(o.id) && (o.feeds.some(f => out.has(f)) || O.some(p => out.has(p.id) && p.feeds.includes(o.id)))) { out.add(o.id); go = true; } } return O.filter(o => out.has(o.id)); };

  function bringSkin(g, D, B, id, salt, map) {
    if (!id) return null; if (id === D.hide) return B.hide; if (map.has(id)) return map.get(id); const I = D.ix['skin ' + id]; if (!I) return B.hide; const have = get(g, 'skin', id); if (have && write({ name: 'x', size: 1, ins: [have] }) === write({ name: 'x', size: 1, ins: [{ ...I }] })) { map.set(id, id); return id; }
    const n = copy(I); n.id = fork(g, 'skin', id, salt); g.ins.push(n); map.set(id, n.id); for (const m of D.G.ins) if (m.kind === 'mark' && !m.off && m.args[0] === id) { const q = copy(m); q.id = fork(g, 'mark', m.id, salt); q.args = [n.id]; q.from = id; g.ins.push(q); } return n.id;
  }
  function closure(D, buds) { const bs = new Set(), segs = new Set(), q = [...buds]; while (q.length) { const b = q.pop(); if (bs.has(b)) continue; bs.add(b); const I = D.ix['bud ' + b], ms = I.parts.map(p => p.seg); for (const v of D.G.ins) if (v.kind === 'vary' && !v.off && v.args[0] === b) ms.push(...v.swap.map(s => s[1])); for (const m of ms) if (D.ix['seg ' + m] && !segs.has(m)) { segs.add(m); for (const c of D.G.ins) if (c.kind === 'bud' && !c.off && c.args[0] === m) q.push(c.id); } } const of = (k, f) => D.G.ins.filter(i => i.kind === k && !i.off && f(i)); const orgs = new Set(of('org', o => segs.has(o.args[1]) && !VITAL.includes(o.args[0])).flatMap(o => D.has('org', o.id) ? system(D, o.id).map(x => x.id) : [])); return { buds: [...bs], segs: [...segs], vary: of('vary', v => bs.has(v.args[0]) && D.has('vary', v.id)).map(v => v.id), mus: of('mus', m => segs.has(m.args[0])).map(m => m.id), orgs: [...orgs], size: bs.size + segs.size + orgs.size }; }
  // copies growth rules and everything they need from a donor; top rules land where they sat on the donor
  function graft(g, B, D, M, tops, scale, salt, shift) {
    const C = closure(D, tops), sk = new Map(), id = { bud: {}, seg: {}, org: {} }, add = I => { g.ins.push(I); return I; }; for (const k of ['seg', 'bud']) for (const x of C[k + 's']) id[k][x] = fork(g, k, x, salt); for (const x of C.orgs) id.org[x] = fork(g, 'org', x, salt);
    for (const x of C.segs) { const I = copy(D.ix['seg ' + x]); I.id = id.seg[x]; I.skin = bringSkin(g, D, B, I.skin, salt, sk); add(I); }
    for (const x of C.buds) {
      const I = copy(D.ix['bud ' + x]); I.id = id.bud[x]; I.parts.forEach(p => { p.seg = id.seg[p.seg] || p.seg; });
      if (tops.includes(x)) { const f = D.F.get(x), hb = B.F.get(M.m.get(f.host)); if (!hb) return null; const hc = hb.chains[0], c0 = f.chains[0].host.ch, xs = uniq(f.chains.filter(c => c.host.ch === c0).map(c => c.host.k)).map(k => { const c = f.chains.find(q => q.host.ch === c0 && q.host.k === k); return typeof I.site.along === 'string' ? (I.site.along === 'P' ? (k + 1) / c0.els.length - 1e-4 : k / c0.els.length) : c.x; }), at = land(hc, xs);
        I.args = [at.mod]; I.sel = at.sel; if (typeof I.site.along === 'number') I.site.along = at.stations === f.stations ? I.site.along : clamp(at.along, .05, .95); I.site.scale = clamp(I.site.scale * (f.unit / D.thick) / (at.unit / B.thick) * scale, .05, 2);
        if (shift) { if (typeof I.site.along === 'number' && Math.abs(shift) > 60) I.site.along = clamp(I.site.along + (shift > 0 ? .3 : -.3), 0, 1); else I.site.around = clamp(I.site.around + shift, 0, 180); }
      } else I.args = [id.seg[I.args[0]] || I.args[0]]; add(I);
    }
    for (const x of C.vary) { const I = copy(D.ix['vary ' + x]); I.id = fork(g, 'vary', x, salt); I.args = [id.bud[I.args[0]]]; I.swap = I.swap.map(s => s.map(m => id.seg[m] || m)); if (tops.includes(D.ix['vary ' + x].args[0]) && I.mode === 'host' && I.sel !== 'all') { const s = I.sel; if (!/^(0|-1|all)$/.test(s)) continue; } add(I); }
    for (const x of C.mus) { const I = copy(D.ix['mus ' + x]); I.id = fork(g, 'mus', x, salt); I.args = [id.seg[I.args[0]], I.args[1]]; add(I); }
    for (const x of C.orgs) { const I = copy(D.ix['org ' + x]); I.id = id.org[x]; I.feeds = I.feeds.map(f => id.org[f] || M.om.get(f)).filter(Boolean); if (id.seg[I.args[1]]) I.args = [I.args[0], id.seg[I.args[1]]]; else if (!landOrgan(I, B, D, M, x)) continue; add(I); }
    for (const m of g.ins) if (m.from) { if (m.where) m.where = id.seg[m.where[0]] ? [id.seg[m.where[0]], m.where[1]] : null; delete m.from; } return C;
  }
  function landOrgan(I, B, D, M, x) { const o = D.d.orgs.filter(q => q.o.id === x), hb = B.F.get(M.m.get(o[0].e.bud.id)); if (!hb) return false; const c0 = o[0].e.ch, a = land(hb.chains[0], uniq(o.filter(q => q.e.ch === c0).map(q => (q.e.k + I.site.along) / c0.els.length))); I.args = [I.args[0], a.mod]; I.sel = a.sel; return true; }

  // ---- candidate influences (section 7.1). Each edit works on a fresh copy and returns false when it has nothing to do
  function candidates(B, D, M, who) {
    const L = [], add = (cls, key, head, d, foot, say, run) => L.push({ cls, key: cls + ' ' + key, head, d: clamp(d, .05, 1), foot: clamp(foot, .02, 1), say, run }), tuned = l => l > 1.05 ? `moved past ${who}` : l > .97 ? `now matches ${who}` : `moved ${Math.round(l * 100)}% of the way to ${who}`;
    const tune = (key, head, dist, foot, say, run) => { if (dist > .004) add('tune', key, head, .05 + .4 * Math.sqrt(Math.min(1, dist)), foot, r => `${cap(say)} ${tuned(r.lam)}`, run); };
    const DI = (k, id) => D.ix[k + ' ' + id], grp = (key, head, kind, g, b, d, foot, say, skip) => tune(key + ' ' + g, head, gap(kind, g, b[g], d[g], skip), foot, say, (G, r) => blend(kind, g, get(G, kind, b.id)[g], d[g], r.lam, skip));
    tune('size', 'size', ratio(B.G.size, D.G.size, 3), 1, 'overall size', (G, r) => { G.size = lmix(G.size, D.G.size, r.lam); });
    const skins = new Map(), pair = (a, b) => { if (a && b && !skins.has(a)) skins.set(a, b); }; pair(B.hide, D.hide);
    for (const [di, bi] of M.m) {
      const b = B.F.get(bi), d = D.F.get(di), I = b.I, J = d.I, H = 'rule ' + bi, n = noun(B, bi), root = !b.host;
      if (!root) { tune(H + ' len', H, ratio(b.len, d.len, 2), b.all, `size of the ${n}`, (G, r) => { const s = get(G, 'bud', bi).site; s.scale = clamp(s.scale * (d.len / b.len) ** r.lam, .05, 2); }); grp(H, H, 'bud', 'site', I, J, b.all, `placement of the ${n}`, ['scale']); }
      grp(H, H, 'bud', 'time', I, J, b.all, `growth timing of the ${n}`, root ? ['onset'] : []);
      const free = J.parts.map((p, i) => i), pairs = []; I.parts.forEach((p, i) => { let j = free.find(q => J.parts[q].seg === p.seg); if (j === undefined && free.includes(i)) j = i; if (j !== undefined) { free.splice(free.indexOf(j), 1); pairs.push([i, j]); } });
      for (const [i, j] of pairs) {
        const p = I.parts[i], q = J.parts[j], s = B.ix['seg ' + p.seg], t = DI('seg', q.seg), k = H + ' ' + p.seg + i, foot = b.all / I.parts.length; if (!s || !t || !B.has('seg', p.seg) || !D.has('seg', q.seg)) continue; const part = I.parts.length > 1 ? `section ${i + 1} of the ${n}` : 'the ' + n;
        if (p.n > 1 || q.n > 1) tune(k + ' taper', H, (ratio(p.taper[0], q.taper[0], 1.6) + ratio(p.taper[1], q.taper[1], 1.6) + Math.abs(p.bulge - q.bulge)) / 3, foot, `taper of ${part}`, (G, r) => { const x = get(G, 'bud', bi).parts[i]; x.taper = x.taper.map((v, z) => lmix(v, q.taper[z], r.lam)); x.bulge = mix(x.bulge, q.bulge, r.lam); });
        for (const g of ['shape', 'tissue', 'joint']) grp(k, H, 'seg', g, s, t, foot, `${WHAT[g]} of ${part}`); pair(s.skin, t.skin);
        if (p.n !== q.n) add('remodel', k + ' count', H, .32 + .4 * ratio(p.n, q.n, 1.4), foot, r => `${cap(part)}: ${r.from} segment${r.from > 1 ? 's' : ''} became ${r.to}, as in ${who}`, (G, r) => { const x = get(G, 'bud', bi).parts[i], dn = q.n - p.n, s = r.v === 'low' ? 1 : Math.max(1, Math.round(Math.abs(dn) * (r.v === 'high' ? 1 : .5) * r.step)); r.from = p.n; x.n = r.to = p.n + Math.sign(dn) * Math.min(s, Math.abs(dn)); });
      }
      if (!root && (I.sides !== J.sides || I.fan[0] !== J.fan[0])) add('remodel', H + ' copies', H, .55, b.all, () => `Number of ${n} changed towards ${who}`, (G, r) => { const x = get(G, 'bud', bi), dn = J.fan[0] - x.fan[0]; x.sides = J.sides; x.fan = [x.fan[0] + Math.sign(dn) * Math.min(Math.abs(dn), Math.max(1, Math.round(Math.abs(dn) * (r.v === 'high' ? 1 : .5) * r.step))), J.fan[1], J.fan[2]]; });
      for (const j of free) { const q = J.parts[j]; if (I.parts.length < 6 && DI('seg', q.seg) && D.has('seg', q.seg)) add('remodel', H + ' part ' + q.seg, H, .62, Math.max(.1, b.all / I.parts.length), () => `${cap(n)} gained a section from ${who}`, (G, r) => { const s = copy(DI('seg', q.seg)), x = get(G, 'bud', bi); s.id = fork(G, 'seg', q.seg, r.salt); s.skin = bringSkin(G, D, B, s.skin, r.salt, new Map()); for (const m of G.ins) delete m.from; const k = lmix(1, (B.thick / b.unit) / (D.thick / d.unit), 1); s.shape.len *= k; s.shape.w = s.shape.w.map(v => v * k); s.shape.h = s.shape.h.map(v => v * k); G.ins.push(s); for (const m of D.G.ins) if (m.kind === 'mus' && !m.off && m.args[0] === q.seg) { const y = copy(m); y.id = fork(G, 'mus', m.id, r.salt); y.args = [s.id, m.args[1]]; G.ins.push(y); } x.parts.splice(Math.round(j / J.parts.length * x.parts.length), 0, { ...copy(q), seg: s.id, n: Math.max(1, Math.round(q.n * (r.v === 'high' ? 1 : .5) * r.step)) }); }); }
    }
    for (const [a, b] of skins) { const s = B.ix['skin ' + a], t = DI('skin', b), foot = sum(B.E.filter(e => e.I.skin === a).map(e => e.A)) / B.area; if (s && t && B.has('skin', a)) for (const g of ['cover', 'coat', 'tone']) grp('skin ' + a, 'skin ' + a, 'skin', g, s, t, foot, `${WHAT[g]}${a === B.hide ? '' : ' of a skin patch'}`); }
    const ov = M.bo; for (const [di, bi] of M.om) { const I = B.ix['org ' + bi], J = DI('org', di), H = 'organs ' + ov.find(o => o.I.id === bi).bud, n = ORG[I.args[0]] || I.args[0]; for (const g of ['site', 'body']) grp('org ' + bi, H, 'org', g, I, J, .1, `${n} ${WHAT[g]}`); tune('org ' + bi + ' spec', H, specGap(I.spec, J.spec), .08, `${n} function`, (G, r) => { const s = get(G, 'org', bi).spec; for (const k in J.spec) s[k] = typeof s[k] === 'number' && typeof J.spec[k] === 'number' ? mix(s[k], J.spec[k], r.lam) : r.lam >= .5 ? J.spec[k] : s[k] ?? J.spec[k]; }); if (I.args[1] === J.args[1] && (I.sel !== J.sel || I.sides !== J.sides)) add('remodel', 'org ' + bi + ' where', H, .35, .1, () => `${cap(n)} moved to where ${who} has them`, G => { const o = get(G, 'org', bi); o.sel = J.sel; o.sides = J.sides; }); }

    const expr = (S, k) => S.G.ins.filter(i => i.kind === k && S.has(k, i.id)), vm = new Set(), wm = new Set();
    for (const J of expr(D, 'vary')) { const bb = M.m.get(J.args[0]); if (!bb) continue; const I = expr(B, 'vary').find(i => i.args[0] === bb && !vm.has(i.id) && kin(i.id, J.id) > 0 && i.mode === J.mode), n = noun(B, bb), foot = B.F.get(bb).all * .5;
      if (I) { vm.add(I.id); for (const g of ['size', 'pose']) grp('vary ' + I.id, 'rule ' + bb, 'vary', g, I, J, foot, `${WHAT[g]} of some of the ${n}`); continue; }
      if (J.swap.some(s => !DI('seg', s[1]))) continue; add('graft', 'vary ' + J.id, 'vary ' + J.id, .7 + .3 * Math.min(1, (1 + J.swap.length) / 12), foot, () => `Part of the ${n} specialised as in ${who}`, (G, r) => { const V = copy(J), bud = get(G, 'bud', bb), sk = new Map(); V.id = fork(G, 'vary', J.id, r.salt); V.args = [bb]; for (const k in V.size) V.size[k] = V.size[k] ** r.scale; for (const k in V.pose) V.pose[k] *= r.scale; V.swap = V.swap.map(([a, c]) => { const i = D.F.get(J.args[0]).I.parts.findIndex(p => p.seg === a), s = copy(DI('seg', c)); s.id = fork(G, 'seg', c, r.salt); s.skin = bringSkin(G, D, B, s.skin, r.salt, sk); G.ins.push(s); return [(bud.parts[Math.max(0, Math.min(i, bud.parts.length - 1))]).seg, s.id]; }); for (const m of G.ins) delete m.from; G.ins.push(V); }); }
    for (const I of expr(B, 'vary')) if (!vm.has(I.id) && M.back.has(I.args[0])) loss('vary', I, 'rule ' + I.args[0], .55, B.F.get(I.args[0]) ? B.F.get(I.args[0]).all * .5 : .1, `special ${noun(B, I.args[0])}`);

    // dormant instructions the donor expresses
    for (const I of B.G.ins) if (I.off && D.has(I.kind, I.id) && ['bud', 'org', 'web', 'vary', 'mark'].includes(I.kind)) add('remodel', 'wake ' + I.kind + ' ' + I.id, 'wake ' + I.id, .5, .3, () => `A dormant ${I.kind === 'org' ? ORG[I.args[0]] : I.kind === 'web' ? 'membrane' : I.kind === 'bud' ? 'growth' : 'trait'} switched on, as in ${who}`, G => { get(G, I.kind, I.id).off = false; });

    // structures only one of them has
    const top = f => f.host && M.m.has(f.host);
    for (const f of D.F.values()) if (top(f) && !M.m.has(f.id)) { const C = closure(D, [f.id]), hb = M.m.get(f.host), n = hb === B.root.bud.id ? noun(D, f.id) : noun(D, f.id).replace(/ on the .*/, '') + ' on the ' + noun(B, hb); add('graft', 'rule ' + f.id, 'graft ' + f.id, .7 + .3 * Math.min(1, C.size / 12), Math.max(.15, f.all), () => `Gained ${n} from ${who}`, (G, r) => graft(G, B, D, M, [f.id], r.scale, r.salt, r.shift) ? undefined : false); }
    for (const f of B.F.values()) if (f.host && M.back.has(f.host) && !M.back.has(f.id)) { const mods = new Set(closure(B, [f.id]).segs); if (!B.d.orgs.some(o => VITAL.includes(o.type) && mods.has(o.e.mod))) loss('bud', f.I, 'rule ' + f.id, .5 + .4 * Math.min(1, f.all * 2), f.all, noun(B, f.id), f); }
    const done = new Set(); for (const o of M.od) if (!M.om.has(o.I.id) && !done.has(o.I.id) && !VITAL.includes(o.I.args[0]) && M.m.has(o.bud)) { const sys = system(D, o.I.id); sys.forEach(x => done.add(x.id)); add('graft', 'org ' + o.I.id, 'graft org ' + o.I.id, .7 + .3 * Math.min(1, sys.length / 12), .1 * sys.length, () => `Gained ${uniq(sys.map(x => ORG[x.args[0]])).join(' and ')} from ${who}`, (G, r) => { const map = {}; for (const x of sys) map[x.id] = fork(G, 'org', x.id, r.salt); let k = 0; for (const x of sys) { const I = copy(x); I.id = map[x.id]; I.feeds = I.feeds.map(f => map[f] || M.om.get(f)).filter(Boolean); I.body.vol *= r.scale; if (landOrgan(I, B, D, M, x.id)) { G.ins.push(I); k++; } } return k ? undefined : false; }); }
    for (const o of M.bo) if (!M.ob.has(o.I.id) && !VITAL.includes(o.I.args[0]) && M.back.has(o.bud)) loss('org', o.I, 'org ' + o.I.id, .5, .1, ORG[o.I.args[0]]);

    for (const J of expr(D, 'web')) {
      const rows = J.args[0].split(','), rails = [...D.F.values()].filter(f => rows.includes(f.I.row)), hit = [], miss = []; let anchored = false;
      for (const f of rails) { let b = M.m.get(f.id); if (b) anchored = true; else { const L = [...B.F.values()].filter(q => q.host && M.m.get(f.host) === q.host).map(q => [cost(q, f, true), q.id]).sort((a, c) => a[0] - c[0]); if (L.length && L[0][0] < .6) { b = L[0][1]; anchored = true; } } b ? hit.push(b) : miss.push(f); }
      const to = uniq(hit.map(b => B.F.get(b).I.row)), mine = expr(B, 'web').find(w => !wm.has(w.id) && (kin(w.id, J.id) > 0 || to.length && w.args[0].split(',').some(r => to.includes(r))) && w.span.to === J.span.to);
      if (mine) { wm.add(mine.id); for (const g of ['span', 'sheet']) grp('web ' + mine.id, 'web ' + mine.id, 'web', g, mine, J, .3, `membrane ${WHAT[g]}`); if (J.skin && mine.skin) { const s = B.ix['skin ' + mine.skin], t = DI('skin', J.skin); if (s && t) for (const g of ['cover', 'coat', 'tone']) grp('web skin ' + mine.skin, 'web ' + mine.id, 'skin', g, s, t, .3, `membrane ${WHAT[g]}`); }
        if (to.length && to.some(r => !mine.args[0].split(',').includes(r))) add('remodel', 'rails ' + mine.id, 'web ' + mine.id, .5, .3, () => `Membrane reaches more limbs, as in ${who}`, G => { const w = get(G, 'web', mine.id); w.args = [uniq([...w.args[0].split(','), ...to]).join(',')]; }); continue; }
      const sheet = (G, r, row) => { const W = copy(J); W.id = fork(G, 'web', J.id, r.salt); W.args = [row]; W.skin = bringSkin(G, D, B, J.skin, r.salt, new Map()); for (const m of G.ins) delete m.from; W.span.upto = W.span.from + (W.span.upto - W.span.from) * Math.max(.25, r.scale); W.off = false; G.ins.push(W); for (const m of D.G.ins) if (m.kind === 'mark' && !m.off && m.args[0] === J.id) { const q = copy(m); q.id = fork(G, 'mark', m.id, r.salt); q.args = [W.id]; G.ins.push(q); } };
      if (to.length && to.every(r => expr(B, 'web').some(w => w.span.to === J.span.to && w.args[0].split(',').includes(r)))) continue; // those limbs carry such a membrane already
      if (to.length && anchored) add('graft', 'web ' + J.id, 'graft web ' + J.id, .7 + .3 * 2 / 12, .5, () => `Gained a membrane between its ${noun(B, hit[0])} from ${who}`, (G, r) => sheet(G, r, to.join(',')));
      else if (!hit.length && rails.length && rails.every(f => M.m.has(f.host))) add('graft', 'web ' + J.id, 'graft web ' + J.id, 1, .6, () => `Gained a membrane and the ${noun(D, rails[0].id)} that carry it from ${who}`, (G, r) => { if (!graft(G, B, D, M, rails.map(f => f.id), r.scale, r.salt, r.shift)) return false; sheet(G, r, J.args[0]); });
    }
    for (const I of expr(B, 'web')) if (!wm.has(I.id)) loss('web', I, 'web ' + I.id, .6, .4, 'membrane');
    for (const J of expr(D, 'mark')) { const bs = [...skins].find(([, d]) => d === J.args[0]); if (!bs) continue; const mine = expr(B, 'mark').filter(m => m.args[0] === bs[0]), hit = mine.find(m => kin(m.id, J.id) > 0 && m.form.form === J.form.form); if (hit) { for (const g of ['form', 'ink']) grp('mark ' + hit.id, 'skin ' + bs[0], 'mark', g, hit, J, .2, `markings ${WHAT[g]}`); continue; } add('graft', 'mark ' + J.id, 'graft mark ' + J.id, .72, .3, () => `Gained ${J.form.form === 'gradient' ? 'a colour gradient' : J.form.form + ' markings'} from ${who}`, (G, r) => { const m = copy(J); m.id = fork(G, 'mark', J.id, r.salt); m.args = [bs[0]]; m.ink.alpha = Math.max(.4, m.ink.alpha * r.scale); if (m.where && !B.has('seg', m.where[0])) m.where = null; G.ins.push(m); }); }
    return L;

    function loss(kind, I, head, d, foot, n, f) {
      add('loss', kind + ' ' + I.id, head, d, foot, r => r.v === 'high' ? `Lost its ${n}` : `Reduced its ${n}`, (G, r) => {
        const x = get(G, kind, I.id); if (r.v === 'high') { x.off = true; return; } const k = r.v === 'low' ? .75 : .55;
        if (kind === 'bud') { if (r.v === 'moderate' && f.stations > 2) { const e = f.chains.map(c => c.host).sort((a, b) => b.k - a.k)[0]; G.ins.push({ kind: 'vary', id: fresh(G, 'vary', 'v', r.salt), off: false, args: [I.id], size: fill('vary', 'size'), pose: fill('vary', 'pose'), sel: e.i === e.n - 1 ? '-1' : String(e.i), side: 'any', mode: 'host', swap: [], omit: true }); } else if (r.v === 'moderate' && x.fan[0] > 1) x.fan[0]--; else if (r.v === 'moderate' && x.parts.some(p => p.n > 1)) x.parts.reduce((a, b) => b.n > a.n ? b : a).n--; else x.site.scale *= k; }
        else if (kind === 'org') x.body.vol *= k; else if (kind === 'web') x.span.upto = x.span.from + (x.span.upto - x.span.from) * k; else { if (x.omit) return false; for (const q in x.size) x.size[q] **= k; for (const q in x.pose) x.pose[q] *= k; }
      });
    }
  }

  // ---- spontaneous mutation (section 7.7)
  const STEP = { low: .022, moderate: .09, high: .18 }, OPS = { tune: [72, 28, 2], tissue: [18, 10, 1], timing: [10, 8, 5], repeat: [0, 20, 14], move: [0, 10, 10], toggle: [0, 6, 12], duplicate: [0, 5, 11], specialise: [0, 10, 14], fuse: [0, 3, 5], delete: [0, 0, 7], novo: [0, 0, 20] }, LEVELS = ['low', 'moderate', 'high'];
  function draw(rng, L, w = x => x[1]) { const t = sum(L.map(w)); if (!(t > 0)) return null; let r = rng() * t; for (const x of L) if ((r -= w(x)) < 0) return x; return L.at(-1); }
  function mutateOnce(G, B, v, rng, salt) {
    const lv = LEVELS.indexOf(v), one = L => L[Math.floor(rng() * L.length)], ex = (k, f = () => true) => G.ins.filter(i => i.kind === k && !i.off && B.has(k, i.id) && f(i)), flip = p => rng() < p, side = () => flip(.5) ? 1 : -1, limbs = () => ex('bud', b => b.args[0] !== '-'), n = id => noun(B, id), owner = seg => { const e = B.E.find(x => x.mod === seg); return e ? noun(B, e.bud.id) : 'body'; };
    const jog = (kind, g, o, skip = []) => { // steps numbers of one group by a share of each field's range
      const F = T[kind][g].filter(f => !skip.includes(f[0]) && !'cp'.includes(f[1])), s = STEP[v], amt = () => side() * s * (.5 + .5 * rng()), hit = F.filter(() => flip(.6)), L = hit.length ? hit : [one(F)], round = g === 'shape' && isRound(o); for (const [k, t, , lo, hi] of L) {
        const q = o[k]; if (t === 'l') o[k] = clamp(q * (hi / lo) ** amt(), lo, hi); else if (t === 'w') { const a = amt(), R = hi / lo; o[k] = q.map(x => clamp(x * R ** (a + amt() * .35), lo, hi)); } else if (t === 'a') o[k] = (q + 360 * amt() + 360) % 360; else if (t === 'r') { if (q[0] || q[1]) o[k] = [clamp(q[0] + 170 * amt(), -170, 0), clamp(q[1] + 170 * amt(), 0, 170)]; } else if (Array.isArray(q)) o[k] = q.map((x, i) => t === '2' ? (i ? clamp(x + amt(), -.9, 1) : clamp(x * 5 ** amt(), .2, 5)) : clamp(x + (k === 'arc' ? 90 : 180) * amt() * .5, lo, hi)); else if (typeof q === 'number') o[k] = clamp(q + (k === 'span' ? 1 : k === 'reach' ? 2 : hi - lo) * amt(), lo, hi); } if (round && !flip(.15)) o.h = o.w.slice(); };
    const op = draw(rng, Object.entries(OPS), x => x[1][lv])[0];
    if (op === 'tune') {
      if (flip(.08)) { G.size = clamp(G.size * 1000 ** (side() * STEP[v] * (.5 + .5 * rng())), .0005, .5); return 'Overall size changed'; }
      const K = draw(rng, [['seg', 40], ['bud', 18], ['skin', 14], ['org', 10], ['vary', 8], ['mus', 4], ['web', 4], ['mark', 2]].filter(([k]) => (k === 'bud' ? limbs() : ex(k, i => k !== 'vary' || !i.omit)).length))[0], I = one(K === 'bud' ? limbs() : ex(K, i => K !== 'vary' || !i.omit)), g = one(Object.keys(T[K]).filter(x => x !== 'tissue' && x !== 'time')); jog(K, g, I[g]); if (g === 'form') I.form.count = Math.max(1, Math.round(I.form.count));
      return K === 'seg' ? `${cap(WHAT[g])} of the ${owner(I.id)} changed` : K === 'bud' ? `Placement of the ${n(I.id)} changed` : K === 'vary' ? `${cap(WHAT[g])} of some of the ${n(I.args[0])} changed` : K === 'org' ? `${cap(ORG[I.args[0]] || I.args[0])} ${WHAT[g]} changed` : K === 'skin' ? `${cap(WHAT[g])} changed` : K === 'mus' ? `Muscle ${WHAT[g]} of the ${owner(I.args[0])} changed` : K === 'web' ? `Membrane ${WHAT[g]} changed` : `Markings ${WHAT[g]} changed`;
    }
    if (op === 'tissue') { const s = one(ex('seg')).tissue && one(ex('seg')), t = s.tissue, a = one(TIS.filter(k => t[k] > .05)), b = one(TIS.filter(k => k !== a)), m = Math.min([.06, .12, .25][lv], t[a]); t[a] -= m; t[b] += m; return `Some ${a} in the ${owner(s.id)} turned to ${b}`; }
    if (op === 'timing') { const b = one(limbs().concat(ex('bud', x => x.args[0] === '-' && sum(x.parts.map(p => p.n)) > 3))); if (!b) return null; const root = b.args[0] === '-', late = B.E.some(e => e.bud.id === b.id && e.gk < .95); if (late && flip(.5)) { b.time = fill('bud', 'time'); if (root) b.time.onset = 0; return `Growth of the ${n(b.id)} now runs to full size`; } if (root || sum(b.parts.map(p => p.n)) > 2 && flip(.5)) { b.time.span = root ? .75 + .3 * rng() : .8 + .3 * rng(); return `The far end of the ${n(b.id)} stays immature`; } b.time.onset = [.72, .78, .84][lv] + .05 * rng(); return `Growth of the ${n(b.id)} starts late and stays small`; }
    if (op === 'repeat') {
      const b = one(ex('bud')), f = b.fan; if (b.args[0] !== '-' && (f[0] > 1 && flip(.6) || lv === 2 && flip(.15))) { const o = f[0]; f[0] = clamp(o === 1 ? 2 : lv === 2 && flip(.3) ? Math.round(o * (flip(.5) ? 2 : .5)) : o + side(), 1, 16); if (o === 1 && b.sides === 'both' && typeof b.site.along === 'number') { f[1] = .3; f[2] = 0; b.site.along = Math.min(b.site.along, .35); } return f[0] === o ? null : `${cap(n(b.id))}: ${o} per site became ${f[0]}`; }
      const p = one(b.parts), o = p.n; let s = o < 6 ? 1 : Math.max(1, Math.round(o * (lv === 2 ? .25 + .25 * rng() : .08 + .12 * rng()))); p.n = lv === 2 && flip(.3) ? Math.round(o * one([2, 3, .5])) : o + (o === 1 ? 1 : side()) * s; p.n = clamp(p.n, 1, 60); return p.n === o ? null : `${cap(n(b.id))}: a section of ${o} segment${o > 1 ? 's' : ''} became ${p.n}`;
    }
    if (op === 'move') { if (flip(.25)) { const o = one(ex('org')); jog('org', 'site', o.site); return `${cap(ORG[o.args[0]] || o.args[0])} moved`; } const b = one(limbs()); if (!b) return null; const h = B.E.find(e => e.mod === b.args[0]); if (h && h.n > 1 && flip(.5)) { const is = [...Gn.pick(b.sel, h.n)], o = b.sel; if (is.length > 3 && flip(.2)) b.sel = selText(is.filter((x, i) => i % 2 === 0), h.n); else if (/\//.test(b.sel) && flip(.5)) b.sel = selText(Array.from({ length: is.at(-1) - is[0] + 1 }, (_, i) => i + is[0]), h.n); else { const d = side(), m = is.map(i => i + d).filter(i => i >= 0 && i < h.n); if (m.length) b.sel = selText(flip(.5) && is.length < h.n ? uniq([...is, ...m]) : m, h.n); } return b.sel === o ? null : `${cap(n(b.id))} moved along the body`; } jog('bud', 'site', b.site, ['scale', 'roll']); return `${cap(n(b.id))} moved`; }
    if (op === 'toggle') {
      if (flip(.2)) { const f = one([...B.F.values()].filter(x => x.host && x.stations > 2)); if (!f) return null; const hs = uniq(f.chains.map(c => c.host)).sort((a, b) => a.k - b.k), e = one([hs[0], hs[hs.length >> 1], hs.at(-1)]); G.ins.push({ kind: 'vary', id: fresh(G, 'vary', 'v', salt), off: false, args: [f.id], size: fill('vary', 'size'), pose: fill('vary', 'pose'), sel: e.i === e.n - 1 ? '-1' : String(e.i), side: 'any', mode: 'host', swap: [], omit: true }); return `One station of the ${n(f.id)} no longer grows`; }
      const off = G.ins.filter(i => i.off); if (off.length && flip(.75)) { const i = one(off); i.off = false; return `A dormant ${i.kind === 'org' ? ORG[i.args[0]] || 'organ' : i.kind === 'web' ? 'membrane' : i.kind === 'bud' ? 'growth' : 'trait'} switched on`; }
      const c = [...limbs().filter(b => !closure(B, [b.id]).segs.some(s => B.d.orgs.some(o => VITAL.includes(o.type) && o.e.mod === s))), ...ex('org', o => !VITAL.includes(o.args[0])), ...ex('web'), ...ex('vary'), ...ex('mark')]; if (!c.length) return null; const i = one(c); i.off = true; return `Lost its ${i.kind === 'bud' ? n(i.id) : i.kind === 'org' ? ORG[i.args[0]] : i.kind === 'web' ? 'membrane' : i.kind === 'vary' ? 'special ' + n(i.args[0]) : 'markings'}`;
    }
    if (op === 'duplicate') { if (flip(.2)) { const o = one(ex('org', x => !VITAL.includes(x.args[0]))); if (!o) return null; const c = copy(o); c.id = fork(G, 'org', o.id, salt); o.body.vol *= .6; c.body.vol *= .6; c.site.along = clamp(c.site.along + .3 * side(), 0, 1); c.feeds = []; G.ins.push(c); return `${cap(ORG[o.args[0]])} split in two`; } const b = one(limbs()); if (!b) return null; const c = copy(b), h = B.F.get(b.id).chains[0].host, H = h.ch.els; c.id = c.row = fork(G, 'bud', b.id, salt); const e = one(H.filter(x => x.mod !== b.args[0] || !Gn.pick(b.sel, x.n).has(x.i))) || null; if (e && typeof c.site.along === 'number') { c.args = [e.mod]; c.sel = selText([e.i], e.n); } else c.site.around = clamp(c.site.around + side() * (45 + 30 * rng()), 0, 180); G.ins.push(c); return `${cap(n(b.id))} duplicated to a new place`; }
    if (op === 'specialise') {
      const V = o => ({ kind: 'vary', id: fresh(G, 'vary', 'v', salt), off: false, size: fill('vary', 'size'), pose: fill('vary', 'pose'), sel: 'all', side: 'any', mode: 'host', swap: [], omit: false, ...o }), big = () => Math.exp(side() * (lv === 2 ? .35 + .5 * rng() : .2 + .3 * rng())), f = one([...B.F.values()].filter(x => x.host && x.stations > 1));
      if (f && flip(.6)) { const hs = uniq(f.chains.map(c => c.host)).sort((a, b) => a.k - b.k), e = flip(.6) ? hs[0] : one(hs), v2 = V({ args: [f.id], sel: selText([e.i], e.n), side: lv === 2 && flip(.04) ? 'right' : 'any' }); if (flip(.5)) v2.size.scale = big(); else v2.size[one(['len', 'girth'])] = big(); if (flip(.3)) v2.pose.lean = side() * (15 + 25 * rng()); if (flip(.35)) { const p = one(f.I.parts), s = G.ins.find(i => i.kind === 'seg' && i.id === p.seg), c = copy(s); c.id = fork(G, 'seg', s.id, salt); jog('seg', 'shape', c.shape); G.ins.push(c); for (const m of ex('mus', m => m.args[0] === s.id)) { const y = copy(m); y.id = fork(G, 'mus', m.id, salt); y.args = [c.id, m.args[1]]; G.ins.push(y); } v2.swap = [[s.id, c.id]]; } G.ins.push(v2); return `${v2.side === 'right' ? 'One of the ' : e === hs[0] ? 'First pair of ' : 'One pair of '}${n(f.id)} specialised`; }
      const b = one(ex('bud', x => sum(x.parts.map(p => p.n)) > 2)); if (!b) return null; const N = sum(b.parts.map(p => p.n)), w = Math.max(1, Math.round(N * (.15 + .3 * rng()))), a = Math.floor(rng() * (N - w + 1)), v3 = V({ args: [b.id], mode: 'own', sel: selText(Array.from({ length: w }, (_, i) => a + i), N) }), z = one(['girth', 'flat', 'bend', 'waist']); if (z === 'bend') v3.pose.bend = side() * (8 + 18 * rng()) * (lv === 2 ? 1.5 : 1); else if (z === 'waist') { v3.sel = selText([a], N); v3.size.girth = .4 + .25 * rng(); } else v3.size[z] = big(); G.ins.push(v3); return `A stretch of the ${n(b.id)} ${z === 'bend' ? 'bent' : z === 'waist' ? 'pinched into a waist' : v3.size[z] > 1 ? z === 'flat' ? 'grew taller' : 'thickened' : z === 'flat' ? 'flattened' : 'thinned'}`;
    }
    if (op === 'fuse') { if (flip(.6)) { const s = one(ex('seg', x => ['flex', 'swing', 'twist'].some(a => x.joint[a][1] - x.joint[a][0]))); if (!s) return null; for (const a of ['flex', 'swing', 'twist']) s.joint[a] = [0, 0]; return `A joint in the ${owner(s.id)} locked`; } const b = one(limbs().filter(x => x.sides === 'both' && B.F.get(x.id).depth === 2)); if (!b) return null; b.sides = 'mid'; return `${cap(n(b.id))} fused into one on the midline`; }
    if (op === 'delete') { const c = G.ins.filter(i => i.off || ['mark', 'vary', 'web'].includes(i.kind) || i.kind === 'org' && !VITAL.includes(i.args[0]) && !G.ins.some(o => o.kind === 'org' && o.feeds.includes(i.id))); if (!c.length) return null; const i = one(c); G.ins.splice(G.ins.indexOf(i), 1); return `Lost ${i.kind === 'org' ? 'its ' + ORG[i.args[0]] : i.kind === 'web' ? 'a membrane' : i.kind === 'mark' ? 'some markings' : 'a trait'} for good`; }
    if (op === 'novo') {
      const kind = draw(rng, [['limb', 30], ['organ', 30], ['gland', 12], ['web', 18], ['mark', 10]])[0], els = B.root.els, e = one(els), skin = B.hide;
      if (kind === 'limb') {
        const sid = fresh(G, 'seg', 's', salt), med = flip(.25), cnt = 1 + Math.floor(rng() * 4), g = .06 + .16 * rng(), H = els.filter(x => x.mod === e.mod), series = !med && e.n > 2 && flip(.6), sel = series ? (flip(.35) ? '25%..75%' : flip(.4) && e.n > 3 ? '0..-1/2' : 'all') : selText([e.i], e.n);
        const s = { kind: 'seg', id: sid, off: false, args: [], shape: { ...fill('seg', 'shape'), len: r3(.3 + .5 * rng()), w: [1.15, 1, .9, .75].map(x => x * g) }, tissue: { ...fill('seg', 'tissue'), bone: .2, muscle: .4, cavity: .08, wall: .32 }, joint: { ...fill('seg', 'joint'), swing: [-40, 40] }, skin }; s.shape.h = s.shape.w.slice(); if (flip(.3)) s.shape.h = s.shape.w.map(x => x * .3); G.ins.push(s);
        const b = { kind: 'bud', id: fresh(G, 'bud', 'n', salt), off: false, args: [e.mod], sel, sides: med ? 'mid' : 'both', fan: [1, 0, 0], site: { ...fill('bud', 'site'), around: med ? (flip(.7) ? 0 : 180) : 40 + 100 * rng(), lean: -30 + 60 * rng(), depth: .1, scale: clamp(B.thick / e.unit * 1.6, .05, 2) }, time: fill('bud', 'time'), parts: [{ seg: sid, n: cnt, taper: [1, .6], bulge: 0 }] }; b.row = b.id; G.ins.push(b); G.ins.push({ kind: 'mus', id: fresh(G, 'mus', 'u', salt), off: false, args: [sid, 'swing'], build: fill('mus', 'build'), fibre: fill('mus', 'fibre') }); return med ? 'Grew a new structure on the midline' : series ? 'Grew a new series of limbs' : 'Grew a new pair of limbs';
      }
      const O = (t, o) => ({ kind: 'org', id: fresh(G, 'org', 'o', salt + t), off: false, args: [t, e.mod], sel: selText([e.i], e.n), sides: 'mid', mode: 'each', site: fill('org', 'site'), body: { vol: .06, eff: .5 }, spec: {}, feeds: [], ...o }), r = () => r3(.3 + .5 * rng());
      if (kind === 'organ') { const t = one(['eye', 'ear', 'chemo', 'touch', 'vibro', 'electro', 'store', 'float', 'lamp', 'zap', 'ganglion']), spec = SENSE.includes(t) ? { acuity: r(), field: r(), range: r() } : t === 'store' ? { dense: r() } : t === 'ganglion' ? { relay: r() } : { control: r(), power: r() }; const out = ['eye', 'lamp', 'ear'].includes(t); G.ins.push(O(t, { spec, sides: out ? 'both' : 'mid', site: { along: r3(rng()), around: out ? 40 + 60 * rng() : 0, depth: out ? .02 : .5 }, body: { vol: out ? .012 : .07, eff: .5 } })); return `Grew ${/s$/.test(ORG[t]) ? 'new ' : 'a new '}${ORG[t]}`; }
      if (kind === 'gland') { const stuff = one(['ink', 'silk', 'venom', 'acid', 'glue', 'scent']), tip = one([...B.F.values()].filter(f => f.host).map(f => f.chains[0].els.at(-1))) || els.at(-1), p = O('port', { args: ['port', tip.mod], sel: selText([tip.i], tip.n), site: { along: 1, around: 0, depth: .1 }, body: { vol: .04, eff: .5 }, spec: { bore: r(), throw: r() } }); G.ins.push(p); G.ins.push(O('gland', { spec: { potency: r(), rate: r(), stuff }, feeds: [p.id] })); return `Grew ${stuff === 'ink' || stuff === 'acid' ? 'an' : 'a'} ${stuff} gland and a nozzle`; }
      if (kind === 'web') { const f = one([...B.F.values()].filter(x => x.host && x.len > .3)); if (!f) return null; const sid = fresh(G, 'skin', 'k', salt), base = B.ix['skin ' + skin], tone = base ? copy(base.tone) : fill('skin', 'tone'); tone.hue = (tone.hue + 40 * side() * rng() + 360) % 360; tone.lum = clamp(tone.lum + .12, 0, .85); G.ins.push({ kind: 'skin', id: sid, off: false, args: [], cover: fill('skin', 'cover'), coat: { perm: .1, clear: .25, gloss: .1 }, tone }); const to = f.stations > 1 ? 'next' : f.I.fan[0] > 2 ? 'ring' : flip(.6) ? 'host' : 'free'; G.ins.push({ kind: 'web', id: fresh(G, 'web', 'w', salt), off: false, args: [f.I.row], span: { ...fill('web', 'span'), to, upto: r3(.5 + .5 * rng()) }, sheet: fill('web', 'sheet'), skin: sid }); return `Grew a membrane on its ${n(f.id)}`; }
      const form = one(['stripe', 'ring', 'spot', 'eyespot', 'blotch', 'gradient']); G.ins.push({ kind: 'mark', id: fresh(G, 'mark', 'm', salt), off: false, args: [skin], form: { ...fill('mark', 'form'), form, count: 1 + Math.floor(rng() * 6), width: r3(.15 + .3 * rng()), jitter: r3(.4 * rng()) }, ink: { hue: Math.round(360 * rng()), sat: r(), lum: r3(.2 + .6 * rng()), alpha: r3(.6 + .4 * rng()) }, where: null }); return `Developed ${form === 'gradient' ? 'a colour gradient' : form + ' markings'}`;
    }
    return null;
  }

  // ---- breed
  const INSIDE = .25; // how often an influence that cannot be seen from outside, such as a bigger gut, is let through
  // Colours and patterns. OWN: how often one comes just as the donor has it, at every variance, and not mixed or fainter. SELDOM: they weigh less than other influences, or every other offspring would only have another colour.
  // They need not be measurably nearer the donor: what they take is always the donor's, but the measure is of the whole body's mean colour, and for two very different ones it is at its limit, so that nothing between them would count
  const LOOK = /^(tune .* (tone|ink|form)|graft mark .*)$/, OWN = 1 / 3, SELDOM = .2;
  const grow = G => { try { return study(canon(G)); } catch { return null; } };
  function mutation(B, v, rng, salt) {
    let held = null, dim = null; for (let i = 0; i < (v === 'high' ? 24 : 14); i++) { const G = copy(B.G); let label = null; try { label = mutateOnce(G, B, v, rng, salt + i); } catch { } if (!label) continue; const E = grow(G); if (!E || !viable(B, E) || v === 'low' && E.segs !== B.segs) continue; const vis = seen(B, E), far = apart(B.M, E.M); if (vis < .12 && far < .012) continue; const r = { E, label, far, vis, cls: 'mutation', key: 'mutation' }; if (vis < .12 && rng() > INSIDE) { dim ||= r; continue; } if (v !== 'high') return r; if (held) return far > held.far ? r : held; held = r; }
    if (held || dim) return held || dim; const G = copy(B.G), s = G.ins.find(i => i.kind === 'skin' && i.id === B.hide) || G.ins.find(i => i.kind === 'skin'); if (!s) throw Error('This genome has no skin to change, so nothing could be bred from it.'); s.tone.hue = (s.tone.hue + 40) % 360; s.tone.lum = clamp(s.tone.lum + (s.tone.lum > .5 ? -.12 : .12), 0, 1); const E = grow(G); return { E, label: 'Colour changed', far: apart(B.M, E.M), vis: 1, cls: 'mutation', key: 'mutation' };
  }
  const CENTRE = { low: .15, moderate: .45, high: .8 };
  const weigh = (c, v, memory) => (c.cls === 'loss' ? .35 : LOOK.test(c.key) ? SELDOM : 1) * (.25 + .75 * Math.sqrt(c.foot)) * (Math.exp(-((c.d - CENTRE[v]) ** 2) / (2 * .18 ** 2)) + .02) * .25 ** Math.min(3, memory[c.key] || 0);
  // base and donor are genome texts; leave the donor out (or give the same text) for a spontaneous mutation
  function breed({ base, donor, variance = 'moderate', attempt = 0, memory = {}, name, donorName = 'the donor' }) {
    Gn.parse(base); const B = study(read(base)), alone = !donor || donor.trim() === base.trim(), seed = hash([B.text, alone ? '' : donor, variance, attempt].join('|')), rng = random(seed), salt = seed.toString(36); let out = null, spare = null, dim = null, tried = 0;
    if (!alone) {
      Gn.parse(donor); const D = study(read(donor)), M = match(B, D), pool = candidates(B, D, M, donorName), was = apart(B.M, D.M);
      while (pool.length && tried < 10 && !out) {
        const heads = new Map(); for (const c of pool) { c.w = weigh(c, variance, memory); heads.set(c.head, Math.max(heads.get(c.head) || 0, c.w)); } const h = draw(rng, [...heads])[0], c = draw(rng, pool.filter(x => x.head === h), x => x.w); pool.splice(pool.indexOf(c), 1); tried++;
        const lam = variance === 'low' ? .2 + .3 * rng() : variance === 'moderate' ? .5 + .4 * rng() : rng() < .6 ? 1 : 1 + .3 * rng(), sc = variance === 'low' ? .3 + .2 * rng() : variance === 'moderate' ? .5 + .3 * rng() : .8 + .2 * rng();
        const rolls = c.cls === 'tune' ? [1, 1.5, .5].map(k => ({ lam: lam * k, step: 1, scale: sc })) : [1, .5, .25].flatMap(k => (c.cls === 'graft' && /^graft (rule|web)/.test(c.key) ? [0, 25, -25, 50, -50, 70] : [0]).map(shift => ({ lam, step: k, scale: sc * k, shift })));
        const look = LOOK.test(c.key); if (look && random(hash(salt + tried + 'own'))() < OWN) rolls.unshift({ ...rolls[0], lam: 1, scale: 1 });
        for (const r of rolls) {
          Object.assign(r, { v: variance, salt: salt + tried }); const G = copy(B.G); let ok = true; try { ok = c.run(G, r) !== false; } catch { ok = false; } if (!ok) continue; const E = grow(G); if (!E || !viable(B, E) || variance === 'low' && E.segs !== B.segs) continue;
          const vis = seen(B, E), far = apart(B.M, E.M); if (vis < .12 && far < .012) continue; const q = { E, label: c.say(r), far, vis, cls: c.cls, key: c.key }; if (look || apart(E.M, D.M) < was - 1e-4) { if (vis >= .12 || rng() < INSIDE) { out = q; break; } dim ||= q; break; } spare ||= q;
        }
      }
      out ||= dim || spare;
    }
    const chance = !out; out ||= mutation(B, variance, rng, salt); const E = out.E; if (name) E.G.name = name; const text = write(E.G);
    return { text, change: out.label, kind: out.cls, key: chance ? null : out.key, spontaneous: chance, inside: out.vis < .12, from: tally(B), to: tally(E), bold: out.far };
  }
  const tally = S => ({ segments: S.segs, limbs: S.limbs, membranes: S.panels, organs: S.d.orgs.length, size: Math.max(...S.size), mass: S.mass });
  const inspect = text => { Gn.parse(text); const S = study(read(text)); return { ...tally(S), problems: [...S.bad.keys()] }; };
  return { read, write, study, match, candidates, breed, inspect, apart, LEVELS };
})();
if (typeof module !== 'undefined') module.exports = Genetics;
