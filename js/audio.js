// Sound: voice lines from the series, recorded-quality effects (audio/sfx, synth fallbacks), the zula theme and five
// car-radio stations of original music (audio/music, composed for the game and rendered from General MIDI).
import { LINES } from './data.js';

export const A = { ctx: null, master: null, sfx: null, music: null, voice: null, buffers: {}, radio: null, muted: false, engine: null };

export function initAudio() {
  if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return A.ctx; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
  A.ctx = new C(); A.master = A.ctx.createGain(); A.master.connect(A.ctx.destination);
  A.sfx = A.ctx.createGain(); A.sfx.gain.value = 0.7; A.sfx.connect(A.master);
  A.music = A.ctx.createGain(); A.music.gain.value = 0.32; A.music.connect(A.master);
  A.voice = A.ctx.createGain(); A.voice.gain.value = 1.0; A.voice.connect(A.master);
  A.radio = A.ctx.createGain(); A.radio.gain.value = 0.32; A.radio.connect(A.master);
  if (A.vols) setVolumes(A.vols);
  const n = A.ctx.sampleRate * 1.2, b = A.ctx.createBuffer(1, n, A.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; A.noise = b;
  setTimeout(loadSamples, 0);
  return A.ctx;
}
// volumes from the settings screen (0..100 each)
export function setVolumes(v) { A.vols = v; if (!A.ctx) return; A.music.gain.value = 0.32 * v.music / 100; A.sfx.gain.value = 0.7 * v.sfx / 100; A.voice.gain.value = 1.0 * v.voice / 100; A.radio.gain.value = 0.32 * v.radio / 100; }
export function setMuted(m) { A.muted = m; if (A.master) A.master.gain.value = m ? 0 : 1; }

// ---------- voice lines ----------
const loading = {};
export function loadLine(id) {
  if (A.buffers[id]) return Promise.resolve(A.buffers[id]);
  if (loading[id]) return loading[id];
  const slow = new Promise(r => setTimeout(() => r(null), 5000));   // never wait on a line forever (a stuck download or decoder)
  return loading[id] = Promise.race([slow, fetch('voice/' + id + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(ab => new Promise((res, rej) => A.ctx.decodeAudioData(ab, res, rej))).then(b => (A.buffers[id] = b)).catch(() => null)]).then(b => { if (!b) delete loading[id]; return b; });
}
export function preloadLines(ids) { if (!A.ctx) return; ids.forEach(loadLine); }
// plays a line, calls onLevel(level 0..1) per frame for lip sync, resolves with the duration
const CHAN = {};   // one voice per channel: a new line on the same channel cuts the previous one (no talking over each other)
export function stopChannel(ch) { const c = CHAN[ch]; if (c) { try { c.stop(); } catch (e) { } CHAN[ch] = null; } }
// stops a channel and also drops a line on it that is still loading (so it cannot start late, over a newer line)
export function hushChannel(ch) { CHAN['t_' + ch] = (CHAN['t_' + ch] || 0) + 1; stopChannel(ch); }
export async function playLine(id, onLevel, opt = {}) {
  if (!A.ctx) return 0;
  const tok = opt.ch ? (CHAN['t_' + opt.ch] = (CHAN['t_' + opt.ch] || 0) + 1) : 0;
  if (opt.ch) stopChannel(opt.ch);
  const buf = await loadLine(id);
  if (opt.ch && CHAN['t_' + opt.ch] !== tok) return 0;   // a newer line on this channel was asked for while this one loaded
  const sub = LINES[id] ? LINES[id][1] : '';
  if (!buf) { // no audio: still animate the mouth for a moment
    const dur = Math.max(1.2, sub.length * 0.07); const t0 = performance.now();
    const tick = () => { const t = (performance.now() - t0) / 1000; if (onLevel) onLevel(t < dur ? 0.6 : 0); if (t < dur) requestAnimationFrame(tick); }; tick(); return dur;
  }
  const src = A.ctx.createBufferSource(); src.buffer = buf;
  const an = A.ctx.createAnalyser(); an.fftSize = 512; const data = new Uint8Array(an.fftSize);
  const g = A.ctx.createGain(); g.gain.value = opt.gain ?? 1;
  let out = A.voice;
  if (opt.pan !== undefined && A.ctx.createStereoPanner) { const p = A.ctx.createStereoPanner(); p.pan.value = opt.pan; p.connect(A.voice); out = p; }
  src.connect(an); an.connect(g); g.connect(out); src.start();
  if (opt.ch) { stopChannel(opt.ch); CHAN[opt.ch] = src; }
  let alive = true; src.onended = () => { alive = false; onLevel && onLevel(0); };
  const tick = () => { if (!alive) return; an.getByteTimeDomainData(data); let s = 0; for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; s += v * v; } onLevel && onLevel(Math.min(1, Math.sqrt(s / data.length) * 5)); requestAnimationFrame(tick); };
  tick();
  return buf.duration;
}

// ---------- synthesized effects ----------
function env(g, t, a, d, peak = 1) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function osc(type, f, t, dur, peak = 0.3, dest) { const o = A.ctx.createOscillator(), g = A.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); env(g, t, 0.005, dur, peak); o.connect(g); g.connect(dest || A.sfx); o.start(t); o.stop(t + dur + 0.05); return o; }
function noise(t, dur, peak, fType = 'bandpass', f = 1200, q = 1, dest) { const s = A.ctx.createBufferSource(); s.buffer = A.noise; const fl = A.ctx.createBiquadFilter(); fl.type = fType; fl.frequency.value = f; fl.Q.value = q; const g = A.ctx.createGain(); env(g, t, 0.004, dur, peak); s.connect(fl); fl.connect(g); g.connect(dest || A.sfx); s.start(t); s.stop(t + dur + 0.05); return fl; }

