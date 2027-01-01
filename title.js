'use strict';
const Title = {}; // what the intro (intro.js) uses of the picture. It stays empty where there is none
{ // the menu, which works without the picture
  const $ = i => document.getElementById(i), items = [...document.querySelectorAll('#menu li>*')];
  const mark = '<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M3 2C10 6 10 18 3 22 6 17 6 7 3 2ZM11 2C18 6 18 18 11 22 14 17 14 7 11 2Z"/></svg>';
  let at = 0;
  const choose = i => { at = (i + items.length) % items.length; items.forEach((e, k) => e.classList.toggle('on', k === at)); };
  items.forEach((e, i) => {
    e.innerHTML = mark + `<span>${e.textContent}</span>` + mark;
    e.addEventListener('pointerenter', () => choose(i)); e.addEventListener('focus', () => choose(i));
  });
  choose(0);
  const credits = on => { $('credits').hidden = !on; $('menu').hidden = on; $('say').textContent = ''; (on ? $('back') : $('to-credits')).focus({ preventScroll: true }); };
  // Play: the menu fades out, the intro runs, and then the picture is cut to black, because there is no game yet
  const away = on => { document.body.classList.toggle('away', on); $('deck').inert = on; }, dark = on => { document.body.classList.toggle('dark', on); document.querySelector('meta[name=theme-color]').content = on ? '#000000' : '#1c1629'; };
  const soon = () => { dark(true); $('soon').hidden = false; $('home').focus({ preventScroll: true }); };
  const home = () => { if (window.playlog) playlog.mode(); dark(false); $('soon').hidden = true; away(false); if (Title.again) Title.again(); choose(0); $('play').focus({ preventScroll: true }); };
  $('play').onclick = () => { if (window.playlog) playlog.mode('Intro'); /* Tal's own counter, which a browser may block */ away(true); Intro.play(soon); };
  $('home').onclick = home;
  $('to-credits').onclick = () => credits(true); $('back').onclick = () => credits(false);
  addEventListener('keydown', e => {
    if (!$('soon').hidden) { if (e.key === 'Escape') home(); return; }
    if (Intro.on) return; // it is the one scene in the game that cannot be skipped, besides the film of a breeding
    if (!$('credits').hidden) { if (e.key === 'Escape') credits(false); return; }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); choose(at + step); items[at].focus({ preventScroll: true }); }
    else if (e.key === 'Enter' && !items.includes(document.activeElement)) items[at].click();
  });
}
{ // the picture
  const view = document.getElementById('view'), sky = document.getElementById('sky');
  const gl = view.getContext('webgl2', { antialias: true, powerPreference: 'high-performance' });
  const still = matchMedia('(prefers-reduced-motion:reduce)');
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const start = () => {
    const P = program('#version 300 es\nvoid main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,1.,1.);}', PLANET_FS), L = program(LETTER_VS, LETTER_FS), W = program(WOMB_VS, WOMB_FS);
    const none = gl.createVertexArray(), shapes = {};
    for (const c in GLYPHS) {
      const m = growLetter(GLYPHS[c]), vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      [m.pos, m.nor].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW); shapes[c] = { vao, n: m.n };
    }
    // two lines, the upper one bent over the planet and the lower one under it
    const GAP = .045, letters = [];
    for (const [word, size, y, bend] of [['GENOME', 1, .66, -.024], ['LAND', 1.24, -.65, .014]]) {
      const w = [...word].map(c => (GLYPHS[c].w + GAP) * size); let x = -w.reduce((a, b) => a + b) / 2;
      [...word].forEach((c, i) => { const m = x + w[i] / 2; x += w[i]; letters.push({ c, size, x: m, y: y + bend * m * m, roll: 2 * bend * m, k: letters.length }); });
    }
    const WIDE = 5.55, FAR = 6.5, CURVE = 6.2; // width of the title, distance of the eye, how far it wraps round the planet

    const tex = gl.createTexture(), fbo = gl.createFramebuffer(); let mw = 0, mh = 0;
    let quiet = [0, 0, 0, 0], q = 1, w = 0, h = 0, px = 1, R = 0, cx = 0, cy = 0, S = 0;
    const layout = () => {
      last = 0; /* the picture is empty now, so the next one must not wait */ px = Math.min(devicePixelRatio || 1, 2) * q; const W = innerWidth, H = innerHeight, b = sky.getBoundingClientRect();
      w = Math.max(1, Math.round(W * px)); h = Math.max(1, Math.round(H * px)); if (view.width !== w || view.height !== h) { view.width = w; view.height = h; }
      R = Math.min(b.height * .435, W * .435, 420) * px; cx = w / 2; cy = h - (b.top + b.height * .52) * px;
      S = Math.min((W - 28) * px / WIDE, R * 2.6 / WIDE);
      // no star behind the words of the menu or the credits
      const n = ['nav ul', 'dl', '#back'].map(s => document.querySelector(s).getBoundingClientRect()), a = Math.min(...n.map(r => r.left)), b2 = Math.max(...n.map(r => r.right)), c = Math.min(...n.map(r => r.top)), d = Math.max(...n.map(r => r.bottom));
      quiet = [(a + b2) / 2 * px, h - (c + d) / 2 * px, ((b2 - a) / 2 + 8) * px, ((d - c) / 2 + 8) * px];
      mw = Math.max(1, w >> 2); mh = Math.max(1, h >> 2);
      gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, mw, mh, 0, gl.RED, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    let aimX = 0, aimY = 0, lookX = 0, lookY = 0;
    addEventListener('pointermove', e => { aimX = e.clientX / innerWidth * 2 - 1; aimY = e.clientY / innerHeight * 2 - 1; });

    const mul = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
    const turn = (x, y, z) => { // about z, then x, then y
      const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
      return [c * e + d * b * f, a * f, -d * e + c * b * f, 0, -c * f + d * b * e, a * e, d * f + c * b * e, 0, d * a, -b, c * a, 0, 0, 0, 0, 1];
    };
    const back = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2; // grows a little too far and settles
    const place = (t, moving) => {
      const all = turn(lookY * .10 + (moving ? .03 * Math.sin(t * .5) : 0), lookX * .16 + (moving ? .05 * Math.sin(t * .37) : 0), 0);
      return letters.map(l => {
        const a = l.x / CURVE, s = Math.max(.001, l.size * (moving ? back((t - .15 - l.k * .07) / .75) : 1)), bob = moving ? .022 * Math.sin(t * 1.1 + l.k * .8) : 0;
        const m = turn(moving ? .03 * Math.sin(t * .9 + l.k) : 0, a, l.roll); for (let i = 0; i < 11; i++) m[i] *= s;
        m[12] = CURVE * Math.sin(a); m[13] = l.y + bob; m[14] = CURVE * (Math.cos(a) - 1) + (l.size > 1 ? .4 : .2); return mul(all, m);
      });
    };
    const sun = [-.56, .52, .645], front = [-.44, .62, .65];
    // trip: the intro is on its way to the planet. r, x, y: how large the planet is by now and where, clock: its own time, fly: moves a letter, or null once they are all gone
    const draw = (t, moving, trip) => {
      const ms = place(t, moving), cast = trip && !trip.fly ? [] : letters, r = trip ? trip.r : R, ox = trip ? trip.x : cx, oy = trip ? trip.y : cy; if (trip && trip.fly) letters.forEach((l, i) => { ms[i] = trip.fly(l, ms[i]); });
      const each = (mode, line) => { gl.uniform1i(L.u.uMode, mode); gl.uniform1f(L.u.uLine, line); cast.forEach((l, i) => { gl.uniformMatrix4fv(L.u.uM, false, ms[i]); gl.uniform1f(L.u.uSeed, l.k); gl.bindVertexArray(shapes[l.c].vao); gl.drawElements(gl.TRIANGLES, shapes[l.c].n, gl.UNSIGNED_SHORT, 0); }); };
      const lens = g => { gl.uniform2f(g.u.uRes, w, h); gl.uniform2f(g.u.uC, cx, cy); gl.uniform1f(g.u.uS, S); gl.uniform1f(g.u.uD, FAR); };
      // the letters as a shadow
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, mw, mh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
      gl.useProgram(L.p); lens(L); gl.uniform3fv(L.u.uL, front); gl.uniform1f(L.u.uPx, px); each(1, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // space and the planet
      gl.useProgram(P.p); gl.uniform2f(P.u.uRes, w, h); gl.uniform2f(P.u.uC, ox, oy); gl.uniform1f(P.u.uR, r); gl.uniform1f(P.u.uT, trip ? trip.clock : t); gl.uniform1f(P.u.uPx, px); gl.uniform3fv(P.u.uL, sun);
      const wide = w / 2 > R * 1.75, mr = r * (wide ? .135 : .105), mx = wide ? 1.40 : .80, my = wide ? .80 : 1.02;
      gl.uniform1f(P.u.uMr, mr); gl.uniform2f(P.u.uM0, ox + mx * r, oy + my * r); gl.uniform2f(P.u.uM1, ox + mx * r + mr * 1.75, oy + my * r - mr * .75);
      gl.uniform4f(P.u.uQuiet, ...quiet); gl.uniform1i(P.u.uMask, 0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 3);
      // the letters: first their ink outline, then the letters
      if (!cast.length) return;
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.useProgram(L.p); lens(L);
      gl.cullFace(gl.FRONT); each(2, 2.6 * px); gl.cullFace(gl.BACK); each(0, 0);
      gl.disable(gl.CULL_FACE); gl.useProgram(W.p); lens(W); gl.uniform1f(W.u.uT, moving ? t : 0); gl.uniformMatrix4fv(W.u.uM, false, ms[letters.findIndex(l => l.c === 'O')]); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    // 30 pictures a second, evenly spaced, as in the playground. The browser calls 60 or 120 times a second, and a phone that saves power about 30 times, but then never quite evenly. So a call is only passed over if the next one will come closer to the right moment. A picture that is a little late does not make the next one late as well
    const beat = (step = 1000 / 30) => { let due = 0, was = 0, every = 1000 / 60; return now => { const d = now - was; was = now; if (!(d < 250)) { due = now + step; return true; } every += (d - every) * .15; if (due - now > every / 2) return false; const by = now - due; due = by > step / 2 ? now + step : due + step + by * .2; /* it settles on the rhythm of the screen */ return true; }; };
    let pace = beat();
    let t0 = 0, last = 0, late = 0, seen = 0, asked = 0;
    const tick = now => {
      asked = 0; if (Title.guest) { Title.guest(now); return ask(); } // the intro draws instead
      const moving = !still.matches; if (moving && !pace(now) && last) return ask(); t0 ||= now; const dt = last ? now - last : 33; last = now; if (Title.early) { const f = Title.early; Title.early = null; f(); }
      if (moving) { lookX += (aimX - lookX) * .12; lookY += (aimY - lookY) * .12; if (dt < 250 && now - t0 > 1500) { if (dt > 37) late++; if (++seen === 30) { if (late > 15) Title.coarser(); late = seen = 0; } } if (Title.meter) Title.meter.title(dt); } // when most pictures come late, it may draw fewer pixels
      draw(moving ? (now - t0) / 1000 : 0, moving); if (moving) ask();
    };
    const ask = () => { asked ||= requestAnimationFrame(tick); };
    new ResizeObserver(() => { layout(); ask(); }).observe(sky); addEventListener('resize', () => { layout(); ask(); }); still.addEventListener('change', ask);
    // how long the graphics card takes for some work, in ms, or 0 if it does not say
    const took = (gl, work) => new Promise(ok => { const t = performance.now(); work(); const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), ch = new MessageChannel(), end = v => { ch.port1.close(); if (s) gl.deleteSync(s); ok(v); }; if (!s) return end(0); gl.flush(); ch.port1.onmessage = () => { const past = performance.now() - t; if (gl.isContextLost() || past > 1500) return end(0); if (gl.getSyncParameter(s, gl.SYNC_STATUS) === gl.SIGNALED) return end(past); ch.port2.postMessage(0); }; ch.port2.postMessage(0); });
    // only for an address with ?debug: how the picture keeps up, and after the film a table of its parts
    if (new URLSearchParams(location.search).has('debug')) {
      const box = document.createElement('pre'), A = Intro.AT, PARTS = [['space', A.cloud], ['clouds', A.out], ['fall', A.hit], ['crash', A.grow], ['growing', A.grown], ['end', 99]], line = (n, o) => [n.padEnd(8), String(o.n).padStart(4), String(Math.round(1000 * o.n / o.all)).padStart(4), String(o.late).padStart(5), String(Math.round(o.worst)).padStart(6), (o.at ? o.at.toFixed(1) : '').padStart(5), String(o.k ? Math.round(o.js / o.k) : '-').padStart(4), String(o.k ? Math.round(o.ms / o.k) : '-').padStart(5), '  ', o.size || ''].join(''), head = 'part    pics fps late worst   at  js  gpu  dots', fresh = () => ({ n: 0, all: 0, late: 0, worst: 0, ms: 0, js: 0, k: 0 });
      box.style.cssText = 'position:fixed;left:8px;top:max(8px,env(safe-area-inset-top));z-index:99;margin:0;padding:6px 8px;white-space:pre-wrap;background:#000b;color:#fff;font:11px/1.35 ui-monospace,Menlo,monospace;pointer-events:none'; document.body.append(box); let all = {}, one = fresh(), from = 0, busy = false, next = 0;
      const count = (o, gap, g, start, size, T) => { o.n++; o.all += gap; if (gap > 45) o.late++; if (gap > o.worst) { o.worst = gap; o.at = T; } o.size = size; const now = performance.now(); if (busy || now < next) return; busy = true; next = now + 500; /* seldom, because asking takes time as well */ took(g, () => { }).then(v => { busy = false; if (v) { o.ms += v; o.js += now - start; o.k++; } }); };
      Title.meter = {
        title(gap) { count(one, gap, gl, performance.now(), `${w} x ${h}`); if (performance.now() - from > 1000) { box.textContent = (Object.keys(all).length ? this.table() + '\n' : head + '\n') + line('title', one) + (Intro.ready ? '\nfilm ready' : ''); one = fresh(); from = performance.now(); } },
        film(T, gap, F, start) { if (T < .1) all = {}; const n = PARTS.find(p => T < p[1])[0]; count(all[n] ||= fresh(), gap, F ? F.gl : gl, start, F ? F.size().join(' x ') : `${w} x ${h}`, T); if (performance.now() - from > 500) { box.textContent = this.table(); from = performance.now(); } },
        table: () => head + '\n' + Object.entries(all).map(([n, o]) => line(n, o)).join('\n'), end() { box.textContent = this.table() + '\n' + `screen ${innerWidth} x ${innerHeight} x ${devicePixelRatio}` + (Intro.fine ? `, fine ${Object.values(Intro.fine).map(v => v.toFixed(2)).join(' ')}\ntrial ${Intro.trial || 'none'}` : ''); const was = box.textContent; if (Intro.steps) setTimeout(() => Intro.steps().then(all => { if (all && box.textContent === was) box.textContent += Object.entries(all).map(([k, l]) => `\n${k}: ` + l.filter(e => e[1] > .25).map(([n, v]) => `${n} ${v.toFixed(1)}`).join(', ')).join(''); }).catch(e => console.error(e)), 700); } // and then what each step of a picture takes
      };
    }
    layout(); ask(); document.body.classList.add('drawn');
    Object.assign(Title, { beat, took, gl, program, none, draw, mul, turn, letters, sun, still, FAR, guest: null, size: () => ({ w, h, px, R, cx, cy, S }), time: now => t0 ? (now - t0) / 1000 : 0,
      coarser() { if (q > .55) took(gl, () => { }).then(v => { if (v > 16) { q *= .8; layout(); } }); } /* only if the graphics card is what takes so long. Otherwise it would get blurred for nothing */, again() { Title.guest = null; pace = beat(); t0 = last = late = seen = 0; ask(); } /* back from the intro: the letters come up once more */ });
  };
  if (gl) try { start(); } catch (e) { console.error(e); view.hidden = true; }
  view.addEventListener('webglcontextlost', () => { document.body.classList.remove('drawn'); view.hidden = true; if (Intro.on) Intro.stop(); });
}
