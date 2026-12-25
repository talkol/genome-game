// The Battle panel, and the battle on the stage: choosing two creatures, choosing their moves, the bars at the top, and playing out each turn.
// The rules are in fight.js and the staging in arena.js. Nothing here is stored.
const Battle = (() => {
  const $ = id => document.getElementById(id), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v, soft = t => t * t * (3 - 2 * t);
  const HOLD = ['Left', 'Right'], num = v => v >= 100 ? Math.round(v).toLocaleString('en') : String(+v.toPrecision(2)), metre = v => v < .01 ? num(v * 1000) + ' mm' : v < 1 ? num(v * 100) + ' cm' : num(v) + ' m', kilo = v => v < .001 ? num(v * 1e6) + ' mg' : v < 1 ? num(v * 1000) + ' g' : v < 1000 ? num(v) + ' kg' : num(v / 1000) + ' t';
  const cast = [{ id: null, who: 'player', auto: true }, { id: null, who: 'computer' }], facts = new Map(); let app, wish = null, job = null, slot = 0, B = null, speed = 1;
  const rec = i => cast[i].id ? app.find(cast[i].id) : null, fact = r => { if (!facts.has(r.text)) { let b = null; try { b = Motor.body(r.text); } catch { } facts.set(r.text, b); } return facts.get(r.text); };

  // ---- the panel
  const tell = (t, bad) => { $('bt-msg').textContent = t; $('bt-msg').classList.toggle('bad', !!bad); };
  function radios(box, items, now, pick, label) { // a row of buttons of which one is on. items: [key, text, disabled]
    box.textContent = ''; box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', label); for (const [k, t, off] of items) { const b = el('button', { textContent: t, disabled: !!off }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', k === now); b.tabIndex = k === now ? 0 : -1; b.dataset.k = k; b.onclick = () => { pick(k); box.querySelector(`[data-k=${k}]`).focus(); }; box.append(b); }
    box.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const L = items.filter(i => !i[2]), n = L[(L.findIndex(i => i[0] === now) + d + L.length) % L.length]; pick(n[0]); box.querySelector(`[data-k=${n[0]}]`).focus(); };
  }
  const places = () => { const F = [0, 1].map(i => rec(i) && fact(rec(i))).filter(Boolean); return { land: F.every(b => Fight.lives(b).land), wet: [0, 1].filter(i => rec(i) && fact(rec(i)) && !Fight.lives(fact(rec(i))).land).map(i => rec(i).name) }; };
  const arena = () => wish && (wish === 'water' || places().land) ? wish : places().land ? 'land' : 'water';
  function sync() {
    if (!app) return; if (cast[0].auto) { const c = app.current(); cast[0].id = app.find(c) && c !== 'custom' ? c : null; }
    for (const i of [0, 1]) {
      const r = rec(i), b = $('bt-' + i), t = b.querySelector('.th'); if (!r) cast[i].id = null; t.className = 'th'; t.textContent = ''; t.style.cssText = r ? app.thumb(r) : ''; if (!r) { t.classList.add('none'); t.append(el('span', { textContent: 'Choose' })); }
      b.querySelector('strong').textContent = r ? r.name : 'Choose a creature'; b.disabled = !!job; const f = r && fact(r); $('bt-f' + i).textContent = f ? `${kilo(f.mass)}, ${metre(f.length)} long. Health ${Fight.full(f).health}, energy ${Fight.full(f).energy}${f.weak ? `. Weak spot: ${f.weak.organ}, ${f.weak.open}% exposed` : ''}` : ''; radios($('bt-w' + i), [['player', 'Player', job], ['computer', 'Computer', job]], cast[i].who, k => { cast[i].who = k; sync(); }, `Who plays the ${HOLD[i].toLowerCase()} creature`);
    }
    const p = places(); radios($('bt-place'), [['land', 'Land', job || !p.land], ['water', 'Water', job]], arena(), k => { wish = k; sync(); }, 'Where they meet'); $('bt-where').textContent = p.wet.length ? `${p.wet.join(' and ')} can only breathe under water.` : '';
    const ready = rec(0) && rec(1); $('bt-go').disabled = !ready; $('bt-go').textContent = job ? 'Stop' : 'Start battle'; $('bt-go').classList.toggle('main', !job); $('bt-run').hidden = !job; const n = ready ? [...new Set([0, 1].filter(i => !Learning.get(rec(i).text)).map(i => rec(i).name))] : []; $('bt-note').hidden = !!job; $('bt-note').textContent = !ready ? 'A battle needs two creatures.' : n.length ? `${n.join(' and ')} will first learn to use ${n.length > 1 ? 'their bodies' : 'its body'}. That takes a few seconds.` : 'Both know their moves.';
  }
  // choosing a creature: from the library, from the ones bred or pasted by the user, or from a pasted text
  function pick(i) { slot = i; cast[i].auto = false; $('bt-main').hidden = true; $('bp').hidden = false; $('bp-t').textContent = `Choose the ${HOLD[i].toLowerCase()} creature`; $('bp-find').value = ''; $('bp-msg').textContent = ''; $('bp-text').value = (rec(i) || { text: '' }).text; tab('list'); list(); $('bp-back').focus(); }
  const list = () => app.fill($('bp-list'), $('bp-find').value, cast[slot].id, choose);
  function back() { $('bp').hidden = true; $('bt-main').hidden = false; sync(); $('bt-' + slot).focus(); }
  function choose(id) { cast[slot].id = id; tell(''); back(); }
  function tab(k) { for (const n of ['list', 'text']) { const on = n === k; $('bpt-' + n).setAttribute('aria-selected', on); $('bpt-' + n).tabIndex = on ? 0 : -1; $('bpp-' + n).hidden = !on; } }
  async function paste() {
    const text = $('bp-text').value, say = (t, bad) => { $('bp-msg').textContent = t; $('bp-msg').classList.toggle('bad', !!bad); }; if (!text.trim()) return say('Paste a genome first. It starts with a line such as: genome my-creature lang 3', true); const same = app.all().find(r => r.text.trim() === text.trim()); if (same) return choose(same.id);
    try { Genetics.inspect(text); say('Growing it'); const id = await app.adopt(text); say(''); choose(id); } catch (e) { say(e.message, true); }
  }

  // ---- learning first, then the battle
  async function go() {
    if (job) { job.stop(); job = null; tell('Stopped.'); sync(); return; } const R = [rec(0), rec(1)], my = job = { stop() { for (const t of my.tasks) t.stop(); }, tasks: [] }; Learning.halt(); tell(''); const texts = [...new Set(R.map(r => r.text))].filter(t => !Learning.get(t)), part = texts.map(() => 0);
    sync(); const show = s => { const v = part.length ? part.reduce((a, b) => a + b, 0) / part.length : 1; $('bt-bar').style.setProperty('--v', (100 * v).toFixed(1) + '%'); $('bt-bar').setAttribute('aria-valuenow', Math.round(100 * v)); if (s) $('bt-doing').textContent = s; }; show('Learning to use their bodies'); $('bt-busy').textContent = texts.map(t => R.find(r => r.text === t).name).join(' and ');
    try {
      my.tasks = texts.map((t, i) => Learning.teach(t, s => { part[i] = s.done; show(); })); await Promise.all(my.tasks.map(t => t.done)); if (job !== my) return; show('Walking into the arena'); await app.wait(); if (job !== my) return;
      const known = R.map(r => Learning.get(r.text)), where = arena(), st = Fight.start(known[0], known[1], where); if (!st.side.some(f => f.attacks.length)) throw Error(`Neither of them learned an attack that works ${where === 'land' ? 'on land' : 'in water'}.`); job = null; enter(R, known, where);
    } catch (e) { my.stop(); if (job !== my && job) return; job = null; tell(e.message, true); } sync();
  }

  // ---- time. Everything on the stage waits for the battle's own clock, which stands still while the page is hidden and runs faster on request
  const pass = s => { const b = B; return new Promise(ok => b.waits.push({ at: b.now + s, ok })); }, until = T => { const b = B; return new Promise(ok => b.waits.push({ T, ok })); };
  function tween(i, k, to, dur = .5) { const from = B.show[i][k]; B.tweens = B.tweens.filter(t => t.i !== i || t.k !== k); if (from !== to) B.tweens.push({ i, k, from, to, t: 0, dur }); }
  const fade = (to, s) => { B.dim = { from: B.dark, to, t: 0, dur: s }; return pass(s); };

  function enter(R, known, where) {
    app.enter({ frame, restore }); const L = app.base(), name = R.map(r => r.name); if (name[0] === name[1]) { name[0] += ', left'; name[1] += ', right'; }
    const actors = R.map((r, i) => Arena.actor(r, known[i], Body.build(Genome.develop(Genome.parse(r.text), { curl: L.pose > .5 && !app.plain(r) }), L), i));
    B = { R, known, where, name, actors, who: cast.map(c => c.who), now: 0, T: 0, clock: 0, waits: [], tweens: [], dark: 1, dim: null, show: [], plan: [{}, {}], open: false, shot: null, out: null, room: null, spot: [null, null], words: [], cards: [], phase: '' }; restore();
    $('bt').hidden = false; $('stage').dataset.mode = 'battle'; play(B);
  }
  function restore() { const R = app.renderer; for (const a of B.actors) { a.slot = R.slot(); R.load(a.slot, a.body); } }
  function leave() { if (!B) return; const b = B; B = null; for (const a of b.actors) app.renderer.drop(a.slot); $('bt').hidden = true; delete $('stage').dataset.mode; dock(null); Sheet.reset($('bt-dock')); $('bt-end').hidden = true; app.leave(); sync(); $('bt-go').focus(); }

  // ---- the course of a battle
  async function play(b) {
    const alive = () => B === b, rnd = Math.random, st = b.st = Fight.start(b.known[0], b.known[1], b.where); b.plan = [{}, {}]; b.tweens = []; b.waits = []; b.words = []; b.round = null; $('bt-words').textContent = ''; b.open = false; b.dark = 1; $('bt-end').hidden = true; b.show = st.side.map(f => ({ health: f.health, energy: f.energy, ...f.glands })); b.marks = [{}, {}]; cards(); await stand(); say(`${b.name[0]} meets ${b.name[1]}`); await fade(0, .8); if (!alive()) return; round(); await pass(TOLL + .1);
    while (alive()) {
      b.plan = [{}, {}]; b.open = false; const picks = []; say('');
      for (const i of [0, 1]) { if (b.who[i] === 'player') { picks[i] = await ask(i); if (!alive()) return; } } for (const i of [0, 1]) if (b.who[i] === 'computer') picks[i] = Fight.choose(st, i, rnd);
      b.plan = picks.map(p => ({ ...p })); b.open = true; const f = Fight.order(st, rnd), both = picks[0].attack && picks[1].attack; cards(); say(picks[0].attack || picks[1].attack ? both ? `${b.name[f]} is quicker this time` : '' : 'Both catch their breath'); if (!picks[0].attack && !picks[1].attack) orbit(false); await pass(both ? 1.7 : 1.4); if (!alive()) return;
      for (const i of [f, 1 - f]) {
        const guess = picks[i].attack ? Fight.expect(st, i, picks[i].attack, picks[1 - i].defence).damage : 0, out = Fight.act(st, i, picks, rnd), end = Fight.over(st); if (out.end === 'rest') continue; if (out.end === 'stunned' || out.end === 'tied') { await calmly(); if (!alive()) return; say(`${b.name[i]} is ${out.end === 'tied' ? 'tied up in silk' : 'stunned'} and cannot strike`); b.plan[i].attack = null; cards(); await pass(1.2); if (!alive()) return; continue; }
        if (out.end === 'confused') { await astray(b, i, out); if (!alive()) return; if (end) return over(end); continue; }
        await strike(b, i, out, guess); if (!alive()) return; if (end) return over(end);
      }
      await calmly(); if (!alive()) return; b.plan = [{}, {}]; cards(); say(''); // the turn ends: poison and wounds first, then rest
      const hurt = Fight.finish(st); if (hurt.length) { const seen = {}; for (const [i, k, n] of hurt) { const s = seen[i] ||= { n: 0, why: [] }; s.n += n; s.why.push(Fight.MARKS[k][0]); } for (const i in seen) { cry(+i, [[`–${seen[i].n}`, 'n'], [seen[i].why.join(', '), 'm']], { hurt: true }); tween(+i, 'health', st.side[i].health, .6); } await pass(1.1); if (!alive()) return; }
      marks(); const end = Fight.over(st); if (end) { st.side.forEach((s, i) => { if (s.health <= 0) b.actors[i].fall = b.T; }); await pass(1.6); if (alive()) over(end); return; }
      Fight.recover(st); say('Preparing to attack'); round(); $('bt').dataset.rest = 'on'; st.side.forEach((s, i) => { tween(i, 'energy', s.energy, 1.8); for (const g in s.glands) tween(i, g, s.glands[g], 1.8); }); await pass(BREATH); if (!alive()) return; delete $('bt').dataset.rest;
    }
  }
  const marks = () => { B.marks = B.st.side.map(f => ({ ...f.marks })); cards(); };
  async function stand() { B.turn = null; B.shot = Arena.standoff(B.actors[0], B.actors[1], B.where); B.out = null; B.phase = 'stand'; B.T = 0; B.cut = true; }
  async function calmly() { if (B.phase === 'stand') return; const b = B; await fade(1, .3); if (B !== b) return; await stand(); orbit(true); await fade(0, .45); } // back to where they face each other
  // While they catch their breath the camera goes slowly round them. After an attack it comes in from one side, the next time from the other, and settles where the next move is chosen; if they have been standing there already it goes out and back
  const ROUND = 1.05, BREATH = 2.8; // how far, in radians, and how long the pause is, in seconds
  function orbit(enter) { const b = B, sore = b.st.side.some(f => Object.keys(f.marks).some(k => Fight.MARKS[k][2])) ? 1.1 : 0; /* poison and wounds take a moment first */ if (app.calm()) return; b.way = -(b.way || 1); b.turn = { enter, shot: b.shot, t: 0, was: enter ? 0 : b.shot.yaw - Arena.STAND, far: b.way * (enter ? ROUND : .75 * ROUND), dur: BREATH + sore + (enter ? .9 : 1.6) }; if (enter) b.shot.yaw = Arena.STAND + b.turn.far; }
  function glide(d) { const b = B, o = b.turn; if (!o) return; if (o.shot !== b.shot) { b.turn = null; return; } o.t += d; const u = Math.min(1, o.t / o.dur); b.shot.yaw = Arena.STAND + o.was * Math.pow(1 - u, 4) + o.far * (o.enter ? u < .6 ? 1 - 1.25 * u : (1 - u) * (1 - u) / .64 : Math.pow(Math.sin(Math.PI * u), 2)); if (u >= 1) b.turn = null; }
  async function astray(b, i, out) { // a confused creature starts its attack and strikes itself, there where they face each other
    const f = b.st.side[i]; if (f.health <= 0) out.down = i; await calmly(); if (B !== b) return; await pass(.35); if (B !== b) return; say(`${b.name[i]} is confused`); const hit = Arena.oops(b.shot, b.actors[i], out, b.T); b.plan[i].attack = null; tween(i, 'energy', f.energy, .5); cards(); await until(hit); if (B !== b) return;
    cry(i, [[`–${out.back}`, 'n']], { hurt: true, at: b.shot.oops.at }); tween(i, 'health', f.health, .45); say(out.down === i ? `${b.name[i]} strikes itself down` : `${b.name[i]} is confused and strikes itself`); await pass(out.down === i ? 2.4 : 1.5);
  }
  async function strike(b, i, out, guess) { // one attack: into the dark, take up positions, and out of it again
    const me = b.actors[i], foe = b.actors[1 - i], st = b.st, a = out.attack, d = out.defence; if (st.side[1 - i].health <= 0) out.down = 1 - i; else if (st.side[i].health <= 0) out.down = i; await fade(1, .3); if (B !== b) return; say(''); await app.wait(); if (B !== b) return;
    b.shot = Arena.stage(me, foe, out, b.where); b.out = out; b.phase = 'shot'; b.T = 0; b.cut = true; say(`${b.name[i]}: ${a.name}${d ? `. ${b.name[1 - i]}: ${d.name}` : ''}`); fade(0, .5); await until(b.shot.t0); if (B !== b) return;
    const pay = k => { const f = st.side[k]; tween(k, 'energy', f.energy, .5); for (const g in f.glands) tween(k, g, f.glands[g], .5); }; b.plan[i].attack = null; b.aim = { on: 1 - i, damage: guess }; pay(i); if (d) { b.plan[1 - i].defence = null; pay(1 - i); } cards(); await until(b.shot.hit); if (B !== b) return; b.aim = null;
    const foeName = b.name[1 - i], left = k => out.marks.filter(m => m[0] === k).map(m => [Fight.MARKS[m[1]][0], 'm']); if (out.landed) { cry(1 - i, [out.critical && ['critical hit', 'c'], [`–${out.damage}`, 'n'], ...left(1 - i)], { hurt: true, at: b.shot.at }); tween(1 - i, 'health', st.side[1 - i].health, .45); say(out.down === 1 - i ? `${a.name} ${out.critical ? `strikes the ${out.critical} and ` : ''}brings ${foeName} down` : `${a.name} hits ${out.critical ? `the ${out.critical} ` : ''}for ${out.damage}${out.blocked ? `, ${out.blocked}% blocked` : ''}${out.scared ? ', held back in fright' : ''}`); } else { cry(1 - i, [[out.end === 'evaded' ? 'Dodged' : 'Missed', 'n'], ...left(1 - i)]); say(out.end === 'evaded' ? `${foeName} gets out of the way` : `${a.name} misses`); }
    if (out.back) tween(i, 'health', st.side[i].health, .45); cry(i, [out.back && [`–${out.back}`, 'n'], ...left(i)], { hurt: !!out.back }); marks(); await until(b.shot.end);
  }
  function over(end) { const b = B, w = end.winner, h = w < 0 ? 0 : b.st.side[w].health; say(''); b.phase = 'end'; $('bt-end').hidden = false; $('bt-won').textContent = w < 0 ? 'Nobody is left standing' : `${b.name[w]} wins`; $('bt-how').textContent = `After ${b.st.turn} round${b.st.turn > 1 ? 's' : ''}${w < 0 ? '' : `, with ${Math.round(h)} of ${b.st.side[w].full.health} health left`}.`; $('bt-again').focus({ preventScroll: true }); }

  // ---- choosing moves
  const both = (f, a, d) => !a || !d || a.cost + d.cost <= f.energy && !(a.gland && a.gland === d.gland && f.glands[a.gland] < a.dose + d.dose);
  function ask(i) { return new Promise(ok => dock(i, ok)); }
  function dock(i, done) {
    const box = $('bt-dock'); if (i === null) { box.hidden = true; return; } const st = B.st, f = st.side[i], p = B.plan[i] = { attack: null, defence: null }; $('dk-t').textContent = B.who[1 - i] === 'player' ? `${B.name[i]}, your turn to choose` : `Choose for ${B.name[i]}`; box.dataset.side = i; box.hidden = false;
    const line = o => { const m = []; if (o.move.kind === 'attack') { const e = Fight.expect(st, i, o); m.push(`Damage ${e.damage}, hits ${Math.round(100 * e.chance)}%`); if (e.critical >= .005) m.push(`Critical ${Math.round(100 * e.critical)}%`); if (e.seep) m.push(`Then −${e.seep} for ${e.turns} turns`); else if (o.mark === 'tied') m.push(`Ties it up for ${e.turns} turns`); else if (o.mark) m.push(`${o.odds < 1 ? 'May leave' : 'Leaves'} it ${Fight.MARKS[o.mark][0].toLowerCase()}${e.turns ? ` for ${e.turns} turns` : ''}`); if (e.self) m.push(`Strikes itself ${Math.round(100 * e.self)}%`); } else { m.push([o.evade >= .1 && `Dodges ${Math.round(100 * o.evade)}%`, o.block >= .1 && `Blocks ${Math.round(100 * o.block)}%`, o.scare >= .1 && 'Startles', o.mark === 'poison' ? 'Poisons back' : o.back && 'Hurts back', o.mark === 'dazzled' && 'Dazzles', o.mark === 'blinded' && 'Blinds', o.mark === 'stuck' && 'Sticks'].filter(Boolean).slice(0, o.gland === 'Slime' ? 3 : 2).join(', ') || 'Steadies the body'); } return m; };
    const draw = () => {
      for (const [k, id, L] of [['attack', 'dk-a', f.attacks], ['defence', 'dk-d', f.defences]]) {
        const box = $(id); if (box.plan !== p) { box.plan = p; /* a new choice: also in the first turn of the next battle */ box.scrollTop = 0; box.textContent = ''; for (const o of L) { const b = el('button', { className: 'op' }, el('strong', { textContent: o.name }), ...line(o).map(t => el('span', { textContent: t })), el('span', { className: 'cost', textContent: '' })); b.onclick = () => { p[k] = p[k] === o ? null : o; draw(); cards(); app.touch(); }; box.append(b); } if (!L.length) box.append(el('p', { textContent: k === 'attack' ? 'It knows no attack that works here.' : 'It knows no defence that works here.' })); }
        L.forEach((o, n) => { const b = box.children[n], on = p[k] === o, why = Fight.why(f, o) || (!on && !both(f, k === 'attack' ? o : p.attack, k === 'defence' ? o : p.defence) ? 'Not enough energy for both' : ''); b.setAttribute('aria-pressed', on); b.disabled = !!why; b.lastChild.textContent = why || `Energy ${o.cost}${o.gland ? `, ${o.gland.toLowerCase()} ${o.dose}` : ''}`; });
      }
      $('dk-go').textContent = p.attack && p.defence ? 'Attack and defend' : p.attack ? 'Attack' : p.defence ? 'Defend' : 'Rest this turn';
    }; draw(); cards(); Sheet.fit(box); app.touch(); $('dk-go').onclick = () => { box.hidden = true; const pick = { ...p }; B.plan[i] = {}; cards(); done(pick); }; const first = $('dk-a').querySelector('button:not(:disabled)') || $('dk-go'); if (document.activeElement === document.body || !document.activeElement.closest('input,textarea')) first.focus({ preventScroll: true });
  }

  // ---- the bars
  const say = t => { $('bt-say').firstElementChild.textContent = t; $('bt-say').hidden = !t || !!(B && B.quiet); };
  function hush() { B.quiet = true; $('bt-say').hidden = true; $('view').focus({ preventScroll: true }); app.touch(); } // the line of text goes away until the next battle
  function cards() { // the parts that change now and then; the bars themselves move in frame()
    const b = B; if (!b || !b.st) return; b.st.side.forEach((f, i) => {
      const c = $('bc-' + i), G = Object.keys(f.glands).slice(0, 2), key = b.name[i] + G + f.full.health; if (c.dataset.key !== key) { c.dataset.key = key; c.textContent = ''; c.append(el('strong', { textContent: b.name[i] }), ...[['health', 'Health'], ['energy', 'Energy'], ...G.map(g => [g, g])].map(([k, t], n) => { const r = el('div', { className: 'bar b' + n }, el('span', { textContent: t }), el('i', {}, el('u'), el('s')), el('output')); r.dataset.k = k; r.setAttribute('role', 'meter'); r.setAttribute('aria-label', `${b.name[i]}, ${t.toLowerCase()}`); r.setAttribute('aria-valuemin', 0); r.setAttribute('aria-valuemax', f.full[k]); return r; }), el('p', { className: 'tags' })); }
      const p = b.plan[i], foe = b.plan[1 - i], T = c.querySelector('.tags'), tags = [...Object.keys(b.marks[i]).map(k => [Fight.MARKS[k][0], 'mark', Fight.MARKS[k][3]]), ...(b.open ? [p.attack, p.defence].filter(Boolean).map(o => [o.name, '']) : [])]; T.textContent = ''; T.append(...tags.map(([t, k, h]) => el('em', { textContent: t, className: k, title: h || '' })));
      const hit = b.aim && b.aim.on === i ? b.aim : foe.attack ? Fight.expect(b.st, 1 - i, foe.attack, b.open ? p.defence : null) : null; b.cost ||= [{}, {}]; const o = b.cost[i] = { health: hit ? hit.damage : 0, energy: 0 }; for (const m of [p.attack, p.defence]) if (m) { o.energy += m.cost; if (m.gland) o[m.gland] = (o[m.gland] || 0) + m.dose; }
    });
  }
  function bars() { B.st.side.forEach((f, i) => { for (const r of $('bc-' + i).querySelectorAll('.bar')) { const k = r.dataset.k, all = f.full[k], v = B.show[i][k], cut = Math.min(v, B.cost[i][k] || 0), n = Math.ceil(v - 1e-6), t = cut ? `${n} −${Math.round(cut)}` : String(n), u = r.children[1]; u.style.setProperty('--v', (100 * v / all).toFixed(1) + '%'); u.style.setProperty('--c', (100 * cut / all).toFixed(1) + '%'); if (r.lastChild.textContent !== t) { r.lastChild.textContent = t; r.setAttribute('aria-valuenow', n); r.setAttribute('aria-valuetext', cut ? `${n}, expected to lose ${Math.round(cut)}` : String(n)); r.classList.toggle('cut', cut > 0); } } }); }

  // ---- every frame. dt in seconds
  function frame(dt, dirty) {
    const b = B; if (!b || !b.shot || !b.st) return; const L = Looks.scene(app.base(), { [b.where]: 1 }), v = $('view'), W = v.clientWidth, H = v.clientHeight, quiet = app.calm(), d = dt * speed, alive = b.waits.length || b.words.length || b.tweens.length || b.dim || b.cut || b.moving || b.turn || b.actors.some((a, i) => a.tie !== +!!b.marks[i].tied || a.daze !== +!!b.marks[i].confused || a.daze > 0 && !quiet) || b.actors.some(a => a.fall !== null && (!a.limp || b.T - a.fall < a.limp.seconds)) || L.motion > 0 || L.boil > 0 || L.bg === 2 || L.blades > 0 && !quiet; if (!alive && !dirty) return;
    b.now += d; if (alive) b.clock += Math.min(dt, .06); const s = b.shot, stop = b.out && b.out.landed && b.T >= s.hit && b.T < s.hit + .02 + .04 * Math.min(1, b.out.part / 45) + (b.out.critical ? .04 : 0) && !quiet ? .22 : 1, step = d * stop; b.T += step; // a blow that lands holds the picture for a moment
    if (b.dim) { const m = b.dim; m.t += d; const f = Math.min(1, m.t / m.dur); b.dark = m.from + (m.to - m.from) * soft(f); if (f >= 1) b.dim = null; } for (const t of b.tweens) { t.t += d; const f = Math.min(1, t.t / t.dur); b.show[t.i][t.k] = t.from + (t.to - t.from) * (t.dur > 1 ? f : soft(f)); } b.tweens = b.tweens.filter(t => t.t < t.dur);
    glide(d); b.actors.forEach((a, i) => { a.tied = !!b.marks[i].tied; a.tie = quiet ? +a.tied : Math.min(1, Math.max(0, a.tie + (a.tied ? d / 1.1 : -d / .7))); const lost = !!b.marks[i].confused; a.daze = quiet ? +lost : Math.min(1, Math.max(0, a.daze + (lost ? d / .6 : -d / .6))); Arena.pose(a, b.T, b.clock, L.motion * (1 - .6 * a.tie), step); }); // silk winds itself round and leaves little room to move
    // keep the creatures clear of the bars, the buttons and the line of text
    const card = $('bc-0'), dk = $('bt-dock').hidden ? $('bt-end').hidden ? b.quiet ? 20 : 64 : $('bt-end').offsetHeight + 24 : Sheet.low($('bt-dock')) + 8, ch = Math.max(card.offsetHeight, $('bc-1').offsetHeight), want = [line().y + ch + 8, dk], k = b.cut || quiet ? 1 : 1 - Math.exp(-dt * 6); b.room = b.room ? b.room.map((x, i) => x + (want[i] - x) * k) : want; b.moving = b.room.some((x, i) => Math.abs(x - want[i]) > .5); const [top, foot] = b.room, free = Math.max(.1, (H - top - foot) / H), cam = app.cam;
    const shot = Arena.shot(s, b.T, { yaw: cam.yaw, pitch: cam.pitch, zoom: cam.zoom, pan: [cam.px, cam.py], asp: W / H, all: b.actors, free, low: (foot - top) / H, calm: quiet }); shot.opt.ripple = quiet || b.cut ? null : b.ripple; app.draw(shot, L, b.actors); const [g] = app.layer(), P = p => app.renderer.project(p, W, H); b.ripple = Arena.effects(g, W, H, { shot: s, T: b.T, cast: b.actors, project: P, arena: b.where, out: b.phase === 'stand' ? null : b.out, dark: $('stage').dataset.ui === 'dark', night: !!L.night, weight: L.inkWidth, time: b.clock });
    $('bt-dark').style.opacity = b.dark.toFixed(3); bars(); hang(k); $('bt').toggleAttribute('data-deep', b.where === 'water' || L.blades > 0); shout(W, H, top, foot, P, quiet); swell(W, top, quiet); b.cut = false; const now = b.waits.filter(w => w.T !== undefined ? b.T >= w.T : b.now >= w.at); if (now.length) { b.waits = b.waits.filter(w => !now.includes(w)); for (const w of now) w.ok(); }
  }
  const GAP = 12, line = () => { const t = $('bt-top'); return { left: t.offsetLeft, right: t.offsetLeft + t.offsetWidth, y: t.offsetTop + t.offsetHeight + GAP }; }; // the cards line up with the buttons above them, as far below those as those are from the edge
  function hang(k) { // the cards stand at the top of the stage, where the camera leaves room for them, each on the side of its creature. They change places only when the viewer has turned the scene round
    const b = B, w = $('bc-0').offsetWidth, c = Math.cos(app.cam.yaw + (b.turn ? Arena.STAND : b.shot.yaw)), at = line(); if (Math.abs(c) > .15) b.flip = c < 0; if (b.edge !== at.right - w) { b.edge = at.right - w; b.spot = [null, null]; } // another screen: straight to the new place
    [0, 1].forEach(i => { const x = (i === 1) !== !!b.flip ? at.right - w : at.left, o = b.spot[i], s = b.spot[i] = o === null || Math.abs(x - o) < 1 ? x : o + (x - o) * k; if (s !== x) b.moving = true; $('bc-' + i).style.transform = `translate(${s.toFixed(1)}px,${at.y}px)`; });
  }
  // ---- words that leave a creature: CRITICAL HIT, the points it loses, Dodged, Missed, Poisoned. What happens to one creature at one moment stays together
  const CRY = 1.5; // how long they stay, in seconds
  function cry(i, lines, { hurt, at } = {}) { // lines: [text, size: c large, n a number or a word, m small]. A loss has an en dash, since the minus of this font is tiny. at: where in the world they come from, else the upper part of the body
    lines = lines.filter(Boolean); if (!lines.length) return; const b = B, e = el('div', { className: 'cry' + (hurt ? ' hurt' : '') }, ...lines.map(([t, c]) => el('b', { className: c, textContent: t }))); $('bt-words').append(e);
    if (!at) { const Q = Arena.points(b.actors[i]), [x, y, z] = [0, 1, 2].map(k => Arena.span(Q, k)); at = [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, z[0] + .7 * (z[1] - z[0])]; e.dataset.from = 'body'; } e.dataset.side = i; b.words.push({ e, at, far: e.dataset.from ? 0 : 1, shot: b.shot, t0: b.T });
  }
  const SLANT = [.24, .16]; // how much of the padding round the words (style.css) stays empty, across and down, in parts of the letter size
  function shout(W, H, top, foot, P, quiet) { // They rise and fade on the way. They cover neither the bars nor the line of text. Where a blow lands so high that there is little room above it, they set out lower and to the side, and the words of two creatures stay one below the other
    const b = B, s = b.shot; b.words = b.words.filter(w => { if (w.shot === s && b.T - w.t0 < CRY) return true; w.e.remove(); return false; });
    const set = []; for (const o of b.words) {
      const e = o.e, t = b.T - o.t0, p = P(o.at), em = parseFloat(getComputedStyle(e).fontSize), w = e.offsetWidth - SLANT[0] * em, h = e.offsetHeight - SLANT[1] * em, r = o.far * (34 * clamp(Math.min(W, H) / 640, .62, 1.25) + h / 2), low = H - foot - 8, u = quiet ? .3 : t / CRY, f = Math.min(1, t / .12), room = Math.max(0, low - top - h), rise = Math.min(room, em * 3.4, Math.max(em * 2, p[1] - r - top - h / 2)), y0 = clamp(p[1] - r, top + h / 2 + rise, low - h / 2), over = o.far * clamp((y0 + h / 2 - p[1]) / h + .2, 0, 1);
      const x = clamp(p[0] + (o.far ? s.dir * (.5 * em * u + over * (w / 2 + r)) : 0), w / 2 + 12, W - w / 2 - 12); let y = y0 - rise * (.6 * u + .4 * u * u); for (const q of set) if (Math.abs(q.x - x) < (q.w + w) / 2 && y < q.y + (q.h + h) / 2) y = q.y + (q.h + h) / 2 + 4; set.push({ x, y, w, h });
      e.style.opacity = (f * clamp((CRY - t) / (.6 * CRY), 0, 1)).toFixed(3); e.style.transform = `translate(${(x - e.offsetWidth / 2).toFixed(1)}px,${(y - e.offsetHeight / 2).toFixed(1)}px) scale(${quiet ? 1 : (.8 + .2 * soft(f)).toFixed(3)})`;
    }
  }

  // ROUND 2, at the top in the middle: it grows while the creatures catch their breath, and has gone before the next move is chosen
  const TOLL = 2.3; // how long it stays, in seconds
  function round() { const b = B, e = el('div', { id: 'bt-round', textContent: `ROUND ${b.st.turn}` }); if (b.round) b.round.e.remove(); $('bt-words').append(e); b.round = { e, t0: null }; }
  function swell(W, top, quiet) { // between the bars where there is room, else between the buttons on a low screen, else under the bars. Words that are still leaving a creature go first
    const b = B, o = b.round; if (!o) return; if (o.t0 === null) { if (b.words.length) return; o.t0 = b.now; } const t = b.now - o.t0, e = o.e; if (t >= TOLL) { e.remove(); b.round = null; return; }
    const u = t / TOLL, size = quiet ? 1 : .3 + .7 * (1 - Math.pow(1 - Math.min(1, t / .75), 3)) + .12 * u, em = parseFloat(getComputedStyle(e).fontSize), w = e.offsetWidth - SLANT[0] * em, h = e.offsetHeight - SLANT[1] * em, need = 1.12 * w + 24, fit = Math.min(1, (W - 16) / (1.12 * w)) /* a long number stays on the screen */, box = i => $('bc-' + i).offsetWidth, l = line(), mid = l.right - l.left - box(0) - box(1), row = $('bt-top'), low = l.y - GAP, y = need < mid ? (row.offsetTop + top - 8) / 2 : 1.12 * h <= low && need < l.right - l.left - $('bt-leave').offsetWidth - $('bt-speed').offsetWidth ? (row.offsetTop + low) / 2 : top + .56 * h + 4;
    e.style.opacity = (Math.min(1, t / .2) * clamp((TOLL - t) / .6, 0, 1)).toFixed(3); e.style.transform = `translate(${((W - e.offsetWidth) / 2).toFixed(1)}px,${(y - e.offsetHeight / 2).toFixed(1)}px) scale(${(fit * size).toFixed(4)})`;
  }

  return {
    sync, leave, get on() { return !!B; }, get now() { return B; }, set rate(v) { speed = v; $('bt-speed').textContent = `Speed ${v}×`; }, setup: (a, b, place) => { [a, b].forEach((c, i) => { if (c) Object.assign(cast[i], { auto: false }, c); }); wish = place || null; sync(); },
    open() { if (document.fonts) document.fonts.load('40px Bangers').catch(() => { }); /* so that the first word of a battle has its letters */ if (!cast[0].id && !cast[0].auto) cast[0].auto = true; if (cast[0].auto && app.current() === 'custom') { cast[0].id = app.own(); cast[0].auto = false; } sync(); },
    init(a) {
      app = a; Sheet.attach($('bt-dock'), [$('bt-dock').firstElementChild], { body: $('bt-dock').lastElementChild, top: () => Math.max($('bc-0').getBoundingClientRect().bottom, $('bc-1').getBoundingClientRect().bottom) + 8 }); for (const i of [0, 1]) $('bt-' + i).onclick = () => pick(i); $('bt-go').onclick = go; $('bt-leave').onclick = leave; $('bt-hush').onclick = hush; $('bt-again').onclick = () => { const b = B; b.waits = []; play(b); }; $('bt-other').onclick = leave; $('bt-speed').onclick = () => { Battle.rate = speed >= 4 ? 1 : speed * 2; };
      $('bp-back').onclick = back; $('bp-find').oninput = list; $('bp-use').onclick = paste; $('bpt-list').onclick = () => tab('list'); $('bpt-text').onclick = () => tab('text'); $('bpt-list').parentNode.onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const k = $('bpp-list').hidden ? 'list' : 'text'; tab(k); $('bpt-' + k).focus(); } };
    }
  };
})();