// ---------- sampled effects (fall back to the synth versions until loaded) ----------
const SAMPLES = ['splat', 'crack', 'throw', 'door', 'horn', 'crash', 'step0', 'step1', 'step2', 'step3', 'step4', 'jump', 'hit', 'siren', 'dog', 'can', 'coin', 'cash', 'ok', 'fail', 'mission', 'levelup', 'click', 'amb_day', 'amb_night', 'meow'];
const SBUF = {};
export function loadSamples() {
  if (!A.ctx || loadSamples.done) return; loadSamples.done = true;
  for (const n of SAMPLES) fetch('audio/sfx/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(ab => new Promise((res, rej) => A.ctx.decodeAudioData(ab, res, rej))).then(b => { SBUF[n] = b; }).catch(() => { });
}
// the neighbourhood's background: birds and far traffic by day, crickets at night (two loops, cross-faded)
const AMB = {};
export function ambience(dayV, nightV) {
  if (!A.ctx) return;
  for (const [n, v] of [['amb_day', dayV], ['amb_night', nightV]]) {
    if (!AMB[n]) { if (!SBUF[n]) continue; const s = A.ctx.createBufferSource(); s.buffer = SBUF[n]; s.loop = true; const g = A.ctx.createGain(); g.gain.value = 0; s.connect(g); g.connect(A.sfx); s.start(); AMB[n] = g; }
    AMB[n].gain.setTargetAtTime(v, A.ctx.currentTime, 0.6);
  }
}
export function sample(n, vol = 1, rate = 1, pan = 0) {
  if (!A.ctx || !SBUF[n]) return false;
  const s = A.ctx.createBufferSource(); s.buffer = SBUF[n]; s.playbackRate.value = rate; const g = A.ctx.createGain(); g.gain.value = vol;
  let out = A.sfx; if (pan && A.ctx.createStereoPanner) { const p = A.ctx.createStereoPanner(); p.pan.value = pan; p.connect(A.sfx); out = p; }
  s.connect(g); g.connect(out); s.start(); return true;
}
const vary = () => 0.92 + Math.random() * 0.16;
const SYN = {
  splat() { if (!A.ctx) return; const t = A.ctx.currentTime; noise(t, 0.18, 0.7, 'lowpass', 900); osc('sine', 180, t, 0.12, 0.4).frequency.exponentialRampToValueAtTime(60, t + 0.12); },
  throw() { if (!A.ctx) return; const t = A.ctx.currentTime; const f = noise(t, 0.2, 0.25, 'bandpass', 600, 2); f.frequency.exponentialRampToValueAtTime(2400, t + 0.2); },
  jump() { if (!A.ctx) return; const t = A.ctx.currentTime; osc('square', 280, t, 0.12, 0.08).frequency.exponentialRampToValueAtTime(560, t + 0.1); },
  coin() { if (!A.ctx) return; const t = A.ctx.currentTime; osc('square', 988, t, 0.08, 0.12); osc('square', 1319, t + 0.08, 0.25, 0.12); },
  ok() { if (!A.ctx) return; const t = A.ctx.currentTime;[523, 659, 784, 1047].forEach((f, i) => osc('triangle', f, t + i * 0.09, 0.3, 0.2)); },
  fail() { if (!A.ctx) return; const t = A.ctx.currentTime;[392, 330, 262].forEach((f, i) => osc('sawtooth', f, t + i * 0.18, 0.3, 0.12)); },
  click() { if (!A.ctx) return; osc('square', 1500, A.ctx.currentTime, 0.03, 0.08); },
  door() { if (!A.ctx) return; const t = A.ctx.currentTime; noise(t, 0.25, 0.4, 'lowpass', 500); osc('triangle', 110, t + 0.05, 0.25, 0.3); },
  horn() { if (!A.ctx) return; const t = A.ctx.currentTime; osc('sawtooth', 392, t, 0.4, 0.15); osc('sawtooth', 494, t, 0.4, 0.12); },
  crash() { if (!A.ctx) return; const t = A.ctx.currentTime; noise(t, 0.5, 0.9, 'lowpass', 1800); noise(t + 0.05, 0.4, 0.5, 'highpass', 3000); },
  icq() { if (!A.ctx) return; const t = A.ctx.currentTime; osc('sine', 880, t, 0.12, 0.3); osc('sine', 660, t + 0.14, 0.2, 0.3); }, // "uh-oh"
  nokia() { if (!A.ctx) return; const t = A.ctx.currentTime;[1319, 1175, 740, 831, 1109, 988, 587, 659].forEach((f, i) => osc('square', f, t + i * 0.12, 0.1, 0.08)); },
  hit() { if (!A.ctx) return; const t = A.ctx.currentTime; noise(t, 0.12, 0.6, 'bandpass', 2200, 3); },
  whistle() { if (!A.ctx) return; const t = A.ctx.currentTime; const o = osc('sine', 2200, t, 0.6, 0.15); o.frequency.setValueAtTime(2200, t); o.frequency.linearRampToValueAtTime(2900, t + 0.3); o.frequency.linearRampToValueAtTime(2200, t + 0.6); },
  modem(onDone) { // dial-up handshake: dial tones, ring-back, screech
    if (!A.ctx) { onDone && onDone(); return 0; } const t = A.ctx.currentTime;
    const dtmf = [[697, 1209], [770, 1336], [852, 1477], [941, 1336], [697, 1336], [770, 1209], [852, 1209]];
    dtmf.forEach(([a, b], i) => { osc('sine', a, t + 0.3 + i * 0.13, 0.09, 0.12); osc('sine', b, t + 0.3 + i * 0.13, 0.09, 0.12); });
    osc('sine', 2100, t + 1.6, 0.9, 0.12); osc('sine', 1650, t + 2.6, 0.5, 0.1); osc('sine', 980, t + 2.6, 0.5, 0.1);
    for (let k = 0; k < 6; k++) noise(t + 3.2 + k * 0.22, 0.2, 0.25, 'bandpass', 1200 + (k % 3) * 700, 4);
    osc('square', 1800, t + 4.6, 0.6, 0.06);
    setTimeout(() => onDone && onDone(), 5300); return 5.3;
  },
  step() { if (!A.ctx) return; noise(A.ctx.currentTime, 0.05, 0.025, 'lowpass', 300); },
};
// each effect plays its recorded-quality sample when there is one (a little pitch variation so repeats don't sound copied)
const SVOL = { step: 0.35, jump: 0.5, click: 0.5, coin: 0.7, splat: 0.9, throw: 0.7, crack: 0.7, door: 0.8, horn: 0.8, crash: 1, hit: 0.8, ok: 0.8, fail: 0.8, cash: 0.7, can: 0.7, dog: 0.6, siren: 0.5, mission: 0.8, levelup: 0.7 };
export const SFX = new Proxy(SYN, { get(o, k) {
  // footsteps: soft shoe steps on the pavement (Kenney, CC0), five takes in turn, quiet under everything else
  if (k === 'step') return () => { if (!sample('step' + Math.floor(Math.random() * 5), 0.13, 0.92 + Math.random() * 0.16)) o.step(); };
  if (typeof k === 'string' && SAMPLES.includes(k)) return (...a) => { if (!sample(k, SVOL[k] ?? 0.8, k === 'ok' || k === 'fail' || k === 'mission' ? 1 : vary())) return o[k] ? o[k](...a) : undefined; };
  return o[k];
} });

// ---------- engine hum ----------
export function engineSound(on, speed = 0) {
  if (!A.ctx) return;
  if (on && !A.engine) {
    const o = A.ctx.createOscillator(), o2 = A.ctx.createOscillator(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = 0.0;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(A.sfx); o.start(); o2.start(); A.engine = { o, o2, f, g };
  }
  if (!on && A.engine) { const e = A.engine; e.g.gain.setTargetAtTime(0, A.ctx.currentTime, 0.1); setTimeout(() => { try { e.o.stop(); e.o2.stop(); } catch (_) { } }, 500); A.engine = null; return; }
  if (A.engine) { const s = Math.abs(speed); const base = 45 + s * 4.5 + (s % 8) * 3; A.engine.o.frequency.setTargetAtTime(base, A.ctx.currentTime, 0.05); A.engine.o2.frequency.setTargetAtTime(base * 0.5, A.ctx.currentTime, 0.05); A.engine.g.gain.setTargetAtTime(0.06 + Math.min(0.08, s * 0.004), A.ctx.currentTime, 0.1); A.engine.f.frequency.setTargetAtTime(300 + s * 40, A.ctx.currentTime, 0.1); }
}

// ---------- radio: five stations of original music, streamed (they load only when the radio is switched on) ----------
export const STATIONS = [
  { name: 'זולה FM – טראנס 2000', tracks: ['fm_trance1', 'fm_trance2'] },
  { name: 'רדיו פ"ת – מזרחית ים תיכונית', tracks: ['fm_mizrahi1', 'fm_mizrahi2'] },
  { name: 'רוק ישראלי – הניינטיז', tracks: ['fm_rock1', 'fm_rock2'] },
  { name: 'היפ הופ בשכונה', tracks: ['fm_hiphop1', 'fm_hiphop2'] },
  { name: 'אקוסטי – הרדיו של אבא', tracks: ['fm_acoustic1', 'fm_acoustic2'] },
  { name: 'כבוי', kind: 'off' },
];
let radioIdx = 0, radioEl = null, radioNode = null, radioTrack = {};
export function radioName() { return STATIONS[radioIdx].name; }
export function radioCycle() { radioIdx = (radioIdx + 1) % STATIONS.length; radioStart(); return STATIONS[radioIdx].name; }
export function radioStop() { if (radioEl) { radioEl.pause(); } }
function radioEnsure() {
  if (radioEl || !A.ctx) return; radioEl = new Audio(); radioEl.crossOrigin = 'anonymous'; radioEl.preload = 'auto';
  try { radioNode = A.ctx.createMediaElementSource(radioEl); const f = A.ctx.createBiquadFilter(); f.type = 'highshelf'; f.frequency.value = 6000; f.gain.value = -4; const g = A.ctx.createGain(); g.gain.value = 1.6; radioNode.connect(f); f.connect(g); g.connect(A.radio || A.music); } catch (e) { radioEl.volume = 0.5; }
  radioEl.onended = () => { const st = STATIONS[radioIdx]; if (st.kind === 'off') return; radioTrack[radioIdx] = ((radioTrack[radioIdx] ?? 0) + 1) % st.tracks.length; playTrack(st, false); };
}
function playTrack(st, joinMid) {
  const k = radioTrack[radioIdx] ?? (radioTrack[radioIdx] = Math.floor(Math.random() * st.tracks.length));
  radioEl.src = 'audio/music/' + st.tracks[k] + '.mp3';
  if (joinMid) radioEl.addEventListener('loadedmetadata', () => { try { radioEl.currentTime = Math.random() * Math.max(0, radioEl.duration - 20); } catch (e) { } }, { once: true });   // like real radio: the song is already playing
  radioEl.play().catch(() => { });
}
export function radioStart(idx) {
  if (idx !== undefined) radioIdx = idx; if (!A.ctx) return; radioEnsure(); themeStop();
  const st = STATIONS[radioIdx]; if (st.kind === 'off') { radioEl.pause(); return; }
  playTrack(st, true);
}
// ---------- music that belongs to a place: the club's trance, the kiosk's radio, a friend's stereo ----------
// one looping track at a time; its loudness follows how close you are (and a wall muffles it when you are outside)
let venueEl = null, venueGain = null, venueLP = null, venueTrack = null;
export function venueMusic(track, vol = 0, muffled = false) {
  if (!A.ctx) return;
  if (!venueEl) {
    venueEl = new Audio(); venueEl.crossOrigin = 'anonymous'; venueEl.loop = true; venueEl.preload = 'auto';
    try { const src = A.ctx.createMediaElementSource(venueEl); venueLP = A.ctx.createBiquadFilter(); venueLP.type = 'lowpass'; venueLP.frequency.value = 20000; venueGain = A.ctx.createGain(); venueGain.gain.value = 0; src.connect(venueLP); venueLP.connect(venueGain); venueGain.connect(A.music); } catch (e) { }
  }
  const t = A.ctx.currentTime;
  if (!track || vol <= 0.001) { if (venueGain) venueGain.gain.setTargetAtTime(0, t, 0.4); else venueEl.volume = 0; if (venueTrack && vol <= 0.001) setTimeout(() => { if (venueGain && venueGain.gain.value < 0.01) venueEl.pause(); }, 1800); return; }
  if (track !== venueTrack) { venueTrack = track; venueEl.src = 'audio/music/' + track + '.mp3'; venueEl.addEventListener('loadedmetadata', () => { try { venueEl.currentTime = Math.random() * Math.max(0, venueEl.duration - 30); } catch (e) { } }, { once: true }); }
  if (venueEl.paused) venueEl.play().catch(() => { });
  if (venueGain) { venueGain.gain.setTargetAtTime(vol * 2.4, t, 0.35); venueLP.frequency.setTargetAtTime(muffled ? 650 : 18000, t, 0.3); } else venueEl.volume = Math.min(1, vol);
}
// ---------- the zula theme (menu, mission passed) ----------
let themeEl = null;
export function themePlay(which = 'theme_zula', vol = 0.55) {
  if (!A.ctx) return; if (!themeEl) { themeEl = new Audio(); themeEl.loop = true; try { const n = A.ctx.createMediaElementSource(themeEl); const g = A.ctx.createGain(); g.gain.value = 1.4; n.connect(g); g.connect(A.music); } catch (e) { } }
  const src = 'audio/music/' + which + '.mp3'; if (!themeEl.src.endsWith(src)) themeEl.src = src; themeEl.volume = vol; themeEl.play().catch(() => { });
}
export function themeStop() { if (themeEl) themeEl.pause(); }
// rhythm-game beat source
export function beat(t, f = 120, peak = 0.6) { if (!A.ctx) return; const o = osc('sine', f, t, 0.15, peak, A.music); o.frequency.exponentialRampToValueAtTime(45, t + 0.1); }
export function berimbau(t, f = 196) { if (!A.ctx) return; const o = osc('triangle', f, t, 0.35, 0.25, A.music); o.frequency.exponentialRampToValueAtTime(f * 1.06, t + 0.08); noise(t, 0.03, 0.1, 'highpass', 5000, 1, A.music); }
