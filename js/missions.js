// Story missions (GTA style, started from the Nokia), the ICQ log and the trophy cabinet.
import { PLACES, R, remap, remapYaw } from './world.js';
import { ICQ_CHATS } from './smsdata.js';
import { route as cityRoute } from './city.js';
import { SFX } from './audio.js';
import { makeCharacter } from './chars.js';
import { makeCar, stepCar, seatPos } from './cars.js';

let G = null;
const $ = id => document.getElementById(id);
const ABORT = { abort: true };

const LIST = [
  { id: 'm1', name: 'ג\'ייק', sub: 'סוויטי ב־ICQ, תבנית ביצים, והג\'יפ של רונן', reward: 60, run: m1 },
  { id: 'm2', name: 'באג 2000', sub: '23:57. נגמרו הגרעינים. כל העולם מחכה לבאג', reward: 60, run: m2 },
  { id: 'm3', name: 'מבצע קפלינסקי', sub: 'הדיסק של ריקו והסקודה הלבנה', reward: 80, run: m3 },
  { id: 'm4', name: 'האפטר', sub: 'ורדה זרקה את כולם. עוברים למקלט', reward: 70, run: m4 },
  { id: 'm5', name: 'מלחמת ביצים', sub: '3 דקות בפארק. מי שחוטף הכי פחות מנצח', reward: 80, run: m5 },
  { id: 'm6', name: 'שקשוקה', sub: 'סאפו רעב. ביצים, עגבניות ופיתות לפני שכולם נרדמים', reward: 70, run: m6 },
  { id: 'm7', name: 'מעקב אחרי הסקודה', sub: 'קפלינסקי החרים את הדיסקים. לעקוב אחריו עד המחבוא', reward: 90, run: m7 },
  { id: 'm8', name: 'מי אכל לי את הקורנפלקס?!', sub: 'חקירה בשכונה. ארבעה חשודים, אשם אחד', reward: 80, run: m8 },
  { id: 'm9', name: 'שליח של אורטל', sub: 'שלוש מנות, שלושה בתים, ארבע דקות. אל תאכל בדרך', reward: 90, run: m9 },
  { id: 'm10', name: 'הסרט של שימש', sub: 'שימש מצלם סרט על השכונה. צריך שחקן', reward: 90, run: m10 },
];
export const TROPHIES = [['m1', 'מבצע ביצים ראשון'], ['m2', 'שרדנו את 2000'], ['m3', 'זה רק דיסק'], ['m4', 'מלך האפטר'], ['m5', 'אלוף מלחמת הביצים'], ['m6', 'שף השקשוקה'], ['m7', 'בלש של סקודות'], ['m8', 'שרלוק של הזולה'], ['m9', 'שליח השנה'], ['m10', 'כוכב קולנוע'], ['race', 'מלך הכביש של פ״ת'], ['war', 'מלך מלחמת הביצים אונליין'],
  ['bg', 'ניצחת את קידר בשש־בש'], ['capo', 'קפוארה מול ברדוגו'], ['orange', 'קילוף בספירלה מושלמת'], ['trivia', 'המוח של הזולה'], ['dance', 'מלך הרחבה בצוף'], ['escape', 'ברחת מקפלינסקי'], ['varda', 'ורדה תפסה אותך'], ['egg50', '50 ביצים בפגיעה'],
  ['h_shimesh', 'צלם הזולה'], ['h_gili', 'המחשבון של פ״ת'], ['h_shlompi', 'קארמה נקייה'], ['h_rico', 'הצורב של פתח תקווה'], ['h_idan', 'סטטיסטיקאי'], ['h_atias', 'קערה מלאה'], ['bff', 'חבר אמיתי בזולה'], ['allfriends', 'מלך החבר׳ה'], ['snake', 'אלוף הסנייק'], ['ps2', 'מלך הפלייסטיישן'], ['darts', 'יד יציבה'], ['fifast', 'מלך פיפא סטריט'], ['spikes', 'אומן הג׳ל'], ['squat', 'יום רגליים'], ['paprika', 'קבוע בפפריקה'], ['pee', 'מלך קו היורים']];

const icqLog = [];
let cur = null;           // running mission {def, cancel}
let phoneTab = 'm';
let hits = 0;

export const Missions = {
  buyEggs() { buyEggs(); },
  freezeTime: false,
  init(g) {
    G = g;
    G.on('egg-hit', e => { hits++; if (hits === 50) G.trophy('egg50', '50 ביצים בפגיעה'); });
    G.on('escaped', () => G.trophy('escape', 'ברחת מקפלינסקי'));
    G.on('busted', who => { if (who === 'varda') G.trophy('varda', 'ורדה תפסה אותך'); });
  },
  onStart() {
    if (!icqLog.length) { icq('Sweety17', 'היי BaRaK_KiNg :) אתה שם?'); icq('קידר', 'יאללה מה קורה הערב? באים לזולה?'); }
    const next = LIST.find(m => !G.save.done[m.id]);
    if (next && !cur) setTimeout(() => { if (!cur) { SFX.nokia(); G.toast('📱 הודעה חדשה בטלפון. משימה: "' + next.name + '"', 3800); G.phoneNotify && G.phoneNotify('m'); } }, 2500);
    G.setWaypoint(null); G.setObjective(cur ? cur.obj : '');
  },
  openPhone(tab) { G.openPhone(tab === 'icq' ? 'icq' : tab ? 'missions' : null); },
  renderMissions(el) { renderMissions(el); },
  renderIcq(el) { renderIcq(el); },
  icqCount: () => icqLog.length,
  icqChat() {   // the friends chatting among themselves, a message every few seconds, each chat once before any repeats
    const used = (G.save.icqUsed = G.save.icqUsed || []); let i = ICQ_CHATS.findIndex((_, k) => !used.includes(k)); if (i < 0) { G.save.icqUsed = []; i = 0; }
    G.save.icqUsed.push(i); ICQ_CHATS[i].forEach(([who, text], n) => setTimeout(() => icq(who, text), n * (1800 + Math.random() * 1200)));
  },
  update(dt) { if (cur && cur.tick) cur.tick(dt); },
  talk(id) { return cur && cur.onTalk ? cur.onTalk(id) : false; },
  trigger(id) { return cur && cur.onTrigger ? cur.onTrigger(id) : false; },
  actionHint(p) {
    if (cur && cur.hint) { const h = cur.hint(p); if (h) return h; }
    // buying eggs at the pitzutsia is always possible
    const P = PLACES.pitz; const d = Math.hypot(p.x - P.x, p.z - (P.z - 0.5));
    if (!p.interior && d < 3.2) return { kind: 'mission', d, label: 'ביצים ₪10', fn: () => buyEggs() };
    return null;
  },
  trophyList: () => TROPHIES,
  start(id) { const m = LIST.find(x => x.id === id); if (m) startMission(m); },
  next() { const m = LIST.find(x => !G.save.done[x.id]); return m ? m.name : null; },
  get running() { return cur; },
};

