// Sound: voice lines from the series, synthesized effects, and two car-radio stations (all generated in the browser).
import { LINES } from './data.js';

export const A = { ctx: null, master: null, sfx: null, music: null, voice: null, buffers: {}, radio: null, muted: false, engine: null };

export function initAudio() {
  if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return A.ctx; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
  A.ctx = new C(); A.master = A.ctx.createGain(); A.master.connect(A.ctx.destination);
  A.sfx = A.ctx.createGain(); A.sfx.gain.value = 0.7; A.sfx.connect(A.master);
  A.music = A.ctx.createGain(); A.music.gain.value = 0.32; A.music.connect(A.master);
  A.voice = A.ctx.createGain(); A.voice.gain.value = 1.0; A.voice.connect(A.master);
  const n = A.ctx.sampleRate * 1.2, b = A.ctx.createBuffer(1, n, A.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; A.noise = b;
  return A.ctx;
}
export function setMuted(m) { A.muted = m; if (A.master) A.master.gain.value = m ? 0 : 1; }

// ---------- voice lines ----------
const loading = {};
export function loadLine(id) {
  if (A.buffers[id]) return Promise.resolve(A.buffers[id]);
  if (loading[id]) return loading[id];
  return loading[id] = fetch('voice/' + id + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).then(ab => new Promise((res, rej) => A.ctx.decodeAudioData(ab, res, rej))).then(b => (A.buffers[id] = b)).catch(() => null);
}
export function preloadLines(ids) { if (!A.ctx) return; ids.forEach(loadLine); }
// plays a line, calls onLevel(level 0..1) per frame for lip sync, resolves with the duration
export async function playLine(id, onLevel, opt = {}) {
  if (!A.ctx) return 0;
  const buf = await loadLine(id); const sub = LINES[id] ? LINES[id][1] : '';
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
  let alive = true; src.onended = () => { alive = false; onLevel && onLevel(0); };
  const tick = () => { if (!alive) return; an.getByteTimeDomainData(data); let s = 0; for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; s += v * v; } onLevel && onLevel(Math.min(1, Math.sqrt(s / data.length) * 5)); requestAnimationFrame(tick); };
  tick();
  return buf.duration;
}

// ---------- synthesized effects ----------
function env(g, t, a, d, peak = 1) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function osc(type, f, t, dur, peak = 0.3, dest) { const o = A.ctx.createOscillator(), g = A.ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); env(g, t, 0.005, dur, peak); o.connect(g); g.connect(dest || A.sfx); o.start(t); o.stop(t + dur + 0.05); return o; }
function noise(t, dur, peak, fType = 'bandpass', f = 1200, q = 1, dest) { const s = A.ctx.createBufferSource(); s.buffer = A.noise; const fl = A.ctx.createBiquadFilter(); fl.type = fType; fl.frequency.value = f; fl.Q.value = q; const g = A.ctx.createGain(); env(g, t, 0.004, dur, peak); s.connect(fl); fl.connect(g); g.connect(dest || A.sfx); s.start(t); s.stop(t + dur + 0.05); return fl; }

export const SFX = {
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
  step() { if (!A.ctx) return; noise(A.ctx.currentTime, 0.05, 0.06, 'lowpass', 400); },
};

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

// ---------- radio: step-sequenced stations ----------
export const STATIONS = [
  { name: 'זולה FM – טראנס 2000', bpm: 142, kind: 'psy' },
  { name: 'רדיו פ"ת – מזרחית ים תיכונית', bpm: 104, kind: 'med' },
  { name: 'כבוי', kind: 'off' },
];
let radioTimer = null, radioStep = 0, radioNext = 0, radioIdx = 2;
export function radioName() { return STATIONS[radioIdx].name; }
export function radioCycle() { radioIdx = (radioIdx + 1) % STATIONS.length; radioStart(); return STATIONS[radioIdx].name; }
export function radioStop() { clearInterval(radioTimer); radioTimer = null; }
export function radioStart(idx) {
  if (idx !== undefined) radioIdx = idx; radioStop(); if (!A.ctx || STATIONS[radioIdx].kind === 'off') return;
  const st = STATIONS[radioIdx]; const sp = 60 / st.bpm / 4; radioNext = A.ctx.currentTime + 0.05; radioStep = 0;
  const scaleP = [0, 3, 5, 7, 10, 12], scaleM = [0, 1, 4, 5, 7, 8, 11, 12];
  const seed = [0, 2, 4, 1, 5, 3, 2, 0, 4, 5, 1, 3, 0, 2, 5, 4];
  radioTimer = setInterval(() => {
    while (radioNext < A.ctx.currentTime + 0.25) {
      const t = radioNext, s = radioStep % 16, bar = Math.floor(radioStep / 16);
      if (st.kind === 'psy') {
        if (s % 4 === 0) { const o = osc('sine', 150, t, 0.22, 0.9, A.music); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); }
        if (s % 4 !== 0) { const o = osc('sawtooth', 55 * (bar % 4 === 3 ? 1.12 : 1), t, sp * 0.8, 0.22, A.music); }
        if (s % 2 === 1) noise(t, 0.04, 0.12, 'highpass', 8000, 1, A.music);
        const n = scaleP[seed[(s + bar * 3) % 16] % scaleP.length];
        const ld = osc('sawtooth', 220 * Math.pow(2, n / 12), t, sp * 0.9, 0.07, A.music);
      } else {
        if (s === 0 || s === 6 || s === 10) { const o = osc('sine', 110, t, 0.2, 0.6, A.music); o.frequency.exponentialRampToValueAtTime(50, t + 0.15); }
        if (s === 4 || s === 12) noise(t, 0.12, 0.3, 'bandpass', 2500, 1, A.music);
        if (s % 2 === 0) noise(t, 0.03, 0.08, 'highpass', 7000, 1, A.music);
        if (s % 2 === 0) { const n = scaleM[seed[(s + bar * 5) % 16] % scaleM.length]; osc('triangle', 330 * Math.pow(2, n / 12), t, sp * 1.8, 0.1, A.music); }
        if (s % 4 === 0) osc('sine', 82.4 * Math.pow(2, [0, 5, 7, 5][bar % 4] / 12), t, sp * 3.5, 0.25, A.music);
      }
      radioNext += sp; radioStep++;
    }
  }, 60);
}
// rhythm-game beat source
export function beat(t, f = 120, peak = 0.6) { if (!A.ctx) return; const o = osc('sine', f, t, 0.15, peak, A.music); o.frequency.exponentialRampToValueAtTime(45, t + 0.1); }
export function berimbau(t, f = 196) { if (!A.ctx) return; const o = osc('triangle', f, t, 0.35, 0.25, A.music); o.frequency.exponentialRampToValueAtTime(f * 1.06, t + 0.08); noise(t, 0.03, 0.1, 'highpass', 5000, 1, A.music); }
