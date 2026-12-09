// Online: rooms of up to 16 over PeerJS (host relays), proximity voice chat + walkie-talkie, eggs and emotes, one shared clock.
import { CAST } from './data.js';
import { A, initAudio, SFX } from './audio.js';
import { makeCarMesh, seatPos } from './cars.js';

let G = null;
const $ = id => document.getElementById(id);
const LIB = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const PREFIX = 'zulagame-v1-';
const MAX = 16;
export const NET_MAX = MAX;
// the list of open rooms: one of the hosts also keeps a tiny "lobby" (a well-known id) where every open room checks in
// every few seconds; the online screen asks the lobby for the list. When the lobby's host leaves, another host takes over.
const LOBBY = PREFIX + 'lobby';
const Lobby = { peer: null, rooms: new Map(), conn: null, regT: 0, mine: false };
// STUN finds each player's public address; TURN relays when two phones can't reach each other directly (mobile
// networks, strict routers) - without it some friends get "no answer from the room"
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] },
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }] };

export const Net = {
  remotes: new Map(), code: null, peer: null, host: false, conns: new Map(), mic: null, out: new Map(), inc: new Map(), sendT: 0, myId: null, walkieOn: false,
  init(g) { G = g; },
  send(m) { if (!this.peer) return; m.from = this.myId; if (this.host) { for (const c of this.conns.values()) safeSend(c, m); } else { const c = this.conns.get('host'); if (c) safeSend(c, m); } },
  sendHello() { this.send({ t: 'hi', char: G.me.char, nick: nick() }); },
  host() { start(true); },
  join(code) { start(false, code); },
  toggleMic() { return toggleMic(); },
  leave() { leave(); },
  chat(text) { text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120); if (!text || !this.code) return; this.send({ t: 'chat', text, nick: nick(), char: G.me.char }); showChat(nick(), G.me.char, text, true); if (G.me.ch) G.bubble(G.me.ch, text, 4); },
  walkie(on) { if (!this.code || this.walkieOn === on) return; this.walkieOn = on; this.send({ t: 'walkie', on }); $('bTalk').classList.toggle('on', on); if (on && !this.mic) toggleMic(); },
  update(dt) {
    if (!this.code) return;
    this.sendT -= dt; if (this.sendT <= 0 && G.me.ch) { this.sendT = this.remotes.size > 7 ? 0.16 : 0.1; this.send(Object.assign({ t: 'st' }, G.myState())); }
    // one world for everyone: the host's time of day (so nobody is at noon while the others are in the night)
    if (this.host) { Lobby.regT -= dt; if (Lobby.regT <= 0) { Lobby.regT = 8; lobbyKeep(); } }
    if (this.host) { this.timeT = (this.timeT || 0) - dt; if (this.timeT <= 0) { this.timeT = 2; this.send({ t: 'time', h: G.getTime() }); } }
    const me = G.player();
    for (const r of this.remotes.values()) {
      if (!r.ch || !r.tgt) continue;
      const k = Math.min(1, dt * 10); const p = r.pos;
      p.x += (r.tgt.x - p.x) * k; p.y += (r.tgt.y - p.y) * k; p.z += (r.tgt.z - p.z) * k;
      let dr = r.tgt.r - r.yaw; while (dr > Math.PI) dr -= Math.PI * 2; while (dr < -Math.PI) dr += Math.PI * 2; r.yaw += dr * k;
      if (r.tgt.car) {
        if (!r.car || r.carType !== r.tgt.car) { if (r.car) G.scene.remove(r.car.g); r.car = makeCarMesh(r.tgt.car, r.tgt.cc ? '#' + r.tgt.cc : undefined); r.carType = r.tgt.car; G.scene.add(r.car.g); r.car.g.add(r.ch.root); r.ch.root.position.set(...seatPos(r.tgt.car)); r.ch.root.rotation.set(0, 0, 0); r.ch.sit = true; G.fitDriver?.(r.ch, r.car.g); }
        r.car.g.position.set(p.x, 0, p.z); r.car.g.rotation.y = r.yaw;
      } else {
        if (r.car) { G.scene.remove(r.car.g); r.car = null; r.carType = null; G.scene.add(r.ch.root); r.ch.sit = false; }
        r.ch.root.position.set(p.x, p.y, p.z); r.ch.root.rotation.y = r.yaw;
      }
      r.ch.root.visible = (r.tgt.i || null) === (me.interior || null);
      r.ch.talkLevel = r.level || 0;
      r.ch.update(dt, r.tgt.s || 0, { air: !!r.tgt.a, sit: !!r.tgt.car });
      // proximity voice
      if (r.gain && A.ctx) { const d = Math.hypot(p.x - me.x, p.z - me.z); const sameRoom = (r.tgt.i || null) === (me.interior || null); const g = r.walkie ? 1 : sameRoom ? Math.max(0, Math.min(1, 1.15 - d / 35)) : 0; r.gain.gain.setTargetAtTime(g, A.ctx.currentTime, 0.1); }
      if (r.an) { r.an.getByteTimeDomainData(r.buf); let s = 0; for (let i = 0; i < r.buf.length; i++) { const v = (r.buf[i] - 128) / 128; s += v * v; } r.level = Math.min(1, Math.sqrt(s / r.buf.length) * 6); }
    }
    if (this.mic && this.micAn) { this.micAn.getByteTimeDomainData(this.micBuf); let s = 0; for (let i = 0; i < this.micBuf.length; i++) { const v = (this.micBuf[i] - 128) / 128; s += v * v; } const lv = Math.min(1, Math.sqrt(s / this.micBuf.length) * 6); if (G.me.ch) G.me.ch.micLevel = lv > 0.08 ? lv : 0; this.myLevel = lv; }
    this.rosterT = (this.rosterT || 0) - dt; if (this.rosterT <= 0) { this.rosterT = 0.25; renderRoster(); }
  },
};
function nick() { return (G.save.nick || '').slice(0, 14) || CAST[G.me.char].name; }
function safeSend(c, m) { try { if (c && c.open) c.send(m); } catch (e) { } }
function msg(t) { const e = $('netMsg'); if (e) e.textContent = t; }

