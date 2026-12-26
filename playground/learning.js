// The Learning panel: runs the engine in motor.js on the creature on the stage, and shows the moves it comes back with.
// Results live as long as the page is open, one set for each genome.
const Learning = (() => {
  const $ = id => document.getElementById(id), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
  const KIND = [['move', 'Getting about'], ['attack', 'Attacks'], ['defence', 'Defences'], ['eat', 'Eating']], known = new Map(); // genome text -> { result, tries }
  let app, job = null, chosen = null, shown = null;

  // ---- plain words for numbers
  const num = v => v >= 100 ? Math.round(v).toLocaleString('en') : String(+v.toPrecision(2)), speed = v => v < .1 ? num(v * 100) + ' cm/s' : num(v) + ' m/s', metre = v => v < .01 ? num(v * 1000) + ' mm' : v < 1 ? num(v * 100) + ' cm' : num(v) + ' m', joule = v => v < .001 ? num(v * 1e6) + ' µJ' : v < 1 ? num(v * 1000) + ' mJ' : v < 1000 ? num(v) + ' J' : v < 1e6 ? num(v / 1000) + ' kJ' : num(v / 1e6) + ' MJ', secs = v => v < 90 ? num(v) + ' s' : v < 5400 ? num(v / 60) + ' min' : num(v / 3600) + ' h', kilo = v => v < .001 ? num(v * 1e6) + ' mg' : v < 1 ? num(v * 1000) + ' g' : v < 1000 ? num(v) + ' kg' : num(v / 1000) + ' t';
  const best = p => { const [a, b] = [['sugar', p.sugar], ['plants', p.plant], ['meat', p.flesh]].sort((x, y) => y[1] - x[1]); return a[1] < 5 ? 'Digests little' : `Digests ${a[0]} best` + (b[1] >= 20 ? `, then ${b[0]}` : ''); };
  const where = p => [p.land && 'on land', p.water && 'in water', p.air && 'in the air', p.climb && 'on walls'].filter(Boolean), and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
  const line = m => { const p = m.params; if (m.kind === 'eat') return best(p); if (m.kind === 'attack') return `Damage ${p.damage}, ${p.type}${p.effect ? ', ' + p.effect : ''}`; if (m.kind === 'defence') return [p.block >= 10 && `Blocks ${p.block}%`, p.evade >= 10 && `Evades ${p.evade}%`, p.retaliate && `Hurts back ${p.retaliate}`, p.intimidate && `Scares ${p.intimidate}%`].filter(Boolean).slice(0, 2).join(', ') || 'Steadies the body'; if (p.distance) return `${metre(p.distance)} far, ${metre(p.height)} high`; if (p.climb) return `${speed(p.speed)} up a wall`; if (p.air) return p.sink ? `${speed(p.speed)}, sinks ${speed(p.sink)}` : `${speed(p.speed)} in the air`; return `${speed(p.speed)} ${p.water ? 'in water' : 'on land'}`; };
  // rows of [label, words] or [label, words, 0 to 100 for a bar]
  function rows(m, body) {
    const p = m.params, R = [], add = (...r) => R.push(r), pc = (n, v) => add(n, v + '%', v);
    if (m.kind === 'move') {
      add('Speed', `${speed(p.speed)}, ${num(p.speed / body.length)} lengths/s`); if (p.distance) { add('Distance', metre(p.distance)); add('Height', metre(p.height)); } if (p.sink) add('Sinks', speed(p.sink)); if (p.ratio) add('Glides', `${num(p.ratio)} m for each metre down`); if (p.needs) add('Needs', p.needs);
      add('Energy', p.perUse ? joule(p.perUse) + ' a time' : p.energy ? joule(p.energy) + ' a metre' : 'Almost none'); if (p.range) { add('Flies', `${metre(p.range)}, then it has to land`); add('Rests', secs(p.rest)); } if (p.repeats) add('In a row', p.repeats + (p.repeats > 1 ? ' times' : ' time')); else add('Lasts', p.endurance === null || p.endurance === undefined ? 'As long as it likes' : secs(p.endurance)); if (!p.breathes && p.breath) add('Air', `Holds its breath, ${secs(p.breath)}`); pc('Noise', p.noise); pc('Steadiness', p.stability);
    } else if (m.kind === 'attack') {
      add('Damage', `${p.damage}, ${p.type}`, p.damage); pc('Accuracy', p.accuracy); pc('Precision', p.precision); if (p.effect) add('Leaves it', p.effect + (/poison|burning|stuck|reeling|confused|winded/.test(p.effect) ? `, potency ${p.effectStrength}%` : ` (${p.effectStrength}%)`), p.effectStrength); add('Reach', metre(p.reach)); add('Takes', secs(p.seconds)); add('Impact', joule(p.impact)); add('Stamina', p.stamina + '%', p.stamina);
    } else if (m.kind === 'eat') { pc('Sugar', p.sugar); pc('Plants', p.plant); pc('Meat', p.flesh); add('A bite', kilo(p.bite)); if (p.belly) add('Carries', kilo(p.belly) + ' in its belly'); add('Takes', secs(p.seconds));
    } else { pc('Blocks', p.block); pc('Evades', p.evade); if (p.retaliate) add('Hurts back', String(p.retaliate), p.retaliate); if (p.intimidate) pc('Scares', p.intimidate); if (p.effect) add('Leaves it', p.effect); add('Takes', secs(p.seconds)); add('Stamina', p.stamina + '%', p.stamina); }
    return R;
  }

  // ---- the page
  const tell = (t, bad) => { $('ln-msg').textContent = t; $('ln-msg').classList.toggle('bad', !!bad); };
  function sync() { // the panel follows the creature on the stage
    if (!app) return; const c = app.current(); if (!c) return; if (job && job.text !== c.text) cancel(); if (chosen && shown !== c.text) { chosen = null; label(''); } shown = c.text;
    Picker.face($('ln-who'), c); const k = known.get(c.text), r = k && k.result;
    $('ln-body').textContent = r ? `${kilo(r.body.mass)}, ${metre(r.body.length)} long, ${r.body.legs ? r.body.legs + ' legs' : 'no legs'}. Breathes ${r.body.gills && r.body.lungs ? 'air and water' : r.body.gills ? 'water' : 'air'}.` : 'It has not learned to use its body yet.';
    const on = !!job; $('ln-go').textContent = on ? 'Stop' : r ? 'Learn body again' : 'Learn body'; $('ln-go').classList.toggle('main', !on); $('ln-run').hidden = !on; $('ln-out').hidden = on || !r; $('ln-intro').hidden = on || !!r; if (!on && r) list(r);
  }
  function list(r) {
    const box = $('ln-moves'); box.textContent = '';
    for (const [k, title] of KIND) {
      const M = r.moves.filter(m => m.kind === k), ul = el('ul'); box.append(el('h3', { textContent: title }, el('small', { textContent: M.length })), ul); if (!M.length) ul.replaceWith(el('p', { textContent: 'Nothing it tried was worth keeping.' }));
      for (const m of M) { const b = el('button', { className: 'mv' }, el('strong', { textContent: m.name }), el('span', { textContent: line(m) })), li = el('li', {}, b), on = chosen === m; b.dataset.id = m.id; b.setAttribute('aria-expanded', on); b.onclick = () => choose(chosen === m ? null : m); if (on) li.append(card(m, r)); ul.append(li); }
    }
    $('ln-no').textContent = ''; $('ln-fail').hidden = !r.failed.length; for (const f of r.failed) $('ln-no').append(el('li', {}, el('strong', { textContent: f.skill }), el('span', { textContent: f.why })));
    $('ln-sum').textContent = `${r.moves.length} moves kept out of ${r.trials.toLocaleString('en')} attempts, in ${num(r.seconds)} s.`;
  }
  function card(m, r) {
    const d = el('div', { className: 'mv-more' }), dl = el('dl'); for (const [a, b, v] of rows(m, r.body)) { const dd = el('dd', { textContent: b }); if (v !== undefined) { const bar = el('i'); bar.style.setProperty('--v', Math.max(1, Math.min(100, v)) + '%'); dd.append(bar); } dl.append(el('dt', { textContent: a }), dd); }
    const p = el('button', { id: 'ln-pause', textContent: app.paused() ? 'Play' : 'Pause' }); p.onclick = () => { app.pause(!app.paused()); p.textContent = app.paused() ? 'Play' : 'Pause'; };
    d.append(el('p', { textContent: `Works ${and(where(m.params)) || 'anywhere'}.` + (m.uses.length ? ` ${m.kind === 'move' ? 'Driven by' : 'Uses'} the ${and(m.uses)}.` : '') }), dl, el('div', { className: 'btns' }, p)); return d;
  }
  const label = (t, busy) => { const b = $('playing'); b.firstChild.textContent = t; b.hidden = !t; b.disabled = !!busy; b.setAttribute('aria-label', busy ? t : `Stop playing ${t}`); }; // on the stage, so that a move can be watched with the panel closed
  function choose(m, quiet) {
    chosen = m; const r = known.get(app.current().text).result, id = m ? m.id : document.activeElement?.dataset?.id; if (m) { app.play(m.clip); label(m.name); } else { app.stop(); label(''); } list(r); if (quiet) return; const b = id && $('ln-moves').querySelector(`[data-id="${id}"]`); if (b) { b.focus({ preventScroll: true }); if (m) b.parentNode.scrollIntoView({ block: 'nearest', behavior: app.calm() ? 'auto' : 'smooth' }); }
  }

  // ---- running the engine: in a worker where the browser allows one, otherwise in short slices between frames
  const STAGE = { analyse: 'Feeling its muscles and joints', land: 'Moving on land', water: 'Moving in water', air: 'Taking to the air', wall: 'Climbing', leap: 'Jumping', attack: 'Fighting', defence: 'Protecting itself', eat: 'Learning to eat', select: 'Choosing what to keep' };
  function run(text, seed, on, done, fail) {
    let over = false, w = null; const slices = async () => { try { const it = Motor.learn(text, { seed, live: true }); for (;;) { const t = performance.now(); let v; do { v = it.next(); if (v.done) return over || done(v.value); if (v.value.clip) break; } while (performance.now() - t < 12); if (over) return; on(v.value); await new Promise(r => setTimeout(r, 0)); if (over) return; } } catch (e) { if (!over) fail(e.message); } };
    try { let heard = false; w = new Worker(app.fresh('motor.js')); w.onmessage = ({ data: d }) => { heard = true; if (over) return; if (d.error) fail(d.error); else if (d.result) { w.terminate(); done(d.result); } else on(d.step); }; w.onerror = e => { e.preventDefault(); w.terminate(); if (over) return; if (heard) fail(e.message || 'The engine stopped.'); else { w = null; slices(); } }; w.postMessage({ text, seed, live: true }); } catch { w = null; slices(); }
    return () => { over = true; if (w) w.terminate(); };
  }
  function cancel() { if (!job) return; job.stop(); job = null; app.stop(); label(''); }
  function go() {
    if (job) { cancel(); tell('Stopped.'); sync(); return; } const c = app.current(), k = known.get(c.text) || { tries: 0 }, t0 = performance.now(); tell(''); chosen = null; app.stop(); label('');
    const ended = () => { job = null; app.stop(); label(''); };
    job = { text: c.text, stop: run(c.text, k.tries, s => {
      $('ln-bar').style.setProperty('--v', (s.done * 100).toFixed(1) + '%'); $('ln-bar').setAttribute('aria-valuenow', Math.round(s.done * 100)); $('ln-stage').textContent = STAGE[s.stage] || ''; $('ln-note').textContent = s.note + (s.best ? `. Best so far: ${s.best}` : ''); $('ln-count').textContent = `${s.trials.toLocaleString('en')} attempts`;
      if (s.clip && !app.calm()) { app.play(s.clip, { live: true }); label('Trying', true); }
    }, r => { r.seconds = (performance.now() - t0) / 1000; known.set(c.text, { result: r, tries: k.tries + 1 }); ended(); tell(`Learned ${r.moves.length} moves.`); const m = r.moves[0]; chosen = null; sync(); if (m && !app.calm()) choose(m, true); $('ln-main').scrollTop = 0; }, e => { ended(); tell('Learning stopped: ' + e, true); sync(); }) };
    $('ln-bar').style.setProperty('--v', '0%'); $('ln-stage').textContent = STAGE.analyse; $('ln-note').textContent = ''; $('ln-count').textContent = ''; sync();
  }
  // for a battle: what is known about a genome, and a way to learn it now without showing the attempts. Whatever is learned here is known in this panel too
  const get = text => { const k = known.get(text); return k && k.result || null; };
  function teach(text, on) { const t0 = performance.now(), k = known.get(text) || { tries: 0 }; let stop = () => { }; const done = new Promise((ok, no) => { stop = run(text, k.tries, on, r => { r.seconds = (performance.now() - t0) / 1000; known.set(text, { result: r, tries: k.tries + 1 }); sync(); ok(r); }, e => no(Error('Learning stopped: ' + e))); }); return { done, stop }; }
  return {
    sync, get, teach, rest() { if (chosen) choose(null, true); } /* no move is played any more */, halt() { if (job) { cancel(); sync(); } else if (chosen) choose(null, true); }, get result() { const k = app && app.current() && known.get(app.current().text); return k ? k.result : null; }, get busy() { return !!job; },
    init(a) {
      app = a; const menu = Picker.make('lp', 'ln-main', 'learning'); $('ln-who').onclick = () => menu.open({ on: $('ln-who'), title: 'Choose a creature', r: app.current(), stage: true, done: app.show }); $('ln-go').onclick = go; $('playing').onclick = () => { if (chosen) choose(null, true); };
      $('ln-copy').onclick = e => { const r = Learning.result, j = JSON.stringify(r); app.copy(j, e.currentTarget, () => { const t = $('ln-json'); t.hidden = false; t.value = j; t.select(); }); };
    }
  };
})();
