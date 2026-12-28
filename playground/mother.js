// Mother on the stage, and her dialogs: the library of genomes and breeding new ones, growing a body from one of them, bringing her prey, and changing what all of this costs.
// The rules are in womb.js and her body in bloom.js. She stands on her own map, which is that of the Senses item with her in its middle (prowl.js, roam.js), or in a biome (trek.js). The player leads her creature as on every map (walk.js). Her dialogs, both status pages, her body and how she grows and absorbs a creature are the same in both. Bodies are drawn by the renderer, the glow and the grains of biomass on the flat layer over the picture.
const Mother = (() => {
  const { $, el, TAU, clamp, lerp, soft, near: wrap, num, metre, kilo, whole, list: all, fine, teller, bar, tabs, sure } = Kit;
  const LEFT = 5 /* bodies that lie on the map at most: with one more, the oldest sinks into the ground */, KEY = 'genome-viewer-mother', FIRST = Biome.FOREST; // FIRST: the biome whose creatures she knows
  const blank = () => ({ level: 'moderate', left: [] /* the creatures that were abandoned, as { id, at: [x, y, turn] }: their bodies still lie there */, tab: 'lib', seen: '' /* what the player has done already, and needs no words for */ });
  let app, W = null /* her store and what she grows, see womb.js */, P = blank() /* what else is stored with it */, Q = {} /* the genomes that are chosen: base, donor, grow, prey, and born, the last offspring */, X = null /* the scene on the stage */, turn = 0, busy = false;

  // ---- the place she stands in. OWN is her own map, and a biome brings another one (dwell). What differs between them is in here:
  // free(r): whether a body costs nothing. again: { redo, spares }, how many percent of the embryos with nothing useful are bred again, and a colour that is useful there (litter.js). reach: how far her roots reach. bodies(r), being(r, f): the body of a creature and itself on the map
  // learned(a, r): it knows how to move. r: what it has learned (learning.js), or its own record if it is one of the biome and always knew, or null if it can't. door(c): where a new one grows up, if that is not beside her
  // out(a, taken): a creature is out on the map now, or nobody is, because Mother has taken the last one in or for another reason. menu(a): the names of what it eats there. state(a): more for its status page. page(a): its body there
  // shown(a, dt): how clearly the player sees a body that lies there. asleep: she is not there yet. Her scene and her library are, and she is planted later (wake)
  const OWN = {
    free: () => false, again: {}, get reach() { return REACH; }, bodies: r => map().bodies(r, app.base()), being(r, f) { const d = Roam.drawn(f.length), size = Math.min(FIRST.most, FIRST.scale * d); return Roam.being({ id: r.id, name: r.name, mass: f.mass, length: f.length, size, quick: size / d /* as in the biome, so everyone is as large beside her as there */, moves: [], odds: .12, zap: false }, Math.random); },
    learned(a, r) { a.c.mind = () => !!a.pile; /* it stays where it eats */ const eats = m => Roam.table(m, a.body, a.k, a.c.size); if (r === a.r) { a.c.moves = r.moves; a.eats = eats(r.eat); return; } if (r) { a.c.moves = Roam.gaits(r); a.c.fly = Roam.wings(r); a.c.quiet = Roam.quiet(r); } a.eats = eats(r && r.moves.find(m => m.kind === 'eat')); },
    out(a) { X.w.wild = a ? [a.c] : []; X.order = {}; if (!a) return; a.c.lead = true; Roam.pack(a.c, a.f.belly, W.grown.belly); }, menu: () => Food.KEYS.map(k => Food.SORTS[k].name), state: () => ({}), page: a => a.set,
    shown: () => 1
  };
  let at = OWN; const price = r => Womb.price(Womb.read(r.text), W.rules), costs = r => at.free(r) ? 'Free' : `Costs ${whole(price(r).total)}`; // price: what it would cost, also where it is free

  // ---- her library, and the family tree of what is bred here. Both are her own: they begin with the creatures of the first biome when the map opens, or in that biome with its free creature alone, are never stored, and are gone when the map closes. The library of the playground is of no use here
  let kin = null /* her family (breeding.js), while the map is open */, wild = [] /* the creatures it begins with, the free one first */, bodies = [] /* the genomes of whoever is on the map, which are stored with it */; const gene = id => kin ? kin.any(id) : bodies.find(r => r.id === id), shelf = () => [...wild, ...kin.shelf], fill = (box, find, now, pick, note) => app.fill(box, find, now, pick, note, shelf());
  const present = () => [...new Set([W.child, W.grown, ...P.left].filter(Boolean).map(b => b.id))], bare = ({ img, of, moves, eat, guard, saved, ...r }) => r;
  const native = (r, of = r.of) => ({ ...r, view: [-.5, .3], img: app.fresh(`${of}-${r.id}.jpg`) }); // a creature of a biome, as the lists show it. of: the biome it comes from
  function stock(L, bred = []) { // bred: creatures of the player's own, from another place. Each has the ids of its parents, and gets one of its own here
    wild = L; kin = Breeding.family(id => wild.find(r => r.id === id)); const id = wild[0].id, now = new Map(); for (const k of bred) { const was = k.id; Object.assign(k, { base: now.get(k.base) || k.base, donor: now.get(k.donor) || k.donor, saved: true }); kin.join(k); kin.weigh(k); now.set(was, k.id); }
    Q = { base: id, donor: null, grow: id, prey: wild[1 % wild.length].id, born: null };
  }
  function begin(folk) {
    stock(Object.values(folk).map(r => native(r)));
    kin.B.loose = bodies.filter(r => !wild.some(w => w.id === r.id)); kin.B.count = Math.max(0, ...bodies.map(r => /^b\d+$/.test(r.id) ? +r.id.slice(1) : 0)); // whoever is still on the map keeps its genome, but it is not in the library
  }

  // ---- kept in the browser, so that a refresh does not lose it: her store, the rules, and who is on the map
  let timer = 0; const state = () => { if (at !== OWN) return { ...OWN.W, P: OWN.P, bodies }; const c = X && X.one && X.one.c; if (c && W.grown) W.grown.at = [c.x, c.y, c.dir]; if (kin) bodies = present().map(gene).filter(Boolean).map(bare); return { ...W, P, bodies }; }, save = () => { clearTimeout(timer); timer = setTimeout(write, 200); } /* only for her own map. Nothing is kept of a biome */, write = () => { clearTimeout(timer); if (at === OWN) try { localStorage.setItem(KEY, JSON.stringify(state())); } catch { } };
  function load(kept) {
    let s = kept; if (!s) try { s = JSON.parse(localStorage.getItem(KEY)); } catch { }
    W = Womb.start(s); if (s && s.P) for (const k in P) if (typeof s.P[k] === typeof P[k]) P[k] = s.P[k]; if (!Breeding.LEVEL[P.level]) P.level = 'moderate'; if (!TABS.includes(P.tab)) P.tab = 'lib'; P.left = Array.isArray(P.left) ? P.left.filter(q => q && Array.isArray(q.at) && q.at.length === 3 && q.at.every(Number.isFinite)).slice(-LEFT) : [];
    const L = s && Array.isArray(s.bodies) ? s.bodies.filter(r => r && ['id', 'name', 'text'].every(k => typeof r[k] === 'string')) : null; bodies = L || present().map(id => app.find(id)).filter(Boolean).map(bare); if (!L && bodies.length) write(); // stored when all of them came from the library of the playground
  }

  // ---- the dialogs, one at a time. What Mother herself can do is on her status page: genome and grow open over that. The buttons on the map are for what only this map has: prey and rules
  const TABS = ['lib', 'breed', 'kin'] /* of the dialog Genome: the library, breeding, the family tree */, PARTS = { genome: 'Genome', grow: 'Grow', prey: 'Prey', rules: 'Rules' }, phone = matchMedia('(max-width:820px)'), ACTS = [['genome', 'Genome', '<path d="M6 2c0 4.5 8 5 8 8s-8 3.5-8 8M14 2c0 4.5-8 5-8 8s8 3.5 8 8M7.2 4.8h5.6M7.2 15.2h5.6"/>'], ['grow', 'Grow', /* an embryo in its egg */ '<path stroke-width="1.4" d="M10 1.3c4.2 0 7.7 4.7 7.7 9.5s-3.2 8-7.7 8-7.7-3.2-7.7-8S5.8 1.3 10 1.3z"/><path transform="translate(3.5 4.3) scale(.64)" fill="currentColor" fill-rule="evenodd" stroke="none" d="M12.2 1.8c3 0 5.2 2.2 5.2 4.9 0 2.6-2 4.5-4.6 4.5-1 0-1.9-.2-2.7-.6-1.3-.3-2.3.5-2.3 1.8 0 1.9 1.5 3.2 3.5 3.2 1.7 0 2.9-1 3.2-2.5.2-.9 1.5-.8 1.5.2 0 3-2.5 5-5.6 5-4.5 0-7.6-3.3-7.6-7.6 0-5.2 4.1-8.9 9.4-8.9zM11.9 6.5a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0z"/>']].map(([k, t, d]) => { const b = el('button', { innerHTML: `<svg viewBox="0 0 20 20" aria-hidden="true">${d}</svg>` }, el('span', { textContent: t })); b.dataset.k = k; b.setAttribute('aria-controls', 'mother'); return b; }), tools = () => [...ACTS, ...$('pw-tools').children], tool = k => tools().find(b => b.dataset.k === k); let part = null, page = 'ma-main', from = null; // page: the dialog itself, one genome of the library (mg) or a list to choose from (mp). from: where to go back to
  function turnTo(p) { page = p; for (const id of ['ma-main', 'mg', 'mp']) $(id).hidden = id !== p; $('ma-tabs').hidden = part !== 'genome' || p !== 'ma-main'; }
  function show(k) {
    const was = part; part = k; calm(); tell(''); turnTo('ma-main'); $('mother').hidden = !k; for (const b of tools()) b.setAttribute('aria-expanded', b.dataset.k === k); $('ms').setAttribute('aria-modal', !k); Sheet.reset($('mother')); if (!k) { if (was) (X ? tool(was) : $('view')).focus({ preventScroll: true }); return; }
    $('ma-t').textContent = PARTS[k]; for (const d of $('ma-main').querySelectorAll('[data-part]')) d.hidden = d.dataset.part !== k; if (k === 'genome') $('ma-find').value = ''; sync(); $('ma-main').scrollTop = 0; $('ma-x').focus({ preventScroll: true });
  }
  function tab(k) { P.tab = k; tell(''); save(); sync(); $('ma-main').scrollTop = 0; }
  const young = () => W.child || X && X.kid && { id: X.kid.r.id, price: 1, paid: 1, done: true }; // what grows, also while it is paid for and still has to be seen growing up
  function back() { const f = from; from = null; turnTo('ma-main'); sync(); const e = f && (f.id ? $(f.id) : document.querySelector(`#ma-main [data-id="${f.dataset.id}"]`)); if (e) e.focus({ preventScroll: true }); if (e && page === 'ma-main') e.scrollIntoView({ block: 'nearest' }); }

  const tell = teller('#ma-main .told'), note = t => { if (X) Walk.say(t); }; // tell: in the dialog. note: over the map, for a while
  const act = (t, f, off) => el('button', { textContent: t, onclick: f, disabled: !!off || busy });
  function sync() {
    if (!kin) return; if (!gene(Q.base)) Q.base = wild[0].id; for (const k of ['donor', 'born']) if (!gene(Q[k])) Q[k] = null; for (const k of ['grow', 'prey']) if (!gene(Q[k])) Q[k] = Q.base;
    const b = W.child || W.grown; if (b && !gene(b.id)) { W.child = W.grown = null; if (X) { const a = X.kid || X.one; X.kid = null; melt(a); } } // if its genome was dropped from the family, the creature is gone too
    ({ genome, grow: growing, prey, rules })[part]?.(); if (part) Sheet.fit($('mother'));
  }
  function genome() {
    turnTab(P.tab); if (P.tab === 'lib') return fill($('ma-all'), $('ma-find'), Q.born, detail); if (P.tab === 'kin') return kin.tree($('ma-tree'), 92, 112, 104, Q.born || Q.base, detail);
    const k = gene(Q.born); Breeding.parents(['ma-base', 'ma-donor', 'ma-vars', 'ma-go'], gene(Q.base), gene(Q.donor), P.level, k => { P.level = k; save(); sync(); }); $('ma-go').disabled = busy; $('ma-born').hidden = !k; $('ma-born').replaceChildren(...(k ? [el('h3', { textContent: k.name }), ...card(k, true)] : []));
  }
  // one genome: what it looks like, what is new in it, what growing it would cost, and what can be done with it
  function card(r, bred) { // bred: under Breed, not on its own page. Nothing is grown from the dialog Genome
    const f = Womb.read(r.text), i = el('i', { className: 'th' }), sum = r.sum && r.sum.v === Change.V && r.sum.icons.length ? [Change.box(el('div', { className: 'ma-sum' }), r.sum)] : []; i.style.cssText = app.thumb(r);
    const as = (k, t) => act(t, () => { Q[k] = r.id; P.tab = 'breed'; save(); turnTo('ma-main'); sync(); $('ma-main').scrollTop = 0; $('ma-' + k).focus({ preventScroll: true }); }, Q[k] === r.id);
    const keep = act(r.saved ? 'Unsave' : 'Save', () => { kin.shelve(r.id, !r.saved); if (bred) sync(); else $('mg-in').replaceChildren(...card(r)); $(bred ? 'ma-born' : 'mg-in').querySelector('[data-k=shelve]').focus({ preventScroll: true }); }); keep.dataset.k = 'shelve'; // the library shows what was bred only once it is saved
    return [el('div', { className: 'ma-face' }, i, el('p', { textContent: `${metre(f.length)} long, ${kilo(f.mass)}. ${costs(r)} to grow.` })), ...sum, ...(r.blurb ? [el('p', { textContent: [r.blurb, kin.gone(r)].filter(Boolean).join(' ') })] : []), el('div', { className: 'btns' }, as('base', 'Use as base'), as('donor', 'Use as donor'), ...(r.gen ? [keep] : []), ...(isKid(r.id) ? [act('Drop', () => forget(r.id))] : []))];
  }
  const isKid = id => kin.B.kids.some(k => k.id === id);
  function forget(id) { // drops one of the family, with all its offspring, as in the Breeding panel. Whoever is growing or out on the map goes with its genome
    const b = W.child || W.grown, also = out => b && out.has(b.id) ? `The one ${W.child ? 'that Mother is growing' : 'on the map'} will be gone too, and gives nothing back.` : '';
    kin.drop(id, (up, said) => {
      Q.base = up(Q.base); Q.grow = up(Q.grow); Q.born = isKid(up(Q.born)) ? up(Q.born) : null; const next = up(id); save();
      if (page === 'mg') { back(); ($('ma-' + P.tab).querySelector(`[data-id="${next}"]`) || $('mt-' + P.tab)).focus({ preventScroll: true }); } else { sync(); $('ma-go').focus({ preventScroll: true }); } if (Status.on) Status.list(hers()); tell(said);
    }, also);
  }
  function detail(id) { const r = gene(id), a = document.activeElement; if (!r) return; if (page === 'ma-main') from = a && a.closest('#ma-main [data-id]') || $('ma-x'); $('mg-t').textContent = r.name; $('mg-in').replaceChildren(...card(r)); turnTo('mg'); $('mg-in').scrollTop = 0; Sheet.fit($('mother')); $('mg-back').focus({ preventScroll: true }); }
  // food by its kinds: a bar in four parts, as long as they are of most, and what each of them is
  const { blend } = Status, kinds = L => el('ul', { className: 'kinds' }, ...Womb.split(Math.round(Womb.sum(L)), L).map((v, i) => { const p = el('i'), k = Womb.KINDS[i]; p.dataset.k = k; return el('li', {}, p, k[0].toUpperCase() + k.slice(1) + ' ', el('b', { textContent: whole(v) })); }));
  function growing() {
    const c = young(), r = gene(c ? c.id : Q.grow), f = Womb.read(r.text); $('ma-plan').hidden = !!c; $('ma-child').hidden = !c;
    if (c) { Picker.face($('ma-face'), r); $('ma-face').querySelector('p').textContent = `Growing to ${metre(f.length)} and ${kilo(f.mass)}.`; progress(c); }
    else { const q = price(r), free = at.free(r), g = W.grown, have = funds(), more = free ? [] : q.needs.map((v, i) => [Math.ceil(v - have[i] - 1e-6), Womb.KINDS[i]]).filter(m => m[0] > 0), name = g && gene(g.id).name; $('ma-first').textContent = !g ? '' : atHome() ? `She absorbs your ${name} first${worth() ? `, which gives back ${worth()}` : ''}.` : `Your ${name} is out of her reach. It will be abandoned, and nothing comes back.`; $('ma-first').classList.toggle('bad', !!g && !atHome()); Picker.face($('ma-grow'), r); $('ma-body').textContent = `Will grow to ${metre(f.length)} and ${kilo(f.mass)}.`; $('ma-cost').replaceChildren(...(free ? [] : [blend(q.needs), kinds(q.needs)])); $('ma-short').textContent = !more.length ? '' : q.total > W.rules.room ? 'Her store is too small for a body like this.' : `She cannot grow it yet. She needs ${all(more.map(([n, k]) => `${whole(n)} more ${k}`))}.`; $('ma-start').textContent = `Grow it for ${free ? 'free' : whole(q.total)}`; $('ma-start').disabled = busy || more.length > 0; }
  }
  function progress(c) { if (part !== 'grow') return; const paid = c.done ? W.grown : null, free = c.free || paid && !paid.paid; if (paid && !free) c = { ...c, price: paid.paid, paid: paid.paid }; bar('ma-fill', c.paid / c.price); $('ma-note').textContent = free ? 'It costs her nothing.' : `${whole(c.paid)} of ${whole(c.price)} used.`; $('ma-back').textContent = free ? 'Reabsorb' : `Reabsorb for ${whole(Womb.refund(c.paid, W.rules))}`; }
  function prey() { const r = gene(Q.prey); Picker.face($('ma-prey'), r); $('ma-worth').textContent = `${kilo(Womb.read(r.text).mass)}. Growing one would cost ${whole(price(r).total)}.`; { const L = Womb.gives(Womb.read(r.text), W.rules); $('ma-gives').replaceChildren(blend(L), kinds(L)); } $('ma-feed').textContent = `Bring it to her for ${whole(Womb.prey(Womb.read(r.text), W.rules))}`; $('ma-feed').disabled = busy; }
  const says = (k, v) => k === 'power' ? num(Math.pow(16, v)) + ' times as much' : whole(v) + Womb.RULES[k][5];
  function rules() {
    const box = $('ma-rules'); if (!box.children.length) for (const k of Womb.KEYS) { const [name, a, b, st] = Womb.RULES[k], id = 'mr-' + k, r = el('input', { type: 'range', id, min: a, max: b, step: st }), row = el('div', { className: 'row' }, el('label', { htmlFor: id, textContent: name }), el('output'), r); row.dataset.k = k; r.oninput = () => { Womb.change(W, k, +r.value); save(); sync(); }; box.append(row); }
    for (const row of box.children) { const k = row.dataset.k, r = row.querySelector('input'); if (+r.value !== W.rules[k]) r.value = W.rules[k]; row.querySelector('output').textContent = says(k, W.rules[k]); r.setAttribute('aria-valuetext', says(k, W.rules[k])); }
    const p = Womb.plain(); $('ma-plain').disabled = Womb.KEYS.every(k => p[k] === W.rules[k]); $('ma-eg').replaceChildren(...wild.map(r => el('li', {}, el('span', { textContent: r.name }, el('small', { textContent: ' ' + kilo(Womb.read(r.text).mass) })), el('b', { textContent: whole(price(r).total) }))));
  }

  // ---- choosing a creature for one of the buttons that show one
  const WHICH = { base: 'Choose the base', donor: 'Choose the donor', grow: 'Choose a template', prey: 'Choose the prey' }; let menu;
  function pick(k) {
    turnTo('mp'); menu.open({ on: $('ma-' + k), title: WHICH[k], r: gene(Q[k]), none: k === 'donor' && Q.donor ? 'No donor' : '', note: k === 'grow' ? costs : k === 'prey' ? r => { const L = Womb.gives(Womb.read(r.text), W.rules); return [`Gives ${whole(Womb.sum(L))}`, blend(L)]; } : null, left() { turnTo('ma-main'); sync(); }, done(id) { Q[k] = id; tell(''); save(); sync(); } }); Sheet.fit($('mother'));
  }

  // ---- what the player does
  const lost = g => g.lost >= .5 ? ` ${whole(g.lost)} did not fit in her store.` : '', settle = () => { save(); sync(); };
  async function breed() { // a new genome for the library. It costs nothing but the film of how it came about, which has the stage to itself and plays to its end
    if (busy) return; busy = true; tell('Growing an embryo'); sync(); const x = X; await app.wait(); if (X !== x) { busy = false; return; } /* she was left meanwhile, and nothing is mixed up with the next place */
    try {
      const k = await Breeding.mate(kin, gene(Q.base), gene(Q.donor), P.level, k => { Q.born = Q.grow = k.id; }, () => X === x, at.again); if (k && X) { app.cut(); X.flash = 1; } busy = false; tell(''); settle(); if (part === 'genome' && page === 'ma-main') Breeding.see('ma-main', 'ma-go', 'ma-born');
    } catch (e) { busy = false; tell(e.message, true); sync(); }
  }
  async function grow() { // a body from the chosen template. The dialog and the page make room for the map, where it can be seen growing
    const r = gene(Q.grow); if (busy || !r || young()) return; const { needs } = price(r), short = () => !at.free(r) && Womb.lacks(funds(), needs).length > 0; if (short()) return; busy = true; toMap(); const x = X; await app.wait(); busy = false; if (X !== x) return; if (short()) return settle(); if (W.grown) end(); raise(r.id);
  }
  function raise(id) { // one of these begins to grow in her
    const r = gene(id); if (Womb.grow(W, id, price(r).needs, at.free(r))) { if (X) { try { sprout(r, 0); X.flash = .6; } catch { X.kid = null; } school(); } } settle();
  }
  // a life ends. Within the reach of her roots Mother absorbs her creature, and gets back a part of what went into it. Anywhere else it can only be abandoned: its body stays there, and nothing comes back
  const atHome = () => !X || !X.one || Math.hypot(X.one.c.x - X.o[0], X.one.c.y - X.o[1]) < at.reach, funds = () => atHome() ? Womb.after(W) : W.store, worth = () => { const n = Womb.yields(W); return n < .05 ? '' : n < .5 ? 'less than 1' : whole(n); }; // funds: what there is for the next body. worth: what her creature gives back now, or nothing
  function end() {
    const { name } = gene(W.grown.id), a = X && X.one; if (atHome()) { const g = Womb.absorb(W); drop(a, () => { note(g.gained < .5 ? `Mother absorbed ${name}.` : `Mother absorbed ${name} and got ${whole(g.gained)} back.${lost(g)}`); X.flash = .5; }); } else { Womb.abandon(W); drop(a); note(`${name} was abandoned.`); } settle();
  }
  const toMap = () => { if (part) show(null); Status.shut(); };
  function parting() { // the button on the page of her creature
    const b = act('', () => { toMap(); end(); }), [t, more] = atHome() ? ['Absorb', worth() ? `Gives back ${worth()} biomass` : 'Gives nothing back'] : ['Abandon', 'Its body stays here']; b.append(el('span', { textContent: t }), el('small', { textContent: more })); return b;
  }
  function undo() { // takes back the one that still grows
    const c = young(), a = X && X.kid, g = c && Womb.absorb(W); if (!g) return; toMap(); if (a) { X.kid = null; melt(a, true); } note(g.gained < .5 ? `She took ${gene(c.id).name} back.` : `She took ${whole(g.gained)} back from ${gene(c.id).name}.${lost(g)}`); settle();
  }
  async function feed() {
    if (busy) return; const r = gene(Q.prey), f = Womb.read(r.text), eat = () => { const g = Womb.feed(W, f); note(`${r.name} gave her ${whole(g.gained)}.${lost(g)}`); settle(); }; show(null); if (!X || app.calm()) return eat();
    busy = true; sync(); await app.wait(); if (X) try { swallow(); const a = actor(r); [a.c.x, a.c.y] = spot(FEAST, a.c); lay(a, .22 * a.f.length); a.eat = eat; X.prey = a; } catch { eat(); } else eat(); busy = false; sync();
  }
  function swallow() { const a = X && X.prey; if (a && a.eat) { a.eat(); a.eat = null; } if (a) { X.prey = null; free(a); } } // the one before has to make room at once
  let calm = () => { }, turnTab = () => { }; function over() { const r = W.rules; W = Womb.start({ rules: r }); if (X) { if (X.task) X.task.stop(); X.task = null; for (const a of [X.kid, X.prey, X.one, ...X.fallen]) free(a); X.kid = X.prey = null; X.fallen = []; out(null); } P.left = []; note('She starts again. The genomes stay in your library.'); settle(); }

  // ---- the stage. X.o is where she stands on it, X.turn the way she is turned. Her own is the map of the Senses item (prowl.js, roam.js) with her in its middle, and the one creature she has grown, which the player leads
  const BIG = 2.5 /* how large her body is on the map */, HOME = 1.8 /* the part of it that nobody walks through, to each side */, BED = 3 /* the loose earth around her */, BEAN = 3 / 24 /* the stage of growth (body.js) up to which a body is a smooth bean */, HATCH = .35 /* the part of the growing that happens in her chamber */, REACH = 8.5 /* as far as her roots reach. They are those of a biome (threads in flora.js), and where they end is seen, so nothing else marks it */, N = 24, map = () => Prowl.map, TURN = -1.02 + Math.PI / 2, FRONT = TURN + Math.PI; // she is turned towards the camera. FRONT: the way her chamber opens
  const style = L => [L.blend, L.flow, L.pose, L.xray > .01].join(), about = (way, d) => [Math.cos(way) * d, Math.sin(way) * d];
  const scene = (o, turn, m) => ({ o, turn, mum: m, asleep: false, risen: 1 /* how far she has grown out of the earth */, one: null, kid: null, fallen: [] /* the bodies of her creatures */, going: [], motes: [], dust: [], gift: 0, flash: 0, light: 'food' /* what lights her up, see LIGHT */, heat: .3, time: 0, mood: moods() }), apart = (x, c) => [c.x - x.o[0], c.y - x.o[1]]; // apart: where something is, as seen from her
  const spot = (way, c) => about(way, HOME / Math.max(Math.abs(Math.cos(way)), Math.abs(Math.sin(way))) + .5 * c.size + .8), DOOR = FRONT - .55, FEAST = FRONT + .95; // places right beside her: where a bean comes to rest and grows up, and where prey comes down
  function actor(r) {
    const f = Womb.read(r.text), c = at.being(r, f), set = at.bodies(r); set.get(0); const a = Object.assign(map().actor(c, set, 0), { r, f, T: 1, out: 1, shut: 0, gone: -1, way: null, knows: false }); dress(a); return a;
  }
  function dress(a) { const b = a.body = a.set.get(0); a.rig = b.rig; a.loose = Player.loose(b.rig); a.using = null; a.pass = 0; a.way = a.rise = null; a.c.tall = (Math.max(...b.hull.map(p => p[2])) - b.ground) * a.k; }
  function ways(a) { // the middle and the radius of the body at every stage of its growth. husk: the bean as seen along its length
    if (a.way) return a.way; let L = []; for (let i = 0; i <= N; i++) { a.rig.pose(0, 0, null, { T: i / N }); const Q = a.rig.points(), c = [0, 1, 2].map(j => { let lo = 1e9, hi = -1e9; for (const p of Q) { if (p[j] < lo) lo = p[j]; if (p[j] > hi) hi = p[j]; } return (lo + hi) / 2; }); L.push([...c, Math.max(...Q.map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])))]); if (i === BEAN * N) a.husk = Q.map(p => [p[1] - c[1], p[2] - c[2]]); }
    for (let k = 0; k < 2; k++) L = L.map((w, i) => i && i < N ? w.map((v, j) => (L[i - 1][j] + 2 * v + L[i + 1][j]) / 4) : w); return a.way = L;
  }
  const sole = (a, T) => a.body.ground - Body.at(a.rise ||= Body.rise(a.body), T); // the height in the body that lies on the ground while it grows up, just as under Creatures
  const heading = a => Roam.head(a.c) - Math.PI, side = (a, t) => app.cam.yaw - ((a.r.view || [-.5])[0] + .06) + (app.calm() ? 0 : .16 * Math.sin(t * .5)) /* half towards the viewer */, held = a => a.lump * stage(a, BEAN)[3] / stage(a, a.T)[3] * lerp(.3, 1, Math.sqrt(clamp(a.v / HATCH, 0, 1))) /* how large it is in her chamber */, loaded = a => { const R = app.renderer; if (!a.slots[0]) R.load(a.slots[0] = R.slot(), a.body); return a.slots[0]; }, stage = (a, T) => { const L = ways(a), q = clamp(T, 0, 1) * N, i = Math.min(N - 1, Math.floor(q)), f = q - i; return L[i].map((v, j) => lerp(v, L[i + 1][j], f)); }, free = a => { if (!a) return; for (const s of a.slots) if (s) app.renderer.drop(s); a.slots = []; };
  function mum(L = app.base()) { const { body, rig, chamber, stem, soil, tips } = Bloom.build(L); return { body, rig, heart: [0, 0, 1], n: 12 * rig.count, bones: new Float32Array(3840), slots: [], k: BIG, orb: chamber.id, r: Math.max(...chamber.w) * BIG, tips, high: (Math.max(...body.hull.map(p => p[2])) - soil) * BIG, at: [stem.p[0], stem.p[1], soil] }; }
  // the child: a bean that swells in her chamber. She squeezes it out, it drops at her foot, rolls to a halt and grows up there. v: how far all of that has come, out: its way from her chamber to its place
  function sprout(r, v, x = X) { const a = x.kid = actor(r), w = ways(a), R = x.mum.r; a.v = v; a.T = BEAN; a.out = 0; a.lump = Math.min(.8 * R, Math.max(.35 * R, .8 * w[N][3] * a.k)) / w[BEAN * N][3]; [a.c.x, a.c.y] = at.door ? at.door(a.c) : spot(DOOR, a.c); if (v > HATCH) { a.out = 1; a.turn = place(a, 1).turn; } }
  function place(a, u) { // where the bean is on its way: a throw, a bounce, and a roll that ends on its belly
    const [far, side] = apart(X || E, a.c), e = 1 - (1 - u) ** 1.9, o = (X || E).mum.heart, x = lerp(o[0], a.c.x, e), y = lerp(o[1], a.c.y, e), thick = Math.max(...a.husk.map(p => Math.abs(p[0]))) * a.lump, turns = Math.max(1, Math.round(Math.hypot(far, side) / (TAU * thick))), back = clamp((u - .72) / .28, 0, 1);
    const q = TAU * turns * (1 - e) - .5 * Math.sin(TAU * back) * (1 - back), low = -Math.min(...a.husk.map(p => Math.sin(q) * p[0] + Math.cos(q) * p[1])) * a.lump + .34 * (1 - soft(1.6, 2.9, Math.hypot(x - a.c.x + far, y - a.c.y + side))) /* down over her roots */, f = u / .26, hop = (from, len, h) => { const t = (u - from) / len; return t > 0 && t < 1 ? 4 * t * (1 - t) * h : 0; };
    return { p: [x, y, f < 1 ? lerp(o[2], low, f * f) + 2.2 * f * (1 - f) * (X || E).mum.r : low + hop(.26, .16, .3) + hop(.42, .1, .08)], q, turn: Math.atan2(side, far) - Math.PI / 2 };
  }
  // moves a body from its own space onto the map: rolled by q about its length, turned by t about the vertical, k times as large (and flattened by z), with the point c of it at p
  function put(a, raw, n, t, k, c, p, z = 1, q = 0) {
    const C = Math.cos(t) * k, S = Math.sin(t) * k, K = k * z, u = Math.cos(q), v = Math.sin(q), m = a.M = [C, -S * u, S * v, 0, S, C * u, -C * v, 0, 0, K * v, K * u, 0], B = a.bones; for (let i = 0; i < 12; i += 4) m[i + 3] = p[i / 4] - m[i] * c[0] - m[i + 1] * c[1] - m[i + 2] * c[2];
    for (let i = 0; i < n; i += 12) for (let j = 0; j < 4; j++) { const x = raw[i + j], y = raw[i + 4 + j], h = raw[i + 8 + j]; for (let r = 0; r < 12; r += 4) B[i + r + j] = m[r] * x + m[r + 1] * y + m[r + 2] * h + (j === 3 ? m[r + 3] : 0); }
  }
  const world = ({ M: m }, p, w = 1) => [0, 4, 8].map(r => m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2] + w * m[r + 3]); // w: 0 for a way, not a place
  function bean(a, k) { const b = a.rig.bean; if (!b) return null; const u = b.uBean.slice(); u.set(world(a, u), 0); for (const o of [4, 8, 12]) { u.set(world(a, u.subarray(o, o + 3), 0).map(v => v / k), o); u[o + 3] *= k; } return { uBean: u, uEnds: [b.uEnds[0], b.uEnds[1], b.uEnds[2] / k] }; } // the smooth bean of a young body on the map

  // a body that is still growing, or on its way, as the renderer takes it. k: how large, turn: about the vertical, c: the point of it that is at p
  const sprig = (a, L, t, inside, k, turn, c, p, q = 0) => { const T = a.T, young = T < .999; put(a, a.rig.pose(t + a.c.seed, L.motion, null, young ? { T } : undefined), young ? 3840 : 12 * a.n, turn, k, c, p, 1, q); return { slot: loaded(a), bones: a.bones, within: inside, young: young ? Body.tender(L, T) : null, bean: young ? bean(a, k) : null }; };
  // the creature that is out on the map, or nobody
  const skill = a => a.r.moves ? a.r /* those of the biome know theirs already */ : Learning.get(a.r.text);
  function out(a, taken = false) { X.one = a; const k = a && !a.knows && skill(a); if (k) { a.knows = true; at.learned(a, k); } at.out(a, taken); school(); }
  function perish() { // her creature has died out on the land. Nothing comes back, and nobody is out until the player grows the next one
    const a = X.one; if (!a) return; Womb.abandon(W); leaves(a); free(a); settle();
  }
  function arrive(id, belly, [x, y, dir]) { // one of these comes to the place and is led there: the first one, where she has not been planted yet. belly: the food it carries, piece by piece
    const r = gene(id), { total, needs } = price(r), a = actor(r); W.child = null; W.grown = { id, paid: total, needs, belly, gut: [0, 0, 0, 0], at: null }; Object.assign(a.c, { x, y, dir }); out(a); settle();
  }
  // a creature becomes a Mother (rooting.js). gives: it curls up and goes into the earth, with all that it carries. wake: she stands there from now on, and it is gone
  function gives() { const a = X.one; if (!a) return; W.grown = null; melt(a, true); }
  function wake() { gives(); for (const a of X.going) free(a); Object.assign(X, { asleep: false, risen: 1, going: [] }); settle(); }
  function school() { // it learns to walk, already while it grows. Until then it stands where it is
    const x = X; if (!x || x.task) return; const a = x.kid || x.one; if (!a || a.knows) return; const use = r => { a.knows = true; at.learned(a, r); }, known = skill(a); if (known) { use(known); return school(); }
    const task = x.task = Learning.teach(a.r.text, () => { }), next = () => { if (X === x && x.task === task) { x.task = null; school(); } }; task.for = a; task.done.then(use, () => use(null)).then(next);
  }
  function lay(a, up, from) { // a body drops down limp (limp.js) from that height, worked out in the space of its own body. from: the pose it has at that moment
    const b = a.body, now = Float32Array.from(from || a.rig.pose(0, 0, null)).subarray(0, 12 * a.n); for (let i = 0; i < now.length; i += 12) now[i + 11] += up - b.ground; const before = now.slice(); for (let i = 0; i < now.length; i += 12) before[i + 11] += .012 * a.f.length;
    a.limp = Limp.fall({ els: b.els, before, now, gap: 1 / 40, skin: Arena.skinOf(b), size: a.f.length, wet: false, push: .25, seconds: 2.4 }); a.t = 0; a.u = 0; a.raw = new Float32Array(3840);
    const M = a.limp.put(a.limp.seconds, a.raw), mid = [0, 0]; let all = 0; for (const e of b.els) { const m = e.L * e.w[1] * e.h[1], o = 12 * e.id; all += m; for (const i of [0, 1]) mid[i] += m * ([0, 1, 2].reduce((s, j) => s + M[o + 4 * i + j] * (e.p[j] + e.q[j]) / 2, 0) + M[o + 4 * i + 3]); } a.mid = mid.map(v => v / all); // the middle of the body as it lies there in the end
  }
  // one of the place has been killed out on the land. She learns its genome on the spot, wherever that was. r: its record, c: it on the map, food: what is left of it to be eaten (settle in biome.js). Returns the body if the genome is new to her: that is worth a scene (gain.js)
  function slain(r, c, food) {
    const a = actor(r), news = !gene(r.id); if (news) wild.push(native(bare(r), r.of)); /* what it knows is for the life it had there. One that she grows learns all that its body can do */ Object.assign(a.c, { x: c.x, y: c.y, dir: Roam.head(c), alt: 0 }); a.turn = heading(a); try { lay(a, .01 * a.f.length); } catch { return free(a); } a.t = a.limp.seconds; a.food = food; a.dry = .5; /* as pale as in the scene of its death, see battle.js */ X.fallen.push(a); return news ? a : null;
  }
  function leaves(a, taken) { if (a.c.meal && !a.c.meal.had) a.c.meal.food.left = 1; if (X.one === a) out(null, taken); if (X.task && X.task.for === a) { X.task.stop(); X.task = null; } }
  function drop(a, eat) { // it goes limp where it is. eat: Mother absorbs the body, and this is what happens then. Without it the body stays there
    if (!a) return; leaves(a, !!eat); a.turn = heading(a); a.eat = eat; if (eat && app.calm()) { eat(); return free(a); } if (!eat) { P.left.push({ id: a.r.id, at: [a.c.x, a.c.y, a.turn] }); if (P.left.length > LEFT) P.left.shift(); }
    try { lay(a, a.c.alt / a.k + .01 * a.f.length, a.now); } catch { if (eat) eat(); return free(a); } a.rich = !!eat; if (app.calm()) a.t = a.limp.seconds; X.fallen.push(a); const L = X.fallen.filter(a => !a.rich && !a.sinks && !a.food); if (L.length > LEFT) L[0].sinks = true;
  }
  function melt(a, rich) { if (!a) return; leaves(a); if (app.calm()) free(a); else { a.gone = 0; a.rich = !!rich; X.going.push(a); } school(); } // it shrinks back the way it grew. rich: she gets something out of it

  // the grains of biomass: { a: from, b: to, t, life, up: how high they rise, r }
  const LIGHT = { food: ['255,246,214', '255,210,114', '255,176,64', '246,140,30'], gene: ['248,238,255', '204,150,255', '158,88,246', '118,44,226'] }; // the colour of a light says what it stands for: yellow is food and biomass, purple is genetic material. Each from the middle outwards
  const glows = {}, glow = k => { if (glows[k]) return glows[k]; const c = glows[k] = el('canvas', { width: 64, height: 64 }), g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32); [[0, 1], [.22, .95], [.5, .38], [1, 0]].forEach(([at, a], i) => f.addColorStop(at, `rgba(${LIGHT[k][i]},${a})`)); g.fillStyle = f; g.fillRect(0, 0, 64, 64); return c; };
  const rnd = (a, b) => a + Math.random() * (b - a), near = (p, r) => p.map(v => v + rnd(-r, r)), foot = () => { const L = X.mum.tips; return world(X.mum, X.mum.rig.tip(...L[Math.floor(Math.random() * L.length)])); };
  function shine(G, o, px, heat, flash, k = 'food') { const s = px * (1.7 + .9 * flash), a = Math.min(1, heat + .6 * flash), f = G.createRadialGradient(o[0], o[1], 0, o[0], o[1], s); f.addColorStop(0, `rgba(${LIGHT[k][1]},${(.5 * a).toFixed(3)})`); f.addColorStop(.5, `rgba(${LIGHT[k][2]},${(.3 * a).toFixed(3)})`); f.addColorStop(1, `rgba(${LIGHT[k][3]},0)`); G.fillStyle = f; G.fillRect(o[0] - s, o[1] - s, 2 * s, 2 * s); } // the light in her chamber. px: how large the chamber is on the screen
  const grain = (a, b, life, up, size = 1, k = 'food') => { if (!app.calm() && X.motes.length < 220) X.motes.push({ a, b, k, t: 0, life, up, r: size * rnd(.08, .17), w: rnd(0, TAU) }); };

  // her moods: where each of her movements is heading (bloom.js). They follow like springs, so her leaves swing a little past the mark when she throws them open
  const spring = (q, to, dt, hard = 60, slow = 9) => { if (app.calm()) { q.x = to; q.v = 0; return; } for (let n = Math.ceil(dt / .02), h = dt / n; n > 0; n--) { q.v += ((to - q.x) * hard - q.v * slow) * h; q.x += q.v * h; } };
  const moods = () => ({ ...Object.fromEntries(['rx', 'ry', 'drink'].map(k => [k, { x: 0, v: 0 }])), shut: { x: .9, v: 0 }, fold: { x: .6, v: 0 }, flow: 0, pulse: 0, hit: 0 }); // she opens as one comes to her
  function mood(dt, now, x = X) {
    const a = x.kid, M = x.mood, grows = now === 'growing', inside = x.going.some(g => g.out < .05), out = a && a.out > 0 && a.out < .4, push = a && a.shut > 0 && !a.out, calm = app.calm(), prey = x.prey || x.fallen.find(a => a.rich), shut = out ? -.75 : x.takes ? -.5 : push ? 1 : inside ? .7 : grows ? .22 : .12;
    spring(M.shut, shut, dt, out ? 90 : 34, out ? 8 : 9); spring(M.fold, out || x.takes ? -.9 : push ? 1 : inside ? .8 : a && a.out < .5 ? -.7 : .35, dt, 40, 8); const far = x.going.find(g => g.rich && g.out > .05), fed = x.gift > 0 && x.one, eats = prey && prey.u > 0 || far || fed, to = prey || far || fed, side = to ? Math.atan2(...apart(x, to.c).reverse()) - x.turn : 0; spring(M.rx, to ? Math.cos(side) : 0, dt, 14, 6); spring(M.ry, to ? Math.sin(side) : 0, dt, 14, 6); spring(M.drink, eats ? 1 : grows ? .55 : 0, dt, 20, 9); M.flow += dt * (eats ? 1.5 : .8);
    M.pulse += dt * (push ? 2.4 : grows ? 1.25 + W.rules.pace / 80 : .5); const u = M.pulse % 1, hit = (t, w) => Math.exp(-((u - t) ** 2) / w); // two beats close together, as a heart has them
    M.hit = calm ? 0 : hit(.12, .004) + .6 * hit(.34, .005); return { time: x.time, shut: M.shut.x + (grows ? .05 * M.hit : 0), fold: M.fold.x, beat: M.hit * (grows ? .07 : .02) + (calm ? 0 : .1 * x.flash), stir: calm ? 0 : Math.min(1, app.base().motion), drink: M.drink.x, flow: M.flow, reach: [M.rx.x, M.ry.x] };
  }

  // ---- food on the map (food.js). Her creature eats whatever it comes across when it walks, piece after piece, the way it has learned to. A run stops for nothing on the way. All of it is for her, and is carried by the same rules as in a biome (roam.js). It leaves everything alone once its belly is full
  const learnt = k => { if (!P.seen.includes(k)) P.seen += k + ' '; }, FULL = 'Its belly is full. Bring the food to Mother.';
  const nearest = (a, p) => { const { c } = a, d = b => Math.hypot(b.x - c.x, b.y - c.y); return p.bits.reduce((m, b) => d(b) < d(m) ? b : m); }; // the piece of a pile that is nearest to it
  const room = ({ c }) => c.bag.length < c.room;
  function visit(p, run) { // a tap on food leads there, whatever it is. Eating is up to the creature
    const x = X, a = x.one, c = a.c, far = a.eats ? Math.max(0, a.eats.at[0]) : .5 * c.size, d = Math.hypot(p.x - c.x, p.y - c.y) || 1; if (a.pile === p) return null; if (!room(a)) note(FULL);
    a.shy = null; return { go: d - far < Math.max(.4, .25 * c.size) ? null /* it lies beside it: it only has to turn (graze) */ : [p.x - (p.x - c.x) / d * far, p.y - (p.y - c.y) / d * far], run, to: p };
  }
  const takes = p => { const a = X.one; return a.knows && !a.pile && p.age > .8 && room(a); }; // whether it could begin to eat from it now
  const meets = a => { const { c, eats: { at } } = a, h = Roam.head(c), m = Math.max(0, at[0]), x = c.x + Math.cos(h) * m, y = c.y + Math.sin(h) * m, { to, go } = X.order; return X.food.piles.find(p => p !== a.shy && p.age > .8 && (p === to && !go && c.v < .3 || p.bits.some(b => Math.hypot(b.x - x, b.y - y) < .3 + Food.SORTS[p.sort].r + .08 * c.size))); }; // the food at its mouth that it could eat
  function graze(dt) { // a.pile: what it eats from, a.told: the order it had when it came there, a.shy: the pile it was sent away from, a.fed: seconds that the apple still shows
    const x = X, a = x.one; Food.step(x.food, dt, a && a.c); if (!a) return; const { c } = a, o = x.order, e = a.eats; a.fed = Math.max(0, (a.fed || 0) - dt);
    if (a.pile && o !== a.told) { Roam.rise(a.c); a.shy = a.pile; a.pile = null; a.fed = 0; } const s = a.shy; if (s && (!x.food.piles.includes(s) || Math.hypot(s.x - c.x, s.y - c.y) > 1.5 + .8 * c.size)) a.shy = null;
    if (!a.pile && a.knows && !c.flight && !c.hop) { const p = o.run && (o.go || c.v > .3) ? null : meets(a); if (p && room(a)) { a.pile = p; a.told = o; } else if (p) a.fed = Math.max(a.fed, .5); /* full: the apple says why it goes on */ else if (o.to && o.go && c.v > .05) { const { to: p } = o, d = Math.hypot(p.x - c.x, p.y - c.y) || 1, s = Math.max(0, e.at[0]) - Math.max(.25, .2 * c.size) + c.v / 6; o.go[0] = p.x - (p.x - c.x) / d * s; o.go[1] = p.y - (p.y - c.y) / d * s; } } // the last: where it has to stop so that its mouth is over the food once it has come to rest (walk in roam.js)
    const p = a.pile; if (p) {
      const { r } = Food.SORTS[p.sort], done = () => { a.pile = null; if (o.to === p) x.order = {}; }; c.v = 0; a.fed = 1.6; if (c.meal) {
        const { food: b } = c.meal; if (Roam.chew(c, e.clip, dt, () => { p.bits.splice(p.bits.indexOf(b), 1); c.bag.push(Womb.piece(W.rules, Food.SORTS[p.sort].mix)); save(); })) { if (!room(a)) { note(FULL); done(); } else if (!p.bits.length) done(); }
      } else { // it turns to the nearest piece, comes to a halt with its mouth there, and eats
        const b = nearest(a, p), h0 = Roam.head(c), turn = wrap(Math.atan2(b.y - c.y, b.x - c.x) - Math.atan2(e.at[1], Math.max(.01, e.at[0])) - h0), near = Math.hypot(b.x - c.x, b.y - c.y) < .1 * c.size, by = Roam.turn(c, near ? 0 : turn, dt) /* right over it: no need to */, h = h0 + by, to = Roam.stand(e.at, b, r, h).map((v, i) => v - [c.x, c.y][i]), l = Math.hypot(...to), go = Math.min(1, 7 * dt, (1.6 + .5 * c.size) * dt / (l || 1)); c.x += to[0] * go; c.y += to[1] * go;
        if ((near || Math.abs(turn) < .1) && l < .05 + .03 * c.size) { if (!p.known) { p.known = true; note(`Eating ${Food.SORTS[p.sort].name}, rich in ${all(Food.rich(p.sort))}.`); learnt('ate'); } c.meal = { food: b, t: 0, off: wrap(c.dir - h) }; c.dir = h; c.act = e.m; c.clock = 0; }
      }
    }
    const gift = Roam.haul(c, Roam.beside(x.w.blocks[0], c.x, c.y), dt); if (gift) given(Womb.gain(W, gift)); stream(dt); Walk.belly(a, dt, Roam.full(c));
  }
  function given(g) { // a piece that her creature carried is in her store. g: what became of it (gain in womb.js)
    X.gift = 1.4; X.flash = Math.max(X.flash, .5); if (g.lost > .5) note('Her store is full.'); else if (!P.seen.includes('gave')) Walk.say(`Mother keeps the food. ${twice('her')} to grow a creature with it.`, 8); learnt('gave'); settle();
  }
  function stream(dt) { // what her creature gives her runs into her roots
    const { one: a, gift } = X; if (!a || !gift || Math.random() >= dt * 60) return; const { c } = a, h = Roam.head(c), d = .4 * c.size; grain(near([c.x + Math.cos(h) * d, c.y + Math.sin(h) * d, c.alt + .4 * c.tall], .12 * c.size), foot(), rnd(.6, 1.1), .7);
  }
  const chews = a => { if (!a.c.meal || !a.eats.clip.mouths) return {}; const s = Player.at(a.eats.clip, a.c.clock, a.n); return { mouth: s.mouth || 0, lips: s.lips }; }; // a mouth without jaws is painted on
  // her roots over the land with the buds at their ends, for the renderer
  let web = null; const roots = () => { if (!web) { const s = Flora.threads(REACH, .85 * HOME, 5), rnd = Flora.dice(3), all = (shape, L) => ({ shape, f: new Float32Array(L), n: L.length / 12, g: null, m: 0 }); web = [all(s, [0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 1, 1]), all(Flora.get('bud', 0), s.tips.flatMap(([x, y]) => [x, y, 0, .9 + .5 * rnd(), 0, 0, 0, rnd(), 1, 1, 1, 1]))]; } return web; };
  let asked = null; const wood = () => { const R = app.renderer; if (R.p.flora && R.p.floraShadow) return true; if (asked !== R) { asked = R; R.more(null, ['flora', 'floraShadow']); } return false; }; // whether the renderer can draw what is made in flora.js. If not, it gets ready for it
  function larder(ray) { // the food in the picture, for the renderer
    const x = X, one = x.one, m = one && one.c.meal, by = new Map();
    for (const p of x.food.piles) { if (Math.hypot(p.x - ray.at[0], p.y - ray.at[1]) > ray.far + 2) continue; const { shape, r } = Food.SORTS[p.sort], k = soft(0, .8, p.age), g = Flora.get(shape); if (!by.has(g)) by.set(g, []); for (const b of p.bits) {
      const s = Math.cbrt(b.left) * k; if (s < .06) continue; const at = [b.x, b.y, 0];
      by.get(g).push(...(m && m.food === b ? Walk.lifted(one, at, r * s) : at), b.size * s, b.turn, .24 * (b.seed - .5), .2 * (b.seed * 7 % 1 - .5), b.seed, ...b.tint, 1);
    } } for (const [g, L] of by) if (!L.length) by.delete(g);
    return [...by].map(([shape, L]) => ({ shape, f: new Float32Array(L), n: L.length / 12, g: null, m: 0 }));
  }

  // ---- what every place does with her. tend: what grows goes on. Says how it stands
  function tend(dt) {
    X.time += dt; X.flash = Math.max(0, X.flash - dt / 1.1); X.gift = Math.max(0, X.gift - dt); return nourish(dt);
  }
  function nourish(dt) { const now = Womb.step(W, dt); if (now === 'grown') { if (X.kid) X.kid.done = true; Q.base = W.grown.id; settle(); /* the last one she has grown is the base for breeding */ } else if (now) progress(W.child); return now; }
  const due = a => { const c = W.child, v = a.done ? 1 : c.paid / Math.max(1, c.price); return at.door && !a.knows ? Math.min(.985, v) /* there it has to know how to move before it is let out */ : v; }; // how far the one that grows may have come
  function ripen() { // the player skips the growing: all that is left to pay goes in at once, and it lies there as large as it may be
    const a = X && X.kid; if (!a) return; nourish(Infinity); a.out = 1; a.turn = place(a, 1).turn; a.v = due(a);
  }
  const stands = a => [a.body.center[0], a.body.center[1], a.body.ground], sized = (a, px) => { const s = map().slot(a, px * app.dots()); if (!a.set.has(a.level)) a.set.get(a.level); return s; }; // sized: with as much detail as its size on the screen needs
  const SOAK = 4.4 /* seconds */, dwindle = (a, u) => [lerp(1, clamp(.42 / a.c.size, .08, .22), soft(0, .76, u)), 1 - soft(.78, 1, u)]; // how Mother takes in a body, u: 0 to 1. It shrinks until it is tiny, and only then it fades. Its size, and how much of it can be seen
  // she, whoever grows in her or beside her, and the bodies that lie there or that she takes back. All of it goes into cast, for the renderer. L: how it is drawn, now: what tend said, herself: more about her own body, or null if she is not in the picture
  function depict(dt, now, L, cast, ray, herself = {}) {
    const x = X, { mum: m, time: t } = x, still = app.calm(), feel = mood(dt, now), show = (a, ...how) => { if (herself) cast.push(sprig(a, L, t, ...how)); }; put(m, m.rig.pose({ ...feel, grown: x.risen }), m.n, x.turn, m.k, m.at, [...x.o, 0]); if (herself && !x.asleep) cast.push({ slot: loaded(m), bones: m.bones, airy: true, ...herself });
    const orb = m.heart = world(m, m.rig.tip(m.orb, .5)), r = m.r * (1 + feel.beat), bob = still ? 0 : .04 * r * Math.sin(t * 1.4), c = W.child, a = x.kid; m.wide = r; x.glows = c && a && a.out < .1 ? .5 + .26 * x.mood.hit : 0;
    if (a && (c || a.done)) {
      const to = due(a); if (still) { a.v = to; if (to > HATCH) a.out = 1; } else if (a.v < HATCH) a.v = Math.min(to, HATCH, a.v + dt * HATCH / 2.2); else if (!a.out) { a.shut += dt; if (a.shut > .95) { a.out = 1e-4; x.flash = 1; a.turn = side(a, t); } /* first she closes, then she throws her leaves open */ } else if (a.out < 1) a.out = Math.min(1, a.out + dt / 2.3); else a.v = Math.min(to, a.v + dt * (1 - HATCH) / (1 - BEAN) / Body.GROW); // outside it grows up as fast as under Creatures
      if (!a.out) { a.T = lerp(.03, BEAN, a.v / HATCH); show(a, true, held(a), side(a, t), stage(a, a.T), [orb[0], orb[1], orb[2] + bob]); }
      else if (a.out < 1) { const g = place(a, a.out), t = a.turn + Math.atan2(Math.sin(g.turn - a.turn), Math.cos(g.turn - a.turn)) * soft(0, .25, a.out); a.T = BEAN; a.lies = { k: a.lump, p: g.p, t }; show(a, a.out < .06, a.lump, t, stage(a, BEAN), g.p, g.q); if (a.out > .26 && a.out < .8 && Math.random() < dt * 14) x.dust.push({ p: [g.p[0], g.p[1], .05], t: 0 }); }
      else { const T = a.T = lerp(BEAN, 1, clamp((a.v - HATCH) / (1 - HATCH), 0, 1)), w = stage(a, T), s = stands(a), f = soft(BEAN, 1, T), k = Math.pow(a.lump * stage(a, BEAN)[3], 1 - f) * Math.pow(a.k * stage(a, 1)[3], f) / w[3], t = place(a, 1).turn, z = sole(a, T); a.lies = { k, p: [a.c.x, a.c.y, (w[2] - z) * k], t }; show(a, false, k, t, [lerp(w[0], s[0], f), lerp(w[1], s[1], f), z], [a.c.x, a.c.y, 0]); if (T >= 1) { a.c.dir += t - heading(a); a.lies = null; x.kid = null; out(a); if (part === 'grow') sync(); } } // on its feet, it is led at once
    }
    for (const a of x.going) { // bodies that are taken back
      const eaten = a.rich && a.out > .05; a.gone += dt / (eaten ? SOAK : a.out > .05 ? 1.5 : .9); const u = clamp(a.gone, 0, 1), T0 = a.from ||= a.T, T = lerp(T0, Math.min(T0, .1), soft(0, eaten ? .7 : .85, u)), [s, left] = eaten ? dwindle(a, u) : [1 - soft(.6, 1, u), 1], w = stage(a, a.T = T); if (s <= .02) continue; if (a.out > .05) { const g = a.lies || { k: a.k, t: heading(a), p: [a.c.x, a.c.y, (stage(a, 1)[2] - a.body.ground) * a.k + a.c.alt] }, k = g.k * s, p = [g.p[0], g.p[1], lerp(g.p[2], w[3] * k * .9, soft(0, .5, u))]; show(a, false, k, g.t, w, p); if (herself && left < .98) cast.at(-1).fade = left; if (eaten && u < .8 && Math.random() < dt * 60) grain(near(p, .3 * a.c.size * s), foot(), rnd(.8, 1.3), .8); } else show(a, true, held(a) * s, side(a, t), w, orb);
    }
    x.going = x.going.filter(a => a.gone < 1 || (free(a), false));
    for (const a of [x.prey, ...x.fallen]) if (a) { // falls and lies there. Prey and whoever is absorbed dwindle, and flow to her roots. The oldest of too many bodies sinks into the ground, and so does food that nobody has fetched
      if (a.food && a.food.rots) { a.food = null; a.sinks = true; } const mine = a !== x.prey, stays = mine && !a.rich && !a.sinks && !a.food, s = stands(a), q = 1.3 * a.c.size * ray.u, [px, py] = ray.spot([a.c.x, a.c.y, 0]); a.t += dt; if (a.food) a.u = 1 - a.food.left; else if (!stays && a.t > (a.sinks ? 0 : Math.min(a.limp.seconds, 1.5))) a.u = Math.min(1, a.u + dt / (a.sinks ? 1.5 : SOAK)); const u = a.u; if (u > 0 && a.eat) { a.eat(); a.eat = null; }
      if (u >= 1) { if (mine) x.fallen = x.fallen.filter(b => b !== a); else x.prey = null; free(a); continue; } if (px < -q || px > ray.W + q || py < -q || py > ray.H + q) continue;
      const [big, left] = a.sinks ? [1 - .3 * soft(.3, 1, u), 1] : dwindle(a, u), turn = mine ? a.turn : app.cam.yaw - (a.r.view || [-.5])[0], [X0, Y0] = a.mid.map((v, i) => (v - s[i]) * a.k), at0 = [a.c.x + X0 * Math.cos(turn) - Y0 * Math.sin(turn), a.c.y + X0 * Math.sin(turn) + Y0 * Math.cos(turn)]; // it shrinks towards its own middle
      put(a, a.limp.put(Math.min(a.t, a.limp.seconds), a.raw), 12 * a.n, turn, a.k * big, [...a.mid, 0], [...at0, a.sinks ? -.02 * u : 0], a.sinks ? 1 - .97 * soft(0, 1, u) : 1); const fade = a.fade = at.shown(a, dt) * left; if (fade > .02) cast.push({ slot: mine ? sized(a, q / 1.3) : loaded(a), bones: a.bones, dry: a.dry || (stays ? .45 * soft(1, 4, a.t) : 0), ...(fade < .98 ? { fade } : {}) }); if (!a.sinks && !stays && !a.food && u > 0 && u < .8 && Math.random() < dt * 60) grain(near([...at0, .1 + .2 * a.c.size * big], .32 * a.c.size * big), foot(), rnd(.7, 1.2), .9);
    }
    if (now === 'growing' && Math.random() < dt * (8 + .25 * W.rules.pace)) grain(foot(), a && a.out ? near(a.lies ? a.lies.p : orb, .2) : near(orb, .3 * r), rnd(1.1, 1.7), .2);
  }
  // over the picture: the light in her chamber, dust, and the grains. pr: where a place is on the screen, cell: how large one is there, idle: how bright her chamber is while nothing grows in it
  function shimmer(G, dt, pr, cell, dark, idle) {
    const x = X, m = x.mum, o = pr(m.heart), px = m.wide * cell, t = x.time; if (x.asleep) idle = 0; x.orb = [o[0], o[1], px]; x.heat = lerp(x.heat, x.glows || idle, 1 - Math.exp(-dt * 3)); if (x.heat + x.flash > .02) shine(G, o, px, x.heat, x.flash, x.light);
    for (const q of x.dust) { q.t += dt / .7; const z = pr(q.p), d = cell * (.1 + .3 * q.t); G.globalAlpha = .3 * Math.max(0, 1 - q.t); G.fillStyle = dark ? '#c9b8a4' : '#8f7863'; G.beginPath(); G.ellipse(z[0], z[1] - .1 * d, d, .6 * d, 0, 0, TAU); G.fill(); } G.globalAlpha = 1; x.dust = x.dust.filter(q => q.t < 1);
    for (const q of x.motes) { q.t += dt; const u = q.t / q.life; if (u >= 1) continue; const y = u * u * (3 - 2 * u), p = q.a.map((v, i) => lerp(v, q.b[i], y)); p[2] += q.up * Math.sin(Math.PI * u); p[1] += .2 * Math.sin(q.w + u * 5) * Math.sin(Math.PI * u); const z = pr(p), d = Math.max(3, q.r * cell) * (1 + .3 * Math.sin(q.w + t * 6)); G.globalAlpha = Math.min(1, 6 * u, 5 * (1 - u)); G.drawImage(glow(q.k), z[0] - 2 * d, z[1] - 2 * d, 4 * d, 4 * d); } G.globalAlpha = 1; x.motes = x.motes.filter(q => q.t < q.life);
  }

  function frame(dt) {
    const L = app.base(); if (style(L) !== X.style) { X.style = style(L); const m = X.mum; X.mum = mum(); free(m); for (const a of [X.kid, X.prey, X.one, ...X.fallen, ...X.going]) if (a) { free(a); a.set = map().bodies(a.r, L); dress(a); if (a.limp) { const { t, u } = a; lay(a, 0); a.t = t; a.u = u; } } }
    const now = tend(dt); if (now && now !== 'grown' && X.time - (X.saved || 0) > 2) { X.saved = X.time; save(); }
    Walk.steer(dt); Roam.tread(X.w, X.w.wild, dt, X.order); graze(dt); paint(dt, now);
  }
  function paint(dt, now) {
    const x = X, { time: t } = x, dark = $('stage').dataset.ui === 'dark', L0 = app.base(), L = map().land(L0), cast = [];
    const ray = x.ray = look(dt); depict(dt, now, L, cast, ray);
    // her creature, with as much detail as its size on the screen needs
    if (x.one) { const a = x.one, [px, py] = ray.spot([a.c.x, a.c.y, a.c.alt]), q = a.c.size * ray.u; map().pose(a, dt, L.motion, t); if (px > -q && px < ray.W + q && py > -q && py < ray.H + q) { cast.push({ slot: sized(a, q), bones: a.bones, ...chews(a) }); } }
    x.cubes = map().picture(ray, L0, L, dark, x.w.blocks, x.one ? map().middle(x.one.c) : [], dt, cast, { goal: Walk.goal(dark), flora: wood() ? [...roots(), ...larder(ray)] : null, rings: [x.one && map().ring(x.one.c, dark, dt), Walk.ring(dark)], soil: [ray.at[0], ray.at[1], -.05, 3 * ray.far], bed: [0, 0, BED] }, 13);

    // over the picture: her light, the grains, and the apple that fills up while her creature eats
    const [G] = app.layer(), a = x.one; shimmer(G, dt, ray.spot, ray.u, dark, .22); if (a) Walk.signs(G, dt, { food: { as: a.fed > 0 && 'food', full: () => a.girth ? a.girth.load : 0 } }); Walk.act(); Walk.words();
  }
  // whom the view follows, here and in a biome, and how far from her it goes for that, 0 to 1: the creature that is out, whoever grows up beside her, or a body that has just fallen
  const whom = () => { const { one, kid: k, prey, fallen } = X, d = fallen.at(-1); return one && !prey ? [one.c, 1] : k ? k.out ? [k.c, .5] : [null, 0] : !prey && d && (d.rich || d.t < 3.4) ? [d.c, 1] : [null, 0]; };
  // the camera looks at her, at her and the one that grows up beside her, or at the creature that is out, in the middle of what the bar at the top, the buttons and an open dialog leave free. The map keeps its size meanwhile
  function look(dt) {
    const x = X, [a, much] = whom(), to = a ? [a.x * much, a.y * much, lerp(.36 * BIG, a.alt + .4 * a.size, much)] : [0, 0, .36 * BIG], g = app.calm() && dt ? 1 : 1 - Math.exp(-dt * 4), glide = (v, to) => v ? v.map((v, i) => lerp(v, to[i], g)) : to, low = phone.matches, box = $('mother'), e = x.eye = glide(x.eye, to), [ox, oy] = x.off = glide(x.off, [part && !low ? box.offsetWidth / 2 : 0, ((part && low ? Sheet.low(box) : 72) - 56) / 2]);
    const yaw = app.cam.yaw, S = Math.sin(yaw), C = Math.cos(yaw), p = map().sight([0, 0, 0]), s = (e[2] * p.cp - oy / p.u) / p.sp, r = ox / p.u; return map().sight([e[0] - S * s - C * r, e[1] + C * s - S * r, 0]);
  }
  // the words under the picture while nothing has happened (words in walk.js), here and in a biome: how the next one is growing, or how to get one, then how to get about, and then what is good to know until it has been done: eating, and bringing the food home
  const twice = whom => fine() ? `Double-click ${whom}` : `Tap ${whom} twice`;
  function lines() {
    const { one: a, kid: k, fallen } = X, c = W.child; if (!a) return c || k ? [c ? gene(c.id).name : k.r.name, `Growing, ${Math.floor(100 * (k ? k.v : c.paid / c.price))}%`, 'none'] : ['', fallen.some(a => a.rich) ? '' : `${twice('Mother')} to grow a creature.`, 'none'];
    const { moves, fly } = a.c, seen = k => P.seen.includes(k); if (!moves.length && !fly) return [a.r.name, a.knows ? 'It cannot walk.' : 'Learning to walk', 'still']; if (!Walk.knows) return ['', Walk.how(a.c), 'how'];
    if (X.asleep) return ['', '', '']; return !seen('ate') && at.menu(a).length ? ['', 'It eats the food it comes across.', 'ate'] : a.c.bag.length && !seen('gave') ? ['', `${fine() ? 'Click' : 'Tap'} Mother to give her the food.`, 'gave'] : ['', '', ''];
  }
  // ---- the status of her creature or of herself (status.js). The map waits meanwhile, and so does whatever grows
  function mine(a) { const menu = at.menu(a); return [Status.bag(a.c.room, a.c.bag), ...(menu.length ? [['Can eat', all(menu)]] : [])]; } // besides its health and energy: what it carries, and what it can eat
  function hers() { const c = young(), done = c && (X.kid ? X.kid.v : c.paid / c.price); return [Status.store(W.rules.room, W.store), ...(c ? [[`Growing ${gene(c.id).name}`, Math.floor(100 * done) + '%', done, 'grows']] : [])]; }
  const ABOUT = 'She grows creatures out of biomass.', FACE = { yaw: -Math.PI / 2, pitch: .24 };
  function status(who) { // 'one': her creature, 'mum': herself
    const x = X; if (!x || busy || Status.on || (who === 'mum' ? x.asleep : !x.one)) return; if (part) show(null); save(); const h = Walk.host(), o = { ...h, back() { if (part) show(null); h.back(); } };
    if (who !== 'mum') { const a = x.one; return Status.creature({ ...o, r: a.r, c: a.c, set: at.page(a), rows: mine(a), acts: x.asleep ? [] : [parting()], ...at.state(a) }); }
    const m = at === OWN ? x.mum : x.face ||= mum(), s = map().sitter(m.body, m.at, m.rig.count); s.sway = .3; s.m = m; /* in the style of the viewer, which a biome does not have */ x.place = null; Status.open({ ...o, name: 'Mother', rows: hers(), acts: ACTS, s, view: FACE, draw: sit, under: () => !!part || busy, tap() { if (part && phone.matches) show(null); } });
  }
  // where she is on her page: what an open dialog leaves free. She glides there
  function beside(here, dt) {
    const x = X, v = $('view').getBoundingClientRect(), r = part && phone.matches ? { left: v.left + 16, top: v.top + 64, width: v.width - 32, height: Math.max(60, v.height - 76 - Sheet.low($('mother'))) } : here.getBoundingClientRect(), g = app.calm() ? 1 : 1 - Math.exp(-dt * 7), p = x.place ||= {}; for (const k of ['left', 'top', 'width', 'height']) p[k] = p[k] === undefined ? r[k] : lerp(p[k], r[k], g); return { getBoundingClientRect: () => p };
  }
  function sit(s, here, dt, x = X) { // she herself on the page, and what grows in her
    if (x === X) here = beside(here, dt); x.flash = Math.max(0, x.flash - dt / 1.1);
    app.cam.pitch = Math.max(.14, app.cam.pitch); /* nobody looks at her from below the ground */ const m = s.m || x.mum, c = W.child, a = c && x.kid && !x.kid.out ? x.kid : null, feel = { ...mood(dt, c ? 'growing' : null, x), time: s.time }, cast = [];
    const [G, w, h] = map().portrait(s, here, dt, L => { const raw = m.rig.pose(feel), o = s.orb = m.rig.tip(m.orb, .5).map((v, i) => v - s.foot[i]); if (a) cast.push(sprig(a, L, s.time, true, held(a) / m.k, side(a, s.time), stage(a, a.T), o)); return raw; }, { item: { airy: true }, opt: { soil: [0, 0, -.02, 60] }, cast }), pr = p => app.renderer.project(p, w, h), o = pr(s.orb), r = m.r / m.k, e = pr([s.orb[0], s.orb[1], s.orb[2] + r]); shine(G, o, Math.hypot(e[0] - o[0], e[1] - o[1]), a ? .5 + .26 * x.mood.hit : .22, x.flash);
  }
  // while her panel is open, before the map, she stands on the stage in place of the creature, the same way as on her status page
  let E = null; // { mum, kid, s: the body for the stage (sitter in prowl.js), and what mood asks for }
  function greet() {
    const make = () => { lift(); const m = mum(), c = W.child, v = c ? c.paid / Math.max(1, c.price) : 1; E = { ...scene([0, 0], TURN, m), style: style(app.base()), s: Object.assign(map().sitter(m.body, m.at, m.rig.count), { sway: 0 }) }; if (v < HATCH) try { sprout(gene(c.id), v, E); } catch { } };
    app.host({ name: 'Mother', blurb: ABOUT, view: FACE, restore() { if (E) { E.s.slot = null; if (E.kid) E.kid.slots = []; } }, frame(dt) { wood(); /* for her map */ if (!E || E.style !== style(app.base())) make(); sit(E.s, app.room, dt, E); } }, !X /* from her map it has faded already */);
  }
  function lift() { if (!E) return; if (E.s.slot) app.renderer.drop(E.s.slot); free(E.kid); E = null; }
  async function open() {
    const my = ++turn; show(null); let folk; try { folk = await Trek.folk(); } catch (e) { $('mu-msg').textContent = e.message; return; } $('mu-msg').textContent = ''; if (my !== turn) return; while (!app.ready()) { await app.wait(); if (my !== turn) return; } if (X) return; begin(folk); app.veil();
    const x = X = { ...scene([0, 0], TURN, mum()), w: Object.assign(Roam.field(HOME), { scale: FIRST.scale }), prey: null, cubes: [], food: Food.scatter(FRONT), style: style(app.base()) }; for (const c of x.w.blocks) c.fade = 1;
    Walk.begin({ b: x, frame, paint: frame, restore, leave, lines, status, visit, view: map().VIEW, near: .5, far: 2.4, mum: x.o, more: ['tools'], me: () => X.one && X.one.c, foods: () => X.food.piles, takes, busy: () => busy || !!part || $('drop-ask').open, shut: () => !!part && phone.matches && (show(null), true) /* a tap beside the dialog closes it */ });
    if (W.child) try { sprout(gene(W.child.id), W.child.paid / Math.max(1, W.child.price)); } catch { W.child = null; } if (W.grown) try { const a = actor(gene(W.grown.id)), at = W.grown.at, e = Roam.HALF - .5; [a.c.x, a.c.y] = at ? Roam.reach(x.w, a.c, at.slice(0, 2).map(v => clamp(v, -e, e))) : spot(DOOR, a.c); if (at) a.c.dir = at[2]; out(a); } catch { W.grown = null; } /* where it was when the player left */ school(); sync();
    for (const q of P.left) { await app.wait(); if (X !== x) return; const r = gene(q.id); if (r) try { const a = actor(r); [a.c.x, a.c.y, a.turn] = q.at; lay(a, .01 * a.f.length); a.t = 99; x.fallen.push(a); } catch { } }
  }
  function restore() { for (const a of [X.mum, X.kid, X.prey, X.one, ...X.fallen, ...X.going]) if (a) a.slots = []; }
  function leave() { turn++; write(); if (part) show(null); if (!X) return; if (X.prey && X.prey.eat) X.prey.eat(); app.veil(420, () => paint(0)); const x = X; if (x.task) x.task.stop(); Walk.end(); app.leave(); X = kin = null; Q = {}; for (const a of [x.mum, x.kid, x.prey, x.one, ...x.fallen, ...x.going]) free(a); $('mu-go').focus(); }

  // ---- another place takes over from her own map, until depart: a biome. p: the place (see OWN), with o and turn: where and how she stands, look: how she is drawn, wild: the creatures that she knows there, the free one first, bred: those that the player brings along (stock), store and room: her biomass and how much of it she can keep. All of it begins anew each time
  function dwell(p) { turn++; Object.assign(OWN, { W, P }); at = p; W = Womb.start({ rules: { ...Womb.plain(), room: p.room }, store: p.store }); P = blank(); stock(p.wild, p.bred); X = { ...scene(p.o, p.turn, mum(p.look)), heat: 0, asleep: !!p.asleep, risen: p.asleep ? 0 : 1 }; return X; }
  function depart() { if (at === OWN) return; turn++; if (part) show(null); const x = X; if (x.task) x.task.stop(); X = kin = null; Q = {}; for (const a of [x.mum, x.face, x.kid, x.one, ...x.fallen, ...x.going]) free(a); at = OWN; ({ W, P } = OWN); }

  return { BIG, LIGHT, native, dwell, raise, arrive, gives, wake, perish, slain, depart, tend, ripen, depict, shimmer, grain, stream, given, learnt, lines, whom,
    greet, halt() { if (!X) turn++; app.host(null); lift(); } /* her panel is closed, maybe before the map has opened */, state, get store() { return W; }, get scene() { return X; }, get host() { return E; }, get busy() { return busy; }, get part() { return part; }, get kin() { return kin; }, get picks() { return Q; }, status,
    init(a, kept) {
      app = a; load(kept); addEventListener('pagehide', () => { if (X) write(); }); for (const k in WHICH) $('ma-' + k).onclick = () => pick(k); for (const b of tools()) b.onclick = () => show(part === b.dataset.k ? null : b.dataset.k);
      $('ma-x').onclick = () => show(null); $('mu-go').onclick = open; $('mg-back').onclick = back; menu = Picker.make('mp', 'ma-main', 'the dialog', fill); $('ma-find').oninput = genome; $('ma-go').onclick = breed; $('ma-start').onclick = grow; $('ma-back').onclick = undo; $('ma-feed').onclick = feed; calm = sure($('ma-over'), () => 'Clear her store and her creature?', over); $('ma-plain').onclick = () => { for (const k of Womb.KEYS) Womb.change(W, k, Womb.plain()[k]); settle(); };
      turnTab = tabs(TABS.map(k => [k, $('mt-' + k), $('ma-' + k)]), tab);
      addEventListener('keydown', e => { if (e.key !== 'Escape' || !X || busy || !part || $('drop-ask').open) return; if (page === 'ma-main') show(null); else if (page === 'mp') menu.shut(); else back(); }); // the rest is in walk.js
      Sheet.attach($('mother'), [...$('mother').querySelectorAll('.head,#ma-tabs,.picker>.sub')], { when: () => phone.matches, top: () => $(Status.on ? 'ms-x' : 'pw-leave').getBoundingClientRect().bottom + 8 });
    }
  };
})();