function loadLib() {
  if (window.Peer) return Promise.resolve();
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => window.Peer ? res() : rej(); s.onerror = rej; document.head.appendChild(s); });
}
function newCode() { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (const b of crypto.getRandomValues(new Uint8Array(4))) s += A[b % A.length]; return s; }

async function start(asHost, code) {
  if (typeof RTCPeerConnection === 'undefined') { msg('הדפדפן הזה (או התצוגה המקדימה) חוסם משחק אונליין. פתחו את המשחק מהכתובת שלו בכרום או בספארי.'); return; }
  msg('מתחברים…');
  try { await loadLib(); } catch (e) { msg('לא הצלחנו לטעון את רכיב האונליין. בדקו חיבור לאינטרנט.'); return; }
  leave();
  if (G.beforeOnline && !G.beforeOnline(asHost ? { a: 'host' } : { a: 'join', code })) return;
  const N = Net; N.host = asHost; N.code = asHost ? newCode() : code;
  const id = asHost ? PREFIX + N.code : PREFIX + N.code + '-' + newCode();
  N.myId = asHost ? 'host' : id;
  const cfg = /localpeer/.test(location.search) ? { host: location.hostname, port: 9000, path: '/zula', secure: false } : {};
  let peer; try { peer = new window.Peer(id, Object.assign({ debug: 0 }, /noice/.test(location.search) ? {} : { config: ICE }, cfg)); } catch (e) { msg('שגיאה בחיבור'); N.code = null; return; }
  N.peer = peer;
  peer.on('error', e => {
    const t = e && e.type;
    if (t === 'unavailable-id' && asHost) { msg('הקוד תפוס, מנסים קוד אחר…'); setTimeout(() => start(true), 400); return; }
    if (t === 'peer-unavailable') { if (asHost || tryJoin) return; msg('לא נמצא חדר עם הקוד הזה. בדקו שהחבר פתח את החדר.'); leave(); return; }
    if (['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible'].includes(t)) { msg('לא מצליחים להגיע לשרת האונליין. אם המשחק פתוח מתוך Claude, פתחו אותו מהכתובת שלו ב־GitHub Pages (שם האונליין והדיבור עובדים).'); leave(); }
  });
  peer.on('call', call => incomingCall(call));
  // a phone that went to WhatsApp for a moment loses the link to the server: come back on it as soon as possible
  peer.on('disconnected', () => { if (N.peer === peer && !peer.destroyed) setTimeout(() => { try { if (N.peer === peer && !peer.destroyed && peer.disconnected) peer.reconnect(); } catch (e) { } }, 800); });
  let tryJoin = null;
  peer.on('open', () => {
    if (asHost) {
      msg('החדר פתוח! קוד: ' + N.code); G.toast('החדר פתוח! קוד ' + N.code + ' · כפתור 📤 למעלה שולח קישור לחבר׳ה', 6000);
      peer.on('connection', c => {
        if (N.conns.size >= MAX - 1) { c.on('open', () => { safeSend(c, { t: 'full' }); setTimeout(() => c.close(), 300); }); return; }
        c.on('open', () => { N.conns.set(c.peer, c); safeSend(c, { t: 'hi', char: G.me.char, nick: nick(), from: 'host' }); sendRoster(); });
        c.on('data', d => onData(d, c.peer));
        c.on('close', () => { N.conns.delete(c.peer); dropRemote(c.peer); sendRoster(); for (const cc of N.conns.values()) safeSend(cc, { t: 'bye', from: c.peer }); });
      });
      G.startGame(); document.getElementById('hud').classList.add('online');
    } else {
      // keep knocking for up to ~50 seconds: the host may be in WhatsApp sending the invite (the page is asleep then)
      let tries = 0, joined = false; const attempts = [];   // earlier knocks stay open: whichever answers first wins
      tryJoin = () => {
        if (joined || N.peer !== peer) return; tries++;
        if (tries > 1) msg(`מחכים לחדר ${code}… (ניסיון ${tries} מתוך 8). אם המארח בוואטסאפ, שיחזור למשחק.`);
        const c = peer.connect(PREFIX + code, { reliable: true });
        attempts.push(c);
        const to = setTimeout(() => { if (joined || N.peer !== peer) return; if (tries < 8) tryJoin(); else { tryJoin = null; msg('אין תשובה מהחדר. ודאו שהקוד נכון ושהמשחק פתוח אצל מי שפתח את החדר.'); leave(); } }, tries === 1 ? 9000 : 7000);
        c.on('open', () => { if (joined) { try { c.close(); } catch (e) { } return; } joined = true; for (const o of attempts) if (o !== c) { try { o.close(); } catch (e) { } } tryJoin = null; clearTimeout(to); N.conns.set('host', c); msg('מחוברים לחדר ' + code); Net.sendHello(); G.startGame(); document.getElementById('hud').classList.add('online'); G.toast('נכנסת לחדר ' + code + '. 🎤 להדליק מיקרופון', 4000); });
        c.on('data', d => onData(d, 'host'));
        c.on('close', () => { if (!joined || N.conns.get('host') !== c) return; G.toast('החדר נסגר'); leave(); });
      };
      tryJoin();
    }
  });
}
function leave() {
  const N = Net; if (N.host && N.code) lobbyDrop(); for (const r of [...N.remotes.keys()]) dropRemote(r);
  for (const c of N.conns.values()) { try { c.close(); } catch (e) { } } N.conns.clear();
  for (const c of N.out.values()) { try { c.close(); } catch (e) { } } N.out.clear(); for (const c of N.inc.values()) { try { c.close(); } catch (e) { } } N.inc.clear();
  if (N.peer) { try { N.peer.destroy(); } catch (e) { } } N.peer = null; N.code = null;
  const h = document.getElementById('hud'); if (h) h.classList.remove('online');
  if (G && G.onlineLeft) G.onlineLeft();
}
function sendRoster() { const list = [{ id: 'host', char: G.me.char, nick: nick() }, ...[...Net.remotes.values()].map(r => ({ id: r.id, char: r.char, nick: r.nick }))]; for (const c of Net.conns.values()) safeSend(c, { t: 'roster', list, from: 'host' }); }

