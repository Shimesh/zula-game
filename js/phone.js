// The Nokia: a 2000 phone body with a "smart" home screen. Messages (SMS) from the friends with quick replies,
// contacts and calls (call a friend and he comes to you), missions, ICQ, the map, Snake, trophies and settings.
import { CAST, LINES, CATCH } from './data.js';
import { SFX } from './audio.js';
import { Missions } from './missions.js';
import { SMSX, ICQ_CHATS } from './smsdata.js';
import { TALK } from './talkdata.js';

let G = null;
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const pick = a => a[Math.floor(Math.random() * a.length)];

// ---- what the friends text you (and how they answer) ----
const SMS_IN = {
  barak: ['יאללה לזולה. עכשיו.', 'מישהו ראה את הקורנפלקס שלי?!', 'סוויטי מחוברת!!! מה אני כותב לה?', 'שקט כשאתם עולים, אמא ישנה'],
  shimesh: ['תביא קלטת Hi8 ריקה, נגמרה לי', 'מצלמים הערב סצנה בפארק. אתה בפנים?', 'ראיתי משהו מטורף בביאליק, צילמתי הכל'],
  gili: ['אתה חייב לי 20 שקל מהפיצה', 'מי בא הערב? שאלה רצינית: יש בנות?', 'חישבתי. נשארו לנו 3 ביצים לאיש'],
  cogumelo: ['רודה בפארק בעשר. תביא ברימבאו', 'ג׳ינגה! 🤸', 'בית חולים... מזרקה... אני בדרך'],
  shlompi: ['שלחתי לך אור ✨', 'פרק חדש בפודקאסט. תקשיב עד הסוף', 'הגרעין האמיתי בתוכך. וגם בשקית'],
  rico: ['ששש... יש לי מידע. לא בטלפון', 'קפלינסקי מסתובב בשכונה. הסקודה הלבנה', 'בינינו? מישהו אמר עליך משהו'],
  sapo: ['יש שקשוקה?', 'אני רעב. מי מביא פיתות?', 'אחי אני בדרך. תשאירו לי אוכל'],
  sagy: ['כוננות ספיגה בזולה. 22:00', 'בגבעתי זה היה נגמר מזמן', 'מי שלא בא הערב סוגר שבת'],
  keydar: ['שש־בש אצלי? לפי סעיף 3 אתה מפסיד', 'יאללה להתעורר!!!', 'מי שמתקרב לג׳יפ של רונן עף'],
  atias: ['יש לך קורנפלקס בבית?', 'אבא שלי עושה על האש. בוא', 'זה לא אני! (זה אני)'],
  idan: ['70% שוורדה תתעורר הערב', 'עשיתי חישוב: הכי בטוח לחנות ליד הפיצוצייה', 'הסיכוי שתענה להודעה הזאת: 40%'],
  pesach: ['יום רגליים. אחרי זה צוף', 'מישהו יש לו שייקר?', 'שכיבות סמיכה: 50. אתה?'],
  omer: ['נו... בוא רק אני אתה וירון!', 'צוף הערב. הרחבה מחכה', 'איפה ירון?? בלי ירון זה לא זה'],
};
const SMS_REPLY = {
  tonight: { barak: 'זולה. גרעינים. ביצים. כרגיל', shimesh: 'מצלמים סרט! תביא את כולם', gili: 'תלוי. יש בנות?', cogumelo: 'רודה ואז פפריקה', shlompi: 'מה שהיקום ירצה', rico: 'לא אומר בטלפון. תבוא ותשמע', sapo: 'אוכלים. ואז רואים', sagy: 'מבצע ביצים על רונן', keydar: 'שש־בש אצלי. אל תאחר', atias: 'קורנפלקס אצל ברק', idan: '60% זולה, 40% צוף', pesach: 'צוף! אחרי אימון', omer: 'צוף. רק אני אתה וירון' },
  zula: { barak: 'אני כבר פה. תעלה בשקט', shimesh: 'בא עם המצלמה', gili: 'רק אם מישהו מזמין אותי לקולה', cogumelo: 'בדרך! עם ג׳ינגה', shlompi: 'אני כבר שם ברוח', rico: 'בא. אל תגיד לאף אחד', sapo: 'יש אוכל שם?', sagy: 'ממריא. חמש דקות', keydar: 'בא. מי שישן שם עף', atias: 'בא! תשאירו לי קורנפלקס', idan: 'בא. הסיכוי שוורדה ערה: 70%', pesach: 'אחרי סט אחרון', omer: 'נו בא! רק אני אתה וירון' },
  jake: ['ג׳ייק.', 'ג׳ייק!!!', 'ג׳ייק? ג׳ייק.', 'גם לך ג׳ייק'],
};
const QUICK = [['tonight', 'מה עושים הערב?'], ['zula', 'באים לזולה?'], ['jake', 'ג׳ייק']];

