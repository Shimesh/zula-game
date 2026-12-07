// Party modes: the neighborhood race (solo or online) and the online egg war.
import { SFX } from './audio.js';
import { CAST } from './data.js';
import { R, remapYaw } from './world.js';
import { route } from './city.js';

let G = null, Net = null;
const $ = id => document.getElementById(id);
// a loop through the real streets: Salant → Ahad HaAm → Kitroni → Bialik → Chafetz Chaim → Balfour → back to Salant
const START = { ...R(-8, 3), yaw: remapYaw(-8, 3, Math.PI / 2) };
const COURSE = (() => {
  const W = [[START.x, START.z], [18, -275], [95, -27], [-101, 28], [-131, -78], [-35, -107], [START.x, START.z]]; let pts = [];
  for (let i = 0; i < W.length - 1; i++) { const r = route(W[i][0], W[i][1], W[i + 1][0], W[i + 1][1]); pts.push(...(i ? r.slice(1) : r)); }
  const out = []; let acc = 0; for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc > 70) { out.push(pts[i]); acc = 0; } }
  out.push([START.x, START.z]); return out;
})();
let race = null, war = null;

export const Party = {
  init(g, net) {
    G = g; Net = net;
    G.on('net', d => {
      if (d.t === 'p_race') startRace(d.delay, true);
      if (d.t === 'p_raceDone' && race) { race.results.push({ name: d.nick || CAST[d.ch]?.name || 'חבר', time: d.time }); showRaceTable(); }
      if (d.t === 'p_war') startWar(d.dur, true);
      if (d.t === 'p_warScore' && war) { war.board[d.from] = { name: d.nick || CAST[d.ch]?.name || 'חבר', s: d.s }; }
    });
    G.on('egg-hit', e => { if (war && e.kind === 'player') { war.score += 1; sendScore(); } });
    G.on('hit-me', () => { if (war) { war.score -= 1; sendScore(); } });
  },
  get busy() { return !!(race || war); }, get state() { return { race: race && { t: race.t, i: race.i, done: race.done }, war: war && { t: war.t, s: war.score } }; },
  race() { if (blocked()) return; const delay = 6000; if (Net.code) Net.send({ t: 'p_race', delay }); startRace(delay, false); },
  war() { if (blocked()) return; if (!Net.code) { G.Missions.start('m5'); return; } const dur = 150; Net.send({ t: 'p_war', dur }); startWar(dur, false); },
  update(dt) { if (race) stepRace(dt); if (war) stepWar(dt); },
};
function blocked() { if (race || war) { G.toast('כבר יש משחק פתוח'); return true; } if (G.Missions.running) { G.toast('קודם לסיים או לבטל את המשימה (בטלפון)'); return true; } return false; }
const myName = () => (G.save.nick || CAST[G.me.char]?.name || 'אני');

