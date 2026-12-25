// The Mother panel, and Mother on the stage: breeding an embryo in her chamber, growing it from her store of biomass, keeping or reabsorbing what has grown, bringing her prey, and changing what all of this costs.
// The rules are in womb.js and her body in bloom.js. The stage is the map of the Senses item with her in its middle (prowl.js, roam.js). Bodies are drawn by the renderer, the glow and the grains of biomass on the flat layer over the picture.
const Mother = (() => {
  const $ = id => document.getElementById(id), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2;
  const num = v => v >= 100 ? Math.round(v).toLocaleString('en') : String(+v.toPrecision(2)), metre = v => v < .01 ? num(v * 1000) + ' mm' : v < 1 ? num(v * 100) + ' cm' : num(v) + ' m', kilo = v => v < .001 ? num(v * 1e6) + ' mg' : v < 1 ? num(v * 1000) + ' g' : v < 1000 ? num(v) + ' kg' : num(v / 1000) + ' t', whole = v => Math.round(v).toLocaleString('en');
  const KEY = 'genome-viewer-mother', SHOWN = ['poison-dart-frog', 'greyhound', 'tyrannosaurus-rex']; // SHOWN: what they cost says how the rules work
  let app, W = null /* her store and her child, see womb.js */, P = { base: null, donor: null, level: 'moderate', prey: 'crocodile', auto: true }, X = null /* the scene on the stage */, turn = 0, busy = false, dry = false, slot = 'base';
  const price = r => Womb.price(Womb.read(r.text), W.rules);

  // ---- kept in the browser, so that a refresh does not lose it
  let timer = 0; const state = () => ({ ...W, P }), save = () => { clearTimeout(timer); timer = setTimeout(write, 200); }, write = () => { clearTimeout(timer); try { localStorage.setItem(KEY, JSON.stringify(state())); } catch { } };
  function load(kept) { let s = kept; if (!s) try { s = JSON.parse(localStorage.getItem(KEY)); } catch { } W = Womb.start(s); if (s && s.P) for (const k in P) if (typeof s.P[k] === typeof P[k] || k === 'donor' || k === 'base') P[k] = s.P[k]; if (!Breeding.LEVEL[P.level]) P.level = 'moderate'; if (W.child && typeof W.child.rec.text !== 'string') W.child = null; }

  // ---- the panel
  const tell = (t, bad) => { $('ma-msg').textContent = t; $('ma-msg').classList.toggle('bad', !!bad); };
  const face = (b, r) => { const i = b.querySelector('.th'); i.textContent = ''; i.style.cssText = r ? app.thumb(r) : ''; i.classList.toggle('none', !i.style.backgroundImage); if (!r) i.append(el('span', { textContent: 'None' })); };
  function radios(box, items, now, pick) { box.replaceChildren(...items.map(([k, t]) => { const b = el('button', { textContent: t }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', k === now); b.tabIndex = k === now ? 0 : -1; b.dataset.k = k; b.onclick = () => { pick(k); box.querySelector(`[data-k=${k}]`).focus(); }; return b; })); box.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = items[(items.findIndex(i => i[0] === now) + d + items.length) % items.length][0]; pick(n); box.querySelector(`[data-k=${n}]`).focus(); }; }
  const act = (t, f, main, off) => { const b = el('button', { textContent: t, onclick: f, disabled: !!off || busy }); if (main) b.className = 'main'; return b; };
  function sync() {
    if (!app || !W || !app.current()) return; if (P.auto || !app.find(P.base)) { const c = app.current(); P.base = c === 'custom' ? P.base && app.find(P.base) ? P.base : app.own() : c; } if (P.donor && !app.find(P.donor)) P.donor = null; if (!app.find(P.prey)) P.prey = SHOWN[1]; W.brood = W.brood.filter(b => app.find(b.id)); // one that was dropped from the family is gone here too
    const c = W.child, b = app.find(P.base), d = app.find(P.donor), solo = !d || d.text === b.text; $('ma-empty').hidden = !!c; $('ma-child').hidden = !c;
    if (!c) { for (const [id, r] of [['ma-base', b], ['ma-donor', d]]) { face($(id), r); $(id).querySelector('strong').textContent = r ? r.name : 'Mutate on its own'; } $('ma-donor').querySelector('small').textContent = d ? 'Donor' : 'Donor, optional'; radios($('ma-vars'), Object.entries(Breeding.LEVEL).map(([k, [t]]) => [k, t]), P.level, k => { P.level = k; save(); sync(); }); $('ma-go').textContent = `${solo ? 'Mutate' : 'Breed'} an embryo for ${W.rules.embryo}`; $('ma-go').disabled = busy || !Womb.can(W); }
    else child(c); const r = app.find(P.prey); face($('ma-prey'), r); $('ma-prey').querySelector('strong').textContent = r.name; const w = Womb.prey(Womb.read(r.text), W.rules); $('ma-worth').textContent = `${kilo(Womb.read(r.text).mass)}. Growing one would cost ${whole(price(r).total)}.`; $('ma-feed').textContent = `Bring it to her for ${whole(w)}`; $('ma-feed').disabled = busy;
    $('ma-kept').hidden = !W.brood.length; $('ma-list').replaceChildren(...W.brood.map(q => { const r = app.find(q.id), i = el('i', { className: 'th' }), u = act('Use as base', () => { P.base = q.id; P.auto = false; save(); sync(); tell(`${r.name} is the base of the next embryo.`); }, false, P.base === q.id), a = act(`Reabsorb for ${whole(Womb.refund(q.paid, W.rules))}`, () => absorb(q.id)); i.style.cssText = app.thumb(r); return el('li', {}, i, el('div', {}, el('strong', { textContent: r.name }), el('div', { className: 'btns' }, u, a))); }).reverse());
    rules(); tally(); meter();
  }
  function child(c) {
    const r = c.rec, f = Womb.read(r.text), q = price(r), back = whole(Womb.refund(c.paid, W.rules)), e = c.stage === 'embryo', short = Math.ceil(c.stage === 'embryo' ? q.total - W.store : c.price - c.paid - W.store); face($('ma-face'), r.img ? r : null); if (!r.img) $('ma-face').querySelector('.th').textContent = ''; $('ma-name').textContent = r.name; $('ma-body').textContent = `${e ? 'Will grow to' : c.stage === 'growing' ? 'Growing to' : ''} ${metre(f.length)} and ${kilo(f.mass)}.`.trim();
    const s = $('ma-sum'); if (s.dataset.of !== r.name + r.text.length) { s.dataset.of = r.name + r.text.length; s.replaceChildren(...(r.sum && r.sum.icons.length ? [Change.row(r.sum, true)] : [])); s.setAttribute('aria-label', r.sum ? 'What changed. ' + Change.words(r.sum) : ''); } s.hidden = !s.children.length || c.stage !== 'embryo';
    $('ma-cost').hidden = !e; if (e) $('ma-cost').replaceChildren(...[['Size', q.size], ['Muscle and armor', q.tissue], ['Organs', q.organs], ['Cost to grow', q.total]].map(([t, v]) => el('div', {}, el('dt', { textContent: t }), el('dd', { textContent: whole(v) })))); $('ma-fill').hidden = c.stage !== 'growing';
    $('ma-note').textContent = e ? short > 0 ? `She has ${whole(W.store)}. Growth will pause when that runs out, until she gets ${whole(short)} more.` : '' : c.stage === 'growing' ? '' : `It took ${whole(c.price)} to grow. Keep it in your family, or take part of the biomass back.`;
    $('ma-acts').replaceChildren(...(e ? [act(`Grow it for ${whole(q.total)}`, grow, true, W.store <= 0), act(`Breed another for ${W.rules.embryo}`, breed, false, !Womb.can(W)), act('Discard', discard)] : c.stage === 'growing' ? [act(`Reabsorb for ${back}`, () => absorb())] : [act('Keep it', keep, true), act(`Reabsorb for ${back}`, () => absorb())])); if (c.stage === 'growing') progress(c);
  }
  function progress(c) { const b = $('ma-fill'), v = 100 * c.paid / c.price; b.style.setProperty('--v', v.toFixed(1) + '%'); b.setAttribute('aria-valuenow', Math.round(v)); $('ma-note').textContent = dry ? `Growth has paused at ${whole(c.paid)} of ${whole(c.price)}. Bring her prey, or reabsorb a creature.` : `${whole(c.paid)} of ${whole(c.price)} used.`; const a = $('ma-acts').firstChild; if (a) a.textContent = `Reabsorb for ${whole(Womb.refund(c.paid, W.rules))}`; }
  const says = (k, v) => k === 'power' ? num(Math.pow(16, v)) + ' times as much' : whole(v) + Womb.RULES[k][5];
  function rules() {
    const box = $('ma-rules'); if (!box.children.length) for (const k of Womb.KEYS) { const [name, a, b, st] = Womb.RULES[k], id = 'mr-' + k, r = el('input', { type: 'range', id, min: a, max: b, step: st }), row = el('div', { className: 'row' }, el('label', { htmlFor: id, textContent: name }), el('output'), r); row.dataset.k = k; r.oninput = () => { Womb.change(W, k, +r.value); save(); sync(); }; box.append(row); }
    for (const row of box.children) { const k = row.dataset.k, r = row.querySelector('input'); if (+r.value !== W.rules[k]) r.value = W.rules[k]; row.querySelector('output').textContent = says(k, W.rules[k]); r.setAttribute('aria-valuetext', says(k, W.rules[k])); }
    const p = Womb.plain(); $('ma-plain').disabled = Womb.KEYS.every(k => p[k] === W.rules[k]); $('ma-eg').replaceChildren(...SHOWN.map(id => app.find(id)).filter(Boolean).map(r => el('li', {}, el('span', { textContent: r.name }, el('small', { textContent: ' ' + kilo(Womb.read(r.text).mass) })), el('b', { textContent: whole(price(r).total) }))));
  }
  function tally() { // what came in and what went out
    const t = W.tally, many = (n, one, more) => `${n} ${n === 1 ? one : more}`, L = [[t.embryos, many(t.embryos, 'embryo', 'embryos'), -t.forEmbryos], [t.forBodies > 0, many(t.bodies, 'body grown', 'bodies grown'), -t.forBodies], [t.hunts, many(t.hunts, 'prey', 'prey'), t.prey], [t.returns, many(t.returns, 'body reabsorbed', 'bodies reabsorbed'), t.back], [t.lost >= .5, 'Did not fit in her store', -t.lost]].filter(l => l[0]);
    $('ma-tally').replaceChildren(...(L.length ? L.map(([, a, v]) => el('li', {}, el('span', { textContent: a }), el('b', { textContent: (v < 0 ? '−' : '+') + whole(Math.abs(v)) }))) : [el('li', {}, el('span', { textContent: 'Nothing yet.' }))]));
  }
  // her store, over the stage. The striped part is what the embryo would use, or what the growing body still needs
  function meter() { const c = W.child, need = !c ? 0 : c.stage === 'embryo' ? price(c.rec).total : c.stage === 'growing' ? c.price - c.paid : 0, s = X ? X.store : W.store, pc = v => clamp(100 * v / W.rules.room, 0, 100).toFixed(2) + '%', b = $('ma-bar'); $('ma-n').textContent = `${whole(s)} / ${whole(W.rules.room)}`; b.style.setProperty('--v', pc(s)); b.style.setProperty('--n', pc(Math.min(need, s))); b.classList.toggle('short', need > s + .5); }
  function pop(v) { if (!X || Math.abs(v) < .5) return; const e = $('ma-pop'); e.textContent = (v > 0 ? '+' : '−') + whole(Math.abs(v)); e.dataset.sign = v > 0 ? 'up' : 'down'; e.getAnimations().forEach(a => a.cancel()); e.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none', offset: .15 }, { opacity: 1, transform: 'none', offset: .75 }, { opacity: 0, transform: app.calm() ? 'none' : 'translateY(-6px)' }], { duration: 2200 }); }

  function pick(which) { slot = which; $('ma-main').hidden = true; $('mp').hidden = false; $('mp-t').textContent = { base: 'Choose the base', donor: 'Choose the donor', prey: 'Choose the prey' }[which]; $('mp-none').hidden = which !== 'donor' || !P.donor; $('mp-find').value = ''; list(); $('mp-back').focus(); }
  const list = () => app.fill($('mp-list'), $('mp-find').value, P[slot], choose);
  function back() { $('mp').hidden = true; $('ma-main').hidden = false; $('ma-' + slot).focus(); }
  function choose(id) { P[slot] = id; if (slot === 'base') P.auto = false; tell(''); save(); sync(); back(); }

  // ---- what the player does
  const lost = g => g.lost >= .5 ? ` ${whole(g.lost)} did not fit in her store.` : '', settle = () => { save(); sync(); };
  async function breed() {
    if (busy || !Womb.can(W)) return; busy = true; tell('Growing an embryo'); Sheet.lower(); sync(); await app.wait();
    try {
      const again = W.child && W.child.rec, b = app.find(again ? again.base : P.base) || app.find(P.base), d = app.find(again ? again.donor : P.donor), { k } = Breeding.embryo(b, d, again ? again.level : P.level); Womb.read(k.text); if (!Womb.conceive(W, k)) throw Error('She has too little biomass left.');
      if (X) { melt(X.kid); X.kid = actor(k, null); X.kid.T = .02; X.kid.out = 0; X.flash = 1; } pop(-W.rules.embryo); busy = false; tell(''); settle(); const img = await app.snap(k); if (W.child && W.child.rec === k) { k.img = img; settle(); }
    } catch (e) { busy = false; tell(e.message, true); sync(); }
  }
  function discard() { if (!Womb.discard(W)) return; if (X) { melt(X.kid); X.kid = null; } tell(''); settle(); $('ma-go').focus({ preventScroll: true }); }
  function grow() { const c = W.child; if (!c || !Womb.grow(W, price(c.rec).total)) return; dry = false; if (X) { lead(null); school(); } Sheet.lower(); tell(''); settle(); $('ma-main').scrollTo({ top: 0 }); $('ma-acts').firstChild.focus({ preventScroll: true }); }
  function keep() { const c = W.child; if (!c || c.stage !== 'grown') return; const k = Breeding.join(c.rec); Womb.keep(W, k.id); if (X && X.kid) { const a = X.kid; a.id = k.id; X.kid = null; if (!has(a)) { a.T = a.out = 1; settleIn(a); } } app.refresh(); Breeding.sync(); tell(`${k.name} is now in your family.`); settle(); $('ma-go').focus({ preventScroll: true }); }
  function absorb(id) { // without an id: the child in or beside her chamber
    const r = id ? app.find(id) : W.child && W.child.rec, a = X && (id ? X.folk.find(a => a.id === id) : X.kid), g = Womb.absorb(W, id); if (!g) return; dry = false; if (a) { if (a === X.kid) X.kid = null; melt(a, true); } pop(g.gained); Sheet.lower(); tell(`She took ${whole(g.gained)} back from ${r.name}.${id ? ' Its genome stays in your family.' : ''}${lost(g)}`); settle(); if (!id) $('ma-go').focus({ preventScroll: true });
  }
  async function feed() {
    if (busy) return; const r = app.find(P.prey), f = Womb.read(r.text), eat = () => { const g = Womb.feed(W, f); pop(g.gained); tell(`${r.name} gave her ${whole(g.gained)}.${lost(g)}`); dry = false; settle(); }; Sheet.lower(); if (!X || app.calm()) return eat();
    busy = true; sync(); await app.wait(); if (X) try { swallow(); const a = actor(r, null); lay(a); a.eat = eat; X.prey = a; lead(null); } catch { eat(); } else eat(); busy = false; sync();
  }
  function swallow() { const a = X && X.prey; if (a && a.eat) { a.eat(); a.eat = null; } if (a) { X.prey = null; free(a); } } // the one before has to make room at once
  let sure = 0; function calm() { clearTimeout(sure); sure = 0; $('ma-over').textContent = 'Start over'; $('ma-over').classList.remove('bad'); }
  function over() { if (!sure) { $('ma-over').textContent = 'Clear her store and her creatures?'; $('ma-over').classList.add('bad'); sure = setTimeout(calm, 5000); return; } calm(); const r = W.rules; W = Womb.start({ rules: r }); if (X) { if (X.task) X.task.stop(); X.task = null; for (const a of [X.kid, X.prey, ...X.folk]) free(a); X.kid = X.prey = null; X.folk = []; X.w.wild = []; lead(null); } tell('She starts again. Bred creatures stay in your family.'); settle(); }

  // ---- the stage: the map of the Senses item (prowl.js, roam.js) with Mother in its middle. What she has grown walks about around her, and one of them can be led
  const TALL = 16.5, SIDE = 15 /* cells in the picture, see sight in prowl.js */, NEAR = Math.log(.32), FAR = Math.log(1.7), WIDE = 9.5 /* how wide she is */, HOME = 3.3 /* the part of it that nobody walks through, to each side */, YOUNG = .36 /* how far an embryo has grown */, CROWD = 8 /* so many of her creatures walk about, the latest */, N = 24, map = () => Prowl.map, TURN = -1.02 + Math.PI / 2, FRONT = TURN + Math.PI; // she is turned towards the camera. FRONT: the way her chamber opens
  const style = L => [L.blend, L.flow, L.pose, L.xray > .01].join(), about = (way, d) => [Math.cos(way) * d, Math.sin(way) * d];
  const spot = (way, c) => about(way, HOME / Math.max(Math.abs(Math.cos(way)), Math.abs(Math.sin(way))) + .5 * c.size + .8), DOOR = FRONT - .75, AWAY = FRONT - 1.35, FEAST = FRONT + .95; // places right beside her: where a creature steps out, which way it looks then, and where prey comes down
  function actor(r, id) {
    const f = Womb.read(r.text), c = Roam.being({ id, name: r.name, mass: f.mass, length: f.length, moves: [], odds: .12, zap: false }, Math.random), set = map().bodies(r, app.base()); set.get(0); const a = Object.assign(map().actor(c, set, 0), { r, id, f, T: 1, out: 1, shut: 0, gone: -1, way: null, knows: false }); c.dir = AWAY; dress(a); return a;
  }
  function dress(a) { const b = a.body = a.set.get(0); a.rig = b.rig; a.loose = Player.loose(b.rig); a.using = null; a.pass = 0; a.way = null; a.c.tall = (Math.max(...b.hull.map(p => p[2])) - b.ground) * a.k; }
  function ways(a) { // the middle and the radius of the body at every stage of its growth
    if (a.way) return a.way; let L = []; for (let i = 0; i <= N; i++) { a.rig.pose(0, 0, null, { T: i / N }); const Q = a.rig.points(), c = [0, 1, 2].map(j => { let lo = 1e9, hi = -1e9; for (const p of Q) { if (p[j] < lo) lo = p[j]; if (p[j] > hi) hi = p[j]; } return (lo + hi) / 2; }); L.push([...c, Math.max(...Q.map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])))]); }
    for (let k = 0; k < 2; k++) L = L.map((w, i) => i && i < N ? w.map((v, j) => (L[i - 1][j] + 2 * v + L[i + 1][j]) / 4) : w); return a.way = L;
  }
  const stage = (a, T) => { const L = ways(a), q = clamp(T, 0, 1) * N, i = Math.min(N - 1, Math.floor(q)), f = q - i; return L[i].map((v, j) => lerp(v, L[i + 1][j], f)); }, free = a => { if (!a) return; for (const s of a.slots) if (s) app.renderer.drop(s); a.slots = []; };
  function mum() { const { body: b, rig, chamber, stem, tips } = Bloom.build(app.base()), xs = b.hull.map(p => p[1]), k = WIDE / (Math.max(...xs) - Math.min(...xs)); return { body: b, rig, n: 12 * rig.count, bones: new Float32Array(3840), slots: [], k, orb: chamber.id, r: Math.max(...chamber.w) * k, tips: tips.map(e => e.id), at: stem.p }; }
  // moves a body from its own space onto the map: turned by t about the vertical, k times as large (and flattened by z), with the point c of it at p
  function put(a, raw, n, t, k, c, p, z = 1) {
    const C = Math.cos(t) * k, S = Math.sin(t) * k, K = k * z, x0 = p[0] - C * c[0] + S * c[1], y0 = p[1] - S * c[0] - C * c[1], z0 = p[2] - K * c[2], B = a.bones; a.M = [C, S, K, x0, y0, z0];
    for (let i = 0; i < n; i += 12) for (let j = 0; j < 4; j++) { const x = raw[i + j], y = raw[i + 4 + j], h = raw[i + 8 + j], e = j === 3; B[i + j] = C * x - S * y + (e ? x0 : 0); B[i + 4 + j] = S * x + C * y + (e ? y0 : 0); B[i + 8 + j] = K * h + (e ? z0 : 0); }
  }
  const world = (a, p) => { const [C, S, K, x, y, z] = a.M; return [C * p[0] - S * p[1] + x, S * p[0] + C * p[1] + y, K * p[2] + z]; };
  function bean(a, k) { const b = a.rig.bean; if (!b) return null; const u = b.uBean.slice(), [C, S, K] = a.M, m = world(a, u), v = o => { const x = u[o], y = u[o + 1]; u[o] = (C * x - S * y) / k; u[o + 1] = (S * x + C * y) / k; u[o + 2] *= K / k; }; u.set(m, 0); for (const o of [4, 8, 12]) { v(o); u[o + 3] *= k; } return { uBean: u, uEnds: [b.uEnds[0], b.uEnds[1], b.uEnds[2] / k] }; } // the bean of an embryo on the map

  // those that walk about
  const has = a => X.folk.includes(a); function settleIn(a) { X.folk.push(a); X.w.wild.push(a.c); school(); } function part(a) { X.folk = X.folk.filter(o => o !== a); X.w.wild = X.w.wild.filter(c => c !== a.c); if (X.led === a) lead(null); }
  function lead(a) { for (const o of X.folk) { o.c.lead = o === a; if (o !== a) o.c.goal = o.c.goal || [o.c.x, o.c.y]; } X.led = a; X.order = {}; $('ma-home').hidden = !a; }
  function school() { // one after the other they learn to walk, the child already while it grows. Until then they stand where they are
    const x = X; if (!x || x.task) return; const a = [W.child && W.child.stage !== 'embryo' ? x.kid : null, ...x.folk].find(a => a && !a.knows); if (!a) return; const use = r => { a.knows = true; if (r) { a.c.moves = Roam.gaits(r); a.c.fly = Roam.wings(r); } }, known = Learning.get(a.r.text); if (known) { use(known); return school(); }
    const task = x.task = Learning.teach(a.r.text, () => { }), next = () => { if (X === x && x.task === task) { x.task = null; school(); } }; task.for = a; task.done.then(use, () => use(null)).then(next);
  }
  function lay(a) { // prey drops down limp (limp.js), worked out in the space of its own body
    const b = a.body, { data, stride } = b, ix = [...b.lists.solid, ...b.lists.clear], skin = [], up = .22 * a.f.length, now = Float32Array.from(a.rig.pose(0, 0, null)); for (let i = 0; i < now.length; i += 12) now[i + 11] += up - b.ground; const before = now.slice(); for (let i = 0; i < now.length; i += 12) before[i + 11] += .012 * a.f.length;
    for (let i = 0; i < ix.length; i += Math.max(1, Math.floor(ix.length / 500))) { const o = ix[i] * stride; skin.push([data[o], data[o + 1], data[o + 2], 12 * Math.round(data[o + 16]), 12 * Math.round(data[o + 17]), 12 * Math.round(data[o + 18]), data[o + 20], data[o + 21], data[o + 22]]); } a.limp = Limp.fall({ els: b.els, before, now, gap: 1 / 40, skin, size: a.f.length, wet: false, push: .25, seconds: 2.4 }); a.t = 0; a.u = 0; a.raw = new Float32Array(3840); [a.c.x, a.c.y] = spot(FEAST, a.c);
  }
  function melt(a, rich) { if (!a) return; if (has(a)) part(a); if (X.task && X.task.for === a) { X.task.stop(); X.task = null; } if (app.calm()) free(a); else { a.gone = 0; a.rich = !!rich; X.going.push(a); } school(); } // it shrinks back the way it grew. rich: she gets something out of it

  // the grains of biomass: { a: from, b: to, t, life, up: how high they rise, r }
  const glow = (() => { let c; return () => { if (c) return c; c = el('canvas', { width: 64, height: 64 }); const g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, 'rgba(255,246,214,1)'); f.addColorStop(.22, 'rgba(255,205,110,.95)'); f.addColorStop(.5, 'rgba(246,150,40,.38)'); f.addColorStop(1, 'rgba(240,130,20,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); return c; }; })();
  const rnd = (a, b) => a + Math.random() * (b - a), near = (p, r) => p.map(v => v + rnd(-r, r)), foot = () => { const L = X.mum.tips; return world(X.mum, X.mum.rig.tip(L[Math.floor(Math.random() * L.length)], .8)); };
  const grain = (a, b, life, up) => { if (!app.calm() && X.motes.length < 220) X.motes.push({ a, b, t: 0, life, up, r: rnd(.08, .17), w: rnd(0, TAU) }); };

  // her moods: where each of her movements is heading (bloom.js). They follow like springs, so her leaves swing a little past the mark when she throws them open
  const spring = (q, to, dt, hard = 60, slow = 9) => { if (app.calm()) { q.x = to; q.v = 0; return; } for (let n = Math.ceil(dt / .02), h = dt / n; n > 0; n--) { q.v += ((to - q.x) * hard - q.v * slow) * h; q.x += q.v * h; } };
  function mood(dt, now) {
    const x = X, c = W.child, a = x.kid, M = x.mood, grows = now === 'growing', inside = x.going.some(g => g.out < .5), out = a && a.out > 0 && a.out < .85, push = a && a.shut > 0 && !a.out, calm = app.calm(), prey = x.prey, shut = out ? -.75 : push ? 1 : inside ? .7 : now === 'dry' ? -.42 : grows ? .22 : c && c.stage === 'embryo' ? -.05 : .12;
    spring(M.shut, shut, dt, out ? 90 : 34, out ? 8 : 9); spring(M.fold, out ? -.9 : push ? 1 : inside ? .8 : c ? -.7 : .35, dt, 40, 8); const far = x.going.find(g => g.rich && g.out > .5), eats = prey && prey.u > 0 || far, to = prey || far, side = to ? Math.atan2(to.c.y, to.c.x) - TURN : 0; spring(M.rx, to ? Math.cos(side) : 0, dt, 14, 6); spring(M.ry, to ? Math.sin(side) : 0, dt, 14, 6); spring(M.drink, eats ? 1 : grows ? .55 : 0, dt, 20, 9); M.flow += dt * (eats ? 1.5 : .8);
    M.pulse += dt * (push ? 2.4 : grows ? 1.25 + W.rules.pace / 80 : now === 'dry' ? .45 : c ? .8 : .5); const u = M.pulse % 1, hit = (t, w) => Math.exp(-((u - t) ** 2) / w); // two beats close together, as a heart has them
    M.hit = calm ? 0 : hit(.12, .004) + .6 * hit(.34, .005); return { time: x.time, shut: M.shut.x + (grows ? .05 * M.hit : 0), fold: M.fold.x, beat: M.hit * (grows ? .07 : c ? .045 : .02) + (calm ? 0 : .1 * x.flash), stir: calm ? 0 : Math.min(1, app.base().motion), drink: M.drink.x, flow: M.flow, reach: [M.rx.x, M.ry.x] };
  }

  function frame(dt) {
    const L = app.base(); if (style(L) !== X.style) { X.style = style(L); const m = X.mum; X.mum = mum(); free(m); for (const a of [X.kid, X.prey, ...X.going, ...X.folk]) if (a) { free(a); a.set = map().bodies(a.r, L); dress(a); if (a.limp) { const { t, u, c } = a, p = [c.x, c.y]; lay(a); a.t = t; a.u = u; [c.x, c.y] = p; } } }
    X.time += dt; const now = Womb.step(W, dt); if (now) { const d = now === 'dry'; if (d !== dry || now === 'grown') { dry = d; tell(now === 'grown' ? `${W.child.rec.name} has grown.` : d ? 'She has no biomass left.' : ''); const held = now === 'grown' && $('mother').contains(document.activeElement); settle(); if (held) $('ma-acts').firstChild.focus({ preventScroll: true }); } else progress(W.child); if (X.time - (X.saved || 0) > 2) { X.saved = X.time; save(); } }
    X.store += (W.store - X.store) * (1 - Math.exp(-dt * (now === 'growing' ? 30 : 4))); if (Math.abs(X.store - W.store) < .3) X.store = W.store; meter(); Roam.tread(X.w, X.w.wild, dt, X.order); X.lens.follow(dt); paint(dt, now);
  }
  function paint(dt, now) {
    const x = X, { mum: m, time: t } = x, R = app.renderer, still = app.calm(), dark = $('stage').dataset.ui === 'dark', L0 = app.base(), L = map().land(L0), cast = [], whole = a => { if (!a.slots[0]) R.load(a.slots[0] = R.slot(), a.body); return a.slots[0]; };
    const feel = mood(dt, now); put(m, m.rig.pose(feel), m.n, TURN, m.k, [m.at[0], m.at[1], m.body.ground], [0, 0, 0]); cast.push({ slot: whole(m), bones: m.bones, airy: true }); const orb = world(m, m.rig.tip(m.orb, .5)), r = m.r * (1 + feel.beat);
    // a body that is still growing, or on its way. k: how large, turn: about the vertical, c: the point of it that is at p
    const show = (a, inside, k, turn, c, p) => { const T = a.T, young = T < .999, f = soft(.45, .92, T); put(a, a.rig.pose(t + a.c.seed, L.motion, null, young ? { T } : undefined), young ? 3840 : 12 * a.n, turn, k, c, p); cast.push({ slot: whole(a), bones: a.bones, within: inside, young: young ? { fresh: .85 * (1 - soft(.2, .8, T)), look: { ...L, marks: L.marks * f, emblem: L.emblem * f, mottle: L.mottle * f, relief: L.relief * f, veins: L.veins * soft(.3, .8, T), detail: L.detail * soft(.25, .85, T) } } : null, bean: young ? bean(a, k) : null }); };
    const held = (a, T) => r * lerp(.42, .86, soft(0, 1, T)) / stage(a, T)[3], stands = a => [a.body.center[0], a.body.center[1], a.body.ground], heading = a => Roam.head(a.c) - Math.PI, side = a => app.cam.yaw - ((a.r.view || [-.5])[0] + .06) + (still ? 0 : .16 * Math.sin(t * .5)), bob = still ? 0 : .04 * r * Math.sin(t * 1.4);

    // the child: in the chamber, seen from its side, then out through the opening and down onto the map
    const c = W.child, a = x.kid; if (a && c && !has(a)) {
      const to = c.stage === 'embryo' ? YOUNG : YOUNG + (1 - YOUNG) * c.paid / Math.max(1, c.price); a.T = still && a.T < YOUNG ? to : Math.min(to, a.T + Math.max((to - a.T) * (1 - Math.exp(-dt * 5)), dt * .02)); if (c.stage === 'grown' && a.T > .992 && (a.shut += still ? 9 : dt) > .95 || a.out) { /* first she closes, then she throws her leaves open */ if (!a.out) { a.T = 1; a.out = 1e-4; x.flash = 1; a.turn = side(a); [a.c.x, a.c.y] = spot(DOOR, a.c); } a.out = still ? 1 : Math.min(1, a.out + dt / 1.7); }
      const u = soft(0, 1, a.out), w = stage(a, a.T), s = stands(a), end = [a.c.x, a.c.y, 0], over = [...about(FRONT - .3, 3 * r + .3 * a.c.size), orb[2] + 1.6 * r], at = [orb[0], orb[1], orb[2] + bob], turn = a.out ? a.turn : side(a), to1 = heading(a), d = Math.atan2(Math.sin(to1 - turn), Math.cos(to1 - turn)); show(a, u < .1, lerp(held(a, a.T), a.k, u), turn + d * u, [0, 1, 2].map(i => lerp(w[i], s[i], u)), at.map((v, i) => (1 - u) ** 2 * v + 2 * u * (1 - u) * over[i] + u * u * end[i])); if (a.out >= 1) { settleIn(a); if (!x.led) a.c.goal = [a.c.x, a.c.y], a.c.wait = 3; }
    }
    // those that walk about, with as much detail as their size on the screen needs. One finer body is made at a time
    const ray = x.ray = look(dt); let made = false; for (const a of x.folk) { const [px, py] = R.last ? R.project([a.c.x, a.c.y, a.c.alt], ray.W, ray.H) : [0, 0], q = a.c.size * ray.u; if (px < -q || px > ray.W + q || py < -q || py > ray.H + q) continue; map().pose(a, dt, L.motion, t); const s = map().slot(a, q * app.dots()); if (!made && !a.set.has(a.level)) { a.set.get(a.level); made = true; } cast.push({ slot: s, bones: a.bones }); }
    for (const a of x.going) { // bodies that are taken back
      a.gone += dt / (a.out > .5 ? 1.5 : .9); const u = clamp(a.gone, 0, 1), T0 = a.from ||= a.T, T = lerp(T0, .1, soft(0, .85, u)), s = 1 - soft(.6, 1, u), w = stage(a, a.T = T); if (s <= .02) continue; if (a.out > .5) { const k = a.k * s, p = [a.c.x, a.c.y, lerp((stage(a, 1)[2] - a.body.ground) * a.k + a.c.alt, w[3] * k * .9, soft(0, .5, u))]; show(a, false, k, heading(a), w, p); if (a.rich && Math.random() < dt * 60) grain(near(p, .3 * a.c.size), foot(), rnd(.8, 1.3), .8); } else show(a, true, held(a, T) * s, side(a), w, orb);
    }
    x.going = x.going.filter(a => a.gone < 1 || (free(a), false));
    if (x.prey) { // falls, lies there, and flows into the ground around her roots
      const a = x.prey; a.t += dt; const rest = Math.min(a.limp.seconds, 1.5) + .25, u = a.u = clamp((a.t - rest) / 1.5, 0, 1), s = stands(a); if (u > 0 && a.eat) { a.eat(); a.eat = null; } if (u < 1) { put(a, a.limp.put(Math.min(a.t, a.limp.seconds), a.raw), 3840, app.cam.yaw - (a.r.view || [-.5])[0], a.k * (1 - .3 * soft(.3, 1, u)), [s[0], s[1], 0], [a.c.x, a.c.y, -.02 * u], 1 - .97 * soft(0, 1, u)); cast.push({ slot: whole(a), bones: a.bones }); if (u > 0 && u < .9 && Math.random() < dt * 70) grain(near([a.c.x, a.c.y, .1 + .2 * a.c.size * (1 - u)], .32 * a.c.size), foot(), rnd(.7, 1.2), .9); } else { x.prey = null; free(a); }
    }
    if (now === 'growing' && Math.random() < dt * (8 + .25 * W.rules.pace)) grain(foot(), near(orb, .3 * r), rnd(1.1, 1.7), .2);
    x.cubes = map().picture(ray, L0, L, dark, x.w.blocks, x.led ? map().middle(x.led.c) : [], dt, cast, { goal: x.led ? map().goal(x.order, dark) : null, ring: x.led ? map().ring(x.led.c, dark, dt) : null }, 13);

    // over the picture: who is led, the light in her chamber, and the grains
    const [G] = app.layer(), { W: w, H: h, u: cell, sp } = ray, pr = p => R.project(p, w, h), o = pr(orb), px = r * cell, heat = c ? c.stage === 'growing' && now !== 'dry' ? .5 + .26 * x.mood.hit : .36 : .22; x.orb = [o[0], o[1], px];
    if (x.led) { const ring = (p, q, k, line) => { G.globalAlpha = k; G.lineWidth = line; G.beginPath(); G.ellipse(p[0], p[1], q * cell, q * cell * sp, 0, 0, TAU); G.stroke(); }, a = x.led.c; G.strokeStyle = dark ? '#eef4f6' : '#34262f'; ring(pr([a.x, a.y, 0]), .5 * a.size + .15, .7, 2); G.globalAlpha = 1; }
    x.flash = Math.max(0, x.flash - dt / 1.1); x.heat = lerp(x.heat, heat, 1 - Math.exp(-dt * 3)); const s = px * (1.7 + .9 * x.flash), k = Math.min(1, x.heat + .6 * x.flash), f = G.createRadialGradient(o[0], o[1], 0, o[0], o[1], s); f.addColorStop(0, `rgba(255,214,120,${(.5 * k).toFixed(3)})`); f.addColorStop(.5, `rgba(255,176,64,${(.3 * k).toFixed(3)})`); f.addColorStop(1, 'rgba(255,150,40,0)'); G.fillStyle = f; G.fillRect(o[0] - s, o[1] - s, 2 * s, 2 * s);
    for (const q of x.motes) { q.t += dt; const u = q.t / q.life; if (u >= 1) continue; const y = u * u * (3 - 2 * u), p = q.a.map((v, i) => lerp(v, q.b[i], y)); p[2] += q.up * Math.sin(Math.PI * u); p[1] += .2 * Math.sin(q.w + u * 5) * Math.sin(Math.PI * u); const z = pr(p), d = Math.max(3, q.r * cell) * (1 + .3 * Math.sin(q.w + t * 6)); G.globalAlpha = Math.min(1, 6 * u, 5 * (1 - u)); G.drawImage(glow(), z[0] - 2 * d, z[1] - 2 * d, 4 * d, 4 * d); } G.globalAlpha = 1; x.motes = x.motes.filter(q => q.t < q.life); say();
  }
  // the camera looks at her, or at the creature that is led, and keeps clear of the bar at the top and the words below
  function look(dt) {
    const x = X, a = x.led && x.led.c, to = a ? [a.x, a.y, a.alt + .4 * a.size] : [0, 0, 2.9], g = app.calm() && dt ? 1 : 1 - Math.exp(-dt * 4), e = x.eye = x.eye ? x.eye.map((v, i) => lerp(v, to[i], g)) : to, yaw = app.cam.yaw, probe = map().sight([0, 0, 0], TALL, SIDE), up = ($('foot').offsetHeight - 16) / 2 / probe.u, s = (e[2] * probe.cp - up) / probe.sp; return map().sight([e[0] - Math.sin(yaw) * s, e[1] + Math.cos(yaw) * s, 0], TALL, SIDE);
  }
  function say() { // the words under the picture: who it is about, and how it stands
    const x = X, c = W.child, fine = matchMedia('(pointer:fine)').matches, a = x.led, tap = fine ? 'Click' : 'Tap', [who, line] = a ? [a.r.name, a.c.fly ? `${tap} inside the ring to fly there, outside it to walk.` : a.c.moves.length ? `${tap} to walk${a.c.moves.length > 1 ? fine ? ', double-click to run' : ', twice to run' : ''}.` : a.knows ? 'It cannot walk.' : 'Learning to walk'] : c && !(x.kid && has(x.kid)) ? [c.rec.name, c.stage === 'embryo' ? 'Embryo' : c.stage === 'grown' ? 'Fully grown' : dry ? 'Waiting for biomass' : `Growing, ${Math.floor(100 * c.paid / c.price)}%`] : ['', x.folk.length ? `${tap} a creature to lead it.` : '']; if (x.said === who + line) return; x.said = who + line; $('ma-say').replaceChildren(...[who && el('strong', { textContent: who }), who && line && ' ', line && el('span', { textContent: line })].filter(Boolean));
  }
  function tap(px, py, t) { // on a creature: lead it. On her: back to her. On the ground: walk there, and twice: run
    const x = X; if (!x || !x.ray) return; const l = x.tapped, twice = l && t - l.t < 400 && Math.hypot(px - l.x, py - l.y) < 40; x.tapped = { x: px, y: py, t }; let best = null, near = 1e9; if (!(twice && x.order.go)) for (const a of x.folk) { const q = app.renderer.project([a.c.x, a.c.y, a.c.alt + .3 * a.c.size], x.ray.W, x.ray.H), d = Math.hypot(q[0] - px, q[1] - py); if (a !== x.led && d < Math.max(24, .45 * a.c.size * x.ray.u) && d < near) { near = d; best = a; } }
    if (best) return lead(best); if (Math.hypot(px - x.orb[0], py - x.orb[1]) < 1.7 * x.orb[2]) return lead(null); if (!x.led || !x.led.c.moves.length && !x.led.c.fly) return; const p = map().ground(x.ray, x.cubes, px, py), e = Roam.HALF - .5; x.order = { go: Roam.reach(x.w, x.led.c, [clamp(p[0], -e, e), clamp(p[1], -e, e)]), run: twice && x.led.c.moves.length > 1 };
  }

  async function open() {
    $('ma-home').hidden = true;
    const my = ++turn; tell(''); $('mp').hidden = true; $('ma-main').hidden = false; calm(); sync(); while (!app.ready()) { await app.wait(); if (my !== turn) return; } if (X) return; app.veil(); const lens = map().lens(NEAR, FAR); app.enter({ frame, restore, view: map().VIEW, tap, zoom: k => lens.by(k), beside: true });
    const x = X = { mum: mum(), w: Roam.field(HOME), folk: [], kid: null, prey: null, led: null, order: {}, going: [], motes: [], cubes: [], lens, time: 0, store: W.store, heat: .3, flash: 0, style: style(app.base()), mood: { ...Object.fromEntries(['rx', 'ry', 'drink'].map(k => [k, { x: 0, v: 0 }])), shut: { x: .9, v: 0 }, fold: { x: .6, v: 0 }, flow: 0, pulse: 0, hit: 0 } }; for (const c of x.w.blocks) c.fade = 1; $('ma').hidden = false; $('stage').dataset.mode = 'mother'; // she opens as one comes to her
    if (W.child) try { const a = x.kid = actor(W.child.rec, null); if (W.child.stage === 'grown') { [a.c.x, a.c.y] = spot(DOOR, a.c); settleIn(a); } else { a.T = .02; a.out = 0; } } catch { W.child = null; } sync(); if (W.child && !W.child.rec.img) { const k = W.child.rec; app.snap(k).then(i => { k.img = i; settle(); }); }
    for (const q of W.brood.slice(-CROWD)) { await app.wait(); if (X !== x) return; const r = app.find(q.id); if (!r || !W.brood.includes(q) || x.folk.some(a => a.id === q.id)) continue; const a = actor(r, q.id); [a.c.x, a.c.y] = Roam.nearby(x.w, a.c); a.c.dir = rnd(0, TAU); settleIn(a); } school();
  }
  function restore() { for (const a of [X.mum, X.kid, X.prey, ...X.going, ...X.folk]) if (a) a.slots = []; }
  function close() { turn++; write(); if (!X) return; if (X.prey && X.prey.eat) X.prey.eat(); const x = X; X = null; if (x.task) x.task.stop(); for (const a of [x.mum, x.kid, x.prey, ...x.going, ...x.folk]) free(a); $('ma').hidden = true; delete $('stage').dataset.mode; app.leave(); }

  return {
    sync: () => { if (W && !$('mother').hidden) sync(); }, open, close, state, get store() { return W; }, get scene() { return X; }, get busy() { return busy; },
    init(a, kept) {
      app = a; load(kept); addEventListener('pagehide', () => { if (!$('mother').hidden) write(); }); $('ma-base').onclick = () => pick('base'); $('ma-donor').onclick = () => pick('donor'); $('ma-prey').onclick = () => pick('prey'); $('mp-back').onclick = back; $('mp-none').onclick = () => choose(null); $('mp-find').oninput = list; $('ma-go').onclick = breed; $('ma-feed').onclick = feed; $('ma-over').onclick = over; $('ma-home').onclick = () => lead(null); $('ma-plain').onclick = () => { W.rules = Womb.plain(); W.store = Math.min(W.store, W.rules.room); settle(); };
      $('ma-sum').onclick = e => Change.tap($('ma-sum'), e);
    }
  };
})();
