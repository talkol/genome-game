// The rules of a biome: a place with its own land, light, water and creatures, that the player's creature walks through.
// A biome is data (FOREST below). From it ground() works out the land: where the sun falls, where water lies, what grows, and what is in the way. start() puts the creatures into it and step() lets time pass.
// Walking, smells and senses are the rules of the Senses map (roam.js, senses.js). New here are the shape of the land, drying out and drinking, what Mother sees, what she remembers of the land, and how the creatures of the place behave.
// No drawing here, that is trek.js. Also runs in Node. Lengths are in cells, x to the right, y away from the camera as it first looks, angles in radians.
const Biome = (() => {
  const need = (name, file) => typeof require !== 'undefined' && typeof module !== 'undefined' ? require(file) : name(), Ro = need(() => Roam, './roam.js'), Se = need(() => Senses, './senses.js'), Fl = need(() => Flora, './flora.js');
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2, near = Se.near, far = Math.hypot;

  // ---- the first biome: a damp forest floor under tall ferns, seen from close by. The worm that Mother grows here for free dries out in the sun
  // scale: how much larger and quicker everything is drawn than on the Senses map, because everyone here is tiny. most: the largest that anyone is drawn, in cells, for visitors from the library. smell: how many times further a smell carries, for the same reason
  const FOREST = {
    id: 'forest', name: 'Forest Floor', note: 'Damp, dim, and home to small things.', file: 'forest.json', free: 'worm', seed: 11, half: 27, scale: 3.5, most: 4.2, smell: 2.5,
    mother: { x: -5, y: -4, foot: 1.9, circle: 8.5 }, // circle: as far as her roots reach, and she sees everything there
    edge: [24, 25, 23.5, 22, 24, 25, 24, 22.5, 24, 25, 23, 22, 24.5, 25.5, 24.5, 23], // how far the land reaches, in 16 directions
    pools: [[[-1.2, -8.6, 1.35], [.2, -9.3, 1]], [[17, -4.5, 2.5], [18.8, -2.6, 2.2], [15.4, -6.3, 1.5]], [[-17.2, 10.6, 1.7], [-18.6, 9.2, 1.4]], [[8.4, -18.6, 1.6], [10, -18, 1.4]], [[7.5, 18, 1.5]]],
    suns: [[[8.6, -5.4, 3.7], [10.4, -1.2, 3.2], [7.4, -9.6, 2.5], [10.8, -9, 2.6]], [[-14.6, 16, 2.9], [-11, 18.4, 2.6]], [[-16.5, -12.5, 2.8], [-13, -15.2, 2.7]], [[1.5, -18, 2.4], [-2.4, -19.6, 2.1]], [[18.5, 10.5, 3], [16.6, 14, 2.3]], [[1, 13.2, 2], [3.4, 14.6, 1.7]]], // clearings where the light falls through
    logs: [{ x: -11.5, y: 7.6, long: 13, r: 1.25, turn: .24 }],
    roots: [[[-27, -1, 1.7], [-21, -2.6, 1.35], [-17.4, -4.4, .9], [-15.2, -7.4, .4]], [[27, 4, 1.7], [21, 3.4, 1.3], [15.6, 4.6, 1], [11.8, 4, .5], [9.6, 5, .2]], [[5, -27, 1.6], [4.6, -21, 1.2], [5.6, -16.6, .8], [4.2, -13.4, .35]], [[9, 27, 1.7], [11.4, 21, 1.35], [10.6, 16.6, .9], [12.6, 13.4, .4]], [[-27, 13, 1.4], [-23, 14.2, 1], [-20.4, 13.2, .4]]],
    stones: [[3.2, 1.8, .95], [4.3, .9, .5], [-16, 3, 1.1], [-15, 4.2, .6], [13, -13.6, 1.2], [14.6, -13, .7], [-6, 15.4, .9], [20.6, -9, 1], [-20, -7.5, .8], [2.6, 8.4, .7], [-8, -16, .75], [15.4, 19, .9], [-3.4, 20.6, .8]],
    thick: [[6.4, 8.6, 4.4], [12, 9, 4], [-1, 7.6, 3], [-20, 4, 4], [-9, -20, 4], [16, -18, 4.5], [20, -14, 4], [-20, -14, 4], [-5, 21, 4], [21, 16, 4]], // where the ferns stand close
    folk: [
      { who: 'caterpillar', x: -8.6, y: -8.4, roam: 2.6 }, { who: 'caterpillar', x: -15, y: -.6, roam: 3.4 }, { who: 'caterpillar', x: 14.4, y: -10.4, roam: 3 }, { who: 'caterpillar', x: 4.5, y: 11, roam: 3 },
      { who: 'snail', x: -7, y: 12.6, roam: 4 }, { who: 'snail', x: 11, y: 6, roam: 3 }, { who: 'snail', x: -7.4, y: -17.6, roam: 3.4 },
      { who: 'frog', x: 8, y: 9.4, look: -2.2 }, { who: 'frog', x: -18.6, y: 6.6, look: -.6 }
    ],
    dry: 17, slow: 420, drink: 2.6 // seconds in full sunlight until the worm is dry, in the shade, and seconds to drink its fill
  };
  const ALL = [FOREST];

  // ---- the land, as fields of numbers: FINE of them for each cell, read with at()
  const FINE = 4, WAY = 2 /* the same for finding a way */, KNOW = 3 /* and for what is remembered */;
  function at(land, f, x, y) { const n = land.n, u = clamp((x + land.half) * FINE - .5, 0, n - 1.001), v = clamp((y + land.half) * FINE - .5, 0, n - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * n + i; return lerp(lerp(f[o], f[o + 1], a), lerp(f[o + n], f[o + n + 1], a), b); }
  const melt = (list, x, y, k = .9) => { let s = 0, best = -99; for (const [a, b, r] of list) { const d = r - far(x - a, y - b); best = Math.max(best, d); s += Math.exp(d / k); } return s > 1e-9 ? Math.max(best, k * Math.log(s)) : best; }; // how far inside a group of circles that run into each other
  const wavy = (x, y, s, f) => Fl.noise(x * f + s, y * f - s * 2.3) - .5;
  const rim = (P, x, y) => { const n = P.edge.length, a = (Math.atan2(y, x) / TAU + 1) % 1 * n, i = Math.floor(a), t = a - i, s = t * t * (3 - 2 * t); return lerp(P.edge[i % n], P.edge[(i + 1) % n], s) + 2.4 * wavy(x, y, 5, .35) - far(x, y); };
  const line = (x, y, [ax, ay, ar], [bx, by, br]) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return far(x - ax - dx * t, y - ay - dy * t) - lerp(ar, br, t) * .92; };
  const ends = l => [-1, 1].map(s => [l.x + Math.cos(l.turn) * s * (l.long / 2 - l.r * .6), l.y + Math.sin(l.turn) * s * (l.long / 2 - l.r * .6), l.r]);

  function ground(P) {
    const R = Fl.dice(P.seed), { half } = P, n = 2 * half * FINE, field = () => new Float32Array(n * n), land = { plan: P, half, n, sun: field(), water: field(), moss: field(), lush: field() /* where low plants like to grow */, cover: field(), wall: field(), things: [], solids: [], made: [] }, M = P.mother;
    const solid = (d, big) => land.solids.push({ d, big }); // big: it also stops the eye
    for (const l of P.logs) { const [a, b] = ends(l); solid((x, y) => line(x, y, a, b), true); } for (const r of P.roots) for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i]; solid((x, y) => line(x, y, a, b), a[2] > .7); } solid((x, y) => far(x - M.x, y - M.y) - M.foot, true);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) / FINE - half, y = (j + .5) / FINE - half, o = j * n + i; let s = -9, w = -9; for (const g of P.suns) s = Math.max(s, melt(g, x, y)); for (const g of P.pools) w = Math.max(w, melt(g, x, y, .5)); const home = far(x - M.x, y - M.y);
      const fleck = soft(.7, .8, Fl.noise(x * .62 + 40, y * .62)) * soft(.45, .6, Fl.noise(x * .17 - 9, y * .17)) * .8 * soft(M.circle * .5, M.circle * .9, home); land.sun[o] = Math.max(soft(-.55, .55, s + 1.7 * wavy(x, y, 3, .7) + .9 * wavy(x, y, 8, 1.9)), fleck); land.water[o] = w + .5 * wavy(x, y, 17, .8);
      land.lush[o] = clamp(.42 + 1.05 * wavy(x, y, 23, .21) + .45 * wavy(x, y, 29, .7) + .3 * soft(-2.6, -.2, land.water[o]) - .45 * soft(-1, .6, s), 0, 1); land.moss[o] = land.lush[o] * soft(M.circle, M.circle + 3, home); /* no moss around Mother: her ground is bare earth and leaves */ }
    plant(P, land, R); // it may add solids
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) / FINE - half, y = (j + .5) / FINE - half; let d = rim(P, x, y); for (const s of land.solids) d = Math.min(d, s.d(x, y)); land.wall[j * n + i] = d; }
    grid(land); return land;
  }

  // ---- what grows and lies there. Each thing: { kind, i: which of its shapes, x, y, z, s: size, yaw, tx, ty: how it leans, tint, seed }. It is the same every time, so that a player can learn the place
  function plant(P, land, R) {
    const { half, things, made } = land, M = P.mother, T = (kind, x, y, s, o = {}) => { const t = { kind, i: Math.floor(R() * 97), x, y, z: 0, s, yaw: R() * TAU, tx: 0, ty: 0, tint: [1, 1, 1], seed: R(), ...o }; things.push(t); return t; }, sun = (x, y) => at(land, land.sun, x, y), pool = (x, y) => at(land, land.water, x, y), home = (x, y) => far(x - M.x, y - M.y), free = (x, y, r) => land.solids.every(s => s.d(x, y) > r), lie = [];
    const shade = (x, y, r, k) => { const { n } = land, a = Math.max(0, Math.floor((x - r + half) * FINE)), b = Math.min(n - 1, Math.ceil((x + r + half) * FINE)), c = Math.max(0, Math.floor((y - r + half) * FINE)), d = Math.min(n - 1, Math.ceil((y + r + half) * FINE)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const q = 1 - far((i + .5) / FINE - half - x, (j + .5) / FINE - half - y) / r; if (q > 0) { const o = j * n + i; land.cover[o] = 1 - (1 - land.cover[o]) * (1 - k * q * q * (3 - 2 * q)); } } }; // the dimness under it
    const spread = (many, gap, test, make) => { for (let i = 0, tries = 0; i < many && tries < many * 40; tries++) { const a = R() * TAU, r = Math.sqrt(R()) * (half - 1.4), x = Math.cos(a) * r, y = Math.sin(a) * r, k = test(x, y); if (!(R() < k) || lie.some(q => far(q[0] - x, q[1] - y) < gap * .5 + q[2] * .5)) continue; lie.push([x, y, gap]); make(x, y); i++; } }, tone = (a, b) => { const t = R(); return a.map((v, i) => lerp(v, b[i], t)); };
    for (const l of P.logs) { const s = Fl.log(l.x * 7 | 0, l.long, l.r); made.push(s); T('log', l.x, l.y, 1, { shape: s, yaw: l.turn }); const C = Math.cos(l.turn), S = Math.sin(l.turn), on = (u, a) => { const y = Math.cos(a) * l.r, x = u * l.long / 2; return [l.x + C * x - S * y, l.y + S * x + C * y, l.r * .8 + Math.sin(a) * l.r]; }; for (let i = 0; i < 15; i++) { const [x, y, z] = on(R() * 1.7 - .85, Math.PI / 2 + (R() - .5) * 1.1); T(i % 5 === 4 ? 'bonnets' : 'cushion', x, y, .7 + .6 * R(), { z: z - .1 }); } for (let i = 0; i < 4; i++) { const u = -.62 + .4 * i + .1 * R(), [x, y] = on(u, i % 2 ? .1 : Math.PI - .1); T('brackets', x, y, .9 + .35 * R(), { z: .12, yaw: l.turn + (i % 2 ? 1 : -1) * Math.PI / 2 }); } const [a, b] = ends(l); for (let t = 0; t <= 1; t += .08) shade(lerp(a[0], b[0], t), lerp(a[1], b[1], t), l.r + 1.1, .55); }
    P.roots.forEach((r, i) => { const s = Fl.root(r, i + 3); made.push(s); T('root', 0, 0, 1, { shape: s, yaw: 0 }); for (let k = 1; k < r.length; k++) for (let t = 0; t < 1; t += .2) { const x = lerp(r[k - 1][0], r[k][0], t), y = lerp(r[k - 1][1], r[k][1], t), w = lerp(r[k - 1][2], r[k][2], t); shade(x, y, w + .9, .5); if (w > .6 && R() < .5) T('cushion', x + (R() - .5) * w, y + (R() - .5) * w, .6 + .5 * R(), { z: w * .92 - .1 }); } });
    const mum = Fl.threads(M.circle, M.foot * .8, 5); made.push(mum); T('threads', M.x, M.y, 1, { shape: mum, yaw: 0 }); for (const [x, y] of mum.tips) if (pool(M.x + x, M.y + y) < -.1) T('bud', M.x + x, M.y + y, .9 + .5 * R()); for (let i = 0; i < 26; i++) { const a = (i + .6 * R()) / 26 * TAU, r = M.circle + .3 * (R() - .5), x = M.x + Math.cos(a) * r, y = M.y + Math.sin(a) * r; if (pool(x, y) < -.1) T('bud', x, y, .55 + .5 * R()); } shade(M.x, M.y, M.foot + 2, .5);
    for (const [x, y, r] of P.stones) { land.solids.push({ d: (a, b) => far(a - x, b - y) - r * .86, big: false }); T('stone', x, y, r, { tint: tone([.6, .6, .57], [.5, .52, .54]) }); shade(x, y, r + .8, .6); lie.push([x, y, 2 * r]); }
    // the wall of ferns around the land, then the thickets, then single plants
    for (let i = 0; i < 64; i++) { const a = (i + R()) / 64 * TAU, x0 = Math.cos(a), y0 = Math.sin(a); let r = 18; while (r < half + 6 && rim(P, x0 * r, y0 * r) > -.5 - 2.4 * (i % 3)) r += .3; T('fern', x0 * r, y0 * r, 1.05 + .4 * R(), { tint: tone([.8, .86, .84], [1, 1, .9]) }); }
    const thick = (x, y) => Math.max(...P.thick.map(([a, b, r]) => 1 - far(x - a, y - b) / r)), green = () => tone([.82, .95, .85], [1.12, 1.06, .9]), folk = (x, y) => Math.min(...P.folk.map(f => far(f.x - x, f.y - y)));
    const fern = (x, y, s) => { land.solids.push({ d: (a, b) => far(a - x, b - y) - .2, big: false }); T('fern', x, y, s, { tint: green() }); shade(x, y, 2.9 * s, .62); };
    spread(40, 3.1, (x, y) => rim(P, x, y) > 1 && pool(x, y) < -.6 && free(x, y, .9) && home(x, y) > M.circle + 1.6 && folk(x, y) > 1.3 && sun(x, y) < .3 ? .04 + 1.3 * Math.max(0, thick(x, y)) : 0, (x, y) => fern(x, y, .8 + .38 * R())); for (const [x, y] of [[-12, -7.6], [-9.4, 1.4], [1.6, -3]]) fern(x, y, .72); // three inside her circle, near its edge
    const open = (x, y, r) => rim(P, x, y) > -1 && pool(x, y) < -.25 && free(x, y, r);
    spread(34, 1.9, (x, y) => open(x, y, .5) && home(x, y) > 4 ? .5 - .4 * sun(x, y) : 0, (x, y) => { T('small', x, y, .75 + .5 * R(), { tint: green() }); shade(x, y, 1.3, .35); }); spread(24, 1.6, (x, y) => open(x, y, .3) && home(x, y) > 4 ? .15 + .8 * Math.max(0, thick(x, y) + .4) : 0, (x, y) => T('crozier', x, y, .7 + .5 * R(), { tint: green() }));
    spread(9, 2.4, (x, y) => open(x, y, .9) && sun(x, y) < .4 && home(x, y) > 5 ? .5 : 0, (x, y) => { land.solids.push({ d: (a, b) => far(a - x, b - y) - .3, big: false }); T('boletes', x, y, .8 + .5 * R(), { tint: tone([.9, .9, .9], [1.1, 1.05, 1]) }); shade(x, y, 1.2, .5); });
    for (const [x, y] of [[-2.6, 1.2], [-11.4, -5]]) { land.solids.push({ d: (a, b) => far(a - x, b - y) - .28, big: false }); T('boletes', x, y, .85); shade(x, y, 1.2, .5); lie.push([x, y, 2]); }
    spread(12, 1.6, (x, y) => open(x, y, .4) && sun(x, y) < .5 && home(x, y) > 3 ? .6 : 0, (x, y) => { T('russet', x, y, .8 + .5 * R()); shade(x, y, .8, .4); }); spread(18, 1.3, (x, y) => open(x, y, .2) && sun(x, y) < .4 ? .3 + at(land, land.lush, x, y) : 0, (x, y) => T('bonnets', x, y, .9 + .6 * R()));
    spread(26, 2.1, (x, y) => open(x, y, .5) && home(x, y) > 3.4 ? .5 - .3 * sun(x, y) : 0, (x, y) => { T('broad', x, y, .7 + .5 * R(), { tint: green() }); shade(x, y, 1.1, .4); }); spread(130, .95, (x, y) => open(x, y, .2) && home(x, y) > 3 ? soft(.35, .7, at(land, land.lush, x, y)) : 0, (x, y) => T('sorrel', x, y, .75 + .55 * R(), { tint: green() }));
    spread(80, 1, (x, y) => open(x, y, .3) && home(x, y) > 3 ? .3 + .8 * soft(-2, -.4, pool(x, y)) + .5 * sun(x, y) : 0, (x, y) => T('tuft', x, y, .7 + .7 * R(), { tint: tone([.85, .95, .8], [1.15, 1.05, .8]) }));
    spread(56, 1.4, (x, y) => open(x, y, .2) && home(x, y) > 3.2 ? soft(.45, .75, at(land, land.moss, x, y)) : 0, (x, y) => { T('cushion', x, y, .7 + .6 * R(), { tint: tone([.9, .95, .9], [1.15, 1.1, .9]) }); shade(x, y, 1, .35); });
    for (const [x, y] of [[-1.6, -5.4], [-9.6, -1.4], [-3, -10.6], [6.6, -2.2], [-14.4, 2], [12.2, -5.8], [2.4, 10.2], [-6, 9.9], [16.4, -9.6], [-8.6, -13]]) for (let k = 0; k < 1 + 2 * R(); k++) { const a = R() * TAU, r = k ? .6 + .3 * R() : 0; T('fruit', x + r * Math.cos(a), y + r * Math.sin(a), .85 + .35 * R(), { tx: (R() - .5) * 1.4, ty: (R() - .5) * 1.4, tint: tone([.5, .17, .27], [.64, .26, .24]) }); }
    const LEAF = [[.52, .35, .23], [.64, .5, .31], [.42, .32, .24], [.72, .62, .45], [.5, .47, .3], [.55, .31, .22]]; let left = 720; while (left > 0) { const a = R() * TAU, r = Math.sqrt(R()) * (half - 1), x = Math.cos(a) * r, y = Math.sin(a) * r; if (!free(x, y, .15) || home(x, y) < M.foot + .4) continue; left--; const wet = pool(x, y); if (wet > 0 && R() > .12) continue; if (at(land, land.moss, x, y) > .62 && R() > .35) continue; T('dry', x, y, .95 + .75 * R(), { z: wet > 0 ? .01 : .02 + .05 * R(), tx: (R() - .5) * (wet > 0 ? 0 : .3), ty: (R() - .5) * (wet > 0 ? 0 : .3), tint: tone(LEAF[Math.floor(R() * 6)], LEAF[Math.floor(R() * 6)]) }); }
    for (let i = 0; i < 46; i++) { const a = R() * TAU, r = Math.sqrt(R()) * (half - 2), x = Math.cos(a) * r, y = Math.sin(a) * r; if (open(x, y, .4) && home(x, y) > 3) T('twig', x, y, .7 + .8 * R()); }
  }

  // ---- finding a way: over a grid of WAY points for each cell, around everything that is in the way
  function grid(land) {
    const n = land.g = 2 * land.half * WAY, room = land.room = new Float32Array(n * n), P = land.plan, area = land.area = new Int16Array(n * n).fill(-1); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) room[j * n + i] = at(land, land.wall, (i + .5) / WAY - land.half, (j + .5) / WAY - land.half);
    let k = 0; for (let o = 0; o < n * n; o++) if (area[o] < 0 && room[o] > .3) { const todo = [o]; area[o] = k; while (todo.length) { const q = todo.pop(); for (const d of [1, -1, n, -n]) { const p = q + d; if (p >= 0 && p < n * n && area[p] < 0 && room[p] > .3) { area[p] = k; todo.push(p); } } } k++; } land.main = area[node(land, P.mother.x, P.mother.y - P.mother.foot - 1.5)]; // the part of the land that can be reached from Mother
  }
  const node = (land, x, y) => clamp(Math.floor((y + land.half) * WAY), 0, land.g - 1) * land.g + clamp(Math.floor((x + land.half) * WAY), 0, land.g - 1), spot = (land, o) => [(o % land.g + .5) / WAY - land.half, (Math.floor(o / land.g) + .5) / WAY - land.half];
  const wide = c => clamp(.15 * c.size, .16, 1.4); // half the width that a creature needs
  // can something as wide as r go straight from p to q? If it already stands closer to a wall than r, it only has to get away from there
  const clear = (land, p, q, r) => { const d = far(q[0] - p[0], q[1] - p[1]), n = Math.ceil(d / .15), start = at(land, land.wall, ...p); for (let i = 1; i <= n; i++) if (at(land, land.wall, lerp(p[0], q[0], i / n), lerp(p[1], q[1], i / n)) < Math.min(r, start + .5 * d * i / n - .03)) return false; return true; };
  function closest(land, p, r) { // the place next to p where something as wide as r can stand
    if (at(land, land.wall, ...p) >= r && land.area[node(land, ...p)] === land.main) return p; let best = null, d = 1e9; for (let o = 0; o < land.room.length; o++) if (land.room[o] >= r + .08 && land.area[o] === land.main) { const q = spot(land, o), e = far(q[0] - p[0], q[1] - p[1]); if (e < d) { d = e; best = q; } } return best || p;
  }
  function way(land, from, to, r) { // A*
    const n = land.g, a = node(land, ...from), b = node(land, ...to), G = new Float32Array(n * n).fill(1e9), back = new Int32Array(n * n).fill(-1), heap = [], [bx, by] = [b % n, Math.floor(b / n)], guess = o => { const x = Math.abs(o % n - bx), y = Math.abs(Math.floor(o / n) - by); return Math.max(x, y) + .414 * Math.min(x, y); };
    const push = (f, o) => { let i = heap.push([f, o]) - 1; while (i) { const p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break; [heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return t; };
    G[a] = 0; push(guess(a), a); let best = a, low = guess(a); while (heap.length) { const [f, o] = pop(); if (f > G[o] + guess(o) + 1e-3) continue; if (o === b) { best = b; break; } const h = guess(o); if (h < low) { low = h; best = o; } const x = o % n, y = Math.floor(o / n); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { if (!i && !j || x + i < 0 || x + i >= n || y + j < 0 || y + j >= n) continue; const p = o + i + j * n; if (land.room[p] < r) continue; const g = G[o] + (i && j ? 1.414 : 1) * (1 + .5 * clamp(1 - (land.room[p] - r) / .5, 0, 1)); if (g < G[p] - 1e-4) { G[p] = g; back[p] = o; push(g + guess(p), p); } } }
    const L = []; for (let o = best; o >= 0; o = back[o]) L.push(spot(land, o)); L.reverse(); if (best === b) L[L.length - 1] = to; return L;
  }

  // how the rules of the Senses map ask about the land (land in roam.js)
  const LAND = {
    route(w, c, goal) { // the next point to walk to. The way is planned again when the goal moves, and when something has come in between
      const r = wide(c), L = w.land, here = [c.x, c.y]; let p = c.path; if (!p || far(p.goal[0] - goal[0], p.goal[1] - goal[1]) > .35 || w.t - p.t > .3 && !clear(L, here, p.pts[p.i], r - .06)) p = c.path = { goal: goal.slice(), pts: clear(L, here, goal, r - .04) ? [goal.slice()] : way(L, here, goal, r), i: 0, t: w.t };
      while (p.i < p.pts.length - 1 && (clear(L, here, p.pts[p.i + 1], r - .04) || far(p.pts[p.i][0] - c.x, p.pts[p.i][1] - c.y) < .2)) p.i++; return p.pts[p.i];
    },
    solid(w, c) { const L = w.land, h = Ro.head(c), r = wide(c); for (const s of [0, .3, -.3]) { const x = c.x + Math.cos(h) * s * c.size, y = c.y + Math.sin(h) * s * c.size, d = at(L, L.wall, x, y), lack = (s ? .5 : .78) * r - d; /* less than the way keeps free (route), or it would get caught at corners */ if (lack <= 0) continue; const e = .15, gx = at(L, L.wall, x + e, y) - at(L, L.wall, x - e, y), gy = at(L, L.wall, x, y + e) - at(L, L.wall, x, y - e), g = far(gx, gy) || 1; c.x += gx / g * Math.min(lack, .3); c.y += gy / g * Math.min(lack, .3); } },
    reach: (w, c, p) => closest(w.land, p, wide(c)),
    free: (w, x, y, room) => at(w.land, w.land.wall, x, y) > room,
    shows(w, c) { const P = w.me, n = Math.ceil(far(c.x - P.x, c.y - P.y) / .4); for (let i = 1; i < n; i++) { const x = lerp(P.x, c.x, i / n), y = lerp(P.y, c.y, i / n); if (at(w.land, w.land.wall, x, y) < -.25 && w.land.solids.some(s => s.big && s.d(x, y) < -.1)) return 0; } return 1; } // only the log, thick roots and Mother hide anyone
  };

  // ---- the world: who is there, and what the player's creature needs
  const lit = (w, c) => { const h = Ro.head(c); let s = 0; for (const k of [-.3, 0, .3]) s += at(w.land, w.land.sun, c.x + Math.cos(h) * k * c.size, c.y + Math.sin(h) * k * c.size); return s / 3; }, deep = (w, c) => at(w.land, w.land.water, c.x, c.y);
  // how easily a body dries out, from its skins: 1 for the bare skin of the worm, little for wax or a shell
  function leak(dev) { let a = 0, s = 0; for (const e of dev.els) { const k = Math.max(1e-9, e.L * (e.w[1] + e.w[2])), sk = dev.skins[e.S.skin] || {}, hard = sk.cover && sk.cover !== 'bare' ? .4 : 1; a += k; s += k * hard * (sk.perm ?? .3); } return clamp(1.25 * s / (a || 1), .08, 1); }

  function start(plan, me, senses, group, rnd = Math.random, land = ground(plan)) { // me and group: as in roam.js. group: { who: creature }
    const K = plan.scale, M = plan.mother, nose = senses.chemo; if (nose) senses = { ...senses, chemo: { ...nose, reach: nose.reach * plan.smell } }; const w = { t: 0, rnd, senses, scale: K, half: plan.half, plan, land, rules: LAND, me: null, wild: [], puffs: [], sounds: [], jolts: [], blocks: [], full: new Uint8Array(4 * Ro.HALF * Ro.HALF), still: 1, water: 1, over: null, said: {}, know: 2 * plan.half * KNOW };
    w.known = new Float32Array(w.know * w.know); w.now = new Float32Array(w.know * w.know); w.home = w.known.map((_, o) => 1 - soft(M.circle - 1, M.circle + .7, far((o % w.know + .5) / KNOW - w.half - M.x, (Math.floor(o / w.know) + .5) / KNOW - w.half - M.y))); w.looked = 0; const body = a => { const d = Ro.drawn(a.length), size = Math.min(plan.most, K * d); return { ...a, size, quick: size / d }; }; w.me = Object.assign(Ro.being(body(me), rnd), { lead: true, leak: me.leak ?? 1, dir: 0 }); [w.me.x, w.me.y] = birth(w);
    for (const f of plan.folk) { const a = group[f.who]; if (!a) continue; const c = Object.assign(Ro.being(body(a), rnd), { who: f.who, home: [f.x, f.y], roams: f.roam || 0, look: f.look || 0, mind: MINDS[a.mind], wait: 4 * rnd(), shown: 0, scare: 0, alert: 0, x: f.x, y: f.y }); [c.x, c.y] = closest(land, [f.x, f.y], wide(c)); c.home = [c.x, c.y]; c.dir = a.mind === 'lurk' ? f.look + Math.PI - (Ro.head(c) - c.dir) - Math.PI : c.dir; w.wild.push(c); }
    sight(w, 0, true); return w;
  }
  const birth = w => { const M = w.plan.mother; return closest(w.land, [M.x + 1.7, M.y - M.foot - 2], .4); }; // where the free creature starts: in front of Mother
  function again(w) { const c = w.me; Object.assign(c, { v: 0, w: 0, goal: null, path: null, act: null, alt: 0, dir: -.6, still: 0 }); [c.x, c.y] = birth(w); w.water = 1; w.over = null; w.puffs = w.puffs.filter(p => p.by !== c); for (const o of w.wild) { o.shown = 0; o.alert = 0; o.leap = null; o.air = false; o.act = null; o.alt = 0; [o.x, o.y] = o.home; o.goal = null; o.path = null; } }

  // ---- what the creatures of the place do. Each returns true if it saw to its own movement in this moment
  const guard = (c, on, dt) => { // holds a defence it has learned, such as hunkering down or withdrawing into its shell, for as long as on
    if (on && !c.act && c.guard) { c.act = c.guard; c.clock = 0; c.w = 0; } if (!c.act) return false; const mid = .5 * c.act.clip.seconds; c.v = 0; c.w = clamp(c.w + (on ? dt : -dt) / .3, 0, 1); c.clock = on ? Math.min(mid, c.clock + dt) : c.clock; if (!on && c.w === 0) { c.act = null; c.clock = 0; } return true;
  };
  const MINDS = {
    graze(w, c, dt) { // it wanders from leaf to leaf, and holds still where it is when something large comes close
      const P = w.me, gap = far(P.x - c.x, P.y - c.y) - .38 * (P.size + c.size); if (gap < .75 && !w.over) c.scare = 2.2; else c.scare = Math.max(0, c.scare - dt); if (guard(c, c.scare > 0, dt)) return true;
      if (!c.goal && (c.wait -= dt) <= 0) { for (let i = 0; i < 12; i++) { const a = w.rnd() * TAU, r = c.roams * Math.sqrt(w.rnd()), p = [c.home[0] + Math.cos(a) * r, c.home[1] + Math.sin(a) * r]; if (at(w.land, w.land.wall, ...p) < .5 || at(w.land, w.land.sun, ...p) > .3 || at(w.land, w.land.water, ...p) > -.2) continue; c.goal = p; break; } c.wait = 3 + 7 * w.rnd(); } return false;
    },
    lurk(w, c, dt) { // it sits and waits. Its eyes see what moves, so whoever keeps still is safe. It leaps, rests, and goes back to its place
      const P = w.me, M = w.plan.mother, dx = P.x - c.x, dy = P.y - c.y, d = far(dx, dy); if (c.leap) return leap(w, c, dt); c.rest = Math.max(0, (c.rest || 0) - dt); const safe = far(P.x - M.x, P.y - M.y) < M.circle + .4, h = Ro.head(c), prey = P.mass < 3 * c.mass /* what it can swallow */, sees = prey && !w.over && !safe && d < 7.5 && P.v > .12 && Math.abs(near(Math.atan2(dy, dx) - h)) < 1.9 && LAND.shows(w, c) > 0, touch = prey && d < .4 * (P.size + c.size) && !w.over;
      c.alert = clamp(c.alert + (touch ? 3 : sees ? 1.5 - d / 7.5 : -.45) * dt, 0, 1.2); if (c.alert > .35 && !w.over) { const to = near(Math.atan2(dy, dx) - h); c.dir = near(c.dir + clamp(to, -3 * dt, 3 * dt)); c.goal = null; c.v = 0; c.w = Math.max(0, c.w - dt / .3); if (c.alert >= 1 && c.rest <= 0 && d < 5.6 && Math.abs(to) < .25) { const t = .3 + .07 * d, p = [P.x + Math.cos(P.dir) * P.v * t * .8, P.y + Math.sin(P.dir) * P.v * t * .8]; c.leap = { from: [c.x, c.y], to: at(w.land, w.land.wall, ...p) > .1 ? p : [P.x, P.y], t: 0, long: t, high: .5 + .22 * d }; } return true; }
      const off = far(c.x - c.home[0], c.y - c.home[1]); if (off > .6 && c.rest <= 0 && !c.goal) c.goal = c.home; if (off < .6 && !c.goal) c.dir = near(c.dir + clamp(near(c.look - h), -1.5 * dt, 1.5 * dt)); return false;
    }
  };
  function leap(w, c, dt) {
    const l = c.leap; l.t += dt; const u = Math.min(1, l.t / l.long); c.x = lerp(l.from[0], l.to[0], u); c.y = lerp(l.from[1], l.to[1], u); c.alt = 4 * l.high * u * (1 - u); c.w = 1; c.gait = 0; c.v = 0; c.clock += dt * 1.1; c.air = true; if (u < 1) return true;
    c.leap = null; c.air = false; c.alt = 0; c.rest = 1.8; c.alert = .55; c.w = .4; c.leaps = (c.leaps || 0) + 1; const P = w.me; if (!w.over && far(P.x - c.x, P.y - c.y) < .34 * (P.size + c.size) + .15) w.over = { why: c.who, by: c, t: w.t }; return true;
  }

  // ---- what is seen and remembered of the land. Mother remembers the land wherever one of hers has been, but not who walks there
  function sight(w, dt, all) {
    const n = w.know, { known, now, home, me: c } = w, H = Ro.head(c), e = w.senses.eye, B = 4.2 /* as far as anything knows the ground around it, even if it is blind */, k = all ? 1 : clamp(dt * 3.2, 0, 1), most = Math.max(B + .8, e ? Math.min(14, e.reach) + .8 : 0);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, x = (i + .5) / KNOW - w.half, y = (j + .5) / KNOW - w.half; let s = home[o]; const dx = x - c.x, dy = y - c.y, d = Math.abs(dx) < most && Math.abs(dy) < most ? Math.sqrt(dx * dx + dy * dy) : 99; if (d < most) { s = Math.max(s, 1 - soft(B - 1.7, B + .5, d)); if (e && d > 1) { const a = near(Math.atan2(dy, dx) - H); for (const q of e.cones) { const r = Math.min(14, q.reach); s = Math.max(s, (1 - soft(r - 2.5, r, d)) * (1 - soft(q.wide / 2 - .25, q.wide / 2 + .1, Math.abs(near(a - q.at))))); } } }
      now[o] += (s - now[o]) * k; if (now[o] > known[o]) known[o] = now[o]; }
  }
  // how clearly the player sees a creature, 0 to 1: Mother sees everyone in her circle, and whoever touches the led creature is seen whole. Eyes are left to senses.js
  function seen(w, c) { const M = w.plan.mother; return Math.max(1 - soft(M.circle - .6, M.circle + .9, far(c.x - M.x, c.y - M.y)), Math.min(1, c.shown)); }

  const TOUCH = .16; // the space between two skins that counts as touching
  function step(w, dt, order) {
    const c = w.me; if (w.over) order = null; Ro.step(w, dt, w.over ? { } : order); if (w.over) { c.v = 0; c.goal = null; }
    const wet = deep(w, c), sun = w.sun = lit(w, c); w.wet = wet > 0; c.low = -.85 * clamp(wet * 1.3, 0, 1) * (c.tall || .15 * c.size); for (const o of w.wild) if (!o.leap) o.low = -.6 * clamp(deep(w, o) * 1.3, 0, 1) * (o.tall || .2 * o.size);
    if (!w.over) { w.water = clamp(w.water + (w.wet ? dt / w.plan.drink : -(sun * dt / w.plan.dry + dt / w.plan.slow) * c.leak), 0, 1); if (w.water === 0) w.over = { why: 'dry', t: w.t }; }
    for (const o of w.wild) { const gap = bodies(c, o); if (!o.air && gap < TOUCH || w.over && w.over.by === o || o.leap && far(o.x - c.x, o.y - c.y) < 1.6) o.shown = 2; else o.shown = Math.max(0, o.shown - dt / 2.2); } // it stays for a moment and then fades
    if ((w.looked += dt) > .1) { sight(w, w.looked); w.looked = 0; } return w;
  }
  // the space between two bodies, each taken as a line from head to tail with some thickness
  function bodies(a, b) { let best = 1e9; const A = Ro.head(a), B = Ro.head(b); for (const s of [-.4, -.2, 0, .2, .4]) for (const t of [-.4, -.2, 0, .2, .4]) best = Math.min(best, far(a.x + Math.cos(A) * s * a.size - b.x - Math.cos(B) * t * b.size, a.y + Math.sin(A) * s * a.size - b.y - Math.sin(B) * t * b.size)); return best - .1 * (a.size + b.size); }
  const how = w => w.water > .5 ? 0 : 1 - w.water * 2; // how dry its skin looks, 0 to 1

  return { ALL, FOREST, FINE, KNOW, ground, start, again, step, seen, sight, at, lit, deep, leak, how, way, clear, closest, wide, bodies, rim, LAND };
})();
if (typeof module !== 'undefined') module.exports = Biome;
