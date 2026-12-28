// The rules of a biome: a place with its own land, light, water and creatures, that the player's creature walks through.
// A biome is data, in a file of its own (ALL below). From it ground() works out the land: where the sun falls, where water lies, what grows, and what is in the way. start() puts the creatures into it and step() lets time pass.
// Walking, smells and senses are the rules of the Senses map (roam.js, senses.js). New here are the shape of the land, drying out and drinking, what Mother sees, what she remembers of the land, and how the creatures of the place behave.
// No drawing here, that is trek.js. Also runs in Node. Lengths are in cells, x to the right, y away from the camera as it first looks, angles in radians.
const Biome = (() => {
  const need = (name, file) => typeof require !== 'undefined' && typeof module !== 'undefined' ? require(file) : name(), Ro = need(() => Roam, './roam.js'), Se = need(() => Senses, './senses.js'), Fl = need(() => Flora, './flora.js'), Ba = need(() => Balance, './balance.js');
  const { TAU, clamp, lerp, soft, near } = typeof module !== 'undefined' ? require('./kit.js') : Kit, far = Math.hypot;

  const ALL = [need(() => Forest, './forest.js'), need(() => Brook, './brook.js')], [FOREST] = ALL; // the biomes, each described in a file of its own
  // How hard it is, chosen in the settings (settings.js). It changes how much room a mistake leaves, never the land or who lives there. What each number means stands in the balance file, for example needs: how fast it gets hungry and thirsty
  const LEVELS = {
    creative: { name: 'Creative', note: 'Growing new creatures is free. They never get hungry or thirsty and carry twice as much food to Mother, but other creatures can still kill them. With high variation, almost every embryo brings something useful.' },
    easy: { name: 'Easy', note: 'Your creatures cost less to grow, get hungry and thirsty more slowly, and carry more food to Mother. Hunters take longer to notice them. With high variation, more embryos bring something useful.' },
    normal: { name: 'Normal', note: 'The game as it is meant to be.' },
    hard: { name: 'Hard', note: 'Your creatures cost a little more to grow and get hungry and thirsty faster. Hunters notice them sooner.' }
  };
  for (const id in LEVELS) { for (const [k, by] of Object.entries(Ba.levels)) LEVELS[id][k] = by[id]; LEVELS[id].free = !LEVELS[id].cost; }

  // ---- the land, as fields of numbers: FINE of them for each cell, read with at()
  const FINE = 4, WAY = 2 /* the same for finding a way */, KNOW = 3 /* and for what is remembered */;
  function at(land, f, x, y) { const n = land.n, u = clamp((x + land.half) * FINE - .5, 0, n - 1.001), v = clamp((y + land.half) * FINE - .5, 0, n - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = j * n + i; return lerp(lerp(f[o], f[o + 1], a), lerp(f[o + n], f[o + n + 1], a), b); }
  const melt = (list, x, y, k = .9) => { let s = 0, best = -99; for (const [a, b, r] of list) { const u = x - a, v = y - b, d = r - Math.sqrt(u * u + v * v); if (d > best) best = d; if (d > -8) s += Math.exp(d / k); } return s > 1e-9 ? Math.max(best, k * Math.log(s)) : best; }; // how far inside a group of circles that run into each other
  const wavy = (x, y, s, f) => Fl.noise(x * f + s, y * f - s * 2.3) - .5;
  const rim = (P, x, y) => { const n = P.edge.length, a = (Math.atan2(y, x) / TAU + 1) % 1 * n, i = Math.floor(a), t = a - i, s = t * t * (3 - 2 * t); return lerp(P.edge[i % n], P.edge[(i + 1) % n], s) + 2.4 * wavy(x, y, 5, .35) - far(x, y); };
  const line = (x, y, [ax, ay, ar], [bx, by, br]) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return far(x - ax - dx * t, y - ay - dy * t) - lerp(ar, br, t) * .92; };
  // Land that lies in water, as a brook has it. banks: groups of circles with a shore that anyone can wade into, steps: single stones [x, y, radius] that stand out of the water, and logs that are a bridge. Says how far inside each of the two kinds a place is
  const SHELF = .8 /* cells from a shore into the water that can be walked in */, EDGE = .15 /* the same around a stone */;
  const onBank = (P, x, y) => { let d = -99; for (const g of P.banks) d = Math.max(d, melt(g, x, y, .7)); return d + .5 * wavy(x, y, 17, .8) + .7 * wavy(x, y, 31, .33); }, onBridge = (l, x, y) => { const [a, b] = ends(l); return .75 * l.r - (line(x, y, a, b) + .92 * l.r); }, onStep = (P, x, y) => { let d = -99; for (const [a, b, r] of P.steps) d = Math.max(d, r - far(a - x, b - y)); for (const l of P.logs) if (l.bridge) d = Math.max(d, onBridge(l, x, y)); return d; };
  const ends = l => [-1, 1].map(s => [l.x + Math.cos(l.turn) * s * (l.long / 2 - l.r * .6), l.y + Math.sin(l.turn) * s * (l.long / 2 - l.r * .6), l.r]);

  const tall = (P, x, y) => { let h = 0; for (const [a, b, r] of P.steps) h = Math.max(h, Fl.TOP * r * soft(-.25, 0, r - far(a - x, b - y))); for (const l of P.logs) if (l.bridge) h = Math.max(h, (l.lift + .97 * l.r) * soft(-.3, .25, onBridge(l, x, y))); return h; }; // how high whoever stands there is lifted by a stone or a log
  const foam = (P, x, y) => { let k = 0; for (const [a, b, r] of P.steps) { const u = x - a, v = y - b, l = clamp(u, 0, 2.2 * r); k = Math.max(k, soft(.9, .1, far(u - l, v) - r * (1 - .3 * l / r)) * (1 - .3 * l / r)); } return k; }; // under water no moss grows. There the same field says where the water foams: around a stone and behind it. It runs along x
  function ground(P) {
    const R = Fl.dice(P.seed), half = P.half + P.more, [suns, pools] = beyond(P), n = 2 * half * FINE, field = () => new Float32Array(n * n), land = { plan: P, half, n, sun: field(), water: field(), moss: field(), cover: field(), wall: field(), high: P.banks ? field() : null /* how high a place lies above the ground */, things: [], solids: [], made: [] }, M = P.mother;
    const solid = (d, big) => land.solids.push({ d, big }); // big: it also stops the eye
    for (const l of P.logs) if (!l.bridge) { const [a, b] = ends(l); solid((x, y) => line(x, y, a, b), true); } for (const r of P.roots) for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i]; solid((x, y) => line(x, y, a, b), a[2] > .7); } solid((x, y) => far(x - M.x, y - M.y) - M.foot, true);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) / FINE - half, y = (j + .5) / FINE - half, o = j * n + i; let s = -9, w = -9; for (const g of suns) s = Math.max(s, melt(g, x, y)); for (const g of pools) w = Math.max(w, melt(g, x, y, .5)); const home = far(x - M.x, y - M.y);
      const fleck = soft(.7, .8, Fl.noise(x * .62 + 40, y * .62)) * soft(.45, .6, Fl.noise(x * .17 - 9, y * .17)) * .8 * soft(M.circle * .5, M.circle * .9, home); land.sun[o] = Math.max(soft(-.55, .55, s + 1.7 * wavy(x, y, 3, .7) + .9 * wavy(x, y, 8, 1.9)), fleck); if (P.banks) { const d = onBank(P, x, y), e = onStep(P, x, y); land.water[o] = Math.max(w, -d, -8); land.high[o] = e > -.3 ? tall(P, x, y) : 0; land.wall[o] = Math.max(d + SHELF, e + EDGE); } else land.water[o] = w + .5 * wavy(x, y, 17, .8);
      land.moss[o] = clamp(.78 + .8 * wavy(x, y, 23, .21) + .4 * wavy(x, y, 29, .7) + .3 * soft(-2.6, -.2, land.water[o]) - .85 * soft(-1, .6, s), 0, 1) * soft(M.circle - 1, M.circle + 2.5, home) + .85 * soft(.6, .7, Fl.noise(x * .42 + 13, y * .42 + 5)) * soft(M.foot + 1.6, M.foot + 3, home) * soft(M.circle, M.circle - 1.5, home); /* around Mother only small islands of it */ if (P.banks) land.moss[o] *= soft(-.9, -2.6, land.water[o]); /* gravel along the shore */ }
    plant(P, land, R); // it may add solids
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + .5) / FINE - half, y = (j + .5) / FINE - half; const o = j * n + i; let d = rim(P, x, y); if (P.banks) d = Math.min(d, land.wall[o]); if (d > -4) for (const s of land.solids) d = Math.min(d, s.d(x, y)); land.wall[o] = d; if (P.banks && land.water[o] > 0) land.moss[o] = foam(P, x, y); }
    grid(land); return land;
  }

  // ---- what grows and lies there. Each thing: { kind, i: which of its shapes, x, y, z, s: size, yaw, tx, ty: how it leans, tint, seed }. It is the same every time, so that a player can learn the place
  // Nothing here looks like food, because it is none: berries and mushrooms are kept apart, in w.food. There is no grass either, so that the sunny ground stays clear. Mother is not from this planet, so the forest keeps away from her, all but a few low cushions of moss: CLEAR is how far a plant of some width stays outside her circle
  function plant(P, land, R) {
    const { half } = P, all = land.half, { things, made } = land, M = P.mother, T = (kind, x, y, s, o = {}) => { const t = { kind, i: Math.floor(R() * 97), x, y, z: 0, s, yaw: R() * TAU, tx: 0, ty: 0, tint: [1, 1, 1], seed: R(), ...o }; things.push(t); return t; }, sun = (x, y) => at(land, land.sun, x, y), pool = (x, y) => at(land, land.water, x, y), home = (x, y) => far(x - M.x, y - M.y), free = (x, y, r) => land.solids.every(s => s.d(x, y) > r), lie = [], clear = (x, y, wide) => home(x, y) > M.circle + wide;
    const shade = (x, y, r, k) => { const { n } = land, a = Math.max(0, Math.floor((x - r + all) * FINE)), b = Math.min(n - 1, Math.ceil((x + r + all) * FINE)), c = Math.max(0, Math.floor((y - r + all) * FINE)), d = Math.min(n - 1, Math.ceil((y + r + all) * FINE)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const q = 1 - far((i + .5) / FINE - all - x, (j + .5) / FINE - all - y) / r; if (q > 0) { const o = j * n + i; land.cover[o] = 1 - (1 - land.cover[o]) * (1 - k * q * q * (3 - 2 * q)); } } }; // the dimness under it
    const spread = (many, gap, test, make) => { for (let i = 0, tries = 0; i < many && tries < many * 40; tries++) { const a = R() * TAU, r = Math.sqrt(R()) * (half - 1.4), x = Math.cos(a) * r, y = Math.sin(a) * r, k = test(x, y); if (!(R() < k) || lie.some(q => far(q[0] - x, q[1] - y) < gap * .5 + q[2] * .5)) continue; lie.push([x, y, gap]); make(x, y); i++; } }, tone = (a, b) => { const t = R(); return a.map((v, i) => lerp(v, b[i], t)); };
    for (const l of P.logs) { const z0 = l.lift || 0, s = Fl.log(l.x * 7 | 0, l.long, l.r); made.push(s); T('log', l.x, l.y, 1, { shape: s, yaw: l.turn, z: z0 }); const C = Math.cos(l.turn), S = Math.sin(l.turn), on = (u, a) => { const y = Math.cos(a) * l.r, x = u * l.long / 2; return [l.x + C * x - S * y, l.y + S * x + C * y, z0 + l.r * .8 + Math.sin(a) * l.r]; }; for (let i = 0; i < (l.bridge ? 0 : 12); i++) { const [x, y, z] = on((i + R()) / 12 * 1.7 - .85, Math.PI / 2 + (R() - .5) * .8); T('cushion', x, y, 1 + .8 * R(), { z: z - .1 }); } const [a, b] = ends(l); for (let t = 0; t <= 1; t += .08) shade(lerp(a[0], b[0], t), lerp(a[1], b[1], t), l.r + 1.1, .55); }
    P.roots.forEach((r, i) => { const s = Fl.root(r, i + 3); made.push(s); T('root', 0, 0, 1, { shape: s, yaw: 0 }); for (let k = 1; k < r.length; k++) for (let t = 0; t < 1; t += .2) { const x = lerp(r[k - 1][0], r[k][0], t), y = lerp(r[k - 1][1], r[k][1], t), w = lerp(r[k - 1][2], r[k][2], t); shade(x, y, w + .9, .5); if (w > .6 && R() < .45) T('cushion', x + (R() - .5) * w * .8, y + (R() - .5) * w * .8, .9 + .6 * R(), { z: w * .92 - .1 }); } });
    const mum = Fl.threads(M.circle, M.foot * .8, 5, (x, y) => pool(M.x + x, M.y + y) < -.25); made.push(mum); T('threads', M.x, M.y, 1, { shape: mum, yaw: 0, hers: true }); for (const [x, y] of mum.tips) if (pool(M.x + x, M.y + y) < -.1) T('bud', M.x + x, M.y + y, .9 + .5 * R(), { hers: true }); /* hers: only once she is there. waits: only as long as she is not */ if (P.plant) T('barrow', M.x, M.y, 1, { waits: true }); shade(M.x, M.y, M.foot + 2, .5);
    for (const [x, y, r] of P.stones) { land.solids.push({ d: (a, b) => far(a - x, b - y) - r * .86, big: false }); T('stone', x, y, r, { tint: tone([.59, .57, .54], [.51, .51, .51]) }); shade(x, y, r + .8, .6); lie.push([x, y, 2 * r]); }
    // what more than one place has: moss as green or as yellow as the place, stones and ferns, each with the dimness under it
    const warm = () => tone([.86, .94, .9], [1.1, 1.05, .95]), green = () => tone([.72, .81, .75], [.98, .92, .8]), GREY = () => tone([.59, .57, .54], [.51, .51, .51]), eats = (x, y) => Math.min(...P.food.map(f => far(f.x - x, f.y - y))) /* how far the next food is: nothing covers it */;
    const cushion = (x, y, s) => { T('cushion', x, y, s, { tint: warm() }); shade(x, y, .9 * s, .3); }, mound = (x, y, s) => { T('mound', x, y, s, { tint: warm() }); shade(x, y, 1.9 * s, .5); for (let k = R() * 2.6; k > 1; k--) { const a = R() * TAU, r = s * (1.2 + .25 * R()), u = x + Math.cos(a) * r, v = y + Math.sin(a) * r; if (pool(u, v) < -.5 && home(u, v) > M.circle + .6 && eats(u, v) > .9) cushion(u, v, .55 + .4 * R()); } }, rock = (x, y, s) => { T('stone', x, y, s, { tint: GREY() }); shade(x, y, s + .8, .55); }, fern = (x, y, s) => { T('fern', x, y, s, { tint: green() }); shade(x, y, 2.9 * s, .55); };
    const open = (x, y, r) => rim(P, x, y) > -1 && pool(x, y) < -.25 && free(x, y, r) && eats(x, y) > 1.3, moss = (x, y) => at(land, land.moss, x, y), damp = (x, y) => soft(.45, .75, moss(x, y));
    const clearing = () => spread(9, 1.7, (x, y) => home(x, y) > M.foot + 2 && home(x, y) < M.circle - .3 && eats(x, y) > 1.1 && free(x, y, .4) && pool(x, y) < -.5 ? soft(.3, .6, moss(x, y)) : 0, (x, y) => cushion(x, y, .5 + .3 * R())); // Mother's own place is bare, but for a few of the smaller ones around her
    const outer = (many, gap, test, make) => { for (let i = 0, tries = 0; i < many && tries < many * 20; tries++) { const a = R() * TAU, r = lerp(half - 5, all - .5, Math.sqrt(R())), x = Math.cos(a) * r, y = Math.sin(a) * r; if (rim(P, x, y) > -2.2 || pool(x, y) > -.4 || !(R() < test(x, y)) || lie.some(q => far(q[0] - x, q[1] - y) < gap * .5 + q[2] * .5)) continue; lie.push([x, y, gap]); make(x, y); i++; } }; // behind the edge, where nobody gets
    P.grow({ P, land, T, dice: seed => { R = Fl.dice(seed); }, R: () => R(), rim: (x, y) => rim(P, x, y), sun, pool, moss, home, free, shade, spread, outer, clearing, lie, clear, tone, warm, green, GREY, eats, cushion, mound, rock, fern, open, damp, folk: (x, y) => Math.min(...P.folk.map(f => far(f.x - x, f.y - y))) });
  }
  function beyond(P) { // the clearings and pools of the land, and more of them behind its edge
    const R = Fl.dice(P.seed + 70), out = (many, least, most) => Array.from({ length: many }, (_, i) => { const a = (i + .7 * R()) / many * TAU, r = P.half + 5 + (P.more - 8) * R(), x = Math.cos(a) * r, y = Math.sin(a) * r; return Array.from({ length: 2 + Math.floor(2 * R()) }, () => [x + 3 * (R() - .5) * most * .6, y + 3 * (R() - .5) * most * .6, lerp(least, most, R())]); }); return [[...P.suns, ...out(11, 1.8, 3.2)], [...P.pools, ...out(6, 1.1, 2.2)]];
  }

  // ---- finding a way: over a grid of WAY points for each cell, around everything that is in the way
  function grid(land) {
    const n = land.g = 2 * land.plan.half * WAY, room = land.room = new Float32Array(n * n), P = land.plan, area = land.area = new Int16Array(n * n).fill(-1); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) room[j * n + i] = at(land, land.wall, (i + .5) / WAY - P.half, (j + .5) / WAY - P.half);
    let k = 0; for (let o = 0; o < n * n; o++) if (area[o] < 0 && room[o] > .3) { const todo = [o]; area[o] = k; while (todo.length) { const q = todo.pop(); for (const d of [1, -1, n, -n]) { const p = q + d; if (p >= 0 && p < n * n && area[p] < 0 && room[p] > .3) { area[p] = k; todo.push(p); } } } k++; } land.main = area[node(land, P.mother.x, P.mother.y - P.mother.foot - 1.5)]; // the part of the land that can be reached from Mother without leaping
  }
  const node = (land, x, y) => clamp(Math.floor((y + land.plan.half) * WAY), 0, land.g - 1) * land.g + clamp(Math.floor((x + land.plan.half) * WAY), 0, land.g - 1), spot = (land, o) => [(o % land.g + .5) / WAY - land.plan.half, (Math.floor(o / land.g) + .5) / WAY - land.plan.half];
  const wide = c => clamp(.15 * c.size, .16, 1.4); // half the width that a creature needs
  // can something as wide as r go straight from p to q? If it already stands closer to a wall than r, it only has to get away from there
  const clear = (land, p, q, r) => { const d = far(q[0] - p[0], q[1] - p[1]), n = Math.ceil(d / .15), start = at(land, land.wall, ...p); for (let i = 1; i <= n; i++) if (at(land, land.wall, lerp(p[0], q[0], i / n), lerp(p[1], q[1], i / n)) < Math.min(r, start + .5 * d * i / n - .03)) return false; return true; };
  // The land falls into parts if there is water in between (area). ANY: whichever of them, own: the one that somebody at p is on. In a forest nobody gets off the main one
  const ANY = -2, own = (land, p) => { const a = land.area[node(land, ...p)]; return a >= 0 ? a : land.plan.banks ? land.area[node(land, ...closest(land, p, .1))] : land.main; };
  function closest(land, p, r, part = land.plan.banks ? ANY : land.main) { // the place next to p where something as wide as r can stand
    const fits = o => part === ANY ? land.area[o] >= 0 : land.area[o] === part; if (at(land, land.wall, ...p) >= r && fits(node(land, ...p))) return p; let best = null, d = 1e9; for (let o = 0; o < land.room.length; o++) if (land.room[o] >= r + .08 && fits(o)) { const q = spot(land, o), e = far(q[0] - p[0], q[1] - p[1]); if (e < d) { d = e; best = q; } } return best || p;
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
    solid(w, c) { const L = w.land, h = Ro.head(c), r = wide(c), leans = c.over && far(c.over.from[0] - c.x, c.over.from[1] - c.y) < 1; /* over the water, before it leaps */ for (const s of leans ? [0] : [0, .3, -.3]) { const x = c.x + Math.cos(h) * s * c.size, y = c.y + Math.sin(h) * s * c.size, d = at(L, L.wall, x, y), lack = (s ? .5 : .78) * r - d; /* less than the way keeps free (route), or it would get caught at corners */ if (lack <= 0) continue; const e = .15, gx = at(L, L.wall, x + e, y) - at(L, L.wall, x - e, y), gy = at(L, L.wall, x, y + e) - at(L, L.wall, x, y - e), g = far(gx, gy) || 1; c.x += gx / g * Math.min(lack, .3); c.y += gy / g * Math.min(lack, .3); } },
    reach(w, c, p) { // the place itself, if it can walk or leap there, or else the nearest one on its own part of the land
      const L = w.land, r = wide(c), mine = own(L, [c.x, c.y]); if (!c.spring || !L.plan.banks) return closest(L, p, r, mine); const q = closest(L, p, r); return own(L, q) === mine || LAND.launch(w, c, q) ? q : closest(L, p, r, mine);
    },
    apart: (w, c, p) => own(w.land, p) !== own(w.land, [c.x, c.y]), high: (w, x, y) => w.land.high ? at(w.land, w.land.high, x, y) : 0,
    launch(w, c, to) { // where it has to leap to get there, as { from, to }: it comes down as close to that place as it can, and sets off right where it stands, or else from the edge of the land, as near as possible. null if it needs no leap, or if one is not enough
      const most = .99 * Ro.far({ ...c, fuel: 1 }), edge = (p, q) => { const L = w.land, d = far(q[0] - p[0], q[1] - p[1]), x = (q[0] - p[0]) / d, y = (q[1] - p[1]) / d; let k = 0; while (k < 1 && at(L, L.wall, p[0] + (k + .06) * x, p[1] + (k + .06) * y) > wide(c) + .02) k += .06; return [p[0] + k * x, p[1] + k * y]; }; // edge: as far as it can walk from p towards q
      const L = w.land, here = [c.x, c.y], a = own(L, here), b = own(L, to), r = wide(c) + .08; if (a === b) return null; if (far(to[0] - c.x, to[1] - c.y) <= .99 * Ro.far(c)) return { from: here, to }; const list = k => { const S = []; for (let o = 0; o < L.room.length; o++) if (L.area[o] === k && L.room[o] >= r) S.push(spot(L, o)); return S; };
      const by = (S, [x, y]) => S.map(p => [far(p[0] - x, p[1] - y), p]).sort((p, q) => p[0] - q[0]).map(q => q[1]), A = by(list(a), here); for (const q of [to, ...by(list(b), to)]) { const near = A.filter(p => far(p[0] - q[0], p[1] - q[1]) <= most + 1.2), p = near.find(p => far(p[0] - q[0], p[1] - q[1]) <= most); if (p) return { from: edge(p, q), to: q }; for (const p of near) { const from = edge(p, q), to = edge(q, from); if (far(from[0] - to[0], from[1] - to[1]) <= most) return { from, to }; } } return null;
    },
    ahead(w, c) { // the furthest place in front of it on another part of the land that one leap reaches from where it is
      const L = w.land, h = Ro.head(c), most = .99 * Ro.far(c), r = wide(c) + .08, mine = own(L, [c.x, c.y]); let best = null, d = 0; for (let o = 0; o < L.room.length; o++) if (L.area[o] >= 0 && L.area[o] !== mine && L.room[o] >= r) { const p = spot(L, o), e = far(p[0] - c.x, p[1] - c.y); if (e <= most && e > d && Math.abs(near(Math.atan2(p[1] - c.y, p[0] - c.x) - h)) < .5) { d = e; best = p; } } return best;
    },
    brink: (w, c) => !!c.flight || at(w.land, w.land.water, c.x, c.y) > -2.2 || LAND.high(w, c.x, c.y) > .05, // whether it stands close to where it may have to leap
    free: (w, x, y, room) => at(w.land, w.land.wall, x, y) > room,
    shows(w, c) { const P = w.me, n = Math.ceil(far(c.x - P.x, c.y - P.y) / .4); for (let i = 1; i < n; i++) { const x = lerp(P.x, c.x, i / n), y = lerp(P.y, c.y, i / n); if (at(w.land, w.land.wall, x, y) < -.25 && w.land.solids.some(s => s.big && s.d(x, y) < -.1)) return 0; } return 1; } // only the log, thick roots and Mother hide anyone
  };

  // ---- the world: who is there, and what the player's creature needs
  const lit = (w, c) => { const h = Ro.head(c); let s = 0; for (const k of [-.3, 0, .3]) s += at(w.land, w.land.sun, c.x + Math.cos(h) * k * c.size, c.y + Math.sin(h) * k * c.size); return s / 3; }, deep = (w, c) => at(w.land, w.land.water, c.x, c.y);
  // how easily a body dries out, from its skins: 1 for the bare skin of the worm, little for wax or a shell
  function leak(dev) { let a = 0, s = 0; for (const e of dev.els) { const k = Math.max(1e-9, e.L * (e.w[1] + e.w[2])), sk = dev.skins[e.S.skin] || {}, hard = sk.cover && sk.cover !== 'bare' ? .4 : 1; a += k; s += k * hard * (sk.perm ?? .3); } return clamp(1.25 * s / (a || 1), .08, 1); }

  function tint(dev, { hue, wide }) { // how much of a body has a colour, 0 to 1, from its skins. hue, wide: in degrees, the middle of that colour and how far to each side it goes. Pale and grey skins have none
    let a = 0, s = 0; for (const e of dev.els) { const k = Math.max(1e-9, e.L * (e.w[1] + e.w[2])), t = dev.skins[e.S.skin]; a += k; if (t && t.sat > .25 && t.lum > .2 && t.lum < .85 && Math.abs(((t.hue - hue) % 360 + 540) % 360 - 180) <= wide) s += k; } return s / (a || 1);
  }
  // whether it has the colour that the hunters of a place take no notice of. spares: that colour (plan.spares), or nothing where they see everyone
  const spared = (dev, spares) => !!spares && tint(dev, spares) > .5;

  const being = (w, a) => { const d = Ro.drawn(a.length), size = a.large || Math.min(w.plan.most, w.scale * d), { spring: s } = a; return Object.assign(Ro.being({ ...a, size, quick: size / d, spring: s && w.plan.leaps ? { ...s, cells: s.distance * w.plan.leaps } : null }, w.rnd), { leak: a.leak ?? 1, spared: !!a.spared }); }; // a creature of roam.js, as large as it is drawn here. large: how large that is, for one of the place that is a giant
  // the creature that is led from now on. It comes to life in front of Mother, or where p says: [x, y, the way it goes]. bag: what it carries (roam.js), gut: what it has eaten for itself and not used up yet, by kinds
  function lead(w, me, senses, p, bag = [], gut = [0, 0, 0, 0]) {
    const nose = senses.chemo; w.senses = nose ? { ...senses, chemo: { ...nose, reach: nose.reach * w.plan.smell } } : senses; const c = w.me = Object.assign(being(w, me), { lead: true, dir: 0 }), e = c.eat; [c.x, c.y] = p ? closest(w.land, p, .4) : birth(w); c.dir = p ? p[2] : facing(w);
    Ro.pack(c, e && e.belly, bag); c.gut = gut; level(w); c.uses = e ? Math.min(1, .3 + .03 * (e.sugar || 0)) : 0 /* how much of the sugar it gets out of a berry */; c.mouth = [.55 * c.size, 0]; c.mind = MINDS.feed; w.fasts = !w.food.some(f => f.energy && able(c, f)); fresh(w); return w;
  }
  function start(plan, me, senses, group, rnd = Math.random, land = ground(plan)) { // me and group: as in roam.js. group: { who: creature }
    const K = plan.scale, M = plan.mother, w = { t: 0, rnd, senses, scale: K, half: plan.half, plan, land, rules: LAND, me: null, wild: [], puffs: [], sounds: [], jolts: [], blocks: [], full: new Uint8Array(4 * Ro.HALF * Ro.HALF), still: 1, water: 1, planted: !plan.plant /* whether Mother stands here yet */, over: null, said: {}, know: 2 * plan.half * KNOW };
    w.known = new Float32Array(w.know * w.know); w.now = new Float32Array(w.know * w.know); watch(w); w.looked = 0;
    w.food = plan.food.map((f, i) => { const [x, y] = closest(land, [f.x, f.y], .35), k = plan.foods[f.kind]; return { ...k, kind: f.kind, x, y, i, ripe: 1 /* from 0, just eaten, to 1 */, left: 1 /* of the one that is there */, puff: 3 * rnd() }; }); tend(w); w.gone = []; w.met = null; w.store = 0; w.gifts = []; lead(w, me, senses); // store: how many pieces Mother has got. gifts: the last of them, until somebody asks for them (trek.js). energy, water: how fed and how wet the creature is
    for (const f of plan.folk) { const a = group[f.who]; if (!a) continue; const c = Object.assign(being(w, f.large ? { ...a, large: f.large } : a), { who: f.who, home: [f.x, f.y], roams: f.roam || 0, round: f.round || [], look: f.look || 0, fixed: a.mind === 'stand', mind: MINDS[a.mind], eyes: plan.hunters[f.who], wait: 4 * rnd(), shown: 0, aware: 0, alert: 0, x: f.x, y: f.y }); [c.x, c.y] = closest(land, [f.x, f.y], wide(c)); c.home = [c.x, c.y]; if (f.look !== undefined) c.dir = f.look + Math.PI - (Ro.head(c) - c.dir) - Math.PI; w.wild.push(c); }
    sight(w, 0, true); return w;
  }
  // Mother's circle is as far as her roots reach. There is none before she has been planted. round: how far a place is from her, hers: whether it lies inside, or by how much outside
  const round = (w, x, y) => w.planted ? far(x - w.plan.mother.x, y - w.plan.mother.y) : 1e3, hers = (w, x, y, more = 0) => round(w, x, y) < w.plan.mother.circle + more, shine = (w, x, y) => 1 - soft(w.plan.mother.circle - .6, w.plan.mother.circle + .9, round(w, x, y)); // shine: how well she sees that place, 0 to 1
  function watch(w) { const { circle } = w.plan.mother; w.home = w.known.map((_, o) => 1 - soft(circle - 1, circle + .7, round(w, (o % w.know + .5) / KNOW - w.half, (Math.floor(o / w.know) + .5) / KNOW - w.half))); }
  const tend = w => { for (const f of w.food) if (f.kind in w.plan.foods) { const { back, home } = w.plan.foods[f.kind]; f.back = hers(w, f.x, f.y) ? home : back; } }; // inside her circle food takes longer to come back
  function root(w) { w.planted = true; watch(w); tend(w); return w; } // she stands here from now on
  function level(w, id) { w.level = LEVELS[id] || w.level || LEVELS.normal; Ro.fits(w.me, w.level.belly); if (!w.level.needs && !w.over) w.energy = w.water = 1; return w; } // also in the middle of a walk
  const lost = (w, why) => { if (!w.over && w.level.needs) w.over = { why, t: w.t }; }; // the led creature has dried out or starved. Who falls in a fight is lost there (trek.js)
  const birth = w => { const M = w.plan.mother; return closest(w.land, [M.x + 1.7, M.y - M.foot - 2], .4); }; // where the free creature starts: in front of Mother
  const facing = w => Math.atan2(w.plan.food[0].y - w.me.y, w.plan.food[0].x - w.me.x) - .35; // it looks towards the first berry
  const fresh = w => { w.water = 1; w.energy = w.fasts || !w.level.needs ? 1 : w.plan.young; w.me.meal = w.me.full = w.me.sent = null; if (!w.taken) Object.assign(w.food[0], { ripe: 1, left: 1 }); /* every new creature finds the first berry, unless Mother has just absorbed the last one, maybe with that berry in it: she would never run out of food */ w.over = null; w.puffs = w.puffs.filter(p => !p.by.lead); }; // a life begins
  // nobody is out: the last one has died, or has been absorbed or abandoned, and the next one is not grown yet. Mother still sees what is around her. taken: whether she has absorbed it
  const NONE = 'nobody', nobody = (w, taken = false) => { w.taken = taken; w.over = { why: NONE, t: w.t }; w.senses = {}; w.me.bag = []; w.me.gut = [0, 0, 0, 0]; w.me.v = 0; w.me.goal = w.me.path = w.me.meal = w.me.act = null; w.puffs = w.puffs.filter(p => !p.by.lead); return w; }, empty = w => !!w.over && w.over.why === NONE;
  const settled = o => { o.shown = o.alert = o.aware = o.felt = o.alt = 0; o.leap = null; o.air = false; o.act = null; [o.x, o.y] = o.home; o.goal = null; o.path = null; return o; }, calm = w => { w.met = null; w.wild.forEach(settled); }; // back home, as if nothing had been. calm: everyone is

  // ---- the led creature and an animal. Walking past one is not a fight. One begins when the player asks for it (strike), or when a hunter has caught the creature (leap). Both only leave word in w.met: { by: who began it, on: against whom, free: whether it came from behind and unnoticed }. The land stands still from then on, until settle says what has become of it. How that is found out is not the business of this file (trek.js)
  const REACH = .6 /* cells between two bodies from which one can strike the other */, BACK = 1.9 /* how far to its side anyone notices who comes. What lies further round is its back */, DULL = 1.4 /* seconds until it notices who touches it there */;
  const behind = (a, b) => Math.abs(near(Math.atan2(b.y - a.y, b.x - a.x) - Ro.head(a))) > BACK; // whether b is behind a
  function notice(w, o, gap, dt) { // of the led creature: when it comes close from ahead, when it runs, and when it has touched it for a while. It does not forget as long as that one is near. o.aware: seconds
    const c = w.me, close = !w.over && gap < .75; o.felt = close && gap < TOUCH ? (o.felt || 0) + dt : 0; o.aware = close && (o.aware > 0 || !behind(o, c) && (c.v > .12 || gap < TOUCH) || c.gait && c.v > .3 || o.felt > DULL) ? 2.2 : Math.max(0, (o.aware || 0) - dt);
  }
  const sneaked = (w, o) => behind(o, w.me) && !(o.aware > 0) && !(o.alert > .35), beside = w => w.over || w.met || w.me.air || w.me.flight ? [] : w.wild.filter(o => !o.air).map(o => [bodies(w.me, o), o]).filter(q => q[0] < REACH).sort((a, b) => a[0] - b[0]).map(q => q[1]); // beside: whom it could strike from where it is, the nearest first
  function strike(w, o) { w.met = { by: w.me, on: o, free: sneaked(w, o) }; }
  // what is left of an animal that was killed. It lies there as food for Mother, to be carried home like any other, and is gone after a while. load: what it is worth to her, by kinds (womb.js). After some minutes another one lives where it did, once nobody is near
  const LIES = 150, SAFE = 1.6 /* so many times longer within Mother's circle, like the food there */;
  function settle(w, dead, load) { // dead: the animal, if it has fallen
    w.met = null; for (const o of w.wild) { o.aware = o.alert = 0; o.rest = Math.max(o.rest || 0, 3); } if (!dead) return null; const [hx, hy] = dead.home; w.wild = w.wild.filter(o => o !== dead); w.gone.push({ o: dead, at: w.t + w.level.again * (hers(w, hx, hy) ? SAFE : 1) });
    const f = { kind: 'body', name: dead.name, who: dead.who, load, gut: [], x: dead.x, y: dead.y, i: 0, r: .22 * dead.size, ripe: 1, left: 1, puff: 0, back: 1, until: w.t + LIES, scent: { food: true, meat: true, hue: 8, strength: 1.3 } }; w.food.push(f); return f;
  }
  const FREE = 3.5; // the creature has got away from an animal: it is so far from it now, with its back to it, and nobody comes after it. A hunter needs a while before it leaps again
  function flee(w, o) {
    settle(w); o.rest = Math.max(o.rest, 8); const c = w.me, L = w.land, r = wide(c), here = [c.x, c.y], mine = own(L, here), a = Math.atan2(c.y - o.y, c.x - o.x), P = []; for (const d of [FREE, .6 * FREE]) for (const t of [0, .5, -.5, 1, -1, 1.5, -1.5]) P.push([o.x + Math.cos(a + t) * d, o.y + Math.sin(a + t) * d]);
    const p = P.find(p => at(L, L.wall, ...p) >= r && at(L, L.water, ...p) < 0 && L.area[node(L, ...p)] === mine && clear(L, here, p, r)); if (p) [c.x, c.y] = p; c.dir = near(Math.atan2(c.y - o.y, c.x - o.x) + c.dir - Ro.head(c)); c.goal = c.path = null; c.v = 0;
  }
  const spent = (w, f) => f.until !== undefined && (f.ripe < 1 || w.t > f.until && !(w.me.meal && w.me.meal.food === f)); // a body that has been eaten, or has lain there for too long
  function anew(w) { for (const g of w.gone.filter(g => w.t > g.at && far(g.o.home[0] - w.me.x, g.o.home[1] - w.me.y) > 9)) { w.gone.splice(w.gone.indexOf(g), 1); w.wild.push(settled(g.o)); } }

  // ---- what the creatures of the place do. Each returns true if it saw to its own movement in this moment
  const guard = (c, on, dt) => { // holds a defence it has learned, such as hunkering down or withdrawing into its shell, for as long as on
    if (on && !c.act && c.guard) { c.act = c.guard; c.clock = 0; c.w = 0; } if (!c.act) return false; const mid = .5 * c.act.clip.seconds; c.v = 0; c.w = clamp(c.w + (on ? dt : -dt) / .3, 0, 1); c.clock = on ? Math.min(mid, c.clock + dt) : c.clock; if (!on && c.w === 0) { c.act = null; c.clock = 0; } return true;
  };
  // eating. The led creature eats what its mouth touches, if it can use it. While it runs it stops for nothing but the food it was sent to. What the player has chosen for it (order.to, by a tap or the button) it eats even if it is not hungry, and turns to it from wherever it stands. c.eat: how it learned to do that (motor.js), c.mouth: where the food lies then, ahead of its middle and to its left
  // It has to have room for it and a gut that can digest it. What is for Mother only has to be carried
  const able = (c, f) => !!c.eat && (!!f.load || f.gut.some(g => (c.eat[g] || 0) >= 30)), takes = (w, f) => f.ripe >= 1 && able(w.me, f) && (!f.load || w.me.bag.length < w.me.room), wants = (w, f) => takes(w, f) && (!!f.load || !w.level.needs /* or it would never eat a berry */ || w.energy < .9 || w.water < .6); // takes: whether it can eat that now, wants: whether it does so by itself
  const HOLDS = 2; // so many points of biomass of its own food fit into its stomach. That food is used up together with the energy it has given
  function swallowed(w, f) { const { bag, gut } = w.me; if (f.load) bag.push(f.load); else { if (f.mix) { f.mix.forEach((v, i) => { gut[i] += v; }); const all = gut.reduce((a, b) => a + b); if (all > HOLDS) gut.forEach((v, i) => { gut[i] = v * HOLDS / all; }); } w.energy = Math.min(1, w.energy + (f.energy || 0) * w.me.uses); w.water = Math.min(1, w.water + (f.water || 0)); } f.ripe = 0; f.puff = 0; w.ate = { kind: f.kind, sack: !!f.load, t: w.t }; }
  const MINDS = {
    feed(w, c, dt, order) {
      const m = c.meal; if (m) {
        const f = m.food, way = order && order.way; if (!way) m.free = true; if (w.over || order && order.go && order.go !== m.go || way && (m.free || order.run || Math.abs(near(Math.atan2(way[1], way[0]) - m.way)) > .9)) { if (!m.had) c.full = f; Ro.rise(c); return false; } // it stops at once when it is sent somewhere else
        const s = soft(0, m.long, m.t + dt); c.x = lerp(m.from[0], m.to[0], s); c.y = lerp(m.from[1], m.to[1], s); c.dir = near(m.from[2] + near(m.to[2] - m.from[2]) * s); Ro.chew(c, c.eat.clip, dt, () => swallowed(w, f)); return true;
      }
      if (w.over || c.air || c.flight || !c.eat) return false; if (c.full && far(c.full.x - c.x, c.full.y - c.y) > .8 * c.size + 1) c.full = null; const h = Ro.head(c), x = c.x + Math.cos(h) * .45 * c.size, y = c.y + Math.sin(h) * .45 * c.size, go = order && order.go, way = order && order.way, runs = order && order.run && (go || way || c.v > .3); if (go || way) c.sent = !way && w.food.find(f => far(go[0] - f.x, go[1] - f.y) < .8) || null; /* the food it was sent to, or to a place right beside it */ for (const f of w.food) {
        const own = !!order && f === order.to, sent = own || f === c.sent, over = far(f.x - c.x, f.y - c.y), toward = Math.atan2(f.y - c.y, f.x - c.x), ahead = Math.abs(near(toward - h)) < 1.1, there = over < .6 * c.size + .3 && (own || sent && !go && c.v < .3), under = over < .1 * c.size; /* there: it has been chosen and lies beside it, or it has come to rest there, but its mouth is somewhere else, as after a run sideways */ if (!there && (!ahead || far(f.x - x, f.y - y) > .3 + f.r + .06 * c.size) || !(own ? takes(w, f) : f !== c.full && wants(w, f)) || runs && !sent) continue; if (!ahead && !under) { Ro.turn(c, toward - h, dt); return true; } const to = under ? h : toward; if (own) order.go = order.to = null; /* it is where it was meant to be */ const g = near(to - Math.atan2(c.mouth[1], c.mouth[0] + .7 * f.r)); // the direction in which its mouth meets the food
        c.meal = { food: f, t: 0, go: order && order.go, way: order && order.way ? Math.atan2(order.way[1], order.way[0]) : 0, free: !(order && order.way), off: near(c.dir - h), long: there ? .7 : .4, from: [c.x, c.y, h], to: [...Ro.stand(c.mouth, f, f.r, g), g] }; c.dir = h; c.act = c.eat; c.clock = 0; c.v = 0; return true;
      } return false;
    },
    graze(w, c, dt) { // it wanders from leaf to leaf, and holds still where it is when it has noticed something large that is close. So whoever comes from behind can see whether it has been noticed
      const wary = c.aware > 0; if (c.eat && c.act === c.eat) { c.v = 0; c.w = clamp(c.w + dt / .3, 0, 1); c.clock += dt; if (c.clock < c.eat.clip.seconds && !wary) return true; c.act = null; c.w = .3; c.clock = 0; } if (guard(c, wary, dt)) return true;
      if (!c.goal && c.keen) { c.keen = false; if (c.eat && w.rnd() < .7) { c.act = c.eat; c.clock = 0; return true; } } // it nibbles at what it finds there
      if (!c.goal && (c.wait -= dt) <= 0) { for (let i = 0; i < 12; i++) { const a = w.rnd() * TAU, r = c.roams * Math.sqrt(w.rnd()), p = [c.home[0] + Math.cos(a) * r, c.home[1] + Math.sin(a) * r]; if (at(w.land, w.land.wall, ...p) < .5 || !w.plan.bright && at(w.land, w.land.sun, ...p) > .3 || at(w.land, w.land.water, ...p) > -.2) continue; c.goal = p; c.keen = true; break; } c.wait = 3 + 7 * w.rnd(); } return false;
    },
    lurk(w, c, dt) { // it sits and waits. Its eyes see what moves, so whoever keeps still is safe. It leaps, rests, and goes back to its place. One that has claws raises them first
      const P = w.me, M = w.plan.mother, R = w.planted ? M.circle : 0, dx = P.x - c.x, dy = P.y - c.y, d = far(dx, dy); if (c.leap) return leap(w, c, dt); c.rest = Math.max(0, (c.rest || 0) - dt); const safe = hers(w, P.x, P.y, .4), h = Ro.head(c), prey = P.mass < 3 * c.mass /* what it can swallow */, sees = prey && !w.over && !safe && d < c.eyes.sees && P.v > .12 && Math.abs(near(Math.atan2(dy, dx) - h)) < 1.9 && LAND.shows(w, c) > 0, touch = prey && c.aware > 0 && !w.over;
      c.alert = clamp(c.alert + (touch || sees ? w.level.hunters * (touch ? 3 : 1.5 - d / c.eyes.sees) : -.45) * dt, 0, 1.2); if (c.alert > .35 && !w.over) { const to = near(Math.atan2(dy, dx) - h); c.dir = near(c.dir + clamp(to, -3 * dt, 3 * dt)); c.goal = null; c.v = 0; if (!guard(c, c.alert < 1 || c.rest > 0, dt)) c.w = Math.max(0, c.w - dt / .3); if (c.alert >= 1 && c.rest <= 0 && !safe && d < c.eyes.leaps && Math.abs(to) < .25) { const t = .3 + .07 * d, p = [P.x + Math.cos(P.dir) * P.v * t * .8, P.y + Math.sin(P.dir) * P.v * t * .8], out = far(p[0] - M.x, p[1] - M.y), k = R ? Math.max(1, (R + .2) / out) : 1; p[0] = M.x + (p[0] - M.x) * k; p[1] = M.y + (p[1] - M.y) * k; /* never into the circle */ c.leap = { from: [c.x, c.y], to: at(w.land, w.land.wall, ...p) > .1 ? p : [P.x, P.y], t: 0, long: t, high: (.5 + .22 * d) * (c.eyes.high ?? 1) }; } return true; }
      if (guard(c, false, dt)) return true;
      const off = far(c.x - c.home[0], c.y - c.home[1]); if (off > .6 && c.rest <= 0 && !c.goal) c.goal = c.home; if (off < .6 && !c.goal) c.dir = near(c.dir + clamp(near(c.look - h), -1.5 * dt, 1.5 * dt)); return false;
    },
    hop(w, c, dt) { // it nibbles where it sits, and leaps to another of its places as soon as somebody comes near. Then it has to rest, and can be caught
      if (c.flight || c.hop) return false; const P = w.me, d = far(P.x - c.x, P.y - c.y), scared = !w.over && d < c.eyes.sees && (c.aware > 0 || P.v > .12 && !behind(c, P)); c.rest = Math.max(0, (c.rest || 0) - dt); if (scared && c.rest <= 0) {
        const p = c.round.filter(p => far(p[0] - c.x, p[1] - c.y) > 1.5 && far(p[0] - c.x, p[1] - c.y) < .97 * c.spring.cells).sort((a, b) => far(b[0] - P.x, b[1] - P.y) - far(a[0] - P.x, a[1] - P.y))[0]; if (p) { c.act = null; c.goal = null; c.hop = closest(w.land, p, wide(c)); c.home = c.hop; c.rest = c.eyes.rests; c.fuel = 1; return false; } }
      return MINDS.graze(w, c, dt);
    },
    stand(w, c, dt) { // it stands there and looks down. It turns to whoever comes within its sight, the sooner the closer and the quicker that one is, and in the end it strikes. Of what has the colour of the flowers around it it takes no notice
      const P = w.me, dx = P.x - c.x, dy = P.y - c.y, d = far(dx, dy), h = Ro.head(c), { sees, strikes, slow } = c.eyes, spot = !w.over && !P.spared && d < sees, to = near(Math.atan2(dy, dx) - h); c.goal = null; c.v = 0; c.rest = Math.max(0, (c.rest || 0) - dt);
      if (c.act === c.strike) { c.w = clamp(c.w + dt / .12, 0, 1); c.clock += dt; const u = c.clock / c.strike.clip.seconds; if (u > .45 && !c.hit) { c.hit = true; if (!w.over && !P.air && far(P.x - c.aim[0], P.y - c.aim[1]) < .5 * P.size + .7) w.met = { by: c, on: P, free: true }; } if (u >= 1) { c.act = null; c.clock = 0; c.w = .3; c.alert = .5; c.rest = 2.5; } return true; } // it strikes at the place where the creature was, so a quick one gets away
      c.alert = clamp(c.alert + (spot ? w.level.hunters * (1.6 - 1.2 * d / sees) * (P.v > .12 ? 1 : .6) / slow : -.3) * dt, 0, 1.1); const turn = spot && c.alert > .12 ? to : near(c.look + .5 * Math.sin(w.t * .23) - h); c.dir = near(c.dir + clamp(turn, -1.3 * dt, 1.3 * dt)); c.w = Math.max(0, c.w - dt / .3);
      if (c.alert >= 1 && c.rest <= 0 && d < strikes && Math.abs(to) < .15) { c.act = c.strike; c.clock = 0; c.w = 0; c.hit = false; c.aim = [P.x, P.y]; } return true;
    }
  };
  function leap(w, c, dt) {
    const l = c.leap; l.t += dt; const u = Math.min(1, l.t / l.long); c.x = lerp(l.from[0], l.to[0], u); c.y = lerp(l.from[1], l.to[1], u); c.alt = 4 * l.high * u * (1 - u); c.w = 1; c.gait = 0; c.v = 0; c.clock += dt * 1.1; c.air = true; if (u < 1) return true;
    c.leap = null; c.air = false; c.alt = 0; c.rest = 1.8; c.alert = .55; c.w = .4; c.leaps = (c.leaps || 0) + 1; const P = w.me; if (far(P.x - c.x, P.y - c.y) < .34 * (P.size + c.size) + .15 && !w.over) w.met = { by: c, on: P, free: behind(P, { x: l.from[0], y: l.from[1] }) }; return true;
  }

  // ---- what is seen and remembered of the land. Mother remembers the land wherever one of hers has been, but not who walks there
  const looks = (e, d, a) => { let s = 0; for (const q of e.cones) { const r = Math.min(14, q.reach); s = Math.max(s, (1 - soft(r - 2.5, r, d)) * (1 - soft(q.wide / 2 - .25, q.wide / 2 + .1, Math.abs(near(a - q.at))))); } return s; }; // how well eyes see a place, 0 to 1, d away and at the angle a from straight ahead
  function sight(w, dt, all) {
    const none = empty(w), n = w.know, { known, now, home, me: c } = w, H = Ro.head(c), e = w.senses.eye, B = 4.2 /* as far as anything knows the ground around it, even if it is blind */, k = all ? 1 : clamp(dt * 3.2, 0, 1), most = Math.max(B + .8, e ? Math.min(14, e.reach) + .8 : 0);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = j * n + i, x = (i + .5) / KNOW - w.half, y = (j + .5) / KNOW - w.half; let s = home[o]; const dx = x - c.x, dy = y - c.y, d = !none && Math.abs(dx) < most && Math.abs(dy) < most ? Math.sqrt(dx * dx + dy * dy) : 99; if (d < most) { s = Math.max(s, 1 - soft(B - 1.7, B + .5, d)); if (e && d > 1) { const a = near(Math.atan2(dy, dx) - H); s = Math.max(s, looks(e, d, a)); } }
      now[o] += (s - now[o]) * k; if (now[o] > known[o]) known[o] = now[o]; }
  }
  // how clearly the player sees a creature, 0 to 1: Mother sees everyone in her circle, and whoever touches the led creature is seen whole. One that never leaves its place belongs to the land that is remembered. Eyes are left to senses.js
  const recalled = (w, x, y) => w.known[clamp(Math.floor((y + w.half) * KNOW), 0, w.know - 1) * w.know + clamp(Math.floor((x + w.half) * KNOW), 0, w.know - 1)];
  function seen(w, c) { return Math.max(shine(w, c.x, c.y), Math.min(1, c.shown), c.fixed ? recalled(w, c.x, c.y) : 0); }

  function fare(w, c, dt) { // food grows and smells, the creature gets hungry, and Mother takes what it brings
    const home = round(w, c.x, c.y); for (const f of w.food.filter(f => spent(w, f))) { f.rots = f.ripe === 1; w.food.splice(w.food.indexOf(f), 1); } for (const f of w.food) { if (f.ripe < 1) { f.ripe = Math.min(1, f.ripe + dt / (f.back * w.level.regrow)); f.left = 1; continue; } if (far(f.x - c.x, f.y - c.y) < 15 && (f.puff -= dt) <= 0) { f.puff = 1.3 + .4 * w.rnd(); const a = w.rnd() * TAU, d = .5 * w.rnd(); w.puffs.push({ x: f.x + d * Math.cos(a), y: f.y + d * Math.sin(a), t: w.t, by: f, r: .7, life: 11, dx: .12 * (w.rnd() - .5), dy: .12 * (w.rnd() - .5), n: Math.floor(w.rnd() * 1e6) }); } }
    if (w.over) return; if (!w.fasts /* a visitor that finds nothing to eat here does not starve either, as long as there is no hunting */) { const e = w.energy; w.energy = Math.max(0, e - w.level.needs * dt / w.plan.starve * (c.v < .1 ? .45 : c.gait ? 1.5 : 1)); if (e) c.gut.forEach((v, i) => { c.gut[i] = v * w.energy / e; }); } if (w.energy === 0) lost(w, 'hungry');
    const gift = Ro.haul(c, home - w.plan.mother.foot, dt); if (gift) { w.store++; w.gifts.push(gift); } if (w.energy < .15) c.quick *= .75; // hunger makes it weak
  }
  // how clearly the player sees food in the Senses view, 0 to 1. Mother does not remember it: it shows in her circle, right beside the body of the creature, and where its eyes see it
  function spied(w, f) {
    const c = w.me, h = Ro.head(c), none = empty(w), e = !none && w.senses.eye, dx = f.x - c.x, dy = f.y - c.y, d = far(dx, dy), a = near(Math.atan2(dy, dx) - h); let s = Math.max(shine(w, f.x, f.y), none ? 0 : 1 - soft(Ro.CLOSE - .1, Ro.CLOSE + .3, Ro.gap(c, f)), c.meal && c.meal.food === f ? 1 : 0);
    return e ? Math.max(s, looks(e, d, a)) : s;
  }
  const TOUCH = .16; // the space between two skins that counts as touching
  function step(w, dt, order) {
    if (w.met) return w; const c = w.me, none = empty(w); if (w.over) order = null; Ro.step(w, dt, w.over ? { } : order); if (w.over) { c.v = 0; c.goal = null; }
    const wet = deep(w, c), sun = w.sun = lit(w, c), high = c => LAND.high(w, c.x, c.y), sunk = (wet, k) => -k * clamp(wet * 1.3, 0, 1); w.wet = wet > 0 && !c.air && !(high(c) > .05); c.low = high(c) || sunk(wet, .85) * (c.tall || .15 * c.size); for (const o of w.wild) if (!o.leap) o.low = o.fixed ? 0 : high(o) || sunk(deep(w, o), .6) * (o.tall || .2 * o.size);
    if (!w.over) { w.water = clamp(w.water + (w.wet ? dt / w.plan.drink : -(sun * dt / w.plan.dry + dt / w.plan.slow) * c.leak * w.level.needs), 0, 1); if (w.water === 0) lost(w, 'dry'); }
    fare(w, c, dt); anew(w);
    for (const o of w.wild) { const gap = none ? 99 : bodies(c, o); notice(w, o, gap, dt); if (!o.air && gap < TOUCH || w.met && w.met.by === o || o.leap && far(o.x - c.x, o.y - c.y) < 1.6) o.shown = 2; else o.shown = Math.max(0, o.shown - dt / 2.2); } // it stays for a moment and then fades
    if ((w.looked += dt) > .1) { sight(w, w.looked); w.looked = 0; } return w;
  }
  // the space between two bodies, each taken as a line from head to tail with some thickness
  function bodies(a, b) { let best = 1e9; const A = Ro.head(a), B = Ro.head(b); for (const s of [-.4, -.2, 0, .2, .4]) for (const t of [-.4, -.2, 0, .2, .4]) best = Math.min(best, far(a.x + Math.cos(A) * s * a.size - b.x - Math.cos(B) * t * b.size, a.y + Math.sin(A) * s * a.size - b.y - Math.sin(B) * t * b.size)); return best - .1 * (a.size + b.size); }
  const how = w => w.water > .5 ? 0 : 1 - w.water * 2, thin = w => clamp(1 - w.energy / .5, 0, 1); // how dry its skin looks, and how thin it has become, 0 to 1

  return { ALL, LEVELS, level, able, FOREST, FOOD: FOREST.foods /* the film on the title screen asks for them like this */, FINE, KNOW, ground, start, root, round, own, spared, being, lead, nobody, empty, birth, calm, step, beside, sneaked, strike, settle, flee, seen, sight, at, lit, deep, leak, how, thin, takes, wants, spied, way, clear, closest, wide, bodies, rim, LAND };
})();
if (typeof module !== 'undefined') module.exports = Biome;