function buyEggs() {
  const price = G.me.char === 'gili' && G.me.powerT > 0 ? 5 : 10;
  if (G.save.money < price) { G.toast('אין מספיק כסף. עושים משימות או משחקונים'); SFX.fail(); return; }
  G.money(-price); G.me.eggs += 12; document.getElementById('eggN').textContent = G.me.eggs; G.toast('תבנית ביצים! 🥚 ×12'); G.emit('bought-eggs');
}

function icq(from, text) { icqLog.push({ from, text, t: G ? G.getTime() : 20 }); if (G) { SFX.icq(); G.phoneNotify && G.phoneNotify('icq'); } if (icqLog.length > 40) icqLog.shift(); }

function renderIcq(lcd) {
  const box = document.createElement('div'); box.className = 'icq';
  for (const m of icqLog.slice().reverse()) { const p = document.createElement('p'); const b = document.createElement('b'); b.textContent = m.from + ': '; p.append(b, document.createTextNode(m.text)); box.appendChild(p); }
  lcd.appendChild(box);
}
function renderMissions(lcd) {
  const h = document.createElement('div'); h.className = 'ph-sub'; h.textContent = 'בארנק: ₪' + G.save.money + ' · ' + LIST.filter(m => G.save.done[m.id]).length + '/' + LIST.length + ' הושלמו'; lcd.appendChild(h);
  if (cur) {
    const b = document.createElement('button'); b.className = 'm'; b.innerHTML = '<span></span><span>✖</span>'; b.children[0].textContent = 'לבטל: ' + cur.def.name;
    b.onclick = () => { abortMission('בוטלה'); closePhone(); }; lcd.appendChild(b);
  }
  for (const m of LIST) {
    const b = document.createElement('button'); b.className = 'm' + (G.save.done[m.id] ? ' done' : '');
    const l = document.createElement('span'); l.textContent = (G.save.done[m.id] ? '✔ ' : '') + m.name; const s = document.createElement('small'); s.textContent = m.sub; l.appendChild(s);
    const r = document.createElement('span'); r.textContent = '₪' + m.reward; b.append(l, r);
    b.onclick = () => { closePhone(); startMission(m); }; lcd.appendChild(b);
  }
  const tip = document.createElement('p'); tip.style.cssText = 'font-size:12px;font-weight:400;margin-top:8px'; tip.textContent = 'משחקונים: קפוארה בפארק, קילוף תפוז אצל איצ׳ה, חידון בפפריקה, שש־בש אצל קידר, ריקודים בצוף, ומשחק בכל בית של חבר.'; lcd.appendChild(tip);
}
function closePhone() { G.closePhone(); }

// ---------------- mission runtime ----------------
function startMission(def) {
  if (cur) abortMission(null);
  const ctx = { def, cancelled: false, obj: '', waits: [] };
  cur = ctx;
  G.big(def.name, def.sub, 2600); SFX.nokia();
  SFX.mission();
  def.run(ctx).then(ok => {
    if (cur !== ctx) return;
    finish(ctx, ok);
  }).catch(e => { if (!e || !e.abort) console.error(e); if (cur === ctx) finish(ctx, false, e && e.reason); });
}
function finish(ctx, ok, reason) {
  cleanup(ctx); cur = null; G.setObjective(''); G.setWaypoint(null); G.timerOff(); Missions.freezeTime = false;
  if (ok) { G.big('משימה הושלמה!', '+₪' + ctx.def.reward, 3000); SFX.ok(); G.money(ctx.def.reward); G.save.done[ctx.def.id] = true; G.persist(); G.trophy(ctx.def.id, TROPHIES.find(t => t[0] === ctx.def.id)[1]);
    const next = LIST.find(m => !G.save.done[m.id]); if (next) setTimeout(() => { SFX.nokia(); G.toast('📱 משימה חדשה בטלפון: "' + next.name + '"', 3500); G.phoneNotify && G.phoneNotify('m'); }, 4000); }
  else if (reason !== null) { G.big('המשימה נכשלה', reason || '', 3000); SFX.fail(); }
}
function abortMission(reason) { const c = cur; if (!c) return; c.cancelled = true; c.waits.forEach(w => w.reject(Object.assign({ reason }, ABORT))); finish(c, false, reason ?? null); }
function cleanup(ctx) { (ctx.cleanup || []).forEach(f => { try { f(); } catch (e) { } }); ctx.waits = []; ctx.tick = null; ctx.hint = null; ctx.onTalk = null; ctx.onTrigger = null; }

