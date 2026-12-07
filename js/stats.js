// Statistics for the game's owner, kept in free anonymous counters (Abacus: no account, no cookies, no personal data:
// only numbers such as "visits today"). Opening the game once with ?admin=1 marks that browser as the owner's:
// it is not counted, and it gets a 📊 button that opens the statistics panel. ?admin=0 undoes it.
import { CAST, PLAYABLE } from './data.js';
import { TROPHIES } from './missions.js';
const API = 'https://abacus.jasoncameron.dev', NS = 'zulabarak2000', KEY = 'zula_admin', SEEN = 'zula_seen';
const MINIS = { modem: 'מודם', backgammon: 'שש־בש', capoeira: 'קפוארה', orange: 'תפוזים', trivia: 'טריוויה', dance: 'ריקודים', penalty: 'פנדלים', darts: 'חיצים', fifast: 'פיפא סטריט', spikes: 'ג׳ל', pee: 'קו היורים', squat: 'סקוואט', camera: 'מצלמה', change: 'עודף', breathe: 'נשימות', cds: 'דיסקים', odds: 'מה הסיכוי', cereal: 'קורנפלקס' };
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } }, del: k => { try { localStorage.removeItem(k); } catch (e) { } } };
export const isAdmin = () => ls.get(KEY) === '1';
const local = () => ['localhost', '127.0.0.1'].includes(location.hostname);
export const standaloneNow = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
const dayKey = (d = new Date()) => d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
// counting: one request at a time, a little apart (the service allows 30 requests in 10 seconds)
const q = []; let busy = false;
function pump() { if (busy || !q.length) return; busy = true; const k = q.shift(); fetch(`${API}/hit/${NS}/${k}`, { mode: 'cors' }).catch(() => { }).finally(() => setTimeout(() => { busy = false; pump(); }, 400)); }
function hit(k) { if (isAdmin() || local()) return; q.push(k.replace(/[^a-zA-Z0-9_-]/g, '_')); pump(); }
export function ev(path) {   // play, char/x, mini/x, trophy/x
  const [a, b] = path.split('/'); const k = { play: 'plays', char: 'c-', mini: 'm-', trophy: 't-' }[a]; if (!k) return; hit(b ? k + b : k);
}
export function initStats() {
  const p = new URLSearchParams(location.search);
  if (p.get('admin') === '1') ls.set(KEY, '1'); if (p.get('admin') === '0') ls.del(KEY);
  const today = dayKey(), seen = ls.get(SEEN);
  hit('visits'); hit('d-' + today);
  if (!seen) hit('visitors'); else if (seen !== today) hit('returning');
  if (seen !== today) hit('u-' + today);
  ls.set(SEEN, today);
  if (standaloneNow()) hit('appopen');
  addEventListener('appinstalled', () => hit('installs'));
  if (isAdmin()) addButton();
}
// ---------------- the owner's panel ----------------
function addButton() {
  const add = () => { const h = document.querySelector('#menu .hbtns'); if (!h || document.getElementById('btnStats')) return; const b = document.createElement('button'); b.id = 'btnStats'; b.textContent = '📊'; b.title = 'נתוני מנהל'; b.setAttribute('aria-label', 'נתוני מנהל'); b.onclick = openPanel; h.prepend(b); };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', add); else add();
  const st = document.createElement('style'); st.textContent = `#admin{position:fixed;inset:0;z-index:60;display:grid;place-items:center;background:rgba(5,4,10,.82);padding:calc(10px + var(--sat,0px)) 10px calc(10px + var(--sab,0px));direction:rtl;font-family:Rubik,sans-serif}
#admin .card{background:#1d1830;border-radius:22px;padding:16px 18px;width:min(640px,96vw);max-height:92dvh;overflow:auto;border:2px solid #ff9f43;box-shadow:0 20px 60px #000c;color:#fff}
#admin h2{font-family:Secular,Rubik,sans-serif;color:#ff9f43;margin:0 0 4px;font-size:26px}#admin .x{float:left;background:#3b3358;border:0;color:#fff;border-radius:12px;padding:6px 12px;font-size:16px}
#admin .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin:10px 0}#admin .tile{background:#2a2342;border-radius:14px;padding:10px;text-align:center}#admin .tile b{display:block;font-size:28px;color:#ffd23f}#admin .tile span{font-size:13px;opacity:.85}
#admin h3{font-size:16px;margin:14px 0 6px;color:#ffb347}#admin .row{display:grid;grid-template-columns:110px 1fr 44px;gap:8px;align-items:center;font-size:14px;margin:4px 0}#admin .bar{height:12px;border-radius:6px;background:#3b3358;overflow:hidden}#admin .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff9f43,#ffd23f)}#admin .n{text-align:left;font-variant-numeric:tabular-nums}#admin small{opacity:.7}`;
  document.head.appendChild(st);
}
async function get(k) { try { const r = await fetch(`${API}/get/${NS}/${k}`); if (!r.ok) return 0; const j = await r.json(); return j.value || 0; } catch (e) { return null; } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function bars(box, rows) {
  const max = Math.max(1, ...rows.map(r => r[1] || 0)); box.innerHTML = '';
  for (const [name, v] of rows) { const r = el('div', 'row'); r.append(el('span', '', name)); const b = el('div', 'bar'); const i = el('i'); i.style.width = (100 * (v || 0) / max) + '%'; b.append(i); r.append(b, el('span', 'n', v == null ? '?' : String(v))); box.append(r); }
}
async function openPanel() {
  let ov = document.getElementById('admin'); if (ov) ov.remove();
  ov = el('div'); ov.id = 'admin'; const c = el('div', 'card'); ov.append(c); document.body.append(ov);
  const x = el('button', 'x', 'סגירה'); x.onclick = () => ov.remove(); ov.onclick = e => { if (e.target === ov) ov.remove(); };
  c.append(x, el('h2', '', '📊 נתוני מנהל'), el('small', '', 'רק אצלך. הכניסות שלך מהמכשיר הזה לא נספרות.'));
  const tiles = el('div', 'tiles'); c.append(tiles);
  const T = [['visits', 'כניסות'], ['visitors', 'מכשירים שונים'], ['returning', 'חזרו ביום אחר'], ['plays', 'התחילו לשחק'], ['appopen', 'נפתח מהאייקון'], ['installs', 'התקנות']];
  const tv = {}; for (const [k, n] of T) { const t = el('div', 'tile'); tv[k] = el('b', '', '…'); t.append(tv[k], el('span', '', n)); tiles.append(t); }
  const sec = (title, note) => { c.append(el('h3', '', title)); if (note) c.append(el('small', '', note)); const b = el('div'); b.append(el('small', '', 'טוען…')); c.append(b); return b; };
  const dBox = sec('7 הימים האחרונים', 'כניסות · ובסוגריים מכשירים שונים'), cBox = sec('בתור מי שיחקו'), mBox = sec('משחקונים'), tBox = sec('משימות וגביעים');
  c.append(el('small', '', 'התקנות נספרות רק באנדרואיד ובמחשב. באייפון רואים רק פתיחות מהאייקון.'));
  for (const [k] of T) { tv[k].textContent = String(await get(k) ?? '?'); await sleep(350); }
  const days = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push(d); }
  const dr = []; for (const d of days) { const v = await get('d-' + dayKey(d)); await sleep(350); const u = await get('u-' + dayKey(d)); await sleep(350); dr.push([d.toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' }) + ` (${u ?? '?'})`, v]); }
  bars(dBox, dr);
  const cr = []; for (const id of PLAYABLE) { cr.push([CAST[id].name, await get('c-' + id)]); await sleep(350); } bars(cBox, cr.sort((a, b) => (b[1] || 0) - (a[1] || 0)));
  const mr = []; for (const [id, n] of Object.entries(MINIS)) { mr.push([n, await get('m-' + id)]); await sleep(350); } bars(mBox, mr.sort((a, b) => (b[1] || 0) - (a[1] || 0)));
  const tr = []; for (const [id, n] of TROPHIES) { tr.push([n, await get('t-' + id)]); await sleep(350); } bars(tBox, tr.filter(r => r[1]).sort((a, b) => (b[1] || 0) - (a[1] || 0)));
  if (!tBox.children.length) tBox.append(el('small', '', 'עוד אין.'));
}
