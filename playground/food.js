// Food that lies on the land: what there is, what it is made of, who can digest it, and where it lies. How a creature eats it is what it has learned (dine in motor.js).
// What it is worth to Mother and how much of it a creature can carry is in womb.js, the shapes are in flora.js. No interface, also runs in Node. Lengths are in cells.
const Food = (() => {
  const TAU = Math.PI * 2, node = typeof module !== 'undefined', Wo = node ? require('./womb.js') : Womb;
  // mix: how much of each of the four kinds of food (Womb.KINDS). gut: what it takes to digest it, one of them is enough. The first three are for who eats plants, the others for who eats flesh, and neither finds all four kinds
  // shape: which one of flora.js, n: how many of them lie together. A creature eats them one after another. size, r, wide: how large one is drawn, its radius, and how far apart they lie. tints: their colours
  const SORTS = {
    fruit: { name: 'fruit', mix: [.05, .05, .1, .8], gut: ['sugar', 'plant'], shape: 'fruit', n: 3, size: .66, r: .18, wide: .36, tints: [[.86, .17, .27], [.92, .36, .2], [.74, .15, .34]] },
    mushrooms: { name: 'mushrooms', mix: [.4, .05, .1, .45], gut: ['plant'], shape: 'edible', n: 3, size: .44, r: .19, wide: .42, tints: [[1, 1, 1], [1, .94, .9], [.94, .92, .9]] },
    nuts: { name: 'nuts', mix: [.2, .6, .05, .15], gut: ['plant', 'sugar'], shape: 'nut', n: 3, size: .72, r: .15, wide: .34, tints: [[1, 1, 1], [1.12, 1.04, .9], [.88, .86, .84]] },
    eggs: { name: 'eggs', mix: [.45, .35, .17, .03], gut: ['flesh'], shape: 'egg', n: 3, size: .66, r: .16, wide: .3, tints: [[.68, .84, .84], [.76, .88, .84], [.62, .8, .84]] },
    bones: { name: 'bones', mix: [.15, .13, .7, .02], gut: ['flesh'], shape: 'bone', n: 3, size: .78, r: .16, wide: .34, tints: [[1, 1, 1], [1.04, 1.02, .98], [.95, .94, .9]] }
  }, KEYS = Object.keys(SORTS), LEAST = .3; // LEAST: how well a gut has to digest something so that it is food
  const eats = (diet, k) => SORTS[k].gut.some(g => diet[g] >= LEAST), rich = k => Wo.KINDS.filter((_, i) => SORTS[k].mix[i] >= .3).sort((a, b) => SORTS[k].mix[Wo.KINDS.indexOf(b)] - SORTS[k].mix[Wo.KINDS.indexOf(a)]); // rich: what there is much of in it

  // ---- where it lies: in small piles outside the reach of Mother's roots. One of every sort is close to there, and two more of each further out. What has been eaten comes back after a while, somewhere else
  const EACH = 3, NEAR = 9.6, FAR = 25, APART = 3.6, BACK = 25; // piles of every sort, how far from her the first ones are and the last ones, how far from each other, and the seconds until there is a new one
  function pile(sort, x, y, rnd) { // its pieces lie around the middle, not in a row
    const s = SORTS[sort], turn = rnd() * TAU, bits = Array.from({ length: s.n }, (_, i) => { const a = turn + i / s.n * TAU + .5 * (rnd() - .5), d = s.wide * (.62 + .2 * rnd()); return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, turn: rnd() * TAU, size: s.size * (.88 + .24 * rnd()), tint: s.tints[Math.floor(rnd() * s.tints.length)], seed: rnd(), left: 1 /* of it, while something eats it */ }; }); return { sort, x, y, bits, age: 0 };
  }
  function scatter(front = 0, rnd = Math.random) { // front: the way the first one lies, where the player sees it
    const f = { piles: [], due: [], rnd }, L = [...KEYS]; for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
    L.forEach((k, i) => { const a = front + i / L.length * TAU + .3 * (rnd() - .5), d = NEAR + 1.2 * rnd(); f.piles.push(pile(k, Math.cos(a) * d, Math.sin(a) * d, rnd)); }); for (let n = 1; n < EACH; n++) for (const k of L) add(f, k); for (const p of f.piles) p.age = 9; return f;
  }
  function add(f, sort, away = null) { // somewhere with room around it, and not right beside the creature
    let best = null, top = -1; for (let i = 0; i < 40 && top < APART; i++) { const a = f.rnd() * TAU, d = Math.sqrt(NEAR * NEAR + (FAR * FAR - NEAR * NEAR) * f.rnd()), x = Math.cos(a) * d, y = Math.sin(a) * d, room = Math.min(...f.piles.map(p => Math.hypot(p.x - x, p.y - y)), away ? Math.hypot(away.x - x, away.y - y) - 5 : 1e9); if (room > top) { top = room; best = [x, y]; } } f.piles.push(pile(sort, ...best, f.rnd));
  }
  function step(f, dt, away) { for (const p of f.piles) p.age += dt; for (const p of f.piles) if (!p.bits.length) f.due.push({ sort: p.sort, left: BACK }); f.piles = f.piles.filter(p => p.bits.length); for (const d of f.due) if ((d.left -= dt) <= 0) add(f, d.sort, away); f.due = f.due.filter(d => d.left > 0); }

  return { SORTS, KEYS, EACH, NEAR, FAR, BACK, eats, rich, scatter, add, step };
})();
if (typeof module !== 'undefined') module.exports = Food;
