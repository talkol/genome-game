// Levels of detail: the same creature as several bodies, from all its points down to a few, so that a small picture of it costs little.
// All levels of a creature share one skeleton, so a pose made for one fits every other and the level can change in the middle of a step.
// No interface here and nothing about the map: whoever draws a creature asks for the level that suits its size on the screen. Also runs in Node.
const Detail = (() => {
  // share: of the points along and around every part (opts.lod in body.js). from: how long the creature is on the screen, in dots of the picture, for it to be worth it
  const LEVELS = [{ share: 1, from: 520 }, { share: .5, from: 190 }, { share: .28, from: 70 }, { share: .12, from: 0 }], LAST = LEVELS.length - 1;
  // the level for a creature that is so many dots long. now: the level it has, which it keeps until the size is clearly past the border, or it would flicker between two
  function pick(dots, now) { let i = LEVELS.findIndex(l => dots >= l.from); if (now !== undefined && i !== now) { if (i < now && dots < LEVELS[now - 1].from * 1.15) i = now; else if (i > now && dots > LEVELS[now].from * .85) i = now; } return i; }
  // the bodies of one creature. build(share): makes one, which takes a moment, so it happens only when a level is asked for the first time
  function set(build) {
    const got = []; return { got, has: i => !!got[i], get: i => got[i] ||= build(LEVELS[i].share),
      near(i) { for (let d = 0; d <= LAST; d++) for (const j of [i + d, i - d]) if (got[j]) return j; return -1; } }; // the closest level that is ready
  }
  const of = (text, look, curl) => set(share => Body.build(Genome.develop(Genome.parse(text), { curl }), { ...look, lod: share })); // the bodies of a genome in that drawing style. curl: in the pose that shows it best
  // makes what is missing of these sets, a little between two pictures, so that whatever is on the screen goes on moving. The finest level is made only when someone comes so close. wait(): lets a picture pass, told(share): how far it is, still(): whether anyone still waits for it. Says whether all of it is there
  async function make(sets, wait, told, still) {
    const todo = [...new Set(sets)].flatMap(s => LEVELS.map((_, i) => [s, i])).filter(([s, i]) => i && !s.has(i)); let since = performance.now(), rest = 12;
    for (const [i, [s, l]] of todo.entries()) { if (performance.now() - since > rest) { told(i / todo.length); const t = performance.now(); await wait(); if (!still()) return false; since = performance.now(); rest = Math.max(12, (since - t) / 2); } s.get(l); } told(1); return true;
  }
  return { LEVELS, LAST, pick, set, of, make };
})();
if (typeof module !== 'undefined') module.exports = Detail;
