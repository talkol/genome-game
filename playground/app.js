// Interface: library, genome text, camera, styles and settings.
(() => {
  const $ = id => document.getElementById(id), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), phone = matchMedia('(max-width: 820px)');
  const S = { id: 'c-reedwalker', look: 'plate', over: {}, custom: null, quality: 'auto', left: false, breed: false, learn: false, battle: false, senses: false, mother: false, right: false, dna: false };
  let DATA = [], R = null, cur = null, dev = null, builtFor = '', cam = { yaw: -.5, pitch: .14, zoom: 1, px: 0, py: 0 }, fit = null, dirty = true, busy = false, floor = 1, still = calm.matches, tone = { land: 0, water: 0, air: 0 }, loose = null;
  const look = () => Looks.get(S.look), val = k => k in S.over ? S.over[k] : look().v[k];
  const vals = () => { const v = { ...look().v, ...S.over }; if (still) v.motion = v.boil = 0; v.ground *= floor; v.pebbles *= floor; return tone.land + tone.water + tone.air ? Looks.scene(v, tone) : v; };

  // ---- settings: [key, label, max] is a switch with a strength; other shapes are named
  const GROUPS = [
    ['Form', [['blend', 'Blended joints', 1.6], ['flow', 'Smooth silhouette', 1.6], ['pose', 'Natural pose', 'switch'], ['motion', 'Idle movement', 1.5]]],
    ['Line', [['ink', 'Outline', 1], ['inkWidth', 'Line width', 'range', .6, 4, .1], ['lineZoom', 'Line width follows zoom', 1], ['creases', 'Fold lines', 1], ['detailInk', 'Scales, folds and barbs', 1], ['inkColour', 'Tinted ink', 1], ['wobble', 'Hand wobble', 2], ['boil', 'Redrawn line', 'switch']]],
    ['Light', [['bands', 'Shadow steps', 'range', 0, 6, 1], ['soft', 'Step softness', 'range', 0, .6, .01], ['lightAngle', 'Light direction', 'range', -180, 180, 1], ['lightHeight', 'Light height', 'range', 12, 85, 1], ['shadow', 'Cast shadow on body', 1], ['ao', 'Contact shading', 1], ['rim', 'Rim light', 1.5], ['gloss', 'Wet highlights', 1.5], ['sss', 'Light through skin', 1.5], ['hatch', 'Engraved hatching', 1], ['halftone', 'Halftone dots', 1]]],
    ['Skin', [['marks', 'Markings', 1], ['mottle', 'Pigment mottling', 2], ['veins', 'Wing veins', 1], ['relief', 'Surface relief', 2], ['emblem', 'Lineage crescents', 1], ['xray', 'See-through skin', 1]]],
    ['Setting', [['bg', 'Backdrop', 'pick', ['Plain paper', 'Desert', 'Deep water', 'Studio', 'Jungle']], ['ground', 'Ground shadow', 1], ['pebbles', 'Ground texture', 1], ['grass', 'Grass', 1], ['blades', 'Tall grass', 1], ['neon', 'Neon ground', 1], ['paper', 'Paper grain', 2]]],
    ['Post effects', [['aa', 'Smooth edges', 'switch'], ['wash', 'Watercolor bleed', 1], ['paint', 'Brush strokes', 2], ['bloom', 'Bloom', 3], ['dof', 'Shallow focus', 1], ['misprint', 'Plate misregister', 2], ['fringe', 'Colour fringe', 1], ['pixel', 'Pixel grid', 1], ['grain', 'Film grain', 1], ['vignette', 'Vignette', 1]]],
    ['Colour', [['mute', 'Muted palette', 1], ['sat', 'Saturation', 'range', 0, 2, .05], ['bright', 'Brightness', 'range', .6, 1.5, .01], ['contrast', 'Contrast', 1]]]
  ];
  const DEF = { lineZoom: 1, blend: 1, flow: 1, motion: 1, ink: 1, creases: .75, detailInk: .85, inkColour: .55, wobble: .7, shadow: .85, ao: .75, rim: .5, gloss: 1, sss: .5, hatch: 1, halftone: 1, marks: 1, mottle: .8, veins: 1, relief: .5, emblem: 1, xray: 1, ground: 1, pebbles: 1, paper: .7, wash: 1, paint: 1, bloom: .5, dof: .5, misprint: .7, fringe: .5, pixel: .4, grain: .4, vignette: .35, mute: .85, contrast: .5 };
  const REBUILD = ['blend', 'flow', 'pose'], rows = [];

  const setVal = (k, v) => { if (v === look().v[k]) delete S.over[k]; else S.over[k] = v; if (k === 'motion') still = false; if (REBUILD.includes(k)) rebuildSoon(); touch(); syncLook(); };
  function buildSettings() {
    GROUPS.forEach(([title, items], gi) => {
      const d = el('details', { open: gi < 2 }, el('summary', { textContent: title }));
      for (const [k, label, kind, a, b, st] of items) {
        const id = 's-' + k, row = el('div', { className: 'row' });
        if (kind === 'pick') { const s = el('select', { id }, ...a.map((t, i) => el('option', { value: i, textContent: t }))); s.onchange = () => setVal(k, +s.value); row.append(el('label', { htmlFor: id, textContent: label }), s); rows.push(() => { s.value = val(k); }); }
        else if (kind === 'range') { const r = el('input', { type: 'range', id, min: a, max: b, step: st }), o = el('output'); r.oninput = () => setVal(k, +r.value); row.append(el('label', { htmlFor: id, textContent: label }), o, r); rows.push(() => { r.value = val(k); o.textContent = k === 'bands' && !+r.value ? 'Smooth' : k.startsWith('light') ? r.value + '°' : r.value; }); }
        else {
          const c = el('input', { type: 'checkbox', id, className: 'sw' }); c.setAttribute('role', 'switch'); row.append(el('label', { htmlFor: id, textContent: label }), c); let r = null, last = 0;
          if (kind !== 'switch') { r = el('input', { type: 'range', min: 0, max: kind, step: .05 }); r.setAttribute('aria-label', label + ' strength'); r.oninput = () => setVal(k, +r.value); row.append(r); }
          c.onchange = () => setVal(k, c.checked ? (kind === 'switch' ? 1 : last || look().v[k] || DEF[k]) : 0);
          rows.push(() => { const v = k === 'motion' && still ? 0 : val(k); c.checked = v > 0; if (v > 0) last = v; if (r) r.value = v; row.classList.toggle('off', !(v > 0)); });
        }
        d.append(row);
      }
      $('groups').append(d);
    });
    const s = el('select', { id: 's-q' }, ...[['auto', 'Automatic'], ['fine', 'Finest'], ['mid', 'Balanced'], ['fast', 'Fastest']].map(([v, t]) => el('option', { value: v, textContent: t }))); s.onchange = () => { S.quality = s.value; auto = 1; touch(); }; rows.push(() => { s.value = S.quality; });
    $('groups').append(el('details', {}, el('summary', { textContent: 'Speed' }), el('div', { className: 'row' }, el('label', { htmlFor: 's-q', textContent: 'Resolution' }), s)));
  }
  function buildChips() {
    const box = $('chips'); Looks.list.forEach(l => { const b = el('button', { textContent: l.name }); b.setAttribute('role', 'radio'); b.dataset.k = l.id; b.onclick = () => setLook(l.id); box.append(b); });
    box.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = Looks.list.length, i = (Looks.list.findIndex(l => l.id === S.look) + d + n) % n; setLook(Looks.list[i].id); box.children[i].focus(); };
  }
  function setLook(id) { S.look = id; S.over = {}; if (cur) rebuildSoon(); touch(); syncLook(true); }
  function syncLook(scroll) {
    const l = look(), n = Object.keys(S.over).length; $('look-name').textContent = l.name + (n ? ', adjusted' : ''); $('look-note').textContent = l.note; $('reset').disabled = !n; $('look-json').hidden = true;
    const bg = val('bg'); $('stage').dataset.ui = bg === 2 ? 'dark' : l.v.ui === 'dark' && (bg === 2 || bg === 3 || S.look !== 'xray') ? 'dark' : 'light'; sea();
    for (const b of $('chips').children) { const on = b.dataset.k === S.look; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; if (on && scroll) { const c = $('chips'); c.scrollTo({ left: b.offsetLeft - c.offsetLeft - (c.clientWidth - b.offsetWidth) / 2, behavior: still ? 'auto' : 'smooth' }); } }
    rows.forEach(f => f());
  }
  const copy = async (text, btn, fail) => { const t = btn.textContent; try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = t; }, 1600); } catch { fail(); } };

  // ---- creatures
  const find = id => id === 'custom' ? S.custom : DATA.find(d => d.id === id) || Breeding.find(id);
  const MARK = (document.querySelector('script[src^="app.js?"]')?.getAttribute('src') || '').slice(6), fresh = f => f + MARK; // a published copy asks for its files with a mark that changes with every version (tools/stamp.js)
  const thumb = r => { if (r.img) return `background-image:url(${r.img});background-size:cover`; const i = DATA.indexOf(r), c = i % 8, n = Math.ceil(DATA.length / 8); return i < 0 ? '' : `background-image:url(${fresh('thumbs.jpg')});background-position:${c / 7 * 100}% ${n > 1 ? (i >> 3) / (n - 1) * 100 : 0}%`; };
  function fill(box, q, now, pick, note, own) { // note: a word on each, if there is one. own: another library than this one, without headings (mother.js)
    const g = new Map(); q = q.trim().toLowerCase(); box.textContent = '';
    for (const d of own || [...Breeding.shelf, ...DATA, ...Breeding.list.filter(d => !d.gen)]) { // what was bred and saved comes first, then the library, then what was pasted. All that was bred is in the family tree
      const t = own ? '' : d.group || (d.gen ? 'Bred by you' : 'Pasted by you'); if (q && !(d.name + ' ' + t + ' ' + d.blurb).toLowerCase().includes(q)) continue; if (!g.has(t)) g.set(t, []); g.get(t).push(d); }
    for (const [t, items] of g) box.append(...(t ? [el('h3', { textContent: t })] : []), el('ul', {}, ...items.map(d => { const im = el('i', { className: 'th' }); im.style.cssText = thumb(d); const b = el('button', {}, im, el('span', { textContent: d.name })); if (note) b.append(el('small', {}, ...[note(d)].flat())); b.dataset.id = d.id; if (d.id === now) b.setAttribute('aria-current', 'true'); b.onclick = () => pick(d.id); return el('li', {}, b); })));
    if (!g.size) box.append(el('p', { textContent: 'No creature matches that.' }));
  }
  const buildList = () => fill($('list'), $('find').value, S.id, id => show(id));
  const wait = () => new Promise(r => { const t = setTimeout(r, 120); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(); })); });
  const say = t => { $('load').textContent = t; $('load').hidden = !t; };
  const msg = (t, bad) => { $('msg').textContent = t; $('msg').classList.toggle('bad', !!bad); };

  let token = 0;
  async function show(id, keep, watch) {
    const rec = find(id); if (!rec) return; const my = ++token; if (Sheet.lower()) await new Promise(r => setTimeout(r, 320)); if (my !== token) return; S.id = id; $('stage').setAttribute('aria-busy', 'true'); if (!R || !R.body) say('Growing'); await wait(); if (my !== token) return; // until the new body is ready the old one stays, with its name and its view; then everything changes in one frame
    cur = rec; caption(); if (document.activeElement !== $('text') || !keep) $('text').value = rec.text; if (!keep) msg('');
    for (const b of document.querySelectorAll('#list button,.picker[data-stage=yes] .list button')) b.dataset.id === id ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
    const tag = DATA.includes(rec) ? '#' + id : ''; if (location.hash !== tag) history.replaceState(null, '', tag || location.pathname + location.search); Breeding.sync(); rested(); Learning.sync(); Battle.sync(); Prowl.sync(); if (S.dna) key(); // only library creatures can be linked to
    if (!keep) resetCam();
    try { if (S.dna && !film()) veil(320); grow(); if (film()) cut(); else if (S.dna) dna = helix(); if (watch) sprout(); say(''); } catch (e) { say('This body could not be built.\n' + e.message); }
    $('stage').removeAttribute('aria-busy');
    if (!$('cmp').hidden) compare();
  }
  const plain = r => r.plain ?? r.id.startsWith('c-'); // the concept sheet's creatures are drawn in the pose their genome gives them
  async function snap(rec) { // a library picture of any genome: drawn on the stage canvas between two frames
    if (!R) return ''; await wait(); const c = $('view'), W = 320, H = 240, L = { ...Looks.get('plate').v, motion: 0, ...(rec.float ? { ground: 0, pebbles: 0 } : {}) }, out = el('canvas', { width: W, height: H }), [yaw, pitch] = rec.view || [-.5, .14], was = [c.width, c.height];
    try { R.setBody(Body.build(Genome.develop(Genome.parse(rec.text), { curl: L.pose > .5 && !plain(rec) }), L)); c.width = W; c.height = H; const f = R.fit({ yaw, pitch }, W / H, 1.12); R.draw({ yaw, pitch, dist: f.dist, pan: f.pan }, L, { time: 0, dpr: 1, ss: 2 }); out.getContext('2d').drawImage(c, 0, 0); return out.toDataURL('image/jpeg', .86); }
    finally { [c.width, c.height] = was; if (cur) grow(); }
  }
  function grow() { const L = vals(); dev = Genome.develop(Genome.parse(cur.text), { curl: L.pose > .5 && !plain(cur) }); R.setBody(Body.build(dev, L)); loose = Player.loose(R.body.rig); if (act) loose.use(act.clip); builtFor = REBUILD.map(k => L[k]).join(); refit(); if (act) frameMove(); if (bud) stages(); touch(); }
  async function redraw() { // pictures of your own creatures that found no room in the browser's storage
    for (const r of Breeding.list) if (!r.img) { do await new Promise(ok => setTimeout(ok, 400)); while (guest || act || bud || document.hidden || !$('cmp').hidden || $('stage').hasAttribute('aria-busy')); if (r.img || !Breeding.find(r.id)) continue; r.img = await snap(r); document.querySelectorAll(`.list [data-id="${r.id}"] .th`).forEach(i => { i.style.cssText = thumb(r); }); Breeding.sync(); }
  }
  let rt = 0; function rebuildSoon() { clearTimeout(rt); rt = setTimeout(() => { if (cur && R && REBUILD.map(k => vals()[k]).join() !== builtFor) grow(); }, 90); }
  const defView = () => cur && cur.view || [-.5, .14];
  function resetCam() { if (guest) return home(); const [y, p] = S.dna ? [0, .1] : defView(); cam = { yaw: y, pitch: p, zoom: 1, px: 0, py: 0 }; vel = [0, 0]; }
  function refit() { if (!R || !R.body) return; const [y, p] = defView(), c = $('view'), asp = c.width / c.height; fit = R.fit({ yaw: y, pitch: p }, asp, asp < 1 ? 1.12 : 1.1); if (act) frameMove(); else eye = null; if (bud) stages(); }
  function camNow() { // keep the body clear of the caption
    const f = eye || fit;
    const c = $('view'), h = c.clientHeight || 1, asp = c.width / c.height, foot = $('foot').offsetHeight, top = 64, free = Math.max(.35, (h - foot - top) / h), ty = Math.tan(13 * Math.PI / 180) * Math.max(asp, 1) / asp, tx = ty * asp;
    const wide = f.w / tx, tall = f.h / ty / free, d = Math.max(wide, tall) + f.z, dist = d * cam.zoom, un = 2 * dist * ty; return { yaw: cam.yaw, pitch: cam.pitch, dist, full: d, pan: [f.pan[0] + cam.px * dist * ty, f.pan[1] + un * (foot - top) / h / 2 + cam.py * dist * ty] };
  }
  // ---- growing a pasted genome: from a bean to the finished body. The stages are looked through once, to keep the feet on the ground and the body in view
  const GROW = 3.7; let bud = null; const soft = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  function sprout() { showDna(false, true); bud = { t: 0 }; cam.zoom = 1; cam.px = cam.py = 0; vel = [0, 0]; last = 0; stages(); touch(); }
  function stages() {
    const rig = R.body.rig, N = 44, [yaw, pitch] = defView(), v = $('view'), asp = v.width / v.height, z = [], eyes = [];
    for (let i = 0; i <= N; i++) { rig.pose(0, 0, null, { T: i / N }); const P = rig.points(), h = P.map(p => p[2]), lo = Math.min(...h); z.push(cur.float ? (lo + Math.max(...h)) / 2 : lo); eyes.push([P, i / N]); }
    const low = cur.float ? z[N] : R.body.ground; let lift = z.map((x, i) => low + (z[N] - low) * soft(.5, 1, i / N) - x); // on the ground, and in the end as the finished body stands
    const smooth = a => { for (let k = 0; k < 4; k++) a = a.map((x, i) => i && i < N ? (a[i - 1] + 2 * x + a[i + 1]) / 4 : x); return a; }; bud.lift = lift = smooth(lift);
    const E = eyes.map(([P, T], i) => { const f = R.fit({ yaw, pitch }, asp, asp < 1 ? 1.12 : 1.1, P.map(p => [p[0], p[1], p[2] + lift[i]])), k = .22 + .78 * soft(0, 1, T) ** 1.25; return mid({ ...f, w: f.w / k, h: f.h / k }, fit, still ? 1 : soft(.5, 1, T)); }), pick = f => smooth(E.map(f)), w = pick(e => e.w), h = pick(e => e.h), d = pick(e => e.z), x = pick(e => e.pan[0]), y = pick(e => e.pan[1]);
    bud.eye = E.map((e, i) => ({ dist: e.dist, w: w[i], h: h[i], z: d[i], pan: [x[i], y[i]] }));
  }
  function mature(dt) { // dt in seconds
    bud.t += dt; if (bud.t >= GROW) { bud = null; eye = null; touch(); return; } const T = bud.t / GROW, q = T * (bud.lift.length - 1), i = Math.floor(q), f = q - i; eye = mid(bud.eye[i], bud.eye[i + 1], f); bud.now = { T, lift: bud.lift[i] + (bud.lift[i + 1] - bud.lift[i]) * f, fresh: .85 * (1 - soft(.2, .8, T)) };
  }
  const tender = (L, T) => { const k = soft(.45, .92, T); return { ...L, pebbles: L.pebbles * soft(.4, .9, T), marks: L.marks * k, emblem: L.emblem * k, mottle: L.mottle * k, relief: L.relief * k, veins: L.veins * soft(.3, .8, T), detail: L.detail * soft(.25, .85, T) }; }; // skin drawings come in as the body fills out

  // ---- a learned move on the stage. The clip says what the body does; this fades it in and out, and keeps all of it in view
  let act = null, eye = null, wall = 0, gone = [0, 0];
  const near = (a, b, dt, k = 7) => a + (b - a) * (1 - Math.exp(-dt * k)), mid = (a, b, f) => ({ dist: a.dist + (b.dist - a.dist) * f, w: a.w + (b.w - a.w) * f, h: a.h + (b.h - a.h) * f, z: a.z + (b.z - a.z) * f, pan: [0, 1].map(i => a.pan[i] + (b.pan[i] - a.pan[i]) * f) });
  const sea = () => { const s = $('stage').dataset, v = tone.water < .5 ? val('bg') === 4 ? 'grass' : '' : val('bg') === 0 ? 'pale' : 'deep'; if (s.sea !== v) s.sea = v; }; // the caption has to be read on dark water and on grass too
  function rested() { act = null; bud = null; eye = null; tone = { land: 0, water: 0, air: 0 }; sea(); wall = 0; gone = [0, 0]; floor = cur && cur.float ? 0 : 1; const g = $('fx').getContext('2d'); g.clearRect(0, 0, $('fx').width, $('fx').height); }
  function tilt(f) { // climbing is walking on a floor that has been turned upright, with its back away from the camera
    if (f < .002) return null; const y = defView()[0], a0 = Math.atan2(-Math.cos(y), Math.sin(y)), a = [a0 + .95, a0 - .95].sort((p, q) => Math.cos(q) - Math.cos(p))[0], n = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, X = n([1 - f, 0, -f]), z = [Math.cos(a) * f, Math.sin(a) * f, 1 - f], d = X[0] * z[0] + X[1] * z[1] + X[2] * z[2], Z = n(z.map((v, i) => v - d * X[i])), Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]]; return [0, 1, 2].map(i => [X[i], Y[i], Z[i]]);
  }
  const posed = (c, s, w, loose) => ({ ...s, w, size: c.size, shell: c.tuck, loose });
  function frameMove() { // look through the whole move once to see how much room it takes
    const c = act.clip, rig = R.body.rig, n = dev.els.length, P = [], len = Player.length(c), N = c.loop ? 6 : 12, sim = act.live ? null : Player.loose(rig).use(c), M = c.loop ? Math.max(30, 3 * N) : 3 * N; for (let i = 0; i < M; i++) { const t = c.loop ? i / 15 : len * i / M, s = Player.at(c, t, n); if (sim) sim.step(s, c.loop ? 1 / 15 : len / M); else if (i % 3) continue; rig.pose(0, 0, posed(c, s, 1, sim)); if (i % 3 === 0) P.push(...rig.points()); }
    if (c.fx) { const s = Player.at(c, len * (c.fx.type === 'food' ? c.fx.grab /* at is where the food lies */ : c.fx.at ?? c.hit ?? .5), n); rig.pose(0, 0, posed(c, s, 1)); P.push(...(Powers.KINDS[c.fx.type] ? Powers : Player).around(c, rig.tip, R.body.center)); act.mark = { tip: rig.tip(c.fx.from, c.fx.end ?? 1), centre: R.body.center.map((v, i) => v + s.off[i] * .6) }; } // where the strike lands: its mark stays there while the body moves on
    const o = R.body.center; act.reach = Math.sqrt(P.reduce((m, p) => Math.max(m, (p[0] - o[0]) ** 2 + (p[1] - o[1]) ** 2 + (p[2] - o[2]) ** 2), 0)); const [y, p] = defView(), v = $('view'), asp = v.width / v.height, was = act.fit; act.fit = R.fit({ yaw: y, pitch: p }, asp, asp < 1 ? 1.12 : 1.1, P, c.place === 'wall' ? tilt(1) : null);
    if (act.live && was && act.fit.w < was.w * 1.04 && act.fit.h < was.h * 1.04) act.fit = was; // attempts come and go quickly: do not let the camera follow each one
  }
  function play(clip, o = {}) { showDna(false); if (!o.live) Sheet.lower(); bud = null; const old = act; act = { clip, t: 0, w: old ? old.w : 0, on: true, live: o.live, fit: old && old.live && o.live ? old.fit : null, from: old && old.now ? { s: old.now, f: 0 } : null }; if (old && old.now) gone = [gone[0] + old.now.go[0], gone[1] + old.now.go[1]]; if (loose) loose.use(clip); frameMove(); touch(); }
  function stop() { if (act) { act.on = false; act.paused = false; touch(); } }
  function advance(dt) { // dt in seconds
    const c = act.clip, n = dev.els.length; if (!act.paused) act.t += dt; act.w = Math.min(1, Math.max(0, act.w + (act.on ? dt : -dt) / .32)); const s = Player.at(c, act.t, n), m = act.from; if (m) { m.f = Math.min(1, m.f + dt / .3); const f = m.f * m.f * (3 - 2 * m.f), b = m.s, L = (x, y) => x + (y - x) * f; for (let i = 0; i < 3 * n; i++) s.angles[i] = L(b.angles[i], s.angles[i]); s.root = s.root.map((v, i) => L(b.root[i], v)); s.off = s.off.map((v, i) => L(b.off[i], v)); for (const k of ['yaw', 'pitch', 'roll']) s[k] = L(b[k], s[k]); if (m.f >= 1) act.from = null; }
    act.now = s; const rests = cur.float ? 0 : 1, land = c.place === 'land' || c.place === 'wall'; floor = near(floor, act.on ? (land ? 1 : 0) : rests, dt); for (const k in tone) tone[k] = near(tone[k], act.on && Looks.place(c) === k ? 1 : 0, dt, 5); sea(); loose.step(s, act.paused ? 0 : dt); wall = near(wall, act.on && c.place === 'wall' ? 1 : 0, dt); eye = mid(eye || fit, act.on ? act.fit : fit, 1 - Math.exp(-dt * 6));
    if (!act.on && act.w <= 0 && Math.abs(floor - rests) < .01 && wall < .004 && tone.land + tone.water + tone.air < .01) { rested(); touch(); }
  }
  function effects(L) { // bubbles, streaks, impacts, sprays: a flat layer over the picture
    const [g, W, H] = layer(); if (!act || !act.now) return; const f = act.clip.fx, much = f && Powers.KINDS[f.type];
    const rig = R.body.rig, c = R.body.center, P = p => R.project(p, W, H), a = P(c), k = act.clip.size, far = [[k, 0, 0], [0, k, 0], [0, 0, k]].map(q => { const b = P([c[0] + q[0] / 4, c[1] + q[1] / 4, c[2] + q[2] / 4]); return Math.hypot(b[0] - a[0], b[1] - a[1]) * 4 / k; }); const say = { clip: act.clip, state: act.now, t: act.t, project: P, tip: rig.tip, count: rig.count, centre: [c[0] + act.now.off[0] * .6, c[1] + act.now.off[1] * .6, c[2] + act.now.off[2] * .6], unit: Math.max(...far), w: act.w, mark: act.mark, dark: $('stage').dataset.ui === 'dark', night: !!L.night, weight: L.inkWidth }; Player.draw(g, W, H, say); if (much) Powers.solo(g, W, H, { ...say, ground: R.body.ground });
  }
  function own() { // a pasted creature on the stage becomes one of the user's own, as soon as a panel is opened that does something with it
    if (S.id !== 'custom') return; const p = Breeding.find(Breeding.adopt(S.custom)); S.id = p.id; if (!cur) return; cur = p; buildList(); if (!p.img) snap(p).then(i => { p.img = i; buildList(); for (const M of [Breeding, Learning, Battle, Prowl]) M.sync(); });
  }
  const step = d => { const L = Breeding.find(S.id) && Breeding.list.length > 1 ? Breeding.list : DATA, i = L.findIndex(x => x.id === S.id); show(L[i < 0 ? d > 0 ? 0 : L.length - 1 : (i + d + L.length) % L.length].id); }; // arrows walk the library, or the user's own creatures if there are several

  // ---- a battle borrows the stage: it brings its own bodies, and draws them with the style, the camera and the pace of the viewer
  let guest = null; const home = () => { cam = { yaw: 0, pitch: .13, zoom: 1, px: 0, py: 0, ...(guest && guest.view) }; vel = [0, 0]; }; // it can also bring view: where the camera starts, tap: what a tap on the picture does (where, and when), and zoom: then it is a map, which sees to its own zoom, and where a drag turns the view and does nothing else
  function host(g, fade = true) { // someone stands on the stage in place of the creature while a panel is open, and the menu, the panels and the styles stay. g: as for enter, with a name and a blurb for the caption. Or null: the creature is back
    if (!g && !(guest && guest.name)) return; showDna(false, true); if (fade) veil(); Learning.rest(); rested(); guest = g; $('stage').toggleAttribute('data-host', !!g); caption(); resetCam(); refit(); touch();
  }
  const caption = () => { const o = guest && guest.name ? guest : cur; if (o) { $('name').textContent = o.name; $('blurb').textContent = o.blurb || ''; } };
  const room = { getBoundingClientRect() { const v = $('view').getBoundingClientRect(), foot = $('foot').offsetHeight; return { left: v.left, top: v.top + 64, width: v.width, height: Math.max(60, v.height - 64 - foot) }; } }; // the part of the stage between the buttons and the caption
  function enter(g) { showDna(false, true); for (const [k] of MENU) if (S[k]) panel(k, false); menu(false); rested(); guest = g; home(); size(); touch(); }
  function leave(to = 'battle') { guest = null; panel(to, true); rested(); resetCam(); size(); refit(); touch(); }
  function layer() { const v = $('view'), f = $('fx'), d = Math.min(devicePixelRatio || 1, 2), W = v.clientWidth, H = v.clientHeight, w = Math.round(W * d), h = Math.round(H * d); if (f.width !== w || f.height !== h) { f.width = w; f.height = h; } const g = f.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); return [g, W, H]; } // the flat drawing over the picture, wiped clean
  const drawCast = (shot, L, cast) => R.draw(shot.cam, L, { ...shot.opt, time: clock, dpr: ratio(), ss: fineness(-1), cast });
  async function adopt(text) { const { notes, size, ...r } = describe(text), id = Breeding.adopt(r), p = Breeding.find(id); if (!p.img) p.img = await snap(p); buildList(); Breeding.sync(); return id; }

  // ---- DNA (dna.js): the creature on the stage as its helix, and the film that shows how an offspring comes from its parents
  let dna = null; const film = () => dna && dna.film, helix = () => { const k = cur && cur.gen ? cur : null, from = k && [Breeding.any(k.base), Breeding.any(k.donor)].map(r => r && r.text); return { view: Dna.view(cur.text, from && from[0] ? from : null), spin: dna && dna.spin || 0 }; };
  function veil(ms = 520, draw = () => guest && !dna ? guest.frame(0, true) : paint(vals(), -1)) { // the picture as it is now lies on top and fades, whatever happens to the stage under it
    if (still || !R || !fit) return; const v = $('view'), w = $('was'); draw(); w.width = v.width; w.height = v.height; w.style.width = v.clientWidth + 'px'; w.style.height = v.clientHeight + 'px'; w.getContext('2d').drawImage(v, 0, 0); if (guest) w.getContext('2d').drawImage($('fx'), 0, 0, w.width, w.height); w.getAnimations().forEach(a => a.cancel()); w.hidden = false; w.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-in-out' }).onfinish = () => { w.hidden = true; w.width = w.height = 1; };
  }
  function showDna(on, cutTo) { if (S.dna === on) return; if (!cutTo) veil(); if (on && (act || bud)) rested(); S.dna = on; dna = on ? helix() : null; key(); resetCam(); refit(); touch(); }
  function key() { // what the colours mean, in place of the description
    $('b-dna').setAttribute('aria-pressed', S.dna); $('stage').toggleAttribute('data-dna', S.dna); const box = $('dna-key'); box.hidden = !S.dna; if (S.dna) box.replaceChildren(...Dna.count(cur.text).map(({ name, colour, n }) => { const i = el('i'); i.style.background = colour; return el('span', {}, i, `${name} ${n}`); }));
  }
  let page = null; // the sheet of paper on which the film ends
  const birth = spec => new Promise(done => { // plays the film to its end. It cannot be cut short: the player's own time is what a breeding costs. The picture at its end stays until a tap
    if (still || !R || !fit) return done(); let f; try { f = Dna.film(spec); } catch { return done(); } if (act || bud) rested(); if (guest) veil(520, () => guest.frame(0, true)); else veil(); const over = () => { if (!dna || dna.over) return; dna.over = true; clearTimeout(late); done(); }, late = setTimeout(over, f.len * 2000 + 24000), v = $('film'); // the timer is for a page that no longer draws
    v.getAnimations().forEach(a => a.cancel()); v.removeAttribute('style'); delete v.dataset.seen; $('fm-next').removeAttribute('style'); f.T.see = f.T.wind[1] + .95; dna = { film: f, spec, t: 0, seen: 0, late, over: false, end: over, mode: $('stage').dataset.mode };
    $('app').dataset.film = ''; $('stage').dataset.mode = 'film'; document.querySelectorAll('aside').forEach(a => { a.inert = true; }); v.hidden = false; $('fm-0').textContent = spec.names[0]; $('fm-1').textContent = spec.names[1] || ''; $('fm-name').textContent = spec.names[2]; $('fm-row').replaceChildren(...(spec.sum ? [Change.row(spec.sum, true)] : [])); size(); refit(); touch();
    if (spec.sum) { page ||= Change.pane($('fm-pic'), { calm: () => still, top: () => $('stage').clientHeight < 520 ? 6 : 30, foot: () => v.clientHeight - $('fm-out').offsetTop + 10, fail: () => { if (dna) dna.blank = true; } }); page.set(spec.base, spec.child, spec.view); }
  });
  function see(dt) { // the strand is wound: time for the picture of what changed. False while it is not there yet
    if (!dna.seen) { if (dna.t < dna.film.T.see) return false; if (!dna.spec.sum || dna.blank || dna.t > dna.film.len + 9) { if (dna.t >= dna.film.len) dna.end(); return false; } if (!page.ready) { page.hurry(); return false; } dna.seen = .001; clearTimeout(dna.late); $('film').dataset.seen = ''; $('fm-next').focus({ preventScroll: true }); page.play(); }
    dna.seen += dt; return dna.seen > 1;
  }
  const next = () => { if (film() && dna.seen > 1.2) { $('fm-next').style.visibility = 'hidden'; Change.hush(); dna.end(); } }; // on from the picture, once its clouds are there
  function cut() {
    const v = $('film'), seen = dna && dna.seen, mode = dna && dna.mode; if (seen) v.style.cssText = `right:auto;bottom:auto;width:${v.clientWidth}px;height:${v.clientHeight}px;pointer-events:none`; else veil(700); const gone = () => { v.hidden = true; v.removeAttribute('style'); delete v.dataset.seen; if (page) page.clear(); };
    dna = S.dna ? helix() : null; delete $('app').dataset.film; if (mode) $('stage').dataset.mode = mode; /* a map goes on where it was */ else delete $('stage').dataset.mode; document.querySelectorAll('aside').forEach(a => { a.inert = false; }); if (seen) v.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: 'ease-in-out' }).onfinish = gone; else gone(); $('fx').getContext('2d').clearRect(0, 0, 9999, 9999); key(); size(); refit(); touch(); }
  function drawDna(L, sample) {
    const v = $('view'), W = v.clientWidth, H = v.clientHeight, asp = W / H, ty = Math.tan(13 * Math.PI / 180) * Math.max(asp, 1) / asp; let s, at, strands, reach, up, halo = [], pitch = cam.pitch, pan = [0, 0];
    if (dna.film) {
      const low = H < 520, top = low ? 14 : 30, foot = low ? 74 : 136, e = dna.film.eye(dna.t, W, H, top, foot), q = dna.film.frame(dna.t, e.D, e.tilt); s = e.s; at = [0, 0, e.z]; reach = dna.film.reach; up = (foot - top) / 2; strands = q.strands; halo = q.halo; pitch = .07;
      for (const [i, x] of [[0, -e.D], [1, e.D]]) { const t = $('fm-' + i); t.style.opacity = e.names; t.style.transform = `translate(${(W / 2 + (dna.spec.names[1] ? x * s : 0)).toFixed(1)}px) translateX(-50%)`; } $('fm-out').style.opacity = e.told;
    } else { const foot = $('foot').offsetHeight, top = 64, [a, z] = Dna.pose(dna.view.n, W - 28, Math.max(60, H - foot - top), Math.min(W * .42, 210)); s = z / cam.zoom; at = [0, 0, 0]; reach = dna.view.n / 2 + 4; up = (foot - top) / 2; strands = dna.view.frame(dna.spin - cam.yaw, a); pan = [cam.px * H / 2 / s, cam.py * H / 2 / s]; }
    const dist = H / (2 * s * ty); L = { ...L, xray: 0, ground: 0, pebbles: 0, neon: 0, blades: 0, dof: 0, mute: L.mute * .3, tintAmt: L.tintAmt * .25, bloom: Math.max(L.bloom, .2) }; // colour is what this picture is about, so a style may not take it away
    R.draw({ yaw: 0, pitch, dist, pan: [pan[0], pan[1] + up / s], at }, L, { cast: [], strands, scale: 9, reach, base: [0, 0, 0], near: Math.max(dist * .05, dist - reach - 12), far: dist + reach + 12, full: dist, time: clock, dpr: ratio(), ss: fineness(sample), sample, hold: sample >= 0 && sample < 3 });
    if (dna.film) { const [g] = layer(), dark = $('stage').dataset.ui === 'dark'; for (const [p, k, c] of halo) { const [x, y] = R.project(p, W, H), r = s * 5.5, f = g.createRadialGradient(x, y, 0, x, y, r), rgb = c.map((v, i) => Math.round(255 * (v * .3 + (dark ? [.75, .62, .4] : [1, .72, .24])[i] * .7))).join(); f.addColorStop(0, `rgba(${rgb},${Math.min(.85, k * .8) * (dark ? .4 : 1)})`); f.addColorStop(.35, `rgba(${rgb},${Math.min(.5, k * .34) * (dark ? .6 : 1)})`); f.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r); } }
  }

  // ---- camera input
  let vel = [0, 0]; const pts = new Map(); let pinch = null, tap = 0, press = null, swept = 0; const map = () => !!(guest && guest.zoom), zoom = k => { if (map()) guest.zoom(k); else cam.zoom *= k; };
  function input() {
    const c = $('view'), lim = () => { cam.pitch = Math.min(1.5, Math.max(guest ? .02 : -1.3, cam.pitch)); cam.zoom = Math.min(2.6, Math.max(.12, cam.zoom)); cam.px = Math.min(2.5, Math.max(-2.5, cam.px)); cam.py = Math.min(2.5, Math.max(-2.5, cam.py)); touch(); };
    const pan = (dx, dy) => { const h = c.clientHeight / 2; cam.px += dx / h; cam.py -= dy / h; };
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); vel = [0, 0]; pinch = null; if (pts.size === 1) { const n = performance.now(); press = [e.clientX, e.clientY, e.timeStamp]; /* the time of the finger, not of the page, which may be late */ if (guest && guest.tap) tap = 0; else if (n - tap < 300) { guest ? home() : resetCam(); lim(); tap = 0; } else tap = n; } else press = null; });
    c.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (Math.abs(dx) + Math.abs(dy) > 3) tap = 0; if (press) { if (Math.hypot(e.clientX - press[0], e.clientY - press[1]) > (e.pointerType === 'mouse' ? 4 : 9)) press = null; else if (guest && guest.tap) return; } p[0] = e.clientX; p[1] = e.clientY;
      swept = performance.now(); if (pts.size === 1) { if (map()) { cam.yaw -= dx * .0085; vel = [-dx * .0085, 0]; } else if (e.shiftKey || e.buttons & 6) pan(dx, dy); else { const k = Math.min(1, cam.zoom * 1.3); cam.yaw -= dx * .0085 * k; cam.pitch += dy * .0075 * k; vel = [-dx * .0085 * k, dy * .0075 * k]; } }
      else { const [a, b] = [...pts.values()], q = [Math.hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; if (pinch) { zoom(pinch[0] / Math.max(q[0], 1)); if (!map()) pan(q[1] - pinch[1], q[2] - pinch[2]); } pinch = q; vel = map() ? [0, 0] : vel; }
      lim();
    });
    const up = e => { pts.delete(e.pointerId); pinch = null; if (still || map() && performance.now() - swept > 90) vel = [0, 0]; }; c.addEventListener('pointerup', e => { if (press && guest && guest.tap && !e.button && e.timeStamp - press[2] < 600) { const r = c.getBoundingClientRect(); guest.tap(e.clientX - r.left, e.clientY - r.top, e.timeStamp); } press = null; up(e); }); c.addEventListener('pointercancel', up); c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 20 : 1))) * .0022)); lim(); }, { passive: false });
    c.addEventListener('keydown', e => { const k = { ArrowLeft: () => cam.yaw += .12, ArrowRight: () => cam.yaw -= .12, ArrowUp: () => cam.pitch += .1, ArrowDown: () => cam.pitch -= .1, '+': () => zoom(.88), '=': () => zoom(.88), '-': () => zoom(1.13), 0: guest ? home : resetCam }[e.key]; if (k) { e.preventDefault(); k(); lim(); } });
  }

  // ---- drawing loop. It aims at 30 pictures a second, evenly spaced: what lives by itself is drawn no oftener, which leaves more time for each picture and spares the battery. What a hand moves is drawn as often as the screen allows. The resolution adapts to the device
  const STILL = 16, PACE = 28, LATE = 40; /* ms. PACE: a little less than the 33 between two pictures, so that it is every second one of a screen with 60 a second and every fourth one of 120. LATE: a picture was missed */ let auto = 1, roof = 1, last = 0, slow = 0, quick = 0, clock = 0, settle = 0, quickened = false, rest = 0, spent = 0; const ratio = () => Math.min(devicePixelRatio || 1, 3), touch = () => { dirty = true; settle = STILL + 1; rest = performance.now() + 140; spent = 0; };
  function size() { const c = $('view'), d = ratio(), w = Math.max(2, Math.round(c.clientWidth * d)), h = Math.max(2, Math.round(c.clientHeight * d)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; refit(); touch(); } }
  function frame(t) {
    requestAnimationFrame(frame); if (!R || !R.body || !fit || busy || document.hidden || !$('cmp').hidden || !$('fam-full').hidden || R.gl.isContextLost()) { last = 0; return; } size();
    const L = vals(), live = L.motion > 0 || L.boil > 0 || L.bg === 2 || L.blades > 0 && !still || !!act || !!bud || !!guest || !!(dna && (dna.film || L.motion > 0)), dt = last ? Math.min(t - last, 400) : 16; if (DEBUG) gauge(t); if (live && !dirty && dt < PACE && last && Math.abs(vel[0]) + Math.abs(vel[1]) <= .0004) return; last = t; if (DEBUG && (live || dirty)) tally(dt);
    if (!pts.size && Math.abs(vel[0]) + Math.abs(vel[1]) > .0004) { cam.yaw += vel[0]; cam.pitch = Math.min(1.5, Math.max(guest ? .02 : -1.3, cam.pitch + vel[1])); vel = vel.map(v => v * Math.pow(.93, dt / 16)); touch(); }
    if (!live && !dirty) { // at rest: refine the picture sample by sample, giving a slow device as much time off as each sample took, and stopping after about 2 s of work
      if (settle <= 0 || t < rest) return; if (settle <= STILL) { if (dt > 60) { rest = t + dt; spent += dt; last = t; if (spent > 2000 && settle <= STILL - 4) settle = 0; return; } }
      if (--settle < STILL) paint(L, STILL - 1 - settle); return;
    }
    if ((live || pts.size) && S.quality === 'auto') { // step down when frames run late, creep back up, and remember a level that proved too much
      if (dt > LATE) { slow++; quick = 0; } else { slow = Math.max(0, slow - .2); quick++; }
      if (slow > 9 && auto > .4) { if (quickened) roof = Math.min(roof, auto * .95); auto *= dt > 75 ? .7 : .85; slow = 0; quickened = false; } else if (quick > 150 && auto * 1.1 <= roof) { auto *= 1.1; quick = 0; quickened = true; }
    }
    clock += Math.min(dt, 60) / 1000; const was = dirty; dirty = false; if (dna) { if (dna.film) { dna.t += Math.min(dt, 250) / 1000; if (see(Math.min(dt, 250) / 1000)) return; } else if (L.motion > 0 && !pts.size) dna.spin += Math.min(dt, 100) / 1000 * .45; paint(L, -1); } else if (guest) guest.frame(Math.min(dt, 100) / 1000, was); else if (bud) { mature(Math.min(dt, 250) / 1000); paint(vals(), -1); } else if (act) { advance(Math.min(dt, 100) / 1000); paint(vals(), -1); } else paint(L, -1);
  }
  function fineness(sample) { const v = $('view'), room = Math.sqrt(6.5e6 / (v.width * v.height)), most = sample >= 0 ? 2 : Math.min(2, 3 / ratio()); return Math.min(2, Math.max(1, Math.min(most, room)) * (sample >= 0 ? 1 : { auto, fine: 1.3, mid: .7, fast: .45 }[S.quality])); } // draw larger than the screen and shrink: up to 2x each way, less where that would be too many pixels, and while something moves never more than 3 dots for each point of the page, which is what a fine phone screen can show
  // the frame meter, only for an address with ?debug: pictures in the last second, how many came late, how long one takes to draw (from the start of the script until the graphics card has finished it, looked at four times a second), and its size in dots
  const DEBUG = new URLSearchParams(location.search).has('debug'), M = { from: 0, n: 0, late: 0, took: 0, next: 0, busy: false }; $('meter').hidden = !DEBUG;
  function tally(dt) {
    M.n++; if (dt > LATE) M.late++; const now = performance.now(); if (M.busy || now < M.next) return; M.busy = true; M.next = now + 250;
    queueMicrotask(() => { const gl = R.gl, s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), ch = new MessageChannel(), end = () => { M.busy = false; ch.port1.close(); }; if (!s) return end(); gl.flush(); /* after this picture has been handed over */
      ch.port1.onmessage = () => { const past = performance.now() - now; if (gl.isContextLost() || past > 2000) return end(); if (gl.getSyncParameter(s, gl.SYNC_STATUS) !== gl.SIGNALED) return ch.port2.postMessage(0); gl.deleteSync(s); M.took = M.took ? .7 * M.took + .3 * past : past; end(); }; ch.port2.postMessage(0); });
  }
  function gauge(t) { if (t - M.from < 1000) return; const v = $('view'), n = Math.round(M.n * 1000 / (t - M.from)); $('meter').textContent = M.n && M.from ? `${n} fps${M.late ? `, ${M.late} late` : ''}\n${Math.round(M.took)} of 33 ms\n${R.W} \u00d7 ${R.H}, ${Math.round(R.W / v.width * 100)}%` : 'At rest'; M.from = t; M.n = M.late = 0; }
  function paint(L, sample) {
    if (dna) return drawDna(L, sample);
    const ss = fineness(sample), c = camNow(), y = bud && bud.now; if (y) L = tender(L, y.T); R.draw(c, L, { ...(y ? { young: y } : {}), full: c.full, time: clock, dpr: ratio(), ss, sample, hold: sample >= 0 && sample < 3, ...(act && act.now ? { play: posed(act.clip, act.now, act.w * act.w * (3 - 2 * act.w), loose), go: [gone[0] + act.now.go[0], gone[1] + act.now.go[1]], reach: act.reach, tilt: tilt(wall) } : {}) }); if (act) effects(L);
  }

  // ---- compare styles
  let ctok = 0;
  async function compare() {
    bud = null; eye = act ? eye : null; const my = ++ctok, box = $('tiles'); $('cmp').hidden = false; $('cmp-t').textContent = cur.name + ' in every style'; box.textContent = ''; const d = Math.min(devicePixelRatio || 1, 2), W = Math.round(340 * d), H = Math.round(255 * d), c = $('view'), pairs = [];
    for (const l of Looks.list) { const cv = el('canvas', { width: W, height: H }), b = el('button', {}, cv, el('strong', { textContent: l.name }), el('span', { textContent: l.note })); if (l.id === S.look) b.setAttribute('aria-current', 'true'); b.onclick = () => { closeCmp(); if (l.id !== S.look) setLook(l.id); $('b-cmp').focus(); }; box.append(b); pairs.push([l, cv]); }
    $('cmp-x').focus(); busy = true;
    for (const [l, cv] of pairs) { await wait(); if (my !== ctok) return; c.width = W; c.height = H; const a = R.fit(cam, W / H, 1.14), L = { ...l.v, ...(cur.float ? { ground: 0, pebbles: 0 } : {}), ...(l.id === S.look ? S.over : {}), motion: 0 }; R.draw({ yaw: cam.yaw, pitch: cam.pitch, dist: a.dist, pan: a.pan }, L, { time: clock, dpr: d * .8, ss: 1.5 }); cv.getContext('2d').drawImage(c, 0, 0); }
    busy = false;
  }
  function closeCmp() { ctok++; busy = false; $('cmp').hidden = true; size(); refit(); touch(); }

  // ---- panels
  const MENU = [['left', 'Creatures', 'Library and pasted genomes'], ['breed', 'Breeding', 'Cross two genomes or mutate one'], ['learn', 'Learning', 'Find out what a body can do'], ['battle', 'Battle', 'Let two creatures fight'], ['senses', 'Senses', 'Explore what a creature senses'], ['mother', 'Mother', 'Mechanics of your home base'], ['biomes', 'Biomes', 'Walk through a place of the game'], ['right', 'Rendering', 'Drawing style, line, light and colour']], side = ['left', 'breed', 'learn', 'battle', 'senses', 'mother', 'biomes'], other = { ...Object.fromEntries(side.map(k => [k, side.filter(o => o !== k)])), right: [] };
  const USES = ['breed', 'learn', 'battle', 'senses', 'mother'] /* the creature on the stage */, pane = k => $(k === 'mother' ? 'mum' : k); // #mother holds the dialogs over her map
  function panel(k, on) { if (on) for (const [o] of MENU) if (o !== k && S[o] && (phone.matches || other[k].includes(o))) panel(o, false); if (on && USES.includes(k)) own(); S[k] = on; const box = pane(k); box.hidden = !on; Sheet.reset(box); if (on) Sheet.fit(box); else { Picker.shut(box); if (k === 'breed') Breeding.close(); } $('menu').querySelector(`[data-k=${k}]`).setAttribute('aria-checked', on); if (on && k === 'breed') Breeding.sync(); if (on && k === 'learn') Learning.sync(); if (on && k === 'battle') Battle.open(); if (on && k === 'senses') Prowl.open(); if (k === 'biomes') on ? Trek.open() : Trek.close(); if (k === 'mother') on ? Mother.greet() : Mother.halt(); touch(); }
  function menu(on) { $('menu').hidden = !on; $('b-menu').setAttribute('aria-expanded', on); }
  function buildMenu() {
    for (const [k, name, note] of MENU) { const b = el('button', {}, el('strong', { textContent: name }), el('span', { textContent: note })); b.dataset.k = k; b.setAttribute('role', 'menuitemcheckbox'); b.setAttribute('aria-checked', 'false'); b.tabIndex = -1; b.onclick = () => { menu(false); $('b-menu').focus(); panel(k, !S[k]); }; $('menu').append(b); }
    const items = [...$('menu').children]; $('b-menu').onclick = () => { menu($('menu').hidden); if (!$('menu').hidden) items[0].focus(); };
    $('menu').onkeydown = e => { const i = items.indexOf(document.activeElement), n = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key]; if (n !== undefined) { e.preventDefault(); items[(n + items.length) % items.length].focus(); } else if (e.key === 'Tab') menu(false); };
    document.addEventListener('pointerdown', e => { if (!$('menu').hidden && !e.target.closest('#menu,#b-menu')) menu(false); });
  }
  function describe(text) { const G = Genome.parse(text), d = Genome.develop(G, {}); return { name: String(G.name || 'Unnamed').replace(/[-_]+/g, ' ').replace(/^./, c => c.toUpperCase()), blurb: `${d.els.length} segments, ${d.panels.length} membranes, ${d.orgs.length} organs.`, text, float: d.chains.some(c => c.host && c.side !== 'mid') ? 0 : 1, notes: d.notes, size: d.els.length }; }
  function tab(which) { for (const k of ['lib', 'paste']) { const on = k === which; $('tab-' + k).setAttribute('aria-selected', on); $('tab-' + k).tabIndex = on ? 0 : -1; $('pane-' + k).hidden = !on; } }
  function growText(watch) {
    const text = $('text').value; if (!text.trim()) { msg('Paste a genome first. It starts with a line such as: genome my-creature lang 3', true); return; }
    try {
      const { notes, size, ...r } = describe(text), hit = [...DATA, ...Breeding.list].find(x => x.text.trim() === text.trim()); S.custom = { ...r, id: 'custom' };
      show(hit ? hit.id : 'custom', true, watch === true); msg(['Grown: ' + size + ' segments.', ...notes].join(' '));
    } catch (e) { msg(e.message, true); }
  }
  function wire() {
    for (const [k] of MENU) Sheet.attach(pane(k), [...pane(k).querySelectorAll('.head,.picker>.sub,.picker>.tabs')], { when: () => phone.matches, top: () => $('top').getBoundingClientRect().bottom + 8 }); new ResizeObserver(Sheet.resized).observe($('app'));
    document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => { panel(b.dataset.close, false); $('b-menu').focus(); }; });
    $('b-prev').onclick = () => step(-1); $('b-next').onclick = () => step(1); $('b-cmp').onclick = compare; $('b-dna').onclick = () => { if (cur && fit) showDna(!S.dna); }; $('cmp-x').onclick = () => { closeCmp(); $('b-cmp').focus(); };
    $('tab-lib').onclick = () => tab('lib'); $('tab-paste').onclick = () => tab('paste'); $('tab-lib').parentNode.onkeydown = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const k = $('pane-lib').hidden ? 'lib' : 'paste'; tab(k); $('tab-' + k).focus(); } };
    $('find').oninput = buildList; $('grow').onclick = () => growText(true); $('clear').onclick = () => { $('text').value = ''; msg(''); $('text').focus(); }; $('text').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) growText(true); };
    $('text').addEventListener('paste', () => setTimeout(growText, 0));
    $('copy-genome').onclick = e => copy($('text').value, e.currentTarget, () => { $('text').select(); msg('Copying is blocked here. The text is selected, so you can copy it yourself.'); });
    $('reset').onclick = () => setLook(S.look); $('copy-look').onclick = e => { const j = JSON.stringify({ style: look().name, changes: S.over }, null, 1); copy(j, e.currentTarget, () => { const t = $('look-json'); t.hidden = false; t.value = j; t.select(); }); };
    Change.listen($('app')); $('app').addEventListener('click', e => { const box = film() ? dna.seen > 1.2 && e.target !== $('fm-next') && $('fm-row') : e.target.closest('#born-sum'); if (box && Change.tap(box, e)) return; /* an icon says what it is, and the picture stays */ next(); }); addEventListener('keydown', e => { if (film()) { if (dna.seen && /^(Escape|Enter| )$/.test(e.key)) { e.preventDefault(); next(); } return; } if (e.key === 'Escape' && !(guest && !guest.name) && !document.querySelector('dialog[open]')) { if (!$('menu').hidden) { menu(false); $('b-menu').focus(); } else if (!$('cmp').hidden) closeCmp(); else if (!$('fam-full').hidden) Breeding.full(false); else if (S.breed && Breeding.back()); else if (phone.matches) MENU.forEach(m => panel(m[0], false)); } });
    addEventListener('hashchange', () => { const id = location.hash.slice(1); if (!guest && !film() && id !== S.id && DATA.some(d => d.id === id)) show(id); });
    calm.addEventListener('change', () => { still = calm.matches; touch(); syncLook(); }); new ResizeObserver(() => { if ($('cmp').hidden) { size(); touch(); } }).observe($('stage')); input();
  }

  // ---- only what was bred or pasted is stored (breeding.js). Otherwise a refresh starts over. This state is only handed across when the page itself is updated while open
  const state = () => ({ id: S.id, look: S.look, over: S.over, custom: S.custom, quality: S.quality, left: S.left, breed: S.breed, learn: S.learn, battle: S.battle, senses: S.senses, mother: S.mother, right: S.right, cam: { ...cam } });
  async function start(kept) {
    const s = kept && kept.id ? kept : null; try { localStorage.removeItem('genome-viewer-1'); } catch { } // left by earlier versions
    const nav = performance.getEntriesByType('navigation')[0]; if (!s && nav && nav.type === 'reload') history.replaceState(null, '', location.pathname + location.search); // a link opens its creature, a refresh does not
    for (const e of document.querySelectorAll('input,textarea,select')) e.autocomplete = 'off'; $('text').value = '';
    if (s) { for (const k of ['id', 'look', 'custom', 'quality']) if (s[k]) S[k] = s[k]; if (s.over && typeof s.over === 'object') S.over = Object.fromEntries(Object.entries(s.over).filter(([k, v]) => k in Looks.base && typeof v === 'number')); S.look = look().id; }
    try { const r = await fetch(fresh('genomes.json')); if (!r.ok) throw 0; DATA = await r.json(); } catch { say('The creature library did not load. Reload the page to try again.'); return; }
    const h = location.hash.slice(1); if (h && DATA.some(d => d.id === h)) S.id = h; buildMenu();
    Picker.init({ thumb, fill, all: () => [...DATA, ...Breeding.list], adopt });
    Breeding.init({ library: id => DATA.find(d => d.id === id), all: () => DATA, current: () => S.id, show, snap, thumb, plain, touch, wait, birth, refresh: buildList, calm: () => still }, s && s.kin);
    if (!find(S.id)) S.id = 'c-reedwalker'; const roomy = !phone.matches, before = ['breed', 'learn', 'battle', 'senses', 'mother', 'right'].filter(k => s && s[k] && roomy); if (before.some(k => USES.includes(k))) own();
    Learning.init({ current: () => cur, show, fresh, play, stop, copy, pause: on => { if (act) { act.paused = on; touch(); } }, paused: () => !!(act && act.paused), calm: () => still });
    Battle.init({ current: () => S.id, find: id => find(id), plain, enter, leave, layer, draw: drawCast, touch, wait, calm: () => still, base: () => ({ ...vals(), ground: val('ground') || .8, pebbles: val('pebbles') }), get cam() { return cam; }, get renderer() { return R; } });
    Prowl.init({ get pinched() { return pts.size > 1; }, record: () => cur, show, find: id => find(id), plain, enter, leave: () => leave('senses'), layer, draw: drawCast, veil, touch, wait, fresh, calm: () => still, dots: () => ratio() * Math.min(1, fineness(-1)), base: () => ({ ...vals(), ground: val('ground') || .8 }), get cam() { return cam; }, get renderer() { return R; } });
    Trek.init({ get pinched() { return pts.size > 1; }, find: id => find(id), snap, plain, enter, leave: () => leave('biomes'), layer, draw: drawCast, veil, touch, wait, fresh, calm: () => still, dots: () => ratio() * Math.min(1, fineness(-1)), base: () => ({ ...vals(), ground: val('ground') || .8 }), get cam() { return cam; }, get renderer() { return R; } });
    Status.init({ veil, enter, calm: () => still, get cam() { return cam; }, get renderer() { return R; } });
    Mother.init({ get pinched() { return pts.size > 1; }, dots: () => ratio() * Math.min(1, fineness(-1)), find: id => find(id), fill, thumb, plain, snap, fresh, birth, cut: () => { if (film()) cut(); }, enter, host, room, leave: () => leave('mother'), layer, draw: drawCast, veil, wait, calm: () => still, ready: () => !!(R && R.body && fit && !$('stage').hasAttribute('aria-busy')), base: () => ({ ...vals(), ground: val('ground') || .8, pebbles: val('pebbles') }), get cam() { return cam; }, get renderer() { return R; } }, s && s.mom); Breeding.tidy();
    buildSettings(); buildChips(); buildList(); wire(); if (s ? s.left && roomy : innerWidth > 1180) panel('left', true); for (const k of before) panel(k, true); syncLook(true);
    say('Preparing the shaders'); await wait(); const boot = async () => { const n = new Renderer($('view')); await n.ready((k, t) => say(`Preparing the shaders, ${k} of ${t}`)); R = n; };
    try { await boot(); } catch (e) { say(e.message.slice(0, 300)); return; }
    $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); if (film() && !dna.seen) dna.end(); say('The graphics driver paused. Restoring'); }); $('view').addEventListener('webglcontextrestored', async () => { try { await boot(); grow(); if (guest) guest.restore(); say(''); } catch (e) { say(e.message.slice(0, 300)); } });
    size(); const back = kept && kept.cam && kept.id === S.id ? kept.cam : null; await show(S.id); if (back) { Object.assign(cam, back); touch(); } if (kept && typeof kept.draft === 'string' && kept.draft) $('text').value = kept.draft; requestAnimationFrame(frame); redraw();
  }
  window.viewer = { S, show, setLook, state, snap, get cam() { return cam; }, get ready() { return !!(R && R.body && $('load').hidden && !$('stage').hasAttribute('aria-busy') && !film()); }, get dna() { return dna; }, birth, get q() { return auto; }, touch, play, stop, get act() { return act; }, get bud() { return bud; } };
  const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ ...state(), kin: Breeding.state(), mom: Mother.state(), draft: $('text').value }));
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data || {});
})();
