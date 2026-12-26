// The status: a page over a map with one body on it, as large as there is room, and its numbers beside it. The map waits meanwhile. A double tap on the led creature opens it, on the Senses map (prowl.js) and on Mother's (mother.js), which has one for herself too.
// Here the player also chooses how the creature goes, if it has learned a quiet way: normally, or so that few notice. The body on the page goes that way at once. The choice holds until it is changed, and a double tap on the ground still makes it run.
const Status = (() => {
  const $ = id => document.getElementById(id), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v, map = () => Prowl.map;
  const num = v => v >= 100 ? Math.round(v).toLocaleString('en') : String(+v.toPrecision(2)), metre = v => v < .01 ? num(v * 1000) + ' mm' : v < 1 ? num(v * 100) + ' cm' : num(v) + ' m', kilo = v => v < .001 ? num(v * 1e6) + ' mg' : v < 1 ? num(v * 1000) + ' g' : v < 1000 ? num(v) + ' kg' : num(v / 1000) + ' t', whole = v => Math.round(v).toLocaleString('en');
  let app, P = null;

  // ---- the numbers: [name, words, 0 to 1 for a bar, its colour, a small line, more below it]
  const rows = L => L.map(([name, text, v, k, small, more = []]) => { const li = el('li', {}, el('span', { textContent: name }), el('b', { textContent: text })); if (k) { const b = el('div', { className: 'fillbar' }); b.dataset.k = k; b.style.setProperty('--v', (100 * clamp(v, 0, 1)).toFixed(1) + '%'); li.append(b); } li.append(...more); if (small) li.append(el('small', { textContent: small })); return li; });
  const of = (v, most) => `${whole(v)} / ${whole(most)}`;
  function numbers(r, c) { // health and energy are those of the battles. Only flying takes energy on the maps, and nothing makes thirsty
    const all = Fight.full(Motor.body(r.text)), left = c.fly ? c.fuel : 1; return [['Health', of(all.health, all.health), 1, 'health'], ['Energy', of(all.energy * left, all.energy), left, 'energy'], ['Water', '100%', 1, 'water']];
  }
  const bag = (room, n = 0, ...more) => n >= .5 ? ['Food carried', of(n, room), 0, '', '', more] : ['Food carried', of(0, room), 0, 'food']; // more: what kinds of food it is

  // ---- the page. o: name, line: the words under it, rows, senses, s: the body (sitter in prowl.js), view: where the camera starts, draw(s, place, dt): how it is drawn, if it does more than stand or go there, paint(): the map as it is now, back(): the map again, lost(): the graphics were lost
  function open(o) {
    const K = o.senses || {}; P = { ...o, cam: { ...app.cam } }; $('ms-name').textContent = o.name; $('ms-body').textContent = o.line; $('ms-rows').replaceChildren(...rows(o.rows)); $('ms-list').replaceChildren(...Senses.KINDS.filter(k => K[k]).map(k => { const i = el('i'); i.innerHTML = map().icon(k); return el('li', {}, i, el('span', { textContent: Senses.NAME[k] })); })); $('ms-ways').hidden = true;
    app.veil(420, o.paint); app.enter({ frame: sit, restore() { P.s.slot = null; o.lost(); }, view: o.view || { yaw: -.5, pitch: .17 } }); $('ms').hidden = false; $('stage').dataset.mode = 'status'; sit(0); addEventListener('keydown', quit, true); $('ms-x').focus({ preventScroll: true });
  }
  // of a creature that is led. r: its record, c: it on the map (roam.js), set: its bodies, rows: more about it than its health, energy and water
  function creature({ r, c, set, rows: more, ...o }) { const f = Womb.read(r.text); open({ ...o, r, c, set, name: r.name, line: `${metre(f.length)} long, ${kilo(f.mass)}.`, rows: [...numbers(r, c), ...(more || [bag(Womb.holds(f, Womb.plain()))])], senses: map().senses(r), s: map().sitter(set.get(0)) }); }
  function end() { const p = P; if (!p) return; P = null; removeEventListener('keydown', quit, true); if (p.s.slot) app.renderer.drop(p.s.slot); $('ms').hidden = true; } // the map is left as well
  function shut() { const p = P; if (!p) return; app.veil(420, () => sit(0)); end(); p.back(); Object.assign(app.cam, p.cam); $('view').focus({ preventScroll: true }); } // back to the map, as it was
  const quit = e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); shut(); };

  function sit(dt) {
    const { s, c, draw } = P, here = $('ms-pic'); if (draw) return draw(s, here, dt); if (c && c.quiet && !P.gait) ways(); /* it may learn while the page is open */ if (!P.gait) return map().portrait(s, here, dt, L => s.body.rig.pose(s.time, L.motion, null)); const { a, points, floor } = P.gait, { clip } = Roam.move(a.c), go = () => Player.at(clip, a.c.clock, a.n).go;
    a.c.w = app.calm() ? 0 : Math.min(1, a.c.w + dt / .4); if (!app.calm()) a.c.clock += dt; const [x, y] = go(); map().portrait(s, here, dt, L => { map().pose(a, dt, L.motion, s.time); return a.now; }, { points, opt: { go: [floor[0] + x, floor[1] + y] } }); // it goes on the spot, and the land slides away under it
  }
  // the switch, for a creature that knows a quiet way
  function ways() {
    const { c, set, s } = P, still = { ...c, size: 1, length: 1, x: 0, y: 0, alt: 0, dir: 0, seed: 0, gait: 0, clock: 0, w: 0, act: null, flight: null }, a = map().actor(still, set, 0), points = [], [x, y, g] = s.foot, look = () => points.push(...Arena.points({ skin: s.skin, bones: a.now }).map(p => [p[0] - x, p[1] - y, p[2] - g])); // points: how far it reaches either way, so that the picture stays put while it goes
    for (const soft of [false, true]) { still.soft = soft; const { clip } = Roam.move(still); for (let i = 0; i < 5; i++) { still.w = +!!i; still.clock = clip.seconds * i / 4; a.using = null; map().pose(a, 0, 0, 0); look(); } } Object.assign(still, { soft: c.soft, clock: 0, w: 0 }); a.using = null; P.gait = { a, points, floor: [0, 0] }; $('ms-ways').hidden = false; dock();
  }
  function dock() { const { c, gait } = P, box = $('ms-ways'); map().radios(box, [['walk', 'Normal'], ['quiet', 'Quiet']], c.soft ? 'quiet' : 'walk', k => choose(k === 'quiet'), 'How it goes'); [c.moves[0], c.quiet].forEach((m, i) => box.children[i].append(el('small', { textContent: m.name }))); gait.a.c.soft = c.soft; }
  function choose(soft) { const { c, gait: { a, floor } } = P; if (c.soft !== soft) { const go = () => Player.at(Roam.move(a.c).clip, a.c.clock, a.n).go, was = go(); c.soft = a.c.soft = soft; const now = go(); for (const i of [0, 1]) floor[i] += was[i] - now[i]; /* the land does not jump */ dock(); } $('ms-ways').querySelector('[aria-checked=true]').focus({ preventScroll: true }); }

  return { open, creature, bag, end, get on() { return !!P; }, get now() { return P; }, init(a) { app = a; $('ms-x').onclick = shut; } };
})();
