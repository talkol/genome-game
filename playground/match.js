// The Battle panel: choosing two creatures, who plays them and where they meet. Both learn their moves first, and then the battle begins (battle.js).
const Match = (() => {
  const { $, metre, kilo, teller, bar, radios } = Kit;
  const HOLD = ['Left', 'Right'];
  const cast = [{ id: null, who: 'computer', auto: true /* the left one follows the stage until another is chosen */ }, { id: null, who: 'computer' }], facts = new Map(); let app, menu = null, wish = null, job = null;
  const rec = i => cast[i].id ? app.find(cast[i].id) : null, fact = r => { if (!facts.has(r.text)) { let b = null; try { b = Motor.body(r.text); } catch { } facts.set(r.text, b); } return facts.get(r.text); };

  // ---- the panel
  const tell = teller('#bt-msg');
  const places = () => { const F = [0, 1].map(i => rec(i) && fact(rec(i))).filter(Boolean); return { land: F.every(b => Fight.lives(b).land), wet: [0, 1].filter(i => rec(i) && fact(rec(i)) && !Fight.lives(fact(rec(i))).land).map(i => rec(i).name) }; };
  const arena = () => wish && (wish === 'water' || places().land) ? wish : places().land ? 'land' : 'water';
  function sync() {
    if (!app) return; if (cast[0].auto) { const c = app.current(); cast[0].id = app.find(c) ? c : null; }
    for (const i of [0, 1]) {
      const r = rec(i), b = $('bt-' + i); if (!r) cast[i].id = null; Picker.face(b, r, 'Choose', 'Choose a creature'); b.disabled = !!job; const f = r && fact(r); $('bt-f' + i).textContent = f ? `${kilo(f.mass)}, ${metre(f.length)} long. Health ${Fight.full(f).health}, energy ${Fight.full(f).energy}${f.weak ? `. Weak spot: ${f.weak.organ}, ${f.weak.open}% exposed` : ''}` : ''; radios($('bt-w' + i), [['player', 'Player', { off: job }], ['computer', 'Computer', { off: job }]], cast[i].who, k => { cast[i].who = k; sync(); }, `Who plays the ${HOLD[i].toLowerCase()} creature`);
    }
    const p = places(); radios($('bt-place'), [['land', 'Land', { off: job || !p.land }], ['water', 'Water', { off: job }]], arena(), k => { wish = k; sync(); }, 'Where they meet'); $('bt-where').textContent = p.wet.length ? `${p.wet.join(' and ')} can only breathe under water.` : '';
    const ready = rec(0) && rec(1); $('bt-go').disabled = !ready; $('bt-go').textContent = job ? 'Stop' : 'Start battle'; $('bt-go').classList.toggle('main', !job); $('bt-run').hidden = !job; const n = ready ? [...new Set([0, 1].filter(i => !Learning.get(rec(i).text)).map(i => rec(i).name))] : []; $('bt-note').hidden = !!job; $('bt-note').textContent = !ready ? 'A battle needs two creatures.' : n.length ? `${n.join(' and ')} will first learn to use ${n.length > 1 ? 'their bodies' : 'its body'}. That takes a few seconds.` : 'Both know their moves.';
  }
  function pick(i) { menu.open({ on: $('bt-' + i), title: `Choose the ${HOLD[i].toLowerCase()} creature`, r: rec(i), done: id => { Object.assign(cast[i], { id, auto: false }); tell(''); sync(); } }); }

  // ---- learning first, then the battle
  async function go() {
    if (job) { job.stop(); job = null; tell('Stopped.'); sync(); return; } const R = [rec(0), rec(1)], my = job = { stop() { for (const t of my.tasks) t.stop(); }, tasks: [] }; Learning.halt(); tell(''); const texts = [...new Set(R.map(r => r.text))].filter(t => !Learning.get(t)), part = texts.map(() => 0);
    sync(); const show = s => { const v = part.length ? part.reduce((a, b) => a + b, 0) / part.length : 1; bar('bt-bar', v); if (s) $('bt-doing').textContent = s; }; show('Learning to use their bodies'); $('bt-busy').textContent = texts.map(t => R.find(r => r.text === t).name).join(' and ');
    try {
      my.tasks = texts.map((t, i) => Learning.teach(t, s => { part[i] = s.done; show(); })); await Promise.all(my.tasks.map(t => t.done)); if (job !== my) return; show('Walking into the arena'); await app.wait(); if (job !== my) return;
      const known = R.map(r => Learning.get(r.text)), where = arena(), st = Fight.start(known[0], known[1], where); if (!st.side.some(f => f.attacks.length)) throw Error(`Neither of them learned an attack that works ${where === 'land' ? 'on land' : 'in water'}.`); job = null; Battle.enter({ R, known, who: cast.map(c => c.who), where, quit() { app.leave(); sync(); $('bt-go').focus(); } });
    } catch (e) { my.stop(); if (job !== my && job) return; job = null; tell(e.message, true); } sync();
  }

  return {
    sync, setup: (a, b, place) => { [a, b].forEach((c, i) => { if (c) Object.assign(cast[i], { auto: false }, c); }); wish = place || null; sync(); }, open() { Battle.ready(); if (!cast[0].id) cast[0].auto = true; sync(); },
    init(a) { app = a; menu = Picker.make('bp', 'bt-main', 'battle'); for (const i of [0, 1]) $('bt-' + i).onclick = () => pick(i); $('bt-go').onclick = go; }
  };
})();