function getRemote(id) {
  let r = Net.remotes.get(id);
  if (!r) { r = { id, char: null, nick: '', ch: null, pos: { x: 0, y: 0, z: 0 }, yaw: 0, tgt: null, level: 0 }; Net.remotes.set(id, r); }
  return r;
}
function setRemoteChar(r, char, nickName) {
  if (nickName && nickName !== r.nick) { r.nick = nickName; if (r.ch && r.char) { if (r.ch.tag) r.ch.root.remove(r.ch.tag); G.nameTag && G.nameTag(r.ch, r.nick, CAST[r.char].col); } }
  if (!CAST[char] || r.char === char) return;
  if (r.ch) { if (r.car) { r.car.g.remove(r.ch.root); } G.removeRemoteChar(r.ch); }
  r.char = char; r.ch = G.makeRemoteChar(char); G.nameTag && G.nameTag(r.ch, r.nick || CAST[char].name, CAST[char].col); if (r.car) { r.car.g.add(r.ch.root); r.ch.root.position.set(...seatPos(r.carType)); }
  G.refreshFriendVisibility();
}
function dropRemote(id) { const r = Net.remotes.get(id); if (!r) return; if (r.ch) G.removeRemoteChar(r.ch); if (r.car) G.scene.remove(r.car.g); if (r.audioEl) r.audioEl.remove(); Net.remotes.delete(id); G.refreshFriendVisibility(); const c = Net.out.get(id); if (c) { try { c.close(); } catch (e) { } Net.out.delete(id); } }