// ---- state ----
const S = { open: false, screen: 'home', stack: [], unread: { sms: 0, m: 0, icq: 0 }, threads: {}, thread: null, call: null, snake: null };
const thr = id => (S.threads[id] = S.threads[id] || { msgs: [], unread: 0 });
const friends = () => Object.keys(CAST).filter(id => id !== G.save.char && G.chars && G.chars[id]);

function badge() {
  const n = S.unread.sms + S.unread.m + S.unread.icq; const b = $('phoneBadge');
  b.textContent = n > 9 ? '9+' : n; b.classList.toggle('hide', !n); $('phoneBtn').classList.toggle('ring', !!n);
}
export function notify(kind) { if (kind in S.unread && !(S.open && screenOf(kind) === S.screen)) { S.unread[kind]++; badge(); } }
const screenOf = k => k === 'm' ? 'missions' : k === 'icq' ? 'icq' : 'sms';

// the next message of his that you have not had yet (then they come round again)
function nextSms(id) {
  const L = SMSX[id]; if (!L) return null; const used = (G.save.smsUsed = G.save.smsUsed || {}); const u = used[id] || (used[id] = []);
  let i = L.findIndex((_, k) => !u.includes(k)); if (i < 0) { used[id] = []; i = Math.floor(Math.random() * L.length); } used[id].push(i); return L[i];
}
function smsThread(id, quiet) { const m = nextSms(id); if (!m) return false; smsFrom(id, m.in, quiet); thr(id).pending = m; return true; }
function smsFrom(id, text, quiet) {
  const t = thr(id); t.pending = null; t.msgs.push({ me: false, text, at: clock() }); if (t.msgs.length > 30) t.msgs.shift();
  if (S.open && S.screen === 'thread' && S.thread === id) { render(); return; }
  t.unread++; S.unread.sms++; badge();
  if (!quiet) { SFX.nokia(); G.toast(`📱 הודעה מ${CAST[id] ? CAST[id].name : id}: ${text}`, 3200); }
}
function clock() { const t = G.getTime ? G.getTime() : 20; const h = Math.floor(t) % 24, m = Math.floor((t % 1) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }

// ---- open / close / navigate ----
export function openPhone(screen) {
  S.open = true; $('phone').classList.remove('hide'); G.setPaused(true); SFX.click();
  S.stack = []; S.screen = 'home'; if (screen) go(screen); else render();
}
export function closePhone() {
  stopSnake(); S.open = false; S.call = null; $('phone').classList.add('hide'); G.setPaused(false);
}
function go(screen, arg) { S.stack.push([S.screen, S.thread]); S.screen = screen; if (screen === 'thread') S.thread = arg; if (screen === 'call') S.call = { id: arg, state: 'ring' }; render(); }
function back() { stopSnake(); if (S.screen === 'call' && S.call) S.call = null; const p = S.stack.pop(); if (!p) { closePhone(); return; } S.screen = p[0]; S.thread = p[1]; render(); }

const APPS = [
  ['sms', '💬', 'הודעות'], ['contacts', '📞', 'אנשי קשר'], ['missions', '🎯', 'משימות'], ['icq', '🌼', 'ICQ'],
  ['map', '🗺️', 'מפה'], ['taxi', '🚕', 'מונית ספיישל'], ['bus', '🚏', 'תחנה קרובה'], ['snake', '🐍', 'סנייק'], ['trophies', '🏆', 'גביעים'], ['settings', '⚙️', 'הגדרות'],
];
function render() {
  const lcd = $('lcd'); lcd.innerHTML = ''; lcd.className = 'lcd scr-' + S.screen;
  const top = el('div', 'ph-top'); top.append(el('span', 'sig', '▂▄▆█'), el('b', null, titleOf()), el('span', 'bat', clock() + ' ▮▮▮'));
  lcd.appendChild(top);
  const body = el('div', 'ph-body'); lcd.appendChild(body);
  ({ home, sms, thread, contacts, call, missions, icq, snake, trophies })[S.screen]?.(body);
  $('phBack').textContent = S.screen === 'home' ? 'סגור' : 'חזרה';
}
function titleOf() { return ({ home: 'תפריט', sms: 'הודעות', thread: CAST[S.thread]?.name || '', contacts: 'אנשי קשר', call: 'שיחה', missions: 'משימות', icq: 'ICQ', snake: 'סנייק', trophies: 'גביעים' })[S.screen] || ''; }

function home(b) {
  const g = el('div', 'apps');
  for (const [k, ic, name] of APPS) {
    const a = el('button', 'app'); a.append(el('i', null, ic), el('span', null, name));
    const n = k === 'sms' ? S.unread.sms : k === 'missions' ? S.unread.m : k === 'icq' ? S.unread.icq : 0;
    if (n) a.appendChild(el('em', null, n));
    a.onclick = () => { SFX.click(); if (k === 'map') { closePhone(); G.openMap(); } else if (k === 'taxi') { closePhone(); G.orderTaxi(); } else if (k === 'bus') { closePhone(); G.navBusStop(); } else if (k === 'settings') { closePhone(); G.openSettings(); } else go(k); };
    g.appendChild(a);
  }
  b.appendChild(g);
  const next = Missions.next(); if (next) { const h = el('button', 'hint'); h.textContent = '🎯 משימה הבאה: ' + next; h.onclick = () => go('missions'); b.appendChild(h); }
}
function sms(b) {
  S.unread.sms = 0; badge();
  const ids = friends().sort((x, y) => (thr(y).msgs.length ? 1 : 0) - (thr(x).msgs.length ? 1 : 0));
  for (const id of ids) {
    const t = thr(id); const r = el('button', 'm row');
    const L = el('span'); L.append(el('b', null, CAST[id].name)); const last = t.msgs[t.msgs.length - 1];
    L.appendChild(el('small', null, last ? (last.me ? 'אני: ' : '') + last.text : 'לשלוח הודעה…'));
    r.append(L, el('span', t.unread ? 'dot' : 'when', t.unread ? '✉ ' + t.unread : last ? last.at : ''));
    r.onclick = () => go('thread', id); b.appendChild(r);
  }
}
function thread(b) {
  const id = S.thread, t = thr(id); t.unread = 0; badge();
  const box = el('div', 'bubbles');
  for (const m of t.msgs) { const p = el('div', m.me ? 'bb me' : 'bb', m.text); p.appendChild(el('i', null, m.at)); box.appendChild(p); }
  if (!t.msgs.length) box.appendChild(el('p', 'empty', 'עוד אין הודעות. כותבים משהו:'));
  b.appendChild(box);
  const q = el('div', 'quick');
  const send = (txt, answer) => { t.msgs.push({ me: true, text: txt, at: clock() }); t.pending = null; t.typing = true; SFX.click(); render(); G.addBond && G.addBond(id, 'sms');
    setTimeout(() => { t.typing = false; smsFrom(id, answer); }, 1500 + Math.random() * 1500); };
  if (t.typing) box.appendChild(el('p', 'empty', `${CAST[id].name} מקליד…`));
  else if (t.pending) for (const [txt, ans] of t.pending.r) { const btn = el('button', null, txt); btn.onclick = () => send(txt, ans); q.appendChild(btn); }
  else {
    // nothing to answer: you start, he writes back with something of his
    const st = el('button', null, '✏️ לכתוב לו'); st.onclick = () => { const m = nextSms(id); const open = pick(['מה קורה?', 'מה המצב?', 'מה עושים?']); t.msgs.push({ me: true, text: open, at: clock() }); t.typing = true; render();
      setTimeout(() => { t.typing = false; if (m) { smsFrom(id, m.in); t.pending = m; } else smsFrom(id, 'סבבה'); }, 1600 + Math.random() * 1400); }; q.appendChild(st);
    const j = el('button', null, 'ג׳ייק'); j.onclick = () => send('ג׳ייק', pick(SMS_REPLY.jake)); q.appendChild(j);
  }
  const c = el('button', 'callb', '📞 להתקשר'); c.onclick = () => go('call', id); q.appendChild(c);
  b.appendChild(q); requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; $('lcd').scrollTop = 1e6; });
}
function contacts(b) {
  const comp = G.companion && G.companion();
  for (const id of friends()) {
    const r = el('div', 'm row'); const L = el('span'); L.append(el('b', null, CAST[id].name)); const bnd = (G.save.bond && G.save.bond[id]) || 0;
    L.appendChild(el('small', null, (comp === id ? 'איתך עכשיו · ' : '') + '♥'.repeat(bnd) + '♡'.repeat(5 - bnd)));
    const acts = el('span', 'acts'); const c = el('button', null, '📞'); c.title = 'להתקשר'; c.onclick = () => go('call', id); const m = el('button', null, '💬'); m.title = 'הודעה'; m.onclick = () => go('thread', id);
    acts.append(m, c); r.append(L, acts); b.appendChild(r);
  }
}
// a call: it rings, he answers with his voice, and you can ask him to come over
function call(b) {
  const C = S.call; if (!C) return; const id = C.id, nm = CAST[id].name;
  const face = el('div', 'callface'); face.style.backgroundImage = `url(heads/${id}.webp)`; b.appendChild(face);
  const st = el('p', 'callst'); b.appendChild(st);
  const ops = el('div', 'quick'); b.appendChild(ops);
  const hang = () => { SFX.click(); S.call = null; back(); };
  if (C.state === 'ring') {
    st.textContent = `מתקשר אל ${nm}…`; ring();
    const h = el('button', 'red', '📵 ניתוק'); h.onclick = hang; ops.appendChild(h);
    C.t = setTimeout(() => { if (S.call !== C) return; C.state = 'on'; const T = TALK[id];
      if (T) { const [vid, text] = pick(T.hi); if (!LINES[vid]) LINES[vid] = [id, text]; C.text = nm + ': « ' + text + ' »'; G.say(vid, { flat: true, noSub: true }); }
      else { const L = CATCH[id] || []; const l = pick(L); C.text = '« ' + (LINES[l] ? LINES[l][1] : 'הלו?') + ' »'; G.say(l, { flat: true, noSub: true }); }
      render(); }, 1900);
    return;
  }
  st.textContent = `${nm} על הקו`; const said = el('p', 'said'); said.textContent = C.text || 'הלו?'; b.appendChild(said); b.appendChild(ops);
  if (C.busy) { ops.appendChild(el('p', 'empty', '…')); return; }
  const comp = G.companion && G.companion(); const me = G.save.char, myName = CAST[me] ? CAST[me].name : 'אני';
  const line = async (who, text, vid) => { if (S.call !== C) return; G.hushTalk(id); if (!vid && who === me) vid = G.myVid(text); C.text = (who === me ? myName : nm) + ': « ' + text + ' »'; said.textContent = C.text; let d = 0;
    if (vid) { if (!LINES[vid]) LINES[vid] = [who, text]; d = await Promise.race([G.say(vid, { flat: true, noSub: true }), G.wait(6)]); }
    await G.wait((d || Math.max(1.3, text.length * 0.06)) + 0.4); };
  const run = async fn => { C.busy = true; render(); try { await fn(); } finally { C.busy = false; if (S.call === C) render(); } };
  if (comp !== id) { const c = el('button', null, '🏃 בוא אליי'); c.onclick = () => run(async () => {
    // a real friend plays this character in the online room: the call goes to him (his phone rings with your
    // location), not to the computer-run character
    const rp = G.netPlayerOf && G.netPlayerOf(id);
    if (rp) { await line(me, 'תבוא אליי?'); G.netCall(rp.id); if (S.call === C) { closePhone(); G.toast(`📞 שלחתי ל${rp.nick || nm} את המיקום שלך. הוא יראה אותך על המפה`, 3200); } return; }
    if (Missions.running) { await line(me, 'תבוא אליי?'); await line(id, 'אתה באמצע משימה. אחר כך.', `tk_${id}_busy`); return; }
    await line(me, 'תבוא אליי?'); const k = `${id}_t_follow`; await line(id, LINES[k] ? LINES[k][1] : 'בא.', LINES[k] ? k : null);
    G.summonFriend(id); if (S.call === C) { closePhone(); G.toast(`📞 ${nm} בדרך אליך…`, 2600); }
  }); ops.appendChild(c); }
  const T = TALK[id];
  if (T) { const H = (G.save.talked = G.save.talked || {})[id] || (G.save.talked[id] = []); const fresh = T.c.filter(x => !H.includes(x.k));
    for (const cv of fresh.slice(0, 2)) { const bt = el('button', null, '💬 ' + cv.label); bt.onclick = () => run(async () => {
      for (const [w, a, b2] of cv.t) { if (S.call !== C) return; if (w === 'me') await line(me, a); else await line(id, b2, a); }
      const pk = cv.ch[Math.floor(Math.random() * cv.ch.length)]; if (pk) { await line(me, pk[0]); await line(id, pk[2], pk[1]); }
      if (!H.includes(cv.k)) H.push(cv.k); G.addBond && G.addBond(id, 'call_' + cv.k);
    }); ops.appendChild(bt); } }
  const h = el('button', 'red', '📵 ניתוק'); h.onclick = () => { if (T && !C.busy) { run(async () => { await line(me, 'יאללה, ביי.', `${me}_pl_bye`); await line(id, T.bye[1], T.bye[0]); }).then(hang); } else hang(); }; ops.appendChild(h);
}
function ring() { let n = 0; const iv = setInterval(() => { if (!S.call || S.call.state !== 'ring' || n++ > 3) { clearInterval(iv); return; } SFX.click(); }, 450); }
function missions(b) { S.unread.m = 0; badge(); Missions.renderMissions(b); }
function icq(b) { S.unread.icq = 0; badge(); const h = el('div', 'ph-sub', 'BaRaK_KiNg · מחובר 🌼'); b.appendChild(h); Missions.renderIcq(b); }
function trophies(b) {
  const got = G.save.trophies || {}; const L = Missions.trophyList(); const n = L.filter(t => got[t[0]]).length;
  b.appendChild(el('div', 'ph-sub', `${n} מתוך ${L.length}`));
  const g = el('div', 'tro'); for (const [k, name] of L) g.appendChild(el('span', got[k] ? 'got' : '', (got[k] ? '🏆 ' : '🔒 ') + name)); b.appendChild(g);
}

