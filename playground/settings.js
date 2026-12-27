// The settings of the game: a page over the map like the status of a creature (status.js), only without a picture. The map waits meanwhile. In the biomes a button with a gear opens it, on the map and in a battle (trek.js).
// A choice counts at once and is kept in this browser. What a level of difficulty changes is written in biome.js (LEVELS).
const Settings = (() => {
  const VIEWS = { // what a biome shows (mode in trek.js)
    senses: { name: 'Senses', note: 'You notice other creatures and food only the way your creature senses them. Land it hasn\u2019t been to lies in mist.' },
    world: { name: 'See All', note: 'An easier mode. You see the whole land and everything on it, even what your creature can\u2019t sense.' }
  };
  const FIGHTS = { // who chooses the moves of the player's creature in a battle (clash in trek.js)
    player: { name: 'You choose', note: 'You choose each attack and defence of your creature.' },
    computer: { name: 'Automatic', note: 'Your creature fights by itself, and you watch. It never flees.' }
  };
  const SETS = { level: ['Difficulty', Biome.LEVELS], view: ['View', VIEWS], fights: ['Fights', FIGHTS] };
  const KEY = 'genome-viewer-settings', now = { level: 'normal', view: 'senses', fights: 'player' }, { el, radios } = Kit;
  try { const kept = JSON.parse(localStorage.getItem(KEY)); for (const id in SETS) if (kept && Object.keys(SETS[id][1]).includes(kept[id])) now[id] = kept[id]; } catch { } // nothing kept yet, or no storage here
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { } };

  function row(id, change) {
    const [label, of] = SETS[id], L = Object.entries(of), box = el('div', { className: 'seg', id: 'st-' + id }), note = el('p', { className: 'st-note', role: 'status' }), words = L.map(([, l]) => el('span', { textContent: l.note })); note.append(...words); // all of them lie in the same place and one is seen, so the page never moves
    const sync = () => { radios(box, L.map(([k, l]) => [k, l.name]), now[id], pick, label); L.forEach(([k], i) => words[i].toggleAttribute('data-on', k === now[id])); }, pick = k => { if (k !== now[id]) { now[id] = k; keep(); change(); } sync(); };
    sync(); return [label, '', 0, '', '', [box, note]];
  }
  // change(): something else was chosen. o: what a page of status.js needs to go back to the map
  function open(change, o) { Status.open({ ...o, name: 'Settings', rows: Object.keys(SETS).map(id => row(id, change)) }); }

  return { open, get level() { return now.level; }, get view() { return now.view; }, get fights() { return now.fights; } };
})();
