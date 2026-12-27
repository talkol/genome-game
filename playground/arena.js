// The staging of a battle: puts two bodies into one world, true to size, and works out where they have to stand and when they have to start
// so that the part that strikes meets the other body at the moment of the hit. Poses come from clips (see player.js). No interface; also runs in Node.
// The world has x to the right, z up and the ground at 0. Side 0 stands on the left and side 1 on the right.
const Arena = (() => {
  const { clamp, lerp, ease, dot, facing } = typeof module !== 'undefined' ? require('./kit.js') : Kit, FULL = 45 /* the damage, in hundredths of the other's health, at which a shove is at its hardest */, D = Math.PI / 180;
  // a turn and a shift in three rows of four
  const mul = (a, b) => { const o = Array(12); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) o[4 * i + j] = a[4 * i] * b[j] + a[4 * i + 1] * b[4 + j] + a[4 * i + 2] * b[8 + j] + (j === 3 ? a[4 * i + 3] : 0); return o; }, app = (m, p) => [0, 4, 8].map(i => m[i] * p[0] + m[i + 1] * p[1] + m[i + 2] * p[2] + m[i + 3]);
  const back = m => { const t = [m[3], m[7], m[11]], o = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0]; for (let i = 0; i < 3; i++) o[4 * i + 3] = -(o[4 * i] * t[0] + o[4 * i + 1] * t[1] + o[4 * i + 2] * t[2]); return o; };
  const about = (z, y, x) => { const a = Math.cos(z), b = Math.sin(z), c = Math.cos(y), d = Math.sin(y), e = Math.cos(x), f = Math.sin(x); return [a * c, a * d * f - b * e, a * d * e + b * f, 0, b * c, b * d * f + a * e, b * d * e - a * f, 0, -d, c * f, c * e, 0]; }, shift = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];

  function skinOf(body) { // some points of the skin, each with the bones it hangs on
    const { data, stride } = body, all = [...['solid', 'clear'].map(k => body.lists[k])], total = all[0].length + all[1].length, step = Math.max(1, Math.floor(total / 700)), skin = [];
    for (let i = 0; i < total; i += step) { const o = (i < all[0].length ? all[0][i] : all[1][i - all[0].length]) * stride; skin.push([data[o], data[o + 1], data[o + 2], 12 * Math.round(data[o + 16]), 12 * Math.round(data[o + 17]), 12 * Math.round(data[o + 18]), data[o + 20], data[o + 21], data[o + 22]]); } return skin;
  }
  function actor(rec, result, body, side) {
    const { rig, els } = body, skin = skinOf(body), strikes = result.moves.filter(m => m.kind === 'attack'), size = strikes.length ? strikes[0].clip.size : result.body.length;
    return { rec, result, body, rig, els, n: rig.count, side, size, skin, swims: strikes.some(m => m.clip.place === 'water'), loose: Player.loose(rig), bones: new Float32Array(3840), world: null, face: side ? 0 : Math.PI, at: [0, 0], alt: 0, track: null, shove: null, fall: null, limp: null, wet: false, gape: 0, lips: undefined, state: null, w: 0, silk: null, tied: false, tie: 0, daze: 0, lift: null };
  }
  function clear(a) { a.track = a.shove = a.fall = a.limp = a.fling = a.state = a.lift = null; a.w = a.gape = a.tie = a.daze = 0; a.tied = false; a.at = [0, 0]; a.alt = 0; a.face = a.side ? 0 : Math.PI; }

  // puts a body into the pose it has T seconds into the shot. time and idle: the clock and the strength of its idle movement, dt: seconds since the last frame, null for a look ahead
  function pose(a, T, time = 0, idle = 0, dt = null) {
    const u = a.fall === null ? -1 : T - a.fall; if (u <= 0) return act(a, T, time, idle, dt); // alive
    const GO = .22, B = limp(a), k = ease(u / GO); if (k >= 1) { a.w = 0; a.state = null; a.gape = .45; } else { act(a, T, time, 0, dt); a.gape = lerp(a.gape, .45, k); } if (k >= 1) return B.put(u, a.bones), a; // dead
    const L = B.put(u, a.last ||= new Float32Array(a.bones.length)); for (let i = 0; i < 12 * a.n; i++) a.bones[i] = lerp(a.bones[i], L[i], k); return a; // the strength leaves its joints
  }
  function limp(a) { // the fall of a dead body, see limp.js
    if (a.limp && a.limp.from === a.fall) return a.limp; const gap = 1 / 40, at = T => Float32Array.from(act(a, T).bones), before = at(a.fall - gap), now = at(a.fall), v = a.shove && a.fall > a.shove.t0 ? a.shove.far / a.size : 0;
    return a.limp = Object.assign(Limp.fall({ els: a.els, before, now, gap, skin: a.skin, size: a.size, wet: a.wet, push: clamp(5 * v, -.9, .9), fling: a.fling }), { from: a.fall });
  }
  function act(a, T, time = 0, idle = 0, dt = null) {
    const { rig, body, track: k } = a; let play = null, go = [0, 0, 0]; a.w = a.gape = 0; a.state = null; let X = null;
    if (k && T >= k.t0) {
      const c = k.clip, len = k.long ?? Player.length(c), t = T - k.t0, s = Player.at(c, k.long ? Math.min(t, len) * k.pace /* a step that goes on and on */ : Math.min(t, len + Player.REST - .002), a.n); a.w = ease(t / .28) * (1 - ease((t - len - .3) / .5)); if (k.part) { s.go = s.go.map(v => v * k.part); s.off = s.off.map(v => v * k.part); if (k.stay) s.root = s.root.map((v, i) => i < 2 ? .25 * v : v); } a.state = s; go = s.go.slice(); if (k.pass && t > k.pass.at) { const p = k.pass; if (p.back) go[0] = p.from - .5 * (go[0] - p.from); go[1] += p.side * ease((t - p.at) / .55); } if (dt) a.loose.step(s, dt); a.gape = (s.mouth || 0) * a.w; a.lips = s.lips; play = { ...s, w: a.w, size: c.size, shell: c.tuck, loose: dt === null ? null : a.loose };
      const g = k.aim ? ease((t - k.aim.from) / (k.aim.to - k.aim.from)) * (1 - ease((t - k.aim.until) / .5)) : 0;
      if (g > .001) { // reach up or down by bending the joints between the part that strikes and the trunk, and hold the trunk where it was
        const o = 12 * k.aim.anchor, A = Array.from(rig.pose(time, idle, { ...play, loose: null }).subarray(o, o + 12)), q = s.angles.slice(); for (const [i, v] of k.aim.turns) q[i] += v * g; play.angles = q; X = mul(A, back(rig.pose(time, idle, play).subarray(o, o + 12)));
      }
    }
    const raw = X ? rig.pose(time, idle * (1 - a.w), play) : rig.pose(time, idle, play); let dx = 0, tip = 0, roll = 0, turn = 0;
    if (a.shove && T > a.shove.t0) { const u = T - a.shove.t0, v = a.shove; dx = v.far * ease(u / .13) * (1 - .4 * ease((u - .18) / .6)); tip = v.spin * Math.sin(u * 13) * Math.exp(-u * 4.5); } // knocked back
    if (a.daze && idle) { const k = a.daze * (1 - a.w) * Math.min(1, 2 * idle); tip += .035 * k * Math.sin(1.9 * time); roll = .05 * k * Math.sin(1.3 * time + 1); turn = .09 * k * Math.sin(1.1 * time); } // it sways, with its head spinning
    let raised = 0; if (a.lift) { const v = a.lift, u = T - v.hit, f = Powers.rise(u, a.wet); raised = v.high * f * (1 + .06 * Math.sin(4.6 * u)); tip += f * v.spin * (.5 + Math.sin(2.1 * u)); roll += f * .16 * Math.sin(1.7 * u + 1); if (a.wet && v.deep) raised -= v.deep * (u < 0 ? ease((u + Powers.DROP(true)) / Powers.DROP(true)) ** 2 : 1 - ease(u / 1.5)); else if (u > 0 && u < .26 && !v.dead) raised += .09 * v.high * Math.sin(Math.PI * u / .26); } // in the grip of another: up, held there, and down

    const c = body.center, h = c[2] - body.ground, z = about(a.face + turn, 0, 0), g = app(z, go); if (k && k.hop) { const t = T - k.t0, j = k.hop; g[2] += j.high * ease((t - j.at + j.time) / j.time) * (1 - ease((t - j.at - .06) / j.time)); } let W = mul(mul(shift(a.at[0] + g[0] + dx, a.at[1] + g[1], a.alt + g[2] + h + raised), z), mul(about(0, tip, roll), shift(-c[0], -c[1], -c[2]))); if (X) W = mul(W, X);
    const put = () => { a.world = W; const B = a.bones; for (let i = 0; i < a.n; i++) { const o = 12 * i; for (let r = 0; r < 12; r += 4) { const x = W[r], y = W[r + 1], w = W[r + 2]; for (let j = 0; j < 4; j++) B[o + r + j] = x * raw[o + j] + y * raw[o + 4 + j] + w * raw[o + 8 + j] + (j === 3 ? W[r + 3] : 0); } } }; put();
    if (play) { const dip = -.07 * a.size - points(a).reduce((m, p) => Math.min(m, p[2]), 1e9); if (dip > 0) { W = mul(shift(0, 0, dip), W); put(); } } // no move pushes a body into the ground
    return a;
  }
  const spot = (a, i, f) => app(a.world, a.rig.tip(i, f)); // where a point of a segment is
  const worn = (B, s, q = s) => { const p = [0, 0, 0]; for (let j = 0; j < 3; j++) { const w = s[6 + j], o = s[3 + j]; if (w) for (let i = 0; i < 3; i++) p[i] += w * (B[o + 4 * i] * q[0] + B[o + 4 * i + 1] * q[1] + B[o + 4 * i + 2] * q[2] + B[o + 4 * i + 3]); } return p; }, points = a => a.skin.map(s => worn(a.bones, s)); // where a point of the skin is, or one beside it that moves along
  // the skin itself, for an exact touch: the first place a line along x at height z and depth y meets it, coming from the side the attacker is on
  function surface(a, dir) {
    const { data, stride, lists } = a.body, B = a.bones, n = data.length / stride, at = new Float32Array(3 * n); for (let v = 0; v < n; v++) for (let j = 0, o = v * stride; j < 3; j++) { const w = data[o + 20 + j]; if (!w) continue; const b = 12 * Math.round(data[o + 16 + j]); for (let i = 0; i < 3; i++) at[3 * v + i] += w * (B[b + 4 * i] * data[o] + B[b + 4 * i + 1] * data[o + 1] + B[b + 4 * i + 2] * data[o + 2] + B[b + 4 * i + 3]); }
    return (y, z) => { let best = null; for (const L of [lists.solid, lists.clear]) for (let i = 0; i < L.length; i += 3) { const p = 3 * L[i], q = 3 * L[i + 1], r = 3 * L[i + 2], pz = at[p + 2] - z, qz = at[q + 2] - z, rz = at[r + 2] - z; if (pz < 0 && qz < 0 && rz < 0 || pz > 0 && qz > 0 && rz > 0) continue; const py = at[p + 1] - y, qy = at[q + 1] - y, ry = at[r + 1] - y; if (py < 0 && qy < 0 && ry < 0 || py > 0 && qy > 0 && ry > 0) continue; const d = (qy - py) * (rz - pz) - (ry - py) * (qz - pz); if (!d) continue; const u = (py * (pz - rz) - (ry - py) * -pz) / d, v = ((qy - py) * -pz + py * (qz - pz)) / d; if (u < 0 || v < 0 || u + v > 1) continue; const x = at[p] + u * (at[q] - at[p]) + v * (at[r] - at[p]); if (best === null || dir * x < dir * best) best = x; } return best; };
  }
  const span = (P, i) => { let a = 1e9, b = -1e9; for (const p of P) { if (p[i] < a) a = p[i]; if (p[i] > b) b = p[i]; } return [a, b]; };
  const float = a => .3 * a.size; // how high something that swims hangs above the bottom

  // ---- waiting, face to face
  const STAND = -.16; // seen a little from one side
  function standoff(A, B, arena) {
    for (const a of [A, B]) { clear(a); a.wet = arena === 'water'; if (a.wet && a.swims) a.alt = float(a); pose(a, 0); } const gap = .16 * (A.size + B.size), [, r] = span(points(A), 0), [l] = span(points(B), 0); A.at = [-gap / 2 - r, 0]; B.at = [gap / 2 - l, 0]; for (const a of [A, B]) pose(a, 0);
    const P = [...points(A), ...points(B)]; return { t: 1e9, end: 1e9, then: P, base: middle(P), scale: reach(P), yaw: STAND };
  }
  const middle = P => [0, 1, 2].map(i => { const [a, b] = span(P, i); return (a + b) / 2; }), reach = P => { const c = middle(P); return Math.max(...P.map(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))); };

  const mind = a => worn(a.bones, [0, 0, 0, a.body.mind.id * 12, 0, 0, 1, 0, 0], a.body.mind.p); // where its brain is
  // how the other body stands when it is hit. Something that dodges in time has left; something that dodges too late is still there
  function answer(B, d) {
    const slip = !!(d && (d.scroll || d.turn || d.rise || d.repeat)), dl = d ? Player.length(d) : 0; let ready = .5 * dl; if (slip) { const far = u => { const s = Player.at(d, u * dl, B.n); return Math.hypot(...s.go.map((v, i) => v + s.off[i])); }; let m = 0; for (let i = 0; i <= 20; i++) m = Math.max(m, far(i / 20)); for (let i = 0; i <= 20; i++) if (far(i / 20) > .7 * m) { ready = i / 20 * dl; break; } } return { slip, dl, ready, held: !!d && !slip };
  }
  // when each of them starts, so that the blow falls H seconds into the attack
  function begin(A, B, H, d, { slip, held, ready }, out) {
    const lead = out.slays ? .9 : .55; let t0 = lead, b0 = null; if (d) { const early = held ? ready : ready + .05; if (slip && out.landed) b0 = t0 + H + .04; else { b0 = t0 + H - early; if (b0 < lead - .1) { t0 += lead - .1 - b0; b0 = lead - .1; } } } A.track.t0 = t0; B.track = d ? { clip: d, t0: b0, part: slip && out.landed ? out.down === B.side ? .12 : .35 : 0 } : null; return { t0, b0, hit: t0 + H }; // a dodge that comes too late does not get far
  }
  // ---- an attack from a distance: a blast at the mind, or a grip that lifts the other and throws it down. Nobody has to touch anybody: there is only a gap to keep between them
  function afar(A, B, out, arena) {
    clear(A); clear(B); const c = out.attack.move.clip, d = out.defence && out.defence.move.clip, len = Player.length(c), H = c.hit * len, lift = c.fx.type === 'lift', dir = A.side ? -1 : 1, wet = arena === 'water', ratio = B.size / A.size, foe = answer(B, d); for (const a of [A, B]) { a.wet = wet; if (wet && a.swims) a.alt = float(a); }
    A.track = { clip: c, t0: 0 }; pose(A, H); pose(B, 0); const P = points(B), [x0, x1] = span(P, 0), [y0, y1] = span(P, 1), [z0, z1] = span(P, 2), [a0, a1] = span(points(A), 0), gap = .34 * A.size + (lift ? .16 : .1) * Math.min(B.size, 3 * A.size); A.at = [dir > 0 ? x0 - gap - a1 : x1 + gap - a0, 0]; if (wet && A.swims) A.alt += clamp((z0 + z1) / 2 - A.alt, -.1 * A.size, 1.5 * A.size);
    const { t0, b0, hit } = begin(A, B, H, d, foe, out), q = Math.min(1, out.part / FULL), spot = [(x0 + x1) / 2 - (out.landed || foe.slip ? 0 : dir * .75 * (x1 - x0)), (y0 + y1) / 2], high = Math.min(.55 * B.size, .4 * B.size + .5 * A.size) * (1 - .4 * (out.blocked || 0) / 100);
    if (lift) { if (out.landed) B.lift = { hit, high, deep: wet ? .92 * z0 : 0, dead: out.down === B.side, spin: .2 * dir }; } else if (out.damage) B.shove = { t0: hit + .03, far: dir * B.size * .02, spin: .05 + .09 * q }; else if (!foe.slip) B.shove = null;
    if (out.down === B.side) B.fall = hit + .16; const fell = B.fall !== null, end = Math.max(t0 + len + .5, d ? b0 + foe.dl * .9 : 0, hit + (lift ? 1.9 : 1.6), fell ? hit + (wet ? 3 : 2.3) : 0); for (const a of [A, B]) if (a.track) a.loose = Player.loose(a.rig).use(a.track.clip);
    const head = (pose(B, t0), mind(B)), at = (pose(B, hit), lift ? [spot[0], y0, .3 * (z1 - z0)] : out.landed ? mind(B) : head), see = (a, T) => points(pose(a, T)), top = lift && out.landed ? see(B, hit - .4) : [], face = see(B, hit).filter(p => Math.hypot(...p.map((v, i) => v - at[i])) < Math.max(.55 * A.size, 2.2 * B.body.mind.r)), me = [...see(A, t0 + .3 * H), ...see(A, hit)], near0 = P => P.filter(p => Math.hypot(p[0] - spot[0], p[1] - spot[1]) < .9 * B.size + .9 * A.size), all = [...me, ...see(B, t0), ...near0(see(B, hit)), ...top], then = [...all, ...see(A, end), ...near0(see(B, hit + .4)), ...near0(see(B, end))]; // whoever jumps far away may leave the picture
    // first the attacker alone, while it gathers its strength, then the two of them until it is over
    const near = thin([...see(A, hit), ...(lift ? see(B, hit + .3) : face)]), both = thin(all), wide = thin(then), sides = T => [thin(see(A, T)), thin(see(B, T))], track = [[.1, thin(see(A, t0)), sides(t0)], [t0 + .3 * H, thin(see(A, t0 + .3 * H)), sides(t0 + .3 * H)], [t0 + .52 * H, both], [hit + .05, both], ...(out.landed && !fell ? [[hit + .75, near, sides(hit + .75)]] : [[hit + .6, wide]])];
    pose(A, 0); pose(B, 0); return { t0, hit, end, dir, at, track, close: 3, still: both, then, base: middle(then), scale: reach(then), pitch: .05, yaw: -dir * (.3 + .3 * clamp(Math.log2(ratio) / 4, 0, 1)), ratio, short: 0, kind: 'mind', aimed: 0, slip: foe.slip, power: { lead: H, spot, r: Math.max(.3 * (x1 - x0), .5 * (y1 - y0), .25 * A.size), tall: z1 - z0, high, head } };
  }
  // a confused creature starts its attack, and strikes itself. It does so where they face each other. Returns when that is
  function oops(s, a, out, T) {
    const c = out.attack.move.clip, hit = T + (c.hit ?? c.fx.at ?? .5) * Player.length(c), way = a.side ? 1 : -1; a.track = { clip: c, t0: T, part: .08, stay: 1 }; a.loose = Player.loose(a.rig).use(c); pose(a, hit); s.dir = way; s.oops = { a, hit, at: mind(a), damage: out.backPart, way }; a.shove = { t0: hit, far: way * a.size * .06, spin: .2 }; pose(a, T); if (out.down === a.side) a.fall = hit + .2; return hit;
  }

  // ---- one of them runs for it, and the other comes after it. The picture begins when both are on their way already, so nobody has to turn round first. Either it gets out of reach, or the other catches up with it
  const AHEAD = .4; // so many seconds before the picture begins they have set out
  function away(A, B, out, arena) {
    clear(A); clear(B); const dir = A.side ? -1 : 1, wet = arena === 'water', to = Math.atan2(-.3, -dir), u = [Math.cos(to), Math.sin(to)] /* away from where the other stood, and a little towards the viewer */, on = p => p[0] * u[0] + p[1] * u[1], see = (a, T) => points(pose(a, T)), edge = (a, T, i) => span(see(a, T).map(p => [on(p)]), 0)[i] /* how far its back (0) or its front (1) has got */;
    const hit = out.landed ? 1.5 : 2, end = hit + 1.2, ratio = B.size / A.size, giant = ratio > 3, gap = .16 * (A.size + Math.min(B.size, 3 * A.size)), far = clamp(1.2 * A.size + .4 * B.size, 0, 4 * A.size);
    const run = (a, m, long, far, own = 0) => { // far: how far it gets until the hit, or further at that much of its own pace. Returns its speed, before part makes that exact
      a.wet = wet; if (wet && a.swims) a.alt = float(a); if (!m) return; if (m.params.air && !m.params.land && !wet) a.alt = .5 * a.size; const c = m.clip, [x, y] = c.heading || [-1, 0], v = Math.hypot(...Player.at(c, 1, a.n).go) || 1e-6, pace = Math.max(own, clamp(far / hit / v, .7 - own, 3)); a.face = to - Math.atan2(y, x); a.track = { clip: c, t0: -AHEAD, long: long + AHEAD, pace, part: own && pace === own ? 1 : far / hit / v / pace }; return v * pace;
    }; run(A, out.attack.move, out.landed ? end + 1 : hit, far);
    if (!giant) {
      const v = run(B, out.chase, out.landed ? .8 * hit : hit, out.landed ? .4 * far : far + .85 * gap), rear = edge(A, 0, 0); let front = edge(B, 0, 1);
      if (!out.landed) { const more = (edge(A, hit, 0) - rear + .85 * gap - edge(B, hit, 1) + front) / v / hit; B.track.part += more; front += more * v * AHEAD; } /* its front is there just in time, however its legs stand then */ const k = rear - gap - front; B.at = [k * u[0], k * u[1]];
    } else { // of a giant there is only a foot to see down there. It stands behind the small one that gets away, or comes down there from afar. In water it is the mouth, and the small one swims in front of that
      run(B, out.landed ? null : out.chase, hit, far + 2 * gap, .6); const T = out.landed ? 0 : end, P = see(B, T), swims = wet && A.swims, mid = middle(P)[1], low = P.filter(p => p[2] < 3 * A.size && p[1] <= mid), f = (swims || !low.length ? P : low).reduce((m, p) => on(p) > on(m) ? p : m), m = middle(see(A, T)), k = edge(A, T, 0) - (out.landed ? gap : .15 * gap) - on(m);
      B.at = [m[0] + k * u[0] - f[0], m[1] + k * u[1] - f[1]]; if (swims) A.alt = Math.max(A.alt, A.alt + f[2] - m[2]); else if (wet && B.swims) B.alt -= clamp(f[2] - m[2], 0, span(P, 2)[0]); // it comes down to what crawls on the bottom
    }
    if (!out.landed) A.shove = { t0: hit, far: -dir * .03 * A.size, spin: .06 };
    const times = [0, .5 * hit, hit, end], view = L => { const P = L.map(T => see(A, T)), M = P.map(middle); return thin([...P.flat(), ...L.flatMap(T => see(B, T)).filter(p => !giant || M.some(m => Math.hypot(...p.map((v, i) => v - m[i])) < 2 * A.size))]); }, track = (giant ? [times, times] : times.map(T => [T])).map((L, i) => [times[i], view(L)]) /* the camera goes with the two of them. In front of a giant it stands still, and shows of that only what comes near */, then = track.flatMap(t => t[1]);
    for (const a of [A, B]) if (a.track) a.loose = Player.loose(a.rig).use(a.track.clip); pose(A, 0); pose(B, 0); return { t0: 0, hit, end, dir, at: middle(points(A)), track, close: 2.5, still: thin(then), then, base: middle(then), scale: reach(then), pitch: .05, yaw: -dir * .2, ratio, short: 0, kind: 'flight', aimed: 0, slip: false };
  }

  // ---- one attack. out: what Fight.act returned. Sets both actors up and returns the times and the views
  function stage(A, B, out, arena) {
    if (out.attack.flees) return away(A, B, out, arena); if (/psi|lift/.test(out.attack.move.clip.fx.type)) return afar(A, B, out, arena); clear(A); clear(B); const c = out.attack.move.clip, d = out.defence && out.defence.move.clip, len = Player.length(c), fx = c.fx, H = (fx.at ?? c.hit ?? .5) * len + (fx.type === 'spray' ? .28 : 0), dir = A.side ? -1 : 1, wet = arena === 'water', small = Math.min(A.size, B.size), ratio = B.size / A.size;
    for (const a of [A, B]) { a.wet = wet; if (wet && a.swims) a.alt = float(a); } A.track = { clip: c, t0: 0 }; pose(A, H);
    // which way it strikes: some bite or spray with the far end, and then have to turn their back
    const L = A.rig.tip(fx.from, fx.end ?? 1); if (fx.type === 'spray' ? fx.end !== 0 : /hit|poison/.test(fx.type) && L[0] - (A.body.center[0] + A.state.off[0]) > .12 * A.size) { A.face += Math.PI; pose(A, H); }
    const foe = answer(B, d), { slip, dl, held, ready } = foe; if (d) B.loose.use(d); if (held) { B.track = { clip: d, t0: 0 }; pose(B, ready); } else pose(B, 0); let Q = points(B); let [low, high] = span(Q, 2); const [near, far] = dir > 0 ? span(Q, 0) : span(Q, 0).reverse(), deep = Math.abs(far - near);
    // the point of the attacker that has to arrive
    let tip = spot(A, fx.from, fx.end ?? 1), skin = points(A); const front = () => skin.reduce((m, p) => dir * p[0] > dir * m[0] ? p : m); let kind = 'touch';
    if (fx.type === 'spray') { tip = [tip[0] + dir * .72 * Math.min(fx.reach, 1) * A.size, tip[1], tip[2] - .1 * A.size * Math.min(fx.reach, 1)]; kind = 'far'; } else if (fx.type === 'zap') { const f = front(); tip = [f[0] + dir * .16 * A.size, f[1], f[2]]; kind = 'far'; } else if (fx.type === 'squeeze') { const [a, b] = span(skin, 1), w = b - a; if (B.size < 1.1 * w) { tip = middle(skin); kind = 'coil'; } else tip = front(); }
    // the height it meets the other body at: its own if that is possible. Swimmers rise or sink to it, others bend
    let aimed = 0; const inside = z => clamp(z, low + .12 * (high - low), high - .1 * (high - low)), free = wet && A.swims, lift = z => { const [m] = span(skin, 2); A.alt = Math.max(A.alt - m + .01 * A.size, A.alt + z - tip[2]); };
    if (free) lift(lerp(low, high, .55)); else if (wet && B.swims) { let under = low; if (held) { pose(B, 0); under = Math.min(low, span(points(B), 2)[0]); pose(B, ready); } /* arms that are raised now hang down again later */ const d = Math.max(Math.min(.02 * B.size, .4 * A.size) - under, tip[2] - lerp(low, high, .55)); B.alt += d; low += d; high += d; } else if (!/zap|squeeze/.test(fx.type) && Math.abs(inside(tip[2]) - tip[2]) > .02 * small) { const was = spot(A, fx.from, fx.end ?? 1); A.track.aim = bend(A, fx, H, inside(tip[2]) - tip[2]); pose(A, H); const now = spot(A, fx.from, fx.end ?? 1); tip = tip.map((v, i) => v + now[i] - was[i]); aimed = now[2] - was[2]; }
    // what is still too low jumps, or drifts up in water; under water the other body can also hang where it is struck
    if (!free && kind !== 'coil') { const want = Math.min(wet ? 9 : 1.6, (lerp(low, high, B.size > 2 * A.size ? .1 : .2) - tip[2]) / A.size) * A.size, m = low + .5 * Math.max(0, high - low); if (want > .04 * A.size) { const high = Math.min(want, m); A.track.hop = { high, at: H, time: Math.min(.9 * H + .1, .34 * Math.max(1, Math.sqrt(high / A.size))) }; tip = [tip[0], tip[1], tip[2] + A.track.hop.high]; } }
    if (wet && (free || !B.swims) && B.size < A.size * (B.swims ? 9 : .6)) { const t = free ? tip[2] + A.alt - float(A) : tip[2]; if (t > high) B.alt += t - lerp(low, high, .55); }
    pose(A, H); if (free) { tip = [tip[0], tip[1], tip[2] + A.alt - float(A)]; } if (held) pose(B, ready); else pose(B, 0); Q = points(B); skin = points(A);
    // where on the other body: from the points of its skin that face the attacker at that height, the one that lets the two overlap least
    let hitAt, off = [0, 0]; if (kind === 'coil') { hitAt = middle(Q); off = [hitAt[0] - tip[0], hitAt[1] - tip[1]]; } else {
      const band = Math.max(.05 * (high - low), .015 * B.size), R = Q.filter(p => Math.abs(p[2] - tip[2]) < band), pool = R.length > 5 ? R : Q.slice().sort((p, q) => Math.abs(p[2] - tip[2]) - Math.abs(q[2] - tip[2])).slice(0, 24), cell = .05 * B.size, map = new Map(), key = (y, z) => Math.round(y / cell) * 4096 + Math.round(z / cell);
      for (const p of Q) for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(p[1] + i * cell, p[2] + j * cell), v = map.get(k); if (v === undefined || dir * p[0] < v) map.set(k, dir * p[0]); }
      const wide = span(Q, 1), by0 = ratio > 2.2 ? lerp(wide[0], wide[1], .25) : 0, order = pool.map(p => [dir * p[0] - dir * near + .7 * Math.abs(p[1] - by0), p]).sort((p, q) => p[0] - q[0]), n = Math.min(14, order.length); let best = 1e9; for (let i = 0; i < n; i++) {
        const [cost, p] = order[Math.floor(i / n * Math.min(order.length, 3 * n))], ox = p[0] - tip[0], oy = p[1] - tip[1], over = []; for (const s of skin) { const v = map.get(key(s[1] + oy, s[2])); if (v !== undefined) { const e = dir * (s[0] + ox) - v; if (e > 0) over.push(e); } } over.sort((x, y) => y - x); const e = Math.max(0, (over[Math.floor(.012 * skin.length)] || 0) - .1 * small), v = cost + 1.6 * e; if (v < best) { best = v; hitAt = p; off = [ox - dir * Math.min(e, .3 * small), oy]; }
      }
      if (ratio > 2.2) { // on something far larger the net of points is too coarse: feel along its skin, first on the side that faces the viewer
        const ray = surface(B, dir), few = skin.filter((p, i) => i % 29 === 0), list = []; for (let i = 0; i < 40; i++) { const y = lerp(wide[0], wide[1], ((i >> 1) + .5) / 20), x = ray(y, tip[2] + (i & 1 ? .22 * A.size : 0)); if (x !== null) list.push([dir * x - dir * near + .7 * Math.abs(y - by0), x, y]); } list.sort((p, q) => p[0] - q[0]); let best = 1e9;
        for (const [cost, x, y] of list.slice(0, 4)) { let e = 0; for (const s of few) { const h = ray(s[1] + y - tip[1], s[2] + (A.track.hop ? A.track.hop.high : 0)); if (h !== null) e = Math.max(e, dir * (s[0] + x - tip[0] - h)); } e = Math.max(0, e - .08 * A.size); if (cost + 1.6 * e < best) { best = cost + 1.6 * e; hitAt = [x, y, tip[2]]; off = [x - tip[0] - dir * Math.min(e, .3 * small), y - tip[1]]; } }
      } else if (B.size > .4 * A.size) { const ray = surface(B, dir), y0 = hitAt[1], gap = dir * hitAt[0] - dir * (off[0] + tip[0]); for (const y of [y0, .5 * y0, 0, 1.3 * y0]) { const x = ray(y, tip[2]); if (x === null || Math.abs(x - hitAt[0]) > .5 * B.size) continue; hitAt = [x, y, tip[2]]; off = [x - tip[0] - dir * gap, y - tip[1]]; break; } }
    }
    if (kind === 'touch' && Math.abs(hitAt[2] - tip[2]) > .4 * A.size) { // hardly anything to strike at this height: go for the nearest part of the other body, however far up that is
      const n = Q.reduce((m, q) => Math.abs(q[2] - tip[2]) < Math.abs(m[2] - tip[2]) ? q : m), p = [n[0], n[1], Math.max(n[2], tip[2])], up = Math.max(0, p[2] - tip[2]), high = (A.track.hop ? A.track.hop.high : 0) + up; A.track.hop = { high, at: H, time: Math.min(.9 * H + .1, .34 * Math.max(1, Math.sqrt(high / A.size))) }; tip = [tip[0], tip[1], tip[2] + up]; hitAt = p; off = [p[0] - tip[0], p[1] - tip[1]];
    }
    A.at = off; const { t0, b0, hit } = begin(A, B, H, d, foe, out);
    // a miss stops short of the skin, and a dodge has to clear it
    let short = 0; if (!out.landed) { pose(A, hit); pose(B, hit); const P = points(B), t = kind === 'touch' ? [spot(A, fx.from, fx.end ?? 1)] : [hitAt], gap = Math.min(...P.map(p => Math.hypot(...p.map((v, i) => v - t[0][i])))), want = (slip ? .1 : .24) * small + .02 * A.size; if (gap < want || !slip) short = Math.max(0, slip ? want - gap : want); A.at = [off[0] - dir * short, off[1]]; if (!slip && B.size < 6 * A.size) B.shove = { t0: hit - .12, far: dir * .07 * B.size, spin: .05 * dir }; }
    else if (out.damage) { const q = Math.min(1, out.part / FULL), m = clamp(Math.pow(A.result.body.mass / B.result.body.mass, .3), .08, 1.6); B.shove = { t0: hit, far: dir * B.size * (.02 + .16 * q) * Math.min(1.3, m), spin: (A.side ? 1 : 1) * .16 * q * Math.min(1, m) }; }
    if (c.swoop) A.track.pass = { at: H, from: Player.at(c, H, A.n).go[0], back: ratio > 1.8, side: ratio > 1.8 ? 0 : (A.side ? -1 : 1) * -.6 * (span(skin, 1)[1] - span(skin, 1)[0]) - (A.side ? -1 : 1) * .5 * (span(Q, 1)[1] - span(Q, 1)[0]) }; // a swoop flies on past the other, or turns back from something large
    if (out.back) A.shove = { t0: hit + .06, far: -dir * A.size * .08, spin: .1 };
    const dead = i => out.down === i; if (dead(B.side)) B.fall = hit + (out.slays ? .06 : .16); if (out.slays && !wet) { if (B.shove) B.shove.far *= .3; const k = clamp(Math.pow(A.result.body.mass / B.result.body.mass, .3), .6, 1.15); B.fling = { at: hitAt, r: .34, v: [dir * .12 * k, (hitAt[1] < 0 ? -1 : 1) * .8 * k, 1.35 * k] }; } if (dead(A.side)) A.fall = hit + .3; const end = Math.max(t0 + len + .5, d ? b0 + dl * .9 : 0, hit + 1.15, B.fall !== null || A.fall !== null ? hit + (wet ? 3 : out.slays ? 3 : 2.3) : 0);
    for (const a of [A, B]) if (a.track) { a.loose = Player.loose(a.rig).use(a.track.clip); }
    // what the camera has to hold: the attacker on its way, then both. Of something far bigger only what is near the hit
    const see = (a, T) => points(pose(a, T)), lim = A.size * (ratio <= 3 ? 1.4 * ratio + .5 : Math.max(1.8, 3.6 - .5 * (ratio - 3))), by = P => P.filter(p => Math.hypot(...p.map((v, i) => v - hitAt[i])) < lim), first = [...see(A, t0), ...see(A, t0 + .3 * H), ...by(see(B, t0))], then = [...(c.dash || c.swoop ? [] : see(A, t0 + .5 * H)), ...see(A, t0 + .85 * H), ...see(A, hit), ...[.18, .34, .5, .75].flatMap(t => see(A, Math.min(end, hit + t))), ...(c.swoop ? see(A, end - .4) : []), ...by(see(B, hit)), ...by(see(B, Math.min(end, hit + .5))), ...(B.fall !== null ? by(see(B, end)) : []), ...(A.fall !== null ? see(A, end) : [])];
    // Two bodies side by side leave little room for either, so the camera closes in on the attacker: on all of it while it draws back, then on the part that strikes, with most of its body, and the place it hits. After a blow it stays with the two of them; to show a miss, a dodge or a fall it draws back. Beside a giant it keeps more distance, or nobody could tell what is being struck
    const giant = clamp(Math.log2(ratio) / 3 - .4, 0, 1), within = (P, q, r) => P.filter(p => Math.hypot(...p.map((v, i) => v - q[i])) < r * A.size), coil = kind === 'coil', part = (T, r) => { const P = see(A, T), q = spot(A, fx.from, fx.end ?? 1), far = P.map(p => Math.hypot(...p.map((v, i) => v - q[i]))), most = [...far].sort((x, y) => x - y)[Math.floor(.6 * (far.length - 1))]; r = coil ? 1e9 : Math.max(r * A.size, most); return P.filter((p, i) => far[i] <= r); }, struck = T => within(see(B, T), hitAt, coil ? 2 : .26 + 1.1 * giant), wind = u => part(t0 + u * H, .9);
    const fell = B.fall !== null || A.fall !== null, blow = [...part(hit - .08, .38), ...part(hit, .38), ...struck(hit), hitAt], after = [...blow, ...part(hit + .45, .38), ...struck(hit + .45)], wide = thin(then), soon = !out.landed || fell, back = hit + (fell ? .3 : .04);
    // the third of each view: both bodies at that moment, for the camera to lean towards the other one
    const sides = T => [thin(see(A, T)), thin(see(B, T))], there = [thin([...see(A, hit - .12), ...see(A, hit)]), thin(see(B, hit))], track = [[.1, thin(first)], [t0 + .2 * H, thin([...wind(.1), ...wind(.3)]), sides(t0 + .2 * H)], [t0 + .65 * H, thin([...wind(.5), ...wind(.7)]), sides(t0 + .65 * H)], [hit - Math.min(.02, .05 * H), thin(blow), there], ...(out.slays ? [[back, thin(blow), there], [back + .45, wide], [hit + 1.4, wide], [end - .2, thin([...see(B, end), ...see(A, end).filter(p => Math.hypot(p[0] - hitAt[0], p[1] - hitAt[1]) < .8 * B.size)])]] /* in the end it looks at the one that is dead */ : soon ? [[back, thin(blow), there], [back + .45, wide]] : [[hit + .12, thin(blow), there], [hit + .5, thin(after), sides(hit + .45)]])], still = soon ? wide : thin([...see(A, hit), ...struck(hit)]);
    pose(A, 0); pose(B, 0); return { t0, hit, end, dir, at: hitAt, track, close: 2.8 - 1.3 * giant, still, then, base: middle(then), scale: reach(then), pitch: kind === 'coil' ? .5 : 0, yaw: -dir * (.26 + .4 * clamp(Math.log2(ratio) / 4, 0, 1)), ratio, short, kind, aimed, slip: !!slip };
  }

  // which joints to turn, and how far, to move the striking part up or down by rise
  function bend(A, fx, H, rise) {
    const { els, rig } = A, S = rig.spine, path = []; let h = els[fx.from]; for (; h.ch.host; h = h.prev || h.host) path.push(h.id); /* h: the segment of the trunk that carries it */ const limb = path.length > 2 || path.length && rig.front >= 0 && h.k >= rig.front && h.k <= rig.back, turns = []; let anchor, most = 26, total = 95;
    if (limb) { for (const i of path) turns.push(3 * i, 3 * i + 1); anchor = h.id; most = 38; total = 200; }
    else if (rig.back >= 0 && h.k > rig.back) { for (let k = rig.back + 1; k <= h.k; k++) turns.push(3 * S[k]); anchor = S[rig.back]; } else { const a = rig.front >= 0 ? rig.front : Math.floor(S.length * .4); for (let k = h.k + 1; k <= a; k++) turns.push(3 * S[k]); anchor = S[a]; }
    const aim = { anchor, turns: turns.map(i => [i, 0]), from: .12 * H, to: .82 * H, until: H + .12 }; if (!turns.length) return null; A.track.aim = aim; const z = () => { pose(A, H); return spot(A, fx.from, fx.end ?? 1)[2]; }, z0 = z(); let good = aim.turns.map(t => t[1]), least = Math.abs(rise), stride = 1;
    for (let it = 0; it < 9; it++) { let now = z(), left = rise - (now - z0); if (Math.abs(left) < least) { least = Math.abs(left); good = aim.turns.map(t => t[1]); } else if (it) { aim.turns.forEach((t, i) => { t[1] = good[i]; }); stride *= .45; now = z(); left = rise - (now - z0); } if (least < .01 * A.size || stride < .15) break; const J = aim.turns.map(t => { t[1] += 2; const v = (z() - now) / 2; t[1] -= 2; return v; }), sum = J.reduce((s, v) => s + v * v, 0) + 1e-9 * A.size * A.size; aim.turns.forEach((t, i) => { t[1] = clamp(t[1] + stride * clamp(J[i] * left / sum, -14, 14), -most, most); }); const all = aim.turns.reduce((s, t) => s + Math.abs(t[1]), 0); if (all > total) aim.turns.forEach(t => { t[1] *= total / all; }); } aim.turns.forEach((t, i) => { t[1] = good[i]; }); return aim;
  }

  // ---- the camera: where to look and from how far to hold the given points. deep: 1, or 0 for a flat camera, to which what is further away looks no smaller
  function frame(P, yaw, pitch, asp, free = 1, deep = 1) {
    const { right: rt, up, back: bk } = facing(yaw, pitch), pad = 1.1, ty = Math.tan(13 * D) * Math.max(asp, 1) / asp, tx = ty * asp, q = P.map(p => [dot(rt, p), dot(up, p), dot(bk, p)]), m = [0, 1, 2].map(i => { const [a, b] = span(q, i); return (a + b) / 2; }); let dist = 0;
    for (const p of q) dist = Math.max(dist, Math.abs(p[0] - m[0]) * pad / tx + deep * (p[2] - m[2]), Math.abs(p[1] - m[1]) * pad / ty / free + deep * (p[2] - m[2])); return { at: [0, 1, 2].map(i => rt[i] * m[0] + up[i] * m[1] + bk[i] * m[2]), dist, rt, up, bk, ty, deep };
  }
  // of many points only the outermost, which are all that a frame depends on
  const WAYS = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(y => [-1, 0, 1].map(z => [x, y, z]))).filter(d => d.some(v => v)).flatMap(d => [d, d.map((v, i) => v * (i ? .45 : 1))]), thin = P => P.length ? [...new Set(WAYS.map(d => { let m = null, k = -1e9; for (const p of P) { const v = d[0] * p[0] + d[1] * p[1] + d[2] * p[2]; if (v > k) { k = v; m = p; } } return m; }))] : P;
  // a view of the attacker opens towards the other body, to show some of it as well: by a fifth of its width, by up to a third where less than a third of the other would be seen (of a giant: a strip a quarter as wide as the view), and no further than its far end. Room that is left behind the attacker is used first, so that on a wide screen nobody gets much smaller for it. A, B: points of the two; dir: where the other one is, along x
  const MORE = .2, MOST = .34;
  function lean(f, [A, B], dir, asp, far) {
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], c = dir * f.rt[0], way = c < 0 ? -1 : 1, tx = f.ty * asp, half = f.dist * tx, m = dot(f.rt, f.at), z = dot(f.bk, f.at), need = p => way * (dot(f.rt, p) - m) + f.deep * tx * (dot(f.bk, p) - z), [near, end] = span(B.map(p => [need(p)]), 0);
    const more = Math.min(1, 1.6 * Math.abs(c)) * Math.max(0, Math.min(1.04 * end - half, clamp(near + Math.min(.35 * (end - near), .5 * half) - half, 2 * MORE * half, 2 * MOST * half))), spare = Math.max(0, half - 1.1 * Math.max(...A.map(p => -way * (dot(f.rt, p) - m) + f.deep * tx * (dot(f.bk, p) - z)))), slide = Math.min(more, .7 * spare), wider = Math.min(more - slide, Math.max(0, 2 * tx * (far - f.dist)));
    return { ...f, dist: f.dist + wider / 2 / tx, at: f.at.map((v, i) => v + f.rt[i] * way * (slide + wider / 2)) };
  }
  // the way of the camera through a shot: from view to view, with the corners rounded off
  function ride({ track, close, dir }, T, view, asp) { // close: it comes no closer than that many times
    const F = track.map(([, P]) => view(P)), wide = Math.max(F[0].dist, F.at(-1).dist); track.forEach(([, , both], i) => { F[i].dist = Math.max(F[i].dist, wide / close); if (both) F[i] = lean(F[i], both, dir, asp, Math.max(wide, F[i].dist)); }); const L = F.map(f => Math.log(f.dist)); const at = [0, 0, 0]; let log = 0, sum = 0; for (let j = -4; j <= 4; j++) { const t = T + j * .06, w = 1 + Math.cos(Math.PI * j / 5); let i = 0; while (i < track.length - 2 && t > track[i + 1][0]) i++; const k = clamp((t - track[i][0]) / Math.max(track[i + 1][0] - track[i][0], 1e-3), 0, 1); for (let q = 0; q < 3; q++) at[q] += w * lerp(F[i].at[q], F[i + 1].at[q], k); log += w * lerp(L[i], L[i + 1], k); sum += w; }
    return { ...F[0], at: at.map(v => v / sum), dist: Math.exp(log / sum) };
  }
  // everything the renderer needs for one moment of a shot. yaw and pitch come on top of those of the shot; free: the part of the height that is not covered by bars and buttons
  function shot(s, T, { yaw = 0, pitch = .13, asp = 1.5, all, free = 1, low = 0, zoom = 1, pan = [0, 0], calm = false, flat = false }) {
    const y = yaw + s.yaw; pitch = Math.min(1.35, pitch + (s.pitch || 0)); const view = P => frame(P, y, pitch, asp, free, flat ? 0 : 1), v = s.track && !calm ? ride(s, T, view, asp) : view(s.still || s.then), dist = v.dist * zoom, un = dist * v.ty; let a = -1e9, b = 1e9, r = 0;
    for (const q of all) for (const p of points(q)) { const e = p.map((x, i) => x - v.at[i]), z = e[0] * v.bk[0] + e[1] * v.bk[1] + e[2] * v.bk[2]; if (z > a) a = z; if (z < b) b = z; r = Math.max(r, Math.hypot(...p.map((x, i) => x - s.base[i]))); }
    return { cam: { yaw: y, pitch, dist, at: v.at, pan: [pan[0] * un, pan[1] * un + un * low] }, opt: { full: v.dist, scale: s.scale, base: s.base, reach: Math.min(1.05 * r, 3.5 * s.scale), near: Math.max(.03 * dist, dist - a - .3 * s.scale), far: dist - b + .4 * s.scale } };
  }
  // the marks over the picture: what each clip brings along, bubbles under water, and blood from the wound, as much as the share of its health that was lost. A miss draws none
  // ---- silk round a body that is tied up: rings of thread, a few at a time, round the main body only (not the neck, the head or the tail), and ropes over its back that are stuck to the ground on both sides.
  // Every point of a ring hangs on a segment, so the silk moves with the body. The feet of the ropes stay where they are
  function threads(a) {
    if (a.silk) return a.silk; const els = a.els, R = Player.rnd, root = els.filter(e => !e.ch.host), wide = (q, f) => { f *= 3; const i = Math.min(2, Math.floor(f)); return lerp(q[i], q[i + 1], f - i); }, fat = e => (e.w[1] + e.w[2] + e.h[1] + e.h[2]) / 4, most = Math.max(...root.map(fat)), top = root.findIndex(e => fat(e) === most);
    const main = (e, i) => i === top || fat(e) >= (root.length > 16 ? .68 : .5) * most && !/~(hd|nk|t|st|sg)$/.test(e.mod); let from = top, to = top; while (from > 0 && main(root[from - 1], from - 1)) from--; while (to < root.length - 1 && main(root[to + 1], to + 1)) to++; const core = root.slice(from, to + 1), long = core.reduce((s, e) => s + e.L, 0), thick = core.reduce((s, e) => s + e.L * fat(e), 0) / long;
    const walk = x => { let e; for (e of core) { if (x <= e.L) break; x -= e.L; } return [e, clamp(x / e.L, 0, 1)]; }, on = (x, t, k) => { const [e, f] = walk(clamp(x, 0, long)), u = k * wide(e.w, f) * Math.cos(t), v = k * wide(e.h, f) * Math.sin(t); return [e.id, [0, 1, 2].map(i => e.p[i] + (e.q[i] - e.p[i]) * f + e.F[3 + i] * u + e.F[6 + i] * v)]; }, silk = [], n = clamp(Math.round(long / thick / 1.7), 4, 15);
    for (let k = 0; k < n; k++) for (let m = 0; m < 3; m++) {
      const x = (k + .5 + .3 * (R(k * 3 + m) - .5)) / n * long, [e, f] = walk(x), r = (wide(e.w, f) + wide(e.h, f)) / 2, lean = [.8, -.65, .2][m] * (.8 + .5 * R(k + m * 7 + 2)) * (k % 2 ? 1 : -1) * r; silk.push({ r, P: Array.from({ length: 22 }, (_, i) => { const t = i / 22 * 2 * Math.PI; return on(x + lean * Math.sin(t) + .12 * lean * Math.sin(2 * t + k), t, 1.05); }) });
    }
    const c = a.body.center, tall = Math.max(1.6 * thick, core.reduce((s, e) => s + (e.p[2] + e.q[2]) / 2, 0) / core.length - a.body.ground), N = clamp(Math.round(long / (.55 * tall)), 3, 7); // the ropes: a ring of the body that they lie on, and where they are stuck, from the middle of the body. On something flat they reach over its fins or legs
    for (let k = 0; k < N; k++) { const x = (k + .5) / N * long, [e, f] = walk(x), m = [0, 1].map(i => lerp(e.p[i], e.q[i], f) - c[i]), w = wide(e.w, f), way = k % 2 ? 1 : -1, high = lerp(e.p[2], e.q[2], f) - a.body.ground, tall = Math.max(3 * thick, high), wing = high > 2.2 * thick ? 0 : clamp(a.skin.reduce((y, s) => Math.abs(s[0] - c[0] - m[0]) < .5 * tall ? Math.max(y, Math.abs(s[1] - c[1])) : y, 0) - w, 0, 2.4 * tall); silk.push({ r: (w + wide(e.h, f)) / 2, P: [null, 0, .25].map(t => t === null ? [e.id, [0, 1, 2].map(i => lerp(e.p[i], e.q[i], f))] : on(x, t * 2 * Math.PI, 1.06)), feet: [1, -1].map((s, i) => [m[0] + s * way * tall * (.12 + .3 * R(k * 2 + i + 50)) + .4 * tall * ((k + .5) / N - .5), m[1] + s * (w + wing + tall * (.3 + .3 * R(k * 2 + i + 70)))]), fan: .13 * tall }); }
    return a.silk = silk;
  }
  function bind(g, a, cast, { project, v, weight, unit }) {
    const o = project([0, 0, 0])[2], view = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(p => project(p)[2] - o), B = a.bones, on = (i, q) => [0, 4, 8].map(k => B[12 * i + k] * q[0] + B[12 * i + k + 1] * q[1] + B[12 * i + k + 2] * q[2] + B[12 * i + k + 3]), dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], less = (p, q) => p.map((v, i) => v - q[i]), silk = threads(a), cell = 7, seen = [new Map(), new Map()], slack = a.tied ? 0 : 1 - a.tie, turned = about(a.face, 0, 0); // when it lets go the rings widen and slip down
    // what stands in front hides the silk: the other body, or a limb of its own
    for (const b of cast) if (b.world) for (const p of points(b)) { const [x, y, z] = project(p), M = seen[+(b === a)], i = Math.round(x / cell), j = Math.round(y / cell); for (let d = -1; d < 2; d++) for (let e = -1; e < 2; e++) { const k = (i + d) * 8192 + j + e; if (!(M.get(k) < z)) M.set(k, z); } }
    silk.forEach(({ r, P, feet, fan }, k) => {
      const C = P.map(([i, q]) => on(i, q)), L = [], grown = a.tied ? ease((a.tie - .65 * k / silk.length) / .35) : 1, draw = (end, deep) => { // one thread: only what faces the viewer and has nothing in front
        const runs = []; let run = null; const cut = () => { if (run && run.length > 1) runs.push(run); run = null; };
        for (let i = 0; i <= end; i++) { const p = L[i], b = L[i - 1], at = Math.round(p[0] / cell) * 8192 + Math.round(p[1] / cell), free = !(seen[0].get(at) < p[2]) && !(seen[1].get(at) < p[2] - deep - 1.2 * cell / unit), f = b && b[3] < 0 !== p[3] < 0 ? b[3] / (b[3] - p[3]) : -1; if (f >= 0) { const x = [0, 1].map(d => lerp(b[d], p[d], f)); if (p[3] < 0 && free) run = [x]; else if (run) run.push(x); } if (p[3] < 0 && free) (run ||= []).push(p); else cut(); } cut();
        if (runs.length > 1 && runs[0][0] === L[0] && runs.at(-1).at(-1) === L[0]) { const l = runs.pop(); runs[0] = [...l, ...runs[0].slice(1)]; } for (const l of runs) Player.thread(g, l, k, weight || 1, a.tied ? 1 : a.tie, v);
      };
      if (!feet) { const n = C.length, m = [0, 1, 2].map(i => C.reduce((s, p) => s + p[i], 0) / n); for (const p of C) { const w = p.slice(); if (slack) for (let d = 0; d < 3; d++) w[d] = d < 2 ? w[d] + .3 * slack * (w[d] - m[d]) : Math.max(.002, w[d] - slack * slack * (.6 * r + .3 * w[d])); L.push([...project(w), dot(less(p, m), view)]); } L.push(L[0]); return draw(grown * n, .7 * r); }
      // a rope: up from the ground to where it touches the body, over its back, and down on the other side
      const [m, p, q] = C, U = less(p, m), V = less(q, m), uu = dot(U, U), vv = dot(V, V), high = Math.atan2(V[2], U[2]), G = feet.map(([x, y]) => { const w = app(turned, [x, y, 0]); return [w[0] + a.at[0], w[1] + a.at[1], 0]; }), round = t => { t -= high; return t - 2 * Math.PI * Math.round(t / 2 / Math.PI); };
      const touch = G.map(p => { const d = less(p, m), x = dot(d, U) / uu, y = dot(d, V) / vv, l = Math.hypot(x, y), t = Math.atan2(y, x), b = l > 1 ? Math.acos(1 / l) : 0, [s, e] = [round(t - b), round(t + b)]; return Math.abs(s) < Math.abs(e) ? s : e; }), ring = t => m.map((v, i) => v + U[i] * Math.cos(t + high) + V[i] * Math.sin(t + high)), low = w => { w[2] = Math.max(.002, w[2] * (1 - slack * slack)); return w; }, legs = G.map((p, i) => { const q = ring(touch[i]); return t => { const w = p.map((v, j) => lerp(v, q[j], t)); w[2] -= .22 * t * (1 - t) * q[2]; return low(w); }; }), put = (w, f) => L.push([...project(w), f]), M = 16;
      for (let i = 0; i < M; i++) put(legs[0](i / M), -1); for (let i = 0; i <= 12; i++) { const w = ring(lerp(touch[0], touch[1], i / 12)); put(low(w.slice()), dot(less(w, m), view)); } for (let i = M - 1; i >= 0; i--) put(legs[1](i / M), -1); draw(grown * (L.length - 1), .5 * r);
      G.forEach((p, i) => { if (grown < (i ? .97 : .05)) return; const from = legs[i](.16); for (const s of [-1, 1]) { const to = [p[0] + s * fan * (.7 + .6 * Player.rnd(k + 5 * s + 9)), p[1] + s * fan * .5 * (i ? 1 : -1), .002]; L.length = 0; for (let j = 0; j < 5; j++) put(from.map((v, d) => lerp(v, to[d], j / 4)), -1); draw(4, .5 * r); } }); // it holds on with a few threads
    });
  }

  function effects(g, W, H, { shot: s, T, cast, project, arena, out, dark, night, weight, time = T }) {
    const px = q => { const m = q.map((v, i) => v), a = project(m), k = s.scale / 4, f = [[k, 0, 0], [0, k, 0], [0, 0, k]].map(d => { const b = project(m.map((v, i) => v + d[i])); return Math.hypot(b[0] - a[0], b[1] - a[1]) / k; }); return Math.max(...f); };
    if (arena === 'water') Player.draw(g, W, H, { clip: { place: 'water', size: 1.1 * s.scale, fx: null }, state: { go: [0, 0, 0], u: 0, after: 0 }, t: time, project, tip: null, count: 0, centre: s.base, unit: px(s.base), w: 1, dark, weight });
    const done = out && out.damage ? clamp(out.part / FULL, .02, 1) : 0, v = clamp(Math.min(W, H) / 640, .62, 1.25); for (const a of cast) {
      if (!a.state || !a.track) continue; const c = a.track.clip, by = out && out.by === a.side, f = s.oops && s.oops.a === a ? null : c.fx && (by ? !/hit|poison|squeeze/.test(c.fx.type) ? { ...c.fx, power: out.landed ? done : .15 } : null : c.fx), m = a.body.center; if (!f && !c.swoop && !c.rise && !c.dash) continue;
      Player.draw(g, W, H, { clip: { ...c, fx: f, place: c.swoop || c.rise ? c.place : 'land' }, state: a.state, t: T - a.track.t0, project: p => project(app(a.world, p)), tip: a.rig.tip, count: a.n, centre: [m[0] + a.state.off[0] * .6, m[1] + a.state.off[1] * .6, m[2] + a.state.off[2] * .6], unit: px(a.world ? app(a.world, m) : m), w: a.w, dark, weight });
    }
    // the powers of aliens, and what they leave behind
    let ripple = null; for (const a of cast) {
      const k = a.track, f = k && k.clip.fx; if (a.daze > 0 && a.world && a.fall === null) Powers.daze(g, { project, at: mind(a), r: a.body.mind.r, t: time, k: a.daze, v }); if (!f || !Powers.KINDS[f.type] || s.oops && s.oops.a === a) continue;
      if (f.type === 'field') Powers.field(g, { pts: points(a).map(project), u: (T - k.t0) / Player.length(k.clip), t: T, v, hit: out && out.landed && !out.attack.mind ? project(s.at) : null, q: T - s.hit });
      else if (s.power && out && out.by === a.side) { const foe = cast.find(b => b !== a), p = s.power, o = { d: T - s.hit, lead: p.lead, project, src: f.all.map(i => spot(a, i, 1)), S: a.size, v, landed: out.landed }; ripple = f.type === 'psi' ? Powers.psi(g, W, H, { ...o, to: out.landed ? mind(foe) : p.head, r: foe.body.mind.r }) : Powers.lift(g, W, H, { ...o, spot: p.spot, r: p.r, tall: p.tall, mid: out.landed ? middle(points(foe))[2] : null, high: p.high, wet: arena === 'water', body: out.landed, night }); }
    }
    if (s.oops) { const o = s.oops, q = T - o.hit, [x, y] = project(o.at), u = px(o.at); if (q > 0 && q < .46) Player.impact(g, x, y, Math.min(clamp(.16 * o.a.size * u, 16, 60), 60) * v, (2 + 2 * clamp(o.damage / FULL, 0, 1)) * v * (weight || 1), q, 5, false, dark ? '#eef4f6' : '#34262f'); Player.blood(g, { at: o.at, out: o.way, damage: o.damage, q, size: s.scale, wet: arena === 'water', project, v, weight, seed: 7 }); }
    for (const a of cast) if (a.tie > 0 && a.world) bind(g, a, cast, { project, v, weight, unit: px(app(a.world, a.body.center)) });
    if (out && out.landed && !out.attack.mind) /* a thought breaks no skin */ for (const [damage, way, late] of [[out.part, -s.dir, 0], [out.backPart, s.dir, .06]]) if (damage) Player.blood(g, { at: s.at, out: way, damage, q: T - s.hit - late, size: s.scale, wet: arena === 'water', project, v, weight, seed: Math.round(s.hit * 97) % 61 + late * 100 });
    return ripple && [ripple[0] / W, 1 - ripple[1] / H, ripple[2] / H, ripple[3]]; // for the renderer: the picture bends there
  }
  return { shot, effects, threads, surface, skinOf, actor, pose, spot, points, span, standoff, stage, oops, mind, STAND, clear, app, ease };
})();
if (typeof module !== 'undefined') module.exports = Arena;
