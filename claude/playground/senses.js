// What a creature notices of the others. Reads the sense organs of a genome and says, for something at a distance: is it noticed, how strongly, and how exactly.
// These are the rules only, without a map and without an interface. They also run in Node. The map is in roam.js and the drawing in prowl.js.
// Every sense organ has the same three values in its genome. range: how far it works. acuity: how exact it is. field: how much of the circle around the head it covers.
// Distances are in cells of the map. Angles are in radians, seen from above, with 0 where the head points.
const Senses = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2, near = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
  const KINDS = ['eye', 'ear', 'chemo', 'vibro', 'electro', 'touch'], NAME = { eye: 'Sight', ear: 'Hearing', chemo: 'Smell', vibro: 'Vibration', electro: 'Electric sense', touch: 'Touch' };
  // how far a range reaches. Electric fields fade quickly, and touch begins at the skin
  const cells = (kind, range) => kind === 'touch' ? .4 + 3 * range : (2 + 38 * Math.pow(range, 1.5)) * (kind === 'electro' ? .4 : 1);
  const BEHIND = .4; // outside its field a sense still works, but only this far. The eyes see nothing there

  // ---- the organs of a body. dev: what Genome.develop returned. Of several organs of one kind the best counts, value by value; eyes are kept apart, because each pair looks its own way
  function read(dev) {
    const out = {}; let n = 0; for (const { o, e, side, type } of dev.orgs) {
      if (!KINDS.includes(type)) continue; const { acuity = .5, range = .5, field = .5 } = o.spec, k = out[type] ||= { kind: type, n: 0, acuity: 0, range: 0, field: 0, reach: 0 }; k.n++; k.acuity = Math.max(k.acuity, acuity); k.range = Math.max(k.range, range); k.field = Math.max(k.field, field); k.reach = cells(type, k.range); n++;
      if (type !== 'eye') continue; const X = e.F, paired = side !== 'mid' || e.ch.side !== 'mid' && e.ch.host, flat = Math.hypot(X[0], X[1]), axis = flat < .5 ? 0 : near(Math.atan2(X[1], X[0]) - Math.PI), at = !paired ? axis : e.ch.host && Math.abs(axis) > 2.1 ? Math.PI : 0; // two eyes share their field, with the middle of it straight ahead. Two on arms that point back look behind. A single eye looks where it points, or ahead if it sits on top
      const cones = k.cones ||= [], same = cones.find(c => Math.abs(near(c.at - at)) < .1 && c.acuity === acuity && c.range === range && c.field === field); if (!same) cones.push({ at, wide: field * TAU, acuity, range, field, reach: cells('eye', range) });
    }
    return out;
  }
  const within = (s, off) => Math.abs(near(off)) <= s.field * Math.PI + 1e-6;
  const far = (s, off) => s.reach * (within(s, off) ? 1 : BEHIND);

  // ---- sight. What an eye makes of a body depends on how large the body looks from there, and on the acuity: px is how many points across it can tell apart.
  // Few points are a blur, more are a shape, and with enough of them it is the creature itself
  const CLEAR = 34, SHAPE = 9;
  function see(s, size, d, off) {
    let best = null; for (const c of s.cones) { if (Math.abs(near(off - c.at)) > c.wide / 2 + 1e-6 || d > c.reach) continue; const px = (16 + 250 * Math.pow(c.acuity, 1.5)) * size / Math.max(d, .5 * size, .3), k = 1 - soft(.8, 1, d / c.reach); if (px < 1.2) continue; if (!best || px * k > best.px * best.strength) best = { px, strength: k, clear: px >= CLEAR && k > .5, shape: px >= SHAPE }; }
    return best;
  }

  // ---- hearing. loud: 0 to 100, see trace() in motor.js. Every 25 points double the distance. An ear knows the side a sound comes from, not how far away it began.
  // level: how loud it is where the listener stands, 0 just heard to 1 deafening. arcs: the same in steps, 1 to 3. wide: the angle within which it must be, narrow when near and wide when far or when the ear is poor
  const carry = (v, mid) => Math.pow(2, (v - mid) / 25);
  function hear(s, loud, d, off) {
    const R = far(s, off) * carry(loud, 60); if (d > R) return null; const over = Math.log2(R / Math.max(d, .5)), level = clamp(over / 3.6, 0, 1); return { level, arcs: over < 1.2 ? 1 : over < 2.4 ? 2 : 3, wide: Math.min(2.6, (.55 + 1.15 * Math.pow(clamp(d / 20, 0, 1), .7)) * lerp(1.6, .75, s.acuity) + .35 * (1 - level)) };
  }
  // ---- vibration. shake: 0 to 100. wide: how far around it the ground jumps, which tells the weight
  function feel(s, shake, d, off = 0) {
    if (!(shake > 0)) return null; const R = far(s, off) * carry(shake, 70); if (d > R) return null; const vague = 1 - s.acuity; return { strength: 1 - Math.pow(d / R, 1.4), miss: .1 + d * .3 * vague, wide: .9 + 5.2 * Math.pow(shake / 100, 2) };
  }

  // ---- smell. Whoever eats flesh smells warm, from purple over red to orange. Whoever eats plants smells cool, from green to blue. shade, 0 to 1, tells the kinds within a group apart.
  // A good nose tells all of them apart, a poor one only the two groups
  function scent(dev, shade = .5) {
    let flesh = 0, plant = 0, gland = 0; for (const { o, type } of dev.orgs) { if (type === 'gut') { flesh = Math.max(flesh, o.spec.flesh || 0); plant = Math.max(plant, o.spec.plant || 0, o.spec.sugar || 0); } if (type === 'gland' && o.spec.stuff === 'scent') gland = Math.max(gland, o.spec.potency ?? .5); }
    const meat = flesh >= plant; return { meat, hue: meat ? (318 + 88 * shade) % 360 : 92 + 160 * shade, strength: .75 + .6 * gland };
  }
  function smell(s, sc, age, d, off) { // age: 0 fresh, 1 gone
    if (age >= 1) return null; const R = far(s, off) * sc.strength * Math.pow(1 - age, .6); if (d > R) return null; return { strength: Math.min(1, sc.strength * (1 - age) * 1.15) * (1 - Math.pow(d / R, 2)) };
  }
  function tint(s, sc) { const k = soft(.45, .85, s.acuity), mid = sc.meat ? 2 : 172; return [(mid + near((sc.hue - mid) / 360 * TAU) / TAU * 360 * lerp(.15, 1, k) + 360) % 360, lerp(26, 62, k)]; } // hue and how much colour, as this nose tells it

  // ---- the electric sense feels nerves and muscles, also of something that stands still. It gives the exact place and nothing else. A body with electric organs is felt from much further
  const pulse = (mass, zap) => clamp(.8 + .11 * Math.log10(mass), .4, 1.3) + (zap ? .8 : 0);
  function current(s, strength, d, off) { const R = far(s, off) * strength; return d > R ? null : { strength: 1 - Math.pow(d / R, 1.6) }; }
  // ---- touch: gap is the space between the two skins
  const touch = (s, gap) => gap > s.reach ? null : { strength: clamp(1.25 - Math.max(0, gap) / s.reach, .3, 1) };

  // ---- in words, for the panel
  const deg = f => f >= .97 ? 'all round' : `${Math.round(f * 36) * 10}° around ahead`, exact = a => a >= .85 ? 'very sharp' : a >= .65 ? 'sharp' : a >= .4 ? 'fair' : 'poor';
  const say = s => { const r = s.reach < 10 ? +s.reach.toFixed(1) : Math.round(s.reach); if (s.kind === 'touch') return `${exact(s.acuity)}, ${r} cells beyond its skin`; if (s.kind !== 'eye') return `${exact(s.acuity)}, ${r} cells${s.field >= .97 ? ' all round' : ' ahead'}`; const c = s.cones.reduce((a, b) => b.wide > a.wide ? b : a); return `${exact(s.acuity)}, ${r} cells, ${deg(c.field)}`; };
  // what the player sees of each sense
  const CUE = {
    eye: 'A blur far away, a dark shape closer up, and the creature itself when it is near. Where one was last seen a shadow stays for a moment. A cube hides whoever is behind it.',
    ear: 'Every step is a pulse on the side it comes from. More and stronger arcs are louder. A wide arc is far away or hard to place.',
    chemo: 'A cloud along the way a creature has walked. Narrow and dense is fresh, wide and thin is old. Warm colours eat flesh, cool colours eat plants.',
    vibro: 'A broken ring runs out over the ground from every step, and grit hops as it passes. The wider the ring, the heavier the creature. Fliers and those that stand still are not felt.',
    electro: 'A spark on the exact place of a living body, even if it stands still. It does not tell what it is.',
    touch: 'A glow on the side of the body where something touches it.'
  };
  return { KINDS, NAME, CUE, CLEAR, SHAPE, BEHIND, read, cells, within, far, see, hear, feel, scent, smell, tint, pulse, current, touch, say, near };
})();
if (typeof module !== 'undefined') module.exports = Senses;
