// The settings of the game: a small panel over a map, which waits meanwhile. In the biomes a button with a gear opens it (trek.js).
// A choice counts at once and is kept in this browser. What a level of difficulty changes is written in biome.js (LEVELS).
const Settings = (() => {
  const $ = id => document.getElementById(id), KEY = 'genome-viewer-settings', now = { level: 'normal' }; let told = null;
  try { const kept = JSON.parse(localStorage.getItem(KEY)); if (kept && Object.keys(Biome.LEVELS).includes(kept.level)) now.level = kept.level; } catch { } // nothing kept yet, or no storage here
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { } };

  function sync() {
    const L = Object.entries(Biome.LEVELS); Prowl.map.radios($('st-level'), L.map(([k, l]) => [k, l.name]), now.level, pick, 'Difficulty');
    $('st-note').replaceChildren(...L.map(([k, l]) => { const s = document.createElement('span'); s.textContent = l.note; s.toggleAttribute('data-on', k === now.level); return s; })); // all four lie in the same place and one is seen, so the panel never changes its size
  }
  function pick(k) { if (k !== now.level) { now.level = k; keep(); if (told) told(k); } sync(); chosen().focus(); }
  const chosen = () => $('st-level').querySelector('[aria-checked=true]');

  // change(level): a level was chosen. after(): the panel is closed
  function open(change, after) { const d = $('st'); told = change; sync(); $('st-x').onclick = end; d.onclick = e => { if (e.target === d) end(); }; /* beside the panel */ d.onclose = () => { told = null; after(); }; d.showModal(); chosen().focus(); }
  function end() { if ($('st').open) $('st').close(); }

  return { open, end, get on() { return $('st').open; }, get level() { return now.level; } };
})();
