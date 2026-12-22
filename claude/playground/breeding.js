// The Breeding panel: two parents, a level of variation, and the family tree of this session.
// Nothing here is stored. The tree lives as long as the page is open.
const Breeding = (() => {
  const $ = id => document.getElementById(id), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; };
  const LEVEL = { low: ['Low', 'Small differences in the same structures. The number of segments never changes.'], moderate: ['Moderate', 'Clear differences in related structures: proportions, counts, patterns.'], high: ['High', 'New structures and patterns. The body plan itself can change.'] };
  let app, B; const blank = () => ({ base: null, donor: null, level: 'moderate', kids: [], pasted: [], tries: {}, turned: {}, last: null, auto: true, count: 0, seq: {} });
  const find = id => B.kids.find(k => k.id === id) || B.pasted.find(k => k.id === id), any = id => id ? find(id) || app.library(id) : null;
  const letter = g => { let s = ''; for (; g > 0; g = Math.floor((g - 1) / 26)) s = String.fromCharCode(65 + (g - 1) % 26) + s; return s; }, slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function face(i, r) { i.className = 'th'; i.textContent = ''; if (r) i.style.cssText = app.thumb(r); else { i.style.cssText = ''; i.classList.add('none'); i.append(el('span', { textContent: 'None' })); } }
  function sync() {
    const b = any(B.base), d = any(B.donor), solo = !d || d.text === b.text;
    for (const [id, r] of [['p-base', b], ['p-donor', d]]) { face($(id).querySelector('.th'), r); $(id).querySelector('strong').textContent = r ? r.name : 'Mutate on its own'; }
    $('br-how').textContent = solo ? 'The base is copied with one spontaneous change.' : `A copy of ${b.name} with one change that comes from ${d.name}.`;
    for (const c of $('vars').children) { const on = c.dataset.k === B.level; c.setAttribute('aria-checked', on); c.tabIndex = on ? 0 : -1; } $('var-note').textContent = LEVEL[B.level][1]; $('go').textContent = solo ? 'Mutate' : 'Breed'; $('p-donor').querySelector('small').textContent = d ? 'Donor' : 'Donor, optional';
    const k = B.kids.find(x => x.id === app.current()); $('born').hidden = !k; if (k) { $('born-name').textContent = k.name; $('born-how').textContent = k.how; $('born-what').textContent = k.what; $('as-base').disabled = B.base === k.id; $('as-donor').disabled = B.donor === k.id; }
    $('over').hidden = $('fam-open').hidden = !B.kids.length; tree($('tree'), 92, 112, 104); if (!$('fam-full').hidden) tree($('tree-big'), 168, 240, 204);
  }

  // Every line of descent runs through the base. A donor from outside the tree is a round picture on the child; one inside it gets a dashed line.
  function tree(box, w, h, dx) {
    const top = box.scrollTop, left = box.scrollLeft; box.textContent = ''; if (!B.kids.length) { box.append(el('p', { textContent: 'Creatures you breed appear here, generation by generation.' })); return; }
    const roots = [...new Set(B.kids.filter(k => !B.kids.some(q => q.id === k.base)).map(k => k.base))], pos = new Map(), dy = h + 34; let x = 0, deep = 0;
    const place = (id, g) => { const kids = B.kids.filter(k => k.base === id); deep = Math.max(deep, g); let at; if (!kids.length) { at = x; x += dx; } else { const a = kids.map(k => place(k.id, g + 1)); at = (a[0] + a.at(-1)) / 2; } pos.set(id, [at, g * dy]); return at; }; roots.forEach(r => place(r, 0));
    const W = x - dx + w, H = deep * dy + h, inn = el('div', { className: 'in' }), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), line = (a, b, c) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'), [ax, ay] = pos.get(a), [bx, by] = pos.get(b), s = by > ay ? [ax + w / 2, ay + h] : [ax + w / 2, ay], y = by > ay ? (s[1] + by) / 2 : Math.min(ay, by) - 14; p.setAttribute('d', `M${s} C${s[0]} ${y} ${bx + w / 2} ${y} ${bx + w / 2} ${by}`); if (c) p.setAttribute('class', c); svg.append(p); };
    inn.style.width = W + 'px'; inn.style.height = H + 'px'; svg.setAttribute('aria-hidden', 'true'); inn.append(svg); const now = app.current(); let mark = null;
    for (const [id, [px, py]] of pos) {
      const r = any(id), k = B.kids.find(q => q.id === id), i = el('i', { className: 'th' }), n = el('button', { className: 'node' }, i, el('b', { textContent: k ? k.tag : r.name })); i.style.cssText = app.thumb(r); n.dataset.id = id; n.style.cssText = `left:${px}px;top:${py}px;width:${w}px;height:${h}px`; n.setAttribute('aria-label', r.name + (k ? '. ' + k.how + ' ' + k.what : ', first of its line')); if (id === now) { n.setAttribute('aria-current', 'true'); mark = [px, py]; }
      if (k) { const d = any(k.donor); n.append(el('span', { textContent: d ? '× ' + (B.kids.includes(d) ? d.tag : d.name) : 'mutation' }), el('em', { textContent: k.what })); line(k.base, id); if (d && pos.has(d.id)) line(d.id, id, 'd'); else if (d) { const f = el('i', { className: 'dn' }); f.style.cssText = app.thumb(d) + `;top:${w * .75 - 19}px`; f.style.backgroundSize = d.img ? 'cover' : '1080% auto'; n.append(f); } }
      else n.append(el('span', { textContent: 'start' }));
      n.onclick = () => { full(false); app.show(id); }; inn.append(n);
    }
    box.append(inn); box.scrollTop = top; box.scrollLeft = left; if (mark && box.clientWidth) { if (mark[0] < left || mark[0] + w > left + box.clientWidth - 32) box.scrollLeft = mark[0] + w / 2 - box.clientWidth / 2; if (mark[1] < top || mark[1] + h > top + box.clientHeight) box.scrollTop = mark[1] + h - box.clientHeight + 30; }
  }
  function full(on) { if ($('fam-full').hidden === !on) return; $('fam-full').hidden = !on; if (on) { sync(); $('fam-x').focus(); } else app.touch(); }

  let busy = false; const tell = (t, bad) => { $('br-msg').textContent = t; $('br-msg').classList.toggle('bad', !!bad); };
  async function go() {
    if (busy) return; busy = true; $('go').disabled = true; tell('Growing an embryo'); await app.wait();
    try {
      const b = any(B.base), d = any(B.donor), pair = b.text + '|' + (d ? d.text : ''), no = B.turned[pair] ||= {}; if (B.last && B.last.pair === pair && B.last.key) no[B.last.key] = (no[B.last.key] || 0) + 1; // asking the same parents again turns the last embryo down
      const mum = B.kids.find(k => k.id === B.base), gen = mum ? mum.gen + 1 : 1, no1 = B.seq[gen] = Math.max(B.seq[gen] || 0, B.kids.filter(k => k.gen === gen).length) + 1, tag = letter(gen) + no1, // a dropped creature's name is not used again
         line = mum ? mum.line : b.name, name = `${line} ${tag}`; let r;
      for (let i = 0; i < 4; i++) { const n = B.tries[pair] = (B.tries[pair] || 0) + 1; r = Genetics.breed({ base: b.text, donor: d ? d.text : '', variance: B.level, attempt: n, memory: no, name: slug(name), donorName: d ? d.name : '' }); if (!B.kids.some(k => k.base === b.id && k.text === r.text)) break; }
      const how = `Generation ${gen}. ${d && d.id !== b.id ? `${b.name} × ${d.name}` : `Mutation of ${b.name}`}, ${LEVEL[B.level][0].toLowerCase()} variation.`, what = r.change + '.' + (r.inside ? ' The change is inside the body, so it does not show from outside.' : '');
      const k = { id: 'b' + ++B.count, name, tag, line, gen, base: b.id, donor: d && d.id !== b.id ? d.id : null, level: B.level, text: r.text, how, what, blurb: how + ' ' + what, view: b.view, float: b.float, plain: app.plain(b) }; B.last = { pair, key: r.key };
      k.img = await app.snap(k); B.kids.push(k); app.refresh(); await app.show(k.id); tell(''); if ($('born').getBoundingClientRect().bottom > $('br-main').getBoundingClientRect().bottom) $('go').scrollIntoView({ block: 'start', behavior: app.calm() ? 'auto' : 'smooth' });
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
    find, get list() { return [...B.kids, ...B.pasted]; }, sync, full, state: () => B,
    open() { if (!any(B.base) || B.auto && !B.kids.length) { const c = app.current(); B.base = any(c) ? c : app.adopt(); B.auto = true; } sync(); } /* until a base is chosen or something is bred, the base follows the stage */,
    adopt(r) { const p = B.pasted.find(x => x.text === r.text); if (p) return p.id; const n = { ...r, id: 'p' + ++B.count }; B.pasted.push(n); return n.id; },
    async init(a, kept) {
      app = a; B = { ...blank(), ...(kept && Array.isArray(kept.kids) ? kept : {}) };
      for (const [k, [t]] of Object.entries(LEVEL)) { const b = el('button', { textContent: t }); b.setAttribute('role', 'radio'); b.dataset.k = k; b.onclick = () => { B.level = k; sync(); }; $('vars').append(b); }
      $('vars').onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const K = Object.keys(LEVEL), i = (K.indexOf(B.level) + d + 3) % 3; B.level = K[i]; sync(); $('vars').children[i].focus(); };
      $('p-base').onclick = () => pick('base'); $('p-donor').onclick = () => pick('donor'); $('go').onclick = go; $('pick-back').onclick = back; $('pick-none').onclick = () => choose(null); $('pick-find').oninput = list; $('pick-use').onclick = use;
      $('pt-list').onclick = () => tab('list'); $('pt-text').onclick = () => tab('text'); $('pt-list').parentNode.onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const k = $('pp-list').hidden ? 'list' : 'text'; tab(k); $('pt-' + k).focus(); } };
      $('as-base').onclick = () => { B.base = app.current(); sync(); $('go').focus(); }; $('as-donor').onclick = () => { B.donor = app.current(); sync(); $('go').focus(); }; $('drop').onclick = drop; $('drop-no').onclick = () => $('drop-ask').close(); $('over').onclick = over; $('fam-open').onclick = () => full(true); $('fam-x').onclick = () => { full(false); $('fam-open').focus(); };
    }
  };
})();