// helpers available to mission scripts
function H(ctx) {
  const guard = () => { if (ctx.cancelled || cur !== ctx) throw ABORT; };
  const waitFor = (check, every = 0.1) => new Promise((res, rej) => {
    const w = { reject: rej }; ctx.waits.push(w);
    const iv = setInterval(() => { if (ctx.cancelled) { clearInterval(iv); return; } try { const v = check(); if (v) { clearInterval(iv); ctx.waits = ctx.waits.filter(x => x !== w); res(v); } } catch (e) { clearInterval(iv); rej(e); } }, every * 1000);
  });
  const obj = (t, sub = '') => { ctx.obj = t; G.setObjective(t, sub); };
  const onEvent = (name, filter = () => true) => new Promise((res, rej) => { const w = { reject: rej }; ctx.waits.push(w); const off = G.on(name, d => { if (filter(d)) { off(); res(d); } }); (ctx.cleanup = ctx.cleanup || []).push(off); });
  const failOn = (name, reason, filter = () => true) => { const off = G.on(name, d => { if (filter(d) && cur === ctx) { ctx.cancelled = true; ctx.waits.forEach(w => w.reject(Object.assign({ reason }, ABORT))); finish(ctx, false, reason); } }); (ctx.cleanup = ctx.cleanup || []).push(off); };
  // go to a place; when the target is inside an interior, guide to the street door first
  const doors = { zula: R(-3.2, 29.6), after: R(3.2, 31.6), keydar: PLACES.keydar, tsuf: PLACES.tsuf };
  const goTo = async (x, z, r, text, interior = null, sub = '', also = null) => {
    guard(); obj(text, sub);
    const tick = () => { const p = G.player(); if (interior && p.interior !== interior) G.setWaypoint(p.interior ? null : { x: doors[interior].x, z: doors[interior].z }); else G.setWaypoint({ x, z, interior }); };
    const iv = setInterval(tick, 200); tick(); (ctx.cleanup = ctx.cleanup || []).push(() => clearInterval(iv));
    await waitFor(() => { const p = G.player(); return (also && also()) || ((p.interior || null) === interior && Math.hypot(p.x - x, p.z - z) < r); });
    clearInterval(iv); G.setWaypoint(null); guard();
  };
  const say = async (id, gap = 0.3) => { guard(); const d = await G.say(id); await G.wait(d + gap); guard(); };
  const sleep = async s => { await G.wait(s); guard(); };
  return { guard, waitFor, obj, onEvent, failOn, goTo, say, sleep };
}
// a glowing pickup in the world
function pickup(ctx, x, z, color = '#ffd23f', label = '') {
  const T = G.THREE; const g = new T.Group(); const m = new T.Mesh(new T.OctahedronGeometry(0.4), new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 })); m.position.y = 1.2; g.add(m);
  const ring = new T.Mesh(new T.RingGeometry(0.9, 1.1, 24), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, side: T.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  g.position.set(x, 0, z); G.scene.add(g); const spin = setInterval(() => { m.rotation.y += 0.08; m.position.y = 1.2 + Math.sin(performance.now() / 300) * 0.15; }, 30);
  (ctx.cleanup = ctx.cleanup || []).push(() => { clearInterval(spin); G.scene.remove(g); });
  return { g, remove() { clearInterval(spin); G.scene.remove(g); } };
}

// ---------------- 1. Jake ----------------
async function m1(ctx) {
  const h = H(ctx); G.setTime(Math.max(G.getTime(), 21));
  icq('Sweety17', 'נו, BaRaK_KiNg? אתה מתחבר או מה'); SFX.icq();
  await h.goTo(1003.3, -2.5, 1.4, 'להיכנס לזולה ולהתחבר ל־ICQ', 'zula', 'המחשב בפינה, ליד המודם');
  h.obj('להתחבר: לחץ על "מחשב (ICQ)"');
  ctx.onTrigger = id => { if (id === 'pc') { ctx.pcUsed = true; return true; } return false; };
  await h.waitFor(() => ctx.pcUsed); ctx.onTrigger = null;
  const ok = await G.startMini('modem');
  if (!ok) throw Object.assign({ reason: 'ורדה הרימה את הטלפון באמצע החיוג' }, ABORT);
  icq('Sweety17', 'סוף סוף! אני אצל רונן עכשיו 😅 הוא אומר שאתם ילדים קטנים');
  await h.sleep(1.2); await h.say('barak_yalla', 0.4);
  { const e0 = G.me.eggs; await h.goTo(PLACES.pitz.x, PLACES.pitz.z, 4.5, 'לקנות תבנית ביצים בפיצוצייה', null, 'כפתור הפעולה ליד הדלפק', () => G.me.eggs > e0);
    if (G.me.eggs <= e0 && G.me.eggs < 12) { h.obj('לקנות תבנית ביצים (כפתור פעולה)'); await h.waitFor(() => G.me.eggs > e0); } else if (G.me.eggs <= e0) G.toast('יש לך כבר ביצים. יאללה לג\'יפ'); }
  const jeep = G.carById('jeep'); jeep.eggs = 0;
  await h.goTo(jeep.x, jeep.z, 22, 'לנסוע לג\'יפ של רונן', null, 'הג׳יפ חונה ברחוב, הסימון על המפה');
  h.obj('לפגוז את הג\'יפ של רונן: 0/6', 'כפתור 🥚 · הכוונה אוטומטית');
  G.timer(100); h.failOn('timeout', 'רונן יצא לבדוק מה הרעש'); if (G.me.eggs < 12) { G.me.eggs = 12; document.getElementById('eggN').textContent = 12; }
  const tick = setInterval(() => { h.obj('לפגוז את הג\'יפ של רונן: ' + Math.min(6, jeep.eggs) + '/6', 'כפתור 🥚 · הכוונה אוטומטית'); G.setWaypoint({ x: jeep.x, z: jeep.z }); }, 200); ctx.cleanup.push(() => clearInterval(tick));
  await h.waitFor(() => jeep.eggs >= 6); clearInterval(tick); G.timerOff();
  const ronen = G.chars.ronen; if (ronen) { ronen.doEmote('hands', 2); }
  await h.say('ronen_crazy', 0.2);
  G.bumpWanted('k', 1.2); G.toast('השכנים הזמינו את קפלינסקי!');
  h.obj('לברוח: לחזור לזולה או לאבד את קפלינסקי');
  { const d = R(-3.2, 29.6); G.setWaypoint({ x: d.x, z: d.z }); }
  h.failOn('busted', 'קפלינסקי תפס אותך עם ביצים ביד');
  await h.waitFor(() => G.player().interior === 'zula' || G.wanted.k < 1);
  G.wanted.k = 0; G.removeChaser();
  await h.sleep(0.5); await h.say('shimesh_q', 0.2);
  return true;
}

