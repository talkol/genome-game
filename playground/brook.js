// The second biome: a brook at the edge of the forest, bright, with pale stones in fast water. Nobody swims here. The way through is to leap from stone to stone.
// This is only its description, like that of the forest (forest.js). What is new in it: land that lies in water (banks, steps and the log that is a bridge), a place where Mother can be planted (plant), and a library that the player brings along (brings).
// Also runs in Node. Lengths are in cells, x to the right, y away from the camera as it first looks, angles in radians. The water runs from left to right.
const Brook = (() => {
  const node = typeof module !== 'undefined', { TAU, soft, hex } = node ? require('./kit.js') : Kit, Fl = node ? require('./flora.js') : Flora, OWN = (node ? require('./balance.js') : Balance).biomes.brook, far = Math.hypot;
  const M = { x: 0, y: -3.5 }, HERON = [-20.6, 2.4];
  return {
    id: 'brook', name: 'Pebble Brook', note: 'Bright water, and stones to leap on.', wakes: 'The brook wakes up', file: 'brook.json', free: 'worm', seed: 23, half: 27, more: 23, scale: 3.5, most: 4.2, smell: 2.5, bright: true, stream: 1.5 /* cells a second that the water runs */,
    look: { bgA: hex('#9fb0a4'), bgB: hex('#9fb0a4'), shTint: hex('#75868c') }, air: { sun: [1.27, 1.22, 1.04], shade: [.93, 1.0, .98], mist: [.60, .69, .67] },
    leaps: 12, // cells for each metre that a creature can leap: 25 cm are 3 cells. In a biome without this nobody leaps over anything
    mother: { ...M, foot: 1.9, circle: OWN.circle, room: 100, store: OWN.store }, plant: OWN.plant, // plant: she doesn't stand here yet, and this is how much biomass a creature has to bring to become her (womb.js). store: what the new Mother has then
    // what the player brings along: creatures of another biome, and two of their own that were bred there. Each of these: from whom, and its place in the family (breeding.js). leads: the one that arrives, at: where, and which way it looks, bag: with how many pieces of which food
    brings: { biome: 'forest', who: ['worm', 'caterpillar', 'snail'], bred: { 'worm-a1': { line: 'worm', base: 'worm', donor: 'caterpillar', gen: 1, tag: 'A1' }, 'worm-b1': { line: 'worm', base: 'worm-a1', donor: 'caterpillar', gen: 2, tag: 'B1' } }, leads: 'worm-b1', at: [2.1, -6.9, 2.2], bag: ['nut', 3] },
    spares: { hue: 208, wide: 30 }, // the colour of the flowers, in degrees. The heron takes no notice of whoever is mostly like that
    edge: [25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25, 25],
    banks: [
      [[0, -3.5, 8.6], [-5, -2.3, 6.2], [5.5, -4.3, 6.2], [-9, -1.5, 3.2], [9.5, -5, 3.4]], // the island in the middle, with Mother's place
      [[-20.5, 1.6, 4], [-21.8, -2, 3.2], [-19.6, 4.9, 2.8]], // the shoal with the flowers and the heron
      [[19.6, 3.6, 2.5], [21.4, 5.2, 1.9]], // the gravel at the foot of the log
      [[-48, -49, 30], [-24, -49.5, 30], [0, -50, 31], [24, -49.5, 30.5], [48, -49, 30]], // the side of the forest
      [[-48, 48, 30], [-24, 48.8, 30.6], [0, 48.8, 31], [24, 48, 31], [48, 48, 30]] // the far side
    ],
    steps: [[-2.6, -15.7, 1.3], [5, -16, 1.5], [-8.6, 8.1, 1.5], [-14.2, 10.2, 1.6], [-3.2, 9.7, 1.4], [17, -3, 1.5]],
    logs: [{ x: 17, y: 12.3, long: 16, r: 1.15, turn: 1.893, lift: -.25, bridge: true }], // lift: how much deeper it lies than on dry land
    pools: [], roots: [], stones: [[-9.6, 1.4, .6], [10.8, -2.4, .7], [8.6, -9.2, .55], [-13, -22, 1.1], [12, -22.5, .9], [-7, 22.4, 1], [9, 22.8, 1.2], [21, 21, .8]],
    suns: [[[-20, 2, 7], [-13, 8, 6], [-4, 11, 5.5]], [[-11, -2, 3.4]], [[17, 0, 6], [20, 6, 5], [15, 13, 5]], [[10.5, -5, 2.8]], [[-8, 21, 5], [2, 20, 5]], [[14, 21, 4]], [[-12, -15, 3.4]], [[9, -15, 3]]],
    flowers: [[...HERON, 3.6], [-22, -2, 2.6], [-20, 5, 2.4], [-11.4, -1.2, 1.7], [-12, 19.4, 2.6], [-19, 19.3, 2.6]], // where they stand close. Those at the end of the island can be seen from Mother's place, and none are inside it
    folk: [
      { who: 'grub', x: -10.6, y: -.6, roam: 1.2 }, { who: 'grub', x: -18.4, y: 2.6, roam: 2 }, { who: 'grub', x: -21.6, y: -2.2, roam: 1.6 },
      { who: 'grasshopper', x: -8.6, y: 8.1, roam: .5, round: [[-8.6, 8.1], [-14.2, 10.2], [-3.2, 9.7], [-5.5, 2.6]] }, { who: 'grasshopper', x: -14.2, y: 10.2, roam: .5, round: [[-14.2, 10.2], [-8.6, 8.1], [-19.6, 5.6]] }, { who: 'grasshopper', x: -10, y: 21, roam: 2, round: [[-10, 21], [-15, 21.4], [-4, 21]] },
      { who: 'crayfish', x: 19.6, y: 4.4, look: -2.2 }, { who: 'crayfish', x: 9, y: 21.4, look: -1.4 },
      { who: 'heron', x: HERON[0], y: HERON[1], look: -.35, large: 6.2 }
    ],
    // what can be eaten here. What each word means stands in the list of the forest
    foods: {
      cloudberry: { ...OWN.foods.cloudberry, name: 'cloudberries', gut: ['sugar', 'plant'], r: .22, shape: 'cloudberry', wide: .3, tint: [1, 1, 1], mix: [.05, .05, .1, .8], scent: { food: true, meat: false, hue: 40, strength: 1.3 } },
      nut: { ...OWN.foods.nut, name: 'nuts', gut: ['plant'], r: .26, shape: 'nut', wide: .3, tint: [1, 1, 1], falls: true, scent: { food: true, meat: false, hue: 60, strength: 1.3 } }
    },
    food: [
      { kind: 'cloudberry', x: 5.2, y: -.6 }, { kind: 'cloudberry', x: -4.6, y: -8.4 }, { kind: 'nut', x: -4.4, y: .6 }, { kind: 'nut', x: 6, y: -6.6 },
      { kind: 'cloudberry', x: 11.2, y: -5.8 }, { kind: 'nut', x: -8.4, y: -4.4 }, { kind: 'cloudberry', x: -19.4, y: -1.2 }, { kind: 'nut', x: -22.4, y: 4.6 }, { kind: 'nut', x: 21.4, y: 5.4 }, { kind: 'cloudberry', x: 17.2, y: -3.2 },
      { kind: 'nut', x: -8, y: -21.4 }, { kind: 'nut', x: 3, y: -22 }, { kind: 'nut', x: 14.4, y: -20.2 }, { kind: 'cloudberry', x: -2, y: -20.6 }, { kind: 'cloudberry', x: 9.4, y: -20.8 },
      { kind: 'nut', x: -13.6, y: 20.6 }, { kind: 'nut', x: -5.4, y: 21.2 }, { kind: 'nut', x: 4, y: 22 }, { kind: 'nut', x: 12.4, y: 21 }, { kind: 'cloudberry', x: -9, y: 20.4 }, { kind: 'cloudberry', x: 0, y: 20.6 }, { kind: 'cloudberry', x: 15, y: 18.6 }
    ],
    dry: OWN.dry, slow: OWN.slow, drink: 2.6, hunters: OWN.hunters, starve: OWN.starve, young: .6,
    // what grows and lies there. The tools are those of plant in biome.js
    grow({ P, land, T, dice, R, rim, sun, pool, moss, home, free, shade, spread, outer, clearing, clear, tone, eats, folk, cushion, mound, rock, fern, open }) {
      const { half, steps, flowers } = P, PALE = () => tone([.60, .62, .62], [.48, .52, .56]), bloom = (x, y) => Math.max(...flowers.map(([a, b, r]) => 1 - far(x - a, y - b) / r)), dry = (x, y) => -pool(x, y);
      for (const [x, y, r] of steps) { T('slab', x, y, r, { tint: PALE() }); shade(x, y, r + .7, .35); }
      const posy = (x, y, s) => { T('posy', x, y, s, { tint: tone([.94, .97, 1], [1.04, 1.02, 1]) }); shade(x, y, .9 * s, .3); }, boulder = (x, y, s) => { T('boulder', x, y, s, { tint: PALE() }); shade(x, y, s + .5, .4); };
      spread(46, 1.05, (x, y) => dry(x, y) > .1 && clear(x, y, .5) && folk(x, y) > (far(x - HERON[0], y - HERON[1]) < 3 ? .8 : .5) && eats(x, y) > .8 ? 2 * Math.max(0, bloom(x, y)) : 0, (x, y) => posy(x, y, .75 + .45 * R()));
      // stones in the water that are too small to stand on, along the shores and around the large ones
      spread(34, 1.5, (x, y) => { const w = pool(x, y); return w > .5 && w < 2 && steps.every(([a, b, r]) => far(x - a, y - b) > r + .8) && !P.logs.some(l => far(l.x - x, l.y - y) < 4) ? .8 : 0; }, (x, y) => T('boulder', x, y, .3 + .4 * R(), { z: -.1, tint: PALE() }));
      clearing();
      // the side of the forest is mossy, and the far side is gravel with pale boulders
      const south = y => y < 0, wall = (n, r0) => { for (let i = 0; i < n; i++) { const a = (i + .6 * R()) / n * TAU, x0 = Math.cos(a), y0 = Math.sin(a); let r = 18; while (r < half + 6 && rim(x0 * r, y0 * r) > r0 - 1.7 * (i % 2)) r += .3; const x = x0 * r, y = y0 * r; if (dry(x, y) < 1.2) continue; if (!south(y)) boulder(x, y, .9 + .8 * R()); else if (i % 7 === 3) fern(x, y, .8 + .3 * R()); else mound(x, y, 1.05 + .7 * R()); } }; wall(80, -.9);
      spread(16, 2.6, (x, y) => dry(x, y) > 1.3 && south(y) && open(x, y, .5) && clear(x, y, 1) && folk(x, y) > 1.5 ? .7 * moss(x, y) + .1 : 0, (x, y) => cushion(x, y, .7 + .5 * R()));
      spread(12, 2.4, (x, y) => dry(x, y) > .6 && !south(y) && open(x, y, .6) && clear(x, y, 1) && folk(x, y) > 1.8 && bloom(x, y) < 0 ? .5 : 0, (x, y) => { const s = .4 + .5 * R(); if (s > .6) land.solids.push({ d: (a, b) => far(a - x, b - y) - .8 * s, big: false }); boulder(x, y, s); });
      spread(40, 1.4, (x, y) => dry(x, y) > .1 && open(x, y, .3) && clear(x, y, .4) ? .9 * soft(3, .4, dry(x, y)) : 0, (x, y) => T('pebbles', x, y, .8 + .6 * R(), { tint: PALE() }));
      // behind the edge
      dice(P.seed + 40); outer(60, 2.6, (x, y) => dry(x, y) > 1 ? 1 : 0, (x, y) => south(y) ? mound(x, y, 1 + .9 * R()) : boulder(x, y, .8 + R())); outer(9, 5, (x, y) => dry(x, y) > 1.4 && south(y) ? 1 : 0, (x, y) => fern(x, y, .9 + .3 * R())); outer(60, 1.8, (x, y) => dry(x, y) > .5 ? 1 : 0, (x, y) => south(y) ? cushion(x, y, .7 + .6 * R()) : T('pebbles', x, y, .9 + .6 * R(), { tint: PALE() }));
      for (let i = 0; i < 26; i++) { const a = R() * TAU, r = half + (half - 5) * R(), x = Math.cos(a) * r, y = Math.sin(a) * r, w = pool(x, y); if (w > .8) boulder(x, y, .5 + 1.1 * R()); }
    }
  };
})();
if (typeof module !== 'undefined') module.exports = Brook;
