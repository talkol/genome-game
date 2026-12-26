// What many files need: small sums, sizes and weights in words, and the controls that the panels, the dialogs and the pages over a map have in common. Whatever is needed in a second place belongs here.
// It has to come before all others. The sums and the words also run in Node and in the worker that learns (motor.js).
const Kit = (() => {
  // ---- sums. soft: from 0 at a to 1 at b, slowly at both ends. ease: the same from 0 to 1. out: quickly at first. near: an angle between minus and plus half a turn. random: the same row of chances for the same seed. hsl: a colour, hue in degrees
  const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, soft = (a, b, x) => ease((x - a) / (b - a)), out = t => 1 - (1 - clamp(t, 0, 1)) ** 3, frac = x => x - Math.floor(x), near = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
  // points and ways in space, and turns as three columns (the first is where x goes)
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], times = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mul = (a, b) => { const o = Array(9); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) o[c * 3 + r] = a[r] * b[c * 3] + a[3 + r] * b[c * 3 + 1] + a[6 + r] * b[c * 3 + 2]; return o; }, flip = m => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]],
    turned = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
  const spin = (v, a) => { const [x, y, z] = unit(v), c = Math.cos(a), s = Math.sin(a), k = 1 - c; return [c + x * x * k, x * y * k + z * s, x * z * k - y * s, x * y * k - z * s, c + y * y * k, y * z * k + x * s, x * z * k + y * s, y * z * k - x * s, c + z * z * k]; }, // a turn by a around v
    tilt = (a, b, g) => { const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g); return [cg * cb, sg * cb, -sb, cg * sb * sa - sg * ca, sg * sb * sa + cg * ca, cb * sa, cg * sb * ca + sg * sa, sg * sb * ca - cg * sa, cb * ca]; }; // a turn around x, then around y, then around z
  const moved = (B, o, p) => [0, 1, 2].map(k => B[o + 4 * k] * p[0] + B[o + 4 * k + 1] * p[1] + B[o + 4 * k + 2] * p[2] + B[o + 4 * k + 3]); // where a point of a part is in a pose. B: the bones of the pose as the renderer takes them, o: where that of the part begins
  const facing = (yaw, pitch) => { const C = Math.cos(yaw), S = Math.sin(yaw), c = Math.cos(pitch), s = Math.sin(pitch), back = [S * c, -C * c, s], right = [C, S, 0]; return { right, up: cross(back, right), back }; }; // the three ways of a camera, for one that looks at the middle. back: towards it
  const curve = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); // smoothly from b to c, in a row of values
  const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hsl = (h, s, l) => { h = ((h % 360) + 360) % 360 / 30; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; }, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

  // ---- plain words for numbers
  const num = v => v >= 100 ? Math.round(v).toLocaleString('en') : String(+v.toPrecision(2)), whole = v => Math.round(v).toLocaleString('en');
  const metre = v => v < .01 ? num(v * 1000) + ' mm' : v < 1 ? num(v * 100) + ' cm' : num(v) + ' m', kilo = v => v < .001 ? num(v * 1e6) + ' mg' : v < 1 ? num(v * 1000) + ' g' : v < 1000 ? num(v) + ' kg' : num(v / 1000) + ' t';
  const list = L => L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L.at(-1) : L[0] || '';

  // ---- the page
  const $ = id => document.getElementById(id), el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }, fine = () => matchMedia('(pointer:fine)').matches; // fine: there is a mouse
  // the lines of a panel that say how it goes, or what went wrong. which: finds them (a CSS selector)
  const teller = which => (t, bad) => { for (const e of document.querySelectorAll(which)) { e.textContent = t; e.classList.toggle('bad', !!bad); } };
  // how far something has come, 0 to 1, as a bar (.fillbar)
  const bar = (id, share) => { $(id).style.setProperty('--v', (100 * share).toFixed(1) + '%'); $(id).setAttribute('aria-valuenow', Math.round(100 * share)); };
  // buttons of which one is on. items: [key, text, { icon, note: a small line under it, off }], pick: is told the key, and calls this again if something has changed. The buttons stay as long as the keys do, so that the focus stays too
  function radios(box, items, now, pick, label) {
    if (box.children.length !== items.length || items.some(([k], i) => box.children[i].dataset.k !== k)) box.replaceChildren(...items.map(([k]) => { const b = el('button'); b.setAttribute('role', 'radio'); b.dataset.k = k; return b; }));
    const take = k => { pick(k); const e = box.querySelector('[aria-checked=true]'); if (e) e.focus({ preventScroll: true }); }; box.setAttribute('role', 'radiogroup'); if (label) box.setAttribute('aria-label', label);
    items.forEach(([k, text, { icon = '', note, off = false } = {}], i) => { const b = box.children[i]; b.innerHTML = icon; b.append(el('span', { textContent: text }), ...(note ? [el('small', { textContent: note })] : [])); b.disabled = !!off; b.setAttribute('aria-checked', k === now); b.tabIndex = k === now ? 0 : -1; b.onclick = () => take(k); });
    box.onkeydown = e => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const L = items.filter(i => !i[2] || !i[2].off); take(L[(L.findIndex(i => i[0] === now) + d + L.length) % L.length][0]); };
  }
  // a row of tabs. L: [key, its button, what it shows], pick: is told the key. Gives the function that shows one of them
  function tabs(L, pick) {
    for (const [k, b] of L) b.onclick = () => pick(k); L[0][1].parentNode.onkeydown = e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; const [k, b] = L[(L.findIndex(t => t[1].tabIndex === 0) + d + L.length) % L.length]; pick(k); b.focus(); };
    return now => { for (const [k, b, pane] of L) { const on = k === now; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; pane.hidden = !on; } };
  }
  // a button that asks before it does something: the first press shows ask(), the second one does it. Gives the function that takes the question back
  function sure(b, ask, act) {
    const words = b.textContent; let timer = 0; const calm = () => { clearTimeout(timer); timer = 0; b.textContent = words; b.classList.remove('bad'); };
    b.onclick = () => { if (timer) { calm(); return act(); } b.textContent = ask(); b.classList.add('bad'); timer = setTimeout(calm, 5000); }; return calm;
  }

  return { TAU, clamp, lerp, ease, soft, out, frac, near, add, sub, times, dot, cross, len, unit, mul, flip, turned, spin, tilt, moved, facing, curve, random, hsl, hex, num, whole, metre, kilo, list, $, el, fine, teller, bar, radios, tabs, sure };
})();
if (typeof module !== 'undefined') module.exports = Kit;
