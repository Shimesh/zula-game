// Minigames: dial-up modem, backgammon vs Keydar, capoeira vs "Ha-Ketzev Bardugo", Itche's orange spiral, Zula trivia, dance-off at the Tsuf.
import { SFX, berimbau, beat, playLine, A } from './audio.js';
import { TRIVIA, LINES } from './data.js';
import { PLACES, R } from './world.js';

let G = null;
const $ = id => document.getElementById(id);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };

export const Mini = {
  spots: [],
  init(g) {
    G = g; G.startMini = name => Mini.start(name);
    Mini.spots = [
      { x: PLACES.park.x, z: PLACES.park.z, r: 3.5, label: 'קפוארה מול ברדוגו', game: 'capoeira' },
      { ...R(-185, 34), r: 2.5, label: 'לקלף תפוז עם איצ׳ה', game: 'orange' },
      { ...R(-95, -105.5), r: 2.6, label: 'חידון הזולה', game: 'trivia' },
    ];
  },
  start(name) {
    const fn = GAMES[name]; if (!fn) return Promise.resolve(false);
    const box = $('game'); box.innerHTML = ''; box.classList.remove('hide'); G.setInMini(true);
    let closed = false;
    return new Promise(res => {
      const done = r => { if (closed) return; closed = true; cleanup(); box.classList.add('hide'); box.innerHTML = ''; G.setInMini(false); res(r); };
      const cleanups = []; const cleanup = () => cleanups.forEach(f => { try { f(); } catch (e) { } });
      const quit = el('button', 'btn alt', 'יציאה'); quit.style.cssText = 'position:absolute;top:calc(12px + env(safe-area-inset-top,0px));left:12px'; quit.onclick = () => done(false); box.appendChild(quit);
      fn(box, done, f => cleanups.push(f));
    });
  }
};
function head(box, title, info) { box.appendChild(el('h2', '', title)); if (info) box.appendChild(el('div', 'info', info)); }
function fitCanvas(cv, w, h) { cv.width = w; cv.height = h; cv.style.width = `min(96vw, ${w}px, calc(68vh * ${w / h}))`; cv.style.aspectRatio = `${w}/${h}`; }
function cxy(cv, e) { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; }
function endScreen(box, done, title, sub, ok, btn = 'סגור') {
  const o = el('div'); o.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;background:rgba(10,8,18,.85)';
  const c = el('div'); c.style.textAlign = 'center'; c.appendChild(el('h2', '', title)); c.appendChild(el('div', 'info', sub));
  const b = el('button', 'btn', btn); b.style.marginTop = '14px'; b.onclick = () => done(ok); c.appendChild(b); o.appendChild(c); box.appendChild(o); (ok ? SFX.ok : SFX.fail)();
}

