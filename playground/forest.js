// The first biome: the damp, mossy floor of a forest, seen from close by. The worm that Mother grows here for free dries out in the sun.
// This is only its description. What can happen there is decided by the rules of every biome (biome.js), where it is drawn is trek.js. Whatever sets how hard it is comes from the balance file (balance.js): OWN.
// Also runs in Node. Lengths are in cells, x to the right, y away from the camera as it first looks, angles in radians.
const Forest = (() => {
  const node = typeof module !== 'undefined', { TAU, soft } = node ? require('./kit.js') : Kit, Fl = node ? require('./flora.js') : Flora, OWN = (node ? require('./balance.js') : Balance).biomes.forest, far = Math.hypot;
  // half: cells from the middle to the edge of the land where anyone can be. more: the forest goes on that far behind it, only to be looked at, so that the view never meets an end
  // scale: how much larger and quicker everything is drawn than on the Senses map, because everyone here is tiny. most: the largest that anyone is drawn, in cells, for visitors from the library. smell: how many times further a smell carries, for the same reason
  return {
    id: 'forest', name: 'Mossy Forest', note: 'Damp, dim, and home to small things.', wakes: 'The forest wakes up', file: 'forest.json', free: 'worm', seed: 11, half: 27, more: 23, scale: 3.5, most: 4.2, smell: 2.5,
    mother: { x: -5, y: -4, foot: 1.9, circle: OWN.circle, room: 100, store: OWN.store }, // circle: as far as her roots reach, and she sees everything there. room: how much biomass fits into her store, store: how much is in it at the start (womb.js). It is just too little for an offspring of the worm: the two mushrooms inside the circle make it enough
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
    // what can be eaten here. Every biome has foods of its own. name: what the status calls it, gut: what it takes to digest it, one of them is enough, energy and water: what it gives to whoever eats it, mix: what Mother gets from it if she absorbs the creature right after that, by kinds
    // load: it is of no use to a small creature, but Mother can grow bodies with it, so it is carried home (roam.js). As much of each of the four kinds as is in one piece, in points of biomass (womb.js). What it is made of stands in the balance file
    // back: seconds until there is more of it, and home: the same inside Mother's circle, where it is safe, so that living off her garden does not pay. r: its size in cells. shape: which one of flora.js, wide: the size of that one, tint: its colour, falls: it falls from the leaves above. Everything else grows out of the ground
    foods: {
      berry: { ...OWN.foods.berry, name: 'berries', gut: ['sugar', 'plant'], r: .2, shape: 'fruit', wide: .27, tint: [.86, .17, .27], falls: true, mix: [.05, .05, .1, .8], scent: { food: true, meat: false, hue: 48, strength: 1.3 } },
      mushroom: { ...OWN.foods.mushroom, name: 'mushrooms', gut: ['plant'], r: .3, shape: 'edible', wide: .43, tint: [1, 1, 1], scent: { food: true, meat: false, hue: 66, strength: 1.3 } }
    },
    // and where. The first berry is where the worm is born, so eating is learned before anything else, and another one lies just outside the circle, where only its smell can be noticed
    food: [
      { kind: 'berry', x: -5.9, y: -9.4 }, { kind: 'berry', x: 1.6, y: -.6 }, { kind: 'mushroom', x: -11.3, y: -6.4 }, { kind: 'mushroom', x: -2.2, y: 2.6 },
      { kind: 'berry', x: -3.4, y: -14.8 }, { kind: 'berry', x: 9.6, y: -2.6 }, { kind: 'berry', x: -14.2, y: -9.4 }, { kind: 'berry', x: 1, y: 11.2 }, { kind: 'berry', x: 16.4, y: 8.4 }, { kind: 'berry', x: -9.6, y: 18.4 }, { kind: 'berry', x: 17.4, y: -10.4 }, { kind: 'berry', x: 9.4, y: -14.6 }, { kind: 'berry', x: -19.6, y: 1.2 },
      { kind: 'mushroom', x: 3.4, y: -11.8 }, { kind: 'mushroom', x: -8.2, y: 6.4 }, { kind: 'mushroom', x: 10.6, y: 10.8 }, { kind: 'mushroom', x: 13.4, y: 2.2 }, { kind: 'mushroom', x: -20.6, y: 6 }, { kind: 'mushroom', x: 16.8, y: 13.6 }, { kind: 'mushroom', x: -2.2, y: 16.8 }, { kind: 'mushroom', x: -7.6, y: -20 }, { kind: 'mushroom', x: 20.4, y: -5.6 }
    ],
    dry: OWN.dry, slow: OWN.slow, drink: 2.6, // seconds in full sunlight until the worm is dry, in the shade, and seconds to drink its fill
    hunters: OWN.hunters, starve: OWN.starve, young: .4, // seconds until a full creature that keeps moving has starved, and how full it is at first: hungry enough to want the first berry
    // what grows and lies there, beside what stands in the lists above. The tools are those of plant in biome.js. The same every time
    grow({ P, land, T, dice, R, rim, sun, pool, moss, home, free, shade, spread, outer, clearing, clear, tone, green, eats, folk, cushion, mound, rock, fern, open, damp }) {
      const { half, mother: M } = P;
      // It is a forest of moss: mounds and stones under thick cushions, with few ferns among them, and wide, calm ground between. Moss is as green or as yellow as the place
      // the wall around the land, three deep: large mounds and stones, and ferns behind them
      for (let i = 0; i < 72; i++) { const a = (i + .6 * R()) / 72 * TAU, x0 = Math.cos(a), y0 = Math.sin(a); let r = 18; while (r < half + 6 && rim(x0 * r, y0 * r) > -.7 - 1.9 * (i % 3)) r += .3; const x = x0 * r, y = y0 * r; if (i % 3 === 2 && R() < .7) fern(x, y, 1 + .4 * R()); else if (R() < .24) rock(x, y, 1.1 + .7 * R()); else mound(x, y, 1.15 + .75 * R()); }
      const thick = (x, y) => Math.max(...P.thick.map(([a, b, r]) => 1 - far(x - a, y - b) / r));
      spread(40, 3.1, (x, y) => rim(x, y) > 1.6 && pool(x, y) < -1 && free(x, y, 1.6) && clear(x, y, 2) && folk(x, y) > 2.4 && eats(x, y) > 2 && sun(x, y) < .3 ? .05 + 1.3 * Math.max(0, thick(x, y)) : 0, (x, y) => { const k = R(), s = .75 + .45 * R(); if (k < .3) { land.solids.push({ d: (a, b) => far(a - x, b - y) - .2, big: false }); fern(x, y, s); } else { land.solids.push({ d: (a, b) => far(a - x, b - y) - .92 * s, big: false }); mound(x, y, s); } });
      spread(26, 2.4, (x, y) => open(x, y, .3) && clear(x, y, .7) ? damp(x, y) : 0, (x, y) => cushion(x, y, .6 + .4 * R()));
      clearing();
      spread(32, 1.9, (x, y) => open(x, y, .4) && home(x, y) > M.foot + 1.5 ? .12 + .8 * sun(x, y) * (1 - damp(x, y)) + .3 * soft(-1.2, -.4, pool(x, y)) : 0, (x, y) => T('pebbles', x, y, .8 + .6 * R(), { tint: tone([.86, .88, .92], [1.08, 1.04, 1]) }));
      spread(14, 2.4, (x, y) => open(x, y, .5) && clear(x, y, 1.5) ? .5 - .4 * sun(x, y) : 0, (x, y) => { T('small', x, y, .7 + .45 * R(), { tint: green() }); shade(x, y, 1.3, .3); }); spread(9, 2.4, (x, y) => open(x, y, .3) && clear(x, y, 1) ? .15 + .8 * Math.max(0, thick(x, y) + .4) : 0, (x, y) => T('crozier', x, y, .7 + .5 * R(), { tint: green() }));
      spread(6, 3, (x, y) => open(x, y, .5) && clear(x, y, 1.3) ? .5 - .3 * sun(x, y) : 0, (x, y) => { T('broad', x, y, .7 + .4 * R(), { tint: green() }); shade(x, y, 1.1, .35); }); spread(22, 1.2, (x, y) => open(x, y, .2) && clear(x, y, .7) ? damp(x, y) * soft(-.2, .3, thick(x, y)) : 0, (x, y) => T('sorrel', x, y, .7 + .4 * R(), { tint: green() }));
      for (let i = 0; i < 12; i++) { const a = R() * TAU, r = Math.sqrt(R()) * (half - 2), x = Math.cos(a) * r, y = Math.sin(a) * r; if (open(x, y, .4) && clear(x, y, .7)) T('twig', x, y, .7 + .8 * R()); }
      // behind the edge the forest goes on. It has dice of its own, so that it changes nothing in front of it
      dice(P.seed + 40); const dark = (x, y) => 1 - .85 * sun(x, y), mossy = (x, y) => soft(.35, .7, moss(x, y));
      outer(50, 2.7, () => 1, (x, y) => rock(x, y, .7 + 1 * R())); outer(75, 3.4, (x, y) => .2 + .8 * soft(.4, .6, Fl.noise(x * .16 + 70, y * .16)) * dark(x, y), (x, y) => fern(x, y, .85 + .45 * R()));
      outer(230, 2.4, (x, y) => dark(x, y), (x, y) => mound(x, y, .8 + .95 * R())); outer(60, 1.8, mossy, (x, y) => cushion(x, y, .7 + .6 * R()));
      outer(40, 2, dark, (x, y) => { T('small', x, y, .75 + .45 * R(), { tint: green() }); shade(x, y, 1.3, .3); }); outer(16, 2.4, dark, (x, y) => { T('broad', x, y, .7 + .5 * R(), { tint: green() }); shade(x, y, 1.1, .35); }); outer(40, 1.2, mossy, (x, y) => T('sorrel', x, y, .7 + .5 * R(), { tint: green() })); outer(40, 1.9, sun, (x, y) => T('pebbles', x, y, .8 + .6 * R(), { tint: tone([.86, .88, .92], [1.08, 1.04, 1]) }));
    }
  };
})();
if (typeof module !== 'undefined') module.exports = Forest;
