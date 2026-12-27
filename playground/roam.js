// The map of the Senses item: a flat square of cells on which one creature is led by the player and a group of others walks about by itself.
// Here and there stands a cube. It is in the way of feet and of eyes, but not of sounds, smells or anything else.
// Everything that happens leaves something behind for a time: a smell, a sound, a jolt of the ground. Each of them is judged by the senses of the player's creature (senses.js), and what gets through is a cue.
// Everyone lives on the ground. Who can fly crosses from one place to another and lands there, nobody stays in the air.
// No drawing here, that is prowl.js. Also runs in Node. x is to the right, y away from the camera, lengths are in cells, angles in radians.
const Roam = (() => {
  const { TAU, clamp, near } = typeof module !== 'undefined' ? require('./kit.js') : Kit, HALF = 50; // the map is twice as wide
  // Sizes and speeds are pressed together: a Tyrannosaurus is 200 times as long as a frog, and here only 8 times. The senses still work with the true weights and loudness
  const drawn = metres => 1.9 * Math.pow(metres, .4), pace = speed => 1.1 * Math.pow(Math.max(speed, 1e-3), .35);
  const wave = (t, s) => Math.sin(t * .53 + s * 7.3) * .6 + Math.sin(t * .31 + s * 3.1) * .4; // a slow wander between -1 and 1

  // a: { id, name, mass, length, moves: [{ name, speed, loud, shake, clip }], quiet: null or a move, fly: null or a move with range and rest, spring: null or a leap with cells: how far it carries, odds, scent, zap }. air: is it flying or leaping at this moment? fuel: how much of its energy for that is left, 1 is all
  // soft: does it go quietly? Then it takes its quiet move in place of its walk, and it stays on the ground. It still runs when it is told to
  function being(a, rnd) {
    const size = a.size || drawn(a.length); return { ...a, size, r: .3 * size, x: 0, y: 0, dir: rnd() * TAU, v: 0, gait: 0, clock: rnd() * 9, w: 0, goal: null, wait: 0, beat: 0, hush: 0, side: 1, seed: rnd() * 99, quiet: a.quiet || null, soft: false, fly: a.fly || null, spring: a.spring || null, air: false, flight: null, hop: null, aim: null, over: null, fuel: 1, alt: 0, pulse: Senses.pulse(a.mass, a.zap), left: 0, from: null, sensed: {}, lost: 1e9 };
  }
  const move = c => c.flight ? c.flight.by : c.act || (sneaks(c) ? c.quiet : c.moves[c.gait]), sneaks = c => !!(c.soft && c.quiet && !c.gait), aside = m => { const h = m && m.clip.heading || [-1, 0]; return Math.atan2(h[1], h[0]) - Math.PI; }, head = c => c.dir - aside(move(c)); // which way its head points: a crab walks sideways
  // how fast its clip has to run for the feet to stay on the ground, and how far it comes in one round of it
  const stride = (c, m) => Math.max(.05, (m.clip.flow || .5) * c.size);

  function start(me, senses, wild, rnd = Math.random) {
    const w = { t: 0, rnd, senses, me: Object.assign(being(me, rnd), { dir: Math.PI / 2, lead: true }), wild: [], puffs: [], sounds: [], jolts: [], half: HALF, blocks: [], full: new Uint8Array(4 * HALF * HALF), still: 1 }; build(w);
    for (const a of wild) { const c = being(a, rnd); [c.x, c.y] = roomy(w, c, 0, 12); w.wild.push(c); }
    for (let i = 0; i < 400; i++) step(w, .125, null, true); w.sounds = []; w.jolts = []; // they have walked for a while already, so there are trails to find
    let best = 1e9; for (let i = 0; i < 90; i++) { const x = (rnd() - .5) * HALF, y = (rnd() - .5) * HALF; if (!free(w, x, y, w.me.size * .5 + 1)) continue; const off = Math.abs(Math.min(...w.wild.map(c => Math.hypot(c.x - x, c.y - y) - c.r - w.me.r)) - 10); if (off < best) { best = off; w.me.x = x; w.me.y = y; } } return w; // well inside the map, with the nearest of the others just out of the picture
  }

  // a map without cubes, with something large and fixed in its middle (mother.js), home cells from there to its sides. Nothing is sensed there, so tread is all it needs, with the led creature in wild
  function field(home, rnd = Math.random) { return { t: 0, rnd, me: null, wild: [], half: HALF, blocks: [{ x: -home, y: -home, n: 2 * home, home: true }], full: new Uint8Array(4 * HALF * HALF), home }; }

  // ---- the cubes. They stand on whole cells, 1, 2 or 3 of them long, wide and high, with room between them for the largest creature. Nobody walks through one, and nobody sees through one
  const CUBES = [[3, 9], [2, 13], [1, 17]], ROOM = 6; // size and number
  const cell = (x, y) => (Math.floor(y) + HALF) * 2 * HALF + Math.floor(x) + HALF; // where a place is in full, the list of all cells that tells which ones a cube covers
  function build(w) {
    const { rnd } = w, e = HALF - 5; for (const [n, many] of CUBES) for (let i = 0, tries = 0; i < many && tries < 4000; tries++) { const x = Math.floor(rnd() * (2 * e - n + 1)) - e, y = Math.floor(rnd() * (2 * e - n + 1)) - e; if (w.blocks.some(b => Math.max(b.x - x - n, x - b.x - b.n, b.y - y - n, y - b.y - b.n) < ROOM)) continue; w.blocks.push({ x, y, n }); i++; for (let a = 0; a < n * n; a++) w.full[cell(x + a % n, y + Math.floor(a / n))] = 1; }
  }
  const beside = (b, x, y) => Math.max(b.x - x, x - b.x - b.n, b.y - y, y - b.y - b.n); // how far a place is from the sides of a cube, less than 0 inside
  // A map with land of its own (biome.js) brings its own rules for what is in the way: w.rules = { route, solid, reach, free, shows }
  const free = (w, x, y, room) => { if (w.rules) return w.rules.free(w, x, y, room); for (const b of w.blocks) if (beside(b, x, y) <= room) return false; return true; };
  // where a line from p to q enters a box, from 0 to 1, or null. box: [[from, to], ...] for as many axes as p and q have
  function enters(p, q, box) { let a = 0, b = 1; for (let i = 0; i < box.length; i++) { const d = q[i] - p[i], [lo, hi] = box[i]; if (Math.abs(d) < 1e-9) { if (p[i] <= lo || p[i] >= hi) return null; continue; } const s = (lo - p[i]) / d, t = (hi - p[i]) / d; a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); if (a >= b) return null; } return a; }
  const apartFrom = (b, g, p, q) => p[0] < b.x - g && q[0] < b.x - g || p[0] > b.x + b.n + g && q[0] > b.x + b.n + g || p[1] < b.y - g && q[1] < b.y - g || p[1] > b.y + b.n + g && q[1] > b.y + b.n + g; // both ends on the same side of a cube: most of them are ruled out by this
  const around = c => .35 * c.size + .3; // how far from the side of a cube a creature walks round it
  function route(w, c, goal) { // the next place on the way to a goal: the goal itself, or the corner of the cube that is in between
    if (w.rules) return w.rules.route(w, c, goal); const me = [c.x, c.y], m = around(c), line = (b, p, q) => { if (apartFrom(b, m, p, q)) return null; const g = Math.min(m - .1, beside(b, ...p) - .02, beside(b, ...q) - .02); return g < -.1 ? null : enters(p, q, [[b.x - g, b.x + b.n + g], [b.y - g, b.y + b.n + g]]); }; let b = null, first = 2; for (const o of w.blocks) { if (o.n <= c.alt) continue; const t = line(o, me, goal); if (t !== null && t < first) { first = t; b = o; } } if (!b) return goal;
    const L = b.n + 2 * m, K = [[b.x - m, b.y - m], [b.x + b.n + m, b.y - m], [b.x + b.n + m, b.y + b.n + m], [b.x - m, b.y + b.n + m]], from = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), left = K.map(k => line(b, k, goal) === null ? from(k, goal) : 1e9), rest = K.map((_, i) => Math.min(left[i], L + left[(i + 1) % 4], L + left[(i + 3) % 4], 2 * L + left[(i + 2) % 4]));
    let i = -1, best = 1e9; K.forEach((k, j) => { const d = from(me, k) + rest[j]; if (d < best && line(b, me, k) === null) { best = d; i = j; } }); if (i < 0) return goal; if (from(me, K[i]) > .3) return K[i]; return left[i] < 1e8 ? goal : K[rest[(i + 1) % 4] < rest[(i + 3) % 4] ? (i + 1) % 4 : (i + 3) % 4]; // at the corner already: on to what comes after it
  }
  function solid(w, c) { // out of the cubes: a body is three discs, from the head to the tail
    if (w.rules) return w.rules.solid(w, c); const h = head(c), X = Math.cos(h), Y = Math.sin(h), r = .2 * c.size; for (const b of w.blocks) { if (b.n <= c.alt || beside(b, c.x, c.y) > .6 * c.size) continue; for (const s of [0, .3, -.3]) { const x = c.x + X * s * c.size, y = c.y + Y * s * c.size, dx = x - clamp(x, b.x, b.x + b.n), dy = y - clamp(y, b.y, b.y + b.n), d = Math.hypot(dx, dy); if (d >= r) continue; if (d > 1e-6) { c.x += dx / d * (r - d); c.y += dy / d * (r - d); continue; } const out = [x - b.x, b.x + b.n - x, y - b.y, b.y + b.n - y], k = out.indexOf(Math.min(...out)); c[k < 2 ? 'x' : 'y'] += (k % 2 ? 1 : -1) * (out[k] + r); } }
  }
  // a place that the player points at, moved to where the creature can stand. In the air as well: that is where it will land
  function reach(w, c, [x, y]) { if (w.rules) return w.rules.reach(w, c, [x, y]); const m = around(c); for (const b of w.blocks) { const d = m - beside(b, x, y); if (!c.air && b.n <= c.alt || d <= 0) continue; const out = [x - b.x, b.x + b.n - x, y - b.y, b.y + b.n - y], k = out.indexOf(Math.min(...out)); if (k < 2) x += (k ? 1 : -1) * d; else y += (k > 2 ? 1 : -1) * d; } return [x, y]; }
  // how much of a creature shows past the cubes, for the eyes of the player's creature: 0 nothing, 1 all of it. A low cube hides a small one, and a tall one looks over it
  const tall = c => c.tall || .5 * c.size;
  function shows(w, c) {
    if (w.rules) return w.rules.shows(w, c); const P = w.me, h = head(P), E = [P.x + Math.cos(h) * .35 * P.size, P.y + Math.sin(h) * .35 * P.size, P.alt + .85 * tall(P)], p = [P.x, P.y], q = [c.x, c.y], near = w.blocks.filter(b => !apartFrom(b, 3, p, q)); if (!near.length) return 1; const t = head(c); let n = 0;
    for (const s of [-.35, 0, .35]) for (const z of [.2, .85]) { const q = [c.x + Math.cos(t) * s * c.size, c.y + Math.sin(t) * s * c.size, c.alt + z * tall(c)]; if (near.every(b => enters(E, q, [[b.x, b.x + b.n], [b.y, b.y + b.n], [0, b.n]]) === null)) n++; } return n / 6;
  }

  // the ways in which a creature gets about: on foot if it can breathe on land, and otherwise it swims. First the easiest, then the fastest, if that is another one. result: what Motor.learn returned
  function ways({ body, moves }) {
    const fish = body.gills && !body.lungs, all = moves.filter(m => m.kind === 'move' && m.clip.loop && !m.params.climb && !(m.params.sink > 0) && m.params.speed > 0), of = k => {
      const M = all.filter(m => m.params[k]); if (!M.length) return null; const fast = M.reduce((a, b) => b.params.speed > a.params.speed ? b : a), easy = M.filter(m => m.params.speed >= .08 * fast.params.speed).sort((a, b) => a.params.energy - b.params.energy || b.params.speed - a.params.speed)[0]; return fast.params.speed > 1.25 * easy.params.speed ? [easy, fast] : [easy];
    }; return ((fish ? ['water', 'land'] : ['land', 'water']).map(of).find(Boolean) || []).map(plain);
  }
  // and with them its walk and its run. Whoever knows no easier way than its fastest walks with that one too, only slower. One that merely crawls, like a snail, has a single pace. CRAWL: as a share of the speed that goes with its length
  const CRAWL = .03, SLOWER = .3;
  function gaits(learned) { const L = ways(learned), [m] = L; return L.length !== 1 || m.speed < CRAWL * Math.sqrt(9.81 * learned.body.length) ? L : [{ ...m, speed: SLOWER * m.speed }, m]; }
  const plain = m => ({ name: m.name, speed: m.params.speed, loud: m.params.loud, shake: m.params.shake, clip: m.clip });
  // and how it goes when nobody should notice, if it knows a way that is quieter than its walk. It is slower as well
  function quiet(learned) { const [walk] = ways(learned); if (!walk) return null; const m = learned.moves.filter(m => m.kind === 'move' && m.clip.loop && !m.params.climb && !(m.params.sink > 0) && m.params.speed > 0 && m.clip.place === walk.clip.place && m.params.speed < walk.speed && m.params.loud < walk.loud).sort((a, b) => a.params.loud - b.params.loud)[0]; return m ? plain(m) : null; }
  // and how it flies, if it can: the way that gets it furthest. range: metres until it has to land, rest: seconds until it can do that again
  function wings({ moves }) { const m = moves.filter(m => m.kind === 'move' && m.params.range > 0).sort((a, b) => b.params.range - a.params.range)[0]; return m ? { ...plain(m), range: m.params.range, rest: m.params.rest } : null; }

  // and how it leaps, if it can: the leap that carries it furthest. distance: metres
  function springs({ moves }) { const m = moves.filter(m => m.kind === 'move' && !m.clip.loop && m.params.land && m.params.distance > 0).sort((a, b) => b.params.distance - a.params.distance)[0]; return m ? { name: m.name, distance: m.params.distance, clip: m.clip } : null; }

  // ---- flying: from the land, over whatever lies in between, and down to the land again
  // Distances and times are pressed together like the sizes, so a range is 4 to 7 cells, which leaves the ring around the creature on the screen, and a rest 6 to 18 seconds. Nothing recovers in the air: how far it gets is what is left of its energy
  const range = c => .62 * drawn(c.fly.range), far = c => c.fuel * (c.fly ? range(c) : reaches(c)), least = c => c.fly ? 1 + .6 * c.size : .8, pause = c => 4 * Math.pow(c.fly.rest, .4), CRUISE = 2.4, OVER = .45; // cells it can fly now, what is so near that it walks, seconds for a full rest, how high it flies, and how far above a cube
  // the way through the air to a place: points of [cells from the start, height, length of the way so far]. null: too near, too far, or something is in between that nobody flies over
  function crossing(w, c, to) {
    if (!c.fly) return null; const from = [c.x, c.y], long = Math.hypot(to[0] - c.x, to[1] - c.y); if (long < least(c) || long > far(c) + .01) return null; let first = 1, last = 1, high = 0; // last: seen from the end
    for (const b of w.blocks) { if (apartFrom(b, c.size, from, to)) continue; const g = Math.max(0, Math.min(.35 * c.size, beside(b, ...from) - .15, beside(b, ...to) - .15)), box = [[b.x - g, b.x + b.n + g], [b.y - g, b.y + b.n + g]], t = enters(from, to, box); if (t === null) continue; if (b.home) return null; first = Math.min(first, t); last = Math.min(last, enters(to, from, box) || 0); high = Math.max(high, b.n); }
    const top = Math.max(Math.min(CRUISE, .5 + .3 * long), high && high + OVER), up = Math.min(.42 * long, .9 + .6 * top, Math.max(.1, first * long)), down = Math.min(.42 * long, .9 + .6 * top, Math.max(.1, last * long)), P = [], N = 16, put = (d, h) => { const q = P[P.length - 1]; P.push([d, h, q ? q[2] + Math.hypot(d - q[0], h - q[1]) : 0]); }, s = t => t * t * (3 - 2 * t); // it is as high as it gets before the first cube and until after the last
    for (let i = 0; i <= N; i++) put(up * i / N, top * s(i / N)); for (let i = 0; i <= N; i++) put(long - down + down * i / N, top * s(1 - i / N)); return { by: c.fly, from, to, long, path: P, all: P[P.length - 1][2], s: 0, fuel: c.fuel, base: c.alt };
  }
  function ahead(w, c) { if (c.spring) return w.rules.ahead(w, c); for (const k of [.99, .85, .7, .55, .4]) { const e = w.half - .5, a = head(c), r = k * far(c), p = reach(w, c, [clamp(c.x + Math.cos(a) * r, -e, e), clamp(c.y + Math.sin(a) * r, -e, e)]); if (crossing(w, c, p)) return p; } return null; } // the furthest place straight ahead where it can land
  function soar(c, dt, order) { // one moment of a crossing. It cannot be broken off: whatever the player asks for meanwhile comes after the landing
    const f = c.flight, P = f.path, v = (c.lead ? 2.4 : 1.7) * pace(c.fly.speed) * Math.min(1, .35 + f.s / 1.2, .35 + (f.all - f.s) / 1.2); f.s = Math.min(f.all, f.s + v * dt); let i = 1; while (i < P.length - 1 && P[i][2] < f.s) i++; const [a, b] = [P[i - 1], P[i]], u = b[2] > a[2] ? (f.s - a[2]) / (b[2] - a[2]) : 1, d = a[0] + (b[0] - a[0]) * u, t = d / f.long;
    c.x = f.from[0] + (f.to[0] - f.from[0]) * t; c.y = f.from[1] + (f.to[1] - f.from[1]) * t; c.alt = a[1] + (b[1] - a[1]) * u + f.base * (1 - t); c.v = v; c.air = true; c.w = clamp(c.w + dt / .2, 0, 1); c.fuel = Math.max(0, f.fuel - d / range(c));
    c.rate = clamp(v / stride(c, c.fly), .7, 2.6) * c.fly.clip.seconds; c.clock += c.rate * dt; c.beat += c.rate / c.fly.clip.seconds * dt;
    if (f.s < f.all) return; c.flight = null; c.air = false; c.v = 0; c.beat = 0; c.wait = c.lead ? 0 : .5 * pause(c); if (c.lead && order && order.go === c.aim) order.go = null; // it has landed
  }

  // ---- leaping, on a map whose land has gaps in it (biome.js). It is a crossing as well, but a short one that takes nothing but legs. Whoever leaps always lands where it meant to: it does not set off before it can get there
  // A leap takes a part of its strength, and it gets that back in a few seconds, faster if it stays where it is. A full belly makes it heavy. w.rules.launch says from where to where it has to leap to get to a place
  const HEAVY = .15, TIRING = .5, REST = 7, reaches = c => c.spring ? c.spring.cells * (1 - HEAVY * (c.bag ? full(c) : 0)) : 0; // reaches: cells, while it is fresh
  const keep = (c, change) => { const h = head(c); change(); c.dir = near(c.dir + h - head(c)); }; // its head goes on pointing the same way while it changes from one movement to another
  function leaps(w, c, dt, order) { // before a step: where it is about to leap, if anywhere
    c.fuel = Math.min(1, c.fuel + dt / REST * (c.v < .1 ? 1 : .4)); if (!c.lead) return; const go = order && !order.way && order.go; if (!go) { c.aim = c.over = c.hop = null; return; } if (go !== c.aim) { c.aim = go; c.hop = null; c.over = w.rules.launch(w, c, go); }
    if (c.over && !c.hop && Math.hypot(c.over.from[0] - c.x, c.over.from[1] - c.y) < .3) { c.v = 0; if (far(c) > Math.hypot(c.over.to[0] - c.over.from[0], c.over.to[1] - c.over.from[1])) c.hop = c.over.to; } // it waits there until it has the strength
  }
  const bound = (w, c, to) => ({ by: c.spring, from: [c.x, c.y], to, long: Math.hypot(to[0] - c.x, to[1] - c.y), t: 0, base: c.alt, high: w.rules.high ? w.rules.high(w, ...to) : 0 });
  function spring(w, c, dt, order) { // one moment of a leap: it crouches, pushes off, flies and lands, as it has learned to. How far it is at each moment, and how high, is part of that (leapClip in motor.js)
    const f = c.flight, { clip } = f.by, S = clip.scroll, u = Math.min(1, (f.t += dt) / clip.seconds), x = u * (S.length - 1), i = Math.min(S.length - 2, Math.floor(x)), done = clamp((S[i] + (S[i + 1] - S[i]) * (x - i)) / S.at(-1), 0, 1);
    c.x = f.from[0] + (f.to[0] - f.from[0]) * done; c.y = f.from[1] + (f.to[1] - f.from[1]) * done; c.alt = f.base + (f.high - f.base) * done; c.air = done > .02 && done < .98; c.v = 0; c.w = clamp(c.w + dt / .15, 0, 1); c.clock = .999 * u * clip.seconds; if (u < 1) return;
    keep(c, () => { c.flight = null; }); c.air = false; c.clock = 0; c.w = .3; c.over = null; c.fuel = Math.max(0, c.fuel - TIRING * f.long / reaches(c)); c.leapt = (c.leapt || 0) + 1; if (order && order.go && w.rules.apart(w, c, order.go)) order.go = null; // one leap for each tap
  }

  // ---- walking
  // a place with room around it: the best of a few, by how far it is from the others, from where they are going, and from the edge. So they stay spread over the whole map and seldom meet. most: how far it may be from here, 0: anywhere
  function roomy(w, c, most, tries) {
    const { rnd } = w, e = HALF - 2; let best = reach(w, c, [.7 * c.x, .7 * c.y]) /* if nothing else fits: towards the middle, but not into a cube */, top = -1; for (let i = 0; i < tries; i++) {
      const a = rnd() * TAU, d = 7 + rnd() * (most - 7), x = most ? c.x + Math.cos(a) * d : (rnd() * 2 - 1) * e, y = most ? c.y + Math.sin(a) * d : (rnd() * 2 - 1) * e, edge = Math.max(Math.abs(x), Math.abs(y)); if (edge > e || !free(w, x, y, around(c) + .3)) continue;
      let room = 2 * (HALF - edge); for (const o of w.wild) if (o !== c) room = Math.min(room, Math.hypot(o.x - x, o.y - y), o.goal ? Math.hypot(o.goal[0] - x, o.goal[1] - y) : 1e9); if (room > top) { top = room; best = [x, y]; }
    } return best;
  }
  function choose(w, c) { // somewhere else on the map, and how to get there. Now and then it stands still first
    const { rnd } = w; c.gait = c.moves.length > 1 && rnd() < c.odds ? 1 : 0; c.wait = rnd() < .45 ? 2 + 5 * rnd() : 0; c.goal = roomy(w, c, 31, 5);
  }
  // c.mind: a creature with habits of its own (biome.js). It says where it goes, or moves itself. w.scale: this map draws everyone larger, c.quick times, and just as much quicker
  function walk(w, c, dt, order) {
    if (c.mind && c.mind(w, c, dt, order)) return; if (c.flight) return c.flight.path ? soar(c, dt, order) : spring(w, c, dt, order); if (c.spring) leaps(w, c, dt, order); if (c.fly) { c.fuel = Math.min(1, c.fuel + dt / pause(c)); if (c.lead) { if (order && order.go && !order.way && !c.soft) { if (order.go !== c.aim) c.hop = crossing(w, c, c.aim = order.go) && order.go; } else c.hop = c.aim = null; } else if (c.fuel === 1 && c.goal && !c.hop && !(c.wait > 0) && !w.home) c.hop = towards(w, c, c.goal); } // hop: where it is about to fly
    if (c.hop) { const to = Math.atan2(c.hop[1] - c.y, c.hop[0] - c.x), d = near(to - c.dir + (c.fly ? 0 : aside(move(c)) - aside(c.spring))); if (Math.abs(d) < .12) { const f = c.fly ? crossing(w, c, c.hop) : bound(w, c, c.hop); c.hop = null; if (f) { c.flight = f; c.dir = to; return f.path ? soar(c, dt, order) : spring(w, c, dt, order); } } } // it turns there first
    if (c.lead && order && (order.go || order.way)) c.gait = order.run && c.moves[1] ? 1 : 0; const m = move(c), K = w.scale ? c.quick : 1; let to = null, want = 0; const top = m ? K * pace(m.speed) : .8, along = p => { const q = route(w, c, p); return Math.atan2(q[1] - c.y, q[0] - c.x); };
    if (c.hop) to = Math.atan2(c.hop[1] - c.y, c.hop[0] - c.x) + (c.fly ? 0 : aside(m) - aside(c.spring)); else if (c.lead) { if (order && order.way) to = Math.atan2(order.way[1], order.way[0]); else if (order && order.go) { const p = c.over ? c.over.from : order.go; if (Math.hypot(p[0] - c.x, p[1] - c.y) > (c.over ? .28 : Math.max(.25, .2 * c.size))) to = along(p); else if (!c.over) order.go = null; } if (to !== null) { const slow = Math.max(1.3, 1.35 * (c.moves[0] ? pace(c.moves[0].speed) : .8)); want = sneaks(c) ? clamp(w.scale ? 1.25 * top : 1.35 * top, .45 * slow, .65 * slow) : w.scale ? 1.25 * top : c.gait ? Math.max(1.35 * top, 1.7 * slow) : slow; } } // the player's own creature is a little quicker, never as slow as a snail, its run is always clearly faster than its walk, and its quiet way clearly slower, but not so slow that it gets nowhere
    else if (m && c.mind) { if (c.goal && Math.hypot(c.goal[0] - c.x, c.goal[1] - c.y) < .35) c.goal = null; if (c.goal) { to = along(c.goal); want = top; } }
    else if (m) { if (!c.goal || Math.hypot(c.goal[0] - c.x, c.goal[1] - c.y) < 1 + .4 * c.size) choose(w, c); if (c.wait > 0) c.wait -= dt; else { to = along(c.goal); want = top; } }
    if (to !== null) { const d = near(to - c.dir), most = (c.hop ? 7 : c.lead ? 4.5 : 1.7) * dt; c.dir = near(c.dir + clamp(d, -most, most)); want *= Math.max(c.lead ? .25 : .1, Math.cos(Math.min(Math.abs(d), Math.PI / 2))); }
    c.v += (want - c.v) * (1 - Math.exp(-dt * 6)); if (c.v < .02) c.v = 0; c.x += Math.cos(c.dir) * c.v * dt; c.y += Math.sin(c.dir) * c.v * dt; const e = w.half - .5; c.x = clamp(c.x, -e, e); c.y = clamp(c.y, -e, e);
    const on = c.v > .08 || m && m.clip.place === 'water'; c.w = clamp(c.w + (on ? dt : -dt) / .3, 0, 1); c.alt += ((c.low || 0) + (m && m.clip.place === 'water' ? .3 * c.size : 0) - c.alt) * (1 - Math.exp(-dt * 3));
    if (!m) return; const turns = clamp(c.v / stride(c, m), m.clip.place === 'water' ? .7 : 0, 2.6); c.rate = turns * m.clip.seconds; c.clock += c.rate * dt; c.beat += turns * dt; // rounds of the clip, and its own time
  }
  // eating. How a creature goes about it is what it has learned (dine in motor.js), and c.meal is what goes on at the moment: { food: the piece, with left: how much there still is of it, t: seconds, off: how far it has turned its head for it, had: it has swallowed it }
  // how far something round on the ground is from its body, which is a line from head to tail here. CLOSE: food as close as that lies beside it: whoever is blind finds it there, and a button leads its mouth to it (dish in walk.js)
  const CLOSE = .9, gap = (c, { x, y, r = 0 }) => { const h = head(c), C = Math.cos(h), S = Math.sin(h), dx = x - c.x, dy = y - c.y, u = clamp(dx * C + dy * S, -.45 * c.size, .45 * c.size); return Math.hypot(dx - C * u, dy - S * u) - r; };
  const PLAIN = { seconds: 1.4, fx: { grab: .4, gone: .6, stay: 1, r: 0 } }; // for who has learned nothing
  // what it needs to know for that on a map. m: the move, or nothing, body: its body (body.js), drawn k times as large. at: where the food lies then, ahead of its middle and to its left, up: how high its mouth stays above the ground, as a swimmer's does
  function table(m, { center: o, ground }, k, size) { const clip = m ? m.clip : PLAIN, f = clip.fx.at; return { m: m && { clip }, clip, at: f ? [(o[0] - f[0]) * k, (o[1] - f[1]) * k] : [.5 * size, 0], up: f ? Math.max(0, f[2] - ground - clip.fx.r) * k : 0 }; }
  const stand = ([ahead, left], { x, y }, r, h) => { const d = ahead + .7 * r; return [x - Math.cos(h) * d + Math.sin(h) * left, y - Math.sin(h) * d - Math.cos(h) * left]; }; // where it has to be, facing h, so that food of the radius r lies at its mouth
  function turn(c, by, dt) { // a moment of turning on the spot, by so much in the end: its body goes on walking for that. Says how far it has got
    const now = clamp(near(by), -4.5 * dt, 4.5 * dt), m = move(c); c.dir = near(c.dir + now); c.v = 0; if (m) { c.w = Math.min(1, c.w + dt / .3); c.clock += .8 * m.clip.seconds * dt; } return now;
  }
  function chew(c, clip, dt, swallow) { // a moment of a meal. swallow(): the last of it has gone down. Says whether it is over
    const m = c.meal, { fx } = clip, u = Math.min(1, (m.t += dt) / clip.seconds); c.v = 0; c.w = clamp(c.w + dt / .25, 0, 1); c.clock = .999 * u * clip.seconds; c.alt += ((c.low || 0) - c.alt) * (1 - Math.exp(-dt * 3));
    if (!m.had) { m.food.left = fx.eaten ? 1 - fx.eaten.filter(t => u >= t).length / fx.eaten.length : 1 - clamp((u - fx.grab) / (fx.gone - fx.grab), 0, 1); if (u >= fx.gone) { m.had = true; m.food.left = 0; swallow(); } } if (u >= 1) rise(c); return u >= 1;
  }
  function rise(c) { const m = c.meal; if (!m) return; if (!m.had) m.food.left = 1; c.meal = c.act = null; c.w = .3; c.clock = 0; c.dir = near(c.dir + m.off); } // it gets up, maybe before the end. What it has not swallowed stays there

  // ---- carrying food to Mother, by the same rules on every map, whatever grows there. Every gut has room for one piece, and a second stomach for more. The pieces stay whole: they need not be digested, only carried. The fuller the belly, the slower the creature. Near her, Mother takes one piece after another
  // c.bag: the pieces in its belly, each as the four kinds of food it is made of (womb.js). c.sack: how many it holds, c.room: the same after what the level of difficulty makes of it (much), but never less than what is in it already. gap: how far the creature is from her body
  const sack = (kg, mass) => kg ? clamp(Math.round(20 * kg / mass), 2, 6) : 1, full = c => c.bag.length / c.room; // kg: how much its second stomach holds, 0 without one, as it says in motor.js
  function fits(c, much = c.much) { c.much = much; c.room = Math.max(Math.round(c.sack * much), c.bag.length); }
  function pack(c, kg, bag) { Object.assign(c, { sack: sack(kg, c.mass), bag, usual: c.quick, giving: 0 }); fits(c, 1); } // for whoever is led from now on
  const TAKES = 4.3; // so many cells from her body Mother takes food from her creature: about three quarters of the way to where her roots end. A large one gives it from further away
  function haul(c, gap, dt) { // a moment of it. Returns the piece that she takes, if she takes one now
    let took = null; if (c.bag.length && !c.flight && gap < Math.max(TAKES, .7 * c.size + .8)) { if ((c.giving += dt) > .9) { c.giving = 0; took = c.bag.shift(); fits(c); } } else c.giving = 0; c.quick = c.usual * (1 - .22 * full(c)); return took;
  }
  function towards(w, c, goal) { // one of the others flies as far as it can on its way, and rests there
    const d = Math.hypot(goal[0] - c.x, goal[1] - c.y), k = Math.min(1, .95 * far(c) / d), p = reach(w, c, [c.x + (goal[0] - c.x) * k, c.y + (goal[1] - c.y) * k]); return crossing(w, c, p) && p;
  }
  function apart(a, b) { // two on the ground do not walk through each other
    if (a.air !== b.air) return; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01, gap = a.r + b.r - d; if (gap <= 0) return; const k = b.mass / (a.mass + b.mass), ux = dx / d * gap, uy = dy / d * gap; a.x -= ux * k; a.y -= uy * k; b.x += ux * (1 - k); b.y += uy * (1 - k);
  }

  // ---- what they leave behind
  const LIFE = 48; // seconds that a smell lasts
  function trail(w, c, dt) { // a cloud for every step of the way, and one now and then while it stands. In the air nearly nothing is left
    c.left += dt; const moved = c.from ? Math.hypot(c.x - c.from[0], c.y - c.from[1]) : 9; if (!(moved > .55 + .3 * c.size || c.left > 5)) return; c.left = 0; c.from = [c.x, c.y]; const at = c.seed + 4 * wave(.4 * w.t, c.seed + 5), away = 1 + .35 * c.size; let x = c.x + Math.cos(at) * away, y = c.y + Math.sin(at) * away; if (w.full[cell(x, y)]) { x = c.x; y = c.y; } // the air carries it a little to one side, which changes slowly: the trail stays whole, but who stands still is not in the middle of it
    w.puffs.push({ x: x + (w.rnd() - .5) * .5 * c.size, y: y + (w.rnd() - .5) * .5 * c.size, t: w.t, by: c, r: .38 + .16 * c.size, life: LIFE * c.scent.strength * (c.air ? .35 : 1), dx: (w.rnd() - .5) * .05, dy: (w.rnd() - .5) * .05, n: Math.floor(w.rnd() * 1e6) });
  }
  function steps(w, c, dt, quiet) { // two footfalls for each round of the clip, and never more than the eye can follow
    c.hush -= dt; if (c.beat < .5) return; c.beat = Math.min(c.beat - .5, .5); if (c.hush > 0 || quiet || c.w < .5) return; const m = move(c), P = w.me, s = w.senses; c.hush = c.air ? .8 : .42; c.side = -c.side; const x = c.x - Math.sin(c.dir) * .16 * c.size * c.side, y = c.y + Math.cos(c.dir) * .16 * c.size * c.side, dx = x - P.x, dy = y - P.y, d = Math.max(0, Math.hypot(dx, dy) - .5 * P.r), at = Math.atan2(dy, dx), off = near(at - head(P));
    const h = s.ear && m.loud !== undefined && Senses.hear(s.ear, m.loud, d, off); if (h) w.sounds.push({ at: near(at + .4 * h.wide * wave(w.t, c.seed)), wide: h.wide, level: h.level, arcs: h.arcs, t: w.t, life: .45 + .3 * h.level, by: c }); // a little off, but the source is always inside the arc
    const f = s.vibro && !c.air && Senses.feel(s.vibro, m.shake, d, off, w.still); if (!f) return; c.felt = { t: w.t, strength: f.strength }; if (w.wild.filter(o => o !== c && o.felt && w.t - o.felt.t < 1.5 && o.felt.strength > f.strength).length < 2) w.jolts.push({ at: near(at + f.miss * (.75 * wave(w.t + 11, c.seed) + .25 * wave(9 * w.t, c.seed + 2))), wide: f.wide, strength: f.strength, t: w.t, life: .55 + .3 * f.wide, by: c }); // the side it comes in from, never quite right. Only the two that shake it most are felt
  }

  // ---- what is noticed at this moment: sight, the electric sense and touch
  function notice(w, c, dt) {
    const P = w.me, s = w.senses, dx = c.x - P.x, dy = c.y - P.y, d = Math.hypot(dx, dy), off = near(Math.atan2(dy, dx) - head(P)), was = c.sensed.eye, part = s.eye && d < s.eye.reach || s.touch && d < 12 ? shows(w, c) : 1, now = c.sensed = { d, off, part, eye: s.eye && part ? Senses.see(s.eye, c.size * Math.sqrt(part), d, off) : null, electro: s.electro ? Senses.current(s.electro, c.pulse, d, off) : null, touch: s.touch && !c.air && part ? Senses.touch(s.touch, d - 1.15 * (c.r + P.r)) : null };
    if (now.eye) { c.lost = 0; c.last = { x: c.x, y: c.y, px: now.eye.px, strength: now.eye.strength }; } else c.lost = was ? dt : c.lost + dt; // lost: seconds since it was last seen
  }
  // the smell of a cloud, as it is at this moment. null: not noticed
  const smell = (w, p) => { const P = w.me, s = w.senses.chemo, dx = p.x - P.x, dy = p.y - P.y; return s ? Senses.smell(s, p.by.scent, (w.t - p.t) / p.life, Math.hypot(dx, dy), near(Math.atan2(dy, dx) - head(P)), w.t - p.t) : null; };

  function tread(w, all, dt, order) { for (const c of all) walk(w, c, dt, order); for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) apart(all[i], all[j]); for (const c of all) if (!c.flight) solid(w, c); } // they walk, and keep out of each other and of the cubes
  // order: { go: [x, y] } a place to walk to, { way: [x, y] } a direction, or null. With run: true it runs there, if it can. early: before the player comes in
  function step(w, dt, order, early) {
    w.t += dt; w.still += clamp((w.me.air ? 0 : w.me.v < .08 ? 1 : w.me.gait ? .12 : sneaks(w.me) ? .8 : .5) - w.still, -dt / .25, dt / .9); /* how quiet its own feet are: walking halves how far it feels, going quietly takes a fifth of it, running leaves nearly nothing, and after a stop it takes a moment to come back. In the air there is nothing to feel */ const all = early ? w.wild : [w.me, ...w.wild]; tread(w, all, dt, order);
    for (const c of w.wild) { trail(w, c, dt); steps(w, c, dt, early); if (!early) notice(w, c, dt); } w.puffs = w.puffs.filter(p => w.t - p.t < p.life); for (const p of w.puffs) { const x = p.x + p.dx * dt, y = p.y + p.dy * dt; if (!w.full[cell(x, y)]) { p.x = x; p.y = y; } } w.sounds = w.sounds.filter(s => w.t - s.t < s.life); w.jolts = w.jolts.filter(j => w.t - j.t < j.life);
  }
  return { HALF, LIFE, CUBES, springs, sack, pack, fits, full, haul, start, field, being, tread, free, beside, enters, reach, shows, gaits, quiet, sneaks, wings, far, least, crossing, ahead, CLOSE, gap, table, stand, turn, chew, rise, step, head, move, smell, drawn, pace };
})();
if (typeof module !== 'undefined') module.exports = Roam;
