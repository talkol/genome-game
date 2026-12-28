// The Biomes panel, and walking through a biome with a creature.
// Mother stands in it too. Her body, her dialogs, the status pages and how she grows and absorbs a creature are those of her own map (mother.js); home() says what is different here. The player leads a creature as on every map (walk.js).
// The land, its light and what everyone does there are worked out in biome.js, what grows on it in flora.js. Here it is only drawn: the land by the renderer (shadeLandFS, floraFS and veilFS in shaders.js), bodies and the cues of the senses with the means of the Senses map (Prowl.map).
// A biome has a look of its own (LOOK). The drawing style chosen under Rendering does not change it.
const Trek = (() => {
  const { $, TAU, clamp, lerp, soft, hex, metre, kilo, teller, bar } = Kit, map = () => Prowl.map;
  let app, chosen = null /* a creature of the library, or null for the free one of the biome. The panel leads only the free one, so this is for tests and for later */, job = null, B = null, plan = Biome.FOREST /* the biome that is chosen */, menu; const groups = new Map() /* the creatures of each biome by now */, faces = new Map(), lands = new Map(), shapes = new Map(), folk = () => groups.get(plan.id);

  // how a forest floor looks: the ink line and flat colours of the concept sheet, dim and green in the shade, gold in the sun. A biome says what is different in it (look, air)
  const LOOK = (p = Biome.FOREST) => ({ ...Looks.base, ink: .92, inkWidth: .5, creases: .5, inkColour: .5, wobble: .4, detailInk: .7, bands: 3, soft: .2, shadow: 1, ao: 0, rim: .16, rimCol: hex('#e9f5dc'), sss: .4, mute: .45, sat: .98, bright: 1.05, ground: 1, pebbles: 0, earth: 0, grass: 0, blades: 0, neon: 0, bg: 0, paper: .4, bloom: .3, vignette: .3, lightAngle: -72, lightHeight: 50, light: hex('#fffaf0'), shTint: hex('#6f7f8c'), inkCol: hex('#2b231f'), bgA: hex('#8f9c88'), bgB: hex('#8f9c88'), groundCol: hex('#6b5a48'), motion: app.calm() ? 0 : 1, ...p.look });
  const AIR = { sun: [1.52, 1.34, .98], shade: [.66, .78, .75], mist: [.50, .585, .54], glow: [.62, .36, .12], gene: [.36, .17, .6] /* the light of genetic material, in a scene */ }, air = () => ({ ...AIR, ...plan.air });

  // ---- the panel
  const tell = teller('#bm-msg');
  // the creatures of a biome, and those that the player brings along from another one. of: the biome that each of them comes from
  async function load(p = plan) {
    if (groups.has(p.id)) return groups.get(p.id); const { biome, who } = p.brings || {}, r = await fetch(app.fresh(p.file)).catch(() => ({ ok: false })); if (!r.ok) throw Error('This biome did not load. Try again.'); const own = await r.json(); for (const k in own) own[k].of = p.id;
    const from = who && await load(Biome.ALL.find(q => q.id === biome)), F = who ? { ...Object.fromEntries(who.map(k => [k, from[k]])), ...own } : own; groups.set(p.id, F); return F;
  }
  const who = () => chosen && app.find(chosen), leads = (p = plan) => p.brings ? p.brings.leads : p.free; // leads: the creature that the walk begins with
  let drawing = null; const VIEW = [-.6, .5], picture = F => { const { id } = plan; return faces.has(id) ? null : drawing = Promise.resolve(drawing).then(() => faces.has(id) || app.snap({ ...F[leads()], view: VIEW }).then(i => { faces.set(id, i || null); sync(); })); }; // of that creature
  function sync() {
    if (!app) return; const out = B && !chosen && (Mother.store.child || Mother.store.grown), bred = out && out.id !== plan.free && Mother.kin.any(out.id), r = who(), f = folk() && folk()[leads()]; Picker.face($('bm-place'), { name: plan.name, img: app.fresh(plan.id + '.jpg') }); $('bm-note').textContent = plan.note; Picker.face($('bm-who'), r || bred || f && { name: f.name, img: faces.get(plan.id) });
    $('bm-body').textContent = r ? Learning.about(r.text) : bred ? Mother.store.child ? 'Mother is growing it.' : 'Mother has grown it.' : f ? `${kilo(f.mass)}, ${metre(f.length)} long.${plan.brings ? '' : ' Mother grows it here for free.'}` : ''; $('bm-go').disabled = !!job; $('bm-run').hidden = !job;
  }
  const busy = (share, what) => { bar('bm-bar', share); $('bm-doing').textContent = what; };

  // ---- getting ready: the programs of the renderer, the land, everyone's body, and the moves of a creature from the library
  const bodies = text => { let s = shapes.get(text); if (!s) shapes.set(text, s = Detail.of(text, LOOK(), false)); return s; };
  async function go() {
    if (job) return; const my = job = { stop() { if (my.task) my.task.stop(); } }, r = who(), mine = () => job === my; Learning.halt(); tell(''); sync(); busy(0, plan.wakes);
    try {
      const F = await load(); if (!mine()) return; const learned = r && !Learning.get(r.text) ? (my.task = Learning.teach(r.text, s => { my.learnt = s.done; })).done : null; if (learned) learned.catch(() => { });
      await app.renderer.more((k, n) => { if (mine()) busy(.25 * k / n, plan.wakes); }); if (!mine()) return; await app.wait(); if (!lands.has(plan.id)) lands.set(plan.id, Biome.ground(plan)); if (!mine()) return;
      if (!await Detail.make([...Object.values(F), r].filter(Boolean).map(q => bodies(q.text)), app.wait, v => { if (mine()) busy(.25 + .5 * v, plan.wakes); }, mine)) return; await picture(F); if (!mine()) return; shapesOf(lands.get(plan.id)); await app.wait();
      let ready = !learned; if (learned) learned.then(() => { ready = true; }, () => { ready = true; }); while (!ready && mine()) { busy(.75 + .25 * (my.learnt || 0), 'It learns to use its body'); await app.wait(); } if (!mine()) return; if (learned) await learned; if (!mine()) return; job = null; sync(); enter(r, F);
    } catch (e) { my.stop(); if (!mine()) return; job = null; sync(); tell(e.message, true); }
  }
  const shapesOf = land => { for (const t of land.things) if (!t.shape) Flora.get(t.kind, t.i); for (const k in plan.foods) Flora.get(plan.foods[k].shape); }; // worked out now, so that the map does not have to wait for them
  function cancel() { if (!job) return; job.stop(); job = null; sync(); }

  // ---- Mother here: what is different from her own map (OWN in mother.js). She has a store of her own, and a library of her own that begins with the free creature alone, or with what the player brings along (brings). Both last as long as the walk: nothing of it is kept in the browser
  // guest: a creature from the library of the playground that visits. It is the free one then
  function home(F, guest) {
    const M = plan.mother, { brings } = plan, known = k => ({ ...Mother.native(F[k]), blurb: '' }), wild = guest ? [guest] : brings ? brings.who.map(known) : [known(plan.free)], bred = brings && !guest ? Object.entries(brings.bred).map(([k, b]) => ({ ...known(k), ...b, line: F[b.line].name, level: 'high', how: `Generation ${b.gen}.` })) : [], mind = new Map();
    const senses = r => { if (!mind.has(r.text)) { const dev = Genome.develop(Genome.parse(r.text)); mind.set(r.text, { senses: Senses.read(dev), scent: Senses.scent(dev), leak: Biome.leak(dev), spared: Biome.spared(dev, plan.spares) }); } return mind.get(r.text); };
    // who it is on this land. k: what it has learned, or nothing if it can't move
    const self = (r, k, f = Womb.read(r.text)) => { const { scent, leak, spared } = senses(r); if (k === r) return { ...r, spared }; /* one of the biome, which always knew */ return { id: r.id, name: r.name, text: r.text, mass: f.mass, length: f.length, moves: k ? Roam.gaits(k) : [], quiet: k ? Roam.quiet(k) : null, eat: k ? k.moves.filter(v => v.kind === 'eat').map(v => ({ ...v.params, name: v.name, clip: v.clip }))[0] : null, fly: null, spring: k ? Roam.springs(k) : null, odds: 0, scent, zap: false, leak, spared }; };
    function led(a, p) { // the player leads it from now on. p: where it is and which way it goes
      const b = B, { tall } = a.c; Biome.lead(b.w, a.me || self(a.r), senses(a.r).senses, p, Mother.store.grown.belly, Mother.store.grown.gut); const c = a.c = b.w.me; c.tall = tall; a.k = c.size / c.length; a.eats = Roam.table(c.eat, a.body, a.k, c.size); c.mouth = a.eats.at; a.els = a.body.els; a.seen = 1; Object.assign(b, { me: a, r: a.r, page: null, dry: 0, order: {}, tapped: null }); everyone(b);
    }
    return {
      wild, bred, leads: bred.find(r => r.id === leads()) || wild[0], asleep: !!plan.plant, store: M.store, room: M.room, o: [M.x, M.y], turn: .35 + Math.PI / 2, look: LOOK(plan), get reach() { return B && !B.w.planted ? 0 : M.circle; },
      free: r => r.id === wild[0].id || !!B && !!B.w.level.free, get again() { return { redo: B ? B.w.level.redo : 0, spares: plan.spares }; }, bodies: r => bodies(r.text), being: (r, f) => Biome.being(B.w, { id: r.id, name: r.name, mass: f.mass, length: f.length, moves: [], odds: 0, zap: false }), door: () => Biome.birth(B.w),
      learned(a, k) { a.me = self(a.r, k, a.f); if (B.me === a) { const { x, y, dir } = a.c; led(a, [x, y, dir]); } },
      out(a, taken) { Promise.resolve().then(sync); if (a) return led(a, [a.c.x, a.c.y, a.c.dir]); Object.assign(B, { me: null, order: {}, tapped: null }); everyone(B); Biome.nobody(B.w, taken); },
      menu: a => Object.values(plan.foods).filter(f => Biome.able(a.c, f)).map(f => f.name), state: () => ({ energy: B.w.energy, water: B.w.water, item: { dry: B.dry } }), page: a => B.page ||= map().bodies(a.r, app.base()) /* in the drawing style of the viewer, as on the other maps */,
      shown(a, dt) { const to = B.mode === 'world' || a.rich /* Mother has it */ || a.t < 3.4 ? 1 : Biome.spied(B.w, a.c); return a.clear = dt && a.clear !== undefined ? a.clear + (to - a.clear) * (1 - Math.exp(-dt * 3)) : to; }
    };
  }
  const tune = b => { Biome.level(b.w, Settings.level); b.mode = Settings.view; Womb.suit(Mother.store, b.w.level); }; // what is chosen in the settings

  // ---- on the stage
  function enter(guest, F) {
    const land = lands.get(plan.id), L = LOOK(plan), w = Biome.nobody(Biome.start(plan, F[plan.free], {}, F, Math.random, land)), m = map(), actor = (c, i) => { const a = m.actor(c, bodies(F[c.who].text), i + 1); c.tall = (Math.max(...a.body.hull.map(p => p[2])) - a.body.ground) * a.k; a.seen = 0; a.els = a.body.els; /* for the dark shape that eyes see from afar */ return a; };
    app.veil(700); B = { L, F, home: home(F, guest), r: null, w, me: null /* the led creature, or nobody */, folk: w.wild.map(actor), all: [], mode: Settings.view, solo: null, cubes: [], at: [plan.mother.x, plan.mother.y - .6], ray: null, time: 0, clear: 1, open: +(Settings.view === 'world'), rip: [], drip: 0, dry: 0, things: stand(land), food: larder(w), gift: 0, tex: null, foe: null /* whom the creature could attack from where it stands */, clash: false /* a fight has begun, or a scene */, root: +w.planted /* how much of Mother is there, 0 to 1 */, lore: new Map(), tasks: [] }; everyone(B); const { x, y } = plan.mother;
    Walk.begin({ b: B, frame, paint, leave, lines: () => Mother.lines(), restore: leave, view: { ...m.VIEW, yaw: 0 }, near: .5, far: 1.25, ui: 'light', get mum() { return w.planted ? [x, y] : null; }, more: ['set'] /* no small map here, for now, and what is shown is a setting */, me: () => B.me && B.me.c, status, settings: () => Settings.open(() => tune(B), Walk.host()), foods: () => [...B.food.flatMap(g => g.all).filter(o => o.f.ripe >= 1 && o.seen > .5).map(o => o.f), ...Mother.scene.fallen.filter(a => a.food && a.fade > .5).map(a => a.food)], busy: () => B.clash, beasts: () => B.all.filter(a => a !== B.me && a.seen > .5).map(a => a.c), takes: f => !B.w.over && Biome.takes(B.w, f), acts: () => [...(B.foe ? [{ k: 'attack', go: () => Biome.strike(B.w, B.foe) }] : []), ...(mound(B) ? [{ k: 'plant', full: worth(), go: () => plant(B) }] : [])] });
    Mother.dwell(B.home); tune(B); study(B, F); if (w.planted) Mother.raise(B.home.leads.id); /* the player gets the first creature by seeing it grow */ else arrive(B);
  }
  function leave() {
    if (!B) return; const b = B, R = app.renderer; B = null; for (const t of b.tasks) t.stop(); Walk.end(); for (const a of b.folk) for (const s of a.slots) if (s) R.drop(s); Mother.depart(); if (b.tex) for (const t of b.tex) R.gl.deleteTexture(t); R.clearFlora(); app.leave(); sync(); $('bm-go').focus();
  }

  // ---- where no Mother stands yet. The creature that has come here can become one, on the mound that waits for her: it goes into the earth with all that it carries, if that is enough for her
  function arrive(b) { const { at: [x, y, dir], bag: [kind, n] } = plan.brings; Mother.arrive(b.home.leads.id, Array.from({ length: n }, () => plan.foods[kind].load), [...Biome.closest(b.w.land, [x, y], .4), dir]); b.at = [b.w.me.x, b.w.me.y]; }
  const BY = 1.5 /* cells from the foot of the mound to the creature */, mound = b => !b.w.planted && b.me && !b.clash && !b.w.over && !b.w.me.flight && Math.hypot(b.w.me.x - plan.mother.x, b.w.me.y - plan.mother.y) < plan.mother.foot + BY + .4 * b.w.me.size, worth = () => B.w.level.free ? 1 : Math.min(1, Womb.yields(Mother.store) / plan.plant); // worth: how much of the price it could pay, 0 to 1
  async function plant(b) {
    if (worth() < 1) return Walk.refuse('plant'); b.clash = true; b.order = {}; const { w } = b, { x, y } = plan.mother, c = w.me, a = b.me; c.meal = c.act = null; b.at = [x, y - .6];
    await Rooting.play({ at: [x, y], high: Flora.get('barrow').high - .08, creature: c, turn: Math.atan2(y - c.y, x - c.x) - Math.PI / 2 + .5, tall: Mother.scene.mum.high, map: Walk.host(), draw(view, light, dt, root) { b.root = root; Mother.scene.asleep = !root; return close(b, view, light, dt, b.me === a ? a : null); } });
    if (B !== b) return; b.root = 1; Biome.root(w); Mother.wake(); b.clash = false;
  }

  // the status of the led creature or of Mother (mother.js). The biome waits meanwhile
  function status(who) { if (B.w.over && B.me || B.clash) return; Mother.status(who); }

  // ---- time passes
  function frame(dt) {
    const b = B, { w, me } = b; b.time += dt; Walk.steer(dt); chase(b); const n = Math.max(1, Math.ceil(dt / .034)); for (let i = 0; i < n; i++) Biome.step(w, dt / n, b.order); b.dry += (Biome.how(w) - b.dry) * (1 - Math.exp(-dt * 3)); if (me) Walk.belly(me, dt, Roam.full(me.c), Biome.thin(w), w.ate ? Math.min(1, (w.t - w.ate.t) / 1.5) : 1);
    everyone(b); b.foe = foe(b); if (w.met && !b.clash) clash(b); brought(b, dt); const now = Mother.tend(dt); Mother.stream(dt); story(); paint(dt, now);
  }
  function brought(b, dt) { // what her creature has given her goes into her store
    const { w } = b; if (w.ate) Mother.learnt('ate'); for (const g of w.gifts.splice(0)) Mother.given(Womb.gain(Mother.store, g)); b.gift += ((Mother.scene.gift > 0 ? 1 : 0) - b.gift) * (1 - Math.exp(-dt * 5));
  }
  function story() { // the few words that are said, each once, and what happens after an end
    const b = B, w = b.w, M = plan.mother, dead = !!(w.over && b.me); $('pw-me').hidden = dead; if (!b.me) return;
    if (dead) {
      if (!b.end) { b.end = b.time + 3; b.order.go = null; Walk.say(w.over.why === 'dry' ? 'The sun has dried it out.' : 'It has starved.', 4.5); return; } if (b.time > b.end) { app.veil(900, () => paint(0)); lost(b); } return;
    }
    const home = Math.hypot(w.me.x - M.x, w.me.y - M.y); if (w.planted && !w.said.out && b.mode === 'senses' && home > M.circle + .8) { w.said.out = true; Walk.say(w.senses.eye ? 'Mother sees as far as her roots reach. Out here you have only the senses of your creature.' : 'Mother sees as far as her roots reach. Out here you have only smell and touch.', 8); } if (!w.said.dry && w.water < .72 && w.sun > .5) { w.said.dry = true; Walk.say('The sun dries it out.', 6); }
  }

  function lost(b) { b.end = 0; Mother.perish(); Biome.calm(b.w); b.at = [plan.mother.x, plan.mother.y - .6]; for (const a of b.all) a.seen = 0; if (!b.w.planted) arrive(b); /* as long as she is not there, the same one comes again */ } // its life is over. The view goes to Mother, and the player chooses what she grows next

  // ---- fights. Walking past an animal is none. One begins with the claws at the bottom, a double tap on the animal or the leap of a hunter (strike and leap in biome.js), and the land waits until it is over
  // Whoever has no real chance falls at one strike, and that is shown as a short scene. Everything else is a battle like those of the Battle panel (battle.js), at the place where the two have met
  const everyone = b => { b.all = [...(b.me ? [b.me] : []), ...b.folk.filter(a => b.w.wild.includes(a.c) || (a.seen = 0))]; }, actor = (b, c) => b.folk.find(a => a.c === c);
  // what a body can do in a fight takes a moment to learn. The animals of the place do that one after another, while the first creature still grows
  function lore(b, text) { let p = b.lore.get(text); if (!p) { const k = Learning.get(text), t = k ? null : Learning.teach(text, () => { }); if (t) b.tasks.push(t); b.lore.set(text, p = k ? Promise.resolve(k) : t.done.catch(() => null)); } return p; }
  async function study(b, F) { for (const r of Object.values(F)) { await lore(b, r.text); if (B !== b) return; } }
  const arms = new WeakMap(), armed = text => { const k = Learning.get(text); if (k && !arms.has(k)) arms.set(k, Fight.start(k, k, 'land').side[0].attacks.length > 0); return !!k && arms.get(k); }; // whether it knows a way to attack
  const foe = b => b.me && armed(b.r.text) && Biome.beside(b.w).find(o => actor(b, o).seen > .5 && Learning.get(folk()[o.who].text)) || null; // an animal beside it that the player knows of
  function chase(b) { // an order that leads to an animal follows it, and ends beside it, or with an attack
    const { w, order: o } = b, q = o.beast; if (!q || !b.me || w.over || w.met) return; if (!w.wild.includes(q) || o.way) { o.beast = null; return; } if (foe(b) === q && (o.strike || Biome.bodies(w.me, q) < .3)) { o.go = o.beast = null; if (o.strike) Biome.strike(w, q); return; }
    if (!o.go || actor(b, q).seen > .5 && Math.hypot(o.go[0] - q.x, o.go[1] - q.y) > .3) o.go = [q.x, q.y];
  }
  async function clash(b) { // side 0 of the battle is the player's creature, side 1 the animal
    b.clash = true; b.order = {}; const { w, me } = b, { by, on, free } = w.met, mine = by === w.me, o = mine ? on : by, R = [me.r, folk()[o.who]], K = await Promise.all(R.map(r => lore(b, r.text))); if (B !== b || b.me !== me) return;
    if (K.includes(null)) { b.clash = false; Biome.settle(w); return; } // one of them could not learn anything, so nothing comes of it
    const rules = () => ({ who: [Settings.fights, 'computer'], hits: w.level.damage }), slain = Fight.foregone(Fight.odds(...K, 'land', undefined, w.level.damage)), map = Walk.host(); app.veil(420, map.paint);
    Battle.enter({ R, known: K, ...rules(), first: free ? mine ? 0 : 1 : null, slain, place: scenery(b, o), ui: 'dark', settings: o => Settings.open(() => { tune(b); Battle.suit(rules()); }, { ...o, ui: map.ui, lost: map.lost }), done(end) { Battle.end(); map.back(); aftermath(b, o, end || { winner: null }); } });
  }
  async function aftermath(b, o, { winner: won, fled }) { // won: 0 the creature, 1 the animal, -1 neither of them, null: nobody has fallen. fled: 0 if the creature has got away
    const { w } = b, r = folk()[o.who]; if (fled === 0) Biome.flee(w, o); else if (won === 0 || won === -1) {
      const f = Biome.settle(w, o, Womb.gives(Womb.read(r.text), Mother.store.rules)); everyone(b); const a = Mother.slain(r, o, f); if (a) { await Gain.play({ text: r.text, body: { x: o.x, y: o.y, turn: a.turn, size: o.size, tall: a.c.tall }, draw: (view, light, dt) => close(b, view, light, dt), map: Walk.host(), alone: !w.planted }); if (B !== b) return; }
      if (won === 0) Walk.send({ go: [f.x, f.y], run: false, to: f }); // it goes there and eats, if there is room in its belly
    } else Biome.settle(w); b.clash = false; if (won === 1 || won === -1) lost(b);
  }
  function close(b, view, light, dt, a = null) { // the land from close by, with Mother and whoever lies there, for a scene (gain.js, rooting.js). a: a creature that moves in it
    const m = map(), ray = m.sight(view.at, view), L = m.land({ ...b.L, inkWidth: b.L.inkWidth / .62 }), cast = [], { cam, opt } = m.shot(ray, 8, 1.35); Mother.depict(dt, null, L, cast, ray); if (a) { m.pose(a, dt, L.motion, b.time); cast.push({ slot: m.slot(a, a.c.size * ray.u * app.dots()), bones: a.bones }); }
    app.draw({ cam, opt: { ...opt, strands: light.strands, flora: backdrop(b, view, view.at, .5 * ray.hx), soil: [view.at[0], view.at[1], -.05, 3 * ray.far], land: ground(b, null, new Float32Array(16), 1, light) } }, L, cast); const [g] = app.layer(); Mother.shimmer(g, dt, ray.spot, ray.u, false, 0); return { ...ray, g };
  }
  // the place where they have met, seen from close by and from lower down, by a camera as flat as that of the map. A battle has a space of its own, in which both are true to size and face each other along x (arena.js). Here that is laid over the land
  function scenery(b, o) {
    const { w } = b, c = w.me, k = [b.me, actor(b, o)].reduce((p, q) => q.c.length > p.c.length ? q : p).k, turn = Math.atan2(o.y - c.y, o.x - c.x), C = k * Math.cos(turn), S = k * Math.sin(turn), [x, y] = Biome.closest(w.land, [(c.x + o.x) / 2, (c.y + o.y) / 2], 1), M = [C, -S, 0, x, S, C, 0, y, 0, 0, k, 0], calm = new Float32Array(16);
    const spot = p => [0, 4, 8].map(i => M[i] * p[0] + M[i + 1] * p[1] + M[i + 2] * p[2] + M[i + 3]), moved = B => { const T = new Float32Array(B.length); for (let i = 0; i < B.length; i += 12) for (let r = 0; r < 12; r += 4) for (let j = 0; j < 4; j++) T[i + r + j] = M[r] * B[i + j] + M[r + 1] * B[i + 4 + j] + M[r + 2] * B[i + 8 + j] + (j === 3 ? M[r + 3] : 0); return T; };
    return { look: () => LOOK(plan), pitch: .4, spot, draw({ cam, opt }, L, cast, dt) {
      const at = spot(cam.at), yaw = cam.yaw + turn, dist = cam.dist * k, wide = opt.scale * k, view = { yaw, pitch: cam.pitch, dist, at, pan: cam.pan.map(v => v * k), flat: true };
      app.draw({ cam: view, opt: { ...opt, full: opt.full * 12 / opt.scale, scale: 12, base: spot(opt.base), reach: 2.2 * wide, near: dist - 30, far: dist + 60, ripple: opt.ripple, flora: backdrop(b, view, [x, y], wide), land: ground(b, null, calm, 1) } }, L, [...cast.map(a => ({ ...a, bones: moved(a.bones) })), ...watching(b, view, [x, y], dt, L)]);
    } };
  }
  function rooted(b, o) { // some things are there only with Mother (hers), or only without her (waits). As she grows, the first spread out from her, and the others sink into the earth. Says whether it is there
    const { t, v } = o, g = b.root; if (t.hers) { const d = Math.hypot(t.x - plan.mother.x, t.y - plan.mother.y) / plan.mother.circle, s = soft(.8 * d, .8 * d + .2, g); v[3] = t.s * (d ? s : g); return g > 0 && v[3] > .01; } if (t.waits) { v[2] = t.z - 1.1 * o.high * soft(.02, .4, g); return g < .4; } return true;
  }
  function backdrop(b, { yaw, pitch }, [x, y], wide) { // what grows around it, without what would stand in the way
    const { right, back } = Kit.facing(yaw, pitch), far = 2.2 * wide; for (const g of b.things) { g.n = g.m = 0; for (const o of g.all) {
      if (!rooted(b, o)) continue; const { t, r, high } = o, u = Math.abs((t.x - x) * right[0] + (t.y - y) * right[1]), v = (t.x - x) * back[0] + (t.y - y) * back[1]; if (u > far + r || v < -9 * wide || v > 3 * wide || Math.hypot(u, v) < wide + r) continue; const clear = t.waits || high < .12 ? 1 : 1 - soft(-r - .4 * wide, -r, v) * (1 - soft(1.4 * wide + r, 1.8 * wide + r, u)); if (clear < .03) continue; // as the camera goes round, what comes between fades away
      if (clear < 1) { g.g.set(o.v, 12 * g.m); g.g[12 * g.m++ + 11] = clear; } else g.f.set(o.v, 12 * g.n++);
    } } return b.things.filter(g => g.n || g.m);
  }
  function watching(b, { yaw, pitch }, [x, y], dt, L) { // Mother, if they fight in front of her
    const { x: mx, y: my } = plan.mother, { back } = Kit.facing(yaw, pitch), clear = soft(3, 4.500, (x - mx) * back[0] + (y - my) * back[1]), cast = []; if (clear > .03 && Math.hypot(x - mx, y - my) < 14) Mother.depict(dt, null, L, cast, b.ray, { fade: clear }); return cast;
  }

  // ---- the things that stand on the land, ready to be drawn: 12 numbers each, in one list for every shape
  function stand(land) {
    const by = new Map(); for (const t of land.things) { const shape = t.shape || Flora.get(t.kind, t.i); let g = by.get(shape); if (!g) by.set(shape, g = { shape, all: [], n: 0, m: 0 }); const r = shape.r * t.s, high = shape.high * t.s; g.all.push({ t, r, high, fade: 1, v: [t.x, t.y, t.z, t.s, t.yaw, t.tx, t.ty, t.seed, ...t.tint, 1], tall: !t.waits /* Mother's mound is low and wide, and hides nobody */ && high > (t.kind === 'cushion' ? .1 : .55) }); } for (const g of by.values()) { g.f = new Float32Array(12 * g.all.length); g.g = new Float32Array(12 * g.all.length); } return [...by.values()];
  }
  function growth(b, ray, body, dt) { // those in the picture, or near enough to throw a shadow into it. What hides the led creature lets it shine through, and what stands in the mist is left out
    const { at, right, up, hx, hy, back, cp, sp } = ray, w = b.w, bx = back[0], by = back[1]; for (const g of b.things) { g.n = g.m = 0; for (const o of g.all) { if (!rooted(b, o)) continue; const { t, r, high } = o, x = t.x - at[0], y = t.y - at[1], u = x * right[0] + y * right[1], v = x * up[0] + y * up[1] + (t.z + high / 2) * up[2]; if (Math.abs(u) > hx + r + 2.5 || Math.abs(v) > hy + r * sp + high * cp + 2) continue; let a = b.open; if (a < 1) { let k = 0; if (r > 5) k = 1; else for (const [p, q] of [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]]) k = Math.max(k, known(w, t.x + p * r, t.y + q * r)); if (k < .06) continue; }
      if (o.tall) { const h = r > 5 ? body.some(p => p[0] !== undefined && behind(w, p, back)) : body.some(p => { const near = (t.x - p[0]) * bx + (t.y - p[1]) * by > -.3 * r; return near && Roam.enters(p, [p[0] + 14 * bx, p[1] + 14 * by, p[2] + 14 * back[2]], [[t.x - .72 * r, t.x + .72 * r], [t.y - .72 * r, t.y + .72 * r], [t.z, t.z + high]]) !== null; }); o.fade = clamp(o.fade + (h ? -dt : dt) / .3, 0, 1); }
      const thin = o.fade < 1, i = 12 * (thin ? g.m++ : g.n++), L = thin ? g.g : g.f; for (let k = 0; k < 11; k++) L[i + k] = o.v[k]; L[i + 11] = lerp(.2, 1, soft(0, 1, o.fade)); } } return b.things.filter(g => g.n || g.m);
  }
  // food: it can be eaten and comes back, so it is not one of the things that stand there. What there is, is said in the biome
  function larder(w) { return Object.keys(plan.foods).map(k => { const all = w.food.filter(f => f.kind === k); return { shape: Flora.get(plan.foods[k].shape), n: 0, m: 0, all: all.map(f => ({ f, seen: 0, was: f.ripe >= 1, up: 1, r: 0 })), f: new Float32Array(12 * all.length), g: new Float32Array(12 * all.length) }; }); }
  function foods(b, ray, dt) {
    const { at, right, up, hx, hy } = ray, w = b.w, a = b.me, meal = w.me.meal; for (const g of b.food) { g.n = g.m = 0; for (const o of g.all) {
      const f = o.f, ripe = f.ripe >= 1; if (ripe && !o.was) o.up = app.calm() ? 1 : 0; o.was = ripe; o.up = Math.min(1, o.up + dt / 1.1); const want = b.mode === 'world' ? 1 : Biome.spied(w, f); o.seen = dt ? o.seen + (want - o.seen) * (1 - Math.exp(-dt * 6)) : want;
      let z = 0, s = Math.cbrt(ripe ? f.left : 0); if (f.falls) { if (o.up < 1) { const t = o.up * 1.1; z = t < .6 ? 8 * (1 - (t / .6) ** 2) : 2.2 * (t - .6) * Math.max(0, .92 - t) * 4; } } else if (!ripe) s = .75 * soft(.55, 1, f.ripe); else s *= lerp(.75, 1, soft(0, .5, o.up));
      if (s < .06 || o.seen < .02) continue; const p = [f.x, f.y, z]; if (meal && meal.food === f) p.splice(0, 3, ...Walk.lifted(a, p, f.r * s));
      const x = p[0] - at[0], y = p[1] - at[1]; if (Math.abs(x * right[0] + y * right[1]) > hx + 2 || Math.abs(x * up[0] + y * up[1] + p[2] * up[2]) > hy + 3) continue; const thin = o.seen < .985, i = 12 * (thin ? g.m++ : g.n++); (thin ? g.g : g.f).set([...p, s * f.r / f.wide, 1.7 * f.i, 0, 0, f.i, ...f.tint, thin ? soft(0, 1, o.seen) : 1], i);
    } } return b.food.filter(g => g.n || g.m);
  }
  function behind(w, p, back) { for (let h = .2; h < 5; h += .25) { const x = p[0] + back[0] * h, y = p[1] + back[1] * h, z = p[2] + back[2] * h; if (z > 2.6) return false; for (const s of w.land.solids) if (s.big !== undefined && s.big && s.d(x, y) < -.15 && z < 1.6 && Math.hypot(x - plan.mother.x, y - plan.mother.y) > plan.mother.foot + .5) return true; } return false; }
  const known = (w, x, y) => { const n = w.know, i = Math.floor((x + w.half) * Biome.KNOW), j = Math.floor((y + w.half) * Biome.KNOW); return i < 0 || j < 0 || i >= n || j >= n ? 0 : w.known[j * n + i]; };
  function fields(b) { // the land as pictures for the renderer. The first never changes, the second does all the time
    const { land, know: n, known: K, now: N } = b.w, R = app.renderer; if (!b.tex) { const m = land.n, d = new Uint8Array(4 * m * m); for (let i = 0; i < m * m; i++) { d[4 * i] = 255 * land.moss[i]; d[4 * i + 1] = clamp(127.5 + land.water[i] / 8 * 255, 0, 255); d[4 * i + 2] = 255 * land.sun[i]; d[4 * i + 3] = 255 * land.cover[i]; } b.tex = [R.field(null, d, m), null]; b.seen = new Uint8Array(2 * n * n); }
    const s = b.seen; for (let i = 0; i < n * n; i++) { s[2 * i] = 255 * K[i]; s[2 * i + 1] = 255 * N[i]; } b.tex[1] = R.field(b.tex[1], s, n, true); return b.tex;
  }
  function water(b, dt) { // rings on the water: around whoever moves in it, and where a drop falls from the leaves
    const w = b.w, add = (x, y, a) => { if (b.rip.length < 8) b.rip.push({ x, y, a, t: 0 }); }; for (const r of b.rip) r.t += dt; b.rip = b.rip.filter(r => r.t < 2.6); if (app.calm()) { b.rip = []; return null; } for (const { c } of b.all) if (Biome.deep(w, c) > 0 && c.v > .1 && (c.splash = (c.splash || 0) - dt) <= 0) { add(c.x, c.y, .5); c.splash = .55; }
    if (plan.pools.length && (b.drip -= dt) <= 0) { b.drip = .5 + 1.6 * Math.random(); const g = plan.pools[Math.floor(Math.random() * plan.pools.length)], [x, y, r] = g[Math.floor(Math.random() * g.length)], a = Math.random() * TAU, d = r * .8 * Math.sqrt(Math.random()), p = [x + d * Math.cos(a), y + d * Math.sin(a)]; if (Math.hypot(p[0] - b.at[0], p[1] - b.at[1]) < 16) add(...p, .42); }
    const f = new Float32Array(32); b.rip.forEach((r, i) => f.set([r.x, r.y, .1 + .75 * r.t, r.a * (1 - r.t / 2.6) ** 1.5], 4 * i)); return { f, n: b.rip.length };
  }

  const ground = (b, rings, push, open, own) => { const { w } = b, [a, k] = fields(b), M = plan.mother, x = Mother.scene; const A = air(); return { half: w.land.half, know: w.half, a, b: k, stream: plan.stream || 0, sun: A.sun, shade: A.shade, mist: A.mist, glow: A.glow.map(v => v * (1 + .12 * x.mood.hit + 1.1 * Math.max(b.gift, x.flash) + .6 * (x.glows || 0) + .35 * Womb.sum(Mother.store.store) / plan.mother.room)), lamp: [M.x, M.y, 2.2, 6.4], mum: [M.x, M.y, b.root ? M.circle * b.root : -9, M.foot], rings, push, open, calm: app.calm(), ...(!b.root && { glow: [0, 0, 0] }), ...(own && { sun: A.sun.map(v => v * (1 - own.dim)), shade: A.shade.map(v => v * (1 - own.dim)), lamp: own.lamp, glow: A.glow.map((v, i) => lerp(v, A.gene[i], own.purple) * own.glow) }) }; }; // the land for the renderer. own: another light, for a scene

  function paint(dt, now) {
    const b = B, w = b.w, me = w.me, m = map(), f = 1 - Math.exp(-dt * 5), M = plan.mother, home = [M.x, M.y - .6], [who, much] = Mother.whom(); [who && who.x, who && who.y].forEach((v, i) => { b.at[i] += (lerp(home[i], v, much) - b.at[i]) * f; }); const at = [b.at[0], b.at[1], 0], ray = b.ray = m.sight(at), { W, H, back, far, sp, u, spot } = ray, L = m.land({ ...b.L, inkWidth: b.L.inkWidth / .62 }, true), senses = b.mode === 'senses'; b.open = clamp(b.open + (senses ? -dt : dt) / .5, 0, 1); if (!dt) b.open = senses ? 0 : 1;
    const on = k => senses && k !== 'touch' && w.senses[k], body = b.me ? m.middle(me, [-.48, -.2, .1, .3, .48]) : [] /* a few points of the led creature, which nothing may hide */, cast = [], push = new Float32Array(16); let pushed = 0; b.view = [];
    const x = Mother.scene, hid = !x.asleep && body.some(p => (M.x - p[0]) * back[0] + (M.y - p[1]) * back[1] > 0 && Roam.enters(p, p.map((v, i) => v + 14 * back[i]), [[M.x - 2.4, M.x + 2.4], [M.y - 2.4, M.y + 2.4], [0, x.mum.high]]) !== null); b.clear = clamp(b.clear + (hid ? -dt : dt) / .35, 0, 1); Mother.depict(dt, now, L, cast, ray, Math.hypot(M.x - at[0], M.y - at[1]) < far + 9 ? { fade: lerp(.24, 1, soft(0, 1, b.clear)) } : null);
    for (const a of b.all) {
      const c = a.c, mine = a === b.me, e = !mine && senses && c.sensed.eye; const known = mine || !senses ? 1 : Biome.seen(w, c); a.near = !!(e && (e.clear || a.near && e.px > Senses.CLEAR * .88 || known > .5 /* Mother sees it, or it was touched: no dark shape over it */)); const to = Math.max(known, a.near ? 1 : 0); a.seen = dt ? a.seen + (to - a.seen) * (1 - Math.exp(-dt * 9)) : to; a.glow = a.near ? Math.max(0, a.glow - dt / .35) : 1; const fade = a.seen, [x, y] = spot([c.x, c.y, c.alt]), r = 1.3 * c.size * u; if (!mine && (x < -r || x > W + r || y < -r || y > H + r)) continue;
      if (fade > .02 || e) m.pose(a, dt, L.motion * (w.over && mine ? .15 : 1), b.time); b.view.push(a); if (fade <= .02) continue; cast.push({ slot: m.slot(a, c.size * u * app.dots()), bones: a.bones, fade: fade > .985 ? 1 : fade, dry: mine ? b.dry : 0 }); if (pushed < 4) { const h = Roam.head(c); push.set([c.x + Math.cos(h) * .15 * c.size, c.y + Math.sin(h) * .15 * c.size, .42 * c.size + .25, c.alt + c.tall + .25], 4 * pushed++); }
    }
    const flora = [...growth(b, ray, body, dt), ...foods(b, ray, dt)], { cam, opt } = m.shot(ray, 8, 1.35), goal = Walk.goal(false, [.99, .96, .86]), f0 = b.foe, rings = [f0 && { at: [f0.x, f0.y, .62 * f0.size, .9], col: [.93, .30, .20] } /* whom it would attack */, Walk.ring(true), b.me && m.ring(me, true, dt, Biome.LAND.brink(w, me)) /* how far it can leap */];
    m.lend({ ...b, w: { ...w, puffs: w.puffs.filter(p => p.by.scent.food || !w.planted || Math.hypot(p.x - M.x, p.y - M.y) > M.circle - .5) } }, kit => { const clouds = on('chemo') ? kit.smells(spot, u, W, H, false) : null; app.draw({ cam, opt: { ...opt, goal, rings, clouds, flora, soil: [at[0], at[1], -.05, 3 * far] /* hides what lies in the ground */, land: ground(b, water(b, dt), push, soft(0, 1, b.open)) } }, L, cast); });
    const [g] = app.layer(); m.lend(b, kit => kit.cues({ g, W, H, P: spot, u, dark: false, on, senses: true, dt, sp })); Mother.shimmer(g, dt, spot, u, false, .3 * b.gift); if (b.me) needs(g, dt); Walk.act(); Walk.words();
  }
  // what the creature needs, over its back (signs in walk.js). Each shows only while that matters, and while it drinks or eats
  function needs(g, dt) {
    const { w } = B, c = w.me, m = c.meal && c.meal.food, late = w.ate && w.t - w.ate.t < 2.5, as = m ? m.load ? 'sack' : 'self' : late ? w.ate.sack ? 'sack' : 'self' : w.energy < .5 ? 'self' : null; // the apple tells how fed it is, or how full of food for Mother while it eats that
    Walk.signs(g, dt, { water: { as: !w.over && (w.water < .55 || w.wet && w.water < .97) && 'water', full: () => w.water, low: () => w.water < .25 && !w.wet }, food: { as: !w.over && as, full: k => k === 'sack' ? Roam.full(c) : w.energy, low: k => k === 'self' && w.energy < .15 } });
  }

  function show() { const p = plan; tell(''); sync(); load(p).then(F => { if (p !== plan) return; sync(); return picture(F); }, e => tell(e.message, true)); }

  return {
    sync, leave, cancel, folk: () => load(Biome.FOREST) /* those that Mother knows on her own map */, choose(id) { chosen = id; sync(); }, get on() { return !!B; }, get now() { return B; }, set mode(k) { B.mode = k; app.touch(); }, LOOK, AIR,
    open: show, close: cancel,
    init(a) {
      app = a; const places = Biome.ALL.map(p => ({ id: p.id, name: p.name, img: app.fresh(p.id + '.jpg') })); menu = Picker.make('bb', 'bm-main', 'the biome', (box, find, now, pick) => app.fill(box, find, now, pick, null, places)); Rooting.init(app);
      $('bm-place').onclick = () => { if (!job) menu.open({ on: $('bm-place'), title: 'Choose a biome', r: { id: plan.id }, done(id) { plan = Biome.ALL.find(p => p.id === id); show(); } }); }; $('bm-go').onclick = go; $('bm-stop').onclick = cancel; }
  };
})();
