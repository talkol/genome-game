// Mother's rules: what a body costs her to grow, what she gets back for it, and how her store of biomass drains and fills.
// Nothing here knows the page or a picture. Also runs in Node. All amounts are in points of biomass, and biomass is four kinds of food (KINDS): as many points of each as a list of four says.
const Womb = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, node = typeof module !== 'undefined', Gn = node ? require('./genome.js') : Genome, Mo = node ? require('./motor.js') : Motor;
  // what the player can change. key: [name, least, most, step, at first, what follows the number]
  const RULES = {
    embryo: ['A new genome costs', 0, 50, 1, 5, ''],
    growth: ['A body of 1 kg costs', 5, 100, 1, 30, ''],
    power: ['16 times the weight costs', .1, .6, .01, .25, ''],
    pace: ['Growing uses', 5, 100, 5, 20, ' a second'],
    back: ['Taking root returns', 0, 100, 5, 80, '%'],
    prey: ['Prey is worth', 0, 100, 5, 40, '%'],
    bite: ['A piece of food is worth', 1, 20, 1, 5, ''],
    room: ['Her store holds', 100, 2000, 50, 600, '']
  }, KEYS = Object.keys(RULES), START = 200 /* what she has at the beginning, if there is room for it */;
  const plain = () => Object.fromEntries(KEYS.map(k => [k, RULES[k][4]])), rules = r => Object.fromEntries(KEYS.map(k => [k, r && Number.isFinite(r[k]) ? clamp(r[k], RULES[k][1], RULES[k][2]) : RULES[k][4]]));

  // ---- what food is made of: muscle gives protein, fat is fat, bone and shell give minerals, skin and soft tissue give fiber. A body needs as much of each as it is made of (Motor.body), and gives the same to whoever eats it
  const KINDS = ['protein', 'fat', 'minerals', 'fiber'], USUAL = [.4, .1, .3, .2] /* what she starts with, and what is taken for food of which nobody knows the kinds */, sum = L => L.reduce((a, b) => a + b, 0);
  function split(n, mix = USUAL) { const all = sum(mix) || 1, q = mix.map(v => n * v / all), w = q.map(v => Math.floor(v + 1e-9)); q.map((v, i) => [v - w[i], i]).sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, Math.round(n - sum(w)))).forEach(([, i]) => w[i]++); return w; } // n points in whole numbers, shared out like mix
  function fit(L, room) { // what a store of that size keeps. What there is most of makes room, so that she can never be full of one kind and unable to take another
    let level = Infinity, n = L.length; for (const v of [...L].sort((a, b) => a - b)) { if (v > room / n) { level = room / n; break; } room -= v; n--; } return L.map(v => Math.min(v, level));
  }

  // ---- what a body is made of. Special organs add a share of what its size costs, once for each kind and not for each copy: a second eye is cheap, a new sense is not
  const DEAR = { gland: .1, zap: .12, lamp: .05, float: .03, eye: .03, ear: .03, chemo: .02, touch: .02, vibro: .03, electro: .04, store: .02 }, ALIEN = .2, facts = new Map(); // ALIEN: the two glands that only aliens have
  function read(text) {
    if (facts.has(text)) return facts.get(text); const b = Mo.body(text), dev = Gn.develop(Gn.parse(text)), seen = new Map(); for (const o of dev.orgs) { const s = o.type === 'gland' ? o.o.spec.stuff : '', k = o.type + ' ' + s; if (DEAR[o.type] && !seen.has(k)) seen.set(k, /^(psi|kinesis)$/.test(s) ? ALIEN : DEAR[o.type]); }
    const room = e => e.L * sum(e.w) * sum(e.h), part = t => sum(dev.orgs.filter(o => o.type === t).map(o => o.o.vol * room(o.e))) / sum(dev.els.map(room)), wit = dev.orgs.find(o => o.type === 'brain'), f = { mass: b.mass, length: b.length, made: b.made, tissue: .8 * (b.muscle + b.armour) / 100, gut: part('gut'), belly: part('store') /* the shares of its body that can carry food */, diet: Object.fromEntries(['plant', 'flesh', 'sugar'].map(k => [k, Math.max(0, ...dev.orgs.filter(o => o.type === 'gut').map(o => o.o.spec[k] || 0))])) /* how well it digests each */, organs: sum([...seen.values()]) + (wit ? .1 * (wit.o.spec.cortex ?? .2) : 0) }; facts.set(text, f); return f;
  }
  // the price of growing it: size by its weight, then what its muscle and armour and its organs add. The power squeezes the weight: at .25 a body has to be 16 times as heavy to cost twice as much
  function price(f, r) { const s = r.growth * Math.pow(f.mass, r.power), size = Math.max(1, Math.round(s)), tissue = Math.round(s * f.tissue), organs = Math.round(s * f.organs), total = size + tissue + organs; return { size, tissue, organs, total, needs: split(total, f.made) }; } // needs: the same total, by kinds
  const prey = (f, r) => Math.round(price(f, r).total * r.prey / 100), gives = (f, r) => split(prey(f, r), f.made), refund = (paid, r) => Math.round(paid * r.back / 100), holds = (f, r) => sum([f.gut, f.belly].map(v => v ? prey({ mass: f.mass * v, tissue: 0, organs: 0 }, r) : 0)); // prey is worth a part of what it would have cost to grow it. holds: how much food a body can carry, as much as prey of the weight that fits in is worth. Everyone has a gut, and an organ to store food adds to it

  // ---- her store, and the one creature she can have at a time: either it still grows, or it is out on the map
  // store: how much she has of each kind. child: { id, price, paid, needs } while it grows, id: the genome it is grown from, needs: the price by kinds. grown: { id, paid, needs, belly, at } after that, paid: what went into it, belly: the food it carries, by kinds, at: where it is and which way it faces, which is of no interest here
  const blank = () => ({ embryos: 0, forEmbryos: 0, bodies: 0, forBodies: 0, returns: 0, back: 0, hunts: 0, prey: 0, loads: 0, food: 0, lost: 0 });
  function start(kept) { // from what was stored, or anew
    const k = kept || {}, r = rules(k.rules), t = blank(), n = v => Number.isFinite(v) && v >= 0; for (const i in t) if (k.tally && n(k.tally[i])) t[i] = k.tally[i];
    const c = k.child, is = b => !!b && typeof b.id === 'string' && !!b.id && n(b.paid), four = L => Array.isArray(L) && L.length === KINDS.length && L.every(n), needs = (b, all) => four(b.needs) && sum(b.needs) > 0 ? b.needs : split(Math.max(1, Math.round(all))), child = is(c) && n(c.price) ? { id: c.id, price: c.price, paid: Math.min(c.paid, c.price), needs: needs(c, c.price) } : null, old = Array.isArray(k.brood) ? k.brood.filter(is) : [], g = child ? null : is(k.grown) ? k.grown : old.pop(), m = { rules: r, store: fit(four(k.store) ? k.store : USUAL.map(v => v * (n(k.store) ? k.store : START)), r.room), tally: t, child, grown: g ? { id: g.id, paid: g.paid, needs: needs(g, g.paid), belly: four(g.belly) ? g.belly.slice() : [0, 0, 0, 0], at: Array.isArray(g.at) && g.at.length === 3 && g.at.every(Number.isFinite) ? g.at : null } : null };
    if (k.brood && r.back === 50) r.back = RULES.back[4]; for (const b of old) { t.returns++; gain(m, split(refund(b.paid, r)), 'back'); } return m; // an earlier version let several live around her, and gave back half. The latest stays, the others have taken root
  }
  const total = m => sum(m.store), add = (m, L) => fit(m.store.map((v, i) => v + L[i]), m.rules.room);
  function gain(m, L, why) { const n = sum(L), was = total(m); m.store = add(m, L); const into = total(m) - was; m.tally[why] += n; m.tally.lost += n - into; return { gained: into, lost: n - into }; } // what does not fit is lost
  const can = m => total(m) >= m.rules.embryo - 1e-9;
  function breed(m) { if (!can(m)) return false; const n = m.rules.embryo, k = 1 - n / (total(m) || 1); m.store = m.store.map(v => Math.max(0, v * k)); m.tally.embryos++; m.tally.forEmbryos += n; return true; } // pays for one new genome, with a little of everything she has
  const lacks = (L, needs) => KINDS.filter((k, i) => needs[i] > 0 && L[i] <= 0); // the kinds that are needed and that there are none of
  function grow(m, id, needs) { if (m.child || m.grown || lacks(m.store, needs).length) return false; m.child = { id, price: sum(needs), paid: 0, needs }; return true; } // the price is settled here: a rule that changes later counts from the next one on
  function step(m, dt) { // one moment of growing. All four kinds go in together, so when one of them runs out it waits, however much there is of the others. Says how it stands
    const c = m.child; if (!c) return null; const part = c.needs.map(v => v / sum(c.needs)), n = Math.min(m.rules.pace * dt, c.price - c.paid, ...m.store.map((v, i) => part[i] ? v / part[i] : Infinity)), was = total(m); m.store = m.store.map((v, i) => v - n * part[i] < 1e-6 ? 0 : v - n * part[i]); c.paid += n; m.tally.forBodies += was - total(m);
    if (c.price - c.paid < 1e-6) { m.grown = { id: c.id, paid: c.price, needs: c.needs, belly: [0, 0, 0, 0], at: null }; m.child = null; m.tally.bodies++; return 'grown'; } return lacks(m.store, c.needs).length ? 'dry' : 'growing';
  }
  // the end of a life. root: it takes root beside her, or is taken back while it still grows, and she gets a part of what went into it. die: anywhere else its body is lost
  const back = (b, r) => split(refund(b.paid, r), b.needs), both = (a, b) => a.map((v, i) => v + b[i]), yields = m => refund(m.grown.paid, m.rules) + Math.round(sum(m.grown.belly)), after = m => m.grown ? add(m, both(back(m.grown, m.rules), m.grown.belly)) : m.store; // yields: what her creature is worth to her now, with the food in its belly. after: what she would have if it took root
  function root(m) { const b = m.child || m.grown; if (!b) return null; const food = m.grown ? unload(m) : null; m.child = m.grown = null; m.tally.returns++; const g = gain(m, back(b, m.rules), 'back'); if (food) { g.gained += food.gained; g.lost += food.lost; } return g; }
  function die(m) { if (!m.grown) return false; m.grown = null; return true; }
  // food on the way: her creature eats a piece of something, as much of it as still fits, and gives all of it to her when it is back. mix: what the food is made of, by kinds
  const space = (m, f) => Math.max(0, holds(f, m.rules) - sum(m.grown.belly)); // how much still fits into its belly
  function eat(m, f, mix) { const n = Math.min(m.rules.bite, space(m, f)); if (n < .01) return 0; m.grown.belly = both(m.grown.belly, mix.map(v => n * v / sum(mix))); return n; }
  function unload(m) { const L = m.grown && m.grown.belly; if (!L || sum(L) < .01) return null; m.grown.belly = [0, 0, 0, 0]; m.tally.loads++; return gain(m, L, 'food'); }
  function feed(m, f) { m.tally.hunts++; return gain(m, gives(f, m.rules), 'prey'); }
  function change(m, k, v) { m.rules = rules({ ...m.rules, [k]: v }); m.store = fit(m.store, m.rules.room); }

  return { RULES, KEYS, KINDS, START, plain, rules, sum, split, read, price, prey, gives, refund, back, yields, after, lacks, total, holds, start, can, breed, grow, step, root, die, space, eat, unload, feed, change };
})();
if (typeof module !== 'undefined') module.exports = Womb;
