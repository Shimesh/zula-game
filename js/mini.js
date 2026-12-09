// Minigames: dial-up modem, backgammon vs Keydar, capoeira vs "Ha-Ketzev Bardugo", Itche's orange spiral, Zula trivia, dance-off at the Tsuf.
import { SFX, berimbau, beat, playLine, A } from './audio.js';
import { TRIVIA, LINES, CAST } from './data.js';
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
    const fn = GAMES[name]; if (!fn) return Promise.resolve(false); G.stat && G.stat('mini/' + name, 'משחקון: ' + name);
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

  // ---------- capoeira in the roda: Lavi against "Ha-Ketzev Bardugo", the ceiling fan that sets its own beat ----------
  // the moves slide in along the berimbau's wire to the gourd; tap the move's pad as it reaches the gourd. Every good
  // move pushes the tug-of-war towards Lavi and slows the fan; misses speed Bardugo up.
  capoeira(box, done, onClean) {
    head(box, 'הרודה: לביא מול "הקצב ברדוגו"', 'המהלכים מחליקים על חוט הברימבאו אל הדלעת. לוחצים על המהלך הנכון בדיוק כשהוא מגיע לעיגול. 45 שניות, 1000 נקודות לגביע.');
    const VW = 720, VH = 400; const cv = el('canvas'); fitCanvas(cv, VW, VH); box.appendChild(cv); const x = cv.getContext('2d');
    const MOVES = [{ n: 'ג׳ינגה', c: '#39d353', i: '↔' }, { n: 'בעיטה', c: '#ff9f43', i: '🦵' }, { n: 'גלגלון', c: '#4fb3ff', i: '🌀' }];
    const row = el('div', 'row capo'); const pads = MOVES.map((m, i) => { const b = el('button', 'opt'); b.innerHTML = `<span style="font-size:24px">${m.i}</span><br>${m.n}`; b.style.cssText = `min-width:120px;min-height:64px;border:3px solid ${m.c};border-radius:18px;touch-action:none`; b.addEventListener('pointerdown', e => { e.preventDefault(); press(i); }); row.appendChild(b); return b; }); box.appendChild(row);
    const face = new Image(); face.src = 'heads/cogumelo.webp';
    const notes = []; let t0 = A.ctx ? A.ctx.currentTime + 1.2 : 0, score = 0, combo = 0, msg = '', msgT = 0, last = performance.now(), el0 = -1.2, tug = 0.5, pose = -1, poseT = 0, flash = 0;
    let bpm = 92; const LEN = 45;
    for (let tt = 1.5; tt < LEN; tt += 60 / bpm * (Math.random() < 0.2 ? 0.5 : 1)) { notes.push({ t: tt, m: Math.floor(Math.random() * 3), hit: false }); bpm = Math.min(140, bpm + 0.5); }
    const now = () => A.ctx ? A.ctx.currentTime - t0 : el0;
    const HX = 150, HY = 300, SPEED = 260;   // the gourd (hit point) and how fast moves slide in
    const press = i => { const n = now(); let best = null, bd = 0.22; for (const no of notes) { if (no.hit || no.missed) continue; const d = Math.abs(no.t - n); if (d < bd) { bd = d; best = no; } }
      pads[i].animate([{ transform: 'scale(.9)' }, { transform: 'scale(1)' }], 140);
      if (best && best.m === i) { best.hit = true; combo++; const p = bd < 0.07 ? 100 : 50; score += p * (1 + Math.floor(combo / 10)); msg = bd < 0.07 ? 'אשה!' : 'יפה'; tug = Math.min(1, tug + 0.025); pose = i; poseT = 0.5; flash = 1; if (A.ctx) berimbau(A.ctx.currentTime, [196, 247, 294][i]); }
      else { combo = 0; msg = best ? 'מהלך לא נכון' : 'מוקדם מדי'; tug = Math.max(0, tug - 0.03); } msgT = 0.7; };
    const kd = e => { const k = { KeyA: 0, KeyS: 1, KeyD: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2, Digit1: 0, Digit2: 1, Digit3: 2 }[e.code]; if (k !== undefined) press(k); }; addEventListener('keydown', kd); onClean(() => removeEventListener('keydown', kd));
    let ended = false, raf, beatI = 0;
    const lavi = (cx, cy, t) => {   // Lavi in white abadá doing the move
      x.save(); x.translate(cx, cy); const k = pose >= 0 ? 1 - poseT / 0.5 : 0;
      if (pose === 2) x.rotate(k * Math.PI * 2);
      const sway = pose < 0 || pose === 0 ? Math.sin(t * 6) * 14 : 0; x.translate(sway, 0);
      x.lineCap = 'round'; x.strokeStyle = '#f4f1ea'; x.lineWidth = 16;
      x.beginPath(); x.moveTo(0, -30); x.lineTo(0, 20); x.stroke();                         // body
      x.strokeStyle = '#e8e2d6'; x.lineWidth = 12;
      x.beginPath(); x.moveTo(0, 20); x.lineTo(-18 - sway * 0.5, 62); x.stroke();          // legs
      x.beginPath(); x.moveTo(0, 20); if (pose === 1) x.lineTo(46 * Math.cos(-1.2 + k * 2.6), 20 + 46 * Math.sin(-1.2 + k * 2.6)); else x.lineTo(18 + sway * 0.5, 62); x.stroke();
      x.strokeStyle = '#c98a5a'; x.lineWidth = 9; x.beginPath(); x.moveTo(0, -24); x.lineTo(-26, -6 + Math.sin(t * 6) * 8); x.moveTo(0, -24); x.lineTo(26, -6 - Math.sin(t * 6) * 8); x.stroke();   // arms
      x.strokeStyle = '#1f4fd1'; x.lineWidth = 4; x.beginPath(); x.moveTo(-9, 18); x.lineTo(9, 18); x.stroke();   // the cord
      if (face.complete && face.naturalWidth) x.drawImage(face, -24, -82, 48, 54); else { x.fillStyle = '#c98a5a'; x.beginPath(); x.arc(0, -52, 22, 0, 7); x.fill(); }
      x.restore();
    };
    const draw = () => {
      const tn = performance.now(), dt = Math.min(0.05, (tn - last) / 1000); el0 += dt; last = tn; const n = now();
      poseT -= dt; if (poseT <= 0) pose = -1; msgT -= dt; flash = Math.max(0, flash - dt * 3);
      if (A.ctx) while (beatI < notes.length && notes[beatI].t < n + 0.1) { beat(t0 + notes[beatI].t, 90, 0.3); beatI++; }
      // the roda at night: warm floor, people clapping round it
      const g = x.createRadialGradient(VW / 2, VH * 0.75, 40, VW / 2, VH * 0.75, VW * 0.7); g.addColorStop(0, '#6b4a2a'); g.addColorStop(1, '#1a1020'); x.fillStyle = g; x.fillRect(0, 0, VW, VH);
      x.strokeStyle = 'rgba(255,210,63,.35)'; x.lineWidth = 4; x.beginPath(); x.ellipse(VW / 2, VH * 0.8, VW * 0.42, 60, 0, 0, 7); x.stroke();
      for (let k = 0; k < 16; k++) { const px = 30 + k * 44, ph = Math.sin(n * 8 + k) > 0.6 ? -4 : 0; x.fillStyle = '#0d0a14'; x.beginPath(); x.arc(px, 150 + ph, 13, 0, 7); x.fill(); x.fillRect(px - 15, 160 + ph, 30, 40); }
      // Bardugo: the ceiling fan, spinning to its own beat (faster when Lavi loses the rhythm)
      const fsp = 3 + (1 - tug) * 9; x.save(); x.translate(VW - 120, 70); x.rotate(n * fsp); x.fillStyle = '#d8d0bb'; for (let k = 0; k < 4; k++) { x.rotate(Math.PI / 2); x.beginPath(); x.ellipse(44, 0, 44, 9, 0, 0, 7); x.fill(); } x.restore();
      x.fillStyle = '#8a7a6a'; x.beginPath(); x.arc(VW - 120, 70, 12, 0, 7); x.fill(); x.fillStyle = '#ffd23f'; x.font = 'bold 18px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText('הקצב ברדוגו', VW - 120, 132); x.direction = 'ltr';
      // the tug of war
      x.fillStyle = '#2a2140'; x.fillRect(160, 18, VW - 380, 16); x.fillStyle = '#39d353'; x.fillRect(160, 18, (VW - 380) * tug, 16); x.fillStyle = '#fff'; x.fillRect(160 + (VW - 380) * tug - 3, 14, 6, 24);
      x.font = 'bold 14px Rubik'; x.direction = 'rtl'; x.textAlign = 'right'; x.fillText('לביא', 156 + (VW - 380) + 40, 31); x.textAlign = 'left'; x.fillText('ברדוגו', 120, 31); x.direction = 'ltr';
      // the berimbau's wire across the floor, the gourd at the hit point
      x.strokeStyle = '#c9a060'; x.lineWidth = 3; x.beginPath(); x.moveTo(HX, HY); x.lineTo(VW - 10, HY); x.stroke();
      x.fillStyle = flash > 0 ? `rgba(255,210,63,${0.4 + flash * 0.6})` : 'rgba(201,160,96,.35)'; x.beginPath(); x.arc(HX, HY, 34 + flash * 8, 0, 7); x.fill(); x.strokeStyle = '#ffd23f'; x.lineWidth = 4; x.beginPath(); x.arc(HX, HY, 34, 0, 7); x.stroke();
      for (const no of notes) { if (no.hit) continue; const px = HX + (no.t - n) * SPEED; if (px < HX - 60 || px > VW + 30) continue; if (px < HX - 40 && !no.missed) { no.missed = true; combo = 0; msg = 'פספוס'; msgT = 0.6; tug = Math.max(0, tug - 0.03); }
        const M = MOVES[no.m]; x.globalAlpha = no.missed ? 0.3 : 1; x.fillStyle = M.c; x.beginPath(); x.arc(px, HY, 26, 0, 7); x.fill(); x.fillStyle = '#111'; x.font = '22px sans-serif'; x.textAlign = 'center'; x.fillText(M.i, px, HY + 8); x.globalAlpha = 1; }
      lavi(VW / 2 - 20, 250, n);
      x.fillStyle = '#fff'; x.font = 'bold 22px Rubik'; x.textAlign = 'left'; x.fillText(score + ' נק׳', 14, 66); if (combo > 2) { x.fillStyle = '#ffd23f'; x.fillText('×' + combo, 14, 94); }
      if (msgT > 0) { x.textAlign = 'center'; x.font = 'bold 34px Secular, Rubik'; x.fillStyle = msg === 'אשה!' ? '#ffd23f' : msg === 'יפה' ? '#9fe39f' : '#ff7a7a'; x.direction = 'rtl'; x.fillText(msg, HX + 10, HY - 52); x.direction = 'ltr'; }
      if (n < 0) { x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, 0, VW, VH); x.fillStyle = '#ffd23f'; x.font = 'bold 54px Secular, Rubik'; x.textAlign = 'center'; x.fillText(String(Math.ceil(-n)), VW / 2, VH / 2); }
      if (n > LEN && !ended) { ended = true; const ok = score >= 1000; if (ok) G.trophy('capo', 'קפוארה מול ברדוגו'); G.money(Math.floor(score / 100)); endScreen(box, done, score + ' נקודות', ok ? 'ברדוגו נכנע. הרודה מוחאת כפיים. +₪' + Math.floor(score / 100) : 'ברדוגו עדיין מסתובב… צריך 1000 לגביע', ok); }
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

  // ---------- dance-off at the Tsuf: Omer and Arie dance a sequence on the stage, then you dance it back ----------
  dance(box, done, onClean) {
    head(box, 'קרב ריקודים בצוף', 'עומר ואריה רוקדים רצף צעדים. מסתכלים עליהם, ואז רוקדים את אותו רצף בדיוק.');
    const W = 760, H = 330; const cv = el('canvas'); fitCanvas(cv, W, H); cv.style.maxHeight = 'min(52vh, 330px)'; box.appendChild(cv); const x = cv.getContext('2d');
    const MOVES = [{ n: 'ידיים למעלה', ic: '🙌', c: '#ff4fd8', f: 330 }, { n: 'סיבוב', ic: '🔄', c: '#2fd6ff', f: 392 }, { n: 'קפיצה', ic: '⬆️', c: '#7dff2f', f: 494 }, { n: 'כתפיים', ic: '🤷', c: '#ffd23f', f: 587 }];
    const pads = el('div', 'dpads'); box.appendChild(pads);
    const bs = MOVES.map((m, i) => { const b = el('button', 'dpad'); b.style.setProperty('--c', m.c); b.append(el('i', null, m.ic), el('b', null, m.n), el('small', null, String(i + 1))); b.onpointerdown = e => { e.preventDefault(); tap(i); }; pads.appendChild(b); return b; });
    const kd = e => { const i = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, ArrowUp: 0, ArrowLeft: 1, ArrowRight: 1, Space: 2, ArrowDown: 3 }[e.code]; if (i != null) { e.preventDefault(); tap(i); } };
    addEventListener('keydown', kd); onClean(() => removeEventListener('keydown', kd));
    const img = id => { const im = new Image(); im.src = 'heads/' + id + '.webp'; return im; };
    const meId = (G.save && G.save.char) || 'barak';
    const D = [
      { id: 'omer', im: img('omer'), x: 165, shirt: '#f2efe6', pants: '#2b2f3a', skin: '#d8a372', name: 'עומר' },
      { id: 'pesach', im: img('pesach'), x: 300, shirt: '#3a3d42', pants: '#44464c', skin: '#e0ad84', name: 'אריה' },
      { id: meId, im: img(meId), x: 590, shirt: '#ff9f43', pants: '#2c3e70', skin: '#e2b08a', name: 'אתה', me: true },
    ];
    for (const d of D) { const C = CAST[d.id]; if (!C) continue; if (C.shirt) d.shirt = C.shirt; if (C.pants) d.pants = C.pants; if (C.vector && C.vector.skin) d.skin = C.vector.skin; }
    let seq = [], pos = 0, round = 0, busy = true, ended = false, phase = 'watch', msg = '', msgT = 0, cheer = 0;
    // what each dancer is doing right now: a move and when it started
    const act = [null, null, null]; const doMove = (k, mv) => { act[k] = { mv, t0: performance.now() }; };
    const MOVE_MS = 520; window.__dance = { act };
    const sound = i => { if (A.ctx) { beat(A.ctx.currentTime, MOVES[i].f / 3, 0.45); } };
    // ---- drawing ----
    const cap = (x1, y1, x2, y2, w, c) => { x.strokeStyle = c; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); };
    const limb = (sx, sy, a1, l1, a2, l2, w, c, hand) => { const ex = sx + Math.sin(a1) * l1, ey = sy + Math.cos(a1) * l1; const hx = ex + Math.sin(a1 + a2) * l2, hy = ey + Math.cos(a1 + a2) * l2; cap(sx, sy, ex, ey, w, c); cap(ex, ey, hx, hy, w * 0.85, c); if (hand) { x.fillStyle = hand; x.beginPath(); x.arc(hx, hy, w * 0.55, 0, 7); x.fill(); } };
    function dancer(d, k, now, bpm) {
      const a = act[k]; let mv = -1, p = 0; if (a) { p = (now - a.t0) / MOVE_MS; if (p >= 1) act[k] = null; else mv = a.mv; }
      const e = Math.sin(Math.min(1, p) * Math.PI);   // 0 → 1 → 0 over the move
      const bob = Math.sin(now / 1000 * bpm / 60 * Math.PI * 2) * 3;
      let y = 250 + (mv === 2 ? -e * 55 : bob), sx = 1, armL = [0.35, 0.5], armR = [-0.35, -0.5], legBend = mv === 2 ? e * 0.9 : 0, shUp = 0;
      if (mv === -1) { const sw = Math.sin(now / 1000 * bpm / 60 * Math.PI); armL = [0.25 + sw * 0.25, 0.6]; armR = [-0.25 + sw * 0.25, -0.6]; }
      if (mv === 0) { armL = [0.35 + e * 2.45, 0.2 * (1 - e)]; armR = [-0.35 - e * 2.45, -0.2 * (1 - e)]; }
      if (mv === 1) { sx = Math.cos(Math.min(1, p) * Math.PI * 2); armL = [0.6 + e * 0.9, 0.3]; armR = [-0.6 - e * 0.9, -0.3]; }
      if (mv === 2) { armL = [1.2 * e + 0.3, 0.6]; armR = [-1.2 * e - 0.3, -0.6]; }
      if (mv === 3) { shUp = Math.abs(Math.sin(Math.min(1, p) * Math.PI * 3)) * 14; armL = [0.5, 1.4]; armR = [-0.5, -1.4]; }
      const s = d.me ? 1.12 : 1; x.save(); x.translate(d.x, y); x.scale(s * (Math.abs(sx) < 0.15 ? 0.15 * Math.sign(sx || 1) : sx), s);
      // shadow and spotlight on the floor
      x.restore(); x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(d.x, 312, 38 - (mv === 2 ? e * 14 : 0), 8, 0, 0, 7); x.fill();
      x.save(); x.translate(d.x, y); x.scale(s * (Math.abs(sx) < 0.15 ? 0.15 * Math.sign(sx || 1) : sx), s);
      // legs
      limb(-11, 0, 0.12 + legBend * 0.4, 32, -legBend * 1.4, 32, 13, d.pants); limb(11, 0, -0.12 - legBend * 0.4, 32, legBend * 1.4, 32, 13, d.pants);
      x.fillStyle = '#111'; x.fillRect(-24 - legBend * 6, 58 - legBend * 22, 18, 7); x.fillRect(6 + legBend * 6, 58 - legBend * 22, 18, 7);
      // body
      x.fillStyle = d.shirt; x.beginPath(); x.roundRect(-22, -62 - shUp * 0.3, 44, 66 + shUp * 0.3, 14); x.fill();
      // arms (from the shoulders)
      limb(20, -54 - shUp, armR[0] * -1 + 0, 30, armR[1] * -1, 28, 11, d.skin, d.skin); limb(-20, -54 - shUp, armL[0] * -1, 30, armL[1] * -1, 28, 11, d.skin, d.skin);
      // the face (the friends' portraits)
      const hs = 60; if (d.im.complete && d.im.naturalWidth) x.drawImage(d.im, -hs / 2, -62 - hs - shUp * 0.5 + 6, hs, hs); else { x.fillStyle = d.skin; x.beginPath(); x.arc(0, -90, 24, 0, 7); x.fill(); }
      x.restore();
      x.fillStyle = d.me ? '#ffd23f' : '#d9cff2'; x.font = 'bold 15px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(d.name, d.x, 330);
      // what move: a bubble with its icon over the dancer while doing it
      if (mv >= 0) { const m = MOVES[mv]; x.globalAlpha = Math.min(1, e * 2); x.fillStyle = m.c; x.beginPath(); x.roundRect(d.x - 62, 22, 124, 34, 17); x.fill(); x.fillStyle = '#111'; x.font = 'bold 17px Rubik'; x.fillText(m.ic + ' ' + m.n, d.x, 45); x.globalAlpha = 1; }
    }
    let raf; const draw = () => {
      const now = performance.now(), t = now / 1000, bpm = 128;
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#120a24'); g.addColorStop(1, '#2a0f3a'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      // light beams and the mirror ball
      x.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 6; k++) { const a = Math.sin(t * 0.9 + k) * 0.6; x.fillStyle = ['rgba(255,79,216,.10)', 'rgba(47,214,255,.10)', 'rgba(125,255,47,.08)'][k % 3]; x.beginPath(); x.moveTo(W / 2, 10); x.lineTo(W / 2 + Math.sin(a - 0.08) * 600, H); x.lineTo(W / 2 + Math.sin(a + 0.08) * 600, H); x.fill(); }
      x.globalCompositeOperation = 'source-over';
      x.fillStyle = '#d8d8e6'; x.beginPath(); x.arc(W / 2, 14, 12, 0, 7); x.fill(); for (let k = 0; k < 8; k++) { x.fillStyle = `hsla(${(k * 45 + t * 90) % 360},90%,70%,.9)`; x.fillRect(W / 2 - 8 + (k % 4) * 4, 8 + Math.floor(k / 4) * 6, 3, 3); }
      // the floor: glowing tiles on the beat
      const beatN = Math.floor(t * bpm / 60);
      for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { const on = (i + j + beatN) % 3 === 0; x.fillStyle = on ? `hsla(${(i * 37 + beatN * 40) % 360},90%,55%,.55)` : 'rgba(255,255,255,.04)'; x.beginPath(); const y0 = 290 + j * 20; x.moveTo(i * 64 - j * 8, y0); x.lineTo(i * 64 + 62 - j * 8, y0); x.lineTo(i * 64 + 62 - (j + 1) * 8, y0 + 19); x.lineTo(i * 64 - (j + 1) * 8, y0 + 19); x.fill(); }
      // the stage edge between the teachers and you
      x.strokeStyle = 'rgba(255,255,255,.15)'; x.setLineDash([6, 6]); x.beginPath(); x.moveTo(445, 70); x.lineTo(445, 300); x.stroke(); x.setLineDash([]);
      D.forEach((d, k) => dancer(d, k, now, bpm));
      // the sequence: one dot per step; while you dance they fill in
      const n = seq.length; for (let i = 0; i < n; i++) { const cx = W / 2 - (n - 1) * 13 + i * 26; x.fillStyle = phase === 'you' && i < pos ? MOVES[seq[i]].c : phase === 'watch' && i < showI ? MOVES[seq[i]].c : 'rgba(255,255,255,.18)'; x.beginPath(); x.arc(cx, 76, 8, 0, 7); x.fill(); }
      x.fillStyle = '#fff'; x.font = 'bold 20px Rubik'; x.textAlign = 'center'; x.direction = 'rtl';
      x.fillText(phase === 'watch' ? `סיבוב ${round} · מסתכלים על עומר ואריה 👀` : phase === 'you' ? `תורך! צעד ${pos + 1} מתוך ${n}` : '', W / 2, 108);
      if (msg && now < msgT) { x.font = 'bold 34px Rubik'; x.fillStyle = msg.startsWith('✓') ? '#7dff2f' : '#ff6b6b'; x.fillText(msg, 590, 160); }
      if (cheer > now) { for (let k = 0; k < 14; k++) { x.fillStyle = `hsl(${k * 26},90%,60%)`; x.fillRect((k * 97 + now / 3) % W, (k * 53 + now / 4) % 280, 6, 10); } }
      raf = requestAnimationFrame(draw);
    };
    let showI = 0;
    onClean(() => cancelAnimationFrame(raf)); draw();
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const play = async () => {
      busy = true; phase = 'watch'; showI = 0; await wait(650);
      for (const s of seq) { if (ended) return; doMove(0, s); doMove(1, s); sound(s); bs[s].classList.add('lit'); showI++; await wait(MOVE_MS + 160); bs[s].classList.remove('lit'); }
      await wait(250); busy = false; pos = 0; phase = 'you';
    };
    const nextRound = () => { round++; seq.push(Math.floor(Math.random() * 4)); play(); };
    const tap = i => {
      if (busy || ended) return; doMove(2, i); sound(i); bs[i].classList.add('lit'); setTimeout(() => bs[i].classList.remove('lit'), 220);
      if (seq[pos] !== i) { ended = true; msg = '✗ לא הצעד הזה'; msgT = performance.now() + 1500; const ok = round >= 8; if (ok) G.trophy('dance', 'מלך הרחבה בצוף'); G.money(round * 2);
        setTimeout(() => endScreen(box, done, 'הגעת לסיבוב ' + round, ok ? 'מלך הרחבה! +₪' + round * 2 : 'גילי: "אני לא הולך למסיבה שיש בה רק בנים…" +₪' + round * 2, ok), 900); return; }
      pos++; if (pos >= seq.length) { SFX.coin(); msg = '✓ יפה!'; msgT = performance.now() + 900; cheer = performance.now() + 900; busy = true; phase = 'done'; setTimeout(nextRound, 1000); }
    };
    setTimeout(nextRound, 500);
  },
  // ---------- Atias's PlayStation 2: penalties ("what a Ronaldinho goal!") ----------
  penalty(box, done, onClean) {
    head(box, 'פנדלים בפלייסטיישן של אטיאס', 'הכוונת זזה לאורך השער. לוחצים "בעיטה" כשהיא איפה שהשוער לא. 5 בעיטות, 3 גולים מנצחים.');
    const cv = el('canvas'); fitCanvas(cv, 640, 360); box.appendChild(cv); const x = cv.getContext('2d');
    const btn = el('button', 'btn green', '⚽ בעיטה'); box.appendChild(btn);
    let shot = 0, goals = 0, aim = 0.5, dir = 1, state = 'aim', t0 = 0, keeper = 0.5, kTo = 0.5, ball = null, msg = 'יאללה, בועטים!', last = performance.now(), run = true;
    const GX = 170, GW = 300, GY = 90, GH = 120;
    const kick = () => {
      if (state !== 'aim' || !run) return; state = 'fly'; t0 = performance.now(); const tx = GX + aim * GW, ty = GY + 30 + Math.random() * 60;
      kTo = Math.random() < 0.45 ? aim + (Math.random() - 0.5) * 0.25 : Math.random(); ball = { x: 320, y: 320, tx, ty }; SFX.click();
    };
    btn.onpointerdown = e => { e.preventDefault(); kick(); }; const kd = e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); kick(); } }; addEventListener('keydown', kd); onClean(() => removeEventListener('keydown', kd));
    let raf; const draw = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (state === 'aim') { aim += dir * dt * (0.55 + shot * 0.12); if (aim > 1) { aim = 1; dir = -1; } if (aim < 0) { aim = 0; dir = 1; } keeper += (0.5 + Math.sin(now / 400) * 0.3 - keeper) * dt * 2; }
      // the pitch on an old TV: stripes, the goal, the crowd
      x.fillStyle = '#1b5e20'; x.fillRect(0, 0, 640, 360); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#2e7d32' : '#256b29'; x.fillRect(0, 70 + i * 37, 640, 37); }
      x.fillStyle = '#3a2f5a'; x.fillRect(0, 0, 640, 70); for (let i = 0; i < 90; i++) { x.fillStyle = ['#ffd23f', '#c1121f', '#fff', '#2fd6ff'][i % 4]; x.fillRect((i * 37) % 640, 12 + (i * 13) % 50, 5, 6); }
      x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeRect(120, 70, 400, 170); x.beginPath(); x.arc(320, 240, 60, Math.PI, 0, true); x.stroke();
      x.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 15; i++) x.fillRect(GX + i * 20, GY, 1, GH); for (let j = 0; j < 6; j++) x.fillRect(GX, GY + j * 20, GW, 1);
      x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.moveTo(GX, GY + GH); x.lineTo(GX, GY); x.lineTo(GX + GW, GY); x.lineTo(GX + GW, GY + GH); x.stroke();
      // the keeper dives
      if (state === 'fly') keeper += (kTo - keeper) * dt * 4.5; const kx = GX + keeper * GW;
      x.fillStyle = '#ffd23f'; x.fillRect(kx - 14, GY + 50, 28, 46); x.fillStyle = '#e2b08a'; x.beginPath(); x.arc(kx, GY + 42, 11, 0, 7); x.fill(); x.strokeStyle = '#ffd23f'; x.lineWidth = 8; x.beginPath(); x.moveTo(kx - 14, GY + 58); x.lineTo(kx - 34, GY + 40); x.moveTo(kx + 14, GY + 58); x.lineTo(kx + 34, GY + 40); x.stroke();
      // the aim marker
      if (state === 'aim') { const ax = GX + aim * GW; x.strokeStyle = '#ff2fd0'; x.lineWidth = 3; x.beginPath(); x.arc(ax, GY + 60, 14, 0, 7); x.moveTo(ax - 20, GY + 60); x.lineTo(ax + 20, GY + 60); x.moveTo(ax, GY + 40); x.lineTo(ax, GY + 80); x.stroke(); }
      // the ball
      let bx = 320, by = 320, bs = 13; if (state === 'fly') { const p = Math.min(1, (now - t0) / 650); bx = 320 + (ball.tx - 320) * p; by = 320 + (ball.ty - 320) * p - Math.sin(p * Math.PI) * 40; bs = 13 - p * 5;
        if (p >= 1) { const saved = Math.abs(ball.tx - kx) < 40; shot++; if (saved) { msg = 'השוער תפס! 🧤'; SFX.fail(); } else { goals++; msg = ['איזה גול של רונאלדיניו! ⚽', 'גוווול!', 'בול לחיבורים!'][goals % 3]; SFX.coin(); }
          state = 'wait'; setTimeout(() => { if (!run) return; if (shot >= 5) { run = false; const ok = goals >= 3; if (ok) G.trophy('ps2', 'מלך הפלייסטיישן'); G.money(goals * 2); endScreen(box, done, `${goals} גולים מתוך 5`, ok ? 'אטיאס: "בואנה, איזה לוח אם יש לך ברגל!" +₪' + goals * 2 : 'אטיאס: "יאללה, עוד משחק. זה הג׳ויסטיק." +₪' + goals * 2, ok); } else { state = 'aim'; keeper = 0.5; msg = 'בעיטה ' + (shot + 1) + ' מתוך 5'; } }, 1100); } }
      x.fillStyle = '#fff'; x.beginPath(); x.arc(bx, by, bs, 0, 7); x.fill(); x.fillStyle = '#111'; x.beginPath(); x.arc(bx - bs * 0.3, by - bs * 0.2, bs * 0.3, 0, 7); x.fill();
      // score bar like a 2002 football game
      x.fillStyle = 'rgba(0,0,0,.7)'; x.fillRect(12, 330 - 4, 220, 30); x.fillStyle = '#fff'; x.font = 'bold 18px Rubik'; x.textAlign = 'left'; x.direction = 'ltr'; x.fillText(`ZULA ${goals} - ${shot - goals} CPU`, 22, 348);
      x.textAlign = 'center'; x.direction = 'rtl'; x.font = 'bold 26px Rubik'; x.fillStyle = '#fff'; x.fillText(msg, 400, 300);
      x.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < 360; y += 3) x.fillRect(0, y, 640, 1);   // TV scan lines
      raf = requestAnimationFrame(draw);
    };
    onClean(() => { run = false; cancelAnimationFrame(raf); }); draw();
  },
  // ---------- Gili's darts (he always throws from too close, and he is always competing) ----------
  darts(box, done, onClean) {
    head(box, 'חיצים עם גילי', 'היד רועדת. לוחצים "זריקה" כשהכוונת על מספר גבוה. 5 חיצים, 100 נקודות ומעלה מנצחים את גילי.');
    const cv = el('canvas'); fitCanvas(cv, 480, 360); box.appendChild(cv); const x = cv.getContext('2d');
    const btn = el('button', 'btn green', '🎯 זריקה'); box.appendChild(btn);
    const NUM = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
    const CX = 240, CY = 180, R = 150; let n = 0, total = 0, hits = [], run = true, msg = 'חץ 1 מתוך 5', t = 0, last = performance.now(), wob = 1;
    const scoreAt = (px, py) => { const dx = px - CX, dy = py - CY, r = Math.hypot(dx, dy) / R; if (r < 0.05) return [50, 'בול!']; if (r < 0.1) return [25, '25']; if (r > 1) return [0, 'בחוץ']; let a = Math.atan2(dx, -dy); if (a < 0) a += Math.PI * 2; const v = NUM[Math.floor((a + Math.PI / 20) / (Math.PI / 10)) % 20]; if (r > 0.6 && r < 0.66) return [v * 3, 'טריפל ' + v]; if (r > 0.94) return [v * 2, 'דאבל ' + v]; return [v, String(v)]; };
    const aimPos = () => ({ x: CX + Math.sin(t * 1.7) * 95 * wob + Math.sin(t * 5.3) * 12, y: CY + Math.cos(t * 1.3) * 80 * wob + Math.sin(t * 4.1) * 12 });
    const thr = () => { if (!run || n >= 5) return; const p = aimPos(); const [v, lbl] = scoreAt(p.x, p.y); hits.push(p); total += v; n++; msg = `${lbl} · סה״כ ${total}`; v ? SFX.coin() : SFX.fail();
      if (n >= 5) { run = false; setTimeout(() => { const ok = total >= 100; if (ok) G.trophy('darts', 'יד יציבה'); G.money(Math.floor(total / 20)); endScreen(box, done, `${total} נקודות`, ok ? 'גילי: "פאול! לא היה פה קו!" (ניצחת) +₪' + Math.floor(total / 20) : 'גילי: "אנחנו לא בתחרות… אבל ניצחתי." +₪' + Math.floor(total / 20), ok); }, 900); } };
    btn.onpointerdown = e => { e.preventDefault(); thr(); }; const kd = e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); thr(); } }; addEventListener('keydown', kd); onClean(() => removeEventListener('keydown', kd));
    let raf; const draw = () => {
      const now = performance.now(); t += Math.min(0.05, (now - last) / 1000); last = now;
      x.fillStyle = '#2a1f38'; x.fillRect(0, 0, 480, 360);
      for (let i = 0; i < 20; i++) { const a0 = -Math.PI / 2 - Math.PI / 20 + i * Math.PI / 10, a1 = a0 + Math.PI / 10;
        for (const [r0, r1, c] of [[0.1, 0.6, i % 2 ? '#f2e6c8' : '#1b1b1b'], [0.6, 0.66, i % 2 ? '#1f7a35' : '#c1121f'], [0.66, 0.94, i % 2 ? '#f2e6c8' : '#1b1b1b'], [0.94, 1, i % 2 ? '#1f7a35' : '#c1121f']]) { x.fillStyle = c; x.beginPath(); x.arc(CX, CY, r1 * R, a0, a1); x.arc(CX, CY, r0 * R, a1, a0, true); x.fill(); }
        x.fillStyle = '#fff'; x.font = 'bold 15px Rubik'; x.textAlign = 'center'; const am = a0 + Math.PI / 20; x.fillText(NUM[i], CX + Math.cos(am) * (R + 14), CY + Math.sin(am) * (R + 14) + 5); }
      x.fillStyle = '#1f7a35'; x.beginPath(); x.arc(CX, CY, 0.1 * R, 0, 7); x.fill(); x.fillStyle = '#c1121f'; x.beginPath(); x.arc(CX, CY, 0.05 * R, 0, 7); x.fill();
      for (const h of hits) { x.fillStyle = '#ffd23f'; x.beginPath(); x.arc(h.x, h.y, 5, 0, 7); x.fill(); x.strokeStyle = '#111'; x.lineWidth = 2; x.stroke(); }
      if (run) { const p = aimPos(); x.strokeStyle = '#2fd6ff'; x.lineWidth = 3; x.beginPath(); x.arc(p.x, p.y, 12, 0, 7); x.moveTo(p.x - 18, p.y); x.lineTo(p.x + 18, p.y); x.moveTo(p.x, p.y - 18); x.lineTo(p.x, p.y + 18); x.stroke(); }
      x.fillStyle = '#fff'; x.font = 'bold 20px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(msg, 240, 24); x.direction = 'ltr';
      raf = requestAnimationFrame(draw);
    };
    onClean(() => { run = false; cancelAnimationFrame(raf); }); draw();
  },
  // ---------- FIFA Street at Keydar's: beat the defenders with the right trick, then shoot ----------
  fifast(box, done, onClean) {
    head(box, 'פיפא סטריט אצל קידר', 'שחקן הגנה מגיע: לוחצים על הטריק שמופיע מעליו לפני שהוא מגיע אליך. אחרי שלושה, בועטים לשער. 3 התקפות.');
    const cv = el('canvas'); fitCanvas(cv, 640, 300); box.appendChild(cv); const x = cv.getContext('2d');
    const TR = [{ k: 'ArrowLeft', n: '←', t: 'מעבר שמאלה' }, { k: 'ArrowUp', n: '↑', t: 'רוטה מעל הראש' }, { k: 'ArrowRight', n: '→', t: 'קשת' }];
    const pad = el('div', 'dpads'); pad.style.gridTemplateColumns = 'repeat(4,minmax(0,1fr))'; pad.style.direction = 'ltr'; box.appendChild(pad);
    const btn = (lbl, f, c) => { const b = el('button', 'dpad'); b.style.setProperty('--c', c); b.append(el('i', null, lbl)); b.onpointerdown = e => { e.preventDefault(); f(); }; pad.appendChild(b); return b; };
    TR.forEach((t, i) => btn(t.n, () => press(i), ['#2fd6ff', '#ff4fd8', '#7dff2f'][i])); btn('⚽', () => shoot(), '#ffd23f');
    const kd = e => { const i = TR.findIndex(t => t.k === e.code); if (i >= 0) { e.preventDefault(); press(i); } if (e.code === 'Space') { e.preventDefault(); shoot(); } }; addEventListener('keydown', kd); onClean(() => removeEventListener('keydown', kd));
    let att = 0, goals = 0, beaten = 0, def = null, state = 'run', msg = 'קדימה!', power = 0, pdir = 1, last = performance.now(), run = true, flash = 0, ball = null;
    const newDef = () => { def = { x: 640, want: Math.floor(Math.random() * 3), speed: 170 + att * 25 + beaten * 15 }; };
    newDef();
    function press(i) { if (state !== 'run' || !def) return; if (def.x > 470) return; if (i === def.want) { beaten++; SFX.coin(); msg = TR[i].t + '! ✨'; flash = 0.4; def = null; if (beaten >= 3) { state = 'shoot'; msg = 'לבעוט! (כשהפס בירוק)'; } else setTimeout(() => { if (run && state === 'run') newDef(); }, 450); } else lose('לקח לך את הכדור'); }
    function lose(m) { state = 'wait'; msg = m; SFX.fail(); next(); }
    function shoot() { if (state !== 'shoot') return; state = 'fly'; ball = { t: 0, good: power > 0.62 && power < 0.88 }; }
    function next() { setTimeout(() => { if (!run) return; att++; if (att >= 3) { run = false; const ok = goals >= 2; if (ok) G.trophy('fifast', 'מלך פיפא סטריט'); G.money(goals * 3); endScreen(box, done, `${goals} גולים מ־3 התקפות`, ok ? 'קידר: "איזה גול של רונלדיניו ברחוב!" +₪' + goals * 3 : 'קידר: "זה פאול! הוא דחף אותי!" +₪' + goals * 3, ok); if (ok) G.say('keydar_fifa'); return; } beaten = 0; state = 'run'; msg = 'התקפה ' + (att + 1); newDef(); }, 1200); }
    let raf; const draw = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; flash = Math.max(0, flash - dt);
      if (state === 'run' && def) { def.x -= def.speed * dt; if (def.x < 150) { def = null; lose('השומר לקח לך את הכדור!'); } }
      if (state === 'shoot') { power += pdir * dt * 1.3; if (power > 1) { power = 1; pdir = -1; } if (power < 0) { power = 0; pdir = 1; } }
      // a street cage at night under a street lamp
      x.fillStyle = '#20232c'; x.fillRect(0, 0, 640, 300); x.fillStyle = '#3a3e48'; x.fillRect(0, 200, 640, 100); for (let i = 0; i < 20; i++) { x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect(i * 34, 200, 2, 100); }
      x.strokeStyle = '#6b707a'; x.lineWidth = 1; for (let i = 0; i < 40; i++) { x.beginPath(); x.moveTo(i * 18, 40); x.lineTo(i * 18 + 60, 200); x.stroke(); x.beginPath(); x.moveTo(i * 18 + 60, 40); x.lineTo(i * 18, 200); x.stroke(); }
      x.fillStyle = 'rgba(255,214,120,.18)'; x.beginPath(); x.moveTo(320, 30); x.lineTo(180, 300); x.lineTo(460, 300); x.fill();
      x.fillStyle = '#fff'; x.font = 'bold 15px Rubik'; x.textAlign = 'left'; x.direction = 'ltr'; x.fillText('FIFA STREET · ZULA ' + goals + ' - ' + Math.max(0, att - goals), 12, 22);
      // the goal on the right
      x.strokeStyle = '#eee'; x.lineWidth = 5; x.strokeRect(560, 130, 70, 80); x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(560, 130, 70, 80);
      // you, with the ball
      const px = 130, py = 200; x.fillStyle = flash > 0 ? '#ffd23f' : '#1f4fd1'; x.fillRect(px - 12, py - 60, 24, 34); x.fillStyle = '#e2b08a'; x.beginPath(); x.arc(px, py - 70, 11, 0, 7); x.fill(); x.fillStyle = '#111'; x.fillRect(px - 10, py - 26, 8, 26); x.fillRect(px + 2, py - 26, 8, 26);
      let bx = px + 22, by = py - 8; if (ball) { ball.t += dt; const p = Math.min(1, ball.t / 0.7); bx = px + 22 + (595 - px - 22) * p; by = py - 8 - Math.sin(p * Math.PI) * 50 + (ball.good ? -20 * p : -90 * p);
        if (p >= 1 && state === 'fly') { state = 'wait'; if (ball.good) { goals++; msg = 'גוווול! ⚽'; SFX.coin(); } else { msg = 'מעל המשקוף!'; SFX.fail(); } ball = null; power = 0; next(); } }
      x.fillStyle = '#fff'; x.beginPath(); x.arc(bx, by, 7, 0, 7); x.fill();
      // the defender and the trick he wants
      if (def) { const dx = def.x; x.fillStyle = '#c1121f'; x.fillRect(dx - 12, py - 60, 24, 34); x.fillStyle = '#c98e62'; x.beginPath(); x.arc(dx, py - 70, 11, 0, 7); x.fill(); x.fillStyle = '#111'; x.fillRect(dx - 10, py - 26, 8, 26); x.fillRect(dx + 2, py - 26, 8, 26);
        const near = dx < 470; x.fillStyle = near ? ['#2fd6ff', '#ff4fd8', '#7dff2f'][def.want] : '#555'; x.beginPath(); x.roundRect(dx - 24, py - 122, 48, 36, 10); x.fill(); x.fillStyle = '#111'; x.font = 'bold 26px Rubik'; x.textAlign = 'center'; x.fillText(TR[def.want].n, dx, py - 96); }
      if (state === 'shoot') { x.fillStyle = '#222'; x.fillRect(200, 250, 240, 18); x.fillStyle = '#39d353'; x.fillRect(200 + 0.62 * 240, 250, 0.26 * 240, 18); x.fillStyle = '#fff'; x.fillRect(200 + power * 240 - 2, 246, 4, 26); }
      x.fillStyle = '#fff'; x.font = 'bold 22px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(msg, 320, 70); x.direction = 'ltr';
      raf = requestAnimationFrame(draw);
    };
    onClean(() => { run = false; cancelAnimationFrame(raf); }); draw();
  },
  // ---------- Sagy's mirror: keep the spikes up (the gel never holds for long) ----------
  spikes(box, done, onClean) {
    head(box, 'ספייקים מול המראה', 'הספייקים של שגיא נופלים. לוחצים על ספייק שנפל כדי להרים אותו עם ג׳ל. 25 שניות, שגיא צריך שיהיו לפחות 70% למעלה.');
    const cv = el('canvas'); fitCanvas(cv, 420, 380); box.appendChild(cv); const x = cv.getContext('2d');
    const im = new Image(); im.src = 'heads/sagy.webp';
    const N = 9, sp = Array.from({ length: N }, (_, i) => ({ a: -1.25 + i * (2.5 / (N - 1)), h: 1, drop: 0.08 + Math.random() * 0.12 })); let t = 0, up = 0, samples = 0, run = true, last = performance.now();
    const hit = e => { if (!run) return; const p = cxy(cv, e); let best = null, bd = 60; sp.forEach(s => { const tx = 210 + Math.sin(s.a) * 120, ty = 175 - Math.cos(s.a) * 120; const d = Math.hypot(p.x - tx, p.y - ty); if (d < bd) { bd = d; best = s; } }); if (best) { best.h = 1; best.drop = 0.1 + Math.random() * 0.15 + t * 0.006; SFX.click(); } };
    cv.addEventListener('pointerdown', hit);
    let raf; const draw = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; if (run) t += dt;
      x.fillStyle = '#c9e3ea'; x.fillRect(0, 0, 420, 380); x.strokeStyle = '#8a6440'; x.lineWidth = 14; x.strokeRect(7, 7, 406, 366);
      for (const s of sp) { if (run) s.h = Math.max(0, s.h - s.drop * dt); const L = 20 + 55 * s.h; const bx = 210 + Math.sin(s.a) * 70, by = 175 - Math.cos(s.a) * 70, tx = 210 + Math.sin(s.a) * (70 + L), ty = 175 - Math.cos(s.a) * (70 + L) + (1 - s.h) * 40;
        x.fillStyle = s.h > 0.5 ? '#3a2414' : '#6b4a2b'; x.beginPath(); x.moveTo(bx - Math.cos(s.a) * 14, by - Math.sin(s.a) * 14); x.lineTo(tx, ty); x.lineTo(bx + Math.cos(s.a) * 14, by + Math.sin(s.a) * 14); x.fill();
        if (s.h > 0.7) { x.fillStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.arc(tx, ty + 6, 3, 0, 7); x.fill(); } }
      if (im.complete && im.naturalWidth) x.drawImage(im, 110, 95, 200, 200); else { x.fillStyle = '#e2b08a'; x.beginPath(); x.arc(210, 200, 90, 0, 7); x.fill(); }
      const upN = sp.filter(s => s.h > 0.45).length; if (run) { up += upN / N * dt; samples += dt; }
      x.fillStyle = '#111'; x.font = 'bold 20px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(`למעלה: ${upN}/${N} · נשאר ${Math.max(0, 25 - t).toFixed(0)} שנ׳`, 210, 360); x.direction = 'ltr';
      if (run && t >= 25) { run = false; const pct = Math.round(up / samples * 100); const ok = pct >= 70; if (ok) G.trophy('spikes', 'אומן הג׳ל'); G.money(Math.round(pct / 20)); endScreen(box, done, `${pct}% ספייקים למעלה`, ok ? 'שגיא: "ספייקים זה לא תספורת. זה אופי." +₪' + Math.round(pct / 20) : 'שגיא: "הלכו הספייקים… איזה חום." +₪' + Math.round(pct / 20), ok); }
      raf = requestAnimationFrame(draw);
    };
    onClean(() => { run = false; cancelAnimationFrame(raf); }); draw();
  },
  // ---------- Rico's back parking: "the firing line" - who reaches highest on the concrete wall ----------
  pee(box, done, onClean) {
    head(box, 'קו היורים', 'עומדים על הקו הצהוב מול קיר הבטון. מד הלחץ עולה ויורד – לוחצים "אש!" כשהוא למעלה. 3 ניסיונות לעבור את הסימן של ריקו.');
    const cv = el('canvas'); fitCanvas(cv, 520, 320); box.appendChild(cv); const x = cv.getContext('2d');
    const b = el('button', 'btn green', '💦 אש!'); box.appendChild(b);
    const MARKS = [['ריקו', 1.62, '#7fc8ff'], ['אטיאס', 1.38, '#ffb347'], ['קידר', 1.15, '#b18cff']];
    const WALLX = 430, GY = 270, PX = 150, M2PX = 95;   // metres to pixels on the wall
    let ph = Math.random() * 6, tries = 0, best = 0, run = true, last = performance.now(), msg = 'לעמוד על הקו!', shot = null, sp = 2.6;
    const fire = () => { if (!run || shot) return; const pw = (Math.sin(ph) + 1) / 2; tries++;
      const h = pw < 0.32 ? -1 : 0.25 + Math.pow((pw - 0.32) / 0.68, 1.25) * 1.6;   // too weak: does not reach the wall
      shot = { t: 0, pw, h }; SFX.click && SFX.click(); };
    const land = () => { const h = shot.h; if (h < 0) { msg = 'לא הגיע לקיר… 😅'; SFX.fail(); } else { if (h > best) best = h; msg = h > MARKS[0][1] ? 'שיא חדש על הקיר!' : h > MARKS[1][1] ? 'עברת את אטיאס!' : h > MARKS[2][1] ? 'עברת את קידר' : 'נמוך…'; h > MARKS[2][1] ? SFX.coin() : SFX.fail(); }
      sp += 0.5; setTimeout(() => { shot = null; if (best > MARKS[0][1]) { run = false; G.say('rico_pee'); G.trophy('pee', 'מלך קו היורים'); G.money(4); endScreen(box, done, `${best.toFixed(2)} מ׳ על הקיר!`, 'ריקו: "אחי, שברת לי את השיא." +₪4', true); }
        else if (tries >= 3) { run = false; endScreen(box, done, best > 0 ? `${best.toFixed(2)} מ׳` : 'אפילו לא הגיע', 'ריקו עדיין מחזיק בשיא של 1.62 מ׳. בפעם הבאה.', false, 'עוד סיבוב'); } }, 1100); };
    b.onpointerdown = e => { e.preventDefault(); fire(); }; const kd = e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); fire(); } }; addEventListener('keydown', kd); onClean(() => removeEventListener('keydown', kd));
    const im = new Image(); im.src = 'heads/' + ((G.save && G.save.char) || 'rico') + '.webp';
    let raf; const draw = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; if (run && !shot) ph += dt * sp;
      const pw = shot ? shot.pw : (Math.sin(ph) + 1) / 2;
      x.fillStyle = '#20232a'; x.fillRect(0, 0, 520, 320); x.fillStyle = '#5c5a56'; x.fillRect(0, GY, 520, 50);
      x.fillStyle = '#9c978d'; x.fillRect(WALLX, 30, 70, GY - 30); x.fillStyle = '#8a857b'; for (let k = 0; k < 6; k++) x.fillRect(WALLX, 30 + k * 40, 70, 2);
      x.fillStyle = '#ffd23f'; x.fillRect(PX - 18, GY, 36, 5);
      x.font = 'bold 13px Rubik'; x.textAlign = 'right'; x.direction = 'rtl';
      for (const [n, h, c] of MARKS) { const y = GY - h * M2PX; x.fillStyle = c; x.fillRect(WALLX, y - 2, 70, 4); x.fillText(n, WALLX - 4, y + 4); }
      if (best > 0) { const y = GY - best * M2PX; x.fillStyle = '#39d353'; x.fillRect(WALLX, y - 2, 70, 4); x.fillText('אתה', WALLX - 4, y + 4); }
      // the player, side on, facing the wall
      x.fillStyle = '#3a4a6a'; x.fillRect(PX - 10, GY - 62, 20, 62); x.fillStyle = '#c1121f'; x.fillRect(PX - 15, GY - 118, 30, 58);
      if (im.complete && im.naturalWidth) x.drawImage(im, PX - 26, GY - 168, 52, 52); else { x.fillStyle = '#e0b088'; x.beginPath(); x.arc(PX, GY - 140, 22, 0, 7); x.fill(); }
      if (shot) { shot.t += dt; const T = Math.min(1, shot.t / 0.7), x0 = PX + 12, y0 = GY - 66, tx = shot.h < 0 ? x0 + (WALLX - x0) * (0.35 + shot.pw) : WALLX, ty = shot.h < 0 ? GY : GY - shot.h * M2PX;
        const cx = (x0 + tx) / 2, cy = Math.min(y0, ty) - 40 - shot.pw * 60; x.fillStyle = '#f5e27a';
        for (let k = 0; k <= 24 * T; k++) { const u = k / 24, ix = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * cx + u * u * tx, iy = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * cy + u * u * ty; x.beginPath(); x.arc(ix, iy, 2.6, 0, 7); x.fill(); }
        if (T >= 1 && !shot.l) { shot.l = 1; land(); } }
      // pressure gauge
      x.fillStyle = '#333'; x.fillRect(20, 60, 22, 200); x.fillStyle = '#39d353'; x.fillRect(20, 60, 22, 200 * 0.16); x.fillStyle = '#fff'; x.fillRect(16, 60 + (1 - pw) * 200 - 2, 30, 4);
      x.fillStyle = '#fff'; x.font = 'bold 20px Rubik'; x.textAlign = 'center'; x.fillText(`ניסיון ${Math.min(tries + (shot ? 0 : 1), 3)}/3 · ${msg}`, 260, 26); x.direction = 'ltr';
      raf = requestAnimationFrame(draw);
    };
    onClean(() => { run = false; cancelAnimationFrame(raf); }); draw();
  },
  // ---------- Arie's squats: press when the bar is at the very bottom, 10 good reps ----------
  squat(box, done, onClean) {
    head(box, 'סט סקוואט עם אריה', 'הפס יורד ועולה. לוחצים "עלה!" כשהוא בתחתית (בירוק). 10 חזרות טובות לפני שנגמר הכוח.');
    const cv = el('canvas'); fitCanvas(cv, 520, 320); box.appendChild(cv); const x = cv.getContext('2d');
    const b = el('button', 'btn green', '💪 עלה!'); box.appendChild(b);
    let ph = 0, reps = 0, miss = 0, run = true, last = performance.now(), msg = 'יום רגליים!', sq = 0;
    const go = () => { if (!run) return; const depth = (Math.sin(ph) + 1) / 2; if (depth > 0.86) { reps++; sq = 1; SFX.coin(); msg = ['יפה!', 'עמוק!', 'עוד אחת!', 'תרגיש את הרגליים!'][reps % 4]; if (reps >= 10) { run = false; G.trophy('squat', 'יום רגליים'); G.money(5); endScreen(box, done, '10 חזרות!', 'אריה: "הליכה זה אימון. סקוואט זה חיים." +₪5', true); } }
      else { miss++; SFX.fail(); msg = 'לא מספיק עמוק'; if (miss >= 4) { run = false; G.money(reps >> 1); endScreen(box, done, `${reps} חזרות`, 'אריה: "מחר שוב. אין דילוג על רגליים." +₪' + (reps >> 1), false); } } };
    b.onpointerdown = e => { e.preventDefault(); go(); }; const kd = e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); go(); } }; addEventListener('keydown', kd); onClean(() => removeEventListener('keydown', kd));
    const im = new Image(); im.src = 'heads/' + ((G.save && G.save.char) || 'pesach') + '.webp';
    let raf; const draw = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; if (run) ph += dt * (2.4 + reps * 0.18); sq = Math.max(0, sq - dt * 2);
      const depth = (Math.sin(ph) + 1) / 2;
      x.fillStyle = '#1a1a1e'; x.fillRect(0, 0, 520, 320); x.fillStyle = '#2b2e35'; x.fillRect(0, 260, 520, 60);
      const hy = 120 + depth * 70; x.strokeStyle = '#b8bcc0'; x.lineWidth = 8; x.beginPath(); x.moveTo(140, hy); x.lineTo(380, hy); x.stroke(); for (const s of [-1, 1]) { x.fillStyle = '#2a2c30'; x.fillRect(260 + s * 105 - 10, hy - 40, 20, 80); x.fillRect(260 + s * 120 - 8, hy - 32, 16, 64); }
      x.fillStyle = '#c1121f'; x.fillRect(240, hy + 4, 40, 70 - depth * 20); x.fillStyle = '#44464c'; const kx = depth * 26; x.fillRect(236 - kx, hy + 70 - depth * 20, 18, 260 - (hy + 70 - depth * 20)); x.fillRect(266 + kx, hy + 70 - depth * 20, 18, 260 - (hy + 70 - depth * 20));
      if (im.complete && im.naturalWidth) x.drawImage(im, 228, hy - 60, 64, 64);
      x.fillStyle = '#333'; x.fillRect(470, 60, 24, 200); x.fillStyle = '#39d353'; x.fillRect(470, 60 + 200 * 0.86, 24, 200 * 0.14); x.fillStyle = '#fff'; x.fillRect(466, 60 + depth * 200 - 2, 32, 4);
      x.fillStyle = '#fff'; x.font = 'bold 22px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(`${reps}/10 · ${msg}`, 220, 40); x.direction = 'ltr'; x.fillStyle = '#ff6b6b'; x.fillText('✗'.repeat(miss), 60, 40);
      raf = requestAnimationFrame(draw);
    };
    onClean(() => { run = false; cancelAnimationFrame(raf); }); draw();
  },
  // ---------- Shimesh's room: catch the moment on Hi8 ----------
  camera(box, done, onClean) {
    head(box, 'הרגע של שימש', 'החבר׳ה עוברים מול המצלמה. מצלמים כשמישהו בדיוק באמצע הריבוע. 6 תמונות טובות מתוך 10.');
    const cv = el('canvas'); fitCanvas(cv, 600, 380); box.appendChild(cv); const x = cv.getContext('2d');
    const btn = el('button', 'btn', '● צלם'); box.appendChild(btn);
    const NAMES = ['ברק', 'קוגומלו', 'גילי', 'ריקו', 'שלומפי', 'אטיאס', 'עידן', 'סאפו', 'שגיא', 'קידר'];
    let shots = 0, good = 0, t = 0, last = performance.now(), flash = 0, msg = '', ended = false;
    const mk = i => ({ name: NAMES[i % NAMES.length], x: i % 2 ? 680 : -80, dir: i % 2 ? -1 : 1, v: 150 + i * 22, col: ['#ff7a59', '#ffb000', '#ffd23f', '#9fc3d9', '#ff9ff3'][i % 5] });
    let who = mk(0), idx = 0;
    const shoot = () => {
      if (ended) return; shots++; flash = 1; SFX.click && SFX.click();
      const d = Math.abs(who.x - 300); if (d < 26) { good++; msg = d < 10 ? 'פריים מושלם!' : 'יצא טוב'; SFX.coin(); } else { msg = d < 70 ? 'כמעט… מטושטש' : 'צילמת קיר'; SFX.fail(); }
      idx++; who = mk(idx);
      if (shots >= 10) { ended = true; const ok = good >= 6; if (ok) G.trophy('h_shimesh', 'צלם הזולה'); G.money(good * 2); setTimeout(() => endScreen(box, done, good + '/10 תמונות טובות', ok ? 'שימש: "את זה אני שומר לחתונה." +₪' + good * 2 : 'שימש: "שוב? טוב, עוד טייק." +₪' + good * 2, ok), 500); }
    };
    btn.onpointerdown = e => { e.preventDefault(); shoot(); }; const kd = e => { if (e.code === 'Space' || e.code === 'Enter') shoot(); }; addEventListener('keydown', kd); onClean(() => removeEventListener('keydown', kd));
    let raf; const draw = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      if (!ended) { who.x += who.dir * who.v * dt; if (who.x < -100 || who.x > 700) { msg = 'פספסת את ' + who.name; shots++; idx++; who = mk(idx); if (shots >= 10) { shots--; shoot(); } } }
      x.fillStyle = '#2b3a2a'; x.fillRect(0, 0, 600, 380); x.fillStyle = '#3d5236'; x.fillRect(0, 250, 600, 130);
      // the friend walking past
      x.fillStyle = who.col; x.fillRect(who.x - 22, 150, 44, 100); x.fillStyle = '#e0b48a'; x.beginPath(); x.arc(who.x, 130, 22, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.font = 'bold 18px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(who.name, who.x, 96); x.direction = 'ltr';
      // viewfinder
      x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 3; x.strokeRect(274, 100, 52, 170); x.strokeRect(20, 20, 560, 340);
      x.fillStyle = '#ff2d2d'; if (Math.floor(t * 2) % 2) { x.beginPath(); x.arc(44, 44, 9, 0, 7); x.fill(); } x.fillStyle = '#fff'; x.font = 'bold 20px Rubik'; x.textAlign = 'left'; x.fillText('REC', 60, 51); x.textAlign = 'right'; x.fillText(good + '/' + shots, 570, 51);
      x.textAlign = 'center'; x.fillStyle = '#ffd23f'; x.direction = 'rtl'; x.fillText(msg, 300, 330); x.direction = 'ltr';
      if (flash > 0) { x.fillStyle = `rgba(255,255,255,${flash})`; x.fillRect(0, 0, 600, 380); flash -= dt * 4; }
      raf = requestAnimationFrame(draw);
    }; draw(); onClean(() => cancelAnimationFrame(raf));
  },

  // ---------- Gili's room: making change, fast ----------
  change(box, done, onClean) {
    head(box, 'העודף של גילי', 'מישהו משלם בפיצוצייה. כמה עודף מגיע לו? 8 שאלות, 10 שניות לכל אחת.');
    const area = el('div'); area.style.cssText = 'display:grid;gap:10px;justify-items:center;width:min(560px,94vw)'; box.appendChild(area);
    const ITEMS = [['תבנית ביצים', 10], ['במבה', 3], ['קולה גדולה', 7], ['גרעינים', 5], ['פיתה', 2], ['שוקו', 4], ['ארטיק', 6], ['סיגריות לאבא', 14]];
    let i = 0, score = 0, timer = null;
    const show = () => {
      area.innerHTML = '';
      if (i >= 8) { const ok = score >= 7; if (ok) G.trophy('h_gili', 'המחשבון של פ״ת'); G.money(score * 2); endScreen(box, done, score + '/8', ok ? 'גילי: "ככה סופרים עודף." +₪' + score * 2 : 'גילי: "אפשר גם עם מחשבון…" +₪' + score * 2, score >= 5); return; }
      const n = 1 + Math.floor(Math.random() * 3), pick = []; let sum = 0; for (let k = 0; k < n; k++) { const it = ITEMS[Math.floor(Math.random() * ITEMS.length)]; const q = 1 + Math.floor(Math.random() * 2); pick.push(q + ' × ' + it[0] + ' (₪' + it[1] + ')'); sum += q * it[1]; }
      const paid = [20, 50, 50, 100][Math.floor(Math.random() * 4)]; const pay = paid < sum ? paid * 2 > sum ? paid * 2 : 100 : paid; const ans = pay - sum;
      area.appendChild(el('div', 'info', 'שאלה ' + (i + 1) + '/8 · ' + score + ' נכונות'));
      const q = el('div', '', pick.join(' + ') + ' · שילם ₪' + pay); q.style.cssText = 'font-size:21px;font-weight:700;text-align:center;direction:rtl'; area.appendChild(q);
      const opts = new Set([ans]); while (opts.size < 4) { const o = ans + (Math.floor(Math.random() * 9) - 4) * (Math.random() < 0.5 ? 1 : 2); if (o >= 0) opts.add(o); }
      let answered = false;
      const pickA = (v, b) => { if (answered) return; answered = true; clearTimeout(timer); const right = v === ans; if (right) { score++; SFX.coin(); } else SFX.fail(); [...area.querySelectorAll('.opt')].forEach(x => { if (+x.dataset.v === ans) x.classList.add('ok'); }); if (b && !right) b.classList.add('bad'); setTimeout(() => { i++; show(); }, 900); };
      for (const v of [...opts].sort(() => Math.random() - 0.5)) { const b = el('button', 'opt', '₪' + v); b.dataset.v = v; b.onclick = () => pickA(v, b); area.appendChild(b); }
      timer = setTimeout(() => pickA(-1, null), 10000);
    };
    show(); onClean(() => clearTimeout(timer)); G.say('gili_math');
  },

  // ---------- Shlompi's room: breathing with the circle ----------
  breathe(box, done, onClean) {
    head(box, 'נשימות עם שלומפי', 'לוחצים ומחזיקים כשהעיגול גדל (שאיפה), עוזבים כשהוא קטן (נשיפה). 6 נשימות.');
    const cv = el('canvas'); fitCanvas(cv, 480, 400); box.appendChild(cv); const x = cv.getContext('2d');
    let down = false, t = 0, last = performance.now(), sync = 0, frames = 0, ended = false; const LEN = 6 * 6.0;
    const set = v => e => { e.preventDefault(); down = v; };
    cv.addEventListener('pointerdown', set(true)); cv.addEventListener('pointerup', set(false)); cv.addEventListener('pointercancel', set(false)); cv.addEventListener('pointerleave', set(false));
    const kd = e => { if (e.code === 'Space') { e.preventDefault(); down = e.type === 'keydown'; } }; addEventListener('keydown', kd); addEventListener('keyup', kd); onClean(() => { removeEventListener('keydown', kd); removeEventListener('keyup', kd); });
    let raf; const draw = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; if (!ended) t += dt;
      const ph = (t % 6) / 6, inhale = ph < 0.5, r = 60 + 90 * (inhale ? ph * 2 : 2 - ph * 2);
      if (!ended && t > 0.8) { frames++; if (down === inhale) sync++; }
      const g = x.createRadialGradient(240, 200, 10, 240, 200, 240); g.addColorStop(0, '#5a3d7a'); g.addColorStop(1, '#1d1630'); x.fillStyle = g; x.fillRect(0, 0, 480, 400);
      x.fillStyle = down === inhale ? 'rgba(160,255,200,.55)' : 'rgba(255,160,200,.45)'; x.beginPath(); x.arc(240, 200, r, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.font = 'bold 26px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(inhale ? 'שאיפה… (להחזיק)' : 'נשיפה… (לעזוב)', 240, 210);
      x.font = 'bold 18px Rubik'; x.fillText('בסינכרון: ' + Math.round(100 * sync / Math.max(1, frames)) + '%', 240, 380); x.direction = 'ltr';
      if (t >= LEN && !ended) { ended = true; const pct = Math.round(100 * sync / Math.max(1, frames)), ok = pct >= 75; if (ok) G.trophy('h_shlompi', 'קארמה נקייה'); G.money(Math.floor(pct / 10)); endScreen(box, done, pct + '% סינכרון', ok ? 'שלומפי: "הקארמה שלך נקייה, אחי." +₪' + Math.floor(pct / 10) : 'שלומפי: "תנשום… זה בסדר." +₪' + Math.floor(pct / 10), ok); }
      raf = requestAnimationFrame(draw);
    }; draw(); onClean(() => cancelAnimationFrame(raf)); G.say('shlompi_breathe');
  },

  // ---------- Rico's room: matching the burned CDs ----------
  cds(box, done, onClean) {
    head(box, 'הדיסקים הצרובים של ריקו', 'מוצאים זוגות של אותו דיסק. כמה שפחות ניסיונות.');
    const ALB = ['הגבעתרון', 'משינה', 'תיסלם', 'אתניקס', 'כוורת', 'מוניקה סקס', 'שלום חנוך', 'טיפקס'];
    const cards = [...ALB, ...ALB].map((a, k) => ({ a, k })).sort(() => Math.random() - 0.5);
    const grid = el('div'); grid.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:8px;direction:rtl;width:min(460px,92vw)'; box.appendChild(grid);
    const info = el('div', 'info', 'ניסיונות: 0'); box.appendChild(info);
    let open = [], tries = 0, found = 0, lock = false;
    const CD = '◎'; const btns = cards.map(c => { const b = el('button', 'opt', CD); b.style.cssText = 'width:100%;min-width:0;min-height:min(64px,11vh);font-size:15px;padding:4px;margin:0'; b.onclick = () => flip(c, b); grid.appendChild(b); return b; });
    const flip = (c, b) => {
      if (lock || c.done || open.some(o => o.c === c)) return; b.textContent = c.a; b.style.background = '#3a6ea5'; open.push({ c, b }); SFX.click && SFX.click();
      if (open.length === 2) { tries++; info.textContent = 'ניסיונות: ' + tries; lock = true; const [p, q] = open;
        if (p.c.a === q.c.a) { p.c.done = q.c.done = true; p.b.classList.add('ok'); q.b.classList.add('ok'); SFX.coin(); open = []; lock = false; found++;
          if (found === ALB.length) { const ok = tries <= 14; if (ok) G.trophy('h_rico', 'הצורב של פתח תקווה'); G.money(Math.max(4, 24 - tries)); setTimeout(() => endScreen(box, done, tries + ' ניסיונות', ok ? 'ריקו (בלחישה): "תשמור את זה בינינו." +₪' + Math.max(4, 24 - tries) : 'ריקו: "יש לי עוד 300 בבית." +₪' + Math.max(4, 24 - tries), ok), 500); } }
        else setTimeout(() => { p.b.textContent = q.b.textContent = CD; p.b.style.background = q.b.style.background = ''; open = []; lock = false; }, 800); }
    };
    G.say('rico_disk');
  },

  // ---------- Idan's room: higher or lower ----------
  odds(box, done, onClean) {
    head(box, 'הסטטיסטיקה של עידן', 'הקלף הבא יהיה גבוה או נמוך יותר? 8 ניחושים נכונים ברצף וגביע.');
    const area = el('div'); area.style.cssText = 'display:grid;gap:12px;justify-items:center'; box.appendChild(area);
    const card = el('div'); card.style.cssText = 'width:120px;height:170px;border-radius:14px;background:#f7f4ec;color:#c1121f;display:grid;place-items:center;font:900 64px Rubik;box-shadow:0 10px 24px rgba(0,0,0,.4)'; area.appendChild(card);
    const info = el('div', 'info', ''); area.appendChild(info);
    const row = el('div', 'row'); const hi = el('button', 'btn', '⬆ גבוה'), lo = el('button', 'btn alt', '⬇ נמוך'); row.append(hi, lo); area.appendChild(row);
    const R = () => 1 + Math.floor(Math.random() * 13), face = v => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' })[v] || String(v);
    let cur = R(), streak = 0, best = 0, lives = 3;
    const upd = () => { card.textContent = face(cur); const p = Math.round(100 * (13 - cur) / 12); info.textContent = 'ברצף: ' + streak + ' · שיא: ' + best + ' · חיים: ' + '❤'.repeat(lives) + ' · עידן: ' + p + '% שגבוה'; };
    const guess = up => { let nx = R(); while (nx === cur) nx = R(); const right = up ? nx > cur : nx < cur; cur = nx; if (right) { streak++; best = Math.max(best, streak); SFX.coin(); } else { streak = 0; lives--; SFX.fail(); }
      if (best >= 8 || lives <= 0) { hi.disabled = lo.disabled = true; const ok = best >= 8; if (ok) G.trophy('h_idan', 'סטטיסטיקאי'); G.money(best * 2); setTimeout(() => endScreen(box, done, 'שיא: ' + best + ' ברצף', ok ? 'עידן: "סטטיסטית, זה היה ברור." +₪' + best * 2 : 'עידן: "הסיכוי היה לטובתך…" +₪' + best * 2, ok), 400); }
      upd(); };
    hi.onclick = () => guess(true); lo.onclick = () => guess(false); upd(); G.say('idan_odds');
  },

  // ---------- Atias's kitchen: catch the cornflakes ----------
  cereal(box, done, onClean) {
    head(box, 'הקורנפלקס של אטיאס', 'מזיזים את הקערה ותופסים קורנפלקס. לא לתפוס את הכפיות! 30 שניות.');
    const cv = el('canvas'); fitCanvas(cv, 480, 480); box.appendChild(cv); const x = cv.getContext('2d');
    let bx = 240, score = 0, t = 0, last = performance.now(), ended = false, spawn = 0; const items = [];
    const mv = e => { const p = cxy(cv, e); bx = Math.max(40, Math.min(440, p.x)); };
    cv.addEventListener('pointermove', mv); cv.addEventListener('pointerdown', mv);
    const keys = {}; const kd = e => { keys[e.code] = e.type === 'keydown'; }; addEventListener('keydown', kd); addEventListener('keyup', kd); onClean(() => { removeEventListener('keydown', kd); removeEventListener('keyup', kd); });
    let raf; const draw = () => {
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!ended) { t += dt; spawn -= dt; if (spawn < 0) { spawn = 0.32 - Math.min(0.15, t * 0.004); items.push({ x: 30 + Math.random() * 420, y: -10, v: 150 + Math.random() * 120 + t * 4, bad: Math.random() < 0.16 }); }
        if (keys.ArrowLeft || keys.KeyA) bx = Math.max(40, bx - 360 * dt); if (keys.ArrowRight || keys.KeyD) bx = Math.min(440, bx + 360 * dt);
        for (const it of items) { it.y += it.v * dt; if (!it.gone && it.y > 410 && it.y < 440 && Math.abs(it.x - bx) < 46) { it.gone = true; if (it.bad) { score = Math.max(0, score - 5); SFX.fail(); } else { score++; SFX.coin && Math.random() < 0.3 && SFX.coin(); } } } }
      x.fillStyle = '#f2e3cf'; x.fillRect(0, 0, 480, 480); x.fillStyle = '#c9a06a'; x.fillRect(0, 440, 480, 40);
      for (const it of items) { if (it.gone || it.y > 490) continue; if (it.bad) { x.fillStyle = '#9aa3ad'; x.fillRect(it.x - 3, it.y - 16, 6, 26); x.beginPath(); x.ellipse(it.x, it.y - 18, 8, 6, 0, 0, 7); x.fill(); } else { x.fillStyle = '#e8a93a'; x.beginPath(); x.ellipse(it.x, it.y, 9, 6, it.x, 0, 7); x.fill(); } }
      x.fillStyle = '#3a6ea5'; x.beginPath(); x.ellipse(bx, 425, 48, 20, 0, 0, Math.PI); x.fill(); x.fillStyle = '#fff'; x.fillRect(bx - 48, 420, 96, 6);
      x.fillStyle = '#2b2118'; x.font = 'bold 22px Rubik'; x.textAlign = 'left'; x.fillText('🥣 ' + score, 14, 34); x.textAlign = 'right'; x.fillText(Math.max(0, 30 - t).toFixed(0) + 's', 466, 34);
      if (t >= 30 && !ended) { ended = true; const ok = score >= 40; if (ok) G.trophy('h_atias', 'קערה מלאה'); G.money(Math.floor(score / 4)); endScreen(box, done, score + ' פתיתים', ok ? 'אטיאס: "זה לא אני, זה הקורנפלקס." +₪' + Math.floor(score / 4) : 'אטיאס: "עוד קערה?" +₪' + Math.floor(score / 4), ok); }
      raf = requestAnimationFrame(draw);
    }; draw(); onClean(() => cancelAnimationFrame(raf)); G.say('atias_food');
  },
};
