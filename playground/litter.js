// Fewer wasted tries on the easier levels: with high variation, an embryo that brings nothing useful is bred again before anybody sees it. The same parents still give the same traits on every level, and nobody can tell the game which one they hope for.
// How often that happens is redo in the balance file. The balancing suite counts with the same rules (tools/balance/library.js).
const Litter = (() => {
  const node = typeof module !== 'undefined', M = () => node ? require('./motor.js') : Motor, G = () => node ? require('./genome.js') : Genome, S = () => node ? require('./senses.js') : Senses, B = () => node ? require('./biome.js') : Biome; // asked for only when something is bred: the page loads them later
  const MOST = 4; // embryos at most. The last one is taken as it is, because some parents have nothing more to give

  // what a body has to offer, as far as it shows before it has learned anything. spares: the colour that the hunters of this place take no notice of (biome.js), if there is one
  function signs(text, spares) {
    const b = M().body(text), dev = G().develop(G().parse(text)), s = S().read(dev), reach = {}; for (const k in s) reach[k] = s[k].reach;
    return { lungs: b.lungs, gills: b.gills, legs: b.legs, webs: dev.panels.length, mass: b.mass, muscle: b.muscle, stamina: b.stamina, recovery: b.recovery, armour: b.armour, leak: B().leak(dev), spared: B().spared(dev, spares), reach, organs: [...new Set(dev.orgs.map(o => o.type))] };
  }
  // what b can do that a, which it was bred from, can't, or clearly better than a. In words for tests, and none for an embryo that only looks different, unless its new colour hides it here
  function gains(a, b) {
    if (a.lungs && !b.lungs || a.gills && !b.gills && !b.lungs) return []; // it couldn't live where its parent lives
    const more = (k, f) => b[k] >= a[k] * f && b[k] > a[k], out = []; const add = (yes, word) => { if (yes) out.push(word); };
    add(b.lungs && !a.lungs, 'air'); add(b.gills && !a.gills, 'water'); add(b.legs && !a.legs, 'legs'); add(b.spared && !a.spared, 'colour'); add(b.webs && !a.webs, 'membranes'); add(b.armour >= a.armour + 8, 'armour'); add(b.leak <= a.leak * .88, 'skin'); add(more('mass', 1.15), 'size'); add(more('muscle', 1.1), 'muscle'); add(more('stamina', 1.1), 'stamina'); add(more('recovery', 1.1), 'recovery');
    for (const k in b.reach) add(b.reach[k] >= Math.max(1.2 * (a.reach[k] || 0), (a.reach[k] || 0) + 1), k); for (const k of b.organs) add(!a.organs.includes(k) && !out.includes(k), k); return out;
  }
  const useful = (a, b) => gains(a, b).length > 0;

  // draw(): breeds one embryo. base: the genome that it is bred from. redo: how many percent of those with nothing useful are bred again. spares: as in signs. turned(r): one of them was turned down
  function best(draw, base, redo, { spares, turned = () => { }, rnd = Math.random } = {}) {
    let r = draw(); if (!redo) return r; const a = signs(base, spares); for (let n = 1; n < MOST && !useful(a, signs(r.text, spares)) && 100 * rnd() < redo; n++) { turned(r); r = draw(); } return r;
  }
  // the same as odds. idle: how many of all embryos bring nothing useful, from 0 to 1. Returns how many times as often a useful one comes out of it, and one of the others
  function odds(idle, redo) { const q = idle * redo / 100, sum = n => { let s = 0; for (let i = 0; i < n; i++) s += q ** i; return s; }; return [sum(MOST), (1 - redo / 100) * sum(MOST - 1) + q ** (MOST - 1)]; }
  return { signs, gains, useful, best, odds, MOST };
})();
if (typeof module !== 'undefined') module.exports = Litter;
