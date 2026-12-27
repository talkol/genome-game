// Panels that can be made taller. The title is dragged or flicked up for a larger view, and down again to where it was. The bar in the middle of the title does the same with a tap or a key.
// A panel grows over the picture behind it. The picture keeps its size, so nothing has to be drawn anew meanwhile.
const Sheet = (() => {
  const all = [], FLICK = .2, of = box => all.find(s => s.box === box); // pixels per millisecond
  const put = (s, up) => { s.up = up; s.box.style.setProperty('--up', up.toFixed(1) + 'px'); };
  // how far it can go: up to what has to stay visible above it, and with a body no further than that needs. --rest: how tall it is without that, for a panel that is only as tall as its content (style.css)
  function measure(s) {
    const b = s.box, now = b.getBoundingClientRect().height, up = s.up, body = s.body && s.body(); b.style.transition = 'none'; b.style.removeProperty('--rest'); put(s, 0); const r = b.getBoundingClientRect(), more = body ? body.scrollHeight - body.clientHeight : 1e4;
    s.max = s.when() && r.height ? Math.max(0, Math.min(more, r.top - s.top())) : 0; if (s.max < 16) s.max = 0; s.cap = s.max ? r.height : 1e9; s.grab.hidden = !s.max; if (s.max) b.style.setProperty('--rest', r.height + 'px'); put(s, up); b.getBoundingClientRect(); b.style.transition = ''; return now - r.height;
  }
  function set(s, big) { s.big = big && s.max > 0; s.grab.setAttribute('aria-expanded', s.big); put(s, s.big ? s.max : 0); }
  function fit(box) { const s = of(box); measure(s); s.box.classList.add('drag'); set(s, s.big); box.getBoundingClientRect(); s.box.classList.remove('drag'); } // after its content or the screen has changed
  // body: gives what scrolls in a panel that covers something worth seeing. Such a panel only goes up to show what is hidden in there
  function attach(box, titles, { top, body = null, when = () => true }) {
    const grab = document.createElement('button'), s = { box, grab, top, body, when, up: 0, max: 0, cap: 1e9, big: false }; let d = null, swallow = false;
    grab.type = 'button'; grab.className = 'grab'; grab.setAttribute('aria-label', 'Larger view'); grab.setAttribute('aria-expanded', 'false'); titles[0].append(grab); all.push(s); grab.onclick = () => { measure(s); set(s, !s.big); };
    for (const t of titles) {
      t.classList.add('title');
      t.addEventListener('pointerdown', e => { swallow = false; box.classList.remove('drag'); d = null; if (!e.isPrimary || e.button || !when()) return; const from = measure(s); if (!s.max) return; box.classList.add('drag'); put(s, from); d = { id: e.pointerId, y: e.clientY, from, on: false, way: [[e.timeStamp, e.clientY]] }; });
      t.addEventListener('pointermove', e => {
        if (!d || e.pointerId !== d.id) return; if (!d.on) { if (Math.abs(e.clientY - d.y) < 6) return; d.on = true; d.y = e.clientY; t.setPointerCapture(d.id); }
        d.way = [...d.way.filter(w => e.timeStamp - w[0] < 100), [e.timeStamp, e.clientY]]; put(s, Math.min(s.max, Math.max(0, d.from + d.y - e.clientY)));
      });
      const end = e => { // a flick decides by its direction, a slow drag by where it was let go
        if (!d || e.pointerId !== d.id) return; const { on, way } = d; d = null; if (!on) { box.classList.remove('drag'); set(s, s.big); return; } swallow = e.type === 'pointerup'; const w = way.find(w => e.timeStamp - w[0] < 100), v = w && e.timeStamp > w[0] ? (w[1] - way.at(-1)[1]) / (e.timeStamp - w[0]) : 0; box.classList.remove('drag'); set(s, Math.abs(v) > FLICK ? v > 0 : s.up > s.max / 2);
      };
      t.addEventListener('pointerup', end); t.addEventListener('pointercancel', end); t.addEventListener('click', e => { if (swallow && e.detail) { e.preventDefault(); e.stopPropagation(); } swallow = false; }, true); // letting go over a button does not press it
    }
  }
  // something was chosen that shows in the picture: make room for it, and keep the choice in sight
  function lower() {
    let any = false; for (const s of all) if (s.big) { any = true; set(s, false); setTimeout(() => { const c = [...s.box.querySelectorAll('[aria-current=true],[aria-pressed=true]')].find(c => c.getClientRects().length); if (c && !s.big) c.scrollIntoView({ block: 'nearest' }); }, 480); } return any;
  }
  return {
    attach, fit, lower, resized: () => all.forEach(s => { if (s.box.getClientRects().length) fit(s.box); }),
    reset: box => { set(of(box), false); }, // for a panel that is not on the screen
    low: box => Math.min(box.offsetHeight, of(box).cap), // its height without the larger view
  };
})();
