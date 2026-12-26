// The Senses panel and the map on the stage: choosing the creature to lead, walking it over the grid, and showing the others in one of two ways: as they are, or as this creature notices them.
// What can be noticed is decided in senses.js and what happens on the map in roam.js. Here it is only drawn: bodies by the renderer, cues on the flat layer over the picture.
// The grid is only a backdrop. Every cue is a mark of its own that lies on the land or stands over it, so that it can be used on any map, whatever its ground looks like.
const Prowl = (() => {
  const $ = id => document.getElementById(id), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, out = t => 1 - (1 - clamp(t, 0, 1)) ** 3, TAU = Math.PI * 2;
  const num = v => v >= 100 ? Math.round(v).toLocaleString('en') : String(+v.toPrecision(2)), metre = v => v < .01 ? num(v * 1000) + ' mm' : v < 1 ? num(v * 100) + ' cm' : num(v) + ' m', kilo = v => v < .001 ? num(v * 1e6) + ' mg' : v < 1 ? num(v * 1000) + ' g' : v < 1000 ? num(v) + ' kg' : num(v / 1000) + ' t', volume = v => v >= 80 ? 'very loud' : v >= 60 ? 'loud' : v >= 40 ? 'audible' : v >= 15 ? 'quiet' : 'silent';
  let app, job = null, B = null, group = null, stock = null; const facts = new Map();
  const fact = r => { if (!facts.has(r.text)) { let b = null, dev = null, s = {}; try { dev = Genome.develop(Genome.parse(r.text)); s = Senses.read(dev); b = Motor.body(r.text); } catch { } facts.set(r.text, { body: b, dev, senses: s }); } return facts.get(r.text); };
  const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${Change.ICON[k].map(p => p[1] === ':' ? `<path d="${p.slice(2)}"${p[0] === 'f' ? ' fill="currentColor"' : ''}/>` : `<path d="${p}"/>`).join('')}</svg>`;

  // ---- the panel
  const tell = (t, bad) => { $('sn-msg').textContent = t; $('sn-msg').classList.toggle('bad', !!bad); };
  const built = f => f.body ? `${kilo(f.body.mass)}, ${metre(f.body.length)} long.` : '';
  const organs = (senses, name) => { const K = Senses.KINDS.filter(k => senses[k]); return K.length ? K.map((k, n) => { const i = el('i'), li = el('li', {}, i, el('span', {}, el('strong', { textContent: name(k) }), el('small', { textContent: Senses.say(senses[k]).replace(/^./, c => c.toUpperCase()) }))); i.innerHTML = icon(k); li.style.setProperty('--i', n); return li; }) : [el('li', {}, el('span', { textContent: 'It has no sense organs at all.' }))]; };
  function sync() {
    if (!app || !app.record()) return; const r = app.record(), f = fact(r); Picker.face($('sn-who'), r); $('sn-body').textContent = built(f);
    $('sn-note').textContent = Learning.get(r.text) ? 'It knows how to walk.' : 'It will first learn to use its body. That takes a few seconds.';
    if (group && !$('sn-wild').children.length) $('sn-wild').replaceChildren(...group.map(g => { const c = app.find(g.id), m = [...g.moves, ...(g.fly ? [g.fly] : [])].reduce((a, b) => b.loud > a.loud ? b : a); return el('li', {}, el('span', { textContent: c.name }), el('small', { textContent: `${kilo(g.mass)}, ${volume(m.loud)}` })); }));
  }

  // ---- what has to be ready first: the group and its bodies, and the way of walking of the creature that is led
  async function load() { // wild.json: who walks there, with the moves they have learned (tools/wild.js)
    if (group) return group; const r = await fetch(app.fresh('wild.json')).catch(() => ({ ok: false })); if (!r.ok) throw Error('The other creatures did not load. Try again.'); const all = await r.json(); return group = all.filter(g => app.find(g.id)).map(g => { const c = app.find(g.id), dev = fact(c).dev; return { ...g, name: c.name, text: c.text, scent: Senses.scent(dev, g.shade), zap: dev.orgs.some(o => o.type === 'zap') }; });
  }
  const bodies = (r, L) => Detail.set(share => Body.build(Genome.develop(Genome.parse(r.text), { curl: L.pose > .5 && !app.plain(r) }), { ...L, lod: share }));
  async function go() {
    if (job) return; const r = app.record(), my = job = { stop() { if (my.task) my.task.stop(); } }; Learning.halt(); tell('');
    try {
      const L = app.base(), key = [L.blend, L.flow, L.pose, L.xray > .01].join(), mine = bodies(r, L); show(r, mine); const part = [Learning.get(r.text) ? 1 : 0, 0], tick = () => { if (S) { S.done = .7 * part[0] + .3 * part[1]; S.doing = part[0] < 1 ? 'It learns to use its body' : 'The others take their places'; } }; tick();
      const learned = part[0] ? Learning.get(r.text) : (my.task = Learning.teach(r.text, s => { part[0] = Math.min(.99, s.done); if (job === my) tick(); })).done.then(x => { part[0] = 1; if (job === my) tick(); return x; }); if (learned.catch) learned.catch(() => { });
      const G = await load(); if (job !== my) return; if (!stock || stock.key !== key) stock = { key, sets: G.map(g => bodies(app.find(g.id), L)) }; const all = [...stock.sets, mine], todo = all.flatMap(s => Detail.LEVELS.map((_, i) => [s, i])).filter(([s, i]) => !s.has(i) && i); // the others are seen from afar, so they are made without the finest level
      let since = performance.now(), rest = 12; for (const [i, [s, l]] of todo.entries()) { if (performance.now() - since > rest) { part[1] = i / todo.length; tick(); const t = performance.now(); await app.wait(); if (job !== my) return; since = performance.now(); rest = Math.max(12, (since - t) / 2); } s.get(l); } part[1] = 1; tick(); // a little of it between two pictures, so that the creature goes on moving
      const known = await learned; while (job === my && performance.now() - S.from < HOLD * 1000) await app.wait(); if (job !== my) return; await new Promise(ready); if (job !== my) return; job = null; app.veil(600, () => stand(0)); hide(true); enter(r, known, G, mine);
    } catch (e) { my.stop(); if (job !== my) return; cancel(); tell(e.message, true); }
  }

  // ---- on the way in: the creature that is led stands on the bare land beside a list of its sense organs, while it learns to use its body and the others are made. After that, and HOLD seconds at the least, it waits for a tap, like the picture of a birth
  const HOLD = 2; let S = null;
  function show(r, mine) {
    const f = fact(r); S = { ...sitter(mine.get(0)), go: null /* what a tap does, once everything is ready */, done: 0, doing: '', from: Infinity /* when it was first drawn */ };
    $('pi-name').textContent = r.name; $('pi-body').textContent = built(f); $('pi-list').replaceChildren(...organs(f.senses, k => Senses.count(f.senses[k]))); app.veil(420); app.enter({ frame: stand, restore() { S.slot = null; }, view: { yaw: -.5, pitch: .17 }, tap: on }); delete $('pi').dataset.ready; $('pi').getAnimations().forEach(a => a.cancel()); $('pi').hidden = false; $('stage').dataset.mode = 'prowl'; addEventListener('keydown', quit, true); $('pi-name').focus({ preventScroll: true });
  }
  function stand(dt) {
    const s = S, now = performance.now(); if (s.from === Infinity) s.from = now;
    const done = Math.round(100 * Math.min(s.done, (now - s.from) / HOLD / 1000)); $('pi-bar').style.setProperty('--v', done + '%'); $('pi-bar').setAttribute('aria-valuenow', done); if ($('pi-doing').textContent !== s.doing) $('pi-doing').textContent = s.doing; portrait(s, $('pi-pic'), dt, L => s.body.rig.pose(s.time, L.motion, null));
  }
  // one body by itself on the bare land. foot: the point of it that stands on the ground, count: its bones
  function sitter(body, foot = [body.center[0], body.center[1], body.ground], count = body.rig.count) { return { body, foot, n: 12 * count, slot: null, bones: new Float32Array(3840), time: 0, dist: 0, pan: [0, 0], sway: .5, skin: Arena.skinOf(body).filter(s => !(s[2] < foot[2] - .02 * body.radius)), big: Math.max(...body.hull.filter(p => p[2] >= foot[2] - .02 * body.radius).map(p => Math.hypot(...p.map((v, i) => v - foot[i])))) }; }
  function portrait(s, place, dt, pose, more = {}) { // place: the part of the page that it fills. more: { item: for the body, opt: for the land, cast: others with it }. Returns the flat layer over the picture
    const R = app.renderer, v = $('view'), W = v.clientWidth, H = v.clientHeight, asp = W / H, L = bare(app.base()), { pitch, zoom } = app.cam, yaw = app.cam.yaw - (app.calm() ? 0 : s.sway * Math.sin(.6 * s.time)) /* it is seen a little more from the front, then from the side again */, [x, y, g] = s.foot; s.time += dt; if (!s.slot) R.load(s.slot = R.slot(), s.body);
    const raw = pose(L); for (let i = 0; i < s.n; i += 12) { for (let j = 0; j < 12; j++) s.bones[i + j] = raw[i + j]; s.bones[i + 3] -= x; s.bones[i + 7] -= y; s.bones[i + 11] -= g; }
    // it fills the place that the page leaves free for it, however long or tall it looks from this side. What is near looks larger, so this is found step by step, from where it was in the last picture. X and Y: from -1 to 1 over the picture
    const q = v.getBoundingClientRect(), b = place.getBoundingClientRect(), tx = LINE * Math.max(asp, 1), ty = tx / asp, C = Math.cos(yaw), Q = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), P = Arena.points(s).map(([x, y, z]) => { const d = Q * x - C * y; return [C * x + Q * y, z * cp - d * sp, d * cp + z * sp]; }), X = 2 * (b.left + b.width / 2 - q.left) / W - 1, Y = 1 - 2 * (b.top + b.height / 2 - q.top) / H;
    const top = Math.max(...P.map(p => p[2])); for (let i = 0, go = true; go && i < 80; i++) { // short steps: a shift moves what is near more than what is far, and with full steps a snake that comes towards the viewer swings from side to side
      const D = s.dist ||= 6 * s.big, m = [1e9, -1e9, 1e9, -1e9]; for (const [x, y, z] of P) { const u = (x + s.pan[0]) / tx / (D - z), w = (y + s.pan[1]) / ty / (D - z); m[0] = Math.min(m[0], u); m[1] = Math.max(m[1], u); m[2] = Math.min(m[2], w); m[3] = Math.max(m[3], w); }
      const a = X - (m[0] + m[1]) / 2, c = Y - (m[2] + m[3]) / 2; s.dist = Math.max(top + s.big, D * Math.max((m[1] - m[0]) * W / b.width / 1.8, (m[3] - m[2]) * H / b.height / 1.76) ** .5); s.pan[0] += a * tx * (D - top); s.pan[1] += c * ty * (D - top); go = Math.abs(a) + Math.abs(c) + Math.abs(s.dist / D - 1) > .002;
    }
    const dist = s.dist * zoom; app.draw({ cam: { yaw, pitch, dist, at: [0, 0, 0], pan: s.pan.map(v => v * zoom) }, opt: { full: s.dist, scale: s.body.radius, base: [0, 0, s.body.center[2] - g], reach: 1.1 * s.big, near: more.opt && more.opt.soil ? .1 * dist /* the land in front of it hides what is below */ : Math.max(.03 * dist, dist - 1.4 * s.big), far: dist + 1.6 * s.big, ...more.opt } }, L, [{ slot: s.slot, bones: s.bones, ...more.item }, ...(more.cast || [])]); return app.layer();
  }
  function blank() { app.draw({ cam: { yaw: 0, pitch: .2, dist: 9, at: [0, 0, 0], pan: [0, 0] }, opt: { full: 9, scale: 1, base: [0, 0, 0], reach: 1, near: .3, far: 12 } }, bare(app.base()), []); app.layer(); } // the same background with nobody on it
  function ready(go) { S.go = go; $('pi').dataset.ready = ''; if (document.activeElement === $('pi-name')) $('pi-next').focus({ preventScroll: true }); }
  function on() { if (S && S.go) { const go = S.go; S.go = null; go(); } }
  function hide(fade) { const s = S, p = $('pi'); S = null; removeEventListener('keydown', quit, true); if (s.slot) app.renderer.drop(s.slot); if (fade && !app.calm()) p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 350, easing: 'ease-out' }).onfinish = () => { p.hidden = true; }; else p.hidden = true; }
  function cancel() { if (!job) return; job.stop(); if (S) { hide(); delete $('stage').dataset.mode; app.leave(); } job = null; sync(); $('sn-go').focus(); } // back to the panel, with the same creature still chosen
  const quit = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); } else if (/^(Enter| )$/.test(e.key) && e.target !== $('pi-stop')) { e.preventDefault(); if (!e.repeat) on(); } };

  // the style of the viewer, on a plain without anything on it
  const bare = L => { const dark = $('stage').dataset.ui === 'dark'; return { ...L, bg: 0, bgA: L.groundCol.map((g, i) => dark ? L.bgA[i] : lerp(g, L.bg === 4 ? g : 1, L.bg === 4 ? 0 : .42)), earth: 0, grass: 0, blades: 0, neon: 0, pebbles: 0, violet: 0, dof: 0, vignette: Math.min(L.vignette, .12), bloom: Math.min(L.bloom, .5) }; };

  // ---- on the map
  // seen without perspective and always from the same height angle, as in a strategy game. TALL: cells from the top of the screen to the bottom, WIDE: from side to side on an upright one, both at zoom 1. FACE: the way the led creature looks at first, half towards the viewer and to the left
  const VIEW = { yaw: -1.02, pitch: 35 * Math.PI / 180, zoom: 1 }, FACE = Math.PI, TALL = 11, WIDE = 9.5, NEAR = Math.log(.5), FAR = Math.log(1.25), STRETCH = .3, MODES = [['world', 'World'], ['senses', 'Senses']], LINE = Math.tan(13 * Math.PI / 180);
  const actor = (c, set, n) => { const body = set.got.find(Boolean); return { c, set, slots: [], level: undefined, body, rig: body.rig, n: body.rig.count, loose: Player.loose(body.rig), bones: new Float32Array(3840), now: new Float32Array(3840), old: new Float32Array(3840), pass: 0, M: null, k: c.size / c.length, using: null, sprite: null, near: false, glow: 0, i: n }; };
  function enter(r, known, G, mine) {
    const f = fact(r), senses = f.senses, w = Roam.start({ id: r.id, name: r.name, text: r.text, mass: known.body.mass, length: known.body.length, moves: Roam.gaits(known), fly: Roam.wings(known), quiet: Roam.quiet(known), odds: 0, scent: Senses.scent(f.dev), zap: false }, senses, G), me = actor(w.me, mine, 0); w.me.dir = Senses.near(w.me.dir + FACE - Roam.head(w.me)); app.enter(stage());
    B = { r, w, me, all: [me, ...w.wild.map((c, i) => actor(c, stock.sets[i], i + 1))], mode: 'senses', solo: null, order: {}, cubes: [], keys: new Set(), at: [w.me.x, w.me.y], ray: null, time: 0, moved: false, zoom: lens(NEAR, FAR) }; for (const a of B.all) { const { hull, ground } = a.body; a.c.tall = (Math.max(...hull.map(p => p[2])) - ground) * a.k; } for (const c of w.blocks) c.fade = 1; restore(); $('pw').hidden = $('pw-me').hidden = false; $('stage').dataset.mode = 'prowl'; dock(); addEventListener('keydown', key, true); addEventListener('keyup', key, true); addEventListener('blur', drop); $('view').focus({ preventScroll: true });
  }
  const stage = () => ({ frame, restore, view: VIEW, tap, zoom: k => B.zoom.by(k) });
  function restore() { for (const a of B.all) a.slots = []; }
  function slot(a, dots) { const R = app.renderer, i = a.set.near(a.level = Detail.pick(dots, a.level)); if (!a.slots[i]) R.load(a.slots[i] = R.slot(), a.set.get(i)); a.used = i; return a.slots[i]; } // the body with as much detail as its size on the screen needs
  function leave() { if (!B) return; Status.end(); const b = B; B = null; removeEventListener('keydown', key, true); removeEventListener('keyup', key, true); removeEventListener('blur', drop); for (const a of b.all) for (const s of a.slots) if (s) app.renderer.drop(s); $('pw').hidden = $('pw-me').hidden = true; delete $('stage').dataset.mode; app.leave(); sync(); $('sn-go').focus(); }

  // the controls: which of the two views, and which of the senses
  function radios(box, items, now, pick, label) { box.replaceChildren(...items.map(([k, t, i]) => { const b = el('button'); b.innerHTML = i || ''; b.append(el('span', { textContent: t })); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', k === now); b.tabIndex = k === now ? 0 : -1; b.dataset.k = k; b.onclick = () => pick(k); return b; })); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', label); box.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = items[(items.findIndex(i => i[0] === now) + d + items.length) % items.length][0]; pick(n); box.querySelector(`[data-k=${n}]`).focus(); }; }
  function dock() {
    const b = B, K = Senses.KINDS.filter(k => b.w.senses[k]), senses = b.mode === 'senses'; radios($('pw-mode'), MODES, b.mode, k => setMode(k), 'What is shown'); $('pw-kinds').hidden = !senses || K.length < 2; radios($('pw-kinds'), [['all', 'All'], ...K.map(k => [k, Senses.NAME[k], icon(k)])], b.solo || 'all', k => { b.solo = k === 'all' || k === b.solo ? null : k; dock(); $('pw-kinds').querySelector('[aria-checked=true]').focus({ preventScroll: true }); }, 'Which sense');
    const only = b.solo || (K.length === 1 ? K[0] : null); $('pw-say').hidden = !!b.quiet; $('pw-say').firstElementChild.textContent = !b.moved ? b.w.me.fly && !b.w.me.soft ? matchMedia('(pointer:fine)').matches ? `Click inside the ring to fly there, outside it to walk${runs() ? ', twice to run' : ''}. Flying is tiring, and it rests on the ground. Or use W\u00a0A\u00a0S\u00a0D, and F to fly ahead. Drag to turn the view, scroll to zoom.` : `Tap inside the ring to fly there, outside it to walk${runs() ? ', twice to run' : ''}. Flying is tiring, and it rests on the ground. Drag to turn the view, pinch to zoom.` : matchMedia('(pointer:fine)').matches ? `Click on the ground to walk there${runs() ? ', double-click to run' : ''}. Or use W\u00a0A\u00a0S\u00a0D${runs() ? ', with Shift to run' : ''}. Drag to turn the view, scroll to zoom.` : `Tap the ground to walk there${runs() ? ', tap twice to run' : ''}. Drag to turn the view, pinch to zoom.` : !senses ? 'Everything that is really there.' : only ? Senses.CUE[only] : `The ${b.r.name} knows the layout of the map and only needs to sense other creatures.`;
  }
  function hush() { B.quiet = true; $('pw-say').hidden = true; $('view').focus({ preventScroll: true }); } // the text goes away, until the map is entered again
  function setMode(k) { const b = B; if (!b || b.mode === k) return; app.veil(420, () => paint(0)); b.mode = k; dock(); $('pw-mode').querySelector('[aria-checked=true]').focus({ preventScroll: true }); app.touch(); }

  // walking: a tap on the ground, or keys held down
  const KEYS = { w: [0, 1], a: [-1, 0], s: [0, -1], d: [1, 0], arrowup: [0, 1], arrowleft: [-1, 0], arrowdown: [0, -1], arrowright: [1, 0] };
  function key(e) {
    if (!B || Status.on || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), group = e.target.closest && e.target.closest('[role=radiogroup]'); if (e.type === 'keydown' && k === 'escape') { e.preventDefault(); return leave(); } if (e.type === 'keydown' && k === ' ' && !(e.target instanceof HTMLButtonElement) && !e.repeat) { e.preventDefault(); setMode(B.mode === 'world' ? 'senses' : 'world'); return; }
    if (k === 'enter' && e.type === 'keydown' && !e.repeat && e.target === $('view')) { e.preventDefault(); return status(); }
    if (k === 'shift' && B.keys.size) B.order.run = e.type === 'keydown' && runs();
    if (k === 'f' && e.type === 'keydown' && !e.repeat && B.w.me.fly && !B.w.me.soft) { const p = Roam.ahead(B.w, B.w.me); if (p) { e.preventDefault(); order(p, false); } return; }
    if (!KEYS[k] || group && k.startsWith('arrow')) return; if (e.type === 'keyup') { B.keys.delete(k); return; } e.preventDefault(); e.stopPropagation(); B.keys.add(k); B.order.go = null; B.order.run = e.shiftKey && runs(); began();
  }
  const runs = () => B.w.me.moves.length > 1, drop = () => { if (B) B.keys.clear(); }, began = () => { if (!B.moved) { B.moved = true; setTimeout(() => { if (B) dock(); }, 1800); } };
  function ground(ray, cubes, x, y) { // the place on the land under a point of the screen. On a cube it is the place where the cube is met, and from there Roam.reach leads to its foot
    const p = under(ray, x, y), { back } = ray, h = 4 / back[2], top = [p[0] + back[0] * h, p[1] + back[1] * h, 4], end = [...p, 0]; let first = 2; for (const c of cubes) { if (c.fade < .9) continue; const t = Roam.enters(top, end, [[c.x, c.x + c.n], [c.y, c.y + c.n], [0, c.n]]); if (t !== null && t < first) first = t; } return first > 1 ? p : [0, 1].map(i => lerp(top[i], end[i], first));
  }
  function under({ at, right, up, back, hx, hy, W, H }, x, y) { const u = (x / W * 2 - 1) * hx, v = (1 - y / H * 2) * hy, t = v * up[2] / back[2]; return [at[0] + right[0] * u + up[0] * v - back[0] * t, at[1] + right[1] * u + up[1] * v - back[1] * t]; }
  function order(p, run) { B.order.go = p; B.order.run = run; B.mark = { p, t: B.time }; began(); }
  // who is at this point of the screen: the led creature?
  const hit = (ray, c, x, y) => { const q = app.renderer.project([c.x, c.y, c.alt + .3 * c.size], ray.W, ray.H); return Math.hypot(q[0] - x, q[1] - y) < Math.max(26, .5 * c.size * ray.u); };
  function status() { drop(); Status.creature({ r: B.r, c: B.w.me, set: B.me.set, paint: () => paint(0), lost: restore, back() { app.enter(stage()); $('stage').dataset.mode = 'prowl'; dock(); } }); }
  function tap(x, y, t) { // once: walk there. Twice: run there. It sets off at the first tap already, and the second only makes it faster. Who can fly does so if the place is inside its ring (crossing in roam.js). Twice on the led creature: its status. Once on it does nothing, since it stands there already
    if (!B || !B.ray) return; const l = B.tapped, me = hit(B.ray, B.w.me, x, y), twice = l && t - l.t < 400 && Math.hypot(x - l.x, y - l.y) < 40; if (twice && l.me) { B.tapped = null; return status(); } B.tapped = { x, y, t, me }; if (me) return; const p = ground(B.ray, B.cubes, x, y), e = Roam.HALF - .5; order(Roam.reach(B.w, B.w.me, [clamp(p[0], -e, e), clamp(p[1], -e, e)]), runs() && !!twice); $('view').focus({ preventScroll: true }); }

  // the zoom is elastic. What the hand asks for (aim) may go past the limits, but the picture follows it less and less, and springs back once the hand lets go. All in logarithms, so that near and far feel the same
  const lens = (least, most) => ({ aim: 0, at: 0, set: 1,
    by(k) { const m = app.calm() ? 0 : 1.2; this.aim = clamp(this.aim + Math.log(k), least - m, most + m); },
    follow(dt) {
      const z = this, cam = app.cam, held = app.pinched; if (cam.zoom !== z.set) z.aim = z.at = Math.log(cam.zoom); // the camera was put back to its start
      const end = clamp(z.aim, least, most); let over = z.aim - end; if (over && !held) { over *= Math.exp(-5 * dt); if (Math.abs(over) < .004) over = 0; z.aim = end + over; }
      const to = end + Math.sign(over) * STRETCH * (1 - 1 / (1 + .55 * Math.abs(over) / STRETCH)); z.at += (to - z.at) * (1 - Math.exp(-(held ? 40 : 13) * dt)); if (Math.abs(to - z.at) < 1e-4) z.at = to; cam.zoom = z.set = Math.exp(z.at);
    }
  });

  // ---- the map as a picture. Whatever is played on it uses these (mother.js does too)
  // the camera above the place at. A cell is always as large as it is on a map that fills the screen, also where a panel leaves only a part of it. hx and hy: half the width and height of the picture in cells, u: how long a cell is on the screen, far: from the middle to a corner, over the land
  function sight(at) {
    const v = $('view'), a = $('app'), W = v.clientWidth, H = v.clientHeight, asp = W / H, cell = a.clientWidth < a.clientHeight ? a.clientWidth / WIDE : a.clientHeight / TALL, { yaw, zoom } = app.cam, pitch = VIEW.pitch, base = Math.min(W, H) / cell / 2 / LINE, dist = base * zoom, hx = LINE * Math.max(asp, 1) * dist, hy = hx / asp, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), back = [sy * cp, -cy * cp, sp], right = [cy, sy, 0], up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
    return { at, right, up, back, hx, hy, W, H, yaw, pitch, base, dist, cp, sp, u: W / 2 / hx, far: Math.hypot(hx, hy / sp) };
  }
  const land = L => ({ ...bare(L), ao: 0, inkWidth: L.inkWidth * .62 }); // the bare land as the map draws it
  // draws the grid with its cubes and the bodies in cast, and says which cubes are in the picture, or near enough to throw a shadow into it. body: points of the led creature. A cube that hides one of them lets it shine through. high: how far anything reaches up
  function picture(ray, L0, L, dark, blocks, body, dt, cast, more, high = 7) {
    const { at, back, yaw, pitch, dist, base, far, cp } = ray, cubes = blocks.filter(c => !c.home && Math.hypot(c.x + c.n / 2 - at[0], c.y + c.n / 2 - at[1]) < far + 6), solid = [], clear = []; for (const c of cubes) { const box = [[c.x, c.x + c.n], [c.y, c.y + c.n], [0, c.n]], hides = body.some(p => Roam.enters(p, p.map((v, i) => v + 12 * back[i]), box) !== null); c.fade = clamp(c.fade + (hides ? -dt : dt) / .25, 0, 1); (c.fade < 1 ? clear : solid).push(c.x, c.y, c.n, lerp(.26, 1, ease(c.fade))); }
    const pale = L.bgA.reduce((a, b) => a + b, 0) / 3, stone = L.bgA.map((v, i) => dark ? lerp(lerp(v, pale, .4), 1, .22) : lerp(v, pale, .55) * [.935, .957, .985][i] * (1 - .1 * L0.tintAmt)), /* the cubes: close to the colour of the ground, so that they do not stand out */ wide = Math.max(12, far * .5); app.draw({ cam: { yaw, pitch, dist, at, pan: [0, 0], flat: true }, opt: { full: base * .75, scale: wide, base: at, reach: Math.min(1.9 * far, 60), near: dist - far * cp - high, far: dist + far * cp + high, blocks: { solid: new Float32Array(solid), n: solid.length / 4, clear: new Float32Array(clear), m: clear.length / 4, col: stone }, grid: { half: Roam.HALF, col: dark ? [.55, .68, .76] : L.inkCol }, ...more } }, L, cast); return cubes;
  }
  // the mark on the land where an order leads, for picture. big: how large its rings are, 1 at rest
  // It is one ring for walking, two for running and a ring of dots for going quietly. c: who goes there
  const goal = (order, dark, big = 1, c = null) => order.go ? { at: [order.go[0], order.go[1], big, order.run ? 1 : c && Roam.sneaks({ ...c, gait: 0 }) ? -1 : 0], col: dark ? [.93, .96, .96] : [.2, .15, .18] } : null;
  // the ring around who can fly: as far as it gets now. It goes when the creature takes off, and after the landing it grows back with its strength. Nothing for the others
  function ring(c, dark, dt) { if (!c.fly) return null; const r = Roam.far(c), to = c.flight || c.soft /* it stays on the ground */ ? 0 : ease((r / Roam.least(c) - .8) / .5); c.halo = clamp((c.halo || 0) + clamp(to - (c.halo || 0), -dt / .25, dt / .25), 0, 1); if (!c.flight) c.rim = r; return c.halo > 0 ? { at: [c.flight ? c.flight.from[0] : c.x, c.flight ? c.flight.from[1] : c.y, c.rim, c.halo], col: dark ? [.93, .96, .96] : [.2, .15, .18] } : null; }
  const middle = c => { const h = Roam.head(c); return [-.3, 0, .3].flatMap(s => [.15, .8].map(z => [c.x + Math.cos(h) * s * c.size, c.y + Math.sin(h) * s * c.size, c.alt + z * c.tall])); }; // a few points of a creature

  // what the led creature takes in, over its back: a drop for water and an apple for food, as full as it is. x, y: the middle on the screen, shown: 0 to 1, dire: 0 to 1, red and larger, when there is hardly any left
  const BADGE = { water: ['#3f8fb5', -1.75, g => { const r = 9; g.moveTo(0, -1.75 * r); g.bezierCurveTo(.3 * r, -1.05 * r, r, -.45 * r, r, .15 * r); g.arc(0, .15 * r, r, 0, Math.PI); g.bezierCurveTo(-r, -.45 * r, -.3 * r, -1.05 * r, 0, -1.75 * r); g.closePath(); }], food: ['#a93a5e', -1.05, g => { const r = 9; g.moveTo(0, -.85 * r); g.quadraticCurveTo(.05 * r, -1.5 * r, .5 * r, -1.75 * r); g.moveTo(0, -.85 * r); g.bezierCurveTo(.75 * r, -1.25 * r, 1.15 * r, -.5 * r, 1.05 * r, .1 * r); g.bezierCurveTo(.95 * r, .85 * r, .4 * r, 1.15 * r, 0, 1.15 * r); g.bezierCurveTo(-.4 * r, 1.15 * r, -.95 * r, .85 * r, -1.05 * r, .1 * r); g.bezierCurveTo(-1.15 * r, -.5 * r, -.75 * r, -1.25 * r, 0, -.85 * r); }] };
  function badge(g, x, y, what, shown, full, dire = 0) {
    if (!shown) return; const r = 9, [col, top, shape] = BADGE[what], path = () => { g.beginPath(); shape(g); }; g.save(); g.setLineDash([]); g.globalAlpha = ease(shown); g.translate(x, y); g.scale(1 + .14 * dire, 1 + .14 * dire); path(); g.fillStyle = 'rgba(250,246,232,.86)'; g.fill(); g.save(); g.clip(); g.fillStyle = dire ? '#d8583a' : col; g.fillRect(-1.2 * r, lerp(1.2 * r, top * r, Math.pow(clamp(full, 0, 1), .8)), 2.4 * r, 4 * r); g.restore(); path(); g.lineWidth = 1.6; g.strokeStyle = '#2b231f'; g.stroke(); g.restore();
  }

  // ---- a body on the map: the pose of its walk, made as large as it is drawn here, and turned the way it goes
  function pose(a, dt, idle, time = B.time) {
    const { c, rig, bones } = a, m = Roam.move(c); let play = null; if (m) { const s = Player.at(m.clip, c.clock, a.n); if (a.using !== m) { if (a.using) { a.old.set(a.now); a.pass = 1; } a.loose.use(m.clip); a.using = m; } a.loose.step(s, dt); s.go = [0, 0, 0]; if (c.w > .001) play = { ...s, w: ease(c.w), size: m.clip.size, shell: m.clip.tuck, loose: a.loose }; } if (c.bulk) play = { ...(play || { w: 0 }), bulk: c.bulk };
    const raw = a.now, fresh = rig.pose(time + c.seed, idle, play), f = ease(a.pass = Math.max(0, a.pass - dt / .25)); for (let i = 0; i < 12 * a.n; i++) raw[i] = f ? lerp(fresh[i], a.old[i], f) : fresh[i]; // a new way of moving comes in within a quarter of a second
    const t = Roam.head(c) - Math.PI, k = a.k, C = Math.cos(t) * k, S = Math.sin(t) * k, o = a.body.center, g = a.body.ground, x0 = c.x - C * o[0] + S * o[1], y0 = c.y - S * o[0] - C * o[1], z0 = c.alt - k * g; a.M = [C, S, k, x0, y0, z0];
    for (let i = 0; i < 12 * a.n; i += 12) for (let j = 0; j < 4; j++) { const x = raw[i + j], y = raw[i + 4 + j], z = raw[i + 8 + j], e = j === 3; bones[i + j] = C * x - S * y + (e ? x0 : 0); bones[i + 4 + j] = S * x + C * y + (e ? y0 : 0); bones[i + 8 + j] = k * z + (e ? z0 : 0); }
  }
  const world = (a, p) => { const [C, S, k, x, y, z] = a.M; return [C * p[0] - S * p[1] + x, S * p[0] + C * p[1] + y, k * p[2] + z]; };

  function frame(dt) {
    const b = B, w = b.w; b.time += dt; if (b.keys.size) { let x = 0, y = 0; for (const k of b.keys) { x += KEYS[k][0]; y += KEYS[k][1]; } const t = app.cam.yaw, C = Math.cos(t), S = Math.sin(t); b.order.way = x || y ? [C * x - S * y, S * x + C * y] : null; } else b.order.way = null;
    Roam.step(w, dt, b.order); b.zoom.follow(dt); paint(dt);
  }
  function paint(dt) {
    const b = B, w = b.w, R = app.renderer, f = 1 - Math.exp(-dt * 5); b.at[0] += (w.me.x - b.at[0]) * f; b.at[1] += (w.me.y - b.at[1]) * f; const at = [b.at[0], b.at[1], 0], ray = b.ray = sight(at), { W, H, right, up, far, sp, u } = ray, dark = $('stage').dataset.ui === 'dark', L0 = app.base(), L = land(L0), senses = b.mode === 'senses', on = k => senses && (!b.solo || b.solo === k) && w.senses[k];
    const spot = p => { const q = p.map((v, i) => v - at[i]); return [W / 2 + u * (q[0] * right[0] + q[1] * right[1]), H / 2 - u * (q[0] * up[0] + q[1] * up[1] + q[2] * up[2])]; }; // where a point is on the screen
    const cast = []; b.view = []; for (const a of b.all) {
      const c = a.c, me = a === b.me, away = Math.hypot(c.x - at[0], c.y - at[1]) - c.size > far, e = !me && c.sensed.eye, seen = on('eye') && e; a.near = !!(seen && (e.clear || a.near && e.px > Senses.CLEAR * .88)); const shown = me || !senses || a.near; a.glow = shown ? Math.max(0, a.glow - dt / .35) : 1; if (away && !me) continue; const [x, y] = spot([c.x, c.y, c.alt]), m = 1.3 * c.size * u; if (!me && (x < -m || x > W + m || y < -m || y > H + m)) continue; // out of sight: not even posed
      if (shown || seen) pose(a, dt, L.motion); b.view.push(a); if (shown) cast.push({ slot: slot(a, c.size * u * app.dots()), bones: a.bones });
    }
    b.cubes = picture(ray, L0, L, dark, w.blocks, middle(w.me), dt, cast, { clouds: on('chemo') ? smells(spot, u, W, H, dark) : null, waves: on('vibro') ? swells(b.solo === 'vibro') : null, ring: ring(w.me, dark, dt), goal: goal(b.order, dark, b.order.go && b.mark ? 1 + .5 * (1 - out((b.time - b.mark.t) / .35)) : 1, w.me) });
    const [g] = app.layer(), P = p => R.project(p, W, H), unit = p => { const q = P(p), r = P([p[0] + right[0], p[1] + right[1], p[2] || 0]); return Math.hypot(r[0] - q[0], r[1] - q[1]); }; cues({ g, W, H, P, unit, dark, on, senses, dt, sp }); minimap(dark);
  }
  // the small map: the whole land with everyone on it, only to find the way, so it is the same in both views. It does not turn with the view: it lies as close to the first view as a square can (TURN). An arrow shows where the led creature is and which way its head points
  const TURN = Math.round(VIEW.yaw / (TAU / 4)) * TAU / 4;
  let folded = false; // folded into an icon. It stays as it was left, also when the map is entered again
  function fold(e) { if (e) { folded = !folded; if (e.detail) $('view').focus({ preventScroll: true }); /* so that the space bar changes the view again */ } $('pw-map').setAttribute('aria-expanded', !folded); $('pw-map').setAttribute('aria-label', folded ? 'Show the small map' : 'Hide the small map'); }
  function minimap(dark) {
    if (folded) return; const v = $('pw-map').firstElementChild, S = v.clientWidth, d = Math.min(devicePixelRatio || 1, 2), n = Math.round(S * d); if (!n) return; if (v.width !== n) v.width = v.height = n;
    const g = v.getContext('2d'), C = Math.cos(TURN), Q = Math.sin(TURN), k = (S / 2 - 5) / Roam.HALF, at = c => [S / 2 + k * (c.x * C + c.y * Q), S / 2 - k * (c.y * C - c.x * Q)], ink = k => INK[k][+dark], me = B.w.me;
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, S, S); g.save(); g.translate(...at(me)); g.rotate(TURN - Roam.head(me)); g.beginPath(); for (const [x, y] of [[6.5, 0], [-4.7, 4.5], [-2, 0], [-4.7, -4.5]]) g.lineTo(x, y); g.closePath(); g.fillStyle = ink('you'); g.fill(); g.restore();
    g.fillStyle = ink('others'); for (const c of B.w.wild) { g.beginPath(); g.arc(...at(c), 2.2, 0, TAU); g.fill(); } // above the arrow, which is much larger and would hide them
  }

  // ---- the cues
  const INK = { ear: ['#d8461a', '#ff8a4c'], eye: ['#2f2430', '#dbe7ee'], electro: ['#f2c20a', '#ffe066'], touch: ['#7b35c9', '#c79bff'], text: ['#34262f', '#eef4f6'], you: ['#1b66cf', '#6fb6ff'], others: ['#e8780a', '#ffa03c'], halo: ['rgba(251,241,225,.9)', 'rgba(14,26,42,.85)'] };
  // smell: every puff that the nose notices, for the blurred clouds that the renderer makes of them (mistFS in shaders.js). Fresh is small and dense, old is large and thin, and what is far away lies in a fog
  let puffs = new Float32Array(9 * 256); const rgb = (h, s, l) => [0, 8, 4].map(n => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); });
  function smells(spot, u, W, H, dark) {
    const w = B.w, tints = new Map(); let n = 0; for (const p of w.puffs) {
      const m = Roam.smell(w, p); if (!m) continue; const age = (w.t - p.t) / p.life, z = .25 + .5 * age, r = p.r * (1.35 + 1.9 * Math.pow(age, .8)), q = spot([p.x, p.y, z]), e = r * u; if (q[0] < -e || q[0] > W + e || q[1] < -e || q[1] > H + e) continue;
      let c = tints.get(p.by); if (!c) { const [hue, sat] = Senses.tint(w.senses.chemo, p.by.scent); tints.set(p.by, c = rgb(hue, .85 * sat / 100, dark ? .7 : .6)); } if (9 * n + 9 > puffs.length) { const more = new Float32Array(2 * puffs.length); more.set(puffs); puffs = more; } puffs.set([p.x, p.y, z, r, ...c, m.strength, m.clear], 9 * n++);
    } return { f: puffs, n };
  }
  // vibration: the piece of each wave that comes in and passes under the feet, for the renderer. It is drawn faintly, so that it does not crowd the map, and clearer if this sense is looked at alone
  const waves = new Float32Array(24);
  function swells(alone) {
    const w = B.w, me = w.me, from = 1.6 + .45 * me.size, to = -.4 - .35 * me.size; let n = 0; for (const j of w.jolts.slice(-6)) { const u = (w.t - j.t) / j.life, k = (.07 + .2 * j.strength) * (alone ? 1.8 : 1) * ease(u / .25) * (1 - ease((u - .55) / .45)); waves.set([Math.cos(j.at) * k, Math.sin(j.at) * k, app.calm() ? .4 * from : lerp(from, to, u), j.wide], 4 * n++); }
    return { f: waves, n, at: [me.x, me.y], wide: .9 + .42 * me.size };
  }
  // the outline of a cube on the screen: the hull of its corners
  function hexagon(g, P, c) {
    const q = []; for (let i = 0; i < 8; i++) q.push(P([c.x + (i & 1) * c.n, c.y + (i >> 1 & 1) * c.n, (i >> 2) * c.n])); q.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = l => { const o = []; for (const p of l) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (p[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (p[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
    [...half(q), ...half(q.reverse())].forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath();
  }
  // the shape of a body as its eye sees it: every segment as a thick stroke, all in one colour, then only as many points as it can tell apart
  const pad = el('canvas', { width: 1, height: 1 });
  function outline(a, P, unit, px, colour) {
    const { c, rig, body } = a, q = [], els = a.els ||= facts.get(c.text).dev.els; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const u = unit([c.x, c.y, c.alt]); for (const e of els) { const s = P(world(a, rig.tip(e.id, 0))), t = P(world(a, rig.tip(e.id, 1))), r = Math.max(.6, (e.w[1] + e.w[2] + e.h[1] + e.h[2]) / 4 * a.k * u); q.push([s, t, r]); x0 = Math.min(x0, s[0] - r, t[0] - r); x1 = Math.max(x1, s[0] + r, t[0] + r); y0 = Math.min(y0, s[1] - r, t[1] - r); y1 = Math.max(y1, s[1] + r, t[1] + r); } void body;
    const size = Math.max(x1 - x0, y1 - y0) * 1.5, X = (x0 + x1) / 2 - size / 2, Y = (y0 + y1) / 2 - size / 2, N = 128, z = N / size, S = a.sprite ||= el('canvas', { width: N, height: N }), g = S.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, N, N); g.setTransform(z, 0, 0, z, -X * z, -Y * z); g.strokeStyle = g.fillStyle = colour; g.lineCap = 'round'; for (const [s, t, r] of q) { g.lineWidth = 2 * r; g.beginPath(); g.moveTo(s[0], s[1]); g.lineTo(t[0] + .01, t[1]); g.stroke(); }
    const n = clamp(Math.round(px * 1.5), 4, N); if (n < 90) { const h = pad.getContext('2d'); if (pad.width !== N) pad.width = pad.height = N; h.imageSmoothingQuality = g.imageSmoothingQuality = 'high'; h.clearRect(0, 0, N, N); g.setTransform(1, 0, 0, 1, 0, 0); let from = N, m = N; while (m > n) { m = Math.max(n, m >> 1); h.clearRect(0, 0, m, m); h.drawImage(S, 0, 0, from, from, 0, 0, m, m); g.clearRect(0, 0, N, N); g.drawImage(pad, 0, 0, m, m, 0, 0, m, m); from = m; } while (m < N) { const k = Math.min(N, m * 2); h.clearRect(0, 0, k, k); h.drawImage(S, 0, 0, m, m, 0, 0, k, k); g.clearRect(0, 0, N, N); g.drawImage(pad, 0, 0, k, k, 0, 0, k, k); m = k; } } // halved step by step and doubled again: a soft blur in every browser
    const o = P([c.x, c.y, 0]); a.shot = { dx: X - o[0], dy: Y - o[1], size, u }; }
  // hearing: thin arcs around the listener, on the side the sound comes from. It shows no place, because an ear knows none. Each step is a pulse of its own that comes in from outside and is gone before the next. Many can sound at once, so each stays a fine line, as thin at every zoom
  function heard(g, P, unit, s, age, colour) {
    const me = B.me.c, u = unit([me.x, me.y, 0]), gap = Math.max(.2, 9 / u), first = .5 * me.size + .4 + .5 * gap, k = clamp(age / .06, 0, 1) * (1 - clamp((age - .1) / (s.life - .1), 0, 1)) ** 1.5, N = 22, half = s.wide / 2, come = app.calm() ? 0 : .5 * gap * (1 - out(age / .3)), thick = (.65 + .65 * s.level) / u; g.fillStyle = colour; g.globalAlpha = k * (.44 + .36 * s.level);
    for (let i = 0; i < s.arcs; i++) { const r = first + (s.arcs === 1 ? .5 : i) * gap + come; g.beginPath(); for (let q = 0; q <= 2 * N + 1; q++) { const back = q > N, n = back ? 2 * N + 1 - q : q, x = n / N * 2 - 1, t = s.at + x * half, e = r + (back ? -1 : 1) * thick * Math.sqrt(Math.max(0, 1 - x * x)), p = P([me.x + Math.cos(t) * e, me.y + Math.sin(t) * e, 0]); if (q) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.closePath(); g.fill(); }
  }
  const zone = (g, P, x, y, pts) => { g.beginPath(); pts.forEach(([a, r], i) => { const q = P([x + Math.cos(a) * r, y + Math.sin(a) * r, 0]); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); };

  function cues({ g, W, H, P, unit, dark, on, senses, dt, sp }) {
    const b = B, w = b.w, me = w.me, d = +dark, ink = k => INK[k][d], flat = sp, hd = Roam.head(me); g.lineJoin = g.lineCap = 'round';
    const only = senses && (b.solo || Object.keys(w.senses).length === 1 && Object.keys(w.senses)[0]), s = only && w.senses[only]; if (s && only !== 'touch') { // one sense alone: how far it reaches, for something of middling strength
      const part = s.cones || [{ at: 0, wide: s.field * TAU, reach: s.reach * (only === 'vibro' ? Senses.quake(75) * w.still : 1) }]; g.setLineDash([0, 9]); g.lineWidth = 1.7; g.strokeStyle = ink('text'); /* a row of faint round dots */ for (const c of part) { const all = c.wide > .97 * TAU, n = 60, arc = Array.from({ length: n + 1 }, (_, i) => [hd + c.at + (i / n - .5) * c.wide, c.reach]), rest = all ? [] : only === 'eye' ? [[0, 0]] : Array.from({ length: 25 }, (_, i) => [hd + c.at + c.wide / 2 + i / 24 * (TAU - c.wide), c.reach * Senses.BEHIND]); zone(g, P, me.x, me.y, [...arc, ...rest]); g.globalAlpha = .33; g.stroke(); } g.setLineDash([]);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; for (const c of b.cubes) if (c.fade > .9) { g.beginPath(); hexagon(g, P, c); g.fill(); } g.globalCompositeOperation = 'source-over'; // cubes stand in front: whatever lies on the land behind one is hidden
    const behind = (c, draw) => { const { back } = b.ray, front = b.cubes.filter(q => q.fade > .9 && (q.x + q.n / 2 - c.x) * back[0] + (q.y + q.n / 2 - c.y) * back[1] > 0 && Math.hypot(q.x + q.n / 2 - c.x, q.y + q.n / 2 - c.y) < 12); if (!front.length) return draw(); g.save(); for (const q of front) { g.beginPath(); g.rect(0, 0, W, H); hexagon(g, P, q); g.clip('evenodd'); } draw(); g.restore(); }; // a cube that stands in front hides a blur as it hides a body
    if (on('eye')) for (const a of b.view) if (a !== b.me) { // sight: a blur, a shape, or a shadow where it was last
      const c = a.c, e = c.sensed.eye; if (e) { a.whole = a.near; if (!a.near) { outline(a, P, unit, e.px, ink('eye')); a.inked = b.time; } if (a.near && !(a.glow > 0 && b.time - a.inked < .5)) continue; const t = a.shot, o = P([c.x, c.y, 0]); g.globalAlpha = (a.near ? a.glow : 1) * e.strength * lerp(.55, .85, ease((e.px - 2) / 14)); behind(c, () => g.drawImage(a.sprite, o[0] + t.dx, o[1] + t.dy, t.size, t.size)); a.ghost = g.globalAlpha; } // where the creature itself comes into sight, its shape fades
      else if (c.last && c.lost < 5) { if (a.whole) { a.whole = false; pose(a, 0, 0); outline(a, P, unit, c.last.px, ink('eye')); a.ghost = .5; } const t = a.shot; if (t && a.sprite) { const o = P([c.last.x, c.last.y, 0]), z = unit([c.last.x, c.last.y, 0]) / t.u; g.globalAlpha = Math.min(.5, a.ghost || .5) * (1 - c.lost / 5) ** 1.3; behind(c.last, () => g.drawImage(a.sprite, o[0] + t.dx * z, o[1] + t.dy * z, t.size * z, t.size * z)); } }
    }
    if (on('ear')) for (const s of w.sounds) heard(g, P, unit, s, w.t - s.t, ink('ear'));
    if (on('electro')) for (const c of w.wild) if (c.sensed.electro) { // the electric sense: a spark on the exact place
      const m = c.sensed.electro.strength, q = P([c.x, c.y, c.alt + .15 * c.size]), u = unit([c.x, c.y, 0]), r = clamp(.62 * u, 9, 30) * (.75 + .5 * m), n = Math.floor(b.time * 11 + c.seed * 7), R = Player.rnd; g.beginPath(); for (let i = 0; i < 4; i++) { const a = (i + R(n + i * 3)) / 4 * TAU, l = r * (.6 + .6 * R(n * 3 + i)), bend = (R(n * 5 + i) - .5) * 1.1; g.moveTo(q[0], q[1]); g.lineTo(q[0] + Math.cos(a + bend) * l * .45, q[1] + Math.sin(a + bend) * l * .45); g.lineTo(q[0] + Math.cos(a - bend * .4) * l * .62, q[1] + Math.sin(a - bend * .4) * l * .62); g.lineTo(q[0] + Math.cos(a) * l, q[1] + Math.sin(a) * l); }
      const k = (.45 + .55 * m) * (.65 + .35 * R(n)); g.globalAlpha = k; if (!dark) { g.strokeStyle = '#5b3a10'; g.lineWidth = 4.4; g.stroke(); } g.strokeStyle = ink('electro'); g.lineWidth = 2.2; g.stroke(); g.fillStyle = ink('electro'); g.beginPath(); g.arc(q[0], q[1], 3, 0, TAU); g.fill();
    }
    if (on('touch')) for (const c of w.wild) if (c.sensed.touch) { // touch: a glow at the side of its own body
      const a0 = Math.atan2(c.y - me.y, c.x - me.x), m = c.sensed.touch.strength, rad = 1.2 * me.r + .15, z = me.alt + .2 * me.size, mid = P([me.x + Math.cos(a0) * rad, me.y + Math.sin(a0) * rad, z]), u = unit([me.x, me.y, z]), r = u * (.45 + .5 * me.r); const f = g.createRadialGradient(mid[0], mid[1], 0, mid[0], mid[1], r); f.addColorStop(0, ink('touch')); f.addColorStop(.35, ink('touch') + '99'); f.addColorStop(1, ink('touch') + '00'); g.globalAlpha = m * (.7 + .3 * Math.sin(b.time * 9)); g.fillStyle = f; g.fillRect(mid[0] - r, mid[1] - r, 2 * r, 2 * r);
      g.beginPath(); for (let i = 0; i <= 14; i++) { const t = a0 + (i / 14 - .5) * 1.5, q = P([me.x + Math.cos(t) * rad, me.y + Math.sin(t) * rad, z]); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); } g.strokeStyle = ink('touch'); g.lineWidth = 3; g.globalAlpha = m; g.stroke();
    }
    if (!senses) { // the world as it is: names, and what each is doing
      g.textAlign = 'center'; g.lineWidth = 3.5; g.strokeStyle = INK.halo[d]; g.fillStyle = ink('text'); const say = (t, x, y, f, a) => { g.font = f; g.globalAlpha = a; g.strokeText(t, x, y); g.fillText(t, x, y); }; const put = []; for (const { c, q, u } of b.view.filter(a => a !== b.me).map(({ c }) => ({ c, q: P([c.x, c.y, c.alt]), u: unit([c.x, c.y, c.alt]) })).sort((p, q) => p.q[1] - q.q[1])) { const m = Roam.move(c); let y = q[1] + .36 * c.size * u * flat + 16; if (q[0] < -40 || q[0] > W + 40 || y < 0 || y > H + 30) continue; const hit = () => put.find(o => Math.abs(o[0] - q[0]) < 118 && Math.abs(y - o[1]) < 34), o = hit(); if (o) { y = Math.max(y, o[1] + 34); if (hit()) continue; } put.push([q[0], y]); say(c.name, q[0], y, '500 14px "Shippori Mincho",Georgia,serif', 1); say(c.v > .08 ? `${m.name}, ${volume(m.loud)}` : 'Standing still', q[0], y + 15, '400 12px "Zen Kaku Gothic New",system-ui,sans-serif', .85); }
    }
    g.globalAlpha = 1;
  }

  // the cues for another map (trek.js): b holds what B holds here, for as long as draw takes
  function lend(b, draw) { const was = B; B = b; try { return draw({ cues, smells }); } finally { B = was; } }
  const wire = () => { $('pw-leave').onclick = leave; $('pw-hush').onclick = hush; $('pw-me').onclick = status; $('pw-map').onclick = fold; fold(); }; // the buttons on the map, which trek.js borrows

  return {
    sync, leave, wire, map: { VIEW, NEAR, FAR, lens, sight, land, picture, middle, goal, ring, badge, ground, hit, actor, pose, slot, bodies, radios, lend, sitter, portrait, blank, senses: r => fact(r).senses, icon },  get on() { return !!B; }, get now() { return B; }, get splash() { return S; }, set mode(k) { setMode(k); }, set solo(k) { B.solo = k; dock(); }, spot: p => app.renderer.project(p, $('view').clientWidth, $('view').clientHeight) /* where a place is on the screen, for the tests */,
    open() { tell(''); sync(); load().then(sync, () => { }); },
    init(a) { app = a; const menu = Picker.make('sp', 'sn-main', 'senses'); $('sn-who').onclick = () => menu.open({ on: $('sn-who'), title: 'Choose the creature you lead', r: app.record(), stage: true, done: app.show }); $('sn-go').onclick = go; $('pi-stop').onclick = cancel; $('pi-next').onclick = on; wire(); }
  };
})();
