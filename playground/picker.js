// Choosing a creature, the same way in every panel: a box with its picture and its name, and behind it a menu with the library, the user's own creatures, and a place to paste a genome.
// Each panel that lets the user choose has a menu of its own, made here, so that they cannot drift apart. In Breeding (the base), Learning and Senses the box shows the creature on the stage, and choosing one puts it there.
const Picker = (() => {
  const all = [];
  const $ = id => document.getElementById(id), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }; let app;

  // a box: r is the creature in it, or null. none stands in place of the picture then, and name in place of its name
  function face(b, r, none = '', name = '') {
    const i = b.querySelector('.th'); i.className = 'th'; i.textContent = ''; i.style.cssText = r ? app.thumb(r) : ''; if (!i.style.backgroundImage) i.classList.add('none'); if (!r) i.append(el('span', { textContent: none })); b.querySelector('strong').textContent = r ? r.name : name;
  }

  // the menu of a panel. id: what its parts are called (id-list, id-text and so on), main: the part of the panel that it takes the place of, back: where its arrow leads
  function make(id, main, back) {
    const box = el('div', { id, className: 'picker', hidden: true }), part = k => $(id + '-' + k); let from = null, take = null, now = null;
    box.innerHTML = `<div class="sub"><button id="${id}-back" class="x" aria-label="Back to ${back}"><svg viewBox="0 0 20 20"><path d="M12.5 4l-6 6 6 6"/></svg></button><h3 id="${id}-t"></h3></div>
      <div class="tabs" role="tablist" aria-label="Where the genome comes from"><button role="tab" id="${id}-tl" aria-controls="${id}-pl">Creatures</button><button role="tab" id="${id}-tt" aria-controls="${id}-pt">Genome text</button></div>
      <div id="${id}-pl" role="tabpanel" aria-labelledby="${id}-tl"><button id="${id}-none" class="pk-none"></button><input id="${id}-find" class="find" type="search" placeholder="Find a creature" aria-label="Find a creature" autocomplete="off"><div id="${id}-list" class="list"></div></div>
      <div id="${id}-pt" class="pk-text" role="tabpanel" aria-labelledby="${id}-tt"><label for="${id}-text">Paste a genome, or edit this one.</label><textarea id="${id}-text" class="code" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea><p id="${id}-msg" class="pk-msg" role="status"></p><button id="${id}-use" class="main">Use this genome</button></div>`;
    $(main).after(box);
    const say = (t, bad) => { part('msg').textContent = t; part('msg').classList.toggle('bad', !!bad); }, list = () => app.fill(part('list'), part('find').value, now, choose);
    function tab(k) { for (const n of ['l', 't']) { const on = n === k; part('t' + n).setAttribute('aria-selected', on); part('t' + n).tabIndex = on ? 0 : -1; part('p' + n).hidden = !on; } }
    function shut() { if (box.hidden) return; box.hidden = true; $(main).hidden = false; if (from) from.focus(); }
    function choose(id) { const f = take; shut(); f(id); }
    async function use() {
      const text = part('text').value; if (!text.trim()) return say('Paste a genome first. It starts with a line such as: genome my-creature lang 3', true); const same = app.all().find(r => r.text.trim() === text.trim()); if (same) return choose(same.id);
      try { Genetics.inspect(text); say('Growing it'); const id = await app.adopt(text); say(''); if (!box.hidden) choose(id); } catch (e) { say(e.message, true); }
    }
    part('back').onclick = shut; part('find').oninput = list; part('use').onclick = use; part('none').onclick = () => choose(null); part('tl').onclick = () => tab('l'); part('tt').onclick = () => tab('t'); part('tl').parentNode.onkeydown = e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const k = part('pl').hidden ? 'l' : 't'; tab(k); part('t' + k).focus(); };
    all.push({ box, main }); return {
      // on: the box that was tapped, r: the creature in it, text: what to edit if there is none, none: the words for choosing nobody, if that is possible, stage: whether it is the creature on the stage, done: is told the id
      open({ on, title, r, text, none, stage, done }) { from = on; take = done; now = r ? r.id : null; box.dataset.stage = stage ? 'yes' : ''; $(main).hidden = true; box.hidden = false; part('t').textContent = title; part('none').hidden = !none; part('none').textContent = none || ''; part('find').value = ''; part('text').value = r ? r.text : text || ''; say(''); tab('l'); list(); part('back').focus(); }
    };
  }
  // the panel was closed: the next time it starts at its beginning
  function shut(panel) { for (const m of all) if (panel.contains(m.box)) { m.box.hidden = true; $(m.main).hidden = false; } }
  return { face, make, shut, init(a) { app = a; } };
})();
