// A short scene that fills the screen, without a word or a button, and that a tap anywhere, Enter, Space or Escape ends early. Nothing on the screen says so.
// What each of them shows is in a file of its own: gain.js and rooting.js. Here is what they have in common: they take the stage from the map, let time pass, and give the stage back.
const Scene = (() => {
  const { $, soft } = Kit, DUSK = .7 /* seconds in which it comes out of the dark. Until then no tap ends it */, SHUT = .35 /* and in which it goes back into the dark when the player has seen enough. That also takes the second of two quick taps, which would send the creature somewhere */;
  let app, S = null;

  // long: seconds. dark: whether it begins in the dark. map: what Walk.host says. step(t, dt): what happens at that time. paint(t, dt): draws it, and returns { g: the layer over the picture, W, H }. end(): it is over, or the player has seen enough, just before the map is back. Resolves after that
  const play = s => new Promise(done => { app.enter({ frame, restore: s.map.lost, skip }); $('stage').dataset.mode = 'scene'; S = { ...s, done, t: 0, shut: null /* seconds since that tap */ }; });
  function skip() { if (S && S.t > DUSK) S.shut ??= 0; }
  const cut = (seconds = 700) => app.veil(seconds, () => paint(0)); // the picture is another one from now on

  function frame(dt) {
    const s = S; if (!s) return; s.t += dt; if (s.shut !== null) s.shut += dt; s.step(s.t, dt); if (s.t < s.long && !(s.shut >= SHUT)) return paint(dt);
    cut(); S = null; s.end(); s.map.back(); s.done();
  }
  function paint(dt) { const s = S; if (!s) return; const { g, W, H } = s.paint(s.t, dt), dark = Math.max(s.dark ? 1 - soft(0, DUSK, s.t) : 0, Math.min(1, (s.shut || 0) / SHUT)); if (dark > 0) { g.globalAlpha = dark; g.fillStyle = '#0b0709'; g.fillRect(0, 0, W, H); g.globalAlpha = 1; } }

  return { play, cut, end() { S = null; } /* the map is left in the middle of it */, get on() { return !!S; }, get t() { return S ? S.t : 0; }, init(a) { app = a; } };
})();