// ---------------- 2. Y2K ----------------
async function m2(ctx) {
  const h = H(ctx);
  await h.goTo(1000, 0, 4, 'לבוא לזולה', 'zula');
  G.setTime(23.95); Missions.freezeTime = true;
  await h.say('barak_shhh', 0.2); G.toast('23:57 – נגמרו הגרעינים!', 2600);
  await h.say('gili_math', 0.2);
  G.timer(150); h.failOn('timeout', 'הגיע 2000 ואין גרעינים. אסון.');
  await h.goTo(PLACES.pitz.x, PLACES.pitz.z, 4.5, 'לרוץ לפיצוצייה לקנות גרעינים', null, 'קחו רכב, אין זמן');
  ctx.hint = p => Math.hypot(p.x - PLACES.pitz.x, p.z - PLACES.pitz.z) < 3.5 && !ctx.seeds ? { kind: 'mission', d: 0, label: 'גרעינים ₪8', fn: () => { if (G.save.money < 8) { G.toast('אין כסף... גילי, תחשב!'); return; } G.money(-8); ctx.seeds = true; G.toast('שקית גרעינים ענקית ✔'); } } : null;
  h.obj('לקנות גרעינים (כפתור פעולה)'); await h.waitFor(() => ctx.seeds); ctx.hint = null;
  // Shlompi's "real seed" at the bus stop
  const P = pickup(ctx, R(-20, -7.3).x, R(-20, -7.3).z, '#ff9ff3');
  { const q = R(-20, -7.3); await h.goTo(q.x, q.z, 2.2, 'שלומפי מבקש: למצוא את "הגרעין האמיתי"', null, 'בתחנת האוטובוס'); }
  P.remove(); await h.say('shlompi_seed', 0.1);
  await h.goTo(1000, -1, 3.5, 'לחזור לזולה לפני חצות!', 'zula');
  G.timerOff();
  // midnight
  G.big('10… 9… 8…', '', 1500); await h.sleep(1.6); G.big('3… 2… 1…', '', 1300); await h.sleep(1.4);
  const f = document.getElementById('fade'); f.style.opacity = 0.92; G.big('2000!', 'אין באג. יש גרעינים.', 2600); await h.sleep(1.2); f.style.opacity = 0;
  G.setTime(0.02); Missions.freezeTime = false;
  await h.say('varda_noise', 0.2); await h.say('cogumelo_jake', 0.1);
  return true;
}

// ---------------- 3. Kaplinsky ----------------
async function m3(ctx) {
  const h = H(ctx); G.setTime(Math.max(G.getTime(), 22));
  await h.goTo(R(-95, -64).x, R(-95, -64).z, 4, 'לפגוש את ריקו בחניה מתחת ומאחורי הבניין של אמא שלו');
  await h.say('rico_whisper', 0.2);
  const P = pickup(ctx, R(-99, -72.5).x, R(-99, -72.5).z, '#7fc8ff');
  await h.goTo(R(-99, -72.5).x, R(-99, -72.5).z, 1.6, 'לקחת את "הדיסק" מהסובארו');
  P.remove(); G.toast('לקחת את הדיסק (X-Boy, טראנס 2000) 💿'); SFX.coin();
  G.wanted.k = 0; G.bumpWanted('k', 3);
  h.obj('קפלינסקי פה! לאבד אותו או להתחבא באפטר', 'סקודה לבנה. רץ מהר, עולה על מדרכות');
  h.failOn('busted', 'זה... זה רק דיסק!');
  await h.waitFor(() => G.wanted.k < 1 || G.player().interior === 'after');
  G.wanted.k = 0; G.removeChaser();
  if (G.player().interior === 'after') G.toast('התחבאת באפטר. קפלינסקי ויתר.');
  await h.say('sagy_jake', 0.2);
  return true;
}

