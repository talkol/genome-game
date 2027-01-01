// Playlog's part in a game's page. It tells Playlog that somebody plays, what, and for how long. It keeps nothing on the device and knows nothing about the player.
// <script src="playlog.js" data-game="kaiju"></script>, and then from the game: playlog.mode('Fight') on entering a mode and playlog.mode() on leaving it, playlog.start('Fight') when a match begins and playlog.end() when it is over (playlog.leave() if the player leaves it, which playlog.mode() does too), playlog.pick('arena', 'City') for anything else that has a list.
// Not counted: pages that are not at the game's own address, programs that drive a browser, and devices that were once opened with ?playlog=off (?playlog=on counts them again).
// A match counts once it was fought for half a minute, or to its end if that comes sooner. So one that the player leaves in the middle counts too.
// HOME: where Playlog lives. While it is empty nothing is sent.
(() => {
  const HOME = 'https://playlog.talkol.workers.dev', SITES = ['jaegervskaiju.com', 'genome.land'], BEAT = 120, FOUGHT = 30, game = document.currentScript?.dataset.game, own = h => h.replace(/^www\./, '');
  const q = new URLSearchParams(location.search), want = q.get('playlog'), put = want === 'off' || want === 'on'; let off = false; try { if (put) want === 'off' ? localStorage.setItem('playlog', 'off') : localStorage.removeItem('playlog'); off = localStorage.getItem('playlog') === 'off'; } catch {}
  if (put) addEventListener('load', () => { const d = document.createElement('div'); d.textContent = off ? 'This device is not counted' : 'This device is counted'; d.setAttribute('role', 'status'); d.style.cssText = 'position:fixed;z-index:99999;left:50%;top:max(16px,env(safe-area-inset-top));transform:translateX(-50%);padding:10px 16px;border-radius:10px;background:#191919;color:#fff;font:600 15px system-ui'; document.body.append(d); setTimeout(() => d.remove(), 5000); });
  const here = globalThis.PLAYLOG_TEST ?? null, live = here || (HOME && SITES.includes(own(location.hostname)) && !navigator.webdriver && !off);

  // A page that only forwards to the game adds from= itself, or the game would take that page for where the player came from.
  let from = q.get('from') || q.get('utm_source') || '', inside = false; try { const r = own(new URL(document.referrer).hostname); if (r === own(location.hostname)) inside = !q.has('from'); else from ||= r; } catch {}
  if (q.has('from') || put) { q.delete('from'); q.delete('playlog'); const s = q.toString(); history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash); }
  const again = ['reload', 'back_forward'].includes(performance.getEntriesByType('navigation')[0]?.type), coarse = matchMedia('(pointer: coarse)').matches, device = !coarse ? 'Computer' : Math.min(screen.width, screen.height) < 600 ? 'Phone' : 'Tablet';

  let list = [], mode = null, match = null, since = null, opened = inside || again, begun = false;      // since: when the page was last looked at, or the last time it was told
  const now = () => performance.now() / 1000, told = () => { if (since === null) return; const s = Math.round(now() - since); if (s < 1) return; since += s; list.push(['time', '', 0, s]); if (mode) list.push(['mode', mode, 0, s]); if (!match) return; match.time += s; if (match.counted) list.push(['match', match.name, 0, s]); else if (match.time >= FOUGHT) count(); };
  const count = () => { match.counted = true; list.push(['match', match.name, 1, match.time]); };
  const send = bye => { told(); if (!begun || !live || (!list.length && opened && !bye)) { if (!live) list = []; return; } const say = { g: game, f: from, d: device, e: list.splice(0, 40) }; if (!opened) { say.o = 1; opened = true; } if (bye) say.b = 1; navigator.sendBeacon((here || HOME) + '/p', JSON.stringify(say)); };
  const look = () => { if (document.visibilityState === 'visible') since ??= now(); else if (since !== null) { send(true); since = null; } }; document.addEventListener('visibilitychange', look); addEventListener('pagehide', () => { if (since !== null) { send(true); since = null; } }); look();
  setTimeout(() => { begun = true; if (since !== null) send(); }, 2000); setInterval(() => { if (since !== null) send(); }, BEAT * 1000);      // who leaves within two seconds did not come to play

  globalThis.playlog = {
    mode(name = null) { this.leave(); mode = name; if (name) list.push(['mode', name, 1, 0]); },
    start(name) { told(); match = { name, time: 0, counted: false }; },
    end() { told(); if (match && !match.counted && match.time >= 5) count(); match = null; if (begun) send(); },
    leave() { told(); match = null; },
    pick(kind, name) { list.push([kind, name, 1, 0]); },
  };
})();
