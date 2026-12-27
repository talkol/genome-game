// Leading a creature over a map: what the player does there, the buttons and the words over the picture, and what the creature shows of itself. It is the same on every map: that of the Senses item (prowl.js), Mother's own (mother.js) and the biomes (trek.js).
// A tap on the ground or the keys send the creature there. A tap on an animal leads up to it, and twice attacks it, on a map that has fights (trek.js).
// What the creature can do with something it stands beside shows as round buttons at the bottom, pictures without words. Walking on is the answer no. A double tap on it, or on Mother where she stands, opens the status page (status.js), and so does the button with a paw.
// How anyone gets about is decided in roam.js, and how the map is drawn in prowl.js.
const Walk = (() => {
  const { $, el, clamp, soft, fine } = Kit;
  let app, M = null /* the map that the player is on, as begin got it */, was = ''; // was: light or dark, before a map with a light of its own

  // ---- a map takes the controls, until end. m is what it says about itself:
  // b: what it keeps while the player is there: w (its rules, see roam.js), ray (its camera, sight in prowl.js), cubes, time. The controls keep theirs in the same place:
  //   order: where the creature goes (step in roam.js). Every new one is an object of its own, so that a creature that eats notices when it is sent somewhere else
  //   With beast it leads to that animal, and with strike: true it attacks it there. The map sees to both
  //   keys: those held down, mark: when the last order was given, moved: when the player gave the first one, note: what has just happened, zoom: see lens
  // me(): the led creature on the map, or nothing. frame, paint, restore, view: for the stage (enter in app.js). leave(): back to the panel. status(who): the page of 'one', the led creature, or of 'mum'
  // lines(): the words while nothing has happened: [who it is about, what it says, what kind of words these are]
  // acts(): what the creature can do where it stands: { k: which of ACTS, go(): it does it, full: 0 to 1, if that takes something and it may have too little of it }, the first also by the space bar. beasts(): the animals that a tap can mean
  // near, far: how much the view can be zoomed. And if there is any of it: more: the other buttons it has, of mode, set, map and tools. settings(): what the gear does. mum: where Mother stands. ui: its own light. space(): what the space bar does
  // foods(): the food that can be tapped, takes(food): whether the creature could eat that now. visit(food, run): the order that leads there, if the map wants more than to: the food. busy(): something else takes the keys, and no page opens. shut(): whether a tap has only closed something
  const MORE = ['mode', 'set', 'map', 'tools'];
  function begin(m) {
    M = m; Object.assign(m.b, { order: {}, keys: new Set(), mark: -9, moved: null, tapped: null, note: null, said: null, kind: '', hushed: false, offers: '', dish: null, zoom: lens(m.near, m.far) }); was = $('stage').dataset.ui; enter();
    for (const k of MORE) $('pw-' + k).hidden = !(m.more || []).includes(k); $('pw-kinds').hidden = $('pw-say').hidden = $('pw-acts').hidden = true; $('pw').hidden = $('pw-me').hidden = false; addEventListener('keydown', key, true); addEventListener('keyup', key, true); addEventListener('blur', drop); focus();
  }
  function enter() { app.enter({ frame: M.frame, restore: M.restore, view: M.view, tap, zoom: k => M.b.zoom.by(k) }); if (M.ui) $('stage').dataset.ui = M.ui; $('stage').dataset.mode = 'map'; }
  function end() { Status.end(); Battle.end(); Scene.end(); removeEventListener('keydown', key, true); removeEventListener('keyup', key, true); removeEventListener('blur', drop); $('pw').hidden = true; if (M.ui) $('stage').dataset.ui = was; delete $('stage').dataset.mode; M = null; }
  const host = () => { const m = M, cam = { ...app.cam }; return { ui: m.ui && was, paint: () => m.paint(0), lost: m.restore, back() { enter(); Object.assign(app.cam, cam); focus(); } }; }, focus = () => $('view').focus({ preventScroll: true }); // host: what a page over the map (status.js), or a battle, has to know of it. back(): the map again, as it was

  // ---- where to go
  const KEYS = { w: [0, 1], a: [-1, 0], s: [0, -1], d: [1, 0], arrowup: [0, 1], arrowleft: [-1, 0], arrowdown: [0, -1], arrowright: [1, 0] }, goes = c => !!c && (c.moves.length > 0 || !!c.fly), runs = c => c.moves.length > 1, drop = () => { if (M) M.b.keys.clear(); };
  function send(order) { const { b } = M; b.order = order; b.mark = b.time; b.moved ??= b.time; }
  function key(e) {
    if (Status.on || Battle.on || Scene.on || M.busy && M.busy() || e.ctrlKey || e.metaKey || e.altKey) return; const { b } = M, k = e.key.toLowerCase(), c = M.me(), way = KEYS[k], stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (e.type === 'keyup') { b.keys.delete(k); if (k === 'shift' && b.keys.size) b.order.run = false; return; } if (k === 'escape') { stop(); return M.leave(); } // the panel under it stays open
    if (!e.repeat) { if (k === 'enter' && e.target === $('view')) { stop(); return status(); } if (k === 'm' && M.mum) { stop(); return status('mum'); } if (k === ' ' && !(e.target instanceof HTMLButtonElement)) { if (enough()) return stop(); const a = offers()[0], go = a ? a.go : M.space; if (go) { stop(); return go(); } } }
    if (!goes(c)) return; if (k === 'shift' && b.keys.size) b.order.run = runs(c); if (k === 'f' && !e.repeat && (c.fly || c.spring) && !c.soft) { const go = Roam.ahead(b.w, c); if (go) { stop(); send({ go, run: false }); } return; }
    if (!way || k.startsWith('arrow') && e.target.closest && e.target.closest('[role=radiogroup]')) return; stop(); if (b.keys.has(k)) return; b.keys.add(k); send({ go: null, run: e.shiftKey && runs(c) });
  }
  function steer(dt) { // before each step: which way the keys lead that are held down, as seen on the screen. The view follows the hand
    const { b } = M; let x = 0, y = 0; for (const k of b.keys) { x += KEYS[k][0]; y += KEYS[k][1]; } const t = app.cam.yaw, C = Math.cos(t), S = Math.sin(t); b.order.way = x || y ? [C * x - S * y, S * x + C * y] : null; if (b.order.way) b.order.go = null; b.zoom.follow(dt);
  }
  // what is under a point of the screen. off: how far it is from there to a place
  const off = (x, y, p) => { const q = M.b.ray.spot(p); return Math.hypot(q[0] - x, q[1] - y); };
  function hit(x, y) { // who: 'one', the led creature, or 'mum'. food: that lies there, beast: an animal. If one of them is closer to the finger than the middle of the creature, it comes first
    const { u } = M.b.ray, c = M.me(), d = c ? off(x, y, [c.x, c.y, c.alt + .3 * c.size]) : 1e9; let food = null, least = Math.max(28, .8 * u); for (const f of M.foods ? M.foods() : []) { const d = off(x, y, [f.x, f.y, .12]); if (d < least) { least = d; food = f; } } let beast = null; for (const o of M.beasts ? M.beasts() : []) { const d = off(x, y, [o.x, o.y, o.alt + .3 * o.size]); if (d < Math.max(28, .5 * o.size * u) && d < least + 12) { least = d; beast = o; food = null; } }
    if (c && d < Math.max(26, .5 * c.size * u)) return (food || beast) && least < d ? { food, beast } : { who: 'one' }; return M.mum && off(x, y, [...M.mum, .42 * Mother.BIG]) < .8 * Mother.BIG * u && !beast ? { who: 'mum' } : { food, beast };
  }
  function ground(x, y) { // the place on the land. On a cube it is the place where the cube is met, and from there Roam.reach leads to its foot
    const { ray: { at, right, up, back, hx, hy, W, H }, cubes } = M.b, u = (x / W * 2 - 1) * hx, v = (1 - y / H * 2) * hy, t = v * up[2] / back[2], p = [0, 1].map(i => at[i] + right[i] * u + up[i] * v - back[i] * t); if (!cubes) return p;
    const h = 4 / back[2], top = [p[0] + back[0] * h, p[1] + back[1] * h, 4], low = [...p, 0]; let first = 2; for (const c of cubes) { if (c.fade < .9) continue; const t = Roam.enters(top, low, [[c.x, c.x + c.n], [c.y, c.y + c.n], [0, c.n]]); if (t !== null && t < first) first = t; } return first > 1 ? p : [0, 1].map(i => top[i] + (low[i] - top[i]) * first);
  }
  const TWICE = 400 /* ms */, enough = () => { if (!M || !M.mum || !Mother.scene.kid) return false; app.veil(700, () => M.paint(0)); Mother.ripen(); return true; }; // the player has seen enough of a creature that grows: it is grown up at once
  const SIDE = 1.6; // how close to the middle of Mother a tap on her leads. Nobody gets that far, but it is on the right side of her
  function tap(x, y, t) { // once: go there. Twice: hurry. It sets off at the first tap already, and the second only makes it faster. Who can fly does so if the place is inside its ring (crossing in roam.js). Twice on the led creature or on Mother: the status. Once on the creature does nothing, since it stands there already, and once on Mother leads to her side. While a creature grows, once anywhere ends the growing
    if (!M || !M.b.ray || M.shut && M.shut()) return; const { b } = M, c = M.me(), l = b.tapped, { who, food, beast } = hit(x, y), twice = !!l && t - l.t < TWICE && Math.hypot(x - l.x, y - l.y) < 40; if (twice && l.who) { b.order = l.was; b.tapped = null; return status(l.who); } if (twice && l.ended) return; /* it was meant for what the first tap has ended */ const now = b.tapped = { x, y, t, who, was: b.order };
    if (!c) { const end = () => { if (M && M.b.tapped === now) now.ended = enough(); }; if (who) setTimeout(end, TWICE); /* on Mother it may be the first of two */ else end(); return; }
    if (who === 'one' || !goes(c)) return; focus(); const run = twice && runs(c); if (beast) return send({ go: [beast.x, beast.y], run, beast, strike: twice }); if (food) return dine(food, run);
    const e = b.w.half - .5, a = who && Math.atan2(c.y - M.mum[1], c.x - M.mum[0]), p = who ? [M.mum[0] + SIDE * Math.cos(a), M.mum[1] + SIDE * Math.sin(a)] : ground(x, y); send({ go: Roam.reach(b.w, c, p.map(v => clamp(v, -e, e))), run });
  }
  // the mark on the land where the order leads, for the renderer. It is one ring for walking, two for running and a ring of dots for going quietly
  function goal(dark, col = dark ? [.93, .96, .96] : [.2, .15, .18]) { const { order: { go, to, run }, mark, time } = M.b, c = M.me(); return c && go ? { at: [...(to ? [to.x, to.y] : go), 1 + .5 * (1 - soft(0, .35, time - mark)), run ? 1 : Roam.sneaks({ ...c, gait: 0 }) ? -1 : 0], col } : null; }

  // the zoom is elastic. What the hand asks for (aim) may go past the limits, but the picture follows it less and less, and springs back once the hand lets go. All in logarithms, so that near and far feel the same
  const STRETCH = .3, lens = (near, far) => ({ aim: 0, at: 0, set: 1, least: Math.log(near), most: Math.log(far),
    by(k) { const m = app.calm() ? 0 : 1.2; this.aim = clamp(this.aim + Math.log(k), this.least - m, this.most + m); },
    follow(dt) {
      const z = this, cam = app.cam, held = app.pinched; if (cam.zoom !== z.set) z.aim = z.at = Math.log(cam.zoom); // the camera was put back to its start
      const end = clamp(z.aim, z.least, z.most); let over = z.aim - end; if (over && !held) { over *= Math.exp(-5 * dt); if (Math.abs(over) < .004) over = 0; z.aim = end + over; }
      const to = end + Math.sign(over) * STRETCH * (1 - 1 / (1 + .55 * Math.abs(over) / STRETCH)); z.at += (to - z.at) * (1 - Math.exp(-(held ? 40 : 13) * dt)); if (Math.abs(to - z.at) < 1e-4) z.at = to; cam.zoom = z.set = Math.exp(z.at);
    }
  });

  // ---- the status page. Without who it is the creature, or Mother while nobody is out
  function status(who = M.me() ? 'one' : 'mum') { if (M.busy && M.busy()) return; drop(); M.status(who); }

  // ---- what it can do where it stands. The round buttons come and go with what it stands beside. d: the picture, about 48 wide
  const ACTS = { // attack: the marks of three claws, eat: an apple with a bite taken out of it, like the one over its back (signs), plant: Mother's heart between two leaves, and her roots
    attack: ['Attack', '<path d="M17 5C18.500 17 15 30 5 41 18 34 24.500 20 22.500 6.500 21 5 19 4.500 17 5zM29 4C30.500 18 27 33 16 45.500 30 37 37 21 34.500 5.500 33 4 31 3.500 29 4zM40.500 9C41.500 20 38.500 31 29.500 41 41 34 47 21.500 45.500 10.500 44 9 42 8.500 40.500 9z"/>'],
    plant: ['Plant Mother', '<path d="M24 3.500C29.500 8 32 13 32 17.500 32 22.500 28.500 26 24 26 19.500 26 16 22.500 16 17.500 16 13 18.500 8 24 3.500z"/><path d="M25.500 34.500C26.500 27.500 33.500 23.500 42.500 24 41 31.500 34 36.500 25.500 34.500zM22.500 34.500C21.500 27.500 14.500 23.500 5.500 24 7 31.500 14 36.500 22.500 34.500z"/><path fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" d="M24 28V44M24 37C20 38.500 16 40 12.500 44M24 37C28 38.500 32 40 35.500 44"/>'],
    eat: ['Eat', '<path d="M24 15C34 9.500 40 20 38.700 28.500 37.300 38.500 30 43 24 43 18.500 43 12.500 39.500 10.200 32.500A6.200 6.200 0 0 0 14.500 24.500 6.200 6.200 0 0 0 13.500 14.400C16.500 12.300 20.300 13 24 15z"/><path d="M22.600 13.500C22.600 9 25 5 30 3.500L31.200 6C27.500 7.500 25.700 10 25.600 13.600z"/>']
  };
  // Food that lies beside it is one of these things. By itself it only eats what its mouth meets, and that is not easy to hit. The button leads its mouth there. Nothing while it eats, or is on its way there already
  function dish() { const { b } = M, c = M.me(), { order: o } = b; let best = null, least = Roam.CLOSE; if (goes(c) && M.takes && !c.meal && !c.flight && !c.hop) for (const f of M.foods()) { const d = Roam.gap(c, f) - (f === b.dish ? .1 : 0) /* so that the button does not come and go at the edge */; if (d < least && !(o.to === f && o.go) && M.takes(f)) { least = d; best = f; } } return b.dish = best; }
  const dine = (food, run) => { const { b } = M, o = M.visit ? M.visit(food, run) : { go: Roam.reach(b.w, M.me(), [food.x, food.y]), run, to: food }; if (o) send(o); };
  const ring = dark => { const f = dish(); return f && { at: [f.x, f.y, f.r + .3, .9], col: dark ? [1, .76, .28] : [.78, .45, 0] }; }; // around that food, for the renderer. dark: the land there is
  const offers = () => { const f = dish(); return [...(M.acts ? M.acts() : []), ...(f ? [{ k: 'eat', go: () => dine(f, false) }] : [])]; };
  function act() { // with every picture
    const { b } = M, L = offers(), now = L.map(a => a.k + (a.full === undefined ? '' : Math.floor(24 * a.full + 1e-6))).join(); if (b.offers === now) return; b.offers = now; const box = $('pw-acts'); box.hidden = !L.length; box.replaceChildren(...L.map(({ k, full }) => { const [t, d] = ACTS[k], e = el('button', { innerHTML: `<svg viewBox="0 0 48 48" aria-hidden="true">${d}</svg>`, onclick() { const a = offers().find(a => a.k === k); if (a) a.go(); } }); e.dataset.k = k; e.setAttribute('aria-label', full < 1 ? `${t}, ${Math.floor(100 * full)}% of what it takes` : t); if (full !== undefined) { e.style.setProperty('--full', full); e.classList.toggle('short', full < 1); } return e; }));
  }
  function refuse(k) { const e = $('pw-acts').querySelector(`[data-k=${k}]`); if (!e || app.calm()) return; e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); } // it can't do that yet: the button shakes its head

  // ---- the words. say: something has happened. It stays for some seconds, and then the lines of the map are back. A tap on them puts them away until they are of another kind
  function say(t, seconds = 6) { const { b } = M; b.note = t ? { t, till: b.time + seconds } : null; }
  function words() { // with every picture
    const { b } = M, me = $('pw-me'), whose = `Status of ${M.me() ? 'your creature' : 'Mother'}`; if (me.getAttribute('aria-label') !== whose) me.setAttribute('aria-label', whose); if (b.note && b.time > b.note.till) b.note = null; let who = '', t = '';
    if (b.note) ({ t } = b.note); else { let kind; [who, t, kind] = M.lines(); if (kind !== b.kind) { b.kind = kind; b.hushed = false; } if (b.hushed) who = t = ''; } const all = `${who}|${t}`; if (b.said === all) return; b.said = all; $('pw-say').hidden = !t; if (t) $('pw-say').firstElementChild.replaceChildren(...(who ? [el('strong', { textContent: who }), ' ', t] : [t]));
  }
  function hush() { const { b } = M; if (b.note) b.note = null; else b.hushed = true; words(); focus(); }
  const knows = () => M.b.moved !== null && M.b.time > M.b.moved + 2; // whether the player has found out how to get about. The words stay a little longer
  function how(c) { // that is what they say until then
    const mouse = fine(), run = runs(c), view = mouse ? 'Drag to turn the view, scroll to zoom.' : 'Drag to turn the view, pinch to zoom.', keys = 'W\u00a0A\u00a0S\u00a0D'; if (c.fly && !c.soft) return `${mouse ? 'Click' : 'Tap'} inside the ring to fly there, outside it to walk${run ? ', twice to run' : ''}. Flying is tiring, and it rests on the ground. ${mouse ? `Or use ${keys}, and F to fly ahead. ` : ''}${view}`;
    return mouse ? `Click on the ground to go there${run ? ', double-click to hurry' : ''}. Or use ${keys}${run ? ', with Shift to hurry' : ''}${c.spring ? ', and F to leap' : ''}. ${view}` : `Tap the ground to go there${run ? ', tap twice to hurry' : ''}. ${view}`;
  }

  // ---- what the led creature shows of itself. a: it on the map (actor in prowl.js)
  // its belly is round with what it carries, hunger makes it thin, and what it has just swallowed slides down as a lump. load, thin: 0 to 1, gulp: how far that has come, 0 to 1
  function belly(a, dt, load, thin = 0, gulp = 1) {
    const { c } = a, f = 1 - Math.exp(-2.5 * dt), g = a.girth ||= { load, thin, at: new Map((T => T.map((e, i) => [e.id, T.length > 1 ? i / (T.length - 1) : .5]))(a.body.els.filter(e => !e.host))) }; g.load += (load - g.load) * f; g.thin += (thin - g.thin) * f; if (g.load < .002 && g.thin < .002 && gulp >= 1) { c.bulk = null; return; }
    c.bulk ||= new Float32Array(a.n); const lump = .5 * soft(0, .12, gulp) * (1 - soft(.6, 1, gulp)), hump = (u, w) => Math.exp(-((u / w) ** 2)); for (const { id } of a.body.els) { const u = g.at.get(id); c.bulk[id] = u === undefined ? -.12 * g.thin : lump * hump(u - .06 - .5 * gulp, .16) - .3 * g.thin + .8 * Math.sqrt(g.load) * hump(u - .5, .27); } // u: from its head to its tail, nothing for a limb
  }
  // what it needs or takes in, over its back: a drop for water and an apple for food (badge in prowl.js). L: { water, food }, each { as: what it stands for now, or nothing if it is of no interest, full(as): 0 to 1, low(as): whether there is hardly any left }
  function signs(g, dt, L) {
    const { b } = M, c = M.me(), S = c.signs ||= {}, [x, y] = b.ray.spot([c.x, c.y, c.alt + c.tall + .5]), K = Object.keys(L); for (const k of K) { const { as, full } = L[k], s = S[k] ||= { shown: 0, as: null, full: 0 }; s.shown = clamp(s.shown + (as && as === s.as ? dt : -dt) / .4, 0, 1); if (as && !s.shown) { s.as = as; s.full = full(as); } else if (s.as) s.full += (full(s.as) - s.full) * (1 - Math.exp(-6 * dt)); }
    const wide = K.length > 1 ? 12.5 * soft(0, 1, Math.min(...K.map(k => S[k].shown))) : 0; K.forEach((k, i) => { const s = S[k]; Prowl.map.badge(g, x + (i ? wide : -wide), y - 16, k, s.shown, s.full, !app.calm() && s.as && L[k].low && L[k].low(s.as) ? .5 + .5 * Math.sin(b.time * 7) : 0); });
  }
  // food that a hand, a claw or a jaw has picked up is where that is, until it is swallowed, and with a mouth that stays above the ground it rises there. at: where it lies, r: how large it still is. eats: see Roam.table
  function lifted(a, at, r) {
    const { c, M: m, eats: { clip, up } } = a, { fx } = clip, u = c.clock / clip.seconds; if (u <= fx.grab || fx.stay || !m) return up ? [at[0], at[1], (up + c.alt) * soft(0, fx.grab, u)] : at;
    const [C, S, k, x, y, z] = m, q = a.rig.tip(fx.from, fx.end); return [C * q[0] - S * q[1] + x, S * q[0] + C * q[1] + y, Math.max(0, k * q[2] + z - r)];
  }

  return {
    begin, enter, end, host, focus, steer, send, goal, ring, say, words, act, refuse, how, belly, signs, lifted, get on() { return !!M; }, get knows() { return knows(); },
    init(a) { app = a; $('pw-leave').onclick = () => M.leave(); $('pw-me').onclick = () => status(); $('pw-set').onclick = () => { if (M.busy && M.busy()) return; drop(); M.settings(); }; $('pw-hush').onclick = hush; }
  };
})();