// ---------------- 4. After ----------------
async function m4(ctx) {
  const h = H(ctx); G.setTime(Math.max(G.getTime(), 22.5));
  await h.goTo(1000, 0, 4, 'לבוא לזולה', 'zula');
  await h.say('varda_hotel', 0.3); G.toast('ורדה זרקה את כולם. האפטר במקלט!');
  // gather 3 things for the After
  const items = [
    { ...R(59, -9.8), name: 'חטיפים מהפיצוצייה', col: '#ffd23f' },
    { ...R(-88.5, -104), name: 'גחלים מאיזי (בפפריקה)', col: '#ff6b3d', line: 'izzy_coals' },
    { x: PLACES.ortal.x - 3, z: PLACES.ortal.z - 3, name: 'פתות מאורטל', col: '#ff6b9a' },
  ];
  const got = new Set();
  const marks = items.map(it => pickup(ctx, it.x, it.z, it.col));
  h.obj('להביא לאפטר: חטיפים, גחלים, פתות (0/3)');
  await h.waitFor(() => {
    const p = G.player();
    items.forEach((it, i) => { if (!got.has(i) && !p.interior && Math.hypot(p.x - it.x, p.z - it.z) < 2.2) { got.add(i); marks[i].remove(); SFX.coin(); G.toast('✔ ' + it.name); if (it.line) G.say(it.line); h.obj('להביא לאפטר: חטיפים, גחלים, פתות (' + got.size + '/3)'); } });
    if (got.size < 3) { let best = null, bd = 1e9; items.forEach((it, i) => { if (got.has(i)) return; const d = Math.hypot(p.x - it.x, p.z - it.z); if (d < bd) { bd = d; best = it; } }); if (best) G.setWaypoint({ x: best.x, z: best.z }); }
    return got.size === 3;
  });
  // sneak past Varda's balcony searchlight
  const T = G.THREE; const cone = new T.Mesh(new T.CircleGeometry(5, 24), new T.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: 0.35, depthWrite: false })); cone.rotation.x = -Math.PI / 2; { const q = R(0, 15); cone.position.set(q.x, 0.06, q.z); } G.scene.add(cone); ctx.cleanup.push(() => G.scene.remove(cone));
  const varda = G.chars.varda; G.vardaHold = true; G.vardaOut(true, true); ctx.cleanup.push(() => { G.vardaHold = false; G.vardaOut(false); });
  G.bubble && varda && G.bubble(varda, 'אני רואה הכל מפה!', 3);
  h.obj('להתגנב לאפטר בלי שורדה תראה', 'הפנס של ורדה סורק את החצר. לא לעמוד באור!');
  G.setWaypoint({ x: PLACES.after.x, z: PLACES.after.z });
  let seen = 0;
  ctx.tick = dt => {
    const t = performance.now() / 1000; { const q = R(Math.sin(t * 0.7) * 16, 13 + Math.cos(t * 1.1) * 5); cone.position.set(q.x, 0.06, q.z); G.vardaAim(q.x, q.z); }
    const p = G.player(); if (p.interior) return; const d = Math.hypot(p.x - cone.position.x, p.z - cone.position.z);
    if (d < 5) { seen += dt; cone.material.color.set('#ff6b6b'); if (seen > 0.9) { seen = 0; G.bumpWanted('v', 1.6); } } else { seen = Math.max(0, seen - dt); cone.material.color.set('#fff6c8'); }
  };
  h.failOn('busted', 'ורדה תפסה אותך עם הגחלים', w => w === 'varda');
  await h.waitFor(() => G.player().interior === 'after');
  ctx.tick = null; G.wanted.v = 0; G.vardaHold = false; G.vardaOut(false);
  await h.say('keydar_wake', 0.2); await h.say('omer_ani', 0.2);
  return true;
}

// ---------------- 5. Egg war (solo vs friends; online: everyone vs everyone) ----------------
async function m5(ctx) {
  const h = H(ctx);
  await h.goTo(PLACES.park.x, PLACES.park.z, 9, 'לבוא לפארק – לרודה');
  const T = G.THREE; const bots = []; const pool = ['barak', 'gili', 'keydar', 'atias', 'idan', 'rico', 'sagy', 'pesach', 'shimesh', 'omer'].filter(id => id !== G.me.char).slice(0, 4);
  for (const [i, id] of pool.entries()) { const ch = makeCharacter(id); const a = i / pool.length * Math.PI * 2; ch.root.position.set(PLACES.park.x + Math.cos(a) * 12, 0, PLACES.park.z + Math.sin(a) * 12); G.scene.add(ch.root); bots.push({ ch, id, cd: 2 + Math.random() * 2, tx: ch.root.position.x, tz: ch.root.position.z, hit: 0 }); if (G.chars[id]) G.chars[id].hidden = true; }
  G.refreshFriendVisibility();
  ctx.cleanup.push(() => { bots.forEach(b => G.scene.remove(b.ch.root)); pool.forEach(id => { if (G.chars[id]) G.chars[id].hidden = false; }); G.refreshFriendVisibility(); });
  if (G.me.eggs < 30) { G.me.eggs = 30; document.getElementById('eggN').textContent = 30; }
  G.big('מלחמת ביצים!', '3 דקות. פוגעים בכולם, לא חוטפים', 2200); await h.sleep(2.2);
  let mine = 0, theirs = 0;
  const offHit = G.on('egg-hit', e => { if (e.kind === 'botchar' || bots.some(b => b.ch === (e.target && e.target.o))) mine++; }); ctx.cleanup.push(offHit);
  // bots appear as 'char' targets: register them temporarily
  bots.forEach(b => { G.chars['bot_' + b.id] = b.ch; b.ch.name = b.ch.name; }); ctx.cleanup.push(() => bots.forEach(b => delete G.chars['bot_' + b.id]));
  const offMe = G.on('hit-me', () => theirs++); ctx.cleanup.push(offMe);
  G.timer(180);
  const P = PLACES.park;
  ctx.tick = dt => {
    const me = G.player();
    for (const b of bots) {
      const r = b.ch.root; const dx = b.tx - r.position.x, dz = b.tz - r.position.z, d = Math.hypot(dx, dz);
      if (d < 1) { const a = Math.random() * Math.PI * 2, rr = 5 + Math.random() * 18; b.tx = P.x + Math.cos(a) * rr; b.tz = P.z + Math.sin(a) * rr; }
      else { r.position.x += dx / d * 2.8 * dt; r.position.z += dz / d * 2.8 * dt; r.rotation.y = Math.atan2(dx, dz); }
      b.ch.walkSpeed = d < 1 ? 0 : 2.8; b.ch.update(dt, b.ch.walkSpeed, {});
      b.cd -= dt; const md = Math.hypot(me.x - r.position.x, me.z - r.position.z);
      if (b.cd <= 0 && md < 24 && !me.interior) {
        b.cd = 2.6 + Math.random() * 2.6; const ox = r.position.x, oz = r.position.z; const tx = me.x + (Math.random() - 0.5) * 3.4, tz = me.z + (Math.random() - 0.5) * 3.4;   // the friends throw less often and less sure than you: you can win by keeping moving
        const ddx = tx - ox, ddz = tz - oz, dd = Math.hypot(ddx, ddz), Tt = Math.max(0.3, dd / 15);
        r.rotation.y = Math.atan2(ddx, ddz); b.ch.throwAnim(); G.spawnEgg(ox, 1.7, oz, ddx / Tt, (1.2 - 1.7 + 0.5 * 18 * Tt * Tt) / Tt, ddz / Tt, 'bot');
      }
    }
    h.obj('מלחמת ביצים · אתה ' + mine + ' : ' + theirs + ' החבר׳ה');
  };
  await h.onEvent('timeout');
  ctx.tick = null;
  if (mine > theirs) { G.say('barak_yalla'); return true; }
  throw Object.assign({ reason: 'הפסדת ' + mine + ':' + theirs + '. החבר׳ה מנצחים הפעם' }, ABORT);
}

