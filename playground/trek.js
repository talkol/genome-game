// The Biomes panel, and walking through a biome with a creature.
// Mother stands in it too. Her body, her dialogs, the status pages and how she grows and absorbs a creature are those of her own map (mother.js); home() says what is different here.
// The land, its light and what everyone does there are worked out in biome.js, what grows on it in flora.js. Here it is only drawn: the land by the renderer (shadeLandFS, floraFS and veilFS in shaders.js), bodies and the cues of the senses with the means of the Senses map (Prowl.map).
// A biome has a look of its own (LOOK). The drawing style chosen under Rendering does not change it.
const Trek = (() => {
  const $ = id => document.getElementById(id), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2, map = () => Prowl.map, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  let app, chosen = null /* a creature of the library, or null for the free one of the biome. The panel leads only the free one, so this is for tests and for later */, job = null, B = null, folk = null, face = null, plan = Biome.FOREST; const lands = new Map(), shapes = new Map();

  // how the forest floor looks: the ink line and flat colours of the concept sheet, dim and green in the shade, gold in the sun
  const BORN = 3; // seconds in which Mother opens and the view goes from her to the new creature
  const LOOK = () => ({ ...Looks.base, ink: .92, inkWidth: .5, creases: .5, inkColour: .5, wobble: .4, detailInk: .7, bands: 3, soft: .2, shadow: 1, ao: 0, rim: .16, rimCol: hex('#e9f5dc'), sss: .4, mute: .45, sat: .98, bright: 1.05, ground: 1, pebbles: 0, earth: 0, grass: 0, blades: 0, neon: 0, bg: 0, paper: .4, bloom: .3, vignette: .3, lightAngle: -72, lightHeight: 50, light: hex('#fffaf0'), shTint: hex('#6f7f8c'), inkCol: hex('#2b231f'), bgA: hex('#8f9c88'), bgB: hex('#8f9c88'), groundCol: hex('#6b5a48'), motion: app.calm() ? 0 : 1 });
  const AIR = { sun: [1.52, 1.34, .98], shade: [.66, .78, .75], mist: [.50, .585, .54], glow: [.62, .36, .12] };

  // ---- the panel
  const tell = (t, bad) => { $('bm-msg').textContent = t; $('bm-msg').classList.toggle('bad', !!bad); }, num = v => String(+v.toPrecision(2)), size = m => m < 1 ? num(m * 100) + ' cm' : num(m) + ' m', kilo = k => k < 1 ? num(k * 1000) + ' g' : num(k) + ' kg';
  const load = async () => { if (folk) return folk; const r = await fetch(app.fresh(plan.file)).catch(() => ({ ok: false })); if (!r.ok) throw Error('This biome did not load. Try again.'); return folk = await r.json(); };
  const who = () => chosen && app.find(chosen);
  let drawing = null; const picture = F => drawing ||= app.snap({ ...F[plan.free], view: VIEW }).then(i => { face = i || null; sync(); }), VIEW = [-.6, .5]; // of the free creature
  function sync() {
    if (!app) return; const out = B && !chosen && (Mother.store.child || Mother.store.grown), bred = out && out.id !== plan.free && Mother.kin.any(out.id), r = who(), f = folk && folk[plan.free]; Picker.face($('bm-place'), { name: plan.name, img: app.fresh(plan.id + '.jpg') }); $('bm-note').textContent = plan.note; Picker.face($('bm-who'), r || bred || f && { name: f.name, img: face });
    $('bm-body').textContent = r ? Learning.get(r.text) ? 'It knows how to walk.' : 'It will first learn to use its body. That takes a few seconds.' : bred ? Mother.store.child ? 'Mother is growing it.' : 'Mother has grown it.' : f ? `${kilo(f.mass)}, ${size(f.length)} long. Mother grows it here for free.` : ''; $('bm-go').disabled = !!job; $('bm-run').hidden = !job;
  }
  const busy = (share, what) => { $('bm-bar').style.setProperty('--v', Math.round(100 * share) + '%'); $('bm-bar').setAttribute('aria-valuenow', Math.round(100 * share)); $('bm-doing').textContent = what; };

  // ---- getting ready: the programs of the renderer, the land, everyone's body, and the moves of a creature from the library
  const bodies = text => { let s = shapes.get(text); if (!s) { const L = LOOK(); shapes.set(text, s = Detail.set(share => Body.build(Genome.develop(Genome.parse(text), { curl: false }), { ...L, lod: share }))); } return s; };
  async function go() {
    if (job) return; const my = job = { stop() { if (my.task) my.task.stop(); } }, r = who(), mine = () => job === my; Learning.halt(); tell(''); sync(); busy(0, 'The forest wakes up');
    try {
      const F = await load(); if (!mine()) return; const learned = r && !Learning.get(r.text) ? (my.task = Learning.teach(r.text, s => { my.learnt = s.done; })).done : null; if (learned) learned.catch(() => { });
      await app.renderer.more((k, n) => { if (mine()) busy(.25 * k / n, 'The forest wakes up'); }); if (!mine()) return; await app.wait(); if (!lands.has(plan.id)) lands.set(plan.id, Biome.ground(plan)); if (!mine()) return;
      const todo = []; for (const s of new Set([...Object.values(F), r].filter(Boolean).map(q => bodies(q.text)))) for (let i = 1; i < 3; i++) if (!s.has(i)) todo.push([s, i]);
      for (const [i, [s, l]] of todo.entries()) { busy(.25 + .5 * i / todo.length, 'The forest wakes up'); await app.wait(); if (!mine()) return; s.get(l); } await picture(F); if (!mine()) return; for (const k in Flora.SHAPES) { for (let i = 0; i < Flora.SHAPES[k].length; i++) Flora.get(k, i); } await app.wait();
      let ready = !learned; if (learned) learned.then(() => { ready = true; }, () => { ready = true; }); while (!ready && mine()) { busy(.75 + .25 * (my.learnt || 0), 'It learns to use its body'); await app.wait(); } if (!mine()) return; if (learned) await learned; if (!mine()) return; job = null; sync(); enter(r, F);
    } catch (e) { my.stop(); if (!mine()) return; job = null; sync(); tell(e.message, true); }
  }
  function cancel() { if (!job) return; job.stop(); job = null; sync(); }

  // ---- Mother here: what is different from her own map (OWN in mother.js). She has a store of her own, and a library of her own that begins with the free creature alone. Both last as long as the walk: nothing of it is kept in the browser
  // guest: a creature from the library of the playground that visits. It is the free one then
  function home(F, guest) {
    const M = plan.mother, free = F[plan.free], first = guest || { ...Mother.native(free), blurb: '' }, mind = new Map(), { mix } = Food.SORTS[Biome.FOOD.mushroom.sort];
    const senses = r => { if (!mind.has(r.text)) { const dev = Genome.develop(Genome.parse(r.text)); mind.set(r.text, { senses: Senses.read(dev), scent: Senses.scent(dev), leak: Biome.leak(dev) }); } return mind.get(r.text); };
    // who it is on this land. k: what it has learned, or nothing if it can't move
    const self = (r, k, f = Womb.read(r.text)) => { const { scent, leak } = senses(r); return { id: r.id, name: r.name, text: r.text, mass: f.mass, length: f.length, moves: k ? Roam.gaits(k) : [], quiet: k ? Roam.quiet(k) : null, eat: k ? k.moves.filter(v => v.kind === 'eat').map(v => ({ ...v.params, name: v.name, clip: v.clip }))[0] : null, fly: null, odds: 0, scent, zap: false, leak }; };
    function led(a, p) { // the player leads it from now on. p: where it is and which way it goes, or nothing if it begins in front of Mother
      const b = B, { tall } = a.c, { center: o } = a.body; Biome.lead(b.w, a.me || self(a.r), senses(a.r).senses, p); const c = a.c = b.w.me, e = c.eat, k = c.size / c.length; c.tall = tall; if (e && e.clip.fx.at) c.mouth = [(o[0] - e.clip.fx.at[0]) * k, (o[1] - e.clip.fx.at[1]) * k]; /* where the food lies when it eats */ a.k = k; a.els = a.body.els; a.seen = 1; a.lost = 0; Object.assign(b, { me: a, r: a.r, all: [a, ...b.folk], page: null, girth: null, dry: 0, order: {}, tapped: null, hushed: false, born: p ? 0 : BORN }); if (!b.told) { b.told = true; hint(); }
    }
    return {
      first, mix, wild: [first], store: M.store, room: M.room, o: [M.x, M.y], turn: .35 + Math.PI / 2, look: LOOK(), reach: M.circle,
      free: r => r.id === first.id || !!B && !!B.w.level.free, bodies: r => bodies(r.text), being: (r, f) => Biome.being(B.w, { id: r.id, name: r.name, mass: f.mass, length: f.length, moves: [], odds: 0, zap: false }), door: () => Biome.birth(B.w),
      learned(a, k) { a.me = k === a.r ? free : self(a.r, k, a.f); if (B.me === a) { const { x, y, dir } = a.c; led(a, [x, y, dir]); } },
      out(a, born) { Promise.resolve().then(sync); if (a) return led(a, born ? null : [a.c.x, a.c.y, a.c.dir]); Object.assign(B, { me: null, all: B.folk, order: {}, tapped: null }); Biome.nobody(B.w); },
      carries() { const { me: c, belly } = B.w; return { room: c.room, load: mix.map(v => v * belly), menu: Object.values(Biome.FOOD).filter(f => Biome.able(c, f)).map(f => f.name) }; }, state: () => ({ energy: B.w.energy, water: B.w.water, item: { dry: B.dry } }), page: a => B.page ||= map().bodies(a.r, app.base()) /* in the drawing style of the viewer, as on the other maps */,
      host: () => host(B), say: t => say(t, 6), shown(a, dt) { const to = B.mode === 'world' || a.t < 3.4 ? 1 : Biome.spied(B.w, a.c); return a.clear = dt && a.clear !== undefined ? a.clear + (to - a.clear) * (1 - Math.exp(-dt * 3)) : to; }
    };
  }
  const tune = b => { Biome.level(b.w, Settings.level); b.mode = Settings.view; Womb.change(Mother.store, 'back', b.w.level.back ?? Womb.plain().back); }; // what is chosen in the settings

  // ---- on the stage
  function enter(guest, F) {
    const land = lands.get(plan.id), w = Biome.nobody(Biome.start(plan, F[plan.free], {}, F, Math.random, land)), m = map(), was = $('stage').dataset.ui, actor = (c, i) => { const a = m.actor(c, bodies(F[c.who].text), i + 1); c.tall = (Math.max(...a.body.hull.map(p => p[2])) - a.body.ground) * a.k; a.seen = 0; a.els = a.body.els; /* for the dark shape that eyes see from afar */ return a; };
    app.veil(700); B = { L: LOOK(), was, home: home(F, guest), r: null, w, me: null /* the led creature, or nobody */, folk: w.wild.map(actor), all: [], mode: Settings.view, solo: null, order: {}, cubes: [], keys: new Set(), at: [plan.mother.x, plan.mother.y - .6], ray: null, time: 0, moved: false, zoom: m.lens(m.NEAR, m.FAR), clear: 1, open: +(Settings.view === 'world'), rip: [], drip: 0, born: 0, dry: 0, things: stand(land), food: larder(w), gift: 0, tex: null, words: null, told: false }; B.all = B.folk; Mother.dwell(B.home); tune(B); Mother.raise(B.home.first.id); if (!Mother.scene.kid) Mother.bear(B.home.first.id); // the player gets the first creature by seeing it grow
    stage(); $('pw-map').hidden = $('pw-mode').hidden = true; /* no small map here, for now, and what is shown is a setting */ $('pw').hidden = $('pw-me').hidden = $('pw-set').hidden = false; $('pw-me').onclick = () => status(); $('pw-set').onclick = settings; $('pw-kinds').hidden = true; $('pw-leave').onclick = leave; $('pw-hush').onclick = hush;
    addEventListener('keydown', key, true); addEventListener('keyup', key, true); addEventListener('blur', drop); $('view').focus({ preventScroll: true });
  }
  function stage() { app.enter({ frame, restore: () => leave(), view: { ...map().VIEW, yaw: 0 }, tap, zoom: k => B.zoom.by(k) }); $('stage').dataset.ui = 'light'; $('stage').dataset.mode = 'prowl'; }
  function leave() {
    if (!B) return; Status.end(); const b = B, R = app.renderer; B = null; removeEventListener('keydown', key, true); removeEventListener('keyup', key, true); removeEventListener('blur', drop); for (const a of b.folk) for (const s of a.slots) if (s) R.drop(s); Mother.depart(); if (b.tex) for (const t of b.tex) R.gl.deleteTexture(t); R.clearFlora(); $('pw').hidden = $('pw-me').hidden = $('pw-set').hidden = true; $('pw-map').hidden = $('pw-mode').hidden = false; $('stage').dataset.ui = b.was; delete $('stage').dataset.mode; Prowl.wire(); app.leave(); sync(); $('bm-go').focus();
  }

  // the controls are those of the Senses map. What is shown (mode) is chosen in the settings here: 'senses', or 'world' for everything
  function say(t, seconds = 0, who = '') { const b = B; b.words = t ? { t, till: seconds ? b.time + seconds : Infinity } : null; $('pw-say').hidden = !t; if (t) $('pw-say').firstElementChild.replaceChildren(...(who ? [Object.assign(document.createElement('strong'), { textContent: who }), ' ', t] : [t])); } // who: whom it is about
  function hint() { const runs = B.w.me.moves.length > 1; say(fine() ? `Click on the ground to go there${runs ? ', double-click to hurry' : ''}. Or use W\u00a0A\u00a0S\u00a0D. Drag to turn the view, scroll to zoom.` : `Tap the ground to go there${runs ? ', tap twice to hurry' : ''}. Drag to turn the view, pinch to zoom.`); }
  function hush() { if (B.words && B.words.waits) B.hushed = true; say(null); $('view').focus({ preventScroll: true }); }
  const fine = () => matchMedia('(pointer:fine)').matches, KEYS = { w: [0, 1], a: [-1, 0], s: [0, -1], d: [1, 0], arrowup: [0, 1], arrowleft: [-1, 0], arrowdown: [0, -1], arrowright: [1, 0] }, runs = () => B.w.me.moves.length > 1, drop = () => { if (B) B.keys.clear(); }, began = () => { if (!B.moved) { B.moved = true; if (B.words) B.words.till = B.time + 2; } };
  function key(e) {
    if (!B || Status.on || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), group = e.target.closest && e.target.closest('[role=radiogroup]'); if (e.type === 'keydown' && k === 'escape') { e.preventDefault(); return leave(); }
    if (k === 'enter' && e.type === 'keydown' && !e.repeat && e.target === $('view')) { e.preventDefault(); return status(); } if (k === 'm' && e.type === 'keydown' && !e.repeat) { e.preventDefault(); return status('mum'); }
    if (k === 'shift' && B.keys.size) B.order.run = e.type === 'keydown' && runs(); if (!KEYS[k] || group && k.startsWith('arrow')) return; if (e.type === 'keyup') { B.keys.delete(k); return; } e.preventDefault(); e.stopPropagation(); B.keys.add(k); B.order.go = null; B.order.run = e.shiftKey && runs(); began();
  }
  function tap(x, y, t) { // once: go there. Twice: hurry. Twice on the led creature or on Mother: the status. Once on the creature does nothing, since it stands there already
    if (!B || !B.ray) return; const l = B.tapped, who = hit(x, y), twice = !!l && t - l.t < 400 && Math.hypot(x - l.x, y - l.y) < 40; if (twice && l.who) { Object.assign(B.order, l.was); B.tapped = null; return status(l.who); } B.tapped = { x, y, t, who, was: { go: B.order.go, run: B.order.run } }; if (who === 'one' || !B.me) return; const p = Roam.reach(B.w, B.w.me, map().ground(B.ray, [], x, y)); B.order.go = p; B.order.run = runs() && twice; B.mark = { t: B.time }; began(); $('view').focus({ preventScroll: true });
  }
  const hit = (x, y) => { const { ray: r, w, me } = B, M = plan.mother, q = app.renderer.project([M.x, M.y, .42 * Mother.BIG], r.W, r.H); return me && map().hit(r, w.me, x, y) ? 'one' : Math.hypot(q[0] - x, q[1] - y) < .8 * Mother.BIG * r.u ? 'mum' : ''; }; // who is there on the screen
  // the status of the led creature or of Mother, whichever is asked for or there (mother.js). The biome waits meanwhile
  const carry = b => { const g = Mother.store.grown; if (g) g.belly = b.home.mix.map(v => v * b.w.belly); }; // what the creature carries, as Mother counts it
  function status(who) { const b = B; if (b.w.over && b.me) return; drop(); carry(b); Mother.status(who || (b.me ? 'one' : 'mum')); }

  // the settings (settings.js) are a page like that
  function settings() { const b = B; drop(); Settings.open(() => tune(b), host(b)); }
  const host = b => ({ ui: b.was, paint: () => paint(0), lost: leave, back: stage }); // what a page over the biome has to know of it

  // ---- time passes
  function frame(dt) {
    const b = B, w = b.w; b.time += dt; if (b.keys.size) { let x = 0, y = 0; for (const k of b.keys) { x += KEYS[k][0]; y += KEYS[k][1]; } const t = app.cam.yaw, C = Math.cos(t), S = Math.sin(t); b.order.way = x || y ? [C * x - S * y, S * x + C * y] : null; } else b.order.way = null;
    const n = Math.max(1, Math.ceil(dt / .034)); for (let i = 0; i < n; i++) Biome.step(w, dt / n, b.order); b.zoom.follow(dt); b.born = Math.max(0, b.born - dt); b.dry += (Biome.how(w) - b.dry) * (1 - Math.exp(-dt * 3)); if (b.me) girth(dt); brought(b, dt); const now = Mother.tend(dt); Mother.stream(dt); story(); paint(dt, now);
  }
  function brought(b, dt) { // what her creature has given her goes into her store
    const { w } = b, x = Mother.scene; if (w.gift !== undefined && w.gift !== b.got) { b.got = w.gift; const g = Womb.gain(Mother.store, b.home.mix); x.gift = 1.4; if (g.lost > .5) say('Her store is full.', 4); else if (!w.said.gave) { w.said.gave = true; say(`Mother keeps the food. ${fine() ? 'Double-click her' : 'Tap her twice'} to grow a creature with it.`, 8); } } b.gift += ((x.gift > 0 ? 1 : 0) - b.gift) * (1 - Math.exp(-dt * 5)); carry(b);
  }
  function story() { // the few words that are said, each once, and what happens after an end
    const b = B, w = b.w, M = plan.mother, me = $('pw-me'), whose = `Status of ${b.me ? 'your creature' : 'Mother'}`, dead = !!(w.over && b.me); if (me.hidden !== dead) me.hidden = dead; if (me.getAttribute('aria-label') !== whose) me.setAttribute('aria-label', whose); if (b.words && b.time > b.words.till) say(null);
    if (!b.me) { const [who, t] = Mother.waits(); if (!b.hushed && (!b.words && t || b.words && b.words.waits && b.words.t !== t)) { say(t, 0, who); if (b.words) b.words.waits = true; } return; } if (b.words && b.words.waits) say(null); // nobody is out: how the next one is growing, or how to get one
    if (dead) {
      const { first } = b.home, same = b.r === first, { why } = w.over; if (!b.end) { b.end = b.time + (w.over.by ? 2.4 : 3); b.order.go = null; say(`${why === 'dry' ? 'The sun has dried it out.' : why === 'hungry' ? 'It has starved.' : `A ${why} has eaten it.`} Mother grows ${same ? 'another one' : `a ${first.name.toLowerCase()}`}.`, 6.5); return; } if (b.time <= b.end) return;
      b.end = 0; app.veil(900, () => paint(0)); if (same) { Biome.again(w); b.born = BORN; b.dry = 0; b.me.lost = 0; } else { Mother.bear(first.id); Biome.calm(w); } b.at = [M.x, M.y - .6]; for (const a of b.all) a.seen = +(a === b.me); return;
    }
    const home = Math.hypot(w.me.x - M.x, w.me.y - M.y); if (!w.said.out && b.mode === 'senses' && home > M.circle + .8) { w.said.out = true; say(w.senses.eye ? 'Mother sees as far as her roots reach. Out here you have only the senses of your creature.' : 'Mother sees as far as her roots reach. Out here you have only smell and touch.', 8); } if (!w.said.dry && w.water < .72 && w.sun > .5) { w.said.dry = true; say('The sun dries it out.', 6); }
  }

  // ---- the things that stand on the land, ready to be drawn: 12 numbers each, in one list for every shape
  function stand(land) {
    const by = new Map(); for (const t of land.things) { const shape = t.shape || Flora.get(t.kind, t.i); let g = by.get(shape); if (!g) by.set(shape, g = { shape, all: [], n: 0, m: 0 }); const r = shape.r * t.s, high = shape.high * t.s; g.all.push({ t, r, high, fade: 1, v: [t.x, t.y, t.z, t.s, t.yaw, t.tx, t.ty, t.seed, ...t.tint, 1], tall: high > (t.kind === 'cushion' ? .1 : .55) }); } for (const g of by.values()) { g.f = new Float32Array(12 * g.all.length); g.g = new Float32Array(12 * g.all.length); } return [...by.values()];
  }
  function growth(b, ray, body, dt) { // those in the picture, or near enough to throw a shadow into it. What hides the led creature lets it shine through, and what stands in the mist is left out
    const { at, right, up, hx, hy, back, cp, sp } = ray, w = b.w, bx = back[0], by = back[1]; for (const g of b.things) { g.n = g.m = 0; for (const o of g.all) { const { t, r, high } = o, x = t.x - at[0], y = t.y - at[1], u = x * right[0] + y * right[1], v = x * up[0] + y * up[1] + (t.z + high / 2) * up[2]; if (Math.abs(u) > hx + r + 2.5 || Math.abs(v) > hy + r * sp + high * cp + 2) continue; let a = b.open; if (a < 1) { let k = 0; if (r > 5) k = 1; else for (const [p, q] of [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]]) k = Math.max(k, known(w, t.x + p * r, t.y + q * r)); if (k < .06) continue; }
      if (o.tall) { const h = r > 5 ? body.some(p => p[0] !== undefined && behind(w, p, back)) : body.some(p => { const near = (t.x - p[0]) * bx + (t.y - p[1]) * by > -.3 * r; return near && Roam.enters(p, [p[0] + 14 * bx, p[1] + 14 * by, p[2] + 14 * back[2]], [[t.x - .72 * r, t.x + .72 * r], [t.y - .72 * r, t.y + .72 * r], [t.z, t.z + high]]) !== null; }); o.fade = clamp(o.fade + (h ? -dt : dt) / .3, 0, 1); }
      const thin = o.fade < 1, i = 12 * (thin ? g.m++ : g.n++), L = thin ? g.g : g.f; for (let k = 0; k < 11; k++) L[i + k] = o.v[k]; L[i + 11] = lerp(.2, 1, soft(0, 1, o.fade)); } } return b.things.filter(g => g.n || g.m);
  }
  // food: it can be eaten and comes back, so it is not one of the things that stand there. A berry falls from the leaves above, a mushroom grows out of the ground
  function larder(w) { const kinds = { berry: Flora.get('fruit'), mushroom: Flora.get('edible') }; return Object.keys(kinds).map(k => { const all = w.food.filter(f => f.kind === k); return { shape: kinds[k], n: 0, m: 0, all: all.map(f => ({ f, seen: 0, was: f.ripe >= 1, up: 1, r: 0 })), f: new Float32Array(12 * all.length), g: new Float32Array(12 * all.length) }; }); }
  function foods(b, ray, dt) {
    const { at, right, up, hx, hy } = ray, w = b.w, a = b.me, meal = w.me.meal; for (const g of b.food) { g.n = g.m = 0; for (const o of g.all) {
      const f = o.f, tree = f.kind === 'berry', ripe = f.ripe >= 1; if (ripe && !o.was) o.up = app.calm() ? 1 : 0; o.was = ripe; o.up = Math.min(1, o.up + dt / 1.1); const want = b.mode === 'world' ? 1 : Biome.spied(w, f); o.seen = dt ? o.seen + (want - o.seen) * (1 - Math.exp(-dt * 6)) : want;
      let z = 0, s = Math.cbrt(ripe ? f.left : 0); if (tree) { if (o.up < 1) { const t = o.up * 1.1; z = t < .6 ? 8 * (1 - (t / .6) ** 2) : 2.2 * (t - .6) * Math.max(0, .92 - t) * 4; } } else if (!ripe) s = .75 * soft(.55, 1, f.ripe); else s *= lerp(.75, 1, soft(0, .5, o.up));
      if (s < .06 || o.seen < .02) continue; const p = [f.x, f.y, z]; if (meal && meal.food === f && !w.me.eat.clip.fx.stay && w.me.clock > w.me.eat.clip.fx.grab * w.me.eat.clip.seconds && a.M) { const x = w.me.eat.clip.fx, [C, S, k, x0, y0, z0] = a.M, q = a.rig.tip(x.from, x.end); p[0] = C * q[0] - S * q[1] + x0; p[1] = S * q[0] + C * q[1] + y0; p[2] = Math.max(0, k * q[2] + z0 - f.r * s); } // what a hand, a claw or a jaw has picked up
      const x = p[0] - at[0], y = p[1] - at[1]; if (Math.abs(x * right[0] + y * right[1]) > hx + 2 || Math.abs(x * up[0] + y * up[1] + p[2] * up[2]) > hy + 3) continue; const thin = o.seen < .985, i = 12 * (thin ? g.m++ : g.n++); (thin ? g.g : g.f).set([...p, s * f.r / (tree ? .27 : .43), 1.7 * f.i, 0, 0, f.i, ...(tree ? [.86, .17, .27] : [1, 1, 1]), thin ? soft(0, 1, o.seen) : 1], i);
    } } return b.food.filter(g => g.n || g.m);
  }
  // hunger makes a creature thin, and what it carries home bulges in its belly
  function girth(dt) {
    const b = B, w = b.w, c = w.me, E = b.me.els, f = 1 - Math.exp(-dt * 2.5), q = b.girth || (b.girth = { thin: Biome.thin(w), load: 0 }); q.thin += (Biome.thin(w) - q.thin) * f; q.load += (w.belly / (c.room || 1) - q.load) * f; if (!c.bulk) { c.bulk = new Float32Array(E.length); const T = E.filter(e => !e.host); b.trunk = new Map(T.map((e, i) => [e.id, T.length > 1 ? i / (T.length - 1) : .5])); }
    const down = w.ate && w.t - w.ate.t < 1.5 ? (w.t - w.ate.t) / 1.5 : 1, lump = .5 * soft(0, .12, down) * (1 - soft(.6, 1, down)); // what it has just swallowed slides down
    for (const e of E) { const u = b.trunk.get(e.id); c.bulk[e.id] = (u === undefined ? 0 : lump * Math.exp(-(((u - .06 - .5 * down) / .16) ** 2))) - (u === undefined ? .12 : .3) * q.thin + (u === undefined ? 0 : .8 * Math.sqrt(q.load) * Math.exp(-(((u - .5) / .27) ** 2))); }
  }
  function behind(w, p, back) { for (let h = .2; h < 5; h += .25) { const x = p[0] + back[0] * h, y = p[1] + back[1] * h, z = p[2] + back[2] * h; if (z > 2.6) return false; for (const s of w.land.solids) if (s.big !== undefined && s.big && s.d(x, y) < -.15 && z < 1.6 && Math.hypot(x - plan.mother.x, y - plan.mother.y) > plan.mother.foot + .5) return true; } return false; }
  const known = (w, x, y) => { const n = w.know, i = Math.floor((x + w.half) * Biome.KNOW), j = Math.floor((y + w.half) * Biome.KNOW); return i < 0 || j < 0 || i >= n || j >= n ? 0 : w.known[j * n + i]; };
  function fields(b) { // the land as pictures for the renderer. The first never changes, the second does all the time
    const { land, know: n, known: K, now: N } = b.w, R = app.renderer; if (!b.tex) { const m = land.n, d = new Uint8Array(4 * m * m); for (let i = 0; i < m * m; i++) { d[4 * i] = 255 * land.moss[i]; d[4 * i + 1] = clamp(127.5 + land.water[i] / 8 * 255, 0, 255); d[4 * i + 2] = 255 * land.sun[i]; d[4 * i + 3] = 255 * land.cover[i]; } b.tex = [R.field(null, d, m), null]; b.seen = new Uint8Array(2 * n * n); }
    const s = b.seen; for (let i = 0; i < n * n; i++) { s[2 * i] = 255 * K[i]; s[2 * i + 1] = 255 * N[i]; } b.tex[1] = R.field(b.tex[1], s, n, true); return b.tex;
  }
  function water(b, dt) { // rings on the water: around whoever moves in it, and where a drop falls from the leaves
    const w = b.w, add = (x, y, a) => { if (b.rip.length < 8) b.rip.push({ x, y, a, t: 0 }); }; for (const r of b.rip) r.t += dt; b.rip = b.rip.filter(r => r.t < 2.6); if (app.calm()) { b.rip = []; return null; } for (const { c } of b.all) if (Biome.deep(w, c) > 0 && c.v > .1 && (c.splash = (c.splash || 0) - dt) <= 0) { add(c.x, c.y, .5); c.splash = .55; }
    if ((b.drip -= dt) <= 0) { b.drip = .5 + 1.6 * Math.random(); const g = plan.pools[Math.floor(Math.random() * plan.pools.length)], [x, y, r] = g[Math.floor(Math.random() * g.length)], a = Math.random() * TAU, d = r * .8 * Math.sqrt(Math.random()), p = [x + d * Math.cos(a), y + d * Math.sin(a)]; if (Math.hypot(p[0] - b.at[0], p[1] - b.at[1]) < 16) add(...p, .42); }
    const f = new Float32Array(32); b.rip.forEach((r, i) => f.set([r.x, r.y, .1 + .75 * r.t, r.a * (1 - r.t / 2.6) ** 1.5], 4 * i)); return { f, n: b.rip.length };
  }

  function gaze(b) { // what the view follows: the led creature, whose life begins with a look at Mother, or whoever grows up beside her, or a body that has just fallen
    const M = plan.mother, { me } = b, home = [M.x, M.y - .6], x = Mother.scene, k = x.kid && x.kid.out && x.kid.c, d = x.fallen.at(-1), between = (c, u) => [lerp(c.x, home[0], u), lerp(c.y, home[1], u)]; return me ? between(me.c, soft(.2, 2.4, b.born)) : k ? between(k, .4) : !x.kid && d && (d.rich || d.t < 3.4) ? between(d.c, 0) : home;
  }
  function paint(dt, now) {
    const b = B, w = b.w, me = w.me, R = app.renderer, m = map(), f = 1 - Math.exp(-dt * 5), eye = gaze(b); b.at[0] += (eye[0] - b.at[0]) * f; b.at[1] += (eye[1] - b.at[1]) * f; const at = [b.at[0], b.at[1], 0], ray = b.ray = m.sight(at), { W, H, right, up, back, far, sp, cp, u, dist, base, yaw, pitch } = ray, L = m.land({ ...b.L, inkWidth: b.L.inkWidth / .62 }, true), senses = b.mode === 'senses'; b.open = clamp(b.open + (senses ? -dt : dt) / .5, 0, 1); if (!dt) b.open = senses ? 0 : 1;
    const spot = p => { const q = p.map((v, i) => v - at[i]); return [W / 2 + u * (q[0] * right[0] + q[1] * right[1]), H / 2 - u * (q[0] * up[0] + q[1] * up[1] + q[2] * up[2])]; }, on = k => senses && k !== 'touch' && w.senses[k], turn = Roam.head(me), body = !b.me ? [] : [-.48, -.2, .1, .3, .48].flatMap(s => [.15, .8].map(z => [me.x + Math.cos(turn) * s * me.size, me.y + Math.sin(turn) * s * me.size, me.alt + z * me.tall])) /* a few points of the led creature, which nothing may hide */, M = plan.mother, cast = [], push = new Float32Array(16); let pushed = 0; b.view = [];
    const x = Mother.scene, hid = body.some(p => (M.x - p[0]) * back[0] + (M.y - p[1]) * back[1] > 0 && Roam.enters(p, p.map((v, i) => v + 14 * back[i]), [[M.x - 2.4, M.x + 2.4], [M.y - 2.4, M.y + 2.4], [0, x.mum.high]]) !== null); b.clear = clamp(b.clear + (hid ? -dt : dt) / .35, 0, 1); x.opens = b.born > 1; Mother.depict(dt, now, L, cast, ray, Math.hypot(M.x - at[0], M.y - at[1]) < far + 9 ? { fade: lerp(.24, 1, soft(0, 1, b.clear)) } : null);
    for (const a of b.all) {
      const c = a.c, mine = a === b.me, e = !mine && senses && c.sensed.eye; const known = mine || !senses ? 1 : Biome.seen(w, c); a.near = !!(e && (e.clear || a.near && e.px > Senses.CLEAR * .88 || known > .5 /* Mother sees it, or it was touched: no dark shape over it */)); const to = Math.max(known, a.near ? 1 : 0); a.seen = dt ? a.seen + (to - a.seen) * (1 - Math.exp(-dt * 9)) : to; a.glow = a.near ? Math.max(0, a.glow - dt / .35) : 1; if (mine && w.over && w.over.by) a.lost = Math.min(1, a.lost + dt / .5); const fade = a.seen * (1 - (a.lost || 0)); const [x, y] = spot([c.x, c.y, c.alt]), r = 1.3 * c.size * u; if (!mine && (x < -r || x > W + r || y < -r || y > H + r)) continue;
      if (fade > .02 || e) m.pose(a, dt, L.motion * (w.over && mine ? .15 : 1), b.time); b.view.push(a); if (fade <= .02) continue; cast.push({ slot: m.slot(a, c.size * u * app.dots()), bones: a.bones, fade: fade > .985 ? 1 : fade, dry: mine ? b.dry : 0 }); if (pushed < 4) { const h = Roam.head(c); push.set([c.x + Math.cos(h) * .15 * c.size, c.y + Math.sin(h) * .15 * c.size, .42 * c.size + .25, c.alt + c.tall + .25], 4 * pushed++); }
    }
    const [a0, a1] = fields(b), flora = [...growth(b, ray, body, dt), ...foods(b, ray, dt)], wide = Math.max(12, far * .5), goal = b.order.go ? m.goal(b.order, false, b.mark ? 1 + .5 * (1 - soft(0, .35, b.time - b.mark.t)) : 1, me) : null, high = 8; if (goal) goal.col = [.99, .96, .86];
    m.lend({ ...b, w: { ...w, puffs: w.puffs.filter(p => p.by.scent.food || Math.hypot(p.x - M.x, p.y - M.y) > M.circle - .5) } }, kit => { const clouds = on('chemo') ? kit.smells(spot, u, W, H, false) : null; app.draw({ cam: { yaw, pitch, dist, at, pan: [0, 0], flat: true }, opt: { full: base * .75, scale: wide, base: at, reach: Math.min(1.35 * far, 60), near: dist - far * cp - high, far: dist + far * cp + high, goal, clouds, flora, soil: [at[0], at[1], -.05, 3 * far] /* hides what lies in the ground */, land: { half: w.land.half, know: w.half, a: a0, b: a1, sun: AIR.sun, shade: AIR.shade, mist: AIR.mist, glow: AIR.glow.map(v => v * (1 + .12 * x.mood.hit + 1.1 * Math.max(b.gift, x.flash) + .6 * (x.glows || 0) + .35 * Womb.sum(Mother.store.store) / plan.mother.room)), lamp: [M.x, M.y, 2.2, 6.4], mum: [M.x, M.y, M.circle, M.foot], rings: water(b, dt), push, open: soft(0, 1, b.open), calm: app.calm() } } }, L, cast); });
    const [g] = app.layer(), P = p => R.project(p, W, H), unit = p => { const q = P(p), r = P([p[0] + right[0], p[1] + right[1], p[2] || 0]); return Math.hypot(r[0] - q[0], r[1] - q[1]); }; m.lend(b, kit => kit.cues({ g, W, H, P, unit, dark: false, on, senses: true, dt, sp })); Mother.shimmer(g, dt, P, u, false, .3 * b.gift); if (b.me) needs(g, P, dt);
  }
  // what the creature needs, over its back: a drop for water and an apple for food (badge in prowl.js). Each shows only while that matters, and while it drinks or eats
  function needs(g, P, dt) {
    const b = B, w = b.w, c = w.me, fade = (v, on) => clamp((v || 0) + (on && !w.over ? dt : -dt) / .4, 0, 1), m = c.meal && c.meal.food, late = w.ate && w.t - w.ate.t < 2.5, as = m ? m.load && c.room ? 'sack' : 'self' : late ? w.ate.sack ? 'sack' : 'self' : w.energy < .5 ? 'self' : null; // the apple tells how fed it is, or how full of food for Mother while it eats that
    const to = b.fedAs === 'sack' ? w.belly / c.room : w.energy; b.drop = fade(b.drop, w.water < .55 || w.wet && w.water < .97); b.fed = fade(b.fed, as && as === b.fedAs); if (as && !b.fed) { b.fedAs = as; b.level = as === 'sack' ? w.belly / c.room : w.energy; } else b.level += (to - b.level) * (1 - Math.exp(-6 * dt)) || 0; if (!b.drop && !b.fed) return;
    const [x, y0] = P([c.x, c.y, c.alt + c.tall + .5]), y = y0 - 16, both = 12.5 * soft(0, 1, Math.min(b.drop, b.fed)), beat = low => low && !app.calm() ? .5 + .5 * Math.sin(b.time * 7) : 0; map().badge(g, x - both, y, 'water', b.drop, w.water, beat(w.water < .25 && !w.wet)); map().badge(g, x + both, y, 'food', b.fed, b.level, beat(b.fedAs === 'self' && w.energy < .15));
  }

  return {
    sync, leave, cancel, folk: load /* the creatures of the biome */, choose(id) { chosen = id; sync(); }, get on() { return !!B; }, get now() { return B; }, set mode(k) { B.mode = k; app.touch(); }, LOOK, AIR, spot: p => app.renderer.project(p, $('view').clientWidth, $('view').clientHeight),
    open() { tell(''); sync(); load().then(async F => { sync(); await picture(F); }, e => tell(e.message, true)); }, close: cancel,
    init(a) { app = a; $('bm-go').onclick = go; $('bm-stop').onclick = cancel; }
  };
})();
