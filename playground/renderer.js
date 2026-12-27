// WebGL2 renderer. Draws one body with one look (see looks.js) into the canvas.
class Renderer {
  constructor(canvas) {
    this.cv = canvas; const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw Error('This browser cannot start WebGL 2, which the viewer needs.');
    this.half = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('OES_texture_float_linear');
    if (!this.half) throw Error('This device cannot render to floating-point textures, which the viewer needs.');
    const flat = gl.getExtension('WEBGL_provoking_vertex'); if (flat) flat.provokingVertexWEBGL(flat.FIRST_VERTEX_CONVENTION_WEBGL); this.first = !!flat; // where a triangle gets its flat values from: its first corner, as Metal has it. Otherwise Safari rewrites the triangles every time they are drawn (WebKit bug 246335). load turns them so that it is the same corner as before
    const S = Shaders, f = S.fullVS; this.jobs = Object.entries({ shadow: [S.shadowVS, S.shadowFS], surf: [S.surfVS, S.surfFS], tubeShadow: [S.tubeVS, S.shadowFS], tube: [S.tubeVS, S.tubeFS], boxShadow: [S.boxVS, S.shadowFS], box: [S.boxVS, S.boxFS], puff: [S.puffVS, S.puffFS], haze: [f, S.hazeFS], mist: [f, S.mistFS], soil: [S.soilVS, S.soilFS], ao: [f, S.aoFS], shade: [f, S.shadeFS], plain: [f, S.plainFS], paint: [f, S.paintFS], near: [f, S.nearFS], wide: [f, S.wideFS], ink: [f, S.inkFS], aa: [f, S.aaFS], copy: [f, S.copyFS], blur: [f, S.blurFS], paper: [f, S.paperFS], final: [f, S.finalFS] }).map(([k, v]) => [k, this.prog(...v)]); this.p = {};
    this.empty = gl.createVertexArray(); this.soft = gl.createSampler(); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.samplerParameteri(this.soft, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.samplerParameteri(this.soft, k, gl.CLAMP_TO_EDGE); this.own = this.slot();
    const N = this.shN = 2048; this.shTex = this.tex(N, N, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shTex, 0); gl.drawBuffers([gl.NONE]);
  }
  // the programs that only a biome needs. They are made when one is entered for the first time. only: the names of a few of them, for a map that has no land of its own
  async more(tell, only) { if (this.wild) return; const S = Shaders, f = S.fullVS, list = Object.entries({ flora: [S.floraVS, S.floraFS], floraShadow: [S.floraVS, S.floraShadowFS], shadeLand: [f, S.shadeLandFS], rays: [f, S.raysFS], veil: [f, S.veilFS] }).filter(([k]) => !this.p[k] && (!only || only.includes(k))).map(([k, v]) => [k, this.prog(...v)]); this.jobs = list; await this.ready(tell); if (!only) this.wild = true; }
  // the fields of a biome's land as a picture: data holds n x n points with 4 values each, or 2 if pair is set
  field(t, data, n, pair) {
    const gl = this.gl, [int, fmt] = pair ? [gl.RG8, gl.RG] : [gl.RGBA8, gl.RGBA]; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); if (!t) { t = this.tex(n, n, int, fmt, gl.UNSIGNED_BYTE, gl.LINEAR); } gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, n, n, fmt, gl.UNSIGNED_BYTE, data); return t;
  }
  // the shapes of flora.js: each is kept on the graphics card once and drawn many times. L: [{ shape, thin, f, n, g, m }], f holds n of them that are solid and g m of them that let what is behind shine through, 12 numbers each (see floraVS). thin: a lighter shape that throws the shadow instead, if there is one (Flora.light)
  flora(p, vals, L, clear) {
    const gl = this.gl; this.use(p, vals, {}); for (const { shape, thin, f, n, g, m } of L) { const s = p === this.p.floraShadow && thin || shape, all = clear ? g : f, many = clear ? m : n; if (!many) continue; this.shapes ||= new Map(); let o = this.shapes.get(s); if (!o) {
      o = { vao: gl.createVertexArray(), all: gl.createBuffer(), n: s.index.length, vbo: gl.createBuffer(), ibo: gl.createBuffer() }; gl.bindVertexArray(o.vao); gl.bindBuffer(gl.ARRAY_BUFFER, o.vbo); gl.bufferData(gl.ARRAY_BUFFER, s.data, gl.STATIC_DRAW); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, s.index, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, o.all); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(4 + i); gl.vertexAttribPointer(4 + i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(4 + i, 1); } gl.bindVertexArray(null); this.shapes.set(s, o); }
      gl.bindBuffer(gl.ARRAY_BUFFER, o.all); gl.bufferData(gl.ARRAY_BUFFER, all.subarray(0, many * 12), gl.DYNAMIC_DRAW); gl.bindVertexArray(o.vao); gl.drawElementsInstanced(gl.TRIANGLES, o.n, gl.UNSIGNED_INT, 0, many); }
  }
  clearFlora() { const gl = this.gl; if (this.shapes) for (const o of this.shapes.values()) { gl.deleteVertexArray(o.vao); for (const b of [o.all, o.vbo, o.ibo]) gl.deleteBuffer(b); } this.shapes = null; }
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram(), mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o; };
    const a = mk(gl.VERTEX_SHADER, vs), b = mk(gl.FRAGMENT_SHADER, fs); gl.linkProgram(p); return { p, a, b, u: {} };
  }
  // drivers that compile in the background let the page stay responsive; report each one as it lands
  async ready(tell) {
    const gl = this.gl, ext = gl.getExtension('KHR_parallel_shader_compile'), n = this.jobs.length; let left = this.jobs.slice();
    while (left.length) {
      left = left.filter(([k, j]) => { if (ext && !gl.isContextLost() && !gl.getProgramParameter(j.p, ext.COMPLETION_STATUS_KHR)) return true; this.p[k] = this.link(j); return false; });
      tell && tell(n - left.length, n); if (left.length) await new Promise(r => setTimeout(r, 40));
    }
    return this;
  }
  link({ p, a, b }) {
    const gl = this.gl;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('Shader: ' + (gl.getShaderInfoLog(a) || '') + (gl.getShaderInfoLog(b) || '') + gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(p, i); u[q.name] = [gl.getUniformLocation(p, q.name), q.type]; }
    return { p, u };
  }
  tex(w, h, int, fmt, type, filt) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, int, w, h, 0, fmt, type, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, filt); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t;
  }
  target(w, h, specs, depth) {
    const gl = this.gl, fb = gl.createFramebuffer(), t = specs.map(([half, lin, two]) => this.tex(w, h, half ? gl.RGBA16F : two ? gl.RG8 : gl.RGBA8, two ? gl.RG : gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, lin ? gl.LINEAR : gl.NEAREST));
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0)); gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    let rb; if (depth) { rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); }
    return { fb, t, w, h, rb };
  }
  // the pictures that are needed on the way to one of w by h points: how large, what is in them, and which have a depth
  rooms(w, h) { const g = [[0, 0], [1, 0], [0, 0]], q = Math.max(1, w >> 2), r = Math.max(1, h >> 2); return { a: [w, h, g, 1], b: [w, h, g, 1], ao: [w >> 1 || 1, h >> 1 || 1, [[0, 1]]], s: [w, h, [[1, 1]]], s2: [w, h, [[1, 1]]], acc: [w, h, [[1, 1]]], q1: [q, r, [[1, 1]]], q2: [q, r, [[1, 1]]], q3: [q, r, [[1, 1]]], mist: [q, r, [[1, 1], [1, 1]]], haze: [q, r, [[1, 1], [1, 1]]], near: [Math.ceil(w / 16), Math.ceil(h / 16), [[0, 0, 1]]], wide: [Math.ceil(w / 16), Math.ceil(h / 16), [[0, 0, 1]]] }; }
  free(T) { const gl = this.gl; for (const t of Object.values(T)) { gl.deleteFramebuffer(t.fb); t.t.forEach(x => gl.deleteTexture(x)); if (t.rb) gl.deleteRenderbuffer(t.rb); } }
  size(w, h) { if (this.W === w && this.H === h) return; if (this.T) this.free(this.T); this.W = w; this.H = h; this.T = {}; for (const [k, v] of Object.entries(this.rooms(w, h))) this.T[k] = this.target(...v); }
  // room on the graphics card for one body. The viewer has one; a battle makes two more and hands them to draw as opt.cast
  slot() { const gl = this.gl; return { vao: gl.createVertexArray(), vbo: gl.createBuffer(), ibo: gl.createBuffer(), bones: this.tex(960, 1, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST), marks: gl.createTexture() }; }
  drop(s) { const gl = this.gl; gl.deleteVertexArray(s.vao); gl.deleteBuffer(s.vbo); gl.deleteBuffer(s.ibo); gl.deleteTexture(s.bones); gl.deleteTexture(s.marks); }
  bars(f, n) { // the bars of opt.strands on the graphics card: f holds n of them, 20 numbers each (see tubeVS)
    const gl = this.gl; if (!this.bar) {
      const K = 14, ring = [[0, 0, -1], [0, .71, -.71], [0, 1, 0], [.25, 1, 0], [.5, 1, 0], [.75, 1, 0], [1, 1, 0], [1, .71, .71], [1, 0, 1]], v = [], ix = []; ring.forEach(([t, out, on], i) => { for (let k = 0; k < K; k++) { v.push(t, k / K * Math.PI * 2, out, on); if (i) { const a = (i - 1) * K + k, b = (i - 1) * K + (k + 1) % K; ix.push(a, b, a + K, b, b + K, a + K); } } });
      this.bar = { vao: gl.createVertexArray(), all: gl.createBuffer(), n: ix.length }; gl.bindVertexArray(this.bar.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bar.all); for (let i = 1; i < 6; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 80, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bar.all); gl.bufferData(gl.ARRAY_BUFFER, f.subarray(0, n * 20), gl.DYNAMIC_DRAW);
  }
  drawBars(p, vals, n) { if (!n) return; const gl = this.gl; this.use(p, vals, {}); gl.bindVertexArray(this.bar.vao); gl.drawElementsInstanced(gl.TRIANGLES, this.bar.n, gl.UNSIGNED_SHORT, 0, n); }
  // shapes that are drawn many times. corners: the numbers of one shape, or null if the shader makes them. each: [size, ...] of what differs from one to the next
  many(k, corners, parts, each) {
    const gl = this.gl, o = { vao: gl.createVertexArray(), all: gl.createBuffer(), wide: each.reduce((a, b) => a + b, 0) }; gl.bindVertexArray(o.vao); let i = 0; const lay = (sizes, by) => { const all = sizes.reduce((a, b) => a + b, 0) * 4; let at = 0; for (const s of sizes) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, all, at); gl.vertexAttribDivisor(i++, by); at += s * 4; } };
    if (corners) { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(corners), gl.STATIC_DRAW); lay(parts, 0); } gl.bindBuffer(gl.ARRAY_BUFFER, o.all); lay(each, 1); gl.bindVertexArray(null); return this[k] = o;
  }
  fill(o, f, n) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, o.all); gl.bufferData(gl.ARRAY_BUFFER, f.subarray(0, n * o.wide), gl.DYNAMIC_DRAW); }
  boxes(p, vals, f, n) { // cubes: f holds n of them, 4 numbers each (see boxVS)
    if (!n) return; const gl = this.gl; if (!this.box) { const v = []; for (let a = 0; a < 3; a++) for (const s of [0, 1]) for (const [x, y] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const p = [0, 0, 0], q = [0, 0, 0]; p[a] = s; p[(a + 1) % 3] = x; p[(a + 2) % 3] = y; q[a] = 2 * s - 1; v.push(...p, ...q); } this.many('box', v, [3, 3], [4]); }
    this.fill(this.box, f, n); this.use(p, vals, {}); gl.bindVertexArray(this.box.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, n);
  }
  mist(to, { f, n }, vals, a1) { // clouds over the finished picture: f holds n puffs, 9 numbers each (see puffVS)
    const gl = this.gl, m = this.T.mist, o = this.puff || this.many('puff', null, [], [3, 1, 4, 1]); this.fill(o, f, n); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb); gl.viewport(0, 0, m.w, m.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE); this.use(this.p.puff, vals, {}); gl.bindVertexArray(o.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.disable(gl.BLEND); this.quad(this.T.haze, this.p.haze, vals, { uP: m.t[0], uZ: m.t[1] }); const h = this.T.haze; gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); this.quad(to, this.p.mist, vals, { uP: h.t[0], uZ: h.t[1], uA1: a1 }, true); gl.disable(gl.BLEND);
  }
  setBody(b) { this.body = b; this.load(this.own, b); }
  load(s, b) {
    const gl = this.gl; s.body = b; gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.vbo); gl.bufferData(gl.ARRAY_BUFFER, b.data, gl.STATIC_DRAW);
    for (let i = 0; i < 9; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, b.stride * 4, i * 16); }
    const all = ['solid', 'clear', 'inner', 'anatomy']; let n = 0; s.range = {}; for (const k of all) { s.range[k] = [n, b.lists[k].length]; n += b.lists[k].length; }
    const ix = new Uint32Array(n); for (const k of all) ix.set(b.lists[k], s.range[k][0]); if (this.first) for (let i = 0; i < n; i += 3) { const last = ix[i + 2]; ix[i + 2] = ix[i + 1]; ix[i + 1] = ix[i]; ix[i] = last; } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); gl.bindVertexArray(null);
    gl.bindTexture(gl.TEXTURE_2D, s.marks); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 16, b.markRows, 0, gl.RGBA, gl.FLOAT, b.marks); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  }
  use(p, vals, tex) {
    const gl = this.gl; gl.useProgram(p.p); let n = 0;
    for (const k in vals) { const u = p.u[k]; if (!u) continue; const v = vals[k]; switch (u[1]) { case gl.FLOAT: gl.uniform1f(u[0], v); break; case gl.INT: gl.uniform1i(u[0], v); break; case gl.FLOAT_VEC2: gl.uniform2fv(u[0], v); break; case gl.FLOAT_VEC3: gl.uniform3fv(u[0], v); break; case gl.FLOAT_VEC4: gl.uniform4fv(u[0], v); break; case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u[0], false, v); break; } }
    for (const k in tex) { if (!p.u[k]) continue; gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, tex[k]); gl.uniform1i(p.u[k][0], n++); }
  }
  paper(w, h, dpr) { // the grain of the paper for the whole canvas, drawn once
    const o = this.grain; if (o && o.w === w && o.h === h && o.dpr === dpr) return o; if (o) { this.gl.deleteFramebuffer(o.fb); this.gl.deleteTexture(o.t[0]); } this.grain = this.target(w, h, [[0, 0, 1]]); this.grain.dpr = dpr; this.quad(this.grain, this.p.paper, { uDpr: dpr }, {}); return this.grain;
  }
  // over: it is blended with what is already there. Otherwise that is dropped first, which saves a phone the reading of it
  rings(L = []) { const at = [], col = []; for (const i of [0, 1, 2]) { at.push(...(L[i] ? L[i].at : [0, 0, 0, 0])); col.push(...(L[i] ? L[i].col : [0, 0, 0])); } return { 'uRing[0]': at, 'uRingCol[0]': col }; }
  quad(t, p, vals, tex, over) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); if (t && !over) gl.invalidateFramebuffer(gl.FRAMEBUFFER, t.t.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); gl.viewport(0, 0, t ? t.w : this.cv.width, t ? t.h : this.cv.height); gl.disable(gl.DEPTH_TEST); this.use(p, vals, tex); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  elems(s, k) { const [o, n] = s.range[k], gl = this.gl; if (n) gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, o * 4); }

  // cam: { yaw, pitch, dist, pan:[x,y] }  L: look values  opt: { time, dpr, ss, sample }
  // sample 0, 1, 2 ... of a still picture: each is shifted by part of a pixel and averaged with the ones before
  // a growing body adds young: { T: how far it has grown, 0 to 1, lift: how far to raise it, fresh: how much of its colour is still to come }
  // a move adds play (see rig in body.js), go: how far the ground has slid, reach: how far the body stretches from its centre, tilt: turns the scene so that the ground becomes a wall
  // a battle draws several bodies that already stand in one shared world, with the ground at height 0: cast: [{ slot, bones, mouth, lips }]. The frame is then given as
  // One of them can still be growing: young: { fresh, look: L as it is for this body }, bean: as its rig gives it, in the shared world. within: it is inside a see-through part of another, so its own see-through parts are drawn as solid ones. airy: its see-through parts throw no shadow
  // cam.at: the point looked at, scale: about half the width of the picture, base: a fixed point near the middle of it, near and far: depths that hold everything
  // grid: a flat map instead of land (roam.js): { half: cells from its middle to its edge, col: the colour of its lines }
  // blocks: cubes on the map, { solid, n, clear, m, col }: the second list for those that let what is behind them shine through. clouds: { f, n }, smells that hang over it. waves: { f, n, at, wide }, swells of the ground that pass under the place at, 4 numbers each (uWave in shadeFS), at most 6. goal: { at, col }, the mark of the place that is walked to (uGoal). rings: { at, col } each or nothing, at most 2: how far a creature can fly, and what its buttons are about (uRing)
  // soil: [x, y, height, how far it reaches], hides what is below that height, for what is rooted in the ground. Without it a foot that sinks in a little stays visible
  // bed: [x, y, how far it reaches], a patch of loose earth on a grid (uBed)
  // cam.flat: no perspective (orthographic): what lies further away is as large as what is near. dist then only sets the size of the picture. The map uses it, without blades and ao, which do not know it
  // land: the ground of a biome (trek.js) in place of the plain one: { half: cells from its middle to its edge, a: its fields and b: what is known of it, as textures, sun, shade, mist: colours, lamp: a warm light at a place and how far it reaches, mum: a place, the circle around it and her foot, rings: { f, n } on the water, push: up to 4 places where a body bends the plants, open: how much of the mist is lifted, 1 all }
  // flora: what grows on it (flora). In cast, fade below 1 lets a body shine through, and dry, 0 to 1, makes its skin dull and then cracked
  // DNA has no body: cast is empty, and strands: { solid, n, clear, m } holds its bars, the second list for those that let what is behind them shine through
  draw(cam, L, opt) {
    const gl = this.gl, b = this.body, cast = opt.cast, S = opt.strands, Q = opt.blocks, A = opt.land, F = opt.flora; if (!b && !cast) return; const cw = this.cv.width, ch = this.cv.height, ss = opt.ss; this.size(Math.max(2, Math.round(cw * ss)), Math.max(2, Math.round(ch * ss)));
    const W = this.W, H = this.H, T = this.T, R = cast ? opt.scale : b.radius, R2 = Math.max(R, opt.reach || 0), D = Math.PI / 180, tan = Math.tan(13 * D), asp = W / H, dist = cam.dist, dpx = opt.dpr * ss;
    // line weight follows the size of the drawing: zoom relative to the fitted view, and (gently) how large that view is
    const full = opt.full || dist, fitPx = R / (full * tan * Math.max(1 / asp, 1)) * H / dpx / 2, zoomBy = full / dist, room = Math.min(1.25, Math.max(.5, fitPx / 300));
    const line = dpx * Math.min(3.2, Math.max(.12, Math.pow(zoomBy, L.lineZoom * (zoomBy > 1 ? .75 : 1)) * Math.pow(room, .5 * L.lineZoom)));
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), turn = v => opt.tilt ? this.turn(opt.tilt, v) : v, back = turn([sy * cp, -cy * cp, sp]), right = turn([cy, sy, 0]), up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
    const c = cast ? opt.base : b.center, tg = [0, 1, 2].map(i => (cast ? cam.at : c)[i] - right[i] * cam.pan[0] - up[i] * cam.pan[1]), eye = [0, 1, 2].map(i => tg[i] + back[i] * dist), dt = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2];
    const V = [right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, -dt(right, eye), -dt(up, eye), -dt(back, eye), 1], IV = [...right, 0, ...up, 0, ...back, 0, ...eye, 1];
    const n = cast ? opt.near : Math.max(dist - R2 * 1.7, dist * .02), f = cast ? opt.far : dist + R2 * 1.8, tx = tan * Math.max(asp, 1) / (asp < 1 ? 1 / 1 : 1), ty = tx / asp, flat = cam.flat ? 1 : 0, Pm = flat ? [1 / (tx * dist), 0, 0, 0, 0, 1 / (ty * dist), 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1] : [1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0], still = opt.sample >= 0 && L.aa > 0, halton = (i, q) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / q)) { f /= q; r += f * (i % q); } return r - .5; }, mm = (a, q) => { const o = Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[i * 4 + j] += a[k * 4 + j] * q[i * 4 + k]; return o; };
    if (still) { const j = flat ? 12 : 8; Pm[j] = halton(opt.sample + 1, 2) * 2 / W; Pm[j + 1] = halton(opt.sample + 1, 3) * 2 / H; }
    const VP = mm(Pm, V), north = A ? 0 : L.bg === 1 || L.bg === 4 ? cast ? 0 : -.5 : cam.yaw /* desert and jungle have a sun that stays where it is, elsewhere the light goes with the camera */, la = north + L.lightAngle * D, le = L.lightHeight * D, l = [Math.cos(la) * Math.cos(le) * -1, Math.sin(la) * Math.cos(le) * -1, Math.sin(le)];
    { const k = Math.cos(le); const az = la; l[0] = Math.sin(az) * k; l[1] = -Math.cos(az) * k; l[2] = Math.sin(le); if (opt.tilt) { const q = turn(l); q[2] = Math.max(q[2], .85); const m = Math.hypot(...q); l.splice(0, 3, ...q.map(x => x / m)); } } this.last = { VP, w: cw, h: ch };
    const lx = [-l[1], l[0], 0], ll = Math.hypot(...lx) || 1; lx[0] /= ll; lx[1] /= ll; const ly = [l[1] * lx[2] - l[2] * lx[1], l[2] * lx[0] - l[0] * lx[2], l[0] * lx[1] - l[1] * lx[0]], lr = R2 * 1.12;
    const LVP = [lx[0] / lr, ly[0] / lr, -l[0] / (lr * 3), 0, lx[1] / lr, ly[1] / lr, -l[1] / (lr * 3), 0, lx[2] / lr, ly[2] / lr, -l[2] / (lr * 3), 0, -dt(lx, c) / lr, -dt(ly, c) / lr, dt(l, c) / (lr * 3), 1];
    const all = cast || [{ slot: this.own, bones: b.rig.pose(opt.time, L.motion, opt.play, opt.young), mouth: opt.play && opt.play.mouth * opt.play.w, lips: opt.play && opt.play.lips, young: opt.young, bean: b.rig.bean }], none = { uBean: new Float32Array(16), uEnds: [0, 1, 1] };
    for (const a of all) { gl.bindTexture(gl.TEXTURE_2D, a.slot.bones); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 960, 1, gl.RGBA, gl.FLOAT, a.bones); const m = a.mouth && a.slot.body.mouths.find(m => m.id === a.lips); a.jaw = m ? { uMouth: [a.mouth, m.n], uHinge: m.hinge, uLipX: m.x, uLipZ: m.z } : { uMouth: [0, 0], uHinge: [0, 0, 0], uLipX: [1, 0, 0], uLipZ: [0, 0, 1] }; }
    const xray = L.xray > .01, hasClear = all.some(a => a.slot.body.lists.clear.length > 0) || xray || S && S.m || Q && Q.m || F && F.some(o => o.m) || all.some(a => a.fade < 1) ? 1 : 0; gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    // shadow map
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shFb); gl.viewport(0, 0, this.shN, this.shN); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); for (const { slot, jaw, young, bean, airy } of all) { this.use(this.p.shadow, { uVP: LVP, ...jaw, uGrow: young ? 1 : 0, ...(bean || none) }, { uBones: slot.bones }); gl.bindVertexArray(slot.vao); this.elems(slot, 'solid'); if (!airy) this.elems(slot, 'clear'); } if (S) { this.bars(S.solid, S.n); this.drawBars(this.p.tubeShadow, { uVP: LVP, uV: V }, S.n); } if (Q) { this.boxes(this.p.boxShadow, { uVP: LVP, uV: V }, Q.solid, Q.n); this.boxes(this.p.boxShadow, { uVP: LVP, uV: V }, Q.clear, Q.m); } const wind = A ? { uTime: opt.time, uPush: A.push, uSwing: A.calm ? 0 : 1 } : null; if (F) { for (const k of [false, true]) this.flora(this.p.floraShadow, { ...wind, uVP: LVP, uV: V }, F, k); } gl.disable(gl.POLYGON_OFFSET_FILL);
    // surfaces
    const su = { uVP: VP, uV: V, uScale: R, uCam: dist, uFlat: flat, uDpx: dpx, uLine: line, uTime: opt.time }, dress = (L, young, bean) => ({ uMarks: L.marks, uDetail: L.detail, uMottle: L.mottle, uEmblem: L.emblem, uVeins: L.veins, uRelief: L.relief, uGrow: young ? 1 : 0, uYoung: young ? young.fresh : 0, ...(bean || none) });
    const layer = (t, lists, x) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, W, H); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 9, 0]); gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]); gl.enable(gl.DEPTH_TEST); all.forEach(({ slot, jaw, young, bean, within, fade = 1, dry = 0 }, i) => { const pale = fade < 1; if (within && t === T.b || pale && t === T.a) return; this.use(this.p.surf, { ...su, ...jaw, ...dress(young && young.look || L, young, bean), uR: slot.body.radius, uSelf: i * 512, uXray: within ? 0 : x, uFade: fade, uDry: dry }, { uBones: slot.bones, uMarkTex: slot.marks }); gl.bindVertexArray(slot.vao); (within || pale ? ['solid', 'clear'] : lists).forEach(k => this.elems(slot, k)); }); if (F) this.flora(this.p.flora, { ...su, ...wind, uSoil: A ? [.33, .25, .185] : L.bgA.map(v => .76 * v) }, F, t === T.b); if (S) { if (t === T.b) this.bars(S.clear, S.m); this.drawBars(this.p.tube, su, t === T.b ? S.m : S.n); } if (Q) this.boxes(this.p.box, { ...su, uCol: Q.col }, t === T.b ? Q.clear : Q.solid, t === T.b ? Q.m : Q.n); if (opt.soil) { this.use(this.p.soil, { uVP: VP, uAt: opt.soil }, {}); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); /* nobody asks for these depths again */ };
    layer(T.a, xray ? ['anatomy', 'inner'] : ['solid', 'inner'], 0); if (hasClear) layer(T.b, xray ? ['solid', 'clear'] : ['clear'], xray ? L.xray : 0);
    const [a0, a1, a2] = T.a.t, [b0, b1, b2] = T.b.t, G = { uA0: a0, uA1: a1, uA2: a2, uB0: b0, uB1: b1, uB2: b2 }, tn = [tx, ty], base = { uRes: [W, H], uTan: tn, uR: R, uCam: dist, uFlat: flat, uClear: hasClear, uTime: opt.time, uDpx: dpx, uLine: line };
    if (L.ao > .01) this.quad(T.ao, this.p.ao, opt.young ? { ...base, uR: R * b.rig.size } : base, G); else { gl.bindFramebuffer(gl.FRAMEBUFFER, T.ao.fb); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    const flatMap = opt.grid && L.bg === 0 && !(L.pebbles || L.earth || L.violet || L.grass || L.neon || L.blades);
    this.quad(T.s, A ? this.p.shadeLand : flatMap ? this.p.plain : this.p.shade, { ...base, ...(A ? { uHalf: A.half, uSunCol: A.sun, uShade: A.shade, uLamp: A.lamp, uLampCol: A.glow, uMum: A.mum, uStream: A.stream || 0, uRings: A.rings ? A.rings.n : 0, ...(A.rings ? { 'uRip[0]': A.rings.f } : {}) } : {}), uInvV: IV, uLVP: LVP, uL: l, uEye: eye, uBands: Math.round(L.bands), uSoft: L.soft, uShadowAmt: L.shadow, uEdge: cast ? .55 : 0, uAoAmt: L.ao, uRim: L.rim, uSss: L.sss, uGloss: L.gloss, uMute: L.mute, uSat: L.sat, uBright: L.bright, uGround: L.ground, uMarksGround: L.pebbles, uEarth: L.earth, uViolet: L.violet, uWide: cast ? 2.6 : 1, uLines: L.ink > 0 ? 1 : 0 /* a look without lines draws none on the ground either */, uGrass: L.grass, uNeon: L.neon, uBlades: L.blades * L.earth * Math.min(1, L.ground), uHatch: L.hatch, uInkCol: L.inkCol, uNeonA: L.neonA, uNeonB: L.neonB, uGz: cast ? 0 : b.ground - R * .002, uDeferTone: Math.min(1, Math.max(L.hatch, L.halftone)), uYaw: cam.yaw, uPitch: cam.pitch, uShTint: L.shTint, uLight: L.light, uRimCol: L.rimCol, uBgA: L.bgA, uBgB: L.bgB, uGroundCol: L.groundCol, uTint: L.tint, uTintAmt: L.tintAmt, uBg: L.bg, uCtr: c, uGo: opt.go || [0, 0], uSun: [Math.sin(la), -Math.cos(la)], uNight: L.night, uXray: L.xray, uGrid: opt.grid ? opt.grid.half : 0, uGridCol: opt.grid ? opt.grid.col : L.inkCol, uGoal: opt.goal ? opt.goal.at : [0, 0, 0, 0], uBed: opt.bed || [0, 0, 0], uGoalCol: opt.goal ? opt.goal.col : [0, 0, 0], ...this.rings(opt.rings), uWaves: opt.waves ? opt.waves.n : 0, ...(opt.waves ? { 'uWave[0]': opt.waves.f, uFeet: opt.waves.at, uFeel: opt.waves.wide } : {}) }, { ...G, uAO: T.ao.t[0], uShadow: this.shTex, ...(A ? { uLand: A.a } : {}) });
    let src = T.s, dst = T.s2; const swap = () => { [src, dst] = [dst, src]; };
    if (L.paint > .01) { this.quad(dst, this.p.paint, { uRes: [W, H], uAmt: L.paint * 3.4 * dpx, uDpx: dpx }, { uS: src.t[0], uA1: a1 }); swap(); }
    // most of a picture is bare ground, where the pen has nothing to look for. The tiles near something: wide enough for the longest reach of the pen (see inkFS). Some looks draw on the ground too
    const tile = L.wash > .01 || L.hatch > .01 || L.halftone > .01 ? 0 : 2 * Math.ceil(Math.max(16, 5 * dpx + 3, line * (1.8 * L.inkWidth + 1.7 * L.wobble) + 4) / 2);
    if (tile) { gl.bindSampler(0, this.soft); gl.bindSampler(1, this.soft); this.quad(T.near, this.p.near, { uRes: [W, H], uClear: hasClear, uTile: tile }, { uA1: a1, uB1: b1 }); gl.bindSampler(0, null); gl.bindSampler(1, null); this.quad(T.wide, this.p.wide, {}, { uS: T.near.t[0] }); }
    this.quad(dst, this.p.ink, { ...base, uTile: tile, uInk: L.ink, uW: L.inkWidth, uCrease: L.creases, uInkMix: L.inkColour, uWob: L.wobble, uHatch: L.hatch, uHalf: L.halftone, uWash: L.wash, uDetInk: L.detail > .01 ? L.detailInk : 0, uInkCol: L.inkCol, uShTint: L.shTint, uPaper: L.bgA, uBoil: L.boil > .01 ? Math.floor(opt.time * 7) % 4 : 0 }, { uS: src.t[0], uNear: T.wide.t[0], ...G }); swap();
    if (still) {
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ZERO); this.quad(T.acc, this.p.copy, { uK: 1 / (opt.sample + 1) }, { uS: src.t[0] }, true); gl.disable(gl.BLEND);
      if (opt.hold) return; src = T.acc;
    } else if (L.aa > 0 && L.pixel < .01) { this.quad(dst, this.p.aa, { uRes: [W, H] }, { uS: src.t[0] }); swap(); }
    if (A) { const air = { ...base, uInvV: IV, uEye: eye, uL: l, uHalf: A.half, uKnow: A.know, uMist: A.mist, uSunCol: A.sun, uOpen: A.open || 0, uCalm: A.calm ? 1 : 0 }; this.quad(T.q3, this.p.rays, air, { uLand: A.a, uKnown: A.b }); this.quad(dst, this.p.veil, air, { uS: src.t[0], uRays: T.q3.t[0], uKnown: A.b, uA1: a1, uB1: b1, uB2: T.b.t[2] }); swap(); }
    if (opt.clouds && opt.clouds.n) this.mist(src, opt.clouds, { ...base, uVP: VP, uV: V, uInvV: IV, uEye: eye, uNight: L.night }, a1);
    if (L.bloom > .01) { const s = 1.5; this.quad(T.q2, this.p.blur, { uDir: [s / T.q1.w, 0], uCut: L.night > .5 ? .72 : 1.02 }, { uS: src.t[0] }); this.quad(T.q1, this.p.blur, { uDir: [0, s / T.q1.h], uCut: 0 }, { uS: T.q2.t[0] }); this.quad(T.q2, this.p.blur, { uDir: [s * 2.6 / T.q1.w, 0], uCut: 0 }, { uS: T.q1.t[0] }); this.quad(T.q1, this.p.blur, { uDir: [0, s * 2.6 / T.q1.h], uCut: 0 }, { uS: T.q2.t[0] }); }
    if (L.dof > .01) { this.quad(T.q2, this.p.blur, { uDir: [.9 / T.q1.w, 0], uCut: 0 }, { uS: src.t[0] }); this.quad(T.q3, this.p.blur, { uDir: [0, .9 / T.q1.h], uCut: 0 }, { uS: T.q2.t[0] }); }
    const grain = L.paper > .01 ? this.paper(cw, ch, opt.dpr).t[0] : a1;
    this.quad(null, this.p.final, { ...base, uOut: [cw, ch], uBloom: L.bloom, uDof: L.dof, uVig: L.vignette, uGrain: L.grain, uPaperAmt: L.paper, uCa: L.fringe, uMis: L.misprint, uPixel: L.pixel, uDpr: opt.dpr, uSS: ss, uContrast: L.contrast, uRipple: opt.ripple || [0, 0, 0, 0] /* a wave that bends the picture: its middle, its radius as a part of the height, its strength */ }, { uS: src.t[0], uBlur: T.q1.t[0], uSoftT: T.q3.t[0], uA1: a1, uB1: b1, uPaper: grain });
  }
  turn(M, v) { return [0, 1, 2].map(i => M[0][i] * v[0] + M[1][i] * v[1] + M[2][i] * v[2]); } // from the tilted scene back to the body's own axes
  // from a place in the scene to CSS pixels of a canvas w by h
  project(p, w, h) { const m = this.last.VP, q = [0, 1, 3].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i]); return [(q[0] / q[2] + 1) / 2 * w, (1 - q[1] / q[2]) / 2 * h, q[2]]; }
  // distance that frames the whole body from this angle, or the given points of a body in motion
  fit(cam, asp, pad = 1.12, pts = null, tilt = null) {
    const b = this.body, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), turn = v => tilt ? this.turn(tilt, v) : v, bk = turn([sy * cp, -cy * cp, sp]), rt = turn([cy, sy, 0]), up = [bk[1] * rt[2] - bk[2] * rt[1], bk[2] * rt[0] - bk[0] * rt[2], bk[0] * rt[1] - bk[1] * rt[0]], tx = Math.tan(13 * Math.PI / 180) * Math.max(asp, 1), ty = tx / asp;
    const q = (pts || b.hull).map(p => { const d = [p[0] - b.center[0], p[1] - b.center[1], p[2] - b.center[2]], f = v => v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; return [f(rt), f(up), f(bk)]; });
    const mm = i => [Math.min(...q.map(v => v[i])), Math.max(...q.map(v => v[i]))], X = mm(0), Y = mm(1), ox = -(X[0] + X[1]) / 2, oy = -(Y[0] + Y[1]) / 2; let d = 0; for (const [x, y, z] of q) d = Math.max(d, Math.abs(x + ox) * pad / tx + z, Math.abs(y + oy) * pad / ty + z); return { dist: d, pan: [ox, oy], w: (X[1] - X[0]) / 2 * pad, h: (Y[1] - Y[0]) / 2 * pad, z: Math.max(...q.map(v => v[2])) * .55 };
  }
}
