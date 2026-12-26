// The status: a page over a map with one body on it, as large as there is room, and its numbers beside it. The map waits meanwhile. A double tap on the led creature opens it, or the button with a paw, on the Senses map (prowl.js), in the biomes (trek.js) and on Mother's map (mother.js), which has one for herself too. The settings (settings.js) are a page like that, only without a body.
// Here the player also chooses how the creature goes, if it has learned a quiet way: normally, or so that few notice. The choice holds until it is changed, and a double tap on the ground still makes it run. The body on the page only stands there.
const Status = (() => {
  const $ = id => document.getElementById(id), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v, map = () => Prowl.map;
  const whole = v => Math.round(v).toLocaleString('en');
  let app, P = null;

  // ---- the numbers: [name, words, 0 to 1 for a bar, its colour, a small line, more below it]
  const rows = L => L.map(([name, text, v, k, small, more = []]) => { const li = el('li', {}, el('span', { textContent: name }), el('b', { textContent: text })); if (k) { const b = el('div', { className: 'fillbar' }); b.dataset.k = k; b.style.setProperty('--v', (100 * clamp(v, 0, 1)).toFixed(1) + '%'); li.append(b); } li.append(...more); if (small) li.append(el('small', { textContent: small })); return li; });
  const of = (v, most) => `${whole(v)} / ${whole(most)}`;
  function numbers(r, energy, water) { // health and energy are those of the battles. energy, water: how much of it is left, 0 to 1
    const all = Fight.full(Motor.body(r.text)); return [['Health', of(all.health, all.health), 1, 'health'], ['Energy', of(all.energy * energy, all.energy), energy, 'energy'], ['Water', Math.round(100 * water) + '%', water, 'water']];
  }
  // food as a bar with one part for each kind it is made of. L: how much of each, most: how much would fill the bar. On this page each part says what it is when it is tapped, as the icons of change.js do
  const blend = (L, most = Womb.sum(L)) => el('div', { className: 'blend' }, ...L.map((v, i) => { const p = el('i'); p.dataset.k = Womb.KINDS[i]; p.style.width = (100 * v / (most || 1)).toFixed(2) + '%'; p.hidden = !(v > .004 * most); return p; }));
  const food = (L, most) => { const b = blend(L, most), n = Womb.split(Math.round(Womb.sum(L)), L); Womb.KINDS.forEach((k, i) => { const p = b.children[i]; if (p.hidden) return; p.tabIndex = 0; p.setAttribute('role', 'img'); p.setAttribute('aria-label', `${k[0].toUpperCase() + k.slice(1)}: ${n[i] ? whole(n[i]) : 'less than 1'}`); }); return b; };
  const bag = (room, L = [0, 0, 0, 0], name = 'Food carried') => [name, of(Womb.sum(L), room), 0, '', '', [food(L, room)]];

  // ---- the page. o: name, rows, acts: buttons under them, for what this body can do besides going somewhere, s: the body (sitter in prowl.js), if there is one, view: where the camera starts, draw(s, place, dt): how it is drawn, if it does more than stand there, paint(): the map as it is now, back(): the map again, lost(): the graphics were lost, ui: light or dark, if the map has a light of its own, item: more about how the body is drawn (cast in renderer.js), under(): whether something lies over the page and takes the keys, tap: what a tap on the picture does
  function open(o) {
    P = { ...o, cam: { ...app.cam } }; $('ms-name').textContent = o.name; $('ms-rows').replaceChildren(...rows(o.rows)); $('ms-acts').replaceChildren(...(o.acts || [])); $('ms-acts').hidden = !o.acts; $('ms-ways').hidden = true; $('ms').toggleAttribute('data-plain', !o.s);
    app.veil(420, o.paint); if (o.ui) $('stage').dataset.ui = o.ui; app.enter({ frame: sit, restore() { if (P.s) P.s.slot = null; o.lost(); }, view: o.view || { yaw: -.5, pitch: .17 }, tap: o.tap }); $('ms').hidden = false; $('stage').dataset.mode = 'status'; sit(0); addEventListener('keydown', quit, true); $('ms-x').focus({ preventScroll: true });
  }
  // of a creature that is led. r: its record, c: it on the map (roam.js), set: its bodies, rows: more about it than its health, energy and water. On most maps only flying takes energy, and nothing makes thirsty
  function creature({ r, c, set, rows: more, energy = c.fly ? c.fuel : 1, water = 1, ...o }) { open({ ...o, c, name: r.name, rows: [...numbers(r, energy, water), ...(more || [bag(Womb.holds(Womb.read(r.text), Womb.plain()))])], s: map().sitter(set.get(0)) }); }
  function end() { const p = P; if (!p) return; P = null; Change.hush(); removeEventListener('keydown', quit, true); if (p.s && p.s.slot) app.renderer.drop(p.s.slot); $('ms').hidden = true; } // the map is left as well
  function shut() { const p = P; if (!p) return; app.veil(420, () => sit(0)); end(); p.back(); Object.assign(app.cam, p.cam); $('view').focus({ preventScroll: true }); } // back to the map, as it was
  const quit = e => { if (e.key !== 'Escape' || P.under && P.under()) return; e.preventDefault(); e.stopImmediatePropagation(); shut(); };

  function sit(dt) {
    const { s, c, draw } = P, here = $('ms-pic'); if (!s) return map().blank(); if (draw) return draw(s, here, dt); if (c && c.quiet && $('ms-ways').hidden) { $('ms-ways').hidden = false; dock(); } /* it may learn while the page is open */
    map().portrait(s, here, dt, L => s.body.rig.pose(s.time, L.motion, c && c.bulk ? { w: 0, bulk: c.bulk } : null), { item: P.item }); // it stands there, with a round belly if it has eaten
  }
  // the switch, for a creature that knows a quiet way
  function dock() { const { c } = P, box = $('ms-ways'); map().radios(box, [['walk', 'Normal'], ['quiet', 'Quiet']], c.soft ? 'quiet' : 'walk', k => { c.soft = k === 'quiet'; dock(); box.querySelector('[aria-checked=true]').focus({ preventScroll: true }); }, 'How it goes'); [c.moves[0], c.quiet].forEach((m, i) => box.children[i].append(el('small', { textContent: m.name }))); }

  return { open, creature, blend, bag, list: L => $('ms-rows').replaceChildren(...rows(L)) /* other numbers on the open page */, end, shut, get on() { return !!P; }, get now() { return P; }, init(a) { app = a; $('ms-x').onclick = shut; $('ms-rows').onclick = e => Change.tap($('ms-rows'), e); } };
})();