// ---------------- race ----------------
function ring(x, z, yaw, col) {
  const T = G.THREE; const g = new T.Group();
  const m = new T.Mesh(new T.TorusGeometry(4.2, 0.28, 10, 36), new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6 }));
  m.position.y = 4; g.add(m); g.position.set(x, 0, z); g.rotation.y = yaw; G.scene.add(g); return g;
}
function startRace(delay, remote) {
  if (race) return;
  if (G.Missions.running) { G.toast('מרוץ התחיל אצל החבר׳ה – בטל משימה כדי להצטרף'); return; }
  const n = Net.remotes ? [...Net.remotes.keys()].length : 0;
  const slot = remote ? 1 + Math.floor(Math.random() * 5) : 0; // spread the cars on the grid
  const car = G.giveCar('subaru', START.x - (slot % 3) * 6, START.z + (slot % 2 ? 3.2 : 0), START.yaw);
  race = { car, i: 0, t: -delay / 1000, rings: [], results: [], done: false, cd: 3 };
  COURSE.forEach(([x, z], i) => { const nx = COURSE[(i + 1) % COURSE.length], px = i ? COURSE[i - 1] : [START.x, START.z]; const yaw = Math.atan2(nx[0] - px[0], nx[1] - px[1]); race.rings.push(ring(x, z, yaw, i === COURSE.length - 1 ? '#63d16b' : '#ffd23f')); });
  G.big('🏁 מרוץ השכונה', (n ? 'נגד החבר׳ה · ' : '') + 'סיבוב במרכז השקט: סלנט, קיטרוני, ביאליק, חפץ חיים, בלפור', 2200);
  G.setObjective('מתכוננים…', 'עוברים בכל הטבעות לפי הסדר');
  G.Missions.freezeTime = false;
}
function stepRace(dt) {
  const r = race; r.t += dt;
  r.rings.forEach((g, i) => { g.visible = i >= r.i && i < r.i + 3; g.children[0].scale.setScalar(i === r.i ? 1 + Math.sin(performance.now() / 150) * 0.05 : 0.8); });
  if (r.t < 0) { G.me.car && (G.me.car.speed = 0); const c = Math.ceil(-r.t); if (c !== r.cd && c <= 3) { r.cd = c; G.big(String(c), '', 700); SFX.click(); } return; }
  if (!r.go) { r.go = true; G.big('סע!', '', 900); SFX.ok(); }
  if (r.done) return;
  const [x, z] = COURSE[r.i]; const p = G.player(); G.setWaypoint({ x, z });
  if (Math.hypot(p.x - x, p.z - z) < 6.5) { r.i++; SFX.coin(); if (r.i >= COURSE.length) return finishRace(); }
  G.setObjective('🏁 ' + fmt(r.t) + ' · טבעת ' + (r.i + 1) + '/' + COURSE.length, best() ? 'השיא שלך: ' + fmt(best()) : 'עוברים בטבעות הצהובות');
}
const fmt = t => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');
const best = () => G.save.bestRace || 0;
function finishRace() {
  const r = race; r.done = true; const t = r.t; G.setWaypoint(null);
  const rec = !best() || t < best(); if (rec) { G.save.bestRace = t; G.persist(); }
  r.results.push({ name: myName(), time: t, me: true });
  if (Net.code) Net.send({ t: 'p_raceDone', time: t, nick: G.save.nick, ch: G.me.char });
  G.big(rec ? 'שיא חדש! ' + fmt(t) : 'סיימת: ' + fmt(t), Net.code ? 'מחכים לחבר׳ה…' : '', 3000); SFX.ok();
  G.money(t < 45 ? 40 : t < 60 ? 25 : 10); if (t < 50) G.trophy('race', 'מלך הכביש של פ״ת');
  showRaceTable();
  setTimeout(endRace, Net.code ? 20000 : 4000);
}
function showRaceTable() {
  if (!race || !race.done) return;
  const list = race.results.slice().sort((a, b) => a.time - b.time);
  G.setObjective('🏁 תוצאות: ' + list.map((x, i) => (i + 1) + '. ' + x.name + ' ' + fmt(x.time)).join(' · '), '');
}
function endRace() { if (!race) return; race.rings.forEach(g => G.scene.remove(g)); const c = race.car; race = null; G.setObjective(''); G.setWaypoint(null); setTimeout(() => G.removeCar(c), 100); }

// ---------------- online egg war ----------------
function startWar(dur, remote) {
  if (war) return;
  war = { t: dur, score: 0, board: {}, sendT: 0 };
  if (G.me.car) G.exitCar(true);
  if (G.me.eggs < 30) { G.me.eggs = 30; $('eggN').textContent = 30; }
  G.big('🥚 מלחמת ביצים!', 'פגיעה בחבר = +1 · חטפת = −1', 2600); SFX.nokia();
  sendScore();
}
function sendScore() { if (war && Net.code) Net.send({ t: 'p_warScore', s: war.score, nick: G.save.nick, ch: G.me.char }); }
function stepWar(dt) {
  war.t -= dt;
  const rows = [{ name: myName(), s: war.score, me: true }, ...Object.values(war.board)].sort((a, b) => b.s - a.s);
  const m = Math.max(0, war.t); G.setObjective('🥚 ' + Math.floor(m / 60) + ':' + String(Math.floor(m % 60)).padStart(2, '0') + ' · ' + rows.map(r => (r.me ? '⭐' : '') + r.name + ' ' + r.s).join(' · '), 'תבנית ביצים בפיצוצייה אם נגמר');
  if (war.t <= 0) {
    const win = rows[0]; const iWon = win.me;
    G.big(iWon ? 'ניצחת! 🏆' : 'ניצח: ' + win.name, rows.map((r, i) => (i + 1) + '. ' + r.name + ' (' + r.s + ')').join('  '), 4200);
    if (iWon) { SFX.ok(); G.money(50); G.trophy('war', 'מלך מלחמת הביצים אונליין'); } else SFX.fail();
    war = null; setTimeout(() => G.setObjective(''), 4300);
  }
}
