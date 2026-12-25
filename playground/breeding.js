// The Breeding panel: two parents, a level of variation, and the family tree. What was bred or pasted is kept in the browser's local storage.
const Breeding = (() => {
  const $ = id => document.getElementById(id), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
  const LEVEL = { low: ['Low', 'Small differences in the same structures. The number of segments never changes.'], moderate: ['Moderate', 'Clear differences in related structures: proportions, counts, patterns.'], high: ['High', 'New structures and patterns. The body plan itself can change.'] };
  let app, B; const blank = () => ({ base: null, donor: null, level: 'moderate', kids: [], pasted: [], tries: {}, turned: {}, last: null, auto: true, count: 0, seq: {} });
  const find = id => B.kids.find(k => k.id === id) || B.pasted.find(k => k.id === id), any = id => id ? find(id) || app.library(id) : null;
  const letter = g => { let s = ''; for (; g > 0; g = Math.floor((g - 1) / 26)) s = String.fromCharCode(65 + (g - 1) % 26) + s; return s; }, slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // ---- kept in the browser, so that a refresh does not lose it: the family under one name, each picture under its own. Genomes come first; pictures take the room that is left, and a missing one is drawn again (redraw in app.js)
  const KEY = 'genome-viewer-family', PIC = KEY + '-', all = () => [...B.kids, ...B.pasted], put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
  let kept = '', timer = 0, full = false; const drawn = new Map(), keep = () => { clearTimeout(timer); timer = setTimeout(save, 150); };
  function save() { // a window only writes what it has changed itself, so that one that merely stands open takes nothing away from another
    clearTimeout(timer); let there; try { there = Object.keys(localStorage).filter(k => k.startsWith(PIC)); } catch { return; } // no storage here, as in some embedded pages
    const L = all(), drop = k => { localStorage.removeItem(k); drawn.delete(k); }, bare = r => ({ ...r, img: undefined }), text = L.length ? JSON.stringify({ ...B, kids: B.kids.map(bare), pasted: B.pasted.map(bare) }) : '';
    if (text !== kept) {
      if (text.length < kept.length) full = false; const mine = new Set(L.map(r => PIC + r.id)), pics = there.filter(k => mine.has(k)); for (const k of there) if (!mine.has(k)) drop(k); let ok = true; if (text) ok = put(KEY, text); else localStorage.removeItem(KEY);
      while (!ok && pics.length) { pics.splice(0, 8).forEach(drop); full = true; ok = put(KEY, text); } if (ok) kept = text; else tell('There is no room left in the browser. What you breed now is lost when the page is refreshed.', true);
    }
    for (const r of L) { const k = PIC + r.id; if (!full && r.img && drawn.get(k) !== r.img) { if (put(k, r.img)) drawn.set(k, r.img); else full = true; } }
  }
  function read(text) { // null if there is nothing, or nothing that makes sense
    try {
      const s = JSON.parse(text), good = r => r && typeof r.id === 'string' && typeof r.text === 'string' && typeof r.name === 'string', n = { ...blank(), ...s, kids: s.kids.filter(good), pasted: s.pasted.filter(good) }, known = id => app.library(id) || n.kids.some(k => k.id === id) || n.pasted.some(k => k.id === id); if (!n.kids.length && !n.pasted.length) return null;
      for (const k of n.kids) if (!known(k.base)) n.pasted.push({ id: k.base, name: String(k.line || k.name), text: k.text, blurb: '', view: k.view, float: k.float, plain: k.plain }); // an ancestor that has left the library: its first child stands in for it
      if (!known(n.base)) Object.assign(n, { base: null, donor: null, auto: true }); if (n.donor && !known(n.donor)) n.donor = null; if (!LEVEL[n.level]) n.level = 'moderate'; for (const r of [...n.kids, ...n.pasted]) { const p = localStorage.getItem(PIC + r.id); if (p) { r.img = p; drawn.set(PIC + r.id, p); } } kept = text; return wordless(n);
    } catch { return null; }
  }
  const wordless = n => { for (const k of n.kids) if ('what' in k) { delete k.what; k.blurb = k.how; } return n; }; // families bred earlier carry a sentence on what changed
  const load = () => { try { return read(localStorage.getItem(KEY)); } catch { return null; } };
  function elsewhere(e) { // the same page in another window has changed the family
    if (e.key && e.key.startsWith(PIC)) { const r = all().find(r => PIC + r.id === e.key); if (r && e.newValue && !r.img) { r.img = e.newValue; drawn.set(e.key, r.img); sync(); app.refresh(); } return; } if (e.key !== KEY && e.key !== null || busy || e.newValue === kept) return;
    clearTimeout(timer); B = load() || { ...blank(), count: B.count, level: B.level }; if (!B.kids.length && !B.pasted.length) kept = ''; app.refresh(); if (!any(app.current()) && app.current() !== 'custom') app.show(B.base || app.all()[0].id); else sync();
  }

  function face(i, r) { i.className = 'th'; i.textContent = ''; if (r) i.style.cssText = app.thumb(r); else { i.style.cssText = ''; i.classList.add('none'); i.append(el('span', { textContent: 'None' })); } }
  function sync() {
    keep();
    const b = any(B.base), d = any(B.donor), solo = !d || d.text === b.text;
    for (const [id, r] of [['p-base', b], ['p-donor', d]]) { face($(id).querySelector('.th'), r); $(id).querySelector('strong').textContent = r ? r.name : 'Mutate on its own'; }
    $('br-how').textContent = solo ? 'The base is copied with one spontaneous change.' : `A copy of ${b.name} with one change that comes from ${d.name}.`;
    for (const c of $('vars').children) { const on = c.dataset.k === B.level; c.setAttribute('aria-checked', on); c.tabIndex = on ? 0 : -1; } $('var-note').textContent = LEVEL[B.level][1]; $('go').textContent = solo ? 'Mutate' : 'Breed'; $('p-donor').querySelector('small').textContent = d ? 'Donor' : 'Donor, optional';
    const k = B.kids.find(x => x.id === app.current()); $('born').hidden = !k; if (k) { $('born-name').textContent = k.name; $('born-how').textContent = k.how; signs(k); $('as-base').disabled = B.base === k.id; $('as-donor').disabled = B.donor === k.id; }
    $('over').hidden = $('fam-open').hidden = !B.kids.length; tree($('tree'), 92, 112, 104); if (!$('fam-full').hidden) tree($('tree-big'), 168, 240, 204);
  }

  // Every line of descent runs through the base. A donor from outside the tree is a round picture on the child; one inside it gets a dashed line.
  function tree(box, w, h, dx, now = app.current(), go = id => { open(false); app.show(id); }) { // now: the one that is marked, go: what a tap on one does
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
  function open(on) { if ($('fam-full').hidden === !on) return; $('fam-full').hidden = !on; if (on) { sync(); $('fam-x').focus(); catchUp(); } else app.touch(); }

  // ---- what changed in an offspring, as icons (change.js). The picture with the clouds is for the film alone: here every body can be seen fully grown. A family bred before there were icons gets them when it is looked at
  let shown = ''; const weigh = k => { if (k.sum && k.sum.v === Change.V) return; const b = any(k.base); try { k.sum = Change.sum(b.text, k.text); } catch { k.sum = { v: Change.V, icons: [], stats: [] }; } };
  async function signs(k) {
    if (shown === k.id || $('breed').hidden) return; shown = k.id; const box = $('born-sum'), b = any(k.base), old = !k.sum || k.sum.v !== Change.V; box.hidden = true; if (old) { if (!b || b.text === k.text) return; /* its parent has left the library, and it stands in for it itself */ await Change.rest(); if (shown !== k.id) return; weigh(k); keep(); }
    box.replaceChildren(Change.row(k.sum, true)); box.setAttribute('aria-label', 'What changed. ' + Change.words(k.sum)); box.hidden = false;
  }
  async function catchUp() { const L = B.kids.filter(k => !k.sum || k.sum.v !== Change.V); for (const k of L) { await Change.rest(); if ($('fam-full').hidden) break; weigh(k); const n = $('tree-big').querySelector(`[data-id="${k.id}"]`); if (n && !n.querySelector('.chg')) n.append(Change.row(k.sum)); } if (L.length) keep(); }

  let busy = false; const tell = (t, bad) => { $('br-msg').textContent = t; $('br-msg').classList.toggle('bad', !!bad); };
  const mark = s => { let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }; // stands for a genome in the lists of what was tried
  const next = gen => Math.max(B.seq[gen] || 0, B.kids.filter(k => k.gen === gen).length) + 1; // a dropped creature's name is not used again
  // an offspring of these two, d is optional. It is not in the family yet, and until it is, the next one can have its name
  function embryo(b, d, level) {
    const pair = mark(b.text) + (d ? '-' + mark(d.text) : ''), no = B.turned[pair] ||= {}; if (B.last && B.last.pair === pair && B.last.key) no[B.last.key] = (no[B.last.key] || 0) + 1; // asking the same parents again turns the last embryo down
    const mum = B.kids.find(k => k.id === b.id), gen = mum ? mum.gen + 1 : 1, tag = letter(gen) + next(gen), line = mum ? mum.line : b.name, name = `${line} ${tag}`; let r;
    for (let i = 0; i < 4; i++) { const n = B.tries[pair] = (B.tries[pair] || 0) + 1; r = Genetics.breed({ base: b.text, donor: d ? d.text : '', variance: level, attempt: n, memory: no, name: slug(name), donorName: d ? d.name : '' }); if (!B.kids.some(k => k.base === b.id && k.text === r.text)) break; }
    const how = `Generation ${gen}. ${d && d.id !== b.id ? `${b.name} × ${d.name}` : `Mutation of ${b.name}`}, ${LEVEL[level][0].toLowerCase()} variation.`, k = { id: '', name, tag, line, gen, base: b.id, donor: d && d.id !== b.id ? d.id : null, level, text: r.text, how, blurb: how, view: b.view, float: b.float, plain: app.plain(b) }; B.last = { pair, key: r.key }; keep(); weigh(k); return { k, spontaneous: r.spontaneous };
  }
  function join(k) { // into the family. By now its name may be taken and its parents may have been dropped
    if (B.kids.some(x => x.gen === k.gen && x.tag === k.tag)) { k.tag = letter(k.gen) + next(k.gen); k.name = `${k.line} ${k.tag}`; k.text = k.text.replace(/^genome \S+/m, 'genome ' + slug(k.name)); } if (!any(k.base)) B.pasted.push({ id: k.base, name: k.line, text: k.text, blurb: '', view: k.view, float: k.float, plain: k.plain }); if (k.donor && !any(k.donor)) k.donor = null;
    k.id = 'b' + ++B.count; B.seq[k.gen] = Math.max(B.seq[k.gen] || 0, +k.tag.replace(/\D/g, '')); B.kids.push(k); keep(); return k;
  }
  async function go() {
    if (busy) return; busy = true; $('go').disabled = true; tell('Growing an embryo'); await app.wait();
    try {
      const b = any(B.base), d = any(B.donor), { k, spontaneous } = embryo(b, d, B.level); k.img = await app.snap(k); join(k);
      app.refresh(); await app.birth({ base: b.text, donor: k.donor ? d.text : '', child: k.text, spontaneous, names: [b.name, k.donor ? d.name : '', k.name], sum: k.sum, view: k.view }); await app.show(k.id); tell(''); const m = $('br-main'), y = e => e.getBoundingClientRect(); if (y($('born')).bottom > y(m).bottom) m.scrollTo({ top: m.scrollTop + y($('go')).top - y(m).top, behavior: app.calm() ? 'auto' : 'smooth' }); // only the panel scrolls: it may still be on its way back up
    } catch (e) { tell(e.message, true); }
    busy = false; $('go').disabled = false;
  }

  // ---- dropping a creature takes its offspring with it, whichever parent it was to them
  function brood(id) { const out = new Set([id]); for (const k of B.kids) if (out.has(k.base) || out.has(k.donor)) out.add(k.id); out.delete(id); return B.kids.filter(k => out.has(k.id)); } // children always come after their parents in the list
  function drop() {
    const k = B.kids.find(x => x.id === app.current()); if (!k) return; const L = brood(k.id); if (!L.length) return gone(k, []); const n = L.length, names = L.slice(0, 6).map(x => x.tag).join(', ') + (n > 6 ? ` and ${n - 6} more` : '');
    $('drop-t').textContent = `Drop ${k.name}?`; $('drop-w').textContent = n > 1 ? `All ${n} of its offspring will be dropped as well: ${names}.` : `Its offspring ${names} will be dropped as well.`; $('drop-yes').textContent = `Drop all ${n + 1}`; $('drop-yes').onclick = () => { $('drop-ask').close(); gone(k, L); }; $('drop-ask').showModal(); $('drop-no').focus();
  }
  function gone(k, L) {
    const out = new Set([k, ...L].map(x => x.id)), up = id => { while (out.has(id)) id = B.kids.find(x => x.id === id).base; return id; }, next = up(k.id); B.base = up(B.base); if (out.has(B.donor)) B.donor = null;
    B.kids = B.kids.filter(x => !out.has(x.id)); tell(`Dropped ${k.name}${L.length ? ` and ${L.length} offspring` : ''}.`); app.refresh(); app.show(next); $('go').focus({ preventScroll: true });
  }

  const single = id => B.kids.some(k => k.id === id) && !brood(id).length && app.current() !== id; // one that can go without taking others with it, or the creature on the stage
  function remove(id) { if (!single(id)) return false; const k = find(id); if (B.base === id) B.base = k.base; if (B.donor === id) B.donor = null; B.kids = B.kids.filter(x => x !== k); app.refresh(); sync(); return true; }

  // ---- choosing a parent
  let slot = 'base';
  function pick(which) { slot = which; $('br-main').hidden = true; $('pick').hidden = false; $('pick-t').textContent = which === 'base' ? 'Choose the base' : 'Choose the donor'; $('pick-none').hidden = which === 'base' || !B.donor; $('pick-find').value = ''; $('pick-msg').textContent = ''; $('pick-text').value = (any(B[which]) || any(B.base)).text; tab('list'); list(); $('pick-back').focus(); }
  const list = () => app.fill($('pick-list'), $('pick-find').value, B[slot], id => choose(id));
  function back() { $('pick').hidden = true; $('br-main').hidden = false; $('p-' + slot).focus(); }
  function tab(k) { for (const n of ['list', 'text']) { const on = n === k; $('pt-' + n).setAttribute('aria-selected', on); $('pt-' + n).tabIndex = on ? 0 : -1; $('pp-' + n).hidden = !on; } }
  function choose(id) { const was = slot; B[was] = id; if (was === 'base') B.auto = false; tell(''); back(); sync(); if (was === 'base') app.show(id); }
  async function use() {
    const text = $('pick-text').value, bad = t => { $('pick-msg').textContent = t; $('pick-msg').classList.add('bad'); }; if (!text.trim()) return bad('Paste a genome first. It starts with a line such as: genome my-creature lang 3');
    const same = [...B.kids, ...B.pasted, ...app.all()].find(r => r.text.trim() === text.trim()); if (same) return choose(same.id);
    try { Genetics.inspect(text); const r = { ...app.describe(text), id: 'p' + ++B.count }; r.img = await app.snap(r); B.pasted.push(r); app.refresh(); choose(r.id); } catch (e) { bad(e.message); }
  }

  let sure = 0;
  function over() { // the first press asks, the second clears
    const b = $('over'); if (!sure) { b.textContent = `Clear ${B.kids.length} bred creature${B.kids.length > 1 ? 's' : ''}?`; b.classList.add('bad'); sure = setTimeout(calm, 5000); return; } calm();
    let id = B.base; while (B.kids.some(k => k.id === id)) id = B.kids.find(k => k.id === id).base; const keep = B.pasted.filter(p => p.id === id), level = B.level; B = { ...blank(), base: id, auto: false, level, pasted: keep, count: B.count }; tell(''); app.refresh(); app.show(id); sync();
  }
  function calm() { clearTimeout(sure); sure = 0; $('over').textContent = 'Start over'; $('over').classList.remove('bad'); }

  return {
    find, any, LEVEL, get list() { return all(); }, sync, full: open, state: () => B, embryo, join, tree, single, remove,
    open() { if (!any(B.base) || B.auto && !B.kids.length) { const c = app.current(); B.base = any(c) ? c : app.adopt(); B.auto = true; } sync(); } /* until a base is chosen or something is bred, the base follows the stage */,
    adopt(r) { const p = B.pasted.find(x => x.text === r.text); if (p) return p.id; const n = { ...r, id: 'p' + ++B.count }; B.pasted.push(n); keep(); return n.id; },
    async init(a, from) {
      app = a; B = { ...blank(), ...(from && Array.isArray(from.kids) ? wordless(from) : load() || {}) }; addEventListener('storage', elsewhere); addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
      for (const [k, [t]] of Object.entries(LEVEL)) { const b = el('button', { textContent: t }); b.setAttribute('role', 'radio'); b.dataset.k = k; b.onclick = () => { B.level = k; sync(); }; $('vars').append(b); }
      $('vars').onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const K = Object.keys(LEVEL), i = (K.indexOf(B.level) + d + 3) % 3; B.level = K[i]; sync(); $('vars').children[i].focus(); };
      $('p-base').onclick = () => pick('base'); $('p-donor').onclick = () => pick('donor'); $('go').onclick = go; $('pick-back').onclick = back; $('pick-none').onclick = () => choose(null); $('pick-find').oninput = list; $('pick-use').onclick = use;
      $('pt-list').onclick = () => tab('list'); $('pt-text').onclick = () => tab('text'); $('pt-list').parentNode.onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const k = $('pp-list').hidden ? 'list' : 'text'; tab(k); $('pt-' + k).focus(); } };
      $('as-base').onclick = () => { B.base = app.current(); sync(); $('go').focus(); }; $('as-donor').onclick = () => { B.donor = app.current(); sync(); $('go').focus(); }; $('drop').onclick = drop; $('drop-no').onclick = () => $('drop-ask').close(); $('over').onclick = over; $('fam-open').onclick = () => open(true); $('fam-x').onclick = () => { open(false); $('fam-open').focus(); };
    }
  };
})();
