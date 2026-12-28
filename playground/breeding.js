// The Breeding panel: two parents, a level of variation, and the family tree. What was bred or pasted is kept in the browser's local storage. Of what was bred, the library shows only what the player has saved.
const Breeding = (() => {
  const { $, el, teller, radios, sure } = Kit;
  const LEVEL = { low: ['Low', 'Small differences in the same structures. The number of segments never changes.'], moderate: ['Moderate', 'Clear differences in related structures: proportions, counts, patterns.'], high: ['High', 'New structures and patterns. The body plan itself can change.'] };
  const LEVELS = Object.entries(LEVEL).map(([k, [t]]) => [k, t]); let app, B /* the family of the panel */; const blank = () => ({ base: null, donor: null, level: 'moderate', kids: [], pasted: [], loose: [] /* bred, but no longer in the tree: they were saved, so the library still has them */, tries: {}, turned: {}, last: null, count: 0, seq: {} });

  // ---- a family: what was bred from what, and what of it is saved into the library. The panel has one, and Mother another one of her own (mother.js). library: id => a creature that was there before anything was bred, keep: called after each change
  function family(library, keep = () => { }) {
    let B = blank(); const all = () => [...B.kids, ...B.pasted, ...B.loose], find = id => all().find(k => k.id === id), any = id => id ? find(id) || library(id) : null;
    const letter = g => { let s = ''; for (; g > 0; g = Math.floor((g - 1) / 26)) s = String.fromCharCode(65 + (g - 1) % 26) + s; return s; }, slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const weigh = k => { if (k.sum && k.sum.v === Change.V) return; const b = any(k.base); try { k.sum = Change.sum(b.text, k.text); } catch { k.sum = { v: Change.V, icons: [], stats: [] }; } }; // what changed in it, as icons (change.js)

    // Every line of descent runs through the base. A donor from outside the tree is a round picture on the child; one inside it gets a dashed line.
    function tree(box, w, h, dx, now, go) { // now: the one that is marked, go: what a tap on one does
      const top = box.scrollTop, left = box.scrollLeft; box.textContent = ''; if (!B.kids.length) { box.append(el('p', { textContent: 'Creatures you breed appear here, generation by generation.' })); return; }
      const roots = [...new Set(B.kids.filter(k => !B.kids.some(q => q.id === k.base)).map(k => k.base))], pos = new Map(), dy = h + 34; let x = 0, deep = 0;
      const place = (id, g) => { const kids = B.kids.filter(k => k.base === id); deep = Math.max(deep, g); let at; if (!kids.length) { at = x; x += dx; } else { const a = kids.map(k => place(k.id, g + 1)); at = (a[0] + a.at(-1)) / 2; } pos.set(id, [at, g * dy]); return at; }; roots.forEach(r => place(r, 0));
      const W = x - dx + w, H = deep * dy + h, inn = el('div', { className: 'in' }), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), line = (a, b, c) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'), [ax, ay] = pos.get(a), [bx, by] = pos.get(b), s = by > ay ? [ax + w / 2, ay + h] : [ax + w / 2, ay], y = by > ay ? (s[1] + by) / 2 : Math.min(ay, by) - 14; p.setAttribute('d', `M${s} C${s[0]} ${y} ${bx + w / 2} ${y} ${bx + w / 2} ${by}`); if (c) p.setAttribute('class', c); svg.append(p); };
      inn.style.width = W + 'px'; inn.style.height = H + 'px'; svg.setAttribute('aria-hidden', 'true'); inn.append(svg); let mark = null;
      for (const [id, [px, py]] of pos) {
        const r = any(id), k = B.kids.find(q => q.id === id), i = el('i', { className: 'th' }), n = el('button', { className: 'node' }, i, el('b', { textContent: k ? k.tag : r.name })); i.style.cssText = app.thumb(r); n.dataset.id = id; n.style.cssText = `left:${px}px;top:${py}px;width:${w}px;height:${h}px`; n.setAttribute('aria-label', r.name + (k ? '. ' + k.how + (k.sum ? ' ' + Change.words(k.sum) : '') : ', first of its line')); if (id === now) { n.setAttribute('aria-current', 'true'); mark = [px, py]; }
        if (k) { const d = any(k.donor); n.append(el('span', { textContent: d ? '× ' + (B.kids.includes(d) ? d.tag : d.name) : 'mutation' })); if (w > 150 && k.sum) n.append(Change.row(k.sum)); line(k.base, id); if (d && pos.has(d.id)) line(d.id, id, 'd'); else if (d) { const f = el('i', { className: 'dn' }); f.style.cssText = app.thumb(d) + `;top:${w * .75 - 19}px`; f.style.backgroundSize = d.img ? 'cover' : '1080% auto'; n.append(f); } }
        else n.append(el('span', { textContent: 'start' }));
        n.onclick = () => go(id); inn.append(n);
      }
      box.append(inn); box.scrollTop = top; box.scrollLeft = left; if (mark && box.clientWidth) { if (mark[0] < left || mark[0] + w > left + box.clientWidth - 32) box.scrollLeft = mark[0] + w / 2 - box.clientWidth / 2; if (mark[1] < top || mark[1] + h > top + box.clientHeight) box.scrollTop = mark[1] + h - box.clientHeight + 30; }
    }

    const mark = s => { let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }; // stands for a genome in the lists of what was tried
    const no = k => +k.tag.replace(/\D/g, ''), next = gen => Math.max(B.seq[gen] || 0, B.kids.filter(k => k.gen === gen).length, ...B.loose.filter(k => k.gen === gen).map(no)) + 1; // a dropped creature's name is not used again, nor that of one in the library
    // an offspring of these two, d is optional. It is not in the family yet, and until it is, the next one can have its name. redo: how many percent of those with nothing useful are bred again, with high variation only. spares: a colour that is useful too (litter.js). With less, the player asks for smaller differences, and hardly any of them is a new ability
    function embryo(b, d, level, { redo = 0, spares } = {}) {
      const pair = mark(b.text) + (d ? '-' + mark(d.text) : ''), no = B.turned[pair] ||= {}; if (B.last && B.last.pair === pair && B.last.key) no[B.last.key] = (no[B.last.key] || 0) + 1; // asking the same parents again turns the last embryo down
      const mum = B.kids.find(k => k.id === b.id), gen = mum ? mum.gen + 1 : 1, tag = letter(gen) + next(gen), line = mum ? mum.line : b.name, name = `${line} ${tag}`;
      const draw = () => { let r; for (let i = 0; i < 4; i++) { const n = B.tries[pair] = (B.tries[pair] || 0) + 1; r = Genetics.breed({ base: b.text, donor: d ? d.text : '', variance: level, attempt: n, memory: no, name: slug(name), donorName: d ? d.name : '' }); if (!B.kids.some(k => k.base === b.id && k.text === r.text)) break; } return r; };
      const r = Litter.best(draw, b.text, level === 'high' ? redo : 0, { spares, turned(r) { if (r.key) no[r.key] = (no[r.key] || 0) + 1; } });
      const how = `Generation ${gen}. ${d && d.id !== b.id ? `${b.name} × ${d.name}` : `Mutation of ${b.name}`}, ${LEVEL[level][0].toLowerCase()} variation.`, k = { id: '', name, tag, line, gen, base: b.id, donor: d && d.id !== b.id ? d.id : null, level, text: r.text, how, blurb: how, view: b.view, float: b.float, plain: app.plain(b) }; B.last = { pair, key: r.key }; keep(); weigh(k); return { k, spontaneous: r.spontaneous };
    }
    function join(k) { // into the family. By now its name may be taken and its parents may have been dropped
      if ([...B.kids, ...B.loose].some(x => x.gen === k.gen && x.tag === k.tag)) { k.tag = letter(k.gen) + next(k.gen); k.name = `${k.line} ${k.tag}`; k.text = k.text.replace(/^genome \S+/m, 'genome ' + slug(k.name)); } if (!any(k.base)) B.pasted.push({ id: k.base, name: k.line, text: k.text, blurb: '', view: k.view, float: k.float, plain: k.plain }); if (k.donor && !any(k.donor)) k.donor = null;
      k.id = 'b' + ++B.count; B.seq[k.gen] = Math.max(B.seq[k.gen] || 0, no(k)); B.kids.push(k); keep(); return k;
    }

    // ---- the library shows what was bred only once it is saved. That does not hang on the tree: whatever is saved stays when the tree loses it
    const shelve = (id, on) => { const k = find(id); if (!k || !k.gen) return; if (on) k.saved = true; else delete k.saved; keep(); }, shelf = () => [...B.kids, ...B.loose].filter(k => k.saved).sort((a, b) => a.id.slice(1) - b.id.slice(1));
    const gone = k => B.loose.includes(k) && !k.saved ? 'It is neither in the family tree nor in the library, so it is lost unless you save it.' : '';
    const part = out => { B.loose.push(...B.kids.filter(k => out.has(k.id) && k.saved)); B.kids = B.kids.filter(k => !out.has(k.id)); if (!any(B.donor)) B.donor = null; };
    function tidy() { const need = new Set([B.donor, ...B.kids.flatMap(k => [k.base, k.donor])]); B.loose = B.loose.filter(k => k.saved || need.has(k.id)); keep(); } // what nobody can reach any more goes when the page starts

    // ---- dropping a creature takes its offspring with it, whichever parent it was to them
    function brood(id) { const out = new Set([id]); for (const k of B.kids) if (out.has(k.base) || out.has(k.donor)) out.add(k.id); out.delete(id); return B.kids.filter(k => out.has(k.id)); } // children always come after their parents in the list
    // It asks first if that takes others with it, or if also has words for what else would be lost with these ids, which are those that the library doesn't have. done gets up, which finds who is left of a creature and those it came from, and the words for what was done
    function drop(id, done, also = () => '') {
      const k = B.kids.find(x => x.id === id); if (!k) return; const L = brood(id), n = L.length, out = new Set([id, ...L.map(x => x.id)]), kept = [k, ...L].some(x => x.saved), more = also(new Set([k, ...L].filter(x => !x.saved).map(x => x.id))), names = L.slice(0, 6).map(x => x.tag).join(', ') + (n > 6 ? ` and ${n - 6} more` : '');
      const away = () => { const was = B.kids, up = i => { while (out.has(i)) i = was.find(x => x.id === i).base; return i; }; B.base = up(B.base); part(out); keep(); done(up, `Dropped ${k.name}${n ? ` and ${n} offspring` : ''}.${k.saved ? ' It is still in the library.' : ''}`); }; if (!n && !more) return away();
      $('drop-t').textContent = `Drop ${k.name}?`; $('drop-w').textContent = [n > 1 ? `All ${n} of its offspring will be dropped as well: ${names}.` : n ? `Its offspring ${names} will be dropped as well.` : '', n && kept && 'What you have saved stays in the library.', more].filter(Boolean).join(' '); $('drop-yes').textContent = n ? `Drop all ${n + 1}` : 'Drop'; $('drop-yes').onclick = () => { $('drop-ask').close(); away(); }; $('drop-ask').showModal(); $('drop-no').focus();
    }

    return { get B() { return B; }, set B(b) { B = b; }, get list() { return all(); }, get shelf() { return shelf(); }, find, any, tree, weigh, embryo, join, shelve, gone, tidy, drop };
  }
  const own = family(id => app.library(id), () => keep()), { find, any, tree, weigh, gone } = own, all = () => own.list, use = b => { own.B = B = b; }, shelve = (id, on) => { own.shelve(id, on); app.refresh(); sync(); };

  // ---- kept in the browser, so that a refresh does not lose it: the family under one name, each picture under its own. Genomes come first; pictures take the room that is left, and a missing one is drawn again (redraw in app.js)
  const KEY = 'genome-viewer-family', PIC = KEY + '-', put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
  let kept = '', timer = 0, full = false; const drawn = new Map(), keep = () => { clearTimeout(timer); timer = setTimeout(save, 150); };
  function save() { // a window only writes what it has changed itself, so that one that merely stands open takes nothing away from another
    clearTimeout(timer); let there; try { there = Object.keys(localStorage).filter(k => k.startsWith(PIC)); } catch { return; } // no storage here, as in some embedded pages
    const L = all(), drop = k => { localStorage.removeItem(k); drawn.delete(k); }, bare = r => ({ ...r, img: undefined }), text = L.length ? JSON.stringify({ ...B, base: null /* it is the creature on the stage, which is another one in each window */, kids: B.kids.map(bare), pasted: B.pasted.map(bare), loose: B.loose.map(bare) }) : '';
    if (text !== kept) {
      if (text.length < kept.length) full = false; const mine = new Set(L.map(r => PIC + r.id)), pics = there.filter(k => mine.has(k)); for (const k of there) if (!mine.has(k)) drop(k); let ok = true; if (text) ok = put(KEY, text); else localStorage.removeItem(KEY);
      while (!ok && pics.length) { pics.splice(0, 8).forEach(drop); full = true; ok = put(KEY, text); } if (ok) kept = text; else tell('There is no room left in the browser. What you breed now is lost when the page is refreshed.', true);
    }
    for (const r of L) { const k = PIC + r.id; if (!full && r.img && drawn.get(k) !== r.img) { if (put(k, r.img)) drawn.set(k, r.img); else full = true; } }
  }
  function read(text) { // null if there is nothing, or nothing that makes sense
    try {
      const s = JSON.parse(text), good = r => r && typeof r.id === 'string' && typeof r.text === 'string' && typeof r.name === 'string', n = { ...blank(), ...s, kids: s.kids.filter(good), pasted: s.pasted.filter(good), loose: Array.isArray(s.loose) ? s.loose.filter(good) : [] }, own = () => [...n.kids, ...n.pasted, ...n.loose], known = id => app.library(id) || own().some(k => k.id === id); if (!own().length) return null;
      for (const k of n.kids) if (!known(k.base)) n.pasted.push({ id: k.base, name: String(k.line || k.name), text: k.text, blurb: '', view: k.view, float: k.float, plain: k.plain }); // an ancestor that has left the library: its first child stands in for it
      n.base = null; if (n.donor && !known(n.donor)) n.donor = null; if (!LEVEL[n.level]) n.level = 'moderate'; for (const r of own()) { const p = localStorage.getItem(PIC + r.id); if (p) { r.img = p; drawn.set(PIC + r.id, p); } } kept = text; return wordless(n);
    } catch { return null; }
  }
  const wordless = n => { for (const k of n.kids) if ('what' in k) { delete k.what; k.blurb = k.how; } return n; }; // families bred earlier carry a sentence on what changed
  const load = () => { try { return read(localStorage.getItem(KEY)); } catch { return null; } };
  function elsewhere(e) { // the same page in another window has changed the family
    if (e.key && e.key.startsWith(PIC)) { const r = all().find(r => PIC + r.id === e.key); if (r && e.newValue && !r.img) { r.img = e.newValue; drawn.set(e.key, r.img); sync(); app.refresh(); } return; } if (e.key !== KEY && e.key !== null || busy || e.newValue === kept) return;
    clearTimeout(timer); const base = B.base; use(load() || { ...blank(), count: B.count, level: B.level }); if (!all().length) kept = ''; app.refresh(); if (any(base)) B.base = base; else shut(); if (!any(app.current()) && app.current() !== 'custom') app.show(app.all()[0].id); else sync();
  }

  // ---- a tap on a creature in the tree puts it on the stage, with its card over the tree. The base waits meanwhile: it comes back unless this one takes its place
  let look = null; const main = () => $('br-main');
  function peek(id) { open(false); look = { id, up: false /* whether it is on the stage yet */, y: look ? look.y : main().scrollTop }; main().dataset.look = ''; sync(); main().scrollTop = 0; $('born-back').focus({ preventScroll: true }); if (app.current() !== id) app.show(id); }
  function shut() { look = null; delete main().dataset.look; }
  function back(y = look.y, on = 'fam-open') { shut(); sync(B.base); main().scrollTop = y; $(on).focus({ preventScroll: true }); if (app.current() !== B.base) app.show(B.base); }

  function sync(now = app.current()) {
    if (look) { if (now === look.id) look.up = true; else if (look.up) shut(); /* the arrows have led on to another one */ } if (any(now) && !look) B.base = now; keep(); // the base is always the creature on the stage, however it came there
    const b = any(B.base), d = any(B.donor), solo = !b || !d || d.text === b.text; parents(['p-base', 'p-donor', 'vars', 'go'], b, d, B.level, k => { B.level = k; sync(); });
    $('br-how').textContent = solo ? d ? 'Base and donor are the same, so the base is copied with one spontaneous change.' : 'The base is copied with one spontaneous change.' : `A copy of ${b.name} with one change that comes from ${d.name}.`;
    $('var-note').textContent = LEVEL[B.level][1];
    const k = any(look ? look.id : now); $('born').hidden = !k || !k.gen && !look; if (k) { $('born-name').textContent = k.name; $('born-how').textContent = [k.how || k.blurb, B.base === k.id && 'It is the base now.', gone(k)].filter(Boolean).join(' '); signs(k); $('as-base').hidden = B.base === k.id; $('as-donor').disabled = B.donor === k.id; $('shelve').hidden = !k.gen; $('shelve').textContent = k.saved ? 'Unsave' : 'Save'; $('drop').hidden = !B.kids.includes(k); }
    $('over').hidden = $('fam-open').hidden = !B.kids.length; tree($('tree'), 92, 112, 104, k && k.id, peek); if (!$('fam-full').hidden) tree($('tree-big'), 168, 240, 204, k && k.id, peek);
  }

  function open(on) { if ($('fam-full').hidden === !on) return; $('fam-full').hidden = !on; if (on) { sync(); $('fam-x').focus(); catchUp(); } else app.touch(); }

  // ---- what changed in an offspring, as icons (change.js). The picture with the clouds is for the film alone: here every body can be seen fully grown. A family bred before there were icons gets them when it is looked at
  let shown = '';
  async function signs(k) {
    if (!k.gen) { shown = ''; $('born-sum').hidden = true; return; } if (shown === k.id || $('breed').hidden) return; shown = k.id; const box = $('born-sum'), b = any(k.base), old = !k.sum || k.sum.v !== Change.V; box.hidden = true; if (old) { if (!b || b.text === k.text) return; /* its parent has left the library, and it stands in for it itself */ await Change.rest(); if (shown !== k.id) return; weigh(k); keep(); }
    Change.box(box, k.sum).hidden = false;
  }
  async function catchUp() { const L = B.kids.filter(k => !k.sum || k.sum.v !== Change.V); for (const k of L) { await Change.rest(); if ($('fam-full').hidden) break; weigh(k); const n = $('tree-big').querySelector(`[data-id="${k.id}"]`); if (n && !n.querySelector('.chg')) n.append(Change.row(k.sum)); } if (L.length) keep(); }

  // ---- what the panel shares with the dialog of Mother (mother.js), which breeds in her own family
  // the boxes of the two parents, how much may vary, and the button that breeds. at: what these are called, pick: is told another level
  function parents([base, donor, vars, go], b, d, level, pick) {
    Picker.face($(base), b); Picker.face($(donor), d, 'None', 'Mutate on its own'); $(donor).querySelector('small').textContent = d ? 'Donor' : 'Donor, optional'; radios($(vars), LEVELS, level, pick); $(go).textContent = !b || !d || d.text === b.text ? 'Mutate' : 'Breed';
  }
  // an offspring of b and d for the family F, with the film of how it came about. joined(k): it is in the family now, and the film begins. still(): whether anyone still waits for it. If not, it is dropped. again: { redo, spares } as in embryo
  async function mate(F, b, d, level, joined, still = () => true, again) {
    const { k, spontaneous } = F.embryo(b, d, level, again); k.img = await app.snap(k); if (!still()) return null; F.join(k); joined(k); await app.birth({ base: b.text, donor: k.donor ? d.text : '', child: k.text, spontaneous, names: [b.name, k.donor ? d.name : '', k.name], sum: k.sum, view: k.view }); return k;
  }
  function see(main, go, born) { const m = $(main), y = e => e.getBoundingClientRect(); if (y($(born)).bottom > y(m).bottom) m.scrollTo({ top: m.scrollTop + y($(go)).top - y(m).top - 12, behavior: app.calm() ? 'auto' : 'smooth' }); } // the panel scrolls to the offspring, from the button on. Only the panel: it may still be on its way back up

  let busy = false; const tell = teller('#br-msg');
  async function go() {
    if (busy) return; busy = true; $('go').disabled = true; tell('Growing an embryo'); await app.wait();
    try {
      const k = await mate(own, any(B.base), any(B.donor), B.level, app.refresh); await app.show(k.id); tell(''); see('br-main', 'go', 'born');
    } catch (e) { tell(e.message, true); }
    busy = false; $('go').disabled = false;
  }

  // ---- choosing a parent
  let menu = null;
  function pick(base) { menu.open({ on: $(base ? 'p-base' : 'p-donor'), title: base ? 'Choose the base' : 'Choose the donor', r: any(base ? B.base : B.donor), text: any(B.base).text, none: !base && B.donor ? 'No donor' : '', stage: base, done: id => { tell(''); if (base) return app.show(id); B.donor = id; sync(); } }); }

  function over() {
    let id = B.base; while (B.kids.some(k => k.id === id)) id = B.kids.find(k => k.id === id).base; const keep = B.pasted.filter(p => p.id === id), loose = [...B.loose, ...B.kids].filter(k => k.saved || k.id === id), level = B.level; shut(); use({ ...blank(), base: id, level, pasted: keep, loose, count: B.count }); tell(''); app.refresh(); app.show(id); sync();
  }

  return {
    find, any, LEVEL, parents, mate, see, get list() { return all(); }, get shelf() { return own.shelf; }, shelve, tidy: own.tidy, close: shut, back() { if (!look) return false; back(); return true; }, sync, full: open, state: () => B, family,
    adopt(r) { const p = B.pasted.find(x => x.text === r.text); if (p) return p.id; const n = { ...r, id: 'p' + ++B.count }; B.pasted.push(n); keep(); return n.id; },
    async init(a, from) {
      app = a; use({ ...blank(), ...(from && Array.isArray(from.kids) ? wordless(from) : load() || {}) }); addEventListener('storage', elsewhere); addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
      menu = Picker.make('pick', 'br-main', 'breeding'); $('p-base').onclick = () => pick(true); $('p-donor').onclick = () => pick(false); $('go').onclick = go;
      $('born-back').onclick = () => back(); $('as-base').onclick = () => { B.base = look.id; back(0, 'p-base'); }; $('as-donor').onclick = () => { if (look) { B.donor = look.id; return back(0, 'p-donor'); } B.donor = app.current(); sync(); $('go').focus(); }; $('shelve').onclick = () => { const k = any(look ? look.id : app.current()); shelve(k.id, !k.saved); }; $('drop').onclick = () => own.drop(look ? look.id : app.current(), (up, said) => { app.refresh(); shut(); tell(said); app.show(B.base); $('go').focus({ preventScroll: true }); }); $('drop-no').onclick = () => $('drop-ask').close(); sure($('over'), () => [...B.kids, ...B.loose].some(k => k.saved) ? 'Clear the tree? Saved ones stay' : `Clear ${B.kids.length} bred creature${B.kids.length > 1 ? 's' : ''}?`, over); $('fam-open').onclick = () => open(true); $('fam-x').onclick = () => { open(false); $('fam-open').focus(); };
    }
  };
})();