function onData(d, via) {
  if (!d || typeof d !== 'object') return;
  const from = d.from || via;
  if (Net.host && via !== 'host') { // relay to everyone else
    for (const [pid, c] of Net.conns) if (pid !== via) safeSend(c, d);
  }
  if (from === Net.myId) return;
  switch (d.t) {
    case 'full': G.toast(`החדר מלא (${MAX} שחקנים)`); leave(); return;
    case 'time': if (!Net.host && typeof d.h === 'number') { const h = G.getTime(); let dd = d.h - h; if (dd > 12) dd -= 24; if (dd < -12) dd += 24; if (Math.abs(dd) > 0.05) G.setTime(d.h); } break;
    case 'call': if (d.to === Net.myId) G.netCalled && G.netCalled(from, d); break;
    case 'hi': { const r = getRemote(from); const isNew = !r.char; setRemoteChar(r, d.char, d.nick); if (isNew) { G.toast('👋 ' + (d.nick || CAST[d.char]?.name) + ' נכנס לזולה'); SFX.icq(); if (Net.mic) callPeer(from); } if (Net.host) sendRoster(); break; }
    case 'roster': for (const p of d.list) { if (p.id === Net.myId) continue; const r = getRemote(p.id); setRemoteChar(r, p.char, p.nick); if (Net.mic && !Net.out.has(p.id)) callPeer(p.id); } break;
    case 'st': { const r = getRemote(from); if (!r.char && d.ch) setRemoteChar(r, d.ch); else if (d.ch && d.ch !== r.char) setRemoteChar(r, d.ch); const first = !r.tgt; r.tgt = { x: d.p[0], y: d.p[1], z: d.p[2], r: d.r, s: d.s, a: d.a, car: d.car, cc: d.cc, i: d.i }; if (first) { r.pos = { x: d.p[0], y: d.p[1], z: d.p[2] }; r.yaw = d.r; } r.seen = performance.now(); break; }
    case 'egg': G.remoteEgg(d.p, d.v, from); break;
    case 'emo': { const r = Net.remotes.get(from); if (r && r.ch) { r.ch.doEmote(d.k === 'jake' ? 'jake' : 'hands', 1.8); if (d.k === 'jake') { const JL = { barak: 'barak_jake', shimesh: 'shimesh_jake', gili: 'gili_jake', cogumelo: 'cogumelo_jake', shlompi: 'shlompi_jake', rico: 'rico_jake', sapo: 'sapo_jake', sagy: 'sagy_jake', keydar: 'keydar_jake', atias: 'atias_jake', idan: 'idan_jake', pesach: 'pesach_jake', omer: 'omer_jake' }; if (G.dist(r.pos.x, r.pos.z) < 40) G.say(JL[r.char]); } } break; }
    case 'egghit': if (d.to === Net.myId) { /* handled by the egg itself */ } break;
    case 'hitme': { { const v = Net.remotes.get(from); if (v && v.ch) v.ch.doEmote('hit', 0.9); } if (d.by === Net.myId) { const r = Net.remotes.get(from); G.toast('🎯 פגעת ב' + (r ? (r.nick || CAST[r.char]?.name) : 'חבר')); } break; }
    case 'horn': SFX.horn(); break;
    case 'chat': { const r = Net.remotes.get(from); const t = String(d.text || '').slice(0, 120); if (!t) break; showChat(d.nick || (r && r.nick) || 'חבר', d.char || (r && r.char), t, false); if (r && r.ch && r.ch.root.visible) G.bubble(r.ch, t, 4.5); SFX.icq && SFX.icq(); break; }
    case 'walkie': { const r = Net.remotes.get(from); if (r) r.walkie = d.on; break; }
    case 'bye': dropRemote(d.from); break;
    default: if (d.t && d.t.startsWith('p_')) G.emit('net', Object.assign({}, d, { from })); 
  }
}

