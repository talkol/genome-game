// The rules of a battle: who strikes first, whether an attack lands, what it does, what it costs, and how the computer chooses.
// It works from what the learning engine found out (see motor.js) and draws nothing. Also runs in Node. All chances come from the function handed in as rnd.
const Fight = (() => {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lg = Math.log10;
  const REST = 25, IDLE = 10, REFILL = 20, GLAND = 40; // energy back after every turn, more for a creature that did nothing, gland back after every turn, gland spent by one use
  const lives = b => ({ land: b.lungs || !b.gills, water: true }); // creatures with gills only cannot fight on land
  // what lasts beyond the hit: its name, for how many more turns, health lost at the end of each, and what it does in a few words
  const MARKS = {
    poison: ['Poisoned', 3, 5, 'loses health every turn'], bleeding: ['Bleeding', 3, 4, 'loses health every turn'], burning: ['Burning', 2, 6, 'loses health every turn'],
    held: ['Held', 1, 0, 'cannot dodge'], stuck: ['Stuck', 1, 0, 'cannot dodge'], 'off balance': ['Off balance', 1, 0, 'misses more often'], stunned: ['Stunned', 1, 0, 'cannot attack'], dazzled: ['Dazzled', 1, 0, 'misses far more often']
  };
  const STUFF = { silk: 'Silk', acid: 'Acid', venom: 'Venom', ink: 'Ink', glue: 'Slime', scent: 'Scent' };
  const gland = c => { const f = c.fx; return !f ? null : f.type === 'poison' ? 'Venom' : f.type === 'zap' ? 'Charge' : f.type === 'flash' ? 'Light' : f.type === 'spray' || f.type === 'cloud' ? STUFF[f.stuff] || 'Venom' : null; };
  const joules = d => 1e-4 * (Math.pow(10, d / 11) - 1); // the learning engine's scale from 1 to 100, turned back

  // costs in energy points, of which every creature has 100. The effort is what the engine measured, for each kilogram of body; the scale is squeezed so that both a nip and a full charge matter
  const effort = (m, body) => m.kind === 'attack' ? Math.round(clamp(8 + 13 * lg(1 + m.params.energy / body.mass / 3), 6, 45)) : Math.round(5 + 7 * lg(1 + m.params.stamina) + .2 * m.params.evade + .07 * m.params.block + .05 * (m.params.intimidate || 0) + .06 * (m.params.retaliate || 0));
  // from 0 to 100: how fast it moves for its length and in metres a second, how quickly it can strike, and how well it dodges
  function agility(r, arena) {
    const go = r.moves.filter(m => m.kind === 'move' && (arena === 'water' ? m.params.water : m.params.land || m.params.air)), v = Math.max(.05 * r.body.length, ...go.map(m => m.params.speed)), use = r.moves.filter(m => m.params[arena] || m.params.air && arena === 'land'), quick = Math.min(2, ...use.filter(m => m.kind === 'attack').map(m => m.params.seconds)), dodge = Math.max(0, ...use.map(m => m.params.evade || 0));
    return Math.round(clamp(30 + 17 * lg(v / r.body.length) + 6 * lg(v) + 18 * lg(1 / quick) + .16 * dodge, 3, 99));
  }
  function fighter(r, arena) {
    const b = r.body, fits = m => m.params[arena] || m.params.air && arena === 'land', pack = m => ({ move: m, name: m.name, cost: effort(m, b), gland: gland(m.clip), ...(m.kind === 'attack' ? { force: m.params.impact, type: m.params.type, aim: m.params.accuracy / 100, contact: /hit|poison|squeeze/.test(m.clip.fx.type), mark: m.params.effect, odds: (m.params.effectStrength || 0) / 100 } : { block: Math.min(.9, m.params.block / 100), evade: Math.min(.9, m.params.evade / 100), scare: (m.params.intimidate || 0) / 100, back: m.params.retaliate ? joules(m.params.retaliate) : 0, mark: m.params.effect }) });
    const attacks = r.moves.filter(m => m.kind === 'attack' && fits(m)).map(pack), defences = r.moves.filter(m => m.kind === 'defence' && fits(m)).map(pack), glands = {}; for (const o of [...attacks, ...defences]) if (o.gland) glands[o.gland] = 100;
    return { result: r, mass: b.mass, size: b.length, armour: (b.armour || 0) / 100, agility: agility(r, arena), attacks, defences, health: 100, energy: 100, glands, marks: {}, acted: false, rested: true };
  }
  const start = (a, b, arena) => ({ arena, turn: 1, side: [fighter(a, arena), fighter(b, arena)] });

  // health lost to a blow of so many joules, out of 100. Between equals, 10 J for every kilogram of body costs about a third. How hard a creature hits for its weight counts for less than how much it weighs next to the other
  const share = (J, me, foe, type) => clamp(36 * Math.pow(10, .26 * lg(J / (10 * me.mass)) + .36 * lg(me.mass / foe.mass)) * (1 - foe.armour * (type === 'pierce' ? .25 : type === 'poison' || type === 'shock' || type === 'acid' ? .1 : .5)), 1, 400);
  // the chance to land: the learned accuracy, better against something larger or slower, worse when dazzled or off balance
  const chance = (me, a, foe) => clamp(a.aim * clamp(1 + .07 * Math.log2(foe.size / me.size), .6, 1.12) * (1 + .2 * (me.agility - foe.agility) / 100) * (me.marks.dazzled ? .45 : 1) * (me.marks['off balance'] ? .75 : 1), .05, .97);
  const slowed = f => !!(f.marks.held || f.marks.stuck), usable = (f, o) => o.cost <= f.energy && !(o.gland && f.glands[o.gland] < GLAND) && !(o.move.kind === 'attack' ? f.marks.stunned : o.evade > .3 && slowed(f));
  const why = (f, o) => usable(f, o) ? '' : o.move.kind === 'attack' && f.marks.stunned ? 'Stunned' : o.evade > .3 && slowed(f) ? `${f.marks.held ? 'Held' : 'Stuck'}, cannot dodge` : o.gland && f.glands[o.gland] < GLAND ? `Not enough ${o.gland.toLowerCase()}` : 'Too tired';
  // what to show before the turn is played: the damage if it lands, and how likely that is
  const expect = (st, i, a, d) => { const me = st.side[i], foe = st.side[1 - i]; return { damage: Math.min(foe.health, Math.max(1, Math.round(share(a.force, me, foe, a.type) * (1 - (d ? d.block : 0))))), chance: chance(me, a, foe) * (1 - (d ? d.evade : 0)) }; };

  // each side throws for the first strike: agility and some luck
  function order(st, rnd) { const s = st.side.map(f => (f.marks['off balance'] ? .6 : 1) * f.agility + 40 * rnd()); for (const f of st.side) { f.acted = false; f.rested = true; } st.first = s[0] >= s[1] ? 0 : 1; return st.first; }
  function wound(f, n) { n = Math.min(f.health, n); f.health -= n; return n; }
  function mark(f, k, turns) { f.marks[k] = Math.max(f.marks[k] || 0, turns + (f.acted ? 1 : 0)); } // the end of the turn takes one away, so a creature that has already struck feels it in its next turn
  // one creature plays its attack and the other the defence it has chosen. picks: [{ attack, defence }, { attack, defence }]
  function act(st, i, picks, rnd) {
    const me = st.side[i], foe = st.side[1 - i], a = picks[i].attack, out = { by: i, attack: null, defence: null, chance: 0, landed: false, end: 'rest', damage: 0, back: 0, marks: [] }; me.acted = true; if (!a) return out;
    if (me.marks.stunned) return { ...out, end: 'stunned' }; me.rested = false; me.energy = Math.max(0, me.energy - a.cost); if (a.gland) me.glands[a.gland] -= GLAND; out.attack = a;
    let d = picks[1 - i].defence; if (d && d.evade > .3 && slowed(foe)) { out.caught = true; d = null; } if (d) { foe.rested = false; foe.energy = Math.max(0, foe.energy - d.cost); if (d.gland) foe.glands[d.gland] -= GLAND; out.defence = d; }
    const p = chance(me, a, foe), r = rnd(), scared = !!d && rnd() < d.scare * clamp(1 + .25 * Math.log2(foe.size / me.size), .15, 1.2); out.chance = p * (1 - (d ? d.evade : 0)); out.landed = r < out.chance; out.end = out.landed ? 'hit' : r < p ? 'evaded' : 'missed'; if (scared) out.scared = true; // something that looks big only impresses those who are not much bigger
    const put = (f, who, k) => { mark(f, k, MARKS[k][1]); out.marks.push([who, k]); };
    if (out.landed) {
      const full = share(a.force, me, foe, a.type) * (.85 + .3 * rnd()) * (scared ? .45 : 1), got = full * (1 - (d ? d.block : 0)); out.damage = wound(foe, Math.max(1, Math.round(got))); out.blocked = d && d.block >= .1 ? Math.round(d.block * 100) : 0;
      if (a.mark && foe.health > 0 && rnd() < a.odds * (1 - .8 * (d ? d.block : 0))) put(foe, 1 - i, a.mark);
      if (d && d.back && a.contact) { out.back = wound(me, Math.max(1, Math.round(share(d.back, foe, me, 'poison') * (.85 + .3 * rnd())))); if (d.mark && me.health > 0 && rnd() < .6) put(me, i, d.mark); }
    }
    if (d && d.mark === 'dazzled' && me.health > 0) put(me, i, 'dazzled'); return out;
  }
  // the end of a turn: poison and wounds do their work, then what was held back wears off
  function finish(st) { const out = []; st.side.forEach((f, i) => { for (const k of Object.keys(f.marks)) { if (MARKS[k][2] && f.health > 0) out.push([i, k, wound(f, MARKS[k][2])]); if (--f.marks[k] <= 0) delete f.marks[k]; } }); st.turn++; return out; }
  const over = st => { const d = st.side.map(f => f.health <= 0); return d[0] || d[1] ? { winner: d[0] && d[1] ? -1 : d[0] ? 1 : 0 } : null; };
  // the pause between turns
  function recover(st) { for (const f of st.side) { f.energy = Math.min(100, f.energy + REST + (f.rested ? IDLE : 0)); for (const k in f.glands) f.glands[k] = Math.min(100, f.glands[k] + REFILL); } }

  // ---- the computer: weighs what each pair of moves should bring against what it costs, with some whim. It does not know what the other side has chosen
  function choose(st, i, rnd) {
    const me = st.side[i], foe = st.side[1 - i], A = [null, ...me.attacks.filter(o => usable(me, o))], D = [null, ...me.defences.filter(o => usable(me, o))], gain = a => { if (!a) return 0; const e = expect(st, i, a); return e.chance * (e.damage + (e.damage >= foe.health ? 30 : 0) + (a.mark && !foe.marks[a.mark] ? 9 * a.odds : 0)); };
    const danger = foe.attacks.filter(o => usable(foe, o)).map(o => { const e = expect(st, 1 - i, o); return [e.chance * (e.damage + (e.damage >= me.health ? 30 : 0)), o.contact]; }).sort((x, y) => y[0] - x[0]).slice(0, 2), T = danger.length ? danger.reduce((s, x) => s + x[0], 0) / danger.length : 0, spare = d => d ? T * (1 - (1 - d.evade) * (1 - d.block) * (1 - .5 * d.scare)) + (d.back && danger.some(x => x[1]) ? .5 * Math.min(foe.health, share(d.back, me, foe, 'poison')) : 0) : 0;
    let best = null, top = -1e9; for (const a of A) for (const d of D) { const cost = (a ? a.cost : 0) + (d ? d.cost : 0); if (cost > me.energy || a && d && a.gland && a.gland === d.gland && me.glands[a.gland] < 2 * GLAND) continue; const v = (gain(a) + spare(d)) * (.75 + .5 * rnd()) - cost * (.12 + .28 * (1 - me.energy / 100)); if (v > top) { top = v; best = { attack: a, defence: d }; } } return best;
  }
  return { start, order, act, finish, over, recover, choose, expect, chance, usable, why, lives, MARKS, GLAND };
})();
if (typeof module !== 'undefined') module.exports = Fight;
