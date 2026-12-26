// The settings of the game: a page over the map like the status of a creature (status.js), only without a picture. The map waits meanwhile. In the biomes a button with a gear opens it (trek.js).
// A choice counts at once and is kept in this browser. What a level of difficulty changes is written in biome.js (LEVELS).
const Settings = (() => {
  const KEY = 'genome-viewer-settings', now = { level: 'normal' }, el = (t, p) => Object.assign(document.createElement(t), p);
  try { const kept = JSON.parse(localStorage.getItem(KEY)); if (kept && Object.keys(Biome.LEVELS).includes(kept.level)) now.level = kept.level; } catch { } // nothing kept yet, or no storage here
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { } };

  // change(level): a level was chosen. o: what a page of status.js needs to go back to the map
  function open(change, o) {
    const L = Object.entries(Biome.LEVELS), box = el('div', { className: 'seg', id: 'st-level' }), note = el('p', { id: 'st-note', role: 'status' }), words = L.map(([, l]) => el('span', { textContent: l.note })); note.append(...words); // all four lie in the same place and one is seen, so the page never moves
    const sync = () => { Prowl.map.radios(box, L.map(([k, l]) => [k, l.name]), now.level, pick, 'Difficulty'); L.forEach(([k], i) => words[i].toggleAttribute('data-on', k === now.level)); }, pick = k => { if (k !== now.level) { now.level = k; keep(); change(k); } sync(); box.querySelector('[aria-checked=true]').focus({ preventScroll: true }); };
    sync(); Status.open({ ...o, name: 'Settings', rows: [['Difficulty', '', 0, '', '', [box, note]]] });
  }

  return { open, get level() { return now.level; } };
})();