// ---------------- voice ----------------
async function toggleMic() {
  initAudio();
  if (Net.mic) { Net.mic.getTracks().forEach(t => t.stop()); Net.mic = null; for (const c of Net.out.values()) { try { c.close(); } catch (e) { } } Net.out.clear(); $('bMic').classList.remove('on'); $('bMic').textContent = '🎤'; G.toast('המיקרופון כבוי'); return; }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { G.toast('המכשיר לא מאפשר דיבור כאן'); return; }
  try { Net.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { G.toast('צריך לאשר מיקרופון כדי לדבר עם החבר׳ה'); return; }
  $('bMic').classList.add('on'); $('bMic').textContent = '🎙️'; G.toast('מדברים! שומעים אותך מי שלידך. ווקי־טוקי = כולם', 3500);
  if (A.ctx) { const src = A.ctx.createMediaStreamSource(Net.mic); Net.micAn = A.ctx.createAnalyser(); Net.micAn.fftSize = 512; Net.micBuf = new Uint8Array(512); src.connect(Net.micAn); }
  if (!Net.code) return;
  for (const id of Net.remotes.keys()) callPeer(id);
}
function peerIdOf(id) { return id === 'host' ? PREFIX + Net.code : id; }
function callPeer(id) {
  if (!Net.mic || !Net.peer || Net.out.has(id)) return;
  let call; try { call = Net.peer.call(peerIdOf(id), Net.mic, { metadata: { from: Net.myId } }); } catch (e) { return; }
  if (!call) return; Net.out.set(id, call);
  call.on('close', () => { if (Net.out.get(id) === call) Net.out.delete(id); });
  call.on('error', () => { if (Net.out.get(id) === call) Net.out.delete(id); });
}
function incomingCall(call) {
  const from = (call.metadata && call.metadata.from) || call.peer;
  const old = Net.inc.get(from); if (old) { try { old.close(); } catch (e) { } }
  Net.inc.set(from, call);
  call.answer();
  call.on('stream', stream => {
    const r = getRemote(from); initAudio();
    if (r.audioEl) r.audioEl.remove();
    const a = document.createElement('audio'); a.autoplay = true; a.playsInline = true; a.muted = true; a.srcObject = stream; a.style.display = 'none'; document.body.appendChild(a); r.audioEl = a; a.play && a.play().catch(() => { });
    if (A.ctx) {
      const src = A.ctx.createMediaStreamSource(stream); r.gain = A.ctx.createGain(); r.gain.gain.value = 1; r.an = A.ctx.createAnalyser(); r.an.fftSize = 512; r.buf = new Uint8Array(512);
      src.connect(r.an); r.an.connect(r.gain); r.gain.connect(A.master);
    } else { a.muted = false; }
  });
  call.on('close', () => { if (Net.inc.get(from) === call) Net.inc.delete(from); });
}

// ---------------- chat ----------------
function showChat(name, char, text, mine) {
  const box = $('chatLog'); if (!box) return; const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = name + ':'; b.style.color = (CAST[char] && CAST[char].col) || '#fff';
  const sp = document.createElement('span'); sp.textContent = text; d.append(b, sp); if (mine) d.style.opacity = '0.85'; box.appendChild(d);
  while (box.children.length > 6) box.firstChild.remove();
  setTimeout(() => { d.style.opacity = '0'; setTimeout(() => d.remove(), 700); }, 14000);
}
const QUICK = ['בואו לזולה!', 'איפה אתם?', 'חכו לי', 'מי בא לצוף?', 'ג׳ייק! 😂', 'קפלינסקי מגיע!', 'יש ביצים?', 'יאללה מרוץ'];
export function setupChat() {
  const bar = $('chatBar'), inp = $('chatIn'); if (!bar) return;
  const q = $('chatQuick'); q.innerHTML = ''; for (const t of QUICK) { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { Net.chat(t); bar.classList.add('hide'); }; q.appendChild(b); }
  const send = () => { Net.chat(inp.value); inp.value = ''; bar.classList.add('hide'); inp.blur(); };
  $('chatSend').onclick = send; inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send(); if (e.key === 'Escape') { bar.classList.add('hide'); inp.blur(); } };
  inp.onkeyup = e => e.stopPropagation();
  $('chatBtn').onclick = () => { bar.classList.toggle('hide'); if (!bar.classList.contains('hide') && !G.IS_TOUCH) inp.focus(); };
  addEventListener('keydown', e => { if (e.code === 'Enter' && Net.code && document.activeElement !== inp && bar.classList.contains('hide')) { bar.classList.remove('hide'); inp.focus(); e.preventDefault(); } });
}
// who is in the room, where they are, and how to reach them (the players panel)
export function roomInfo() {
  const list = [{ id: Net.myId, me: true, char: G.me.char, nick: nick(), where: G.whereIs ? G.whereIs(G.player()) : '', host: Net.host }];
  for (const r of Net.remotes.values()) if (r.char) list.push({ id: r.id, char: r.char, nick: r.nick || CAST[r.char].name, where: r.tgt && G.whereIs ? G.whereIs({ x: r.pos.x, z: r.pos.z, interior: r.tgt.i, car: r.tgt.car }) : '', host: r.id === 'host', talking: (r.level || 0) > 0.12, x: r.pos.x, z: r.pos.z, i: r.tgt && r.tgt.i });
  return list;
}
function renderRoster() {
  const box = $('roster'); if (!box) return; box.innerHTML = '';
  if (!Net.code) return;
  const add = (name, col, lv, me) => { const d = document.createElement('div'); const i = document.createElement('i'); if (lv > 0.12) i.className = 'talk'; d.appendChild(i); const s = document.createElement('span'); s.textContent = name + (me ? ' (אני)' : ''); s.style.color = col; d.appendChild(s); box.appendChild(d); };
  add(nick(), CAST[G.me.char].col, Net.mic ? Net.myLevel || 0 : 0, true);
  for (const r of Net.remotes.values()) if (r.char) add(r.nick || CAST[r.char].name, CAST[r.char].col, r.level || 0, false);
}

