// A Mother is planted: a scene (scene.js) in which a creature climbs onto the mound, curls up as it once was in its egg, and gives all that it is and carries to the earth. Then she grows out of it, slowly and in her own way (bloom.js). The light is that of food.
// What it costs is in womb.js, and where it is possible is up to the biome. Until HIDE nothing of her is there.
const Rooting = (() => {
  const { clamp, lerp, soft } = Kit;
  // the hours of the scene, in seconds. How long it takes to grow her is hers to say
  const CLIMB = [.1, 1.7], CURL = 2.1, ROOT = 5.2, TILT = .34;
  let app;

  // at: the place, high: how high the mound is there. creature: the one that is led. turn: how the camera looks at it, tall: how high she is in the end
  // draw(view, light, dt, root): draws the place from close by, as in gain.js. root: how much of her there is, 0 to 1. map: what Walk.host says. Resolves when she stands there, whenever the player has seen enough
  function play({ at: [x, y], high, creature: c, turn, tall, draw, map }) {
    const from = [c.x, c.y, c.alt || 0], long = ROOT + Bloom.GROWING + 1.6, X = Mother.scene, way = Math.atan2(y - c.y, x - c.x); let gave = false, root = 0, beat = 0;
    return Scene.play({ long, map, end() { X.light = 'food'; }, step(t, dt) {
      const u = soft(...CLIMB, t); if (!gave) { c.x = lerp(from[0], x, u); c.y = lerp(from[1], y, u); c.alt = lerp(from[2], high, soft(.25, .8, u)); c.dir += Math.atan2(Math.sin(way - Roam.head(c)), Math.cos(way - Roam.head(c))) * Math.min(1, 6 * dt); c.v = u < 1 ? 1 : 0; c.w = clamp(c.w + (u < 1 ? dt : -dt) / .3, 0, 1); c.clock += u < 1 ? dt : 0; }
      if (!gave && t >= CURL) { gave = true; Mother.gives(); } root = clamp((t - ROOT) / Bloom.GROWING, 0, 1); X.risen = app.calm() ? 1 : root; const b = Bloom.BEATS.filter(v => root > v).length; if (b > beat) { beat = b; X.flash = Math.max(X.flash, .75); }
    }, paint(t, dt) { // it looks at the creature from close by, and moves away as she comes up
      const T = app.calm() ? t < ROOT ? CURL : long : t, e = soft(ROOT - .4, ROOT + .8 * Bloom.GROWING, T), asp = Kit.$('view').clientWidth / Kit.$('view').clientHeight, big = Math.max(2 * c.size, 1.5 * c.size / asp), wide = Math.max(1.02 * tall, 1.25 * tall / asp), h = lerp(big, wide, e), heat = soft(CURL, CURL + 1.6, T) * (1 - .45 * soft(ROOT + 2, long - 2, T));
      return draw({ at: [x, y, lerp(high + .3 * h, .42 * h, e)], yaw: turn + (app.calm() ? 0 : .22 * soft(0, long, T)), pitch: TILT, high: h }, { strands: null, lamp: [x, y, lerp(high + .3, .5 * tall, e), lerp(2.4, 5.5, e)], glow: .25 + 1.5 * heat + X.flash, purple: 0, dim: .3 * heat }, dt, T < ROOT ? 0 : app.calm() ? 1 : Math.max(.001, root));
    } });
  }
  return { play, init(a) { app = a; } };
})();
