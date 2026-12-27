// Mother learns the genome of a creature that has fallen: a short scene without words, which fills the screen. Light gathers in the body, its DNA (dna.js) rises out of it, and a light runs over it from one end to the other. Then it sinks into Mother's heart, and she lights up. All of that light is purple, since yellow stands for food (LIGHT in mother.js).
// Every place where that can happen plays it here (trek.js). Whether she knew the genome already is decided in mother.js.
const Gain = (() => {
  const { $, clamp, lerp, soft } = Kit;
  let app, G = null;

  // the hours of the scene, in seconds. Until CUT it shows the body, from then on Mother
  const WAKE = [.3, 1.4], RISE = [.8, 2.4], READ = [2.4, 3.9], GO = [3.8, 4.8], CUT = 4.5, SINK = [4.5, 6.1], HIT = 6.7, END = 7.9, DUSK = .7 /* it comes out of the dark in which the battle has ended */, SHUT = .35 /* and goes back into it when the player has seen enough. That also takes the second of two quick taps, which would send the creature somewhere */;
  const DIM = .5 /* how much darker it is around the light */, TILT = .36 /* how far the camera looks down, in radians */, GAP = .12 /* between the body and the helix over it, in parts of the picture */;

  // text: the genome. body: where it lies: { x, y, turn: which way, size, tall }. draw(view, { strands, lamp, glow, purple, dim }, dt): draws the place from close by, and says how that camera sees it (sight in prowl.js). map: what Walk.host says. Resolves when it is over. skip ends it early: she knows the genome already
  const play = ({ text, body, draw, map }) => new Promise(done => { app.enter({ frame, restore: map.lost, skip }); $('stage').dataset.mode = 'gain'; Mother.scene.light = 'gene'; G = { dna: Dna.view(text), body, draw, map, done, t: 0, home: false, hit: false, shut: null /* seconds since that tap */ }; });
  function end() { G = null; } // the map is left in the middle of it
  function skip() { if (G && G.t > DUSK) G.shut ??= 0; }

  function frame(dt) {
    const g = G; if (!g) return; g.t += dt; if (g.shut !== null) g.shut += dt; Mother.tend(dt); if (!g.home && g.t >= CUT) { app.veil(700, () => paint(g, 0)); g.home = true; } if (!g.hit && g.t >= HIT) { g.hit = true; Mother.scene.flash = 1; }
    if (g.t >= END || g.shut >= SHUT) { app.veil(700, () => paint(g, 0)); Mother.scene.takes = false; Mother.scene.light = 'food'; end(); g.map.back(); g.done(); } else paint(g, dt);
  }
  const shape = () => $('view').clientWidth / $('view').clientHeight, when = g => app.calm() ? g.home ? SINK[1] : RISE[1] : g.t; // without motion both pictures stand still, each at its best moment
  function paint(g, dt) { const { g: G2, W, H } = (g.home ? hers : its)(g, when(g), dt), dark = Math.max(1 - soft(0, DUSK, g.t), Math.min(1, (g.shut || 0) / SHUT)); if (dark > 0) { G2.globalAlpha = dark; G2.fillStyle = '#0b0709'; G2.fillRect(0, 0, W, H); G2.globalAlpha = 1; } }

  // how the helix stands there. k: how long a rung is, z: the height of its lower end, light(i): how bright its rung i is
  const helix = (g, t, [x, y, z], k, light) => Dna.put(g.dna.frame(-1.7 * t - 5 * (1 - soft(...RISE, t)), 0, light), k, [x, y, z + k * (g.dna.n + 1.4) / 2]);
  function gleam(g, [x, y], w, h, a) { if (a < .01) return; g.save(); g.translate(x, y); g.scale(w, h); const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); const L = Mother.LIGHT.gene; f.addColorStop(0, `rgba(${L[1]},${a.toFixed(3)})`); f.addColorStop(.45, `rgba(${L[2]},${(.4 * a).toFixed(3)})`); f.addColorStop(1, `rgba(${L[3]},0)`); g.fillStyle = f; g.fillRect(-1, -1, 2, 2); g.restore(); }
  function its(g, t, dt) { // the body, and what rises out of it
    const { x, y, turn, size, tall } = g.body, asp = shape(), c = Math.cos(TILT), high = Math.max(1.4 * size, .8 * size / asp, 2.2 * tall), gap = GAP * high, n = g.dna.n + 1.4, k = Math.min((1.42 * high / c - tall - gap) / n, .5 * high * asp / 3.5), len = k * n, heat = soft(...WAKE, t), go = clamp((t - GO[0]) / (GO[1] - GO[0]), 0, 1), z = lerp(-len, tall + gap, soft(...RISE, t)) + 2.6 * high * go * go;
    const at = lerp(g.dna.n + 4, -5, clamp((t - READ[0]) / (READ[1] - READ[0]), 0, 1)) /* the rung where the light is */, strands = helix(g, t, [x, y, z], k, i => .15 * heat + .85 * Math.exp(-(((i - at) / 1.5) ** 2)));
    const seen = g.draw({ at: [x, y, .58 * high / c], yaw: side(turn), pitch: TILT, high }, { strands, lamp: [x, y, Math.max(.5 * tall, z + .5 * len), 1.5 * high], glow: 2.2 * heat, purple: 1, dim: DIM * soft(0, 1, t) }, dt), { g: G2, u, spot } = seen, wide = 3.5 * k * u;
    gleam(G2, spot([x, y, .5 * tall]), .8 * size * u, .6 * size * u, .5 * heat * (1 - soft(RISE[0], RISE[1], t))); if (z + len > 0) gleam(G2, spot([x, y, Math.max(0, z) + .5 * Math.min(len, z + len)]), 4 * wide, .75 * Math.min(len, z + len) * c * u, .2); gleam(G2, spot([x, y, z + (g.dna.n - at) * k]), 2.6 * wide, 2.2 * wide, .55 * soft(READ[0], READ[0] + .2, t) * (1 - soft(READ[1] - .2, READ[1], t)));
    if (t > WAKE[0] && t < RISE[1] && Math.random() < dt * 45) { const a = 6.3 * Math.random(); Mother.grain([x + .35 * size * Math.cos(a), y + .35 * size * Math.sin(a), .4 * tall], [x + .3 * wide / u * Math.cos(a), y, Math.max(1.5 * tall, z + len) * (.3 + .7 * Math.random())], 1, .1 * high, .22 * high, 'gene'); }
    return seen;
  }
  const side = turn => { const near = v => Math.atan2(Math.sin(v), Math.cos(v)), a = near(turn - app.cam.yaw); return app.cam.yaw + (Math.abs(a) > Math.PI / 2 ? near(a + Math.PI) : a) + .25; }; // the camera looks at the body from the side, nearly
  function hers(g, t, dt) { // Mother, and what sinks into her
    const x = Mother.scene, [mx, my, mz] = x.mum.heart, r = x.mum.wide || 1, asp = shape(), c = Math.cos(TILT), high = Math.max(x.mum.high, .9 * x.mum.high / asp), e = soft(...SINK, t), n = g.dna.n + 1.4, big = Math.min(1.3 * high / c / n, .4 * high * asp / 3.5), k = lerp(big, 2.3 * r / n, soft(.2, .95, e)) * (1 - soft(HIT, HIT + .4, t)), z = lerp(mz + 1.9 * high, mz, e) - .5 * k * n;
    x.takes = t < HIT; const seen = g.draw({ at: [mx, my, mz + .25 * high], yaw: 0, pitch: TILT, high }, { strands: helix(g, t, [mx, my, z], k, () => .15 + .85 * soft(.7, 1, e)), lamp: [mx, my, z + .5 * k * n, 2.2 * high], glow: .7 + .5 * e + 1.1 * x.flash, purple: .5 /* she keeps her own colours */, dim: DIM * (1 - soft(HIT, END, t)) }, dt), { g: G2, u, spot } = seen, len = k * n * u;
    gleam(G2, spot([mx, my, z + .5 * k * n]), Math.max(14 * k * u, 1.8 * r * u * e), .75 * len, .2); if (g.hit && t < HIT + .6 && Math.random() < dt * 90) { const a = 6.3 * Math.random(); Mother.grain([mx, my, mz], [mx + 3 * r * Math.cos(a), my + 3 * r * Math.sin(a), 0], .9, .8 * r, .8, 'gene'); } return seen;
  }

  return { play, end, get on() { return !!G; }, get now() { return G; }, init(a) { app = a; } };
})();
