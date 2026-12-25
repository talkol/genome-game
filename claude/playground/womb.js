// Mother's rules: what a body costs her to grow, what she gets back for it, and how her store of biomass drains and fills.
// Nothing here knows the page or a picture. Also runs in Node. All amounts are in points of biomass.
const Womb = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, node = typeof module !== 'undefined', Gn = node ? require('./genome.js') : Genome, Mo = node ? require('./motor.js') : Motor;
  // what the player can change. key: [name, least, most, step, at first, what follows the number]
  const RULES = {
    embryo: ['An embryo costs', 0, 50, 1, 5, ''],
    growth: ['A body of 1 kg costs', 5, 100, 1, 30, ''],
    power: ['16 times the weight costs', .1, .6, .01, .25, ''],
    pace: ['Growing uses', 5, 100, 5, 20, ' a second'],
    back: ['Reabsorbing returns', 0, 100, 5, 50, '%'],
    prey: ['Prey is worth', 0, 100, 5, 40, '%'],
    room: ['Her store holds', 100, 2000, 50, 600, '']
  }, KEYS = Object.keys(RULES), START = 200; // START: what she has at the beginning, if there is room for it
  const plain = () => Object.fromEntries(KEYS.map(k => [k, RULES[k][4]])), rules = r => Object.fromEntries(KEYS.map(k => [k, r && Number.isFinite(r[k]) ? clamp(r[k], RULES[k][1], RULES[k][2]) : RULES[k][4]]));

  // ---- what a body is made of. Special organs add a share of what its size costs, once for each kind and not for each copy: a second eye is cheap, a new sense is not
  const DEAR = { gland: .1, zap: .12, lamp: .05, float: .03, eye: .03, ear: .03, chemo: .02, touch: .02, vibro: .03, electro: .04, store: .02 }, ALIEN = .2, facts = new Map(); // ALIEN: the two glands that only aliens have
  function read(text) {
    if (facts.has(text)) return facts.get(text); const b = Mo.body(text), dev = Gn.develop(Gn.parse(text)), seen = new Map(); for (const o of dev.orgs) { const s = o.type === 'gland' ? o.o.spec.stuff : '', k = o.type + ' ' + s; if (DEAR[o.type] && !seen.has(k)) seen.set(k, /^(psi|kinesis)$/.test(s) ? ALIEN : DEAR[o.type]); }
    const wit = dev.orgs.find(o => o.type === 'brain'), f = { mass: b.mass, length: b.length, tissue: .8 * (b.muscle + b.armour) / 100, organs: [...seen.values()].reduce((a, c) => a + c, 0) + (wit ? .1 * (wit.o.spec.cortex ?? .2) : 0) }; facts.set(text, f); return f;
  }
  // the price of growing it: size by its weight, then what its muscle and armour and its organs add. The power squeezes the weight: at .25 a body has to be 16 times as heavy to cost twice as much
  function price(f, r) { const s = r.growth * Math.pow(f.mass, r.power), size = Math.max(1, Math.round(s)), tissue = Math.round(s * f.tissue), organs = Math.round(s * f.organs); return { size, tissue, organs, total: size + tissue + organs }; }
  const prey = (f, r) => Math.round(price(f, r).total * r.prey / 100), refund = (paid, r) => Math.round(paid * r.back / 100); // prey is worth a part of what it would have cost to grow it

  // ---- her store, the one child in her chamber, and the grown ones that live around her
  // child: { stage, price, paid, rec }. It is an 'embryo', then 'growing', then 'grown'. rec: who it is, which is of no interest here. brood: [{ id, paid }], what was put into each
  const blank = () => ({ embryos: 0, forEmbryos: 0, bodies: 0, forBodies: 0, returns: 0, back: 0, hunts: 0, prey: 0, lost: 0 });
  function start(kept) { // from what was stored, or anew
    const k = kept || {}, r = rules(k.rules), t = blank(), n = v => Number.isFinite(v) && v >= 0; for (const i in t) if (k.tally && n(k.tally[i])) t[i] = k.tally[i];
    const c = k.child, whole = c && ['embryo', 'growing', 'grown'].includes(c.stage) && n(c.price) && n(c.paid) && c.rec; return { rules: r, store: clamp(n(k.store) ? k.store : START, 0, r.room), tally: t, child: whole ? { stage: c.stage, price: c.price, paid: Math.min(c.paid, c.price), rec: c.rec } : null, brood: Array.isArray(k.brood) ? k.brood.filter(b => b && typeof b.id === 'string' && n(b.paid)) : [] };
  }
  function gain(m, n, why) { const into = Math.min(n, Math.max(0, m.rules.room - m.store)); m.store += into; m.tally[why] += n; m.tally.lost += n - into; return { gained: into, lost: n - into }; } // what does not fit is lost
  const can = m => (!m.child || m.child.stage === 'embryo') && m.store >= m.rules.embryo; // a new embryo takes the place of the one before
  function conceive(m, rec) { if (!can(m)) return false; const n = m.rules.embryo; m.store -= n; m.tally.embryos++; m.tally.forEmbryos += n; m.child = { stage: 'embryo', price: 0, paid: 0, rec }; return true; }
  function discard(m) { if (!m.child || m.child.stage !== 'embryo') return false; m.child = null; return true; }
  function grow(m, total) { const c = m.child; if (!c || c.stage !== 'embryo') return false; c.stage = 'growing'; c.price = total; c.paid = 0; return true; } // the price is settled here: a rule that changes later counts from the next one on
  function step(m, dt) { // one moment of growing. She puts in as much as she can, and waits when she has nothing left. Says how it stands
    const c = m.child; if (!c || c.stage !== 'growing') return null; const n = Math.min(m.rules.pace * dt, c.price - c.paid, m.store); c.paid += n; m.store -= n; m.tally.forBodies += n; if (m.store < 1e-6) m.store = 0;
    if (c.price - c.paid < 1e-6) { c.paid = c.price; c.stage = 'grown'; m.tally.bodies++; return 'grown'; } return m.store > 0 ? 'growing' : 'dry';
  }
  function keep(m, id) { const c = m.child; if (!c || c.stage !== 'grown') return false; m.brood.push({ id, paid: c.paid }); m.child = null; return true; }
  // taking a body back, finished or not: the one in or beside her chamber, or one of those she kept. She gets a part of what went into it
  function absorb(m, id) {
    let paid; if (id === undefined) { const c = m.child; if (!c || c.stage === 'embryo') return null; paid = c.paid; m.child = null; } else { const i = m.brood.findIndex(b => b.id === id); if (i < 0) return null; paid = m.brood[i].paid; m.brood.splice(i, 1); }
    m.tally.returns++; return gain(m, refund(paid, m.rules), 'back');
  }
  function feed(m, f) { m.tally.hunts++; return gain(m, prey(f, m.rules), 'prey'); }
  function change(m, k, v) { m.rules = rules({ ...m.rules, [k]: v }); m.store = Math.min(m.store, m.rules.room); }

  return { RULES, KEYS, START, plain, rules, read, price, prey, refund, start, can, conceive, discard, grow, step, keep, absorb, feed, change };
})();
if (typeof module !== 'undefined') module.exports = Womb;
