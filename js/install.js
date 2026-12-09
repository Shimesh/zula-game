// "Install the game": a clear button on the main menu, the browser's own install prompt when it offers one,
// and step-by-step instructions for iPhone, Android and computers.
const $ = id => document.getElementById(id);
let deferred = null;
export const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
const isSafari = isIOS && !/CriOS|FxiOS|EdgiOS/.test(ua);

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; refresh(); });
window.addEventListener('appinstalled', () => { deferred = null; refresh(); toast('✓ המשחק הותקן! מחפשים את האייקון "הזולה" במסך הבית'); });

function toast(t) { const el = $('toast'); if (!el) return; el.textContent = t; el.style.opacity = 1; clearTimeout(toast.t); toast.t = setTimeout(() => el.style.opacity = 0, 4200); }

function refresh() {
  const b = $('btnInstall'); if (!b) return;
  b.classList.toggle('hide', standalone());
  const go = $('instGo'); if (go) go.classList.toggle('hide', !deferred);
}

const STEPS = {
  ios: { t: '🍎 אייפון / אייפד', s: isIOS && !isSafari ? ['קודם פותחים את הקישור בספארי (בכרום באייפון אי אפשר להתקין)'] : [],
    l: ['בספארי, לוחצים על כפתור השיתוף <b class="k">⬆︎</b> (ריבוע עם חץ למעלה, בתחתית המסך)', 'גוללים ובוחרים <b>"הוספה למסך הבית"</b> ➕', 'לוחצים <b>"הוסף"</b> בפינה למעלה', 'מופיע אייקון "הזולה" במסך הבית. משחקים ממנו, במסך מלא'] },
  android: { t: '🤖 אנדרואיד', s: [],
    l: ['בכרום, לוחצים על שלוש הנקודות <b class="k">⋮</b> למעלה', 'בוחרים <b>"התקנת אפליקציה"</b> או <b>"הוספה למסך הבית"</b>', 'מאשרים <b>"התקנה"</b>', 'מופיע אייקון "הזולה" עם שאר האפליקציות'] },
  pc: { t: '💻 מחשב', s: [],
    l: ['בכרום או אדג׳, לוחצים על אייקון ההתקנה <b class="k">⊕</b> בצד של שורת הכתובת', 'או: תפריט <b class="k">⋮</b> ← <b>"שמירה ושיתוף"</b> ← <b>"התקנת הדף כאפליקציה"</b>', 'המשחק נפתח בחלון משלו, עם אייקון בשולחן העבודה'] },
};
function render() {
  const box = $('instSteps'); box.innerHTML = '';
  const order = isIOS ? ['ios', 'android', 'pc'] : isAndroid ? ['android', 'ios', 'pc'] : ['pc', 'android', 'ios'];
  order.forEach((k, i) => {
    const S = STEPS[k]; const d = document.createElement('details'); if (i === 0) { d.open = true; d.className = 'mine'; }
    const sm = document.createElement('summary'); sm.textContent = S.t + (i === 0 ? '  ·  המכשיר שלך' : ''); d.appendChild(sm);
    for (const w of S.s) { const p = document.createElement('p'); p.className = 'warn'; p.textContent = '⚠️ ' + w; d.appendChild(p); }
    const ol = document.createElement('ol'); for (const s of S.l) { const li = document.createElement('li'); li.innerHTML = s; ol.appendChild(li); } d.appendChild(ol);
    box.appendChild(d);
  });
  $('instDone').classList.toggle('hide', !standalone());
  refresh(); checkInstalled();
}
// one tap: where the browser offers its own install prompt, the button opens it at once; otherwise the steps
export async function openInstall() {
  if (deferred) { const d = deferred; d.prompt(); const r = await d.userChoice.catch(() => null); deferred = null; refresh(); if (r && r.outcome === 'accepted') return; }
  render(); $('install').classList.remove('hide');
}
// already installed on this device (but opened in the browser): say so, and how to open it from the icon
let installedApp = false;
async function checkInstalled() {
  try { if (navigator.getInstalledRelatedApps) { const a = await navigator.getInstalledRelatedApps(); installedApp = a.length > 0; } } catch (e) { }
  const t = $('instHave'); if (t) t.classList.toggle('hide', !installedApp);
  const b = $('btnInstall'); if (b && installedApp) b.querySelector('span').innerHTML = 'מותקן<small>לפתוח מהאייקון</small>';
}
export function initInstall() {
  const b = $('btnInstall'); if (!b) return;
  b.onclick = openInstall;
  $('instClose').onclick = () => $('install').classList.add('hide');
  $('install').onclick = e => { if (e.target.id === 'install') $('install').classList.add('hide'); };
  $('instGo').onclick = async () => { if (!deferred) return; deferred.prompt(); const r = await deferred.userChoice.catch(() => null); deferred = null; refresh(); if (r && r.outcome === 'accepted') $('install').classList.add('hide'); };
  refresh(); checkInstalled();
}