// ---------------- 6. Shakshuka ----------------
async function m6(ctx) {
  const h = H(ctx); G.setTime(Math.max(G.getTime(), 21.5));
  await h.goTo(1000, 0, 4, 'לבוא לזולה', 'zula');
  await h.say('sapo_shak', 0.2); await h.say('barak_shak', 0.3);
  const items = [
    { ...R(59, -9.8), name: 'ביצים מהפיצוצייה', col: '#fff3c4' },
    { x: PLACES.ortal.x - 3, z: PLACES.ortal.z - 3, name: 'עגבניות מאורטל', col: '#ff4d4d' },
    { ...R(-92, -104.2), name: 'פיתות מפפריקה', col: '#e8b86b', line: 'izzy_coals' },
  ];
  const got = new Set(); const marks = items.map(it => pickup(ctx, it.x, it.z, it.col));
  G.timer(240); h.failOn('timeout', 'כולם נרדמו על הספה. אין שקשוקה.');
  const label = () => 'לאסוף לשקשוקה: ' + items.map((it, i) => (got.has(i) ? '✔ ' : '') + it.name.split(' ')[0]).join(' · ');
  h.obj(label(), 'הכי מהר ברכב. הסימנים על המפה');
  await h.waitFor(() => {
    const p = G.player();
    items.forEach((it, i) => { if (!got.has(i) && !p.interior && Math.hypot(p.x - it.x, p.z - it.z) < 2.6) { got.add(i); marks[i].remove(); SFX.coin(); G.toast('✔ ' + it.name); h.obj(label(), 'הכי מהר ברכב. הסימנים על המפה'); } });
    if (got.size < 3) { let best = null, bd = 1e9; items.forEach((it, i) => { if (got.has(i)) return; const d = Math.hypot(p.x - it.x, p.z - it.z); if (d < bd) { bd = d; best = it; } }); if (best) G.setWaypoint({ x: best.x, z: best.z }); }
    return got.size === 3;
  });
  await h.goTo(1000, -1.5, 3.5, 'לחזור לזולה ולבשל!', 'zula');
  G.timerOff(); G.big('🍳 שקשוקה!', 'סאפו מנגב את המחבת עם פיתה', 2600); SFX.ok();
  await h.sleep(1.4); await h.say('barak_yalla', 0.2);
  return true;
}

// ---------------- 7. Tail the Skoda ----------------
async function m7(ctx) {
  const h = H(ctx); G.setTime(Math.max(G.getTime(), 22));
  // a car for the job, parked next to Rico on Brenner
  const ride = G.carById('uno'); if (ride && ride !== G.me.car) { [ride.x, ride.z] = remap(-56.5, 88); ride.yaw = remapYaw(-56.5, 88, Math.PI); ride.speed = 0; ride.mesh.position.set(ride.x, 0, ride.z); ride.mesh.rotation.y = ride.yaw; }
  await h.goTo(R(-57, 92).x, R(-57, 92).z, 5, 'לפגוש את ריקו בפינת קטרוני וביאליק', null, 'האונו הצהובה מחכה שם, שני בניינים מהבית שלו');
  await h.say('rico_disk', 0.3); G.toast('ריקו: קפלינסקי החרים לי את כל הדיסקים. תעקוב אחריו – אבל בלי שיראה אותך!', 4200);
  const st = R(-50, 82); const route = cityRoute(st.x, st.z, PLACES.tsuf.x, PLACES.tsuf.z).slice(1);
  const HID = (() => { const a = route[route.length - 2] || st, b = route[route.length - 1]; const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [b[0] - dz / l * 2 - 4, b[1] + dx / l * 2 - 4]; })();
  const sk = makeCar('skoda', st.x, st.z, Math.atan2(route[0][0] - st.x, route[0][1] - st.z), { id: 'kapskoda', drivable: false }); G.scene.add(sk.mesh); G.extraCars.push(sk);
  const dr = makeCharacter('kaplinsky'); dr.root.position.set(...seatPos('skoda')); dr.sit = true; dr.driving = true; sk.mesh.add(dr.root); G.fitDriver?.(dr, sk.mesh);
  ctx.cleanup.push(() => { G.scene.remove(sk.mesh); const i = G.extraCars.indexOf(sk); if (i >= 0) G.extraCars.splice(i, 1); });
  h.obj('להיכנס לרכב', 'כפתור רכב ליד האונו (או כל רכב אחר)');
  await h.waitFor(() => G.me.car);
  G.big('לעקוב!', 'לא להתקרב מדי, לא לאבד אותו', 2000);
  let wp = 0, far = 0, close = 0;
  const steer = dt => {
    if (wp >= route.length) { sk.speed = Math.max(0, sk.speed - 9 * dt); stepCar(sk, dt, { throttle: 0, steer: 0 }, []); if (sk.speed < 0.3) sk.speed = 0; return; }
    const [tx, tz] = route[wp]; const dx = tx - sk.x, dz = tz - sk.z, d = Math.hypot(dx, dz); if (d < 4) { wp++; return; }
    let dy = Math.atan2(dx, dz) - sk.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    const want = Math.abs(dy) > 0.4 ? 6 : 11.5; const thr = sk.speed < want ? 0.7 : -0.3;
    stepCar(sk, dt, { throttle: thr, steer: Math.max(-1, Math.min(1, dy * 2.5)) }, []); dr.update(dt, 0, { sit: true, drive: true });
  };
  await h.waitFor(() => true);
  ctx.tick = dt => {
    steer(dt); G.setWaypoint({ x: sk.x, z: sk.z });
    const p = G.player(); const d = Math.hypot(p.x - sk.x, p.z - sk.z);
    far = d > 60 ? far + dt : 0; close = d < 7 && wp < route.length ? close + dt : Math.max(0, close - dt);
    h.obj('לעקוב אחרי הסקודה · ' + Math.round(d) + ' מ׳', d > 45 ? '⚠️ הוא מתרחק!' : d < 10 ? '⚠️ קרוב מדי, הוא יקלוט אותך' : 'מרחק טוב');
    if (far > 4) { ctx.tick = null; ctx.fail = 'איבדת את הסקודה'; }
    if (close > 2.5) { ctx.tick = null; ctx.fail = 'קפלינסקי קלט אותך במראה'; G.bumpWanted('k', 2); }
  };
  await h.waitFor(() => ctx.fail || (wp >= route.length && Math.abs(sk.speed) < 0.5));
  if (ctx.fail) throw Object.assign({ reason: ctx.fail }, ABORT);
  ctx.tick = null; sk.mesh.remove(dr.root);
  G.big('המחבוא!', 'קפלינסקי נכנס פנימה. 30 שניות', 2200); await h.sleep(1.2);
  if (G.me.eggs < 12) { G.me.eggs = 12; document.getElementById('eggN').textContent = 12; G.toast('ריקו זרק לך תבנית ביצים 🥚'); }
  const P = pickup(ctx, HID[0] + 4, HID[1] + 4, '#7fc8ff'); sk.eggs = 0;
  G.timer(30); h.failOn('timeout', 'קפלינסקי חזר. ידיים על הקיר!');
  let disc = false;
  await h.waitFor(() => {
    const p = G.player(); if (!disc && !p.car && Math.hypot(p.x - HID[0] - 4, p.z - HID[1] - 4) < 2.2) { disc = true; P.remove(); SFX.coin(); G.toast('לקחת את הדיסקים של ריקו 💿'); }
    h.obj('לקחת את הדיסקים ' + (disc ? '✔' : '') + ' · ביצים על הסקודה ' + Math.min(6, sk.eggs) + '/6', 'לצאת מהרכב · כפתור 🥚'); G.setWaypoint(disc ? { x: sk.x, z: sk.z } : { x: HID[0] + 4, z: HID[1] + 4 });
    return disc && sk.eggs >= 6;
  });
  G.timerOff(); await h.say('kaplinsky_wall', 0.2); G.bumpWanted('k', 1.5);
  h.obj('לברוח!'); h.failOn('busted', 'נתפסת עם הדיסקים');
  await h.waitFor(() => G.wanted.k < 1 || G.player().interior);
  G.wanted.k = 0; G.removeChaser(); await h.say('rico_whisper', 0.2);
  return true;
}

