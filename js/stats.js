// Visitor statistics for the game's owner, with GoatCounter (free, no cookies, no personal data).
// The numbers are seen only in the owner's GoatCounter dashboard, behind his login.
// Opening the game once with ?admin=1 marks that browser as the owner's: it is not counted (and ?admin=0 undoes it).
const CODE = 'zulabarak';
const KEY = 'zula_admin';
let ready = false; const queue = [];
const isAdmin = () => { try { return localStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
export const standaloneNow = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
function send(path, title) {
  if (isAdmin()) return;
  if (!ready) { queue.push([path, title]); return; }
  try { window.goatcounter.count({ path, title: title || path, event: true }); } catch (e) { }
}
export function ev(path, title) { send(path, title); }
export function initStats() {
  const q = new URLSearchParams(location.search);
  try { if (q.get('admin') === '1') localStorage.setItem(KEY, '1'); if (q.get('admin') === '0') localStorage.removeItem(KEY); } catch (e) { }
  if (isAdmin() || location.hostname === 'localhost' || location.hostname === '127.0.0.1') return;
  // the page view itself: launches of the installed app are counted under their own path
  window.goatcounter = { path: p => (standaloneNow() ? '/app' : p.replace(/\?.*$/, '')), allow_local: false };
  const s = document.createElement('script'); s.async = true; s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `https://${CODE}.goatcounter.com/count`;
  s.onload = () => { ready = true; for (const [p, t] of queue.splice(0)) send(p, t); };
  document.head.appendChild(s);
  window.addEventListener('appinstalled', () => send('install', 'התקנת המשחק'));
}