// ---------------- the lobby (open rooms list) ----------------
function lobbyServe(peer) {   // we hold the lobby: keep the list, answer requests
  peer.on('connection', c => {
    c.on('data', d => {
      if (!d || typeof d !== 'object') return;
      if (d.t === 'reg' && d.code) Lobby.rooms.set(d.code, { code: d.code, nick: d.nick, char: d.char, n: d.n, t: Date.now() });
      if (d.t === 'unreg') Lobby.rooms.delete(d.code);
      if (d.t === 'list') safeSend(c, { t: 'rooms', list: roomsNow() });
    });
  });
}
function roomsNow() { const now = Date.now(); for (const [k, r] of Lobby.rooms) if (now - r.t > 25000) Lobby.rooms.delete(k); return [...Lobby.rooms.values()]; }
function myReg() { return { t: 'reg', code: Net.code, nick: nick(), char: G.me.char, n: 1 + Net.remotes.size }; }
// a host keeps its room on the list (claiming the lobby itself if nobody holds it)
function lobbyKeep() {
  if (!Net.host || !Net.code || !Net.peer) return;
  if (Lobby.mine) { Lobby.rooms.set(Net.code, Object.assign(myReg(), { t: Date.now() })); return; }
  if (Lobby.conn && Lobby.conn.open) { safeSend(Lobby.conn, myReg()); return; }
  if (Lobby.trying) return; Lobby.trying = true;
  const c = Net.peer.connect(LOBBY, { reliable: true }); let ok = false;
  c.on('open', () => { ok = true; Lobby.trying = false; Lobby.conn = c; safeSend(c, myReg()); });
  c.on('close', () => { if (Lobby.conn === c) Lobby.conn = null; });
  setTimeout(() => { if (ok) return; Lobby.trying = false; try { c.close(); } catch (e) { } claimLobby(); }, 5000);
}
function claimLobby() {
  if (Lobby.peer || !window.Peer) return;
  const cfg = /localpeer/.test(location.search) ? { host: location.hostname, port: 9000, path: '/zula', secure: false } : {};
  const p = new window.Peer(LOBBY, Object.assign({ debug: 0, config: ICE }, cfg));
  p.on('open', () => { Lobby.peer = p; Lobby.mine = true; lobbyServe(p); lobbyKeep(); });
  p.on('error', e => { if (e && e.type === 'unavailable-id') { try { p.destroy(); } catch (x) { } Lobby.peer = null; } });
}
function lobbyDrop() {
  if (Lobby.conn) { safeSend(Lobby.conn, { t: 'unreg', code: Net.code }); try { Lobby.conn.close(); } catch (e) { } Lobby.conn = null; }
  if (Lobby.peer) { try { Lobby.peer.destroy(); } catch (e) { } Lobby.peer = null; } Lobby.mine = false; Lobby.rooms.clear();
}
// the online screen: ask the lobby which rooms are open (one connection of our own, kept while the screen is open)
let lister = null, listConn = null, listWait = null;
export async function listRooms() {
  try { await loadLib(); } catch (e) { return null; }
  if (Net.code && Lobby.mine) return roomsNow();
  return new Promise(res => {
    let settled = false; const done = v => { if (settled) return; settled = true; listWait = null; res(v); };
    const ask = () => { listWait = done; safeSend(listConn, { t: 'list' }); setTimeout(() => done(lastRooms), 8000); };
    if (listConn && listConn.open) { ask(); return; }
    const cfg = /localpeer/.test(location.search) ? { host: location.hostname, port: 9000, path: '/zula', secure: false } : {};
    const go = p => { const c = p.connect(LOBBY, { reliable: true }); listConn = c; const to = setTimeout(() => done([]), 14000);
      c.on('open', () => { clearTimeout(to); ask(); });
      c.on('data', d => { if (d && d.t === 'rooms') { lastRooms = d.list || []; if (listWait) listWait(lastRooms); } });
      c.on('close', () => { if (listConn === c) listConn = null; }); };
    if (lister && lister.open && !lister.destroyed) { go(lister); return; }
    try { lister = new window.Peer(PREFIX + 'see-' + newCode() + newCode(), Object.assign({ debug: 0 }, /noice/.test(location.search) ? {} : { config: ICE }, cfg)); } catch (e) { done(null); return; }
    lister.on('open', () => go(lister));
    lister.on('error', e => { if (e && e.type === 'peer-unavailable') done([]); else done(null); });
  });
}
let lastRooms = [];
export function stopListing() { listConn = null; if (lister) { try { lister.destroy(); } catch (e) { } lister = null; } }
