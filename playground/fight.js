// The rules of a battle: who strikes first, whether an attack lands, what it does, what it costs, and how the computer chooses.
// It works from what the learning engine found out (see motor.js) and draws nothing. Also runs in Node. All chances come from the function handed in as rnd.
const Fight = (() => {
  const { clamp } = typeof module !== 'undefined' ? require('./kit.js') : Kit, lg = Math.log10;
  // Points grow with the body: one of 1 kg has 150 health, and one 16 times as heavy has twice that. Everything below is worked out in hundredths of what is normal for a body of that size, and turned into points at the end
  const size = b => 1.5 * Math.pow(b.mass, .25), full = b => ({ health: Math.round(100 * size(b)), energy: Math.round(100 * size(b) * (b.stamina || 1)) });
  const REST = 34, IDLE = 10, REFILL = 20, GLAND = 40, SILK = 100; // energy back after every turn, more for a creature that did nothing, gland back after every turn, gland spent by one use, and by a snare: it takes all the silk there is, so nobody is tied up for good
  const lives = b => ({ land: b.lungs || !b.gills, water: true }); // creatures with gills only cannot fight on land
  // what lasts beyond the hit: its name, for how many more turns, health lost at the end of each, and what it does in a few words
  const MARKS = {
    poison: ['Poisoned', 3, 5, 'loses health every turn'], bleeding: ['Bleeding', 3, 4, 'loses health every turn'], burning: ['Burning', 2, 10, 'loses health every turn'],
    held: ['Held', 1, 0, 'cannot dodge'], stuck: ['Stuck', 2, 0, 'cannot dodge, misses more often'], 'off balance': ['Off balance', 1, 0, 'misses more often'], reeling: ['Reeling', 3, 0, 'sick from the smell, misses more often'], stunned: ['Stunned', 1, 0, 'cannot attack'], tied: ['Tied up', 3, 0, 'wrapped in silk, cannot attack or dodge'], confused: ['Confused', 3, 0, 'may strike itself instead of the other'], winded: ['Winded', 2, 0, 'gets back less energy'], dazzled: ['Dazzled', 1, 0, 'misses far more often'], blinded: ['Blinded', 1, 0, 'cannot see for ink, misses far more often']
  };
  const STUFF = { silk: 'Silk', acid: 'Acid', venom: 'Venom', ink: 'Ink', glue: 'Slime', scent: 'Scent' }, KEPT = { poison: 'Venom', zap: 'Charge', flash: 'Light', psi: 'Psi', lift: 'Force', field: 'Force' };
  const gland = c => { const f = c.fx; return !f ? null : f.type === 'spray' || f.type === 'cloud' ? STUFF[f.stuff] || 'Venom' : KEPT[f.type] || null; };
  // What a gland makes always takes hold when it gets through, and the more potent it is the more it does. Of venom and acid: the health it costs every turn on top of the figure above. Of slime and scent: how much of its aim the other loses. Of a blast at the mind: how often the other strikes itself. Of being thrown about: how much of its next rest is lost.
  // Venom from a small creature is thinner in a large one, but far less so than a blow is weaker. A second dose while the first still works makes it up to twice as strong
  const DOSE = { poison: 9, burning: 12, stuck: .95, reeling: .85, confused: .42, winded: 1 }, thin = (me, foe) => clamp(Math.pow(me.mass / foe.mass, .12), .4, 1.2), seep = (o, me, foe) => { const full = MARKS[o.mark][2], n = full ? (full + DOSE[o.mark] * o.potency) * thin(me, foe) : DOSE[o.mark] * o.potency, had = foe.marks[o.mark] ? foe.dosed[o.mark] : 0; return full ? Math.min(2 * Math.max(n, had), n + .5 * had) : Math.max(n, had); };
  const joules = d => 1e-4 * (Math.pow(10, d / 11) - 1); // the learning engine's scale from 1 to 100, turned back

  // costs, in hundredths of the energy of an average body of that size. The effort of an attack is what the engine measured, for each kilogram of body; the scale is squeezed so that both a nip and a full charge matter.
  // A defence is dear, and costs more the more it keeps off: with attacks to pay for as well, there is only enough for one every two or three turns
  const keeps = p => 1 - (1 - p.block / 100) * (1 - p.evade / 100) * (1 - .6 * (p.intimidate || 0) / 100);
  const effort = (m, body) => m.kind === 'attack' ? Math.round(clamp(8 + 13 * lg(1 + m.params.energy / body.mass / 3), 6, 45)) : Math.round(clamp(20 + 40 * keeps(m.params) + 5 * lg(1 + m.params.stamina) + .16 * (m.params.retaliate || 0), 20, 65));
  // from 0 to 100: how fast it moves for its length and in metres a second, how quickly it can strike, and how well it dodges. Falling slowly is no way of being fast
  function agility(r, arena) {
    const go = r.moves.filter(m => m.kind === 'move' && !(m.params.sink > 0) && (arena === 'water' ? m.params.water : m.params.land || m.params.air)), v = Math.max(.05 * r.body.length, ...go.map(m => m.params.speed)), use = r.moves.filter(m => m.params[arena] || m.params.air && arena === 'land'), quick = Math.min(2, ...use.filter(m => m.kind === 'attack').map(m => m.params.seconds)), dodge = Math.max(0, ...use.map(m => m.params.evade || 0));
    return Math.round(clamp(30 + 17 * lg(v / r.body.length) + 6 * lg(v) + 18 * lg(1 / quick) + .16 * dodge, 3, 99));
  }
  function fighter(r, arena) {
    const b = r.body, u = size(b), max = full(b), points = n => Math.max(1, Math.round(n * u)), fits = m => m.params[arena] || m.params.air && arena === 'land', pack = m => ({ move: m, name: m.name, cost: points(effort(m, b)), gland: gland(m.clip), dose: points(gland(m.clip) === 'Silk' ? SILK : GLAND), ...(m.kind === 'attack' ? { force: m.params.impact, type: m.params.type, aim: m.params.accuracy / 100, mind: m.params.type === 'mind', heft: m.clip.fx.type === 'lift', precise: (m.params.precision || 0) / 100, contact: /hit|poison|squeeze/.test(m.clip.fx.type), mark: gland(m.clip) === 'Silk' ? 'tied' : m.params.effect, odds: DOSE[m.params.effect] ? 1 : (m.params.effectStrength || 0) / 100, potency: (m.params.effectStrength || 0) / 100 } : { block: Math.min(.9, m.params.block / 100), evade: Math.min(.9, m.params.evade / 100), scare: (m.params.intimidate || 0) / 100, back: m.params.retaliate ? joules(m.params.retaliate) : 0, ...({ Ink: { mark: 'blinded' }, Slime: { mark: 'stuck', potency: .7 }, Venom: { mark: 'poison', potency: clamp((m.params.retaliate - 25) / 50, 0, 1) } }[gland(m.clip)] || { mark: m.params.effect }) }) });
    const attacks = r.moves.filter(m => m.kind === 'attack' && fits(m)).map(pack), defences = r.moves.filter(m => m.kind === 'defence' && fits(m)).map(pack), glands = {}; for (const o of [...attacks, ...defences]) if (o.gland) glands[o.gland] = max[o.gland] = points(100);
    return { result: r, mass: b.mass, size: b.length, armour: (b.armour || 0) / 100, weak: b.weak, agility: agility(r, arena), attacks, defences, full: max, rest: points(REST * (b.recovery || 1)), idle: points(IDLE * (b.recovery || 1)), refill: points(REFILL), health: max.health, energy: max.energy, glands, marks: {}, dosed: {}, acted: false, rested: true };
  }
  const start = (a, b, arena) => ({ arena, turn: 1, side: [fighter(a, arena), fighter(b, arena)] });

  // health lost to a blow of so many joules, in hundredths of what the other has when unhurt. Between equals, 10 J for every kilogram of body costs about a fifth. How hard a creature hits for its weight counts for less than how much it weighs next to the other
  const share = (J, me, foe, type) => clamp(20 * Math.pow(10, .26 * lg(J / (10 * me.mass)) + .36 * lg(me.mass / foe.mass)) * (1 - foe.armour * (type === 'mind' ? 0 : type === 'pierce' ? .25 : type === 'poison' || type === 'shock' || type === 'acid' ? .1 : .5)), 0, 400), harm = (J, me, foe, type) => share(J, me, foe, type) / 100 * foe.full.health;
  // What is lifted falls by its own weight: the heavier it is, the harder. And no shell, shield or raised arm keeps a thought out
  const blow = (a, me, foe) => harm(a.force * (a.heft ? clamp(foe.mass / me.mass, .05, 60) : 1), me, foe, a.type), shield = (a, d) => d && !a.mind ? d.block : 0;
  // a confused creature may strike itself: how often, and what that does to it. It holds back a little, and its glands stay shut
  const muddle = f => f.marks.confused ? f.dosed.confused : 0, oops = (a, me) => .6 * harm(a.force, me, me, a.type);
  // the chance to land: the learned accuracy, better against something larger or slower, worse when dazzled or off balance
  const chance = (me, a, foe) => clamp(a.aim * clamp(1 + .07 * Math.log2(foe.size / me.size), .6, 1.12) * (1 + .2 * (me.agility - foe.agility) / 100) * (me.marks.dazzled || me.marks.blinded ? .45 : 1) * (me.marks['off balance'] ? .75 : 1) * (1 - Math.max(me.marks.stuck ? me.dosed.stuck : 0, me.marks.reeling ? me.dosed.reeling : 0)), .05, .97);
  const slowed = f => !!(f.marks.held || f.marks.stuck || f.marks.tied), numb = f => !!(f.marks.stunned || f.marks.tied), usable = (f, o) => o.cost <= f.energy && !(o.gland && f.glands[o.gland] < o.dose) && !(o.move.kind === 'attack' ? numb(f) : o.evade > .3 && slowed(f));
  // silk holds for three turns, for two if there is little of it or if it has to hold something ten times as heavy
  const lasts = (k, o, me, foe) => k === 'tied' && (o.potency < .5 || foe.mass > 10 * me.mass) ? 2 : MARKS[k][1];
  const why = (f, o) => usable(f, o) ? '' : o.move.kind === 'attack' && numb(f) ? f.marks.tied ? 'Tied up' : 'Stunned' : o.evade > .3 && slowed(f) ? `${f.marks.tied ? 'Tied up' : f.marks.held ? 'Held' : 'Stuck'}, cannot dodge` : o.gland && f.glands[o.gland] < o.dose ? `Not enough ${o.gland.toLowerCase()}` : 'Too tired';
  // a hit can be critical: it finds the brain or the heart. How likely that is depends on the precision of the attack and on how well the other's weak spot is covered, by its body and by its block. It then does twice the damage, and at least a fifth of the other's full health more
  const critical = (a, foe, d) => foe.weak ? a.precise * (a.mind ? 1 : foe.weak.open / 100) * (1 - shield(a, d)) : 0, worse = (n, foe) => Math.max(2 * n, n + .2 * foe.full.health);
  // what to show before the turn is played: the damage if it lands, how likely that is, and how likely a hit is to be critical
  const expect = (st, i, a, d) => { const me = st.side[i], foe = st.side[1 - i]; return { damage: Math.min(foe.health, Math.max(1, Math.round(blow(a, me, foe) * (1 - shield(a, d))))), chance: chance(me, a, foe) * (1 - (d ? d.evade : 0)) * (1 - muddle(me)), critical: critical(a, foe, d), ...(me.marks.confused ? { self: muddle(me), own: Math.min(me.health, Math.max(1, Math.round(oops(a, me)))) } : {}), ...(DOSE[a.mark] && MARKS[a.mark][2] ? { seep: Math.max(1, Math.round(seep(a, me, foe) / 100 * foe.full.health)), turns: MARKS[a.mark][1] } : a.mark === 'tied' ? { turns: lasts('tied', a, me, foe) } : a.mark === 'confused' || a.mark === 'winded' ? { turns: MARKS[a.mark][1] } : {}) }; };

  // each side throws for the first strike: agility and some luck
  function order(st, rnd) { const s = st.side.map(f => (f.marks['off balance'] || f.marks.reeling || f.marks.stuck ? .6 : 1) * f.agility + 40 * rnd()); for (const f of st.side) { f.acted = false; f.rested = true; } st.first = s[0] >= s[1] ? 0 : 1; return st.first; }
  function wound(f, n) { n = Math.min(f.health, n); f.health -= n; return n; }
  function mark(f, k, turns) { f.marks[k] = Math.max(f.marks[k] || 0, turns + (f.acted && !DOSE[k] || f.acted && !MARKS[k][2] || k === 'winded' ? 1 : 0)); } // the end of the turn takes one away, so a creature that has already struck feels it in its next turn. What is lost of a rest is lost after the end of the turn
  // one creature plays its attack and the other the defence it has chosen. picks: [{ attack, defence }, { attack, defence }]
  function act(st, i, picks, rnd) {
    const me = st.side[i], foe = st.side[1 - i], a = picks[i].attack, out = { by: i, attack: null, defence: null, chance: 0, landed: false, end: 'rest', damage: 0, back: 0, marks: [] }; me.acted = true; if (numb(me)) return { ...out, end: me.marks.tied ? 'tied' : 'stunned' }; if (!a) return out;
    me.rested = false; me.energy = Math.max(0, me.energy - a.cost); if (me.marks.confused && rnd() < muddle(me)) { out.attack = a; out.end = 'confused'; out.back = wound(me, Math.max(1, Math.round(oops(a, me) * (.85 + .3 * rnd())))); out.backPart = part(out.back, me); return out; } if (a.gland) me.glands[a.gland] -= a.dose; out.attack = a;
    let d = picks[1 - i].defence; if (d && d.evade > .3 && slowed(foe)) { out.caught = true; d = null; } if (d) { foe.rested = false; foe.energy = Math.max(0, foe.energy - d.cost); if (d.gland) foe.glands[d.gland] -= d.dose; out.defence = d; }
    const p = chance(me, a, foe), r = rnd(), scared = !!d && rnd() < d.scare * clamp(1 + .25 * Math.log2(foe.size / me.size), .15, 1.2); out.chance = p * (1 - (d ? d.evade : 0)); out.landed = r < out.chance; out.end = out.landed ? 'hit' : r < p ? 'evaded' : 'missed'; if (scared) out.scared = true; // something that looks big only impresses those who are not much bigger
    const put = (f, who, k, o) => { if (DOSE[k]) f.dosed[k] = seep(o, f === me ? foe : me, f); mark(f, k, lasts(k, o || {}, f === me ? foe : me, f)); out.marks.push([who, k]); };
    if (out.landed) {
      const whole = blow(a, me, foe) * (.85 + .3 * rnd()) * (scared ? .45 : 1), once = Math.max(1, whole * (1 - shield(a, d))), deep = rnd() < critical(a, foe, d), got = deep ? worse(once, foe) : once; if (deep) out.critical = a.mind ? 'brain' : foe.weak.organ; out.damage = wound(foe, Math.max(1, Math.round(got))); out.blocked = shield(a, d) >= .1 ? Math.round(d.block * 100) : 0;
      if (a.mark && foe.health > 0 && rnd() < a.odds * (1 - .8 * shield(a, d))) put(foe, 1 - i, a.mark, a);
      if (d && d.back && a.contact) out.back = wound(me, Math.max(1, Math.round(harm(d.back, foe, me, 'poison') * (.85 + .3 * rnd())))); if (d && d.mark && a.contact && me.health > 0 && (DOSE[d.mark] || d.back && rnd() < .6)) put(me, i, d.mark, d); // venom or slime on the skin gets on whoever touches it
    }
    out.part = part(out.damage, foe); out.backPart = part(out.back, me); if (d && (d.mark === 'dazzled' || d.mark === 'blinded') && me.health > 0) put(me, i, d.mark); return out;
  }
  // the end of a turn: poison and wounds do their work, then what was held back wears off
  function finish(st) { const out = []; st.side.forEach((f, i) => { for (const k of Object.keys(f.marks)) { if (MARKS[k][2] && f.health > 0) out.push([i, k, wound(f, Math.max(1, Math.round((DOSE[k] ? f.dosed[k] : MARKS[k][2]) / 100 * f.full.health)))]); if (--f.marks[k] <= 0) delete f.marks[k]; } }); if (!over(st)) st.turn++; return out; }
  // ---- before the first round, and instead of it
  const strongest = (st, i) => st.side[i].attacks.filter(o => usable(st.side[i], o)).map(o => { const e = expect(st, i, o); return [e.chance * e.damage, o]; }).sort((x, y) => y[0] - x[0]).map(x => x[1])[0] || null;
  // whoever has sneaked up on the other strikes once before the battle begins. The other does not see it coming, so it neither defends itself nor strikes back, and the strike takes no energy
  function ambush(st, i, attack, rnd) { const me = st.side[i], had = me.energy, out = act(st, i, i ? [{}, { attack }] : [{ attack }, {}], rnd); me.energy = had; return out; }
  // where there is nothing to decide: one strike that kills, told like any other. slays: the staging makes more of it (arena.js)
  function slay(st, i) { const foe = st.side[1 - i], n = foe.health, attack = strongest(st, i) || st.side[i].attacks[0]; foe.health = 0; if (!attack) return null; return { by: i, attack, defence: null, chance: 1, landed: true, end: 'hit', slays: true, damage: n, part: 100, back: 0, backPart: 0, blocked: 0, marks: [] }; }
  // a whole battle between two computers, from how it stands now. most: rounds, if nobody falls. Says how it ended (over), or null
  function run(st, rnd, most = 80) { let end = over(st); while (!end && st.turn < most) { const picks = [0, 1].map(i => choose(st, i, rnd)), f = order(st, rnd); for (const i of [f, 1 - f]) if (!end) { act(st, i, picks, rnd); end = over(st); } if (!end) { finish(st); if (!(end = over(st))) recover(st); } } return end; }
  // how likely a is to win against b, from so many such battles. The luck is always the same, so the same two always get the same answer
  function odds(a, b, arena, times = 1000) { let s = 7, won = 0; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; for (let n = 0; n < times; n++) { const end = run(start(a, b, arena), rnd); if (end && end.winner === 0) won++; } return won / times; }
  const over = st => { const d = st.side.map(f => f.health <= 0); return d[0] || d[1] ? { winner: d[0] && d[1] ? -1 : d[0] ? 1 : 0 } : null; };
  // the pause between turns. Whoever is tied up struggles instead of catching its breath, and whoever was thrown about catches less of it
  function recover(st) { for (const f of st.side) { if (!f.marks.tied) f.energy = Math.min(f.full.energy, f.energy + Math.round((f.rest + (f.rested ? f.idle : 0)) * (1 - (f.marks.winded ? f.dosed.winded : 0)))); for (const k in f.glands) f.glands[k] = Math.min(f.full[k], f.glands[k] + f.refill); } }

  // ---- the computer: weighs what each pair of moves should bring against what it costs, with some whim. It does not know what the other side has chosen
  // What a pair of moves costs is measured by the energy left after the next rest: the less there is, the more a point is worth. So it saves its defences for when they matter
  const worth = (f, e) => 40 * Math.pow(Math.min(f.full.energy, e + f.rest) / f.full.energy, .7);
  const part = (n, f) => 100 * n / f.full.health; // points of health as hundredths of the whole
  function choose(st, i, rnd) {
    const me = st.side[i], foe = st.side[1 - i], A = [null, ...me.attacks.filter(o => usable(me, o))], D = [null, ...me.defences.filter(o => usable(me, o))];
    const danger = foe.attacks.filter(o => usable(foe, o)).map(o => { const e = expect(st, 1 - i, o); return [e.chance * (part(e.damage, me) + e.critical * part(Math.min(me.health, worse(e.damage, me)) - e.damage, me) + (e.damage >= me.health ? 30 : 0)), o.contact]; }).sort((x, y) => y[0] - x[0]).slice(0, 2), T = danger.length ? danger.reduce((s, x) => s + x[0], 0) / danger.length : 0;
    // what a mark is worth: the health it will still take beyond what is on its way already, or the blows it will spoil
    const after = (o, left) => { const k = o.mark, n = k && MARKS[k][1]; if (!k || left <= 0) return 0; if (k === 'blinded') return .55 * T; if (k === 'tied') return foe.marks.tied > 1 ? 0 : 5 + .9 * T * lasts(k, o, me, foe); if (!DOSE[k]) return foe.marks[k] ? 0 : 9 * (o.odds ?? .6); const s = seep(o, me, foe), on = foe.marks[k] || 0; if (k === 'confused' || k === 'winded') return on > 1 ? 0 : 2 + n * s * (k === 'winded' ? 9 : .8 * T + 8); return MARKS[k][2] ? .9 * Math.min(left, Math.max(0, s * n - (on ? foe.dosed[k] * on : 0))) : on > 1 ? 0 : 3 + .8 * n * T * s; };
    const gain = a => { if (!a) return 0; const e = expect(st, i, a); return e.chance * (part(e.damage, foe) + e.critical * part(Math.min(foe.health, worse(e.damage, foe)) - e.damage, foe) + (e.damage >= foe.health ? 30 : 0) + (a.odds || 0 ? (DOSE[a.mark] ? 1 : a.odds) * after(DOSE[a.mark] ? a : { mark: a.mark, odds: 1 }, part(foe.health - e.damage, foe)) : 0)) - (e.self ? e.self * (part(e.own, me) + (e.own >= me.health ? 60 : 0)) : 0); };
    const spare = d => d ? T * (1 - (1 - d.evade) * (1 - d.block) * (1 - .5 * d.scare)) + (danger.some(x => x[1]) ? .5 * ((d.back ? part(Math.min(foe.health, harm(d.back, me, foe, 'poison')), foe) : 0) + (DOSE[d.mark] ? after(d, part(foe.health, foe)) : 0)) : 0) + (d.mark === 'blinded' ? after(d, 1) : 0) : 0;
    let best = null, top = -1e9; for (const a of A) for (const d of D) { const cost = (a ? a.cost : 0) + (d ? d.cost : 0); if (cost > me.energy || a && d && a.gland && a.gland === d.gland && me.glands[a.gland] < a.dose + d.dose) continue; const v = (gain(a) + spare(d)) * (.75 + .5 * rnd()) - (worth(me, me.energy) - worth(me, me.energy - cost)); if (v > top) { top = v; best = { attack: a, defence: d }; } } return best;
  }
  return { DOSE, start, order, act, finish, over, recover, choose, strongest, ambush, slay, run, odds, expect, chance, usable, why, lives, full, part, MARKS };
})();
if (typeof module !== 'undefined') module.exports = Fight;