// ---- Snake, on the green screen ----
function snake(b) {
  const cv = el('canvas', 'snake'); cv.width = 210; cv.height = 140; b.appendChild(cv);
  const info = el('div', 'ph-sub'); b.appendChild(info);
  const pad = el('div', 'spad');
  // RTL page: the arrows still point where they say
  for (const [t, dx, dy] of [['←', -1, 0], ['↑', 0, -1], ['↓', 0, 1], ['→', 1, 0]]) { const k = el('button', null, t); k.onpointerdown = e => { e.preventDefault(); turn(dx, dy); }; pad.appendChild(k); }
  b.appendChild(pad);
  const W = 21, H = 14, Z = 10; const x = cv.getContext('2d');
  const st = S.snake = { body: [[10, 7], [9, 7], [8, 7]], d: [1, 0], nd: [1, 0], food: null, score: 0, dead: false, acc: 0, last: performance.now() };
  const place = () => { do { st.food = [Math.floor(Math.random() * W), Math.floor(Math.random() * H)]; } while (st.body.some(p => p[0] === st.food[0] && p[1] === st.food[1])); };
  place();
  function turn(dx, dy) { if (st.dead) { render(); return; } if (dx === -st.d[0] && dy === -st.d[1]) return; st.nd = [dx, dy]; }
  st.turn = turn;
  let sx = 0, sy = 0; cv.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  cv.addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return; if (Math.abs(dx) > Math.abs(dy)) turn(Math.sign(dx), 0); else turn(0, Math.sign(dy)); });
  const best = () => G.save.snakeBest || 0;
  const draw = () => {
    x.fillStyle = '#9bbf3a'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#1d2a0c';
    x.strokeStyle = '#1d2a0c'; x.lineWidth = 2; x.strokeRect(1, 1, cv.width - 2, cv.height - 2);
    for (const [px, py] of st.body) x.fillRect(px * Z + 1, py * Z + 1, Z - 2, Z - 2);
    x.beginPath(); x.arc(st.food[0] * Z + Z / 2, st.food[1] * Z + Z / 2, Z / 2 - 1.5, 0, 7); x.fill();
    if (st.dead) { x.fillStyle = 'rgba(155,191,58,.85)'; x.fillRect(30, 44, 150, 52); x.fillStyle = '#1d2a0c'; x.font = 'bold 18px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText('נפסלת!', 105, 66); x.font = '13px Rubik'; x.fillText('לוחצים על חץ לשחק שוב', 105, 86); }
    info.textContent = `ניקוד ${st.score} · שיא ${best()}`;
  };
  const tick = now => {
    if (S.snake !== st) return; const dt = Math.min(0.1, (now - st.last) / 1000); st.last = now;
    if (!st.dead) { st.acc += dt; const step = Math.max(0.07, 0.16 - st.score * 0.004);
      while (st.acc >= step) { st.acc -= step; st.d = st.nd; const h = [(st.body[0][0] + st.d[0] + W) % W, (st.body[0][1] + st.d[1] + H) % H];
        if (st.body.some(p => p[0] === h[0] && p[1] === h[1])) { st.dead = true; SFX.fail && SFX.fail(); if (st.score > best()) { G.save.snakeBest = st.score; G.persist(); } if (st.score >= 15) G.trophy('snake', 'אלוף הסנייק'); break; }
        st.body.unshift(h); if (h[0] === st.food[0] && h[1] === st.food[1]) { st.score++; SFX.click(); place(); } else st.body.pop(); } }
    draw(); requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function stopSnake() { S.snake = null; }

export function initPhone(g) {
  G = g;
  G.openPhone = openPhone; G.closePhone = closePhone; G.phoneNotify = notify; G.smsFrom = smsFrom;
  $('phBack').onclick = () => { SFX.click(); if (S.screen === 'home') closePhone(); else back(); };
  $('phHome').onclick = () => { SFX.click(); stopSnake(); S.stack = []; S.screen = 'home'; render(); };
  $('phone').addEventListener('click', e => { if (e.target.id === 'phone') closePhone(); });
  addEventListener('keydown', e => {
    if (!S.open) return;
    if (S.snake && S.snake.turn) { const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] }[e.code]; if (m) { S.snake.turn(...m); e.preventDefault(); e.stopPropagation(); return; } }
    if (e.code === 'Escape' || e.code === 'Backspace') { e.preventDefault(); e.stopPropagation(); back(); }
  }, true);
  // the friends text you now and then
  let nextSms = 70 + Math.random() * 60;
  setInterval(() => {
    const hud = $('hud'); if (!hud || hud.classList.contains('hide') || S.open) return;
    if ((nextSms -= 5) > 0) return; nextSms = 150 + Math.random() * 120;
    const f = friends(); if (!f.length) return; const id = pick(f);
    if (Math.random() < 0.35 && G.icqChat) { G.icqChat(); return; }
    if (!smsThread(id)) smsFrom(id, pick(SMS_IN[id] || ['ג׳ייק']));
  }, 5000);
  // a first message when the game starts
  setTimeout(() => { if (G.chars) smsFrom('barak' === G.save.char ? 'keydar' : 'barak', G.save.char === 'barak' ? 'יאללה מה קורה הערב? באים לזולה?' : 'יאללה לזולה. עכשיו.', true); }, 4000);
}
