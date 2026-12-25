// The Biomes panel, and walking through a biome with a creature.
// The land, its light and what everyone does there are worked out in biome.js, what grows on it in flora.js. Here it is only drawn: the land by the renderer (shadeLandFS, floraFS and veilFS in shaders.js), bodies and the cues of the senses with the means of the Senses map (Prowl.map).
// A biome has a look of its own (LOOK). The drawing style chosen under Rendering does not change it.
const Trek = (() => {
  const $ = id => document.getElementById(id), clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, soft = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2, map = () => Prowl.map, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  let app, chosen = null /* a creature of the library, or null for the free one of the biome */, job = null, B = null, folk = null, face = null, plan = Biome.FOREST; const lands = new Map(), stock = new Map();

  // how the forest floor looks: the ink line and flat colours of the concept sheet, dim and green in the shade, gold in the sun
  const BORN = 3; // seconds in which Mother opens and the view goes from her to the new creature
  const LOOK = () => ({ ...Looks.base, ink: .92, inkWidth: .5, creases: .5, inkColour: .5, wobble: .4, detailInk: .7, bands: 3, soft: .2, shadow: 1, ao: 0, rim: .16, rimCol: hex('#e9f5dc'), sss: .4, mute: .45, sat: .98, bright: 1.05, ground: 1, pebbles: 0, earth: 0, grass: 0, blades: 0, neon: 0, bg: 0, paper: .4, bloom: .3, vignette: .3, lightAngle: -72, lightHeight: 50, light: hex('#fffaf0'), shTint: hex('#6f7f8c'), inkCol: hex('#2b231f'), bgA: hex('#8f9c88'), bgB: hex('#8f9c88'), groundCol: hex('#6b5a48'), motion: app.calm() ? 0 : 1 });
  const AIR = { sun: [1.52, 1.34, .98], shade: [.66, .78, .75], mist: [.50, .585, .54], glow: [.62, .36, .12] };

  // ---- the panel
  const tell = (t, bad) => { $('bm-msg').textContent = t; $('bm-msg').classList.toggle('bad', !!bad); }, num = v => String(+v.toPrecision(2)), size = m => m < 1 ? num(m * 100) + ' cm' : num(m) + ' m', kilo = k => k < 1 ? num(k * 1000) + ' g' : num(k) + ' kg';
  const load = async () => { if (folk) return folk; const r = await fetch(app.fresh(plan.file)).catch(() => ({ ok: false })); if (!r.ok) throw Error('This biome did not load. Try again.'); return folk = await r.json(); };
  const who = () => chosen && app.find(chosen);
  function sync() {
    if (!app) return; const r = who(), f = folk && folk[plan.free], b = $('bm-who'), t = b.querySelector('.th'); $('bm-name').textContent = plan.name; $('bm-note').textContent = plan.note; b.querySelector('strong').textContent = r ? r.name : f ? f.name : ''; t.style.cssText = r ? app.thumb(r) : face ? `background-image:url(${face});background-size:cover` : ''; t.classList.toggle('none', !t.style.backgroundImage);
    $('bm-body').textContent = r ? Learning.get(r.text) ? 'It knows how to walk.' : 'It will first learn to use its body. That takes a few seconds.' : f ? `${kilo(f.mass)}, ${size(f.length)} long. Mother grows it here for free.` : ''; $('bm-go').disabled = !!job; $('bm-run').hidden = !job;
  }
  function pick() { $('bm-main').hidden = true; $('bq').hidden = false; $('bq-find').value = ''; list(); $('bq-back').focus(); }
  const list = () => app.fill($('bq-list'), $('bq-find').value, chosen, id => { chosen = id; tell(''); back(); });
  function back() { $('bq').hidden = true; $('bm-main').hidden = false; sync(); $('bm-who').focus(); }
  const busy = (share, what) => { $('bm-bar').style.setProperty('--v', Math.round(100 * share) + '%'); $('bm-bar').setAttribute('aria-valuenow', Math.round(100 * share)); $('bm-doing').textContent = what; };

  // ---- getting ready: the programs of the renderer, the land, everyone's body, and the moves of a creature from the library
  const bodies = (text, L) => Detail.set(share => Body.build(Genome.develop(Genome.parse(text), { curl: false }), { ...L, lod: share }));
  async function go() {
    if (job) return; const my = job = { stop() { if (my.task) my.task.stop(); } }, r = who(), L = LOOK(), mine = () => job === my; Learning.halt(); tell(''); sync(); busy(0, 'The forest wakes up');
    try {
      const F = await load(); if (!mine()) return; const learned = r && !Learning.get(r.text) ? (my.task = Learning.teach(r.text, s => { my.learnt = s.done; })).done : null; if (learned) learned.catch(() => { });
      await app.renderer.more((k, n) => { if (mine()) busy(.25 * k / n, 'The forest wakes up'); }); if (!mine()) return; await app.wait(); if (!lands.has(plan.id)) lands.set(plan.id, Biome.ground(plan)); if (!mine()) return;
      const sets = {}, todo = []; for (const k in F) { if (!stock.has(k)) stock.set(k, bodies(F[k].text, L)); sets[k] = stock.get(k); } const me = r ? bodies(r.text, L) : sets[plan.free]; for (const s of new Set([...Object.values(sets), me])) for (let i = 1; i < 3; i++) if (!s.has(i)) todo.push([s, i]);
      for (const [i, [s, l]] of todo.entries()) { busy(.25 + .5 * i / todo.length, 'The forest wakes up'); await app.wait(); if (!mine()) return; s.get(l); } for (const k in Flora.SHAPES) { for (let i = 0; i < Flora.SHAPES[k].length; i++) Flora.get(k, i); } await app.wait();
      let ready = !learned; if (learned) learned.then(() => { ready = true; }, () => { ready = true; }); while (!ready && mine()) { busy(.75 + .25 * (my.learnt || 0), 'It learns to use its body'); await app.wait(); } if (!mine()) return; const known = r ? learned ? await learned : Learning.get(r.text) : null; if (!mine()) return; job = null; sync(); enter(r, known, F, sets, me);
    } catch (e) { my.stop(); if (!mine()) return; job = null; sync(); tell(e.message, true); }
  }
  function cancel() { if (!job) return; job.stop(); job = null; sync(); }

  // ---- on the stage
  const mum = L => { const { body: b, rig, chamber, stem, soil } = Bloom.build(L), k = Mother.BIG /* as large as on her own map */; return { body: b, rig, n: 12 * rig.count, bones: new Float32Array(3840), slot: null, k, at: stem.p, soil, orb: chamber, high: (Math.max(...b.hull.map(p => p[2])) - soil) * k, fade: 1, shut: { x: .9, v: 0 }, fold: { x: .6, v: 0 }, pulse: 0 }; };
  function enter(r, known, F, sets, mine) {
    const L = LOOK(), dev = Genome.develop(Genome.parse(r ? r.text : F[plan.free].text)), senses = Senses.read(dev), me = r ? { id: r.id, name: r.name, text: r.text, mass: known.body.mass, length: known.body.length, moves: Roam.gaits(known), fly: null, odds: 0, scent: Senses.scent(dev), zap: false, leak: Biome.leak(dev) } : F[plan.free], land = lands.get(plan.id), w = Biome.start(plan, me, senses, F, Math.random, land), m = map(), was = $('stage').dataset.ui;
    app.veil(700); const actor = (c, set, n) => { const a = m.actor(c, set, n), h = a.body.hull; c.tall = (Math.max(...h.map(p => p[2])) - a.body.ground) * a.k; a.seen = +(n === 0); a.els = a.body.els; /* for the dark shape that eyes see from afar */ return a; };
    B = { L, was, r: r || F[plan.free], w, me: actor(w.me, mine, 0), all: [], mode: 'senses', solo: null, order: {}, cubes: [], keys: new Set(), at: [plan.mother.x, plan.mother.y - .6], ray: null, time: 0, moved: false, zoom: m.lens(m.NEAR, m.FAR), mum: mum(L), open: 0, rip: [], drip: 0, born: BORN, dry: 0, things: stand(land), tex: null, words: null, first: true }; B.all = [B.me, ...w.wild.map((c, i) => actor(c, sets[c.who], i + 1))];
    app.enter({ frame, restore: () => leave(), view: { ...m.VIEW, yaw: 0 }, tap, zoom: k => B.zoom.by(k) }); $('stage').dataset.ui = 'light'; $('stage').dataset.mode = 'prowl'; const g = $('pw-map'); g.hidden = false; $('pw').hidden = false; $('pw-kinds').hidden = true; $('pw-leave').textContent = 'Leave biome'; $('pw-leave').onclick = leave; $('pw-hush').onclick = hush; g.onclick = fold; fold(); dock(); hint();
    addEventListener('keydown', key, true); addEventListener('keyup', key, true); addEventListener('blur', drop); $('view').focus({ preventScroll: true });
  }
  function leave() {
    if (!B) return; const b = B, R = app.renderer; B = null; removeEventListener('keydown', key, true); removeEventListener('keyup', key, true); removeEventListener('blur', drop); for (const a of b.all) for (const s of a.slots) if (s) R.drop(s); if (b.mum.slot) R.drop(b.mum.slot); if (b.tex) for (const t of b.tex) R.gl.deleteTexture(t); R.clearFlora(); $('pw').hidden = true; $('pw-leave').textContent = 'Leave map'; $('stage').dataset.ui = b.was; delete $('stage').dataset.mode; Prowl.wire(); app.leave(); sync(); $('bm-go').focus();
  }

  // the controls are those of the Senses map
  function dock() { map().radios($('pw-mode'), [['world', 'World'], ['senses', 'Senses']], B.mode, setMode, 'What is shown'); }
  function setMode(k) { if (!B || B.mode === k) return; app.veil(420, () => paint(0)); B.mode = k; dock(); $('pw-mode').querySelector('[aria-checked=true]').focus({ preventScroll: true }); app.touch(); }
  function say(t, seconds = 0) { const b = B; b.words = t ? { t, till: seconds ? b.time + seconds : Infinity } : null; $('pw-say').hidden = !t; if (t) $('pw-say').firstElementChild.textContent = t; }
  function hint() { const fine = matchMedia('(pointer:fine)').matches, runs = B.w.me.moves.length > 1; say(fine ? `Click on the ground to go there${runs ? ', double-click to hurry' : ''}. Or use W\u00a0A\u00a0S\u00a0D. Drag to turn the view, scroll to zoom.` : `Tap the ground to go there${runs ? ', tap twice to hurry' : ''}. Drag to turn the view, pinch to zoom.`); }
  function hush() { say(null); $('view').focus({ preventScroll: true }); }
  let folded = false; function fold(e) { if (e) { folded = !folded; if (e.detail) $('view').focus({ preventScroll: true }); } $('pw-map').setAttribute('aria-expanded', !folded); $('pw-map').setAttribute('aria-label', folded ? 'Show the small map' : 'Hide the small map'); }
  const KEYS = { w: [0, 1], a: [-1, 0], s: [0, -1], d: [1, 0], arrowup: [0, 1], arrowleft: [-1, 0], arrowdown: [0, -1], arrowright: [1, 0] }, runs = () => B.w.me.moves.length > 1, drop = () => { if (B) B.keys.clear(); }, began = () => { if (!B.moved) { B.moved = true; if (B.words) B.words.till = B.time + 2; } };
  function key(e) {
    if (!B || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), group = e.target.closest && e.target.closest('[role=radiogroup]'); if (e.type === 'keydown' && k === 'escape') { e.preventDefault(); return leave(); } if (e.type === 'keydown' && k === ' ' && !(e.target instanceof HTMLButtonElement) && !e.repeat) { e.preventDefault(); setMode(B.mode === 'world' ? 'senses' : 'world'); return; }
    if (k === 'shift' && B.keys.size) B.order.run = e.type === 'keydown' && runs(); if (!KEYS[k] || group && k.startsWith('arrow')) return; if (e.type === 'keyup') { B.keys.delete(k); return; } e.preventDefault(); e.stopPropagation(); B.keys.add(k); B.order.go = null; B.order.run = e.shiftKey && runs(); began();
  }
  function tap(x, y, t) { // once: go there. Twice: hurry
    if (!B || !B.ray) return; const l = B.tapped; B.tapped = { x, y, t }; const p = Roam.reach(B.w, B.w.me, map().ground(B.ray, [], x, y)); B.order.go = p; B.order.run = runs() && !!l && t - l.t < 400 && Math.hypot(x - l.x, y - l.y) < 40; B.mark = { t: B.time }; began(); $('view').focus({ preventScroll: true });
  }

  // ---- time passes
  function frame(dt) {
    const b = B, w = b.w; b.time += dt; if (b.keys.size) { let x = 0, y = 0; for (const k of b.keys) { x += KEYS[k][0]; y += KEYS[k][1]; } const t = app.cam.yaw, C = Math.cos(t), S = Math.sin(t); b.order.way = x || y ? [C * x - S * y, S * x + C * y] : null; } else b.order.way = null;
    const n = Math.max(1, Math.ceil(dt / .034)); for (let i = 0; i < n; i++) Biome.step(w, dt / n, b.order); b.zoom.follow(dt); b.born = Math.max(0, b.born - dt); b.dry += (Biome.how(w) - b.dry) * (1 - Math.exp(-dt * 3)); story(); paint(dt);
  }
  function story() { // the few words that are said, each once, and what happens after an end
    const b = B, w = b.w, M = plan.mother; if (b.words && b.time > b.words.till) say(null); if (w.over) { if (!b.end) { b.end = b.time + (w.over.why === 'dry' ? 3 : 2.4); b.order.go = null; say(w.over.why === 'dry' ? 'The sun has dried it out. Mother grows another one.' : `A ${w.over.why} has eaten it. Mother grows another one.`, 6.5); } else if (b.time > b.end) { b.end = 0; app.veil(900, () => paint(0)); Biome.again(w); b.at = [plan.mother.x, plan.mother.y - .6]; b.born = BORN; b.dry = 0; b.me.gone = 0; for (const a of b.all) a.seen = +(a === b.me); } return; }
    const home = Math.hypot(w.me.x - M.x, w.me.y - M.y); if (!w.said.out && home > M.circle + .8) { w.said.out = true; say(w.senses.eye ? 'Mother sees as far as her roots reach. Out here you have only the senses of your creature.' : 'Mother sees as far as her roots reach. Out here you have only smell and touch.', 8); } if (!w.said.dry && w.water < .72 && w.sun > .5) { w.said.dry = true; say('The sun dries it out.', 6); }
  }

  // ---- the things that stand on the land, ready to be drawn: 12 numbers each, in one list for every shape
  function stand(land) {
    const by = new Map(); for (const t of land.things) { const shape = t.shape || Flora.get(t.kind, t.i); let g = by.get(shape); if (!g) by.set(shape, g = { shape, all: [], n: 0, m: 0 }); const r = shape.r * t.s, high = shape.high * t.s; g.all.push({ t, r, high, fade: 1, v: [t.x, t.y, t.z, t.s, t.yaw, t.tx, t.ty, t.seed, ...t.tint, 1], tall: high > .55 }); } for (const g of by.values()) { g.f = new Float32Array(12 * g.all.length); g.g = new Float32Array(12 * g.all.length); } return [...by.values()];
  }
  function growth(b, ray, body, dt) { // those in the picture, or near enough to throw a shadow into it. What hides the led creature lets it shine through, and what stands in the mist is left out
    const { at, right, up, hx, hy, back, cp, sp } = ray, w = b.w, bx = back[0], by = back[1]; for (const g of b.things) { g.n = g.m = 0; for (const o of g.all) { const { t, r, high } = o, x = t.x - at[0], y = t.y - at[1], u = x * right[0] + y * right[1], v = x * up[0] + y * up[1] + (t.z + high / 2) * up[2]; if (Math.abs(u) > hx + r + 2.5 || Math.abs(v) > hy + r * sp + high * cp + 2) continue; let a = b.open; if (a < 1) { let k = 0; if (r > 5) k = 1; else for (const [p, q] of [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]]) k = Math.max(k, known(w, t.x + p * r, t.y + q * r)); if (k < .06) continue; }
      if (o.tall) { const h = r > 5 ? body.some(p => p[0] !== undefined && behind(w, p, back)) : body.some(p => { const near = (t.x - p[0]) * bx + (t.y - p[1]) * by > -.3 * r; return near && Roam.enters(p, [p[0] + 14 * bx, p[1] + 14 * by, p[2] + 14 * back[2]], [[t.x - .72 * r, t.x + .72 * r], [t.y - .72 * r, t.y + .72 * r], [t.z, t.z + high]]) !== null; }); o.fade = clamp(o.fade + (h ? -dt : dt) / .3, 0, 1); }
      const thin = o.fade < 1, i = 12 * (thin ? g.m++ : g.n++), L = thin ? g.g : g.f; for (let k = 0; k < 11; k++) L[i + k] = o.v[k]; L[i + 11] = lerp(.2, 1, soft(0, 1, o.fade)); } } return b.things.filter(g => g.n || g.m);
  }
  function behind(w, p, back) { for (let h = .2; h < 5; h += .25) { const x = p[0] + back[0] * h, y = p[1] + back[1] * h, z = p[2] + back[2] * h; if (z > 2.6) return false; for (const s of w.land.solids) if (s.big !== undefined && s.big && s.d(x, y) < -.15 && z < 1.6 && Math.hypot(x - plan.mother.x, y - plan.mother.y) > plan.mother.foot + .5) return true; } return false; }
  const known = (w, x, y) => { const n = w.know, i = Math.floor((x + w.half) * Biome.KNOW), j = Math.floor((y + w.half) * Biome.KNOW); return i < 0 || j < 0 || i >= n || j >= n ? 0 : w.known[j * n + i]; };
  function fields(b) { // the land as pictures for the renderer. The first never changes, the second does all the time
    const { land, know: n, known: K, now: N } = b.w, R = app.renderer; if (!b.tex) { const m = land.n, d = new Uint8Array(4 * m * m); for (let i = 0; i < m * m; i++) { d[4 * i] = 255 * land.moss[i]; d[4 * i + 1] = clamp(127.5 + land.water[i] / 8 * 255, 0, 255); d[4 * i + 2] = 255 * land.sun[i]; d[4 * i + 3] = 255 * land.cover[i]; } b.tex = [R.field(null, d, m), null]; b.seen = new Uint8Array(2 * n * n); }
    const s = b.seen; for (let i = 0; i < n * n; i++) { s[2 * i] = 255 * K[i]; s[2 * i + 1] = 255 * N[i]; } b.tex[1] = R.field(b.tex[1], s, n, true); return b.tex;
  }
  const spring = (q, to, dt, hard, slow) => { if (app.calm()) { q.x = to; q.v = 0; return; } for (let n = Math.ceil(dt / .02), h = dt / Math.max(1, n); n > 0; n--) { q.v += ((to - q.x) * hard - q.v * slow) * h; q.x += q.v * h; } };
  function mother(b, dt) { // she stands in the middle of her circle and opens when she lets a creature out
    const m = b.mum, M = plan.mother, out = b.born > 1, calm = app.calm(); spring(m.shut, out ? -.6 : .1, dt, out ? 90 : 26, 8); spring(m.fold, out ? -.9 : .2, dt, 40, 8); m.pulse += dt * .5; const u = m.pulse % 1, hit = (t, w) => Math.exp(-((u - t) ** 2) / w), beat = calm ? 0 : hit(.12, .004) + .6 * hit(.34, .005), raw = m.rig.pose({ time: b.time, shut: m.shut.x, fold: m.fold.x, beat: .025 * beat, stir: calm ? 0 : 1, drink: .4, flow: b.time * .35, reach: [0, 0] }), T = .35 - Math.PI / 2, C = Math.cos(T + Math.PI) * m.k, S = Math.sin(T + Math.PI) * m.k, K = m.k, p = m.at, x0 = M.x - C * p[0] + S * p[1], y0 = M.y - S * p[0] - C * p[1], z0 = -K * m.soil, B = m.bones; m.beat = beat;
    for (let i = 0; i < m.n; i += 12) for (let j = 0; j < 4; j++) { const x = raw[i + j], y = raw[i + 4 + j], z = raw[i + 8 + j], e = j === 3; B[i + j] = C * x - S * y + (e ? x0 : 0); B[i + 4 + j] = S * x + C * y + (e ? y0 : 0); B[i + 8 + j] = K * z + (e ? z0 : 0); } if (!m.slot) app.renderer.load(m.slot = app.renderer.slot(), m.body); return { slot: m.slot, bones: B };
  }
  function water(b, dt) { // rings on the water: around whoever moves in it, and where a drop falls from the leaves
    const w = b.w, add = (x, y, a) => { if (b.rip.length < 8) b.rip.push({ x, y, a, t: 0 }); }; for (const r of b.rip) r.t += dt; b.rip = b.rip.filter(r => r.t < 2.6); if (app.calm()) { b.rip = []; return null; } for (const { c } of b.all) if (Biome.deep(w, c) > 0 && c.v > .1 && (c.splash = (c.splash || 0) - dt) <= 0) { add(c.x, c.y, .5); c.splash = .55; }
    if ((b.drip -= dt) <= 0) { b.drip = .5 + 1.6 * Math.random(); const g = plan.pools[Math.floor(Math.random() * plan.pools.length)], [x, y, r] = g[Math.floor(Math.random() * g.length)], a = Math.random() * TAU, d = r * .8 * Math.sqrt(Math.random()), p = [x + d * Math.cos(a), y + d * Math.sin(a)]; if (Math.hypot(p[0] - b.at[0], p[1] - b.at[1]) < 16) add(...p, .42); }
    const f = new Float32Array(32); b.rip.forEach((r, i) => f.set([r.x, r.y, .1 + .75 * r.t, r.a * (1 - r.t / 2.6) ** 1.5], 4 * i)); return { f, n: b.rip.length };
  }

  function paint(dt) {
    const b = B, w = b.w, me = w.me, R = app.renderer, m = map(), f = 1 - Math.exp(-dt * 5); const glance = soft(.2, 2.4, b.born), eye = [lerp(me.x, plan.mother.x, glance), lerp(me.y, plan.mother.y - .6, glance)]; /* a new creature: the view begins with Mother */ b.at[0] += (eye[0] - b.at[0]) * f; b.at[1] += (eye[1] - b.at[1]) * f; const at = [b.at[0], b.at[1], 0], ray = b.ray = m.sight(at), { W, H, right, up, back, far, sp, cp, u, dist, base, yaw, pitch } = ray, L = m.land({ ...b.L, inkWidth: b.L.inkWidth / .62 }, true), senses = b.mode === 'senses'; b.open = clamp(b.open + (senses ? -dt : dt) / .5, 0, 1); if (!dt) b.open = senses ? 0 : 1;
    const spot = p => { const q = p.map((v, i) => v - at[i]); return [W / 2 + u * (q[0] * right[0] + q[1] * right[1]), H / 2 - u * (q[0] * up[0] + q[1] * up[1] + q[2] * up[2])]; }, on = k => senses && k !== 'touch' && w.senses[k], turn = Roam.head(me), body = [-.48, -.2, .1, .3, .48].flatMap(s => [.15, .8].map(z => [me.x + Math.cos(turn) * s * me.size, me.y + Math.sin(turn) * s * me.size, me.alt + z * me.tall])) /* a few points of the led creature, which nothing may hide */, M = plan.mother, cast = [], push = new Float32Array(16); let pushed = 0; b.view = [];
    const mu = b.mum, hid = body.some(p => (M.x - p[0]) * back[0] + (M.y - p[1]) * back[1] > 0 && Roam.enters(p, p.map((v, i) => v + 14 * back[i]), [[M.x - 2.4, M.x + 2.4], [M.y - 2.4, M.y + 2.4], [0, mu.high]]) !== null); mu.fade = clamp(mu.fade + (hid ? -dt : dt) / .35, 0, 1); if (Math.hypot(M.x - at[0], M.y - at[1]) < far + 9) cast.push({ ...mother(b, dt), airy: true, fade: lerp(.24, 1, soft(0, 1, mu.fade)) });
    for (const a of b.all) {
      const c = a.c, mine = a === b.me, e = !mine && senses && c.sensed.eye; const known = mine || !senses ? 1 : Biome.seen(w, c); a.near = !!(e && (e.clear || a.near && e.px > Senses.CLEAR * .88 || known > .5 /* Mother sees it, or it was touched: no dark shape over it */)); const to = Math.max(known, a.near ? 1 : 0); a.seen = dt ? a.seen + (to - a.seen) * (1 - Math.exp(-dt * 9)) : to; a.glow = a.near ? Math.max(0, a.glow - dt / .35) : 1; if (mine && w.over && w.over.by) a.gone = Math.min(1, (a.gone || 0) + dt / .5); const fade = a.seen * (1 - (a.gone || 0)); const [x, y] = spot([c.x, c.y, c.alt]), r = 1.3 * c.size * u; if (!mine && (x < -r || x > W + r || y < -r || y > H + r)) continue;
      if (fade > .02 || e) m.pose(a, dt, L.motion * (w.over && mine ? .15 : 1), b.time); b.view.push(a); if (fade <= .02) continue; cast.push({ slot: m.slot(a, c.size * u * app.dots()), bones: a.bones, fade: fade > .985 ? 1 : fade, dry: mine ? b.dry : 0 }); if (pushed < 4) { const h = Roam.head(c); push.set([c.x + Math.cos(h) * .15 * c.size, c.y + Math.sin(h) * .15 * c.size, .42 * c.size + .25, c.alt + c.tall + .25], 4 * pushed++); }
    }
    const [a0, a1] = fields(b), flora = growth(b, ray, body, dt), wide = Math.max(12, far * .5), goal = b.order.go ? m.goal(b.order, false, b.mark ? 1 + .5 * (1 - soft(0, .35, b.time - b.mark.t)) : 1) : null, high = 8; if (goal) goal.col = [.99, .96, .86];
    m.lend({ ...b, w: { ...w, puffs: w.puffs.filter(p => Math.hypot(p.x - M.x, p.y - M.y) > M.circle - .5) } }, kit => { const clouds = on('chemo') ? kit.smells(spot, u, W, H, false) : null; app.draw({ cam: { yaw, pitch, dist, at, pan: [0, 0], flat: true }, opt: { full: base * .75, scale: wide, base: at, reach: Math.min(1.35 * far, 60), near: dist - far * cp - high, far: dist + far * cp + high, goal, clouds, flora, soil: [at[0], at[1], -.05, 3 * far] /* hides what lies in the ground */, land: { half: w.half, a: a0, b: a1, sun: AIR.sun, shade: AIR.shade, mist: AIR.mist, glow: AIR.glow.map(v => v * (1 + .12 * (mu.beat || 0))), lamp: [M.x, M.y, 2.2, 6.4], mum: [M.x, M.y, M.circle, M.foot], rings: water(b, dt), push, open: soft(0, 1, b.open), calm: app.calm() } } }, L, cast); });
    const [g] = app.layer(), P = p => R.project(p, W, H), unit = p => { const q = P(p), r = P([p[0] + right[0], p[1] + right[1], p[2] || 0]); return Math.hypot(r[0] - q[0], r[1] - q[1]); }; m.lend(b, kit => kit.cues({ g, W, H, P, unit, dark: false, on, senses: true, dt, sp })); thirst(g, P, u, dt); chart();
  }
  // a drop over the creature, as full as it is with water. It shows only while that matters
  function thirst(g, P, u, dt) {
    const b = B, w = b.w, c = w.me, want = !w.over && (w.water < .55 || w.wet && w.water < .97); b.drop = clamp((b.drop || 0) + (want ? dt : -dt) / .4, 0, 1); if (!b.drop) return; const [x, y0] = P([c.x, c.y, c.alt + c.tall + .5]), y = y0 - 16, r = 9, dire = w.water < .25 && !w.wet && !app.calm() ? .5 + .5 * Math.sin(b.time * 7) : 0; g.save(); g.globalAlpha = soft(0, 1, b.drop); g.translate(x, y); g.scale(1 + .14 * dire, 1 + .14 * dire);
    g.beginPath(); g.moveTo(0, -1.75 * r); g.bezierCurveTo(.3 * r, -1.05 * r, r, -.45 * r, r, .15 * r); g.arc(0, .15 * r, r, 0, Math.PI); g.bezierCurveTo(-r, -.45 * r, -.3 * r, -1.05 * r, 0, -1.75 * r); g.closePath(); g.fillStyle = 'rgba(250,246,232,.86)'; g.fill(); g.save(); g.clip(); const top = lerp(1.2 * r, -1.75 * r, Math.pow(w.water, .8)); g.fillStyle = dire ? '#d8583a' : '#3f8fb5'; g.fillRect(-r, top, 2 * r, 4 * r); g.restore(); g.lineWidth = 1.6; g.strokeStyle = '#2b231f'; g.stroke(); g.restore();
  }
  // the small map: the land as far as it is remembered, with Mother and the led creature. The others are not on it
  function chart() {
    if (folded) return; const b = B, w = b.w, v = $('pw-map').firstElementChild, S = v.clientWidth, d = Math.min(devicePixelRatio || 1, 2), n = Math.round(S * d); if (!n) return; if (v.width !== n) v.width = v.height = n; const k = w.know, L = w.land, open = b.open > .5; if (!b.chart || b.time - b.chart.t > .4 || b.chart.open !== open) {
      const c = b.chart || (b.chart = { cv: Object.assign(document.createElement('canvas'), { width: k, height: k }) }), q = c.cv.getContext('2d'), D = q.createImageData(k, k); c.t = b.time; c.open = open; c.base ||= Array.from({ length: k * k }, (_, i) => { const x = (i % k + .5) / Biome.KNOW - w.half, y = (Math.floor(i / k) + .5) / Biome.KNOW - w.half, at = f => Biome.at(L, f, x, y); let p = [150, 128, 98].map((v, j) => lerp(v, [124, 138, 82][j], soft(.45, .55, at(L.moss)))); p = p.map((v, j) => lerp(v, [236, 204, 122][j], .8 * at(L.sun))); if (at(L.wall) < 0) p = [98, 78, 62]; if (at(L.water) > 0) p = [70, 122, 138]; return [...p, clamp(255 * (Biome.rim(plan, x, y) + .6), 0, 255)]; });
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const o = j * k + i, p = c.base[o], e = 4 * ((k - 1 - j) * k + i); D.data[e] = p[0]; D.data[e + 1] = p[1]; D.data[e + 2] = p[2]; D.data[e + 3] = p[3] * (open ? 1 : soft(.3, .7, w.known[o])); } q.putImageData(D, 0, 0); }
    const g = v.getContext('2d'), z = (S - 8) / (2 * w.half), at = (x, y) => [S / 2 + x * z, S / 2 - y * z], M = plan.mother; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, S, S); g.imageSmoothingQuality = 'high'; g.drawImage(b.chart.cv, 4, 4, S - 8, S - 8); let [x, y] = at(M.x, M.y); g.beginPath(); g.arc(x, y, 3.4, 0, TAU); g.fillStyle = '#f0962a'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#4a2f1c'; g.stroke();
    [x, y] = at(w.me.x, w.me.y); g.save(); g.translate(x, y); g.rotate(-Roam.head(w.me)); g.beginPath(); for (const [p, q] of [[6.5, 0], [-4.7, 4.5], [-2, 0], [-4.7, -4.5]]) g.lineTo(p, q); g.closePath(); g.lineWidth = 2.4; g.strokeStyle = 'rgba(255,250,236,.9)'; g.stroke(); g.fillStyle = '#1b66cf'; g.fill(); g.restore();
  }

  return {
    sync, leave, cancel, choose(id) { chosen = id; sync(); }, get on() { return !!B; }, get now() { return B; }, set mode(k) { setMode(k); }, LOOK, AIR, spot: p => app.renderer.project(p, $('view').clientWidth, $('view').clientHeight),
    open() { $('bq').hidden = true; $('bm-main').hidden = false; tell(''); sync(); load().then(async F => { sync(); if (!face) { face = await app.snap({ ...F[plan.free], view: [-.6, .5] }) || null; sync(); } }, e => tell(e.message, true)); }, close: cancel,
    init(a) { app = a; $('bm-who').onclick = pick; $('bm-go').onclick = go; $('bm-stop').onclick = cancel; $('bq-back').onclick = back; $('bq-free').onclick = () => { chosen = null; tell(''); back(); }; $('bq-find').oninput = list; }
  };
})();
