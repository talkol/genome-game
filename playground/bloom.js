// Mother's body, designed by hand. She is not a creature: she has no DNA, is in no library, and cannot be bred, hurt or fought. She is rooted in one place, half sunk into the ground, and never leaves it.
// The words below only borrow the notation that creatures are written in, because the same builder can then make her skin, and every drawing style fits her too. No interface; also runs in Node.
const Bloom = (() => {
  const Gn = typeof Genome !== 'undefined' ? Genome : require('./genome.js'), Bo = typeof Body !== 'undefined' ? Body : require('./body.js');
  const seg = (id, long, wide, high, rest, skin, tissue, joint) => `seg ${id}\n  shape len ${long} w ${wide}${high ? ' h ' + high : ''}\n  tissue ${tissue}\n  joint ${joint}${rest ? ' rest ' + rest : ''}\n  skin ${skin}`;
  const blade = skin => (id, long, wide, high, bend) => seg(id, long, wide, high, bend ? `${bend} 0 0` : '', skin, 'muscle 0.3 cavity 0.05 wall 0.65 turgor 0.2', 'flex -20..20 swing -10..10'), leaf = blade('leaf'), petal = blade('inner'); // a flat piece. bend: over towards the middle, or away from it if negative
  const root = (id, long, wide, bend = 0, side = 0) => seg(id, long, wide, '', bend || side ? `${side} ${bend} 0` : '', 'bark', 'muscle 0.3 cavity 0.2 wall 0.5', 'flex -6..6 swing -6..6'); // bend: down, or up if negative. side: to one side
  const bud = (name, on, where, at, ...parts) => `bud ${name} ${on}\n  where all ${where}\n  site along ${at}\n  time onset 0.02\n${parts.map(p => '  part ' + p).join('\n')}`, THICK = '0.12 0.08 0.06 0.05', THIN = '0.05 0.045 0.045 0.045', TIP = '0.045 0.04 0.035 0.03';
  const plan = () => [
    'genome mother lang 3', 'size 0.5',
    'skin amber\n  cover bare grain 0\n  coat perm 0.5 clear 0.6 gloss 0.6\n  tone hue 31 sat 0.98 lum 0.47',
    'skin bark\n  cover bare grain 0.3 relief 0.7\n  coat perm 0.1\n  tone hue 262 sat 0.06 lum 0.56 shade 0.1',
    'skin inner\n  cover bare grain 0.2 relief 0.4\n  coat perm 0.3 gloss 0.2\n  tone hue 342 sat 0.24 lum 0.58',
    'skin leaf\n  cover bare grain 0.2 relief 0.6\n  coat perm 0.3 gloss 0.15\n  tone hue 164 sat 0.16 lum 0.52',
    root('foot', .1, .2), root('stem', .95, '0.44 0.4 0.4 0.42').replace('swing -6..6', 'swing -6..6 rest -90 0 0'), // a short foot that lies flat, and the stem that rises from it
    seg('orb', 1.11, '0.296 0.688 0.74 0.577', '', '', 'amber', 'muscle 0.05 cavity 0.85 wall 0.1 turgor 1', 'flex 0..0 swing 0..0'), // the chamber
    // three tall leaves that close over the chamber from behind, six low ones that curl outwards, and four petals around it
    leaf('hood~a', .62, '0.2 0.4 0.56 0.68', THICK), leaf('hood~b', .62, '0.68 0.8 0.88 0.9', THIN, 40), leaf('hood~c', .6, '0.9 0.9 0.84 0.74', .045, 10), leaf('hood~d', .42, '0.74 0.68 0.58 0.48', .045, 22), leaf('hood~e', .4, '0.48 0.4 0.28 0.08', TIP, 26),
    leaf('leaf~a', .62, '0.2 0.4 0.56 0.66', THICK), leaf('leaf~b', .62, '0.66 0.76 0.82 0.84', THIN, 34), leaf('leaf~c', .4, '0.84 0.84 0.78 0.7', .045, 6), leaf('leaf~d', .36, '0.7 0.64 0.55 0.46', .045, -58), leaf('leaf~e', .34, '0.46 0.38 0.26 0.08', TIP, -62),
    petal('pet~a', .7, '0.16 0.4 0.56 0.64', '0.1 0.07 0.05 0.045'), petal('pet~b', .55, '0.64 0.66 0.6 0.5', '0.045 0.04 0.04 0.035', 30), petal('pet~c', .4, '0.5 0.42 0.28 0.06', '0.04 0.035 0.03 0.03', 8),
    // thick roots that run out over the land, wind and slowly sink into it, and thin ones between them that are gone sooner. What is below SOIL is never seen
    root('root~a', .42, '0.4 0.34 0.29 0.25'), root('root~b', .5, '0.25 0.22 0.19 0.17', 22, 20), root('root~c', .6, '0.17 0.15 0.13 0.11', -7, -38), root('root~d', .6, '0.11 0.09 0.07 0.04', 3, 34),
    root('fine~a', .36, '0.22 0.18 0.15 0.13'), root('fine~b', .42, '0.13 0.12 0.1 0.09', 20, -30), root('fine~c', .5, '0.09 0.08 0.06 0.03', -4, 36), root('twig~a', .4, '0.11 0.1 0.09 0.08'), root('twig~b', .45, '0.08 0.07 0.05 0.03', 3, 28),
    'bud axis -\n  time onset 0\n  part foot\n  part stem', bud('chamber', 'stem', 'mid', 'P around 0', 'orb'), bud('hood', 'stem', 'mid fan 3 0 58', 'P around 122 lean 58 scale 1.2', 'hood~a', 'hood~b', 'hood~c', 'hood~d', 'hood~e'), bud('leaves', 'stem', 'mid fan 6 0 50', 'P around 55 lean 66', 'leaf~a', 'leaf~b', 'leaf~c', 'leaf~d', 'leaf~e'),
    bud('petals', 'stem', 'mid fan 4 0 52', 'P around 102 lean 52', 'pet~a', 'pet~b', 'pet~c'), bud('roots', 'stem', 'mid fan 7', '0.6 around 0 lean 8', 'root~a', 'root~b', 'root~c', 'root~d'), bud('fine', 'stem', 'mid fan 7 0 26', '0.52 around 26 lean 4', 'fine~a', 'fine~b', 'fine~c'), bud('twigs', 'root~c', 'right', '0.1 around 12 lean 48', 'twig~a', 'twig~b'),
    'mark spots leaf\n  form spot count 5 width 0.1 jitter 0.9\n  ink hue 330 sat 0.16 lum 0.44 alpha 0.5', 'mark veins inner\n  form stripe count 7 width 0.14\n  ink hue 340 sat 0.4 lum 0.42 alpha 0.45'
  ].join('\n') + '\n';
  // ---- how she moves. She is a fixture, so none of this comes from joints, muscles or anything learned: every part simply does what looks right. In place, that is: her stem never moves, and her roots stay in the ground
  // mood: { time, shut: her leaves, 1 closed over the chamber, 0 at rest, below 0 thrown open or drooping, fold: the same for the petals, beat: how much larger the chamber is than at rest, stir: how much the leaves sway,
  //         drink: how strongly something runs up her roots, flow: how far that has come, reach: [x, y], the way her roots stretch }
  const wave = (x, w) => Math.exp(-((x - Math.round(x)) ** 2) / (2 * w * w)), { mul } = Gn, flip = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  const SHUT = { b: 30, c: 26, d: 74, e: 58 }, HOOD = { b: 14, c: 16, d: 24, e: 20 }, OPEN = { b: 34, c: 14, d: 10, e: 8 }; // degrees, for each piece of a leaf
  function rig(body, chamber) {
    const { els } = body, out = new Float32Array(3840), R = [], at = [], size = els.map(() => [1, 1, 1]), kin = e => e.prev || e.host, first = e => { while (e.prev) e = e.prev; return e; }, mod = els.map(e => e.mod.split('~')), way = els.map(e => { const f = first(e), d = [f.F[0], f.F[1]], l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l]; }); // way: where the leaf or root it belongs to points, seen from above
    const own = els.map(e => (first(e).id * 2.399) % (2 * Math.PI)), stretch = (e, v) => { const z = size[e.id], F = e.F, k = [0, 1, 2].map(i => (F[3 * i] * v[0] + F[3 * i + 1] * v[1] + F[3 * i + 2] * v[2]) * z[i]); return [0, 1, 2].map(i => F[i] * k[0] + F[3 + i] * k[1] + F[6 + i] * k[2]); };
    function pose({ time = 0, shut = 0, fold = 0, beat = 0, stir = 0, drink = 0, flow = 0, reach = [0, 0] }) {
      for (const e of els) {
        const i = e.id, P = kin(e), [part, q] = mod[i], z = size[i]; let f = 0, s = 0; z[0] = z[1] = z[2] = 1;
        if ((part === 'leaf' || part === 'hood') && q !== 'a') { const T = part === 'hood' ? HOOD : SHUT; f = shut > 0 ? T[q] * shut : OPEN[q] * shut * (part === 'hood' ? .55 : 1); f += stir * (2.2 * Math.sin(time * .9 + own[i] + e.k * .5) + 1.4 * Math.sin(time * 1.7 + 2 * own[i])); s = stir * 1.3 * Math.sin(time * .7 + 3 * own[i]); }
        else if (part === 'pet' && q !== 'a') f = 22 * fold + stir * 1.6 * Math.sin(time * 1.1 + own[i]);
        else if (part === 'root' || part === 'fine' || part === 'twig') { const h = part === 'twig' ? kin(e) : e, far = (h.k + (part === 'twig' ? .9 : .5)) / 4, w = 1 + .55 * drink * wave(flow + far + own[h.id] / 6.283, .13), to = Math.max(0, way[h.id][0] * reach[0] + way[h.id][1] * reach[1]); z[1] = z[2] = w; if (part === 'root') { s = to * [0, -5, -2, 0][e.k]; z[0] = 1 + .2 * to * (e.k === 1 || e.k === 2 ? 1 : 0); } }
        else if (e === chamber) { z[0] = 1 + .8 * beat; z[1] = z[2] = 1 + beat; }
        if (!P) { R[i] = [1, 0, 0, 0, 1, 0, 0, 0, 1]; at[i] = e.p; } else { const d = Gn.app(R[P.id], stretch(P, e.p.map((v, j) => v - P.p[j]))); at[i] = at[P.id].map((v, j) => v + d[j]); R[i] = f || s ? mul(R[P.id], mul(mul(e.F, Gn.rot(f, s, 0)), flip(e.F))) : R[P.id]; }
        const F = e.F, G = mul(R[i], mul([F[0] * z[0], F[1] * z[0], F[2] * z[0], F[3] * z[1], F[4] * z[1], F[5] * z[1], F[6] * z[2], F[7] * z[2], F[8] * z[2]], flip(F))), h = Gn.app(G, e.p), o = 12 * i; out.set([G[0], G[3], G[6], at[i][0] - h[0], G[1], G[4], G[7], at[i][1] - h[1], G[2], G[5], G[8], at[i][2] - h[2]], o);
      } return out;
    }
    const tip = (i, f) => { const e = els[i], o = 12 * i, x = [0, 1, 2].map(k => e.p[k] + (e.q[k] - e.p[k]) * f); return [0, 1, 2].map(k => out[o + 4 * k] * x[0] + out[o + 4 * k + 1] * x[1] + out[o + 4 * k + 2] * x[2] + out[o + 4 * k + 3]); }; // where a point of a part is in the last pose
    return { pose, tip, count: els.length };
  }
  // her body for a drawing style. chamber: the segment that is her chamber, stem: the one she rises from, soil: how high the land lies there, tips: where her roots go into it, as [segment, how far along]
  const SOIL = .285; function build(L) {
    const body = Bo.build(Gn.develop(Gn.parse(plan())), L), of = m => body.els.filter(e => e.mod === m), chamber = of('orb')[0], over = (e, f) => e.p[2] + (e.q[2] - e.p[2]) * f + e.w[f < .5 ? 0 : 3] - SOIL, tips = body.els.filter(e => /^(root|fine|twig)/.test(e.mod) && over(e, 0) > 0 && over(e, 1) < 0).map(e => [e.id, over(e, 0) / (over(e, 0) - over(e, 1))]); return { body, rig: rig(body, chamber), chamber, stem: of('stem')[0], soil: SOIL, tips };
  }
  return { plan, build };
})();
if (typeof module !== 'undefined') module.exports = Bloom;