// ---------------- 8. Who ate the cornflakes ----------------
async function m8(ctx) {
  const h = H(ctx);
  await h.goTo(1000, 0, 4, 'לבוא לזולה', 'zula');
  await h.say('barak_corn', 0.3);
  const CLUES = {
    atias: ['ברק, אפשר קורנפלקס?! ...מה, נגמר? אני רעב מהבוקר!', 'atias_clue', 'אטיאס רעב – הוא לא אכל'],
    gili: ['חישבתי: חסרות שלוש קערות וליטר חלב. רק מישהו שבונה שריר אוכל ככה.', 'gili_clue', 'מישהו שבונה שריר'],
    shlompi: ['זה לא אני. זה קארמה. אבל ראיתי מישהו עם שפם של חלב רוקד בצוף.', 'shlompi_clue', 'שפם של חלב בצוף'],
    idan: ['סטטיסטית, שבעים אחוז שזה מי שאמר היום "יום רגליים".', 'idan_clue', 'מישהו עם "יום רגליים"'],
  };
  const where = { atias: [1001.5, 2, 'zula'], gili: [R(66, -11.5).x, R(66, -11.5).z, null], shlompi: [PLACES.after.x, PLACES.after.z, null], idan: [R(-98, -105.6).x, R(-98, -105.6).z, null] };
  const heard = new Set(); let strikes = 0; let solved = false;
  const notes = () => [...heard].map(id => '• ' + CLUES[id][2]).join('  ');
  const accuse = id => {
    if (id === 'pesach') { solved = true; G.talkSay('...טוב. אכלתי. היום זה יום רגליים!', 'pesach_legs'); setTimeout(() => G.closeTalk(), 2600); return; }
    strikes++; { const lk = id + (strikes >= 2 ? '_enough' : '_check'); G.talkSay(strikes >= 2 ? 'אתה כבר מאשים את כולם. די.' : 'אני?! תבדוק שוב, בלש.', G.hasLine(lk) ? lk : null); } SFX.fail();
  };
  ctx.onTalk = id => {
    const opts = [];
    if (heard.size >= 3) opts.push(['🕵️ אתה אכלת את הקורנפלקס!', () => accuse(id)]);
    if (CLUES[id]) { const [text, line] = CLUES[id]; heard.add(id); G.talkCustom(id, text, line, opts); return true; }
    if (id === 'pesach') { G.talkCustom(id, heard.size >= 3 ? 'מה? למה אתה מסתכל לי על השפם?' : 'אחי אני באמצע סט. מה אתה רוצה?', heard.size >= 3 ? 'pesach_stache' : 'pesach_set', opts); return true; }
    if (heard.size >= 3) { G.talkCustom(id, 'אני? אני רק עובר פה.', null, opts); return true; }
    return false;
  };
  ctx.cleanup.push(() => { ctx.onTalk = null; });
  await h.waitFor(() => {
    const p = G.player();
    const left = Object.keys(CLUES).filter(id => !heard.has(id));
    if (heard.size < 3) {
      let best = null, bd = 1e9; for (const id of left) { const [x, z, i] = where[id]; const d = i ? (p.interior === i ? 0 : 50) : Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = id; } }
      const [x, z, i] = where[best]; G.setWaypoint(i && p.interior !== i ? null : { x, z, interior: i }); if (i && p.interior === i) G.setWaypoint({ x, z, interior: i });
      h.obj('לחקור חשודים (' + heard.size + '/3) – לדבר איתם', notes() || 'אטיאס בזולה, גילי בפיצוצייה, שלומפי באפטר, עידן בפפריקה');
    } else {
      h.obj('להאשים את האשם! לדבר איתו ולבחור "אתה אכלת"', notes()); if (p.interior !== 'tsuf') G.setWaypoint(null);
    }
    if (strikes >= 2) return true;
    return solved;
  });
  if (!solved) throw Object.assign({ reason: 'האשמת יותר מדי חברים. אף אחד לא מדבר איתך.' }, ABORT);
  await h.sleep(2.6); G.big('תיק סגור!', 'אריה חייב לך קופסת קורנפלקס', 2600);
  return true;
}
export { icq };