const GAMES = {
  // ---------- dial-up modem ----------
  modem(box, done, onClean) {
    head(box, 'מתחברים לאינטרנט…', 'לחצו "חבר" כשהמחוג בירוק. 3 פעמים. אם תפספסו פעמיים, ורדה מרימה את הטלפון בסלון.');
    const cv = el('canvas'); fitCanvas(cv, 640, 300); box.appendChild(cv); const x = cv.getContext('2d');
    const btn = el('button', 'btn green', 'חבר'); box.appendChild(btn);
    // the needle runs on real time (not frame count), and a press counts if the needle was in the green at any moment in the
    // last ~0.15 s: touch screens and slow frames deliver the tap late, which made every press after the first a "miss"
    let t = 0, ok = 0, miss = 0, zone = 0.55 + Math.random() * 0.25, speed = 1.0, run = true, msg = 'מחייג… 03-9xx-xxxx', phase = 0, last = performance.now();
    const HALF = 0.09, posAt = tt => (Math.sin(phase + tt * speed * 2.2) + 1) / 2;
    SFX.modem();
    const hit = () => { if (!run) return; let inZone = false; for (let k = 0; k <= 6; k++) if (Math.abs(posAt(t - k * 0.025) - zone) < HALF) inZone = true; if (inZone) { ok++; SFX.coin(); msg = ['Handshake…', 'מאמת שם משתמש…', 'מחובר ב־56K!'][ok - 1]; zone = 0.2 + Math.random() * 0.6; { const p0 = posAt(t); speed += 0.25; phase = Math.asin(Math.max(-1, Math.min(1, p0 * 2 - 1))) - t * speed * 2.2; } if (ok >= 3) { run = false; G.toast('מחובר! 📶'); setTimeout(() => done(true), 900); } } else { miss++; SFX.fail(); msg = miss >= 2 ? 'ורדה הרימה את הטלפון!' : 'ששש… כמעט נפל הקו'; if (miss >= 2) { run = false; G.say('varda_noise'); setTimeout(() => endScreen(box, done, 'הקו נפל', 'ורדה: "ברק! מי בטלפון?!"', false, 'אוף'), 900); } } };
    btn.onpointerdown = e => { e.preventDefault(); hit(); }; const kd = e => { if (e.code === 'Space' || e.code === 'Enter') hit(); }; addEventListener('keydown', kd); onClean(() => removeEventListener('keydown', kd));
    let raf; const draw = () => {
      { const now = performance.now(); if (run) t += Math.min(0.1, (now - last) / 1000); last = now; } x.fillStyle = '#008080'; x.fillRect(0, 0, 640, 300);
      x.fillStyle = '#c0c0c0'; x.fillRect(40, 30, 560, 240); x.fillStyle = '#000080'; x.fillRect(44, 34, 552, 28); x.fillStyle = '#fff'; x.font = 'bold 18px Rubik'; x.textAlign = 'left'; x.fillText('Dial-Up Networking', 56, 54);
      x.fillStyle = '#111'; x.font = 'bold 22px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(msg, 320, 110); x.direction = 'ltr';
      x.fillStyle = '#fff'; x.fillRect(80, 160, 480, 40); x.fillStyle = '#39d353'; x.fillRect(80 + (zone - HALF) * 480, 160, 2 * HALF * 480, 40);
      const pos = run ? posAt(t) : zone; x.fillStyle = '#c1121f'; x.fillRect(80 + pos * 480 - 3, 150, 6, 60);
      for (let i = 0; i < 3; i++) { x.fillStyle = i < ok ? '#39d353' : '#555'; x.beginPath(); x.arc(270 + i * 50, 235, 12, 0, 7); x.fill(); }
      x.fillStyle = '#a32020'; x.font = 'bold 16px Rubik'; x.fillText('פספוסים: ' + miss + '/2', 320, 140);
      raf = requestAnimationFrame(draw);
    }; draw(); onClean(() => cancelAnimationFrame(raf));
  },

  // ---------- backgammon vs Keydar ----------
  backgammon(box, done, onClean) {
    head(box, 'שש־בש עם קידר', 'אתם הלבנים, נעים לכיוון הימין־למטה ומוציאים מהבית (6 הנקודות האחרונות). לוחצים על אבן ואז על היעד.');
    const cv = el('canvas'); fitCanvas(cv, 760, 520); box.appendChild(cv); const x = cv.getContext('2d');
    const row = el('div', 'row'); const roll = el('button', 'btn', 'לגלגל קוביות'); row.appendChild(roll); box.appendChild(row);
    const B = new Array(24).fill(0); B[23] = 2; B[12] = 5; B[7] = 3; B[5] = 5; B[0] = -2; B[11] = -5; B[16] = -3; B[18] = -5;
    const S = { bar: { p: 0, a: 0 }, off: { p: 0, a: 0 }, dice: [], turn: 'p', sel: null, msg: 'הגלגול שלכם' };
    const sgn = w => w === 'p' ? 1 : -1;
    const allHome = w => { if (S.bar[w]) return false; for (let i = 0; i < 24; i++) { if (w === 'p' && B[i] > 0 && i > 5) return false; if (w === 'a' && B[i] < 0 && i < 18) return false; } return true; };
    const target = (w, from, d) => w === 'p' ? (from === 'bar' ? 24 - d : from - d) : (from === 'bar' ? d - 1 : from + d);
    const legal = (w, from, d) => {
      if (S.bar[w] && from !== 'bar') return null;
      if (from !== 'bar' && Math.sign(B[from]) !== sgn(w)) return null;
      const to = target(w, from, d);
      if (to < 0 || to > 23) { if (!allHome(w)) return null; // bearing off
        if ((w === 'p' && to === -1) || (w === 'a' && to === 24)) return 'off';
        // higher die: allowed only if no checker further back
        if (w === 'p') { for (let i = from + 1; i <= 5; i++) if (B[i] > 0) return null; } else { for (let i = 18; i < from; i++) if (B[i] < 0) return null; }
        return 'off'; }
      const v = B[to]; if (Math.sign(v) === -sgn(w) && Math.abs(v) >= 2) return null; return to;
    };
    const movesFor = w => { const out = []; const froms = S.bar[w] ? ['bar'] : [...Array(24).keys()].filter(i => Math.sign(B[i]) === sgn(w)); for (const d of new Set(S.dice)) for (const f of froms) { const t = legal(w, f, d); if (t !== null) out.push({ f, t, d }); } return out; };
    const apply = (w, m) => {
      if (m.f === 'bar') S.bar[w]--; else B[m.f] -= sgn(w);
      if (m.t === 'off') S.off[w]++; else { if (Math.sign(B[m.t]) === -sgn(w)) { S.bar[w === 'p' ? 'a' : 'p']++; B[m.t] = 0; SFX.hit(); } B[m.t] += sgn(w); }
      S.dice.splice(S.dice.indexOf(m.d), 1); SFX.click();
    };
    const win = () => { if (S.off.p >= 15) { S.turn = 'x'; G.money(25); G.trophy('bg', 'ניצחת את קידר בשש־בש'); endScreen(box, done, 'ניצחת את קידר!', 'קידר: "לפי סעיף שלוש... זה לא נחשב." +₪25', true); return true; } if (S.off.a >= 15) { S.turn = 'x'; G.say('keydar_sec'); endScreen(box, done, 'קידר ניצח', 'הוא כבר מסביר למה זה היה ברור מראש', false); return true; } return false; };
    const rollDice = () => { const a = 1 + Math.floor(Math.random() * 6), b = 1 + Math.floor(Math.random() * 6); S.dice = a === b ? [a, a, a, a] : [a, b]; SFX.hit(); };
    roll.onclick = () => { if (S.turn !== 'p' || S.dice.length) return; rollDice(); S.msg = 'קוביות: ' + S.dice.join(' · '); if (!movesFor('p').length) { S.msg = 'אין מהלכים. התור של קידר'; setTimeout(aiTurn, 900); S.dice = []; } draw(); };
    const aiTurn = () => {
      S.turn = 'a'; rollDice(); S.msg = 'קידר זרק: ' + S.dice.join(' · '); draw();
      const step = () => {
        const ms = movesFor('a'); if (!ms.length || !S.dice.length) { S.dice = []; S.turn = 'p'; S.msg = 'הגלגול שלכם'; draw(); return; }
        const score = m => (m.t === 'off' ? 50 : 0) + (m.t !== 'off' && B[m.t] === 1 ? 40 : 0) + (m.t !== 'off' && B[m.t] === -1 ? 25 : 0) + (m.f !== 'bar' && B[m.f] === -2 ? -15 : 0) + (m.f === 'bar' ? 30 : m.f * -0.5) + Math.random() * 6;
        ms.sort((a, b) => score(b) - score(a)); apply('a', ms[0]); draw(); if (win()) return; setTimeout(step, 550);
      }; setTimeout(step, 800);
    };
    // geometry
    const W = 760, H = 520, M = 20, BW = 40, pw = (W - 2 * M - BW) / 12;
    const ptX = i => { const col = i < 12 ? 11 - i : i - 12; return M + col * pw + (col >= 6 ? BW : 0) + pw / 2; };
    const ptTop = i => i >= 12;
    const hitPoint = (px, py) => { for (let i = 0; i < 24; i++) { if (Math.abs(px - ptX(i)) < pw / 2 && (ptTop(i) ? py < H / 2 : py > H / 2)) return i; } if (px > W / 2 - BW / 2 && px < W / 2 + BW / 2) return 'bar'; if (px > W - M - 4 || px < M + 4) return 'off'; return null; };
    function draw() {
      x.fillStyle = '#5a3b22'; x.fillRect(0, 0, W, H); x.fillStyle = '#e9d8b4'; x.fillRect(M, M, W - 2 * M, H - 2 * M); x.fillStyle = '#5a3b22'; x.fillRect(W / 2 - BW / 2, M, BW, H - 2 * M);
      const dests = S.sel !== null ? S.dice.map(d => legal('p', S.sel, d)).filter(t => t !== null) : [];
      for (let i = 0; i < 24; i++) {
        const cx = ptX(i), top = ptTop(i); x.fillStyle = (i % 2) ? '#a0522d' : '#2f4f4f'; if (dests.includes(i)) x.fillStyle = '#39d353';
        x.beginPath(); x.moveTo(cx - pw / 2 + 2, top ? M : H - M); x.lineTo(cx + pw / 2 - 2, top ? M : H - M); x.lineTo(cx, top ? H / 2 - 30 : H / 2 + 30); x.fill();
        const n = Math.abs(B[i]), col = B[i] > 0 ? '#fbf7ee' : '#1c1c1c';
        for (let k = 0; k < Math.min(n, 6); k++) { const cy = top ? M + 20 + k * 36 : H - M - 20 - k * 36; x.fillStyle = col; x.strokeStyle = S.sel === i && k === Math.min(n, 6) - 1 ? '#ffd23f' : '#777'; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, 17, 0, 7); x.fill(); x.stroke(); if (k === 5 && n > 6) { x.fillStyle = B[i] > 0 ? '#000' : '#fff'; x.font = 'bold 16px Rubik'; x.textAlign = 'center'; x.fillText(n, cx, cy + 6); } }
      }
      for (const [w, col, y0] of [['p', '#fbf7ee', H / 2 + 40], ['a', '#1c1c1c', H / 2 - 40]]) for (let k = 0; k < S.bar[w]; k++) { x.fillStyle = col; x.strokeStyle = S.sel === 'bar' && w === 'p' ? '#ffd23f' : '#777'; x.beginPath(); x.arc(W / 2, y0 + (w === 'p' ? k : -k) * 30, 16, 0, 7); x.fill(); x.stroke(); }
      x.fillStyle = dests.includes('off') ? '#39d353' : '#3a2a1a'; x.fillRect(W - M + 2, H / 2, M - 4, H / 2 - M);
      x.fillStyle = '#fff'; x.font = 'bold 18px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(S.msg + '   ·   הוצאתם ' + S.off.p + '/15   ·   קידר ' + S.off.a + '/15', W / 2, H / 2 + 6); x.direction = 'ltr';
      S.dice.forEach((d, k) => { x.fillStyle = '#fff'; x.fillRect(W / 2 + 60 + k * 40, H / 2 - 40, 32, 32); x.fillStyle = '#000'; x.fillText(d, W / 2 + 76 + k * 40, H / 2 - 18); });
    }
    cv.addEventListener('pointerdown', e => {
      if (S.turn !== 'p' || !S.dice.length) return; const p = cxy(cv, e); const h = hitPoint(p.x, p.y);
      if (S.sel !== null) {
        const opts = S.dice.map(d => ({ d, t: legal('p', S.sel, d) })).filter(o => o.t !== null && (o.t === h || (h === 'off' && o.t === 'off')));
        if (opts.length) { opts.sort((a, b) => a.d - b.d); apply('p', { f: S.sel, t: opts[0].t, d: opts[0].d }); S.sel = null; if (win()) { draw(); return; } if (!S.dice.length || !movesFor('p').length) { S.dice = []; S.msg = 'התור של קידר'; draw(); setTimeout(aiTurn, 700); return; } draw(); return; }
      }
      if (h === 'bar' && S.bar.p) S.sel = 'bar'; else if (typeof h === 'number' && B[h] > 0 && !S.bar.p) S.sel = h; else S.sel = null;
      draw();
    });
    draw(); G.say('keydar_sec');
  },

  // ---------- capoeira rhythm vs the ceiling fan ----------
  capoeira(box, done, onClean) {
    head(box, 'קפוארה מול "הקצב ברדוגו"', 'סאפו מנגן בברימבאו. לוחצים על המסלול כשהתנועה מגיעה לקו: ג׳ינגה · בעיטה · ספין. 45 שניות.');
    const cv = el('canvas'); fitCanvas(cv, 600, 420); box.appendChild(cv); const x = cv.getContext('2d');
    const row = el('div', 'row'); const lanes = ['ג׳ינגה', 'בעיטה', 'ספין']; const bs = lanes.map((n, i) => { const b = el('button', 'opt', n); b.style.minWidth = '110px'; b.onpointerdown = e => { e.preventDefault(); press(i); }; row.appendChild(b); return b; }); box.appendChild(row);
    const notes = []; let t0 = A.ctx ? A.ctx.currentTime + 1 : 0, score = 0, combo = 0, msg = '', fan = 0, last = performance.now(), el0 = 0;
    let bpm = 96; let next = 1.0; const LEN = 45;
    for (let tt = 1.5; tt < LEN; tt += 60 / bpm * (Math.random() < 0.25 ? 0.5 : 1)) { notes.push({ t: tt, lane: Math.floor(Math.random() * 3), hit: false }); bpm = Math.min(150, bpm + 0.6); }
    const now = () => A.ctx ? A.ctx.currentTime - t0 : el0;
    const press = i => { const n = now(); let best = null, bd = 0.2; for (const no of notes) { if (no.hit || no.lane !== i) continue; const d = Math.abs(no.t - n); if (d < bd) { bd = d; best = no; } } if (best) { best.hit = true; combo++; const p = bd < 0.07 ? 100 : 50; score += p * (1 + Math.floor(combo / 10)); msg = bd < 0.07 ? 'מושלם!' : 'יפה'; fan += 0.15; if (A.ctx) berimbau(A.ctx.currentTime, [196, 247, 294][i]); } else { combo = 0; msg = 'פספוס'; } };
    const kd = e => { const k = { KeyA: 0, KeyS: 1, KeyD: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2 }[e.code]; if (k !== undefined) press(k); }; addEventListener('keydown', kd); onClean(() => removeEventListener('keydown', kd));
    cv.addEventListener('pointerdown', e => { const p = cxy(cv, e); press(Math.min(2, Math.floor(p.x / 200))); });
    let ended = false, raf, beatI = 0;
    const draw = () => {
      const tn = performance.now(); el0 += (tn - last) / 1000; last = tn; const n = now();
      // pandeiro beat
      if (A.ctx) while (beatI < notes.length && notes[beatI].t < n + 0.1) { beat(t0 + notes[beatI].t, 90, 0.35); beatI++; }
      x.fillStyle = '#1b1530'; x.fillRect(0, 0, 600, 420);
      // the fan "Ha-Ketzev Bardugo"
      fan *= 0.995; const sp = 2 + fan * 6 + n * 0.08; x.save(); x.translate(300, 44); x.rotate(n * sp); x.fillStyle = '#c9c2af'; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.ellipse(30, 0, 30, 7, 0, 0, 7); x.fill(); } x.restore(); x.fillStyle = '#7a6a5a'; x.beginPath(); x.arc(300, 44, 8, 0, 7); x.fill();
      x.fillStyle = '#ffd23f'; x.font = 'bold 15px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText('הקצב ברדוגו', 300, 92); x.direction = 'ltr';
      for (let i = 0; i < 3; i++) { x.fillStyle = i % 2 ? '#241c3f' : '#2b2250'; x.fillRect(i * 200, 100, 200, 320); }
      x.fillStyle = '#ffd23f'; x.fillRect(0, 360, 600, 6);
      for (const no of notes) { if (no.hit) continue; const y = 360 - (no.t - n) * 220; if (y < 100 || y > 440) continue; if (y > 395 && !no.missed) { no.missed = true; combo = 0; msg = 'פספוס'; } x.fillStyle = ['#63d16b', '#ff9f43', '#7fc8ff'][no.lane]; x.beginPath(); x.arc(no.lane * 200 + 100, y, 24, 0, 7); x.fill(); }
      x.fillStyle = '#fff'; x.font = 'bold 22px Rubik'; x.textAlign = 'left'; x.fillText(score + ' נק׳ · ×' + combo, 14, 40); x.textAlign = 'center'; x.font = 'bold 26px Secular, Rubik'; x.fillStyle = '#ffd23f'; x.direction = 'rtl'; x.fillText(msg, 300, 330); x.direction = 'ltr';
      if (n > LEN && !ended) { ended = true; const ok = score >= 1000; if (ok) G.trophy('capo', 'קפוארה מול ברדוגו'); G.money(Math.floor(score / 100)); endScreen(box, done, score + ' נקודות', ok ? 'ברדוגו נכנע. סאפו מחייך. +₪' + Math.floor(score / 100) : 'ברדוגו עדיין מסתובב… צריך 1000 לגביע', ok); }
      raf = requestAnimationFrame(draw);
    }; draw(); onClean(() => cancelAnimationFrame(raf));
  },

  // ---------- Itche's orange spiral ----------
  orange(box, done, onClean) {
    head(box, 'הספירלה של איצ׳ה', 'מסובבים את האצבע סביב התפוז בלי להרים ובלי לעצור. 4 סיבובים שלמים = קליפה אחת ארוכה.');
    const cv = el('canvas'); fitCanvas(cv, 480, 480); box.appendChild(cv); const x = cv.getContext('2d');
    let down = false, lastA = null, total = 0, broke = false, path = [], ended = false;
    const C = { x: 240, y: 240 };
    const finish = ok => { if (ended) return; ended = true; if (ok) { G.trophy('orange', 'קילוף בספירלה מושלמת'); G.money(10); } endScreen(box, done, ok ? 'ספירלה מושלמת!' : 'הקליפה נקרעה', ok ? 'איצ׳ה: "ככה מקלפים!" +₪10' : 'איצ׳ה מקלף בשקט אחד חדש ומחייך', ok); };
    cv.addEventListener('pointerdown', e => { if (ended) return; down = true; cv.setPointerCapture(e.pointerId); lastA = null; });
    cv.addEventListener('pointermove', e => {
      if (!down || ended) return; const p = cxy(cv, e); const dx = p.x - C.x, dy = p.y - C.y, r = Math.hypot(dx, dy); const a = Math.atan2(dy, dx);
      if (r < 70 || r > 215) { broke = true; SFX.fail(); finish(false); return; }
      if (lastA !== null) { let d = a - lastA; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; if (Math.abs(d) > 0.6) { finish(false); return; } if (total !== 0 && Math.sign(d) !== Math.sign(total) && Math.abs(d) > 0.05) { finish(false); return; } total += d; }
      lastA = a; path.push([p.x, p.y]); if (Math.abs(total) > Math.PI * 8) finish(true);
    });
    const up = () => { if (down && !ended && Math.abs(total) > 0.3) finish(false); down = false; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    let raf; const draw = () => {
      x.fillStyle = '#3b2a1c'; x.fillRect(0, 0, 480, 480); x.fillStyle = '#e9e2cf'; x.beginPath(); x.arc(240, 240, 225, 0, 7); x.fill();
      x.fillStyle = '#ff8c1a'; x.beginPath(); x.arc(240, 240, 140, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.2)'; x.beginPath(); x.arc(200, 200, 40, 0, 7); x.fill();
      x.strokeStyle = 'rgba(0,0,0,.15)'; x.setLineDash([6, 8]); x.beginPath(); x.arc(240, 240, 70, 0, 7); x.stroke(); x.beginPath(); x.arc(240, 240, 215, 0, 7); x.stroke(); x.setLineDash([]);
      x.strokeStyle = '#ff9f2a'; x.lineWidth = 16; x.lineCap = 'round'; x.beginPath(); path.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.stroke();
      x.fillStyle = '#fff'; x.font = 'bold 22px Rubik'; x.textAlign = 'center'; x.fillText((Math.abs(total) / (Math.PI * 2)).toFixed(1) + ' / 4', 240, 250);
      raf = requestAnimationFrame(draw);
    }; draw(); onClean(() => cancelAnimationFrame(raf));
  },

  // ---------- trivia ----------
  trivia(box, done) {
    head(box, 'חידון הזולה', 'שגיא ועידן בודקים מי באמת זוכר. 10 שאלות, 12 שניות לכל אחת.');
    const qs = TRIVIA.slice().sort(() => Math.random() - 0.5).slice(0, 10); let i = 0, score = 0, timer = null;
    const area = el('div'); area.style.cssText = 'display:grid;gap:10px;justify-items:center;width:min(560px,94vw)'; box.appendChild(area);
    const show = () => {
      area.innerHTML = ''; if (i >= qs.length) { const ok = score === 10; if (ok) G.trophy('trivia', 'המוח של הזולה'); G.money(score * 2); endScreen(box, done, score + '/10', ok ? 'המוח של הזולה! +₪20' : 'עידן: "סטטיסטית, יכולת יותר." +₪' + score * 2, score >= 6); return; }
      const [q, opts, ans] = qs[i]; const order = opts.map((o, k) => k).sort(() => Math.random() - 0.5);
      area.appendChild(el('div', 'info', 'שאלה ' + (i + 1) + '/10 · ' + score + ' נכונות'));
      const qq = el('div', '', q); qq.style.cssText = 'font-size:22px;font-weight:700;text-align:center'; area.appendChild(qq);
      const bar = el('div'); bar.style.cssText = 'height:6px;background:#ffd23f;border-radius:3px;width:100%;transition:width 12s linear'; area.appendChild(bar); requestAnimationFrame(() => requestAnimationFrame(() => bar.style.width = '0%'));
      let answered = false;
      const pick = (k, b) => { if (answered) return; answered = true; clearTimeout(timer); const right = k === ans; if (right) { score++; SFX.coin(); } else SFX.fail(); [...area.querySelectorAll('.opt')].forEach(x => { if (+x.dataset.k === ans) x.classList.add('ok'); }); if (b && !right) b.classList.add('bad'); setTimeout(() => { i++; show(); }, 1100); };
      for (const k of order) { const b = el('button', 'opt', opts[k]); b.dataset.k = k; b.onclick = () => pick(k, b); area.appendChild(b); }
      timer = setTimeout(() => pick(-1, null), 12000);
    };
    show(); G.say('idan_stat');
  },

  // ---------- dance-off at the Tsuf (memory) ----------
  dance(box, done, onClean) {
    head(box, 'קרב ריקודים בצוף', 'עומר ואריה מראים צעדים. חוזרים אחריהם בדיוק באותו סדר.');
    const pads = el('div'); pads.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(120px,160px));gap:12px'; box.appendChild(pads);
    const cols = ['#ff4fd8', '#2fd6ff', '#7dff2f', '#ffd23f'], names = ['ידיים למעלה', 'סיבוב', 'קפיצה', 'כתפיים'], freq = [330, 392, 494, 587];
    const bs = names.map((n, i) => { const b = el('button', 'opt', n); b.style.background = '#2b2442'; b.style.minHeight = '90px'; b.onclick = () => tap(i); pads.appendChild(b); return b; });
    const info = el('div', 'info', ''); box.appendChild(info);
    let seq = [], pos = 0, round = 0, busy = true, ended = false;
    const flash = (i, ms = 380) => { bs[i].style.background = cols[i]; bs[i].style.color = '#000'; if (A.ctx) beat(A.ctx.currentTime, freq[i] / 3, 0.4); setTimeout(() => { bs[i].style.background = '#2b2442'; bs[i].style.color = '#fff'; }, ms); };
    const play = async () => { busy = true; info.textContent = 'סיבוב ' + (round + 1) + ' · תסתכלו…'; for (const s of seq) { await new Promise(r => setTimeout(r, 520)); flash(s); } await new Promise(r => setTimeout(r, 450)); busy = false; pos = 0; info.textContent = 'תורכם!'; };
    const nextRound = () => { round++; seq.push(Math.floor(Math.random() * 4)); play(); };
    const tap = i => { if (busy || ended) return; flash(i, 200); if (seq[pos] !== i) { ended = true; const ok = round >= 8; if (ok) G.trophy('dance', 'מלך הרחבה בצוף'); G.money(round * 2); endScreen(box, done, 'הגעת לסיבוב ' + round, ok ? 'מלך הרחבה! +₪' + round * 2 : 'גילי: "אני לא הולך למסיבה שיש בה רק בנים…" +₪' + round * 2, ok); return; } pos++; if (pos >= seq.length) { SFX.coin(); busy = true; setTimeout(nextRound, 600); } };
    setTimeout(nextRound, 700);
  },
};