// ---- m9: delivering Ortal's food to three of the friends' homes before it gets cold ----
async function m9(ctx) {
  const h = H(ctx);
  await h.goTo(PLACES.ortal.x, PLACES.ortal.z, 4, 'לאסוף את המנות מאורטל אוכל', null, 'אורטל צריכה שליח דחוף');
  await h.say('ortal_hi', 0.2); G.toast('אורטל: שלוש מנות, שלושה בתים. אם זה מגיע קר – אתה משלם!', 3600); SFX.coin();
  const keys = Object.keys(PLACES).filter(k => PLACES[k].home && G.world.homeOut && G.world.homeOut[k]);
  const pick = keys.map(k => [k, Math.hypot(PLACES[k].x - PLACES.ortal.x, PLACES[k].z - PLACES.ortal.z)]).sort((a, b) => a[1] - b[1]).slice(0, 5).sort(() => Math.random() - 0.5).slice(0, 3).map(a => a[0]);
  const stops = pick.map(k => { const o = G.world.homeOut[k]; return { k, x: o.x, z: o.z, name: PLACES[k].name.split(' – ')[0] }; });
  const marks = stops.map(st => pickup(ctx, st.x, st.z, '#ff6b9a'));
  const done = new Set();
  G.timer(240); h.failOn('timeout', 'האוכל התקרר. אורטל לא מרוצה');
  const upd = () => h.obj('משלוח: ' + stops.filter((_, i) => !done.has(i)).map(st => st.name).join(' · ') + ' (' + done.size + '/3)', 'לעמוד ליד הדלת של הבית');
  upd();
  await h.waitFor(() => {
    const p = G.player();
    stops.forEach((st, i) => { if (!done.has(i) && !p.interior && Math.hypot(p.x - st.x, p.z - st.z) < 3) { done.add(i); marks[i].remove(); SFX.coin(); G.money(10); G.toast('✔ המנה הגיעה לבית של ' + st.name + ' · +₪10'); upd(); } });
    if (done.size < 3) { let best = null, bd = 1e9; stops.forEach((st, i) => { if (done.has(i)) return; const d = Math.hypot(p.x - st.x, p.z - st.z); if (d < bd) { bd = d; best = st; } }); if (best) G.setWaypoint({ x: best.x, z: best.z }); }
    return done.size === 3;
  });
  G.timerOff(); G.setWaypoint(null);
  await h.say('ortal_ok', 0.2);
  return true;
}
// ---- m10: Shimesh is making a film about the neighbourhood; you are the actor ----
async function m10(ctx) {
  const h = H(ctx);
  const home = G.world.homeOut && G.world.homeOut.h_shimesh;
  if (home) await h.goTo(home.x, home.z, 3.5, 'לבוא לשימש הביתה', null, 'אורלנסקי – הוא מחכה עם המצלמה');
  await h.say('shimesh_again', 0.2); G.toast('שימש: שלוש סצנות. עומדים בסימון, לא זזים, ומשחקים!', 3600);
  const scenes = [{ ...PLACES.pitz, name: 'סצנה 1: בפיצוצייה' }, { ...PLACES.park, name: 'סצנה 2: בגינה' }, { ...PLACES.tsuf, name: 'סצנה 3: מול הצוף' }];
  for (const sc of scenes) {
    const mk = pickup(ctx, sc.x, sc.z, '#7fc8ff');
    await h.goTo(sc.x, sc.z, 2.2, sc.name, null, 'לעמוד על הסימון הכחול');
    let t = 0, lx = null, lz = null, lt = performance.now();
    await h.waitFor(() => {
      const now = performance.now(), dt = Math.min(0.5, (now - lt) / 1000); lt = now;
      const p = G.player(); const still = lx === null || Math.hypot(p.x - lx, p.z - lz) < 0.12; lx = p.x; lz = p.z;
      const on = !p.car && Math.hypot(p.x - sc.x, p.z - sc.z) < 2.6 && still; G.setWaypoint({ x: sc.x, z: sc.z });
      t = on ? t + dt : Math.max(0, t - dt * 1.5);
      h.obj('🎬 ' + sc.name + ' · מצלמים ' + Math.min(4, t).toFixed(1) + '/4', on ? 'לא לזוז!' : 'לחזור לסימון');
      return t >= 4;
    });
    mk.remove(); SFX.coin(); G.toast('🎬 קאט! ' + sc.name + ' בקופסה');
  }
  if (home) await h.goTo(home.x, home.z, 3.5, 'להחזיר לשימש את הקלטת', null, 'אורלנסקי');
  await h.say('shimesh_batt', 0.2); G.toast('הסוללה נגמרה בדיוק בסוף. הסרט מוכן! 🎬');
  return true;
}
