// הזולה של ברק – המשחק: core loop, player, camera, controls, eggs, wanted levels, friends, HUD.
import * as THREE from 'three';
import { initStats, ev as statEv } from './stats.js';
import { TALK, PLV } from './talkdata.js';
import { loadHeads } from './heads.js';
import { CAR_LIGHT_MATS, carLod } from './carmodels.js';
import { outdoorEnv } from './envmap.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { makeCharacter, mat, loadBodies, setOutfitSource } from './chars.js';
import { buildWorld, placeStereos, homeExtras2, PLACES, B, remap, remapYaw, R } from './world.js';
import { ROADS, EDGES, roadAt, streetSpot, pointAt, nextEdge, nextEdgePref, edgePath, nearestEdge, circleHit, pointIn, rayHit, polyNormal, attachGrid, streetName, route as cityRoute } from './city.js';
import { seatPos, makeCar, stepCar, separateCars, makeTraffic, stepTraffic, stepChaser, CAR_TYPES, placeOnEdge, trafficPose, makePublic, placeTraffic } from './cars.js';
import { initAudio, playLine, stopChannel, hushChannel, beat, SFX, engineSound, radioCycle, radioStop, radioName, preloadLines, setMuted, A, sample, themePlay, themeStop, radioStart, ambience, setVolumes, venueMusic, berimbau } from './audio.js';
import { CAST, PLAYABLE, NPC, LINES, CATCH, JAKE, DIALOGS, OUTFITS } from './data.js';
import { Missions } from './missions.js';
import { Mini } from './mini.js';
import { Net, setupChat, roomInfo, NET_MAX, listRooms, stopListing } from './net.js';
import { Party } from './party.js';
import { initInstall, openInstall, standalone } from './install.js';
import { initPhone } from './phone.js';
import { makePolice, stepPolice, makeHeli, stepHeli } from './police.js';

const $ = id => document.getElementById(id);
const IS_TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// ---------------- save ----------------
const SAVE_KEY = 'zula-game-v1';
let save = { char: 'barak', money: 40, done: {}, trophies: {}, nick: '', quality: IS_TOUCH ? 0 : 1, sound: true };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) { }
if (!save.q2) { save.quality = 1; save.q2 = 1; } // new graphics: everyone starts on high, auto-drops if slow
if (!save.q3) { save.quality = save.quality ? 2 : 1; save.q3 = 1; }   // three levels now: 0 saving, 1 normal, 2 high
if (!save.q4) { if (IS_TOUCH && !save.qualityLocked && save.quality > 1) save.quality = 1; save.q4 = 1; }   // phones: normal by default
// settings (volumes 0..100, camera sensitivity in %, toggles)
save.set = Object.assign({ music: 70, sfx: 80, voice: 100, radio: 70, subs: true, cam: 100, inv: false, vib: true, keys: true }, save.set || {});
// three saved games ("my saves"): the game you play lives in SAVE_KEY and is mirrored into its slot; settings, your
// name and the graphics level are shared by all of them. An online game is a fresh game that is never saved.
const GLOBAL_KEYS = ['set', 'nick', 'sound', 'quality', 'qualityLocked', 'q2', 'q3', 'q4', 'q5', 'introSeen', 'filmSeen'];
const SLOTS = 3, LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
let activeSlot = +(LS.get('zula-slot-active') || 0);
if (!activeSlot) { activeSlot = 1; LS.set('zula-slot-active', '1'); if (save.started) LS.set('zula-slot-1', JSON.stringify(save)); }   // first time: today's game becomes save 1
const readSlot = n => { try { return JSON.parse(LS.get('zula-slot-' + n) || 'null'); } catch (e) { return null; } };
let onlineMode = false, offlineSave = null;
function persist() {
  try {
    if (onlineMode) { if (offlineSave) { for (const k of GLOBAL_KEYS) offlineSave[k] = save[k]; localStorage.setItem(SAVE_KEY, JSON.stringify(offlineSave)); } return; }
    const j = JSON.stringify(save); localStorage.setItem(SAVE_KEY, j); if (save.started) localStorage.setItem('zula-slot-' + activeSlot, j);
  } catch (e) { }
}

// ---------------- events ----------------
const handlers = {};
const G = window.G = {
  save, persist, IS_TOUCH,
  on(e, f) { (handlers[e] = handlers[e] || []).push(f); return () => { handlers[e] = handlers[e].filter(x => x !== f); }; },
  emit(e, d) { (handlers[e] || []).slice().forEach(f => { try { f(d); } catch (err) { console.error(err); } }); },
};
// going online: a fresh start (40 shekels, no missions done, your own settings); the saved game stays as it was
G.enterOnline = () => {
  if (onlineMode) return true;
  offlineSave = JSON.parse(JSON.stringify(save)); onlineMode = true; G.onlineMode = true;
  const keep = {}; for (const k of GLOBAL_KEYS) keep[k] = save[k]; keep.char = save.char; keep.outfit = save.outfit; keep.wear = save.wear;
  for (const k of Object.keys(save)) delete save[k]; Object.assign(save, { money: 40, done: {}, trophies: {}, ...keep, introSeen: true });
  return true;
};
// online always starts from a clean page: if a solo game already ran in this tab, reload first and go online from there
G.beforeOnline = act => {
  if (onlineMode) return true;
  if (resumed) { try { sessionStorage.setItem('zula-go-online', JSON.stringify(act)); } catch (e) { } saveNow(); location.reload(); return false; }
  return G.enterOnline();
};
// out of the room: back to your saved game (mid-game: reload, so nothing of the online game leaks into it)
G.onlineLeft = () => {
  if (!onlineMode) return;
  if (playing || resumed) { setTimeout(() => location.reload(), 1500); return; }
  for (const k of GLOBAL_KEYS) offlineSave[k] = save[k]; for (const k of Object.keys(save)) delete save[k]; Object.assign(save, offlineSave); onlineMode = false; G.onlineMode = false; offlineSave = null; menuLabels && menuLabels();
};

// ---------------- renderer / scene ----------------
const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_TOUCH, powerPreference: 'high-performance' });
G.renderer = renderer;
// a weak built-in graphics chip (office computers, older laptops): start on normal quality, not high (once; the settings still win)
if (!save.q5) { save.q5 = 1; try { const gl = renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''; G.gpu = name;
  if (!save.qualityLocked && /Intel|UHD|HD Graphics|Iris|Mali-[GT][0-9]{1,2}\b|Adreno \(TM\) [3-5]|PowerVR|SwiftShader|llvmpipe|Microsoft Basic/i.test(name) && save.quality > 1) save.quality = 1; } catch (e) { } }
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// the sun's shadows are redrawn every other frame (half the shadow cost; at 60 fps the difference can't be seen)
renderer.shadowMap.autoUpdate = false;
function applyQuality() {
  const Q = save.quality, q = Q >= 2;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q >= 2 ? (IS_TOUCH ? 1.5 : 2) : Q === 1 ? (IS_TOUCH ? 1.2 : 1.35) : 1.0) * (typeof resK === 'number' ? resK : 1));
  const sm = Q >= 2 ? 2048 : Q === 1 ? (IS_TOUCH ? 1024 : 1536) : 1024; sun.shadow.mapSize.set(sm, sm); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  document.querySelectorAll('#sQual button').forEach(b => b.classList.toggle('on', +b.dataset.q === Q));
  if (q && !composer) {
    // multisampled (MSAA) render target on computers: smooth edges, no crawling stairs on rooftops and poles
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: IS_TOUCH ? 0 : 4 }));
    composer.addPass(new RenderPass(scene, camera));
    // ambient occlusion: soft darkening where surfaces meet (under cars, corners, between people and walls)
    ao = new GTAOPass(scene, camera, Math.round(innerWidth / 2), Math.round(innerHeight / 2));
    ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.2, scale: 1.0, samples: 8 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
    ao.blendIntensity = 0.9; composer.addPass(ao);
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.35, 0.55, 0.82); composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); if (ao) ao.setSize(Math.round(innerWidth * renderer.getPixelRatio() / 2), Math.round(innerHeight * renderer.getPixelRatio() / 2)); }
  fpsLog.length = 0;
}
let composer = null, bloom = null, ao = null; const fpsLog = []; G.applyQ = () => applyQuality();
let shadowTick = 0, sunShadow = true;
// ---- draw distance: the town is ~1 km across; whole districts beyond the haze are not drawn at all (they are hidden by
// the fog anyway). This cuts draw calls by more than half. Each quality level sees a little further.
const CULL_R = () => menuMode ? 330 : me.interior ? 140 : save.quality >= 2 ? 330 : save.quality === 1 ? 260 : 200;
let cullList = null, cullT = 0;
function buildCull(dyn) {
  cullList = []; const skip = new Set([sky, stars, moon, ...clouds]); const b = new THREE.Box3(), sp = new THREE.Sphere();
  for (const o of scene.children) { if (skip.has(o) || dyn.has(o) || o.isLight || o.isCamera || !o.visible) continue; b.makeEmpty(); b.setFromObject(o); if (b.isEmpty()) continue; b.getBoundingSphere(sp); if (sp.radius > 170) continue; cullList.push({ o, x: sp.center.x, z: sp.center.z, r: sp.radius }); }
  G.cullN = cullList.length;
  // sharper ground, roads and walls at a slant (anisotropic filtering): no shimmering stripes on the floor tiles, plaster and asphalt
  const an = Math.min(renderer.capabilities.getMaxAnisotropy(), IS_TOUCH ? 4 : 8), seen = new Set();
  scene.traverse(o => { if (!o.isMesh || !o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap']) { const t = m[k]; if (t && t.image && !seen.has(t) && (t.anisotropy || 1) < an) { seen.add(t); t.anisotropy = an; t.needsUpdate = true; } } });
}
function stepCull(dt) {
  if ((cullT -= dt) > 0) return; cullT = 0.25;
  { const cx = camera.position.x, cz = camera.position.z; for (const c of cars) carLod(c.mesh, Math.hypot(c.x - cx, c.z - cz)); for (const c of traffic) carLod(c.mesh, Math.hypot(c.x - cx, c.z - cz)); }
  if (!cullList) return; const R = CULL_R(); const px = camera.position.x, pz = camera.position.z;   // from the camera: the menu shows its own corner of the world
  for (const c of cullList) { if (!c.o.parent) continue; const v = Math.hypot(c.x - px, c.z - pz) - c.r < R; if (c.o.visible !== v) c.o.visible = v; }
}
// ---- dynamic resolution: if the frame rate drops (a weak graphics card, a hot phone), draw a little less sharp instead of stuttering;
// it comes back up when there is room. Checked once a second, in small steps.
let resK = 1, resT = 0, resAcc = 0, resN = 0;
function stepRes(dt) {
  resAcc += dt; resN++; if ((resT += dt) < 1) return; const avg = resAcc / resN; resT = resAcc = resN = 0;
  const was = resK; if (avg > 1 / 45) resK = Math.max(0.62, resK - 0.08); else if (avg < 1 / 57) resK = Math.min(1, resK + 0.04);
  if (Math.abs(was - resK) > 1e-3) { const base = Math.min(window.devicePixelRatio || 1, save.quality >= 2 ? (IS_TOUCH ? 1.5 : 2) : save.quality === 1 ? (IS_TOUCH ? 1.2 : 1.35) : 1.0); renderer.setPixelRatio(base * resK); resize(); }
}
function draw() { if (((shadowTick = (shadowTick + 1) % 2) === 0 || menuMode) && sunShadow) renderer.shadowMap.needsUpdate = true; if (save.quality >= 2 && composer) composer.render(); else renderer.render(scene, camera); }
// automatic quality: if high quality can't hold ~35fps for 6s, step down once
function watchFps(dt) {
  if (!save.quality || save.qualityLocked) return;
  fpsLog.push(dt); if (fpsLog.length < 240) return;
  const avg = fpsLog.reduce((a, b) => a + b, 0) / fpsLog.length; fpsLog.length = 0;
  if (avg > 1 / 38 && ao && ao.enabled && save.quality >= 2) { ao.enabled = false; return; }   // first just drop the ambient occlusion (it draws the whole scene a second time)
  if (avg > 1 / 38) { save.quality = Math.max(0, save.quality - 1); persist(); applyQuality(); G.toast && G.toast('⚙️ הורדתי את איכות הגרפיקה כדי שהמשחק ירוץ חלק (אפשר לשנות בהגדרות)'); }
}
const scene = new THREE.Scene();
const _sd = new THREE.Vector3(), _sr = new THREE.Vector3(), _su = new THREE.Vector3(), _sc = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 500);   // near 0.2 (not 0.08): 2.5x the depth precision, no flickering surfaces in the distance
const hemi = new THREE.HemisphereLight('#bcd2ff', '#6b5a3a', 1.1); scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff1d6', 2.6); sun.castShadow = true;
sun.shadow.camera.left = -45; sun.shadow.camera.right = 45; sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45; sun.shadow.camera.far = 260; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun); scene.add(sun.target);
scene.fog = new THREE.Fog('#c9d6e6', 90, 420);
const ENV = { room: (() => { const pm = new THREE.PMREMGenerator(renderer); const t = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); return t; })(), day: outdoorEnv(renderer, false), night: outdoorEnv(renderer, true) };
scene.environment = ENV.day; scene.environmentIntensity = 0.35;
// sky dome
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color('#4f86d6') }, bot: { value: new THREE.Color('#dfe9f5') }, glow: { value: new THREE.Color('#ffb36b') }, sunDir: { value: new THREE.Vector3(0, 1, 0) } },
  vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: 'uniform vec3 top,bot,glow,sunDir; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.15,0.,1.); vec3 c = mix(bot,top,h); float s = max(0.,dot(vP,normalize(sunDir))); c += glow*pow(s,8.)*0.6 + vec3(1.,.95,.8)*pow(s,400.)*2.; gl_FragColor = vec4(c,1.); }' });
const sky = new THREE.Mesh(new THREE.SphereGeometry(460, 24, 16), skyMat); scene.add(sky);
const starG = new THREE.BufferGeometry(); { const p = []; for (let i = 0; i < 900; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 1.3 + 0.12; p.push(Math.cos(a) * Math.cos(e) * 650, Math.sin(e) * 650, Math.sin(a) * Math.cos(e) * 650); } starG.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
const stars = new THREE.Points(starG, new THREE.PointsMaterial({ color: '#fff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false })); scene.add(stars);
// soft clouds
const cloudTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); for (let i = 0; i < 18; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.save(); x.translate(50 + Math.random() * 156, 50 + Math.random() * 40); const r = 26 + Math.random() * 30; x.scale(r, r * 0.7); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const clouds = Array.from({ length: 14 }, (_, i) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false })); const a = i / 14 * Math.PI * 2 + Math.random(); const r = 220 + Math.random() * 260; sp.userData = { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 110 + Math.random() * 90 }; const k = 90 + Math.random() * 90; sp.scale.set(k, k * 0.45, 1); scene.add(sp); return sp; });
const moon = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 12), new THREE.MeshBasicMaterial({ color: '#f4f1e0', fog: false })); scene.add(moon);
// a few real lights that follow the player at night (street lamps nearby)
const fill = new THREE.PointLight('#b9c8ff', 0, 14, 1.2); scene.add(fill);
const lampLights = [0, 1, 2].map(() => { const L = new THREE.PointLight('#ffc56b', 0, 22, 1.5); scene.add(L); return L; });

// ---------------- state ----------------
let W = null;                     // world
const chars = {};                 // id -> character instance (friends/NPC in the world)
const cars = [];                  // drivable + parked
let traffic = [];
let chaser = null;                // Kaplinsky's Skoda
const eggs = [], splats = [];
const me = G.me = { id: 'me', char: save.char, x: PLACES.zula.x, y: 0, z: PLACES.zula.z, vy: 0, yaw: Math.PI, speed: 0, car: null, interior: null, eggs: 12, ch: null, ground: true, powerCd: 0, powerT: 0, run: false, dead: 0 };
G.wanted = { v: 0, k: 0, kCool: 0, vCool: 0 };
let gameTime = 16.5;              // hours
let timeScale = 1 / 75;           // game hours per real second (24 min day)
let playing = false, paused = false, inMini = false, menuMode = true, ambT = 20;
let camYaw = Math.PI, camPitch = 0.28, camDist = 4.6, camDistT = 4.6;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
const OS = (x, z, ry) => { const [a, b] = remap(x, z); return { x: a, z: b, ry: remapYaw(x, z, ry) }; };
const outside = { zula: OS(-2.4, 29.6, Math.PI), after: OS(2.4, 31.4, Math.PI), keydar: OS(95, 132.2, Math.PI), tsuf: OS(0, -126.8, 0) };

// ---------------- UI helpers ----------------
let toastT = 0;
G.toast = (t, ms = 2600) => { const e = $('toast'); e.textContent = t; e.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => e.style.opacity = 0, ms); };
G.big = (t, s = '', ms = 2600) => { $('bigT').textContent = t; $('bigS').textContent = s; $('big').classList.remove('hide'); clearTimeout(G._bigT); G._bigT = setTimeout(() => $('big').classList.add('hide'), ms); };
G.setObjective = (t, sub = '') => { $('obj').classList.toggle('hide', !t); $('objTxt').textContent = t || ''; $('objSub').textContent = sub; };
G.timerSec = null; G.timer = s => { G.timerSec = s; }; G.timerOff = () => { G.timerSec = null; $('timer').textContent = ''; };
G.waypoint = null; G.setWaypoint = w => { G.waypoint = w; };
G.money = n => { save.money = Math.max(0, save.money + n); persist(); $('money').textContent = '₪' + save.money; if (n > 0) SFX.coin(); };
G.setTime = h => { gameTime = h; };
G.getTime = () => gameTime;
G.trophy = (id, name) => { if (save.trophies[id]) return; save.trophies[id] = name; statEv('trophy/' + id, 'גביע: ' + name); persist(); G.toast('🏆 גביע חדש: ' + name, 3500); SFX.ok(); };
const subsEl = $('subs');
function subtitle(name, text, col, ms, key) { if (save.set && !save.set.subs) return; if (key) for (const o of [...subsEl.children]) if (o.dataset.key === key) o.remove(); const d = document.createElement('div'); if (key) d.dataset.key = key; d.innerHTML = `<b style="color:${col}"></b> <span></span>`; d.children[0].textContent = name + ':'; d.children[1].textContent = text; subsEl.appendChild(d); while (subsEl.children.length > 3) subsEl.firstChild.remove(); setTimeout(() => d.remove(), ms); }
// who is speaking: find the 3D character for a cast id (player, remote player, or NPC)
function speakerChar(who) {
  if (me.char === who && me.ch) return me.ch;
  for (const r of Net.remotes.values()) if (r.char === who && r.ch) return r.ch;
  return chars[who] || null;
}
G.stat = statEv; initStats();
// one conversation at a time: a line that is said "by the way" (opt.amb: friends chatting, a remark on arrival, a
// greeting from afar) is skipped while someone else is talking; a line that answers the player cuts such a remark
// short instead of talking over it, and waits for the line before it to end.
const FLOOR = { until: 0, chan: null, amb: false };
const floorBusy = () => performance.now() < FLOOR.until;
G.floorBusy = floorBusy;
G.say = async (lineId, opt = {}) => {
  const L = LINES[lineId]; if (!L) return 0; const [who, text] = L;
  const chan0 = opt.ch || 'who_' + who;
  if (floorBusy() && FLOOR.chan !== chan0) {
    if (opt.amb) return null;   // skipped: somebody is already talking
    if (FLOOR.amb) { stopChannel(FLOOR.chan); FLOOR.until = 0; }
    else { const wait = Math.min(4000, FLOOR.until - performance.now()); if (wait > 0) await new Promise(r => setTimeout(r, wait + 150)); }
  }
  FLOOR.until = performance.now() + Math.max(1200, text.length * 70); FLOOR.chan = chan0; FLOOR.amb = !!opt.amb;
  const ch = speakerChar(who); const info = CAST[who] || NPC[who] || { name: who, col: '#fff' };
  let pan; if (ch && !opt.flat) { const p = ch.root.position; const dx = p.x - camera.position.x, dz = p.z - camera.position.z; const r = Math.cos(camYaw) * dx - Math.sin(camYaw) * dz; pan = clamp(-r / 12, -0.8, 0.8); }
  const chan = opt.ch || 'who_' + who;   // one person never talks over themselves
  const dur = await playLine(lineId, lv => { if (ch) ch.talkLevel = lv; }, { pan, ch: chan });
  if (FLOOR.chan === chan) FLOOR.until = performance.now() + (dur ? dur * 1000 : Math.max(1200, text.length * 70)) + 250;
  if (!opt.noSub && dur) subtitle(info.name, text, info.col || '#fff', Math.max(1800, dur * 1000 + 600), chan);
  return dur;
};
G.wait = s => new Promise(r => setTimeout(r, s * 1000));

// ---------------- loading ----------------
// the bar fills smoothly: each stage sets where it is and where the next stage starts, and between them it keeps creeping forward
const LD = { base: 0, cap: 0.1, t0: performance.now(), shown: 0, txt: '' };
function progress(p, t, next) { LD.base = Math.max(LD.shown, p); LD.cap = next ?? Math.min(1, p + 0.1); LD.t0 = performance.now(); if (t) LD.txt = t; }
(function ldTick() {
  const el = $('loadBar'); if (!el || $('load').classList.contains('hide')) return;
  const k = 1 - Math.exp(-(performance.now() - LD.t0) / 2500), target = LD.base >= 1 ? 1 : LD.base + (LD.cap - LD.base) * 0.92 * k;
  LD.shown += (target - LD.shown) * (LD.base >= 1 ? 0.2 : 0.08); if (LD.base >= 1 && LD.shown > 0.995) LD.shown = 1;
  el.style.width = (LD.shown * 100).toFixed(1) + '%'; $('loadTxt').textContent = LD.txt + '  ' + Math.floor(LD.shown * 100) + '%';
  requestAnimationFrame(ldTick);
})();
const loadDone = () => new Promise(r => { const w = () => LD.shown >= 1 ? r() : requestAnimationFrame(w); w(); });

const TIPS = ['טיפ: "ג\'ייק" עונה על הכל. יש לו כפתור משלו.', 'טיפ: בפיצוצייה יש תבנית ביצים ב־₪10.', 'טיפ: אחרי 22:00 ורדה ישנה. רעש ליד הזולה מעיר אותה.', 'טיפ: קפלינסקי נוסע בסקודה לבנה. באפטר הוא לא מוצא אותך.', 'טיפ: הכפתור הצהוב פותח את הכוח המיוחד של כל אחד.', 'טיפ: בנוקיה יש משימות. ב־ICQ יש את סוויטי.'];
let tipI = 0; const tipT = setInterval(() => { const e = $('loadTip'); if (e) e.textContent = TIPS[tipI++ % TIPS.length]; }, 1800);
async function boot() {
  $('loadTip').textContent = TIPS[tipI++];
  { const wall = $('loadWall'); if (wall) for (let k = 0; k < 40; k++) { const im = document.createElement('img'); im.src = 'heads/' + PLAYABLE[(k * 5) % PLAYABLE.length] + '.webp'; im.alt = ''; im.decoding = 'async'; wall.appendChild(im); } }
  progress(0.04, 'מורידים את הפרצופים של החבר׳ה…', 0.1);
  // the faces are the big download (the first time only): count them in, so the bar never looks stuck
  window.__ldHead = (n, of) => { const f = n / of; LD.base = Math.max(LD.base, 0.04 + 0.33 * f); LD.cap = Math.min(0.4, LD.base + 0.04); LD.t0 = performance.now(); LD.txt = `מורידים את הפרצופים של החבר׳ה… (${n} מתוך ${of})`; };
  setTimeout(() => { if (LD.shown < 0.4) { clearInterval(tipT); $('loadTip').textContent = 'הפעם הראשונה לוקחת קצת זמן (כ־15MB). מהפעם הבאה זה נטען מהר.'; } }, 9000);
  await Promise.all([loadHeads('heads/'), loadBodies()]);
  progress(0.4, 'בונים את פתח תקווה…', 0.7);
  await new Promise(r => setTimeout(r, 30));
  W = G.world = buildWorld(scene); placeStereos(scene, W); homeExtras2(scene, W); attachGrid(W.colliders);
  progress(0.7, 'מסדרים את הספה בזולה…', 0.9);
  await new Promise(r => setTimeout(r, 30));
  spawnFriends(); spawnClub(); spawnCars(); spawnPeds(); spawnCats();
  traffic = makeTraffic(scene, IS_TOUCH ? 11 : 22, PLACES.zula.x, PLACES.zula.z);   // busier streets
  // two patrol cars in the traffic and the police helicopter over the town
  for (let k = 0; k < 2; k++) { const c = makePolice(); if (placeTraffic(c, PLACES.zula.x, PLACES.zula.z, 40, 170)) { scene.add(c.mesh); traffic.push(c); } }
  heli = makeHeli(); heli.x = PLACES.zula.x + 200; heli.z = PLACES.zula.z; scene.add(heli.g, heli.cone, heli.spot);
  progress(0.9, 'מחממים את הגחלים…', 1);
  G.Missions = Missions; Missions.init(G); initPhone(G); Mini.init(G); Net.init(G); Party.init(G, Net); setupChat();
  applyQuality(); resize();
  progress(0.95, 'מכינים את הגרפיקה…', 1);
  try { await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 6000))]); } catch (e) { }
  buildMenu(); buildMiniMap();
  $('money').textContent = '₪' + save.money;
  progress(1, 'מוכנים!'); clearInterval(tipT);
  // wanted icons: slippers for Varda, badges for Kaplinsky
  const slipper = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 3c3 0 5 2.5 5 6v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9c0-3.5 1-6 3-6z"/><path d="M4.5 9.5h7" stroke="#1b1530" stroke-width="2"/></svg>';
  const badge = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 15.4 6.8 18.1l1-5.8L3.5 8.2l5.9-.9z"/></svg>';
  $('mV').innerHTML = slipper.repeat(5); $('mK').innerHTML = badge.repeat(5);
  // a button to come in: that tap is what lets the browser play the theme music right away, on the character screen
  // the bar runs all the way to 100%, holds a moment, and fades straight into the menu. The first tap anywhere turns the sound on
  const enter = () => { $('load').classList.add('hide'); $('load').style.opacity = ''; showMenu(); if (!save.filmSeen && !location.search.includes('fastdt')) playFilm(false); };
  const firstTap = () => { initAudio(); if (!playing) themePlay(); removeEventListener('pointerdown', firstTap, true); removeEventListener('keydown', firstTap, true); };
  addEventListener('pointerdown', firstTap, true); addEventListener('keydown', firstTap, true);
  if (location.search.includes('fastdt')) setTimeout(enter, 250);
  else { await loadDone(); $('loadTxt').textContent = 'מוכנים! 100%'; await new Promise(r => setTimeout(r, 550)); $('load').style.transition = 'opacity .55s'; $('load').style.opacity = '0'; await new Promise(r => setTimeout(r, 560)); enter(); }
  requestAnimationFrame(loop);
  { let go = null; try { go = JSON.parse(sessionStorage.getItem('zula-go-online') || 'null'); sessionStorage.removeItem('zula-go-online'); } catch (e) { }
    if (go) setTimeout(() => { if (go.a === 'host') Net.host(); else if (go.code) Net.join(go.code); }, location.search.includes('fastdt') ? 600 : 900); }
  const code = (location.hash.match(/^#join-([A-Z0-9]{4})$/i) || [])[1];
  if (code) { G.showOnlineMenu ? G.showOnlineMenu(true) : $('online').classList.remove('hide'); $('code').value = code.toUpperCase(); history.replaceState(null, '', location.pathname + location.search);
    // the invite link takes you straight into the room (a name is optional: your character's name is used)
    const go = () => { if (!$('menu') || playing) return; $('btnJoin').click(); }; setTimeout(go, location.search.includes('fastdt') ? 600 : 900); }
}

// ---------------- friends / NPCs ----------------
const FRIEND_SPOTS = {
  barak: 'zula_barak', atias: 'zula_atias', varda: 'varda_kitchen', keydar: 'keydar_home', shlompi: 'after_cogumelo',
  gili: { x: 66, z: -11.5, ry: -0.6 }, cogumelo: { x: -93, z: 50, ry: 1.5, emote: 'ginga' }, sapo: { x: -97.5, z: 51, ry: -1.6, emote: 'ginga' },
  sagy: { x: -92, z: -105.6, ry: 0.4 }, idan: { x: -98, z: -105.6, ry: -0.4 }, rico: { x: -96.2, z: -72.3, ry: -0.5 }, shimesh: { x: -17.5, z: -10.6, ry: Math.PI },
  pesach: { x: 1298, z: 1.5, ry: Math.PI, emote: 'dance' }, omer: { x: 1302, z: 1.2, ry: Math.PI, emote: 'dance' },
  ronen: 'ronen', itche: 'itche', ortal: 'ortal', shalom: 'pitz', izzy: { x: -88.5, z: -106, ry: -0.3 },
};
// the club is full: a DJ behind the decks and people dancing (only animated while you are inside)
const clubbers = [];
function spawnClub() {
  const I = W.interiors.tsuf; if (!I) return;
  const dj = makeCharacter('ped3'); dj.root.position.set(I.x, 0, I.z - 6.5); dj.root.rotation.y = 0; scene.add(dj.root); dj.doEmote('dj', 1e6); clubbers.push(dj);
  const spots = [[-3, 0.5], [3.2, 0.2], [-1.6, 2.6], [1.8, 2.8], [-4.2, 3.2], [4.4, 3.4], [0.2, 4.6], [-2.8, -1.8], [2.9, -1.9]];
  spots.forEach(([dx, dz], k) => { const c = makeCharacter('ped' + (k % 6)); c.root.position.set(I.x + dx, 0, I.z + dz); c.root.rotation.y = Math.atan2(-dx, -5 - dz) + (k % 3 - 1) * 0.4; scene.add(c.root); c.doEmote('dance', 1e6); c.t = k * 0.37; clubbers.push(c); });
}
function stepClub(dt) {
  const t = performance.now() / 1000, r = me.interior;
  if (r === 'after' && W.afterParty) { W.afterParty.light.intensity = 3 + Math.sin(t * 5) * 1.5; W.afterParty.light.color.setHSL((t * 0.15) % 1, 0.8, 0.6); W.afterParty.bulbs.forEach((b, i) => b.material.emissiveIntensity = 1 + (Math.sin(t * 3 + i) > 0 ? 1.4 : 0)); }
  if (r === 'keydar' && W.keydarFan) W.keydarFan.rotation.y += dt * 5;
  if (r !== 'tsuf') { for (const c of clubbers) c.root.visible = false; return; }
  for (const c of clubbers) { c.root.visible = true; c.update(dt, 0, {}); }
  const S = W.clubSpin; if (S) { S.ball.rotation.y += dt * 0.8; S.lasers.rotation.y = Math.sin(t * 0.7) * 0.6; S.lasers.children.forEach((b, i) => b.rotation.x = -1.15 + Math.sin(t * 1.3 + i) * 0.25);
    const beat = Math.floor(t * 2.3); S.tiles.forEach((m, i) => { m.material.emissive.setHSL(((i * 7 + beat * 3) % 10) / 10, 1, 0.5); m.material.emissiveIntensity = (i + beat) % 3 === 0 ? 1.4 : 0.25; }); }
}
function spawnFriends() {
  for (const [id, spot] of Object.entries(FRIEND_SPOTS)) {
    let s = typeof spot === 'string' ? W.npcSpots[spot] : spot; if (!s) continue;
    if (typeof spot !== 'string') { const [x, z] = remap(s.x, s.z); s = { ...s, x, z, ry: remapYaw(s.x, s.z, s.ry || 0) }; }
    const ch = makeCharacter(id); ch.root.position.set(s.x, 0, s.z); ch.root.rotation.y = s.ry || 0;
    ch.home = { x: s.x, z: s.z, ry: s.ry || 0, sit: !!s.sit, emote: s.emote }; ch.sit = !!s.sit;
    scene.add(ch.root); chars[id] = ch;
  }
  G.chars = chars;
}
// the sidewalks are flush with the street (curbs are drawn), so the ground is flat
function groundY(x, z) { return 0; }
G.groundY = groundY;
// ---------------- pedestrians: a few strangers walking the sidewalks near the player ----------------
const peds = []; G.peds = peds; G.extraCars = [];
const PED_SHOUT = [['s_crazy', 'יא מטורף!'], ['s_what', 'מה אתה עושה?!'], ['s_police', 'אני מתקשר למשטרה!'], ['s_eggs', 'ביצים?! ברצינות?'], ['s_mom', 'אמא שלך יודעת?']];
// pedestrians walk the sidewalks of the real streets (along the road graph), turning at the corners
function pedPose(p) { const e = p.e, s = p.dir > 0 ? p.s : e.L - p.s; const q = pointAt(e, s); const off = (e.road.w / 2 + 2.2) * p.side; return { x: q.x - q.dz * off, z: q.z + q.dx * off, fx: q.dx * p.dir, fz: q.dz * p.dir }; }
function placePed(p, near) {
  const pl = G.player(); const s = streetSpot(pl.x, pl.z, near ? 12 : 45, near ? 60 : 85, false); if (!s) { p.ch.root.visible = false; return; }
  Object.assign(p, { e: s.e, dir: s.dir, s: s.dir > 0 ? s.s : s.e.L - s.s, side: Math.random() < 0.5 ? 1 : -1, speed: 1.1 + Math.random() * 0.5, flee: 0, pause: 0, asked: [], talks: 0, ansAlt: undefined, busy: false });
  const q = pedPose(p); p.x = q.x; p.z = q.z; p.ch.root.visible = true; p.ch.root.position.set(p.x, 0, p.z);
}
function spawnPeds() {
  const n = IS_TOUCH ? 6 : 10;
  for (let i = 0; i < n; i++) { const id = 'ped' + (i % 6); const ch = makeCharacter(id); ch.root.visible = false; scene.add(ch.root); const p = { id: 'p' + i, ch, fem: i % 6 === 2 || i % 6 === 4 }; peds.push(p); }
}
const FAR_R = IS_TOUCH ? 50 : 75;
function setFar(ch, far) {   // hides a character's model without touching root.visible (which other code uses as "active")
  if (ch._far === far) return; ch._far = far;
  if (far) { ch._farKeep = ch.root.children.filter(c => c.visible); ch._farKeep.forEach(c => c.visible = false); }
  else { (ch._farKeep || []).forEach(c => c.visible = true); ch._farKeep = null; }
}
function stepPeds(dt) {
  if (!peds.length) return; const pl = G.player();
  for (const p of peds) {
    if (me.interior) { p.ch.root.visible = false; continue; }
    if (!p.ch.root.visible || Math.hypot(p.x - pl.x, p.z - pl.z) > 95) { placePed(p, !p.placed); p.placed = true; continue; }
    let sp = p.speed;
    if (p.flee > 0) { p.flee -= dt; sp = 4.2; }
    else if (p.pause > 0) { p.pause -= dt; sp = 0; }
    else if (Math.random() < dt * 0.02) p.pause = 2 + Math.random() * 3;
    // step along the sidewalk; at the corner continue into a random street (or turn back)
    p.s += sp * dt;
    if (p.s > p.e.L) { const left = p.s - p.e.L; const n = nextEdge(p.e, p.dir, false); const old = { e: p.e, dir: p.dir, side: p.side }; p.e = n.e; p.dir = n.dir; p.s = left;
      if (n.e !== old.e) { let bs = p.side, bd = 1e9; for (const sd of [1, -1]) { p.side = sd; const t = pedPose(p); const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < bd) { bd = d; bs = sd; } } p.side = bs;
        if (bd > 12) { p.e = old.e; p.dir = -old.dir; p.side = old.side; } } }   // the only way on is across the road: turn back instead
    const q = pedPose(p); p.x += (q.x - p.x) * Math.min(1, dt * 6); p.z += (q.z - p.z) * Math.min(1, dt * 6);
    const r = p.ch.root; r.position.set(p.x, 0, p.z);
    const want = Math.atan2(q.fx, q.fz);
    if (p.faceT > 0) p.faceT -= dt; else r.rotation.y += angDiff(r.rotation.y, want) * Math.min(1, dt * 6);
    const d = Math.hypot(p.x - pl.x, p.z - pl.z);
    if (me.car && d < 2.4 && Math.abs(me.car.speed) > 2 && p.flee <= 0) { p.flee = 3; p.dir = -p.dir; p.s = p.e.L - p.s; if (Math.random() < 0.5) pedSay(p, 's_road', 'תסתכל על הכביש!', 2.2); else pedSay(p, 's_nuts', 'תיזהר, יא משוגע!', 2.2); }
    setFar(p.ch, d > FAR_R); if (d < 55) p.ch.update(dt, sp, {});
  }
}
function pedHit(p) {
  p.ch.doEmote('hands', 1); p.flee = 4; p.pause = 0; { const q = pedPose(p); if ((p.x - G.player().x) * q.fx + (p.z - G.player().z) * q.fz < 0) { p.dir = -p.dir; p.s = p.e.L - p.s; } }
  { const [k, t] = PED_SHOUT[Math.floor(Math.random() * PED_SHOUT.length)]; pedSay(p, k, t, 2.4); }
  bumpWanted('k', 0.3);
}
// floating speech bubble above a character's head
const bubbles = [];
G.bubble = (ch, text, dur = 2.6) => {
  if (!ch) return;
  // one bubble per person, at most two on screen, and a bubble near another one sits higher so they don't cover each other
  for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].ch === ch) { const b = bubbles[i]; b.ch.root.remove(b.sp); b.sp.material.map.dispose(); bubbles.splice(i, 1); }
  while (bubbles.length >= 2) { const b = bubbles.shift(); b.ch.root.remove(b.sp); b.sp.material.map.dispose(); }
  const wp = ch.root.getWorldPosition(new THREE.Vector3()); let lift = 0; for (const b of bubbles) { const q = b.ch.root.getWorldPosition(new THREE.Vector3()); if (q.distanceTo(wp) < 4 && !b.lift) lift = 0.75; }  // only two levels: never stacks higher and higher
  // the words are measured and wrapped (at most ~22 letters a line, two or three lines), so nothing is cut at the sides
  const c = document.createElement('canvas'); const x = c.getContext('2d'); const F = 'bold 44px Rubik, Arial'; x.font = F;
  const MAXW = 620, lines = []; { let cur = ''; for (const wd of String(text).split(/\s+/)) { const t2 = cur ? cur + ' ' + wd : wd; if (cur && x.measureText(t2).width > MAXW) { lines.push(cur); cur = wd; } else cur = t2; } if (cur) lines.push(cur); }
  const tw = Math.max(...lines.map(l => x.measureText(l).width)), w = Math.ceil(Math.min(MAXW, tw) + 72), LH = 52, bh = 36 + lines.length * LH, H = bh + 30;
  c.width = w; c.height = H; x.font = F; x.fillStyle = 'rgba(255,255,255,.95)'; x.strokeStyle = '#1b1530'; x.lineWidth = 6;
  x.beginPath(); x.roundRect(4, 4, w - 8, bh - 4, 30); x.fill(); x.stroke(); x.beginPath(); x.moveTo(w / 2 - 14, bh - 2); x.lineTo(w / 2, H - 4); x.lineTo(w / 2 + 14, bh - 2); x.fill();
  x.fillStyle = '#1b1530'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl';
  lines.forEach((l, i) => { const lw = x.measureText(l).width; if (lw > w - 40) { x.save(); x.translate(w / 2, 4 + 18 + LH * (i + 0.5)); x.scale((w - 40) / lw, 1); x.fillText(l, 0, 0); x.restore(); } else x.fillText(l, w / 2, 4 + 18 + LH * (i + 0.5)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, transparent: true })); sp.renderOrder = 10; const k = 0.0056; sp.scale.set(w * k, H * k, 1); sp.center.y = 0; sp.position.y = 2.1 + lift;
  ch.root.add(sp); bubbles.push({ sp, t: dur, ch, lift, base: 2.1 + lift });
};
const _bv = new THREE.Vector3(), _bw = new THREE.Vector3();
// keep a bubble inside the screen: if its spot is above the top edge (close camera), slide it down toward the head
function fitBubble(b) {
  const r = b.ch.root, sy = r.scale.y || 1; let y = b.base;
  const ndc = h => { _bv.set(0, h, 0); r.localToWorld(_bv); return _bv.project(camera).y; };
  const hg = b.sp.scale.y, top = 0.95;   // the bubble stands on its tail tip at y: its top edge is hg higher
  if (ndc(y + hg) > top) { const lo = 1.9; const a = ndc(lo + hg), c = ndc(y + hg); y = c - a > 1e-4 ? Math.max(lo, lo + (y - lo) * (top - a) / (c - a)) : lo; }
  b.sp.position.y = y;
  // and sideways: near the left or right edge the bubble slides in (its anchor moves) so the words are never cut off
  _bv.set(0, y + hg / 2, 0); r.localToWorld(_bv); _bw.copy(_bv); const cx = _bv.project(camera).x;
  _bv.set(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(b.sp.scale.x * sy / 2).add(_bw); const half = Math.abs(_bv.project(camera).x - cx) || 0.01;
  b.sp.center.x = cx - half < -0.96 ? 0.5 - (-0.96 - (cx - half)) / (2 * half) : cx + half > 0.96 ? 0.5 + (cx + half - 0.96) / (2 * half) : 0.5;
}
function stepBubbles(dt) { for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; fitBubble(b); b.t -= dt; b.sp.material.opacity = Math.min(1, b.t * 3); if (b.t <= 0) { b.ch.root.remove(b.sp); b.sp.material.map.dispose(); bubbles.splice(i, 1); } } }
// friends (and Varda, Ronen...) say something when you walk up to them, now and then
const barkCd = {}, lastBark = {}; let barkT = 6, barkIdx = {};
function stepBarks(dt) {
  barkT -= dt; if (barkT > 0 || talkOpen || inMini || paused || me.car || floorBusy()) return; barkT = 1;
  for (const [id, ch] of Object.entries(chars)) {
    if (!ch.allowed || ch.busy || banterOn || !ch.root.visible || !CATCH[id] || (barkCd[id] || 0) > performance.now()) continue;
    const p = ch.root.getWorldPosition(new THREE.Vector3()); if (Math.hypot(p.x - me.x, p.z - me.z) > 3.6) continue;
    const L = CATCH[id]; const i = barkIdx[id] = ((barkIdx[id] ?? Math.floor(Math.random() * L.length)) + 1) % L.length;
    barkCd[id] = performance.now() + 45000; barkT = 14; ch.root.rotation.y = Math.atan2(me.x - p.x, me.z - p.z); lastBark[id] = { line: L[i], t: performance.now() }; G.say(L[i], { amb: true }); return;
  }
}
function refreshFriendVisibility() {
  const taken = new Set([me.char, ...[...Net.remotes.values()].map(r => r.char)]);
  for (const [id, ch] of Object.entries(chars)) { ch.allowed = !taken.has(id) && !ch.hidden; ch.root.visible = ch.allowed; }
}
G.refreshFriendVisibility = refreshFriendVisibility;

// ---------------- cars ----------------
function addCar(type, x, z, yaw, o = {}) { const c = makeCar(type, x, z, yaw, o); scene.add(c.mesh); cars.push(c); return c; }
function spawnCars() {
  const at = (type, x, z, yaw, o) => { const [a, b] = remap(x, z); return addCar(type, a, b, remapYaw(x, z, yaw), o); };
  at('subaru', -105, -44, Math.PI, { id: 'subaru' });
  at('rover', -14, 14.5, Math.PI / 2, { id: 'rover' });
  at('jeep', 84, 11.5, -Math.PI / 2, { id: 'jeep' });
  at('uno', 30, 13.5, Math.PI / 2, { id: 'uno', col: '#e8c13a' });
  at('van', 58, -24, 0, { id: 'van2', col: '#d9dde2' });
  at('uno', 150, 22, Math.PI / 2, { col: '#c94b2b' });
  at('rover', -60, 92, 0, { col: '#5a6b7a' });
  G.cars = cars;
}
G.carById = id => cars.find(c => c.id === id) || traffic.find(c => c.id === id);
G.spawnChaser = () => {
  if (chaser) return chaser; const p = me.car || me;
  // appear ~55m away on the nearest road (close enough that he really chases you before you can lose him)
  const a = Math.random() * Math.PI * 2; let x = p.x + Math.cos(a) * 55, z = p.z + Math.sin(a) * 55;
  x = clamp(x, B.x0 + 10, B.x1 - 10); z = clamp(z, B.z0 + 10, B.z1 - 10);
  const ne = nearestEdge(x, z); const q = pointAt(ne.e, ne.s); x = q.x; z = q.z;
  chaser = makeCar('skoda', x, z, Math.atan2(q.dx, q.dz), { id: 'skoda', ai: { kind: 'chase' } }); scene.add(chaser.mesh);
  const k = makeCharacter('kaplinsky'); k.sit = true; k.driving = true; chaser.mesh.add(k.root); k.root.position.set(...seatPos('skoda')); fitDriver(k, chaser.mesh); chaser.driverCh = k; chars.kaplinsky = k;
  G.say('kaplinsky_wall'); SFX.whistle();
  return chaser;
};
G.removeChaser = () => { if (!chaser) return; scene.remove(chaser.mesh); chaser.dispose && chaser.dispose(); chaser = null; delete chars.kaplinsky; };
G.chaser = () => chaser;

// ---------------- player ----------------
function setPlayerChar(id) {
  if (me.ch) { scene.remove(me.ch.root); }
  me.char = id; save.char = id; persist();
  me.ch = makeCharacter(id); me.ch.ring.material.opacity = 0.7; scene.add(me.ch.root);
  refreshFriendVisibility();
  Net.sendHello && Net.sendHello();
}
G.setPlayerChar = setPlayerChar;
G.camera = camera; G.PLACES = PLACES; G.roadAt = roadAt; G.cityRoute = cityRoute; G.remap = remap; G.remapYaw = remapYaw;
G.fitDriver = fitDriver; G.enterRoom = k => { const I = W.interiors[k]; G.teleport(I.spawn.x, I.spawn.z, I.spawn.ry, k); };
G.setCam = (yaw, pitch, dist) => { if (yaw != null) camYaw = yaw; if (pitch != null) camPitch = pitch; if (dist != null) { camDistT = camDist = dist; occD = 0; } camManualT = 999; };   // (dev shots)
G.teleport = (x, z, ry = me.yaw, interior = null) => {
  if (me.car) exitCar(true);
  me.x = x; me.z = z; me.y = 0; me.vy = 0; me.yaw = ry; me.interior = interior;
  // never arrive with your nose in a wall: if the way ahead is blocked within 2.5 m, face the most open direction
  if (W && W.colliders) { const free = a => rayBoxHit(x, z, Math.sin(a), Math.cos(a), 12); if (free(ry) < 2.5) { let best = ry, bd = -1; for (let k = 0; k < 16; k++) { const a = ry + k * Math.PI / 8, d = free(a); if (d > bd + 0.3) { bd = d; best = a; } } me.yaw = best; } }
  camYaw = me.yaw; camDistT = interior ? 3.2 : 4.6; camDist = camDistT; occD = 0;
};
G.meCh = () => me.ch;
G.player = () => me.car ? { x: me.car.x, z: me.car.z, car: me.car, interior: me.interior, speed: Math.abs(me.car.speed) } : { x: me.x, z: me.z, car: null, interior: me.interior, speed: me.speed };
G.dist = (x, z) => { const p = G.player(); return Math.hypot(p.x - x, p.z - z); };
function fadeTo(fn) { const f = $('fade'); f.style.opacity = 1; setTimeout(() => { fn(); setTimeout(() => f.style.opacity = 0, 80); }, 360); }
G.fadeTo = fadeTo;

function enterDoor(d) {
  SFX.door();
  fadeTo(() => {
    if (d.to.startsWith('out_')) lastArr = '';
    if (d.to.startsWith('out_home_')) { const o = W.homeOut[d.to.slice(9)]; G.teleport(o.x, o.z, o.ry, null); W.homeLight.intensity = 0; G.emit('exit', d.to.slice(4)); }
    else if (d.to.startsWith('out_')) { const o = outside[d.to.slice(4)]; G.teleport(o.x, o.z, o.ry, null); G.emit('exit', d.to.slice(4)); }
    else { const I = W.interiors[d.to]; G.teleport(I.spawn.x, I.spawn.z, I.spawn.ry, d.to); if (d.to.startsWith('home_')) { W.homeLight.position.set(I.x, 2.2, I.z); W.homeLight.intensity = 13; W.homeLight.color.set(I.lightCol || '#ffe6bf'); } G.emit('enter', d.to); arriveSay(d.to); }
  });
}
// keep the driver's head under the roof: once the seated pose is on, sink the seat (and if needed shrink the driver a touch)
function fitDriver(ch, cm) {
  setTimeout(() => {
    if (ch.root.parent !== cm) return;
    cm.updateMatrixWorld(true); const bx = new THREE.Box3(); for (const o of cm.children) if (o !== ch.root) bx.expandByObject(o); const roofY = bx.max.y;
    const top = new THREE.Box3().setFromObject(ch.root).max.y, over = top - (roofY - 0.07);
    if (over <= 0) return;
    const sink = Math.min(over, 0.22); ch.root.position.y -= sink;
    const rest = over - sink; if (rest > 0) { const k = Math.max(0.86, 1 - rest / 1.3); ch.root.scale.setScalar(k); }
  }, 250);
}
function enterCar(c) {
  if (c.driver || !c.drivable) return; if (c.ai && c.ai.kind === 'traffic') { // carjack, GTA style
    c.ai = null; c.speed = 0; traffic = traffic.filter(t => t !== c); cars.push(c); G.toast('לקחת את הרכב... שהנהג לא ישמע מורדה'); bumpWanted('k', 1);
  }
  me.car = c; c.driver = 'me'; me.ch.sit = true; me.ch.driving = true; c.mesh.add(me.ch.root); me.ch.root.position.set(...seatPos(c.type)); me.ch.root.rotation.set(0, 0, 0); me.ch.root.scale.setScalar(1);
  fitDriver(me.ch, c.mesh);
  camDistT = 8.5; engineSound(true, 0); SFX.door(); G.emit('car-in', c); radioUI(true); setTimeout(() => { if (me.car === c) { radioStart(); radioUI(true); } }, 600);
  G.toast(c.T.name + ' · רדיו: כפתור "כוח" / R', 2200);
}
function exitCar(silent) {
  if (ride) { leaveRide(); return; }
  const c = me.car; if (!c) return; c.driver = null; me.car = null; me.ch.sit = false; me.ch.driving = false; c.mesh.remove(me.ch.root); me.ch.root.scale.setScalar(1); scene.add(me.ch.root);
  me.x = c.x + Math.cos(c.yaw) * -2.2; me.z = c.z - Math.sin(c.yaw) * -2.2; me.y = 0; me.yaw = c.yaw; c.speed *= 0.3;
  pushOut(me, 0.35); camDistT = 4.6; engineSound(false); radioStop(); radioUI(false); if (!silent) SFX.door(); G.emit('car-out', c);
}
G.exitCar = exitCar;
// put the player at a spot in a fresh car (races)
G.giveCar = (type, x, z, yaw) => {
  if (me.interior) G.teleport(outside.zula.x, outside.zula.z, 0, null);
  if (me.car) exitCar(true);
  const c = addCar(type, x, z, yaw, { col: CAST[me.char]?.col }); enterCar(c); camYaw = yaw; return c;
};
G.removeCar = c => { if (!c) return; if (me.car === c) exitCar(true); scene.remove(c.mesh); const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); };

// low things (yard walls, hedges, benches, planters) can be jumped onto and over
const LOW = 1.3;
function supportY(x, z, y) { let s = 0; for (const b of W.colliders.near(x - 0.3, z - 0.3, x + 0.3, z + 0.3)) if (b.h && b.h <= LOW && y >= b.h - 0.35 && pointIn(b, x, z)) s = Math.max(s, b.h); return s; }
function pushOut(p, r) {
  for (const b of W.colliders.near(p.x - r - 1, p.z - r - 1, p.x + r + 1, p.z + r + 1)) {
    if (b.h && b.h <= LOW && (p.y || 0) >= b.h - 0.12) continue;
    const h = circleHit(b, p.x, p.z, r); if (h) { p.x += h.nx * h.pen; p.z += h.nz * h.pen; }
  }
  for (const c of [...cars, ...traffic, ...(chaser ? [chaser] : [])]) {
    if (c === me.car) continue; const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    for (const s of [-1, 0, 1]) { const cx = c.x + fx * s * 1.4, cz = c.z + fz * s * 1.4, R = 1.0 + r; const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d < R && d > 0.001) { p.x = cx + dx / d * R; p.z = cz + dz / d * R; if (Math.abs(c.speed) > 6 && !p.hitT) { p.hitT = 1.2; p.vy = 5; SFX.crash(); G.toast('אאוץ׳!'); } } }
  }
}

// ---------------- input ----------------
const keys = {};
const inp = { x: 0, y: 0, jump: false, run: false };
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return; keys[e.code] = true;
  if (!playing || paused || inMini) { if (e.code === 'Escape' && playing) togglePause(); return; }
  switch (e.code) {
    case 'Space': inp.jump = true; e.preventDefault(); break;
    case 'KeyE': doAction(); break; case 'KeyF': doCar(); break; case 'KeyQ': throwEgg(); break; case 'KeyJ': doJake(); break;
    case 'KeyR': doPower(); break; case 'KeyP': Missions.openPhone(); break; case 'KeyM': openMap(); break; case 'Escape': togglePause(); break;
    case 'KeyV': Net.toggleMic(); break; case 'KeyT': Net.walkie(true); break; case 'KeyH': if (me.car) { SFX.horn(); bumpNoise(0.5); Net.send({ t: 'horn' }); } break;
  }
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'KeyT') Net.walkie(false); });
function keyAxes() { let x = 0, y = 0; if (keys.KeyW || keys.ArrowUp) y += 1; if (keys.KeyS || keys.ArrowDown) y -= 1; if (keys.KeyD || keys.ArrowRight) x += 1; if (keys.KeyA || keys.ArrowLeft) x -= 1; return { x, y }; }
// joystick
const stick = $('stick'), knob = stick.querySelector('i'); let stickId = null, stickC = { x: 0, y: 0 }, stickV = { x: 0, y: 0 };
stick.addEventListener('pointerdown', e => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); const r = stick.getBoundingClientRect(); stickC = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; moveStick(e); });
stick.addEventListener('pointermove', e => { if (e.pointerId === stickId) moveStick(e); });
const endStick = e => { if (e.pointerId !== stickId) return; stickId = null; stickV = { x: 0, y: 0 }; knob.style.transform = ''; };
stick.addEventListener('pointerup', endStick); stick.addEventListener('pointercancel', endStick);
function moveStick(e) { let dx = e.clientX - stickC.x, dy = e.clientY - stickC.y; const L = Math.hypot(dx, dy), M = 60; if (L > M) { dx *= M / L; dy *= M / L; } knob.style.transform = `translate(${dx}px,${dy}px)`; stickV = { x: dx / M, y: -dy / M }; }
// camera drag (anywhere that is not a control)
let drag = null;
canvas.addEventListener('pointerdown', e => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); initAudio(); });
canvas.addEventListener('pointermove', e => { if (!drag || drag.id !== e.pointerId) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; const k = (save.set.cam || 100) / 100; camYaw -= dx * (IS_TOUCH ? 0.008 : 0.005) * k; camPitch = clamp(camPitch + dy * 0.004 * k * (save.set.inv ? -1 : 1), -0.15, 1.2); camManualT = 2.5; });
canvas.addEventListener('pointerup', () => drag = null); canvas.addEventListener('pointercancel', () => drag = null);
canvas.addEventListener('wheel', e => { camDistT = clamp(camDistT + e.deltaY * 0.01, 2.5, 14); }, { passive: true });
let camManualT = 0;
const hold = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); initAudio(); on(); }); const up = () => { b.classList.remove('on'); off && off(); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up); };
hold('bJump', () => inp.jump = true); hold('bAct', () => doAction()); $('actLabel').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); doAction(); }); hold('bCar', () => doCar()); hold('bEgg', () => throwEgg()); hold('bJake', () => doJake()); hold('bPow', () => doPower());
hold('bRun', () => inp.runBtn = !inp.runBtn); hold('bMic', () => Net.toggleMic()); hold('bTalk', () => Net.walkie(true), () => Net.walkie(false));

// ---------------- actions ----------------
let actTarget = null;
function findAction() {
  if (ride) return rideHint();
  if (me.car) return null; const p = me; let best = null, bd = 1e9;
  { const r = rideTargets(); if (r) { best = r; bd = r.d; } }
  const consider = (d, o) => { if (d < bd) { bd = d; best = o; } };
  for (const d of W.doors) { const dd = Math.hypot(d.x - p.x, d.z - p.z); if (dd < d.r) consider(dd - 0.5, { kind: 'door', d, label: d.label }); }
  for (const t of W.triggers) { const dd = Math.hypot(t.x - p.x, t.z - p.z); if (dd < t.r) consider(dd - 0.3, { kind: 'trigger', t, label: t.label }); }
  for (const s of Mini.spots) { const dd = Math.hypot(s.x - p.x, s.z - p.z); if (dd < s.r) consider(dd - 0.2, { kind: 'mini', s, label: s.label }); }
  for (const [id, ch] of Object.entries(chars)) { if (id.startsWith('bot_') || !ch.root.visible || !ch.root.parent || ch.root.parent !== scene) continue; const q = ch.root.position; const dd = Math.hypot(q.x - p.x, q.z - p.z); if (dd < 2.4) consider(dd, { kind: 'npc', id, ch, label: 'לדבר עם ' + ch.name }); }
  for (const c of [...cars, ...traffic]) { if (!c.drivable || c.driver || (c.ai && c.ai.keep) || (taxiWait && taxiWait.c === c)) continue; /* the taxi or bus you called is not for stealing */ const dd = Math.hypot(c.x - p.x, c.z - p.z); if (dd < 3.4) consider(dd + 0.6, { kind: 'car', c, label: 'לנהוג: ' + c.T.name }); }
  if (!me.interior) for (const q of peds) { if (!q.ch.root.visible) continue; const dd = Math.hypot(q.x - p.x, q.z - p.z); if (dd < 2.2) consider(dd + 0.8, { kind: 'ped', q, label: 'לדבר עם העובר ושב' }); }
  if (!me.interior) for (const c of cats) { const dd = Math.hypot(c.x - p.x, c.z - p.z); if (dd < 1.6 && c.run <= 0) consider(dd + 1.0, { kind: 'cat', c, label: 'ללטף את החתול' }); }
  const m = Missions.actionHint && Missions.actionHint(p); if (m) consider(m.d, m);
  return best;
}
// ---------------- street cats: on the bins and the low walls, like every corner in Petah Tikva ----------------
const cats = [];
function makeCat(col) {
  const g = new THREE.Group(); const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 }); const dark = new THREE.MeshStandardMaterial({ color: '#1a1a1a' });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.26, 4, 8), m); body.rotation.z = Math.PI / 2; body.position.y = 0.2; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), m); head.position.set(0.24, 0.3, 0); g.add(head);
  for (const sz of [-0.05, 0.05]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 4), m); e.position.set(0.25, 0.4, sz); g.add(e); const ey = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 4), new THREE.MeshBasicMaterial({ color: '#c8e04a' })); ey.position.set(0.33, 0.32, sz * 0.7); g.add(ey); }
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.32, 6), m); tail.position.set(-0.3, 0.34, 0); tail.rotation.z = -0.5; g.add(tail);
  for (const [a, b] of [[0.12, -0.06], [0.12, 0.06], [-0.12, -0.06], [-0.12, 0.06]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 5), m); l.position.set(a, 0.07, b); g.add(l); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.userData.tail = tail; return g;
}
function spawnCats() {
  const bins = W.colliders.filter(b => b.tag === 'bin'); const cols = ['#d98a3a', '#2b2b2b', '#e8e2d6', '#8a7a68', '#c9a070', '#555a60'];
  for (let i = 0; i < Math.min(18, bins.length); i++) {
    const b = bins[Math.floor(i * bins.length / 18)]; const g = makeCat(cols[i % cols.length]); const x = (b.x0 + b.x1) / 2 + 0.7, z = (b.z0 + b.z1) / 2 + 0.3;
    g.position.set(x, 0, z); g.rotation.y = i * 1.7; scene.add(g); cats.push({ g, x, z, t: Math.random() * 6, run: 0 });
  }
}
function stepCats(dt) {
  for (const c of cats) {
    const d = Math.hypot(c.x - me.x, c.z - me.z); if (d > 60) continue;
    c.t += dt; c.g.userData.tail.rotation.x = Math.sin(c.t * 2.2) * 0.4;
    if (c.run > 0) { c.run -= dt; const a = c.g.rotation.y; c.x += Math.cos(a) * dt * 4.5; c.z -= Math.sin(a) * dt * 4.5; c.g.position.set(c.x, Math.abs(Math.sin(c.t * 14)) * 0.08, c.z); }
    else if ((me.speed > 3.5 || me.car) && d < 3.2) { c.run = 1.2; c.g.rotation.y = Math.atan2(-(c.z - me.z), c.x - me.x); sample('meow', 0.35, 1.25); }
  }
}
function petCat(c) { sample('meow', 0.6, 0.95 + Math.random() * 0.2); c.g.rotation.y = Math.atan2(-(me.z - c.z), me.x - c.x); G.toast(['מיאו 🐱', 'החתול מגרגר', 'החתול רוצה את הביצים שלך'][Math.floor(Math.random() * 3)]); }
function doAction() {
  initAudio(); if (!playing || paused || inMini) return;
  if (ride) { rideAction(); return; }
  if (me.seated && me.seated.tv && tvCur) { tvNext(); return; }
  const a = actTarget; if (!a) { if (me.car) exitCar(); return; }
  if (a.kind === 'door') enterDoor(a.d);
  else if (a.kind === 'car') enterCar(a.c);
  else if (a.kind === 'npc') talkTo(a.id, a.ch);
  else if (a.kind === 'trigger') triggerUse(a.t);
  else if (a.kind === 'mini') Mini.start(a.s.game);
  else if (a.kind === 'mission') a.fn();
  else if (a.kind === 'ped') pedTalk(a.q);
  else if (a.kind === 'cat') petCat(a.c);
  else if (a.kind === 'busCall') callBus(a.s);
  else if (a.kind === 'busIn') boardBus();
  else if (a.kind === 'taxiIn') boardTaxi();
}
// passers-by: stop, turn to you and answer (Petah Tikva, 2000)
// a passer-by says one of the recorded lines (a man's or a woman's take), with the words in a bubble
function pedSay(p, key, text, dur = 3) { G.bubble(p.ch, text, dur); if (LINES[key + (p.fem ? '_f' : '_m')]) playLine(key + (p.fem ? '_f' : '_m'), lv => { p.ch.talkLevel = lv; }); }
const PED_TALK = [
  ['סליחה, איפה הפיצוצייה?', 'p_pitz'], ['יש לך אש?', 'p_fire'], ['ראית את הג׳יפ של רונן?', 'p_jeep'], ['מה השעה?', 'p_time'],
  ['איך מגיעים לצוף?', 'p_tsuf'], ['שמעת על הבאג של 2000?', 'p_y2k'], ['ראית את קפלינסקי?', 'p_kap'], ['מכיר את ברק?', 'p_barak'],
  ['מתי האוטובוס?', 'p_bus'], ['יש כאן מכולת?', 'p_shop'], ['מה נשמע?', 'p_hot'], ['ראית את החבר׳ה?', 'p_kids'], ['מה קורה בספורט?', 'p_macabi'],
  ['מה חדש בשכונה?', 'p_varda'], ['איפה רחוב ביאליק?', 'p_lost'], ['יש כאן משהו לעשות בערב?', 'p_park'],
];
// what you ask goes round all the questions before any comes back (a shuffled deck), and every passer-by
// remembers what you asked him: ask him again and he says so; the answers come in two versions
const pedDeck = [];
function pedTalk(q) {
  if (q.busy) return;
  q.asked = q.asked || []; q.talks = (q.talks || 0) + 1;
  q.pause = 4.5; q.faceT = 4.5; q.flee = 0; const r = q.ch.root; r.rotation.y = Math.atan2(me.x - q.x, me.z - q.z);
  me.yaw = Math.atan2(q.x - me.x, q.z - me.z); me.ch.root.rotation.y = me.yaw;
  // the same person a third time: he has had enough and walks on
  if (q.talks > 3) { q.busy = true; pedSay(q, 'p_busy', 'סליחה, אני ממהר.', 2.4); setTimeout(() => { q.busy = false; q.pause = 0; q.faceT = 0; }, 1500); return; }
  if (!pedDeck.length) { const d = PED_TALK.slice(); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } pedDeck.push(...d); }
  let pick = pedDeck.findIndex(([, k]) => !q.asked.includes(k)); if (pick < 0) pick = 0;
  const [ask, key] = pedDeck.splice(pick, 1)[0]; const again = q.asked.includes(key); q.asked.push(key);
  const v2 = LINES[key + '2_m'] && (q.ansAlt ?? (q.ansAlt = Math.random() < 0.5));   // this person gives the other answer
  const ak = again ? (Math.random() < 0.5 ? 'p_again' : 'p_again2') : v2 ? key + '2' : key;
  const ans = LINES[ak + '_m'] ? LINES[ak + '_m'][1] : '...';
  const myLine = `${me.char}_pl_${key.replace('p_', 'a_')}`; if (LINES[myLine]) playLine(myLine, lv => { me.ch.talkLevel = lv; });
  q.busy = true; G.bubble(me.ch, ask, 2.2); setTimeout(() => { pedSay(q, ak, ans, 3.6); q.ch.doEmote && q.ch.doEmote('hands', 1.2); setTimeout(() => { q.busy = false; }, 1800); }, 1400);
}
const talkIdx = {}, storyIdx = {};
const PORTRAITS = new Set(['barak', 'shimesh', 'gili', 'cogumelo', 'shlompi', 'rico', 'sapo', 'sagy', 'keydar', 'atias', 'idan', 'pesach', 'ronen']);
const SUGGEST = {
  keydar: ['בוא נשחק שש־בש. לפי סעיף שלוש, אני מתחיל.', () => Mini.start('backgammon')],
  sapo: ['יאללה רודה! אני מנגן, אתה בפנים.', () => G.startRoda()], cogumelo: ['תעשה ג׳ינגה איתי. קפוארה מול ברדוגו!', () => Mini.start('capoeira')],
  sagy: ['חידון הזולה. בוא נראה כמה אתה זוכר.', () => Mini.start('trivia')], idan: ['סטטיסטית, אתה תפסיד בחידון. רוצה לנסות?', () => Mini.start('trivia')],
  itche: ['רוצה ללמוד לקלף תפוז בספירלה?', () => Mini.start('orange')], pesach: ['רחבה! בוא לקרב ריקודים.', () => Mini.start('dance')], omer: ['בוא רק אני ואתה לרחבה!', () => Mini.start('dance')],
  atias: ['יש קורנפלקס במקרר של ברק... אולי.', null, 'atias_fridge'], varda: ['ואל תעירו לי את השכנים!', null, 'varda_neighbors'], ronen: ['אם אני תופס מי זרק ביצים על הג׳יפ...', null, 'ronen_catch'],
};
let talkOpen = null, typeT = null;
function talkTo(id, ch) {
  const p = me; ch.root.rotation.y = Math.atan2(p.x - ch.root.position.x, p.z - ch.root.position.z);
  if (Missions.talk(id)) return;
  openTalk(id, ch);
}
// who is talking in the talk box: the friend, or you (your own name and face when it is your line)
function talkWho(id) {
  const info = CAST[id] || NPC[id] || { name: id }; const mine = id === me.char;
  $('talkName').textContent = info.name + (mine ? ' (אתה)' : ''); $('talkBond').textContent = !mine && CAST[id] ? bondStr(id) : '';
  $('talkFace').style.backgroundImage = PORTRAITS.has(id) || id === 'omer' ? `url(heads/${id}.webp)` : 'url(icon-192.png)';
  $('talk').classList.toggle('mine', mine);
}
function typeText(full) { clearInterval(typeT); const el = $('talkText'); let n = 0; el.textContent = ''; typeT = setInterval(() => { n += 2; el.textContent = full.slice(0, n); if (n >= full.length) clearInterval(typeT); }, 26); }
function talkLine(lineId, text) {
  if (talkOpen) talkWho(talkOpen.id);
  typeText(text || (LINES[lineId] ? LINES[lineId][1] : ''));
  if (lineId) G.say(lineId, { noSub: true });
}
// one turn of a conversation: shows who says it, types it, says it in that person's voice (yours too: your lines
// are recorded in your character's voice), and resolves when it has been said, so the other side never answers
// before the line is over. Anything still being said in the talk (a greeting, the line before) is cut first, so
// the voice you hear is always the line you read.
const myVid = text => { const k = PLV.k[text]; return k && PLV.v[me.char] && PLV.v[me.char].includes(k) ? `tkp_${me.char}_${k}` : null; };
function hushTalk() { if (talkOpen) hushChannel('who_' + talkOpen.id); hushChannel('who_' + me.char); FLOOR.until = 0; }
async function turn(who, text, vid) {
  if (!talkOpen) return; hushTalk(); talkWho(who); typeText(text);
  if (!vid && who === me.char) vid = myVid(text);
  let d = 0;
  if (vid) { if (!LINES[vid]) LINES[vid] = [who, text]; d = await Promise.race([G.say(vid, { noSub: true }), G.wait(6)]); }
  if (!talkOpen) return;
  if (!d) { d = Math.max(1.4, text.length * 0.065); const ch = who === me.char ? me.ch : speakerChar(who); if (ch) { ch.talkLevel = 0.5; setTimeout(() => { ch.talkLevel = 0; }, d * 1000); } }
  await G.wait(d + 0.45);
}
const heard = id => (save.talked = save.talked || {})[id] || (save.talked[id] = []);
const hiIdx = {}, lastTalk = {};
let talkBusy = false;
async function runTalk(id, fn) { if (talkBusy) return; talkBusy = true; $('talkOpts').classList.add('wait'); try { await fn(); } catch (e) { console.log('ERR talk', e); } finally { talkBusy = false; $('talkOpts').classList.remove('wait'); if (talkOpen && talkOpen.id === id) talkMenu(id); } }
function openTalk(id, ch) {
  hushChannel('who_' + me.char); talkOpen = { id, ch, t0: performance.now() }; talkBusy = false; let opener = null; $('talkOpts').classList.remove('wait');
  const T = TALK[id];
  if (T) {   // the zula friends (and Itche): he opens differently every time; if you were just here, he says so
    const now = performance.now(), back = lastTalk[id] && now - lastTalk[id] < 120000; lastTalk[id] = now;
    const lb = lastBark[id];
    if (lb && now - lb.t < 8000) talkLine(null, LINES[lb.line][1]);   // he only just said something as you walked up
    else { const [vid, text] = back ? T.again : T.hi[hiIdx[id] = ((hiIdx[id] ?? Math.floor(Math.random() * T.hi.length)) + 1) % T.hi.length]; opener = () => runTalk(id, () => turn(id, text, vid)); }
  } else {
    const lines = CATCH[id] || []; const i = (talkIdx[id] = ((talkIdx[id] ?? -1) + 1) % Math.max(1, lines.length)); talkLine(lines[i], lines.length ? null : 'מה קורה?');
  }
  $('talk').classList.remove('hide'); $('actLabel').classList.add('hide');
  if (opener) opener(); else talkMenu(id);
}
// a tap that opened the talk must not also press a button in it (the buttons appear under the finger)
const tooSoon = () => !talkOpen || performance.now() - (talkOpen.t0 || 0) < 500;
function talkMenu(id) {
  if (!talkOpen || talkOpen.id !== id) return; const ch = talkOpen.ch; const T = TALK[id];
  const opts = $('talkOpts'); opts.innerHTML = '';
  const add = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { if (tooSoon()) return; initAudio(); SFX.click(); fn(); }; opts.appendChild(b); };
  if (T) {
    // up to three things you have not talked about yet; when they are all used, he can tell one again
    const H = heard(id), fresh = T.c.filter(c => !H.includes(c.k));
    for (const c of fresh.slice(0, 3)) add(c.label, () => runTalk(id, () => convo(id, c)));
    if (!fresh.length) add('🔁 תספר שוב משהו', () => runTalk(id, () => convo(id, T.c[Math.floor(Math.random() * T.c.length)], true)));
  } else if (CATCH[id]) add('מה המצב?', () => { const L = CATCH[id]; talkIdx[id] = (talkIdx[id] + 1) % L.length; talkLine(L[talkIdx[id]]); });
  if (CAST[id] && TALK[id]) {
    if (comp && comp.id === id) add('✋ תחכה פה', () => runTalk(id, async () => { await turn(me.char, 'תחכה לי כאן רגע.'); await turn(id, LINES[`${id}_t_wait`]?.[1] || 'סבבה.', `${id}_t_wait`); stopFollow(false); closeTalk(); }));
    else add('🚶 בוא איתי', () => runTalk(id, async () => { await turn(me.char, 'בוא איתי.'); ch.doEmote && ch.doEmote('jake', 1.2); await turn(id, LINES[`${id}_t_follow`]?.[1] || 'בא.', `${id}_t_follow`); startFollow(id); closeTalk(); G.toast(`${CAST[id].name} הולך איתך. לדבר איתו שוב כדי שיחכה`, 2600); }));
  }
  const sg = SUGGEST[id]; const next = Missions.next && Missions.next();
  if (sg && sg[1]) add('🎮 ' + (sg[3] || 'בוא נשחק'), () => runTalk(id, async () => { await turn(me.char, 'יאללה, בוא נשחק.', `${me.char}_pl_play`); await turn(id, sg[0], sg[2] || `tk_${id}_sg`); closeTalk(); sg[1](); }));
  else add('יש משהו לעשות?', () => runTalk(id, async () => { await turn(me.char, 'יש משהו לעשות?', `${me.char}_pl_todo`); if (sg) await turn(id, sg[0], sg[2] || `tk_${id}_sg`); else { const lk = id + (next ? '_nokia' : '_done'); await turn(id, LINES[lk] ? LINES[lk][1] : next ? `תבדוק בטלפון. יש משימה: "${next}".` : 'עשית הכל! עכשיו רק ג׳ייק.', LINES[lk] ? lk : next ? null : lk); } }));
  if (id === 'shalom') add('תבנית ביצים (₪10)', () => { const e0 = me.eggs; Missions.buyEggs(); if (me.eggs > e0) talkLine('shalom_buy'); });
  add('ג׳ייק!', () => runTalk(id, async () => { me.ch.doEmote('jake', 1.6); await turn(me.char, 'ג׳ייק!', JAKE[me.char]); addBond(id, 'jake'); ch.doEmote && ch.doEmote('jake', 1.6); await turn(id, JAKE[id] ? LINES[JAKE[id]][1] : 'ג׳ייק.', JAKE[id]); }));
  add('ביי', () => runTalk(id, async () => { await turn(me.char, 'יאללה, ביי.', `${me.char}_pl_bye`); if (T) await turn(id, T.bye[1], T.bye[0]); closeTalk(); }));
}
// a conversation: the turns in order, then you choose how to answer, and he answers that
async function convo(id, c, again) {
  if (again) await turn(id, 'כבר סיפרתי לך, אבל טוב...', `tk_${id}_rep`);
  for (const [w, a, b] of c.t) { if (!talkOpen) return; if (w === 'me') await turn(me.char, a); else await turn(id, b, a); }
  if (!talkOpen || !c.ch.length) return;
  const pick = await new Promise(res => { const opts = $('talkOpts'); opts.classList.remove('wait'); opts.innerHTML = ''; for (const ch of c.ch) { const bt = document.createElement('button'); bt.textContent = ch[0]; bt.onclick = () => { SFX.click(); opts.classList.add('wait'); res(ch); }; opts.appendChild(bt); } });
  await turn(me.char, pick[0]); await turn(id, pick[2], pick[1]);
  const H = heard(id); if (!H.includes(c.k)) { H.push(c.k); persist(); addBond(id, 'talk_' + c.k); }
}
G.talkTurn = turn; G.triggerUse = triggerUse; G.meYaw = () => me.yaw; G.myVid = myVid; G.hushTalk = id => { hushChannel('who_' + id); hushChannel('who_' + me.char); FLOOR.until = 0; }; G.icqChat = () => Missions.icqChat();
// a scripted conversation (used by missions): text + spoken line + custom answers
G.talkCustom = (id, text, lineId, options) => {
  const ch = chars[id]; if (!ch) return; const info = CAST[id] || NPC[id] || { name: id }; talkOpen = { id, ch, t0: performance.now() };
  $('talkName').textContent = info.name; $('talkFace').style.backgroundImage = PORTRAITS.has(id) || id === 'omer' ? `url(heads/${id}.webp)` : 'url(icon-192.png)';
  talkLine(lineId || null, text);
  const opts = $('talkOpts'); opts.innerHTML = '';
  for (const [label, fn] of [...options, ['ביי', () => closeTalk()]]) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { if (tooSoon()) return; initAudio(); SFX.click(); fn(); }; opts.appendChild(b); }
  $('talk').classList.remove('hide'); $('actLabel').classList.add('hide');
};
G.hasLine = id => !!LINES[id];
G.openTalk = id => chars[id] && openTalk(id, chars[id]);
G.talkSay = (text, lineId) => talkLine(lineId || null, text);
function closeTalk() { hushTalk(); talkOpen = null; talkBusy = false; clearInterval(typeT); $('talk').classList.add('hide'); $('talk').classList.remove('mine'); $('talkOpts').classList.remove('wait'); }
G.closeTalk = closeTalk;
// ---------------- friends: closeness, "come with me", rides, and the friends talking to each other ----------------
const BOND_MAX = 5;
const bond = id => (save.bond && save.bond[id]) || 0;
function bondStr(id) { const b = bond(id); return '♥'.repeat(b) + '♡'.repeat(BOND_MAX - b); }
function addBond(id, why) {
  if (!CAST[id]) return; save.bond = save.bond || {}; save.bondSeen = save.bondSeen || {};
  const k = id + ':' + why; if (save.bondSeen[k]) return; save.bondSeen[k] = 1;
  const b = Math.min(BOND_MAX, bond(id) + 1); if (b === bond(id)) { persist(); return; }
  save.bond[id] = b; persist(); setTimeout(() => G.toast(`${CAST[id].name} ${bondStr(id)}`, 2200), 900);
  if (talkOpen && talkOpen.id === id) $('talkBond').textContent = bondStr(id);
  if (b === BOND_MAX) G.trophy('bff', 'חבר אמיתי בזולה');
  if (Object.keys(CAST).filter(c => bond(c) >= 3).length >= 6) G.trophy('allfriends', 'מלך החבר׳ה');
}
G.addBond = addBond;
// a friend who walks with you: follows you around, comes into places with you and rides in your car
let comp = null;   // { id, ch, waitT, say }
function startFollow(id) {
  const ch = chars[id]; if (!ch || !CAST[id]) return;
  if (comp && comp.id !== id) stopFollow(true);
  comp = { id, ch, sayT: 25 + Math.random() * 15, n: 0 }; ch.busy = true; ch.sit = false; ch.walkSpeed = 0;
  if (ch.home) ch.home.emoteOff = true;
  addBond(id, 'follow');
}
function stopFollow(goHome) {
  if (!comp) return; const { ch } = comp;
  if (ch.root.parent !== scene) { ch.root.parent.remove(ch.root); scene.add(ch.root); ch.root.scale.setScalar(1); }
  ch.busy = false; ch.walkSpeed = 0; ch.driving = false;
  if (goHome && ch.home) { ch.root.position.set(ch.home.x, 0, ch.home.z); ch.root.rotation.y = ch.home.ry; ch.sit = ch.home.sit; ch.home.emoteOff = false; ch.waiting = false; }
  else { ch.waiting = true; ch.sit = false; }
  comp = null;
}
G.companion = () => comp && comp.id;
// called on the phone: he says he is on his way and turns up a few seconds later next to you
G.summonFriend = id => { if (Missions.running || !chars[id] || chars[id].allowed === false) return false; startFollow(id); comp.arriveT = 6; chars[id].root.visible = false; return true; };
G.stopFollow = stopFollow;
// keep the friend next to you when you go through a door or get teleported
function compBeside() {
  if (!comp || me.car) return; const ch = comp.ch; const a = me.yaw + Math.PI + 0.6;
  ch.root.position.set(me.x + Math.sin(a) * 1.3, 0, me.z + Math.cos(a) * 1.3); ch.root.rotation.y = me.yaw; ch.walkSpeed = 0;
}
function stepComp(dt) {
  // a friend you told to wait goes back to his place once you are far away
  for (const [id, ch] of Object.entries(chars)) if (ch.waiting) { const q = ch.root.position; if (Math.hypot(q.x - me.x, q.z - me.z) > 60 && ch.home) { ch.root.position.set(ch.home.x, 0, ch.home.z); ch.root.rotation.y = ch.home.ry; ch.sit = ch.home.sit; ch.waiting = false; if (ch.home) ch.home.emoteOff = false; } }
  if (!comp) return; const ch = comp.ch;
  if (ch.allowed === false || Missions.running) { stopFollow(true); return; }
  if (comp.arriveT > 0) { ch.root.visible = false; comp.arriveT -= dt; if (comp.arriveT <= 0) { if (me.car) { comp.arriveT = 0.5; return; } compBeside(); ch.root.visible = true; G.toast(`${CAST[comp.id].name} הגיע! 👋`, 2200); ch.doEmote && ch.doEmote('jake', 1.2); } return; }
  if (me.car) return;   // riding along
  const q = ch.root.position; const dx = me.x - q.x, dz = me.z - q.z, d = Math.hypot(dx, dz);
  if (d > 30) { compBeside(); return; }
  let sp = 0; if (d > 2.2) sp = d > 7 ? 5.6 : d > 4 ? 3.4 : 1.6;
  if (sp) { const s = Math.min(sp * dt, d - 1.8); q.x += dx / d * s; q.z += dz / d * s; const P = { x: q.x, z: q.z, y: 0 }; pushOut(P, 0.3); q.x = P.x; q.z = P.z;
    ch.root.rotation.y += angDiff(ch.root.rotation.y, Math.atan2(dx, dz)) * Math.min(1, dt * 8); }
  ch.walkSpeed += (sp - ch.walkSpeed) * Math.min(1, dt * 6);
  // now and then he says something on the way
  comp.sayT -= dt; if (comp.sayT <= 0 && !talkOpen && !inMini && !banterOn) { comp.sayT = 35 + Math.random() * 25; if (floorBusy()) { comp.sayT = 8; return; } const k = `${comp.id}_t_comp${1 + (comp.n++ % 2)}`; if (LINES[k]) friendSay(comp.id, k, true); }
}
G.on('car-in', c => { if (!comp || comp.arriveT > 0) return; const ch = comp.ch; const [x, y, z] = seatPos(c.type); ch.sit = true; ch.walkSpeed = 0; ch.root.position.set(-x, y, z); ch.root.rotation.set(0, 0, 0); c.mesh.add(ch.root); fitDriver(ch, c.mesh); comp.car = c; });
G.on('car-out', c => { if (!comp || comp.ch.root.parent !== c.mesh) return; const ch = comp.ch; c.mesh.remove(ch.root); scene.add(ch.root); ch.root.scale.setScalar(1); ch.sit = false;
  ch.root.position.set(c.x + Math.cos(c.yaw) * 2.2, 0, c.z - Math.sin(c.yaw) * 2.2); ch.root.rotation.y = c.yaw; comp.car = null; });
{ const tp = G.teleport; G.teleport = (...a) => { if (me.seated) { me.seated = null; me.ch.sit = false; } tp(...a); if (comp && !me.car) compBeside(); }; }
// one friend says one line: voice, lips, and a bubble over his head
async function friendSay(id, lineId, amb) {
  const ch = speakerChar(id); const L = LINES[lineId]; if (!ch || !L) return 0;
  const d = await G.say(lineId, { noSub: true, amb }); if (d === null) return null; const dur = d || Math.max(1.6, L[1].length * 0.07);
  G.bubble(ch, L[1], dur + 0.5); return dur;
}
// friends who hang out together talk to each other when you are close (and you can listen in)
const PAIRS = [{ a: 'cogumelo', b: 'sapo', d: ['park1', 'park2'] }, { a: 'sagy', b: 'idan', d: ['pap1', 'pap2'] }, { a: 'barak', b: 'atias', d: ['zula1', 'zula2'] }, { a: 'pesach', b: 'omer', d: ['club1', 'club2'] }];
let banterT = 6, banterOn = false;
function stepBanter(dt) {
  banterT -= dt; if (banterT > 0 || banterOn || talkOpen || inMini || paused || !playing || floorBusy()) return; banterT = 2;
  for (const P of PAIRS) {
    if (P.cd > performance.now()) continue; const A = chars[P.a], Bc = chars[P.b]; if (!A || !Bc || A.allowed === false || Bc.allowed === false || A.busy || Bc.busy || A.waiting || Bc.waiting) continue;
    const pa = A.root.position, pb = Bc.root.position; if (Math.hypot(pa.x - pb.x, pa.z - pb.z) > 6) continue;
    if (Math.hypot((pa.x + pb.x) / 2 - me.x, (pa.z + pb.z) / 2 - me.z) > 9) continue;
    P.cd = performance.now() + 70000; const key = P.d[(P.n = ((P.n ?? -1) + 1)) % P.d.length]; runDialog(DIALOGS[key], A, Bc); return;
  }
}
async function runDialog(ids, A, Bc) {
  banterOn = true; A.busy = Bc.busy = true;
  const face = () => { const pa = A.root.position, pb = Bc.root.position; if (!A.home?.emote) A.root.rotation.y = Math.atan2(pb.x - pa.x, pb.z - pa.z); if (!Bc.home?.emote) Bc.root.rotation.y = Math.atan2(pa.x - pb.x, pa.z - pb.z); };
  try { for (const id of ids) { if (talkOpen || !playing) break; face(); const who = LINES[id][0]; const ch = speakerChar(who); if (ch && ch.doEmote && !ch.home?.emote && Math.random() < 0.5) ch.doEmote('hands', 1.2); const d = await friendSay(who, id, true); if (d === null || talkOpen) break; await new Promise(r => setTimeout(r, d * 1000 + 450)); } }
  finally { if (!comp || comp.ch !== A) A.busy = false; if (!comp || comp.ch !== Bc) Bc.busy = false; banterOn = false; banterT = 8; }
}
// ---------------- the wardrobe: each friend changes clothes in his own home ----------------
// what each friend wears: one of his ready looks, plus any single pieces you picked from the wardrobe's item bank on top
const WEAR = {
  look: { t: '✨ לוקים', cam: 'full' },
  hat: { t: '🧢 כובע', cam: 'head', items: [['בלי כובע', { cap: null, beret: null }], ['כובע שחור', { cap: '#1a1a1a', beret: null }], ['כובע אדום', { cap: '#c1121f', beret: null }], ['כובע כחול', { cap: '#1f4fd1', beret: null }], ['כובע לבן', { cap: '#eeeeee', beret: null }], ['כומתה של גבעתי', { beret: '#7a1f3d', cap: null }], ['כומתה ירוקה', { beret: '#3d5a2a', cap: null }]] },
  shades: { t: '🕶️ משקפיים', cam: 'head', items: [['בלי משקפי שמש', { shades: false }], ['משקפי שמש', { shades: true }]] },
  shirt: { t: '👕 חולצה', cam: 'body', items: [['לבנה', { shirt: '#f2f2f2', tank: false, shortSleeve: false }], ['שחורה', { shirt: '#151515', tank: false, shortSleeve: false }], ['אדומה', { shirt: '#b52020', tank: false, shortSleeve: false }], ['כחולה', { shirt: '#2a5aa8', tank: false, shortSleeve: false }], ['צהובה של ברזיל', { shirt: '#ffd23f', collar: '#1f9a3a', tank: false }], ['טי־שירט אפורה', { shirt: '#8a8f96', shortSleeve: true, tank: false }], ['טי־שירט ירוקה', { shirt: '#3f7a3a', shortSleeve: true, tank: false }], ['גופייה לבנה', { shirt: '#f2f2f2', tank: true }], ['גופייה שחורה', { shirt: '#151515', tank: true }]] },
  jacket: { t: '🧥 מעיל', cam: 'body', items: [['בלי מעיל', { jacket: null }], ['ג׳קט עור שחור', { jacket: '#151515' }], ['ג׳ינס', { jacket: '#3b5d8a' }], ['טרנינג כחול', { jacket: '#1f3f9a' }], ['טרנינג אדום', { jacket: '#a01818' }], ['מעיל חום', { jacket: '#5a3a22' }], ['דובון זית', { jacket: '#4b5320' }]] },
  pants: { t: '👖 מכנסיים', cam: 'legs', items: [['ג׳ינס כחול', { pants: '#3b5d8a' }], ['ג׳ינס שחור', { pants: '#1b1b1e' }], ['טרנינג אפור', { pants: '#6a6a70' }], ['מכנסי בד בז׳', { pants: '#c8b28a' }], ['לבנים של קפוארה', { pants: '#f2f2f2' }], ['צבאיים', { pants: '#4b5320' }]] },
  shoes: { t: '👟 נעליים', cam: 'feet', items: [['סניקרס לבנות', { shoes: '#f2f2f2' }], ['שחורות', { shoes: '#111' }], ['אדומות', { shoes: '#b52020' }], ['כחולות', { shoes: '#1f4fd1' }], ['סנדלים', { shoes: '#b08050' }], ['מגפיים', { shoes: '#2a1f17' }]] },
  extra: { t: '⛓️ תוספות', cam: 'head', items: [['בלי', { scarf: false, chain: false }], ['שרשרת זהב', { chain: true, scarf: false }], ['צעיף', { scarf: true, chain: false }]] },
};
const outfitOf = id => {
  const i = save.outfit && save.outfit[id]; const look = i ? (OUTFITS[id] && OUTFITS[id][i] ? OUTFITS[id][i].o : null) : null;
  const w = save.wear && save.wear[id]; if (!w || !Object.keys(w).length) return look;
  const o = { ...(look || {}) }; for (const [cat, k] of Object.entries(w)) { const it = WEAR[cat] && WEAR[cat].items && WEAR[cat].items[k]; if (it) Object.assign(o, it[1]); }
  return o;
};
setOutfitSource(outfitOf);
function rebuildFriend(id) {   // the friend's own figure in the world picks up his new clothes too
  const old = chars[id]; if (!old) return; const ch = makeCharacter(id);
  ch.root.position.copy(old.root.position); ch.root.rotation.y = old.root.rotation.y; ch.home = old.home; ch.sit = old.sit; ch.allowed = old.allowed; ch.root.visible = old.root.visible;
  (old.root.parent || scene).add(ch.root); old.root.parent && old.root.parent.remove(old.root); chars[id] = ch; if (comp && comp.id === id) comp.ch = ch;
}
let wardOpen = null, wardAnim = 0;
G.openWardrobe = w => openWardrobe(w);
function openWardrobe(who) {
  const nm = CAST[who] ? CAST[who].name : who;
  if (me.char !== who) { G.toast(`זה הארון של ${nm}. רק ${nm} מתלבש פה 👕`, 2800); return; }
  wardOpen = who; paused = true; $('wardrobe').classList.remove('hide'); $('wardTitle').textContent = `הארון של ${nm}`;
  let cat = 'look'; let camT = { y: 1.0, d: 3.2, look: 0.95 }; const camNow = { y: 1.0, d: 3.2, look: 0.95 };
  const CAMS = { full: { y: 1.05, d: 3.2, look: 0.62 }, head: { y: 1.62, d: 1.3, look: 1.47 }, body: { y: 1.3, d: 1.85, look: 1.0 }, legs: { y: 0.8, d: 1.8, look: 0.38 }, feet: { y: 0.55, d: 1.45, look: -0.06 } };
  const tabs = $('wardTabs'); tabs.innerHTML = '';
  const apply = () => { persist(); SFX.click(); setPlayerChar(who); me.ch.root.position.set(me.x, me.y || 0, me.z); me.ch.root.rotation.y = me.yaw; me.ch.doEmote && me.ch.doEmote('pose', 1.4); rebuildFriend(who); };
  const draw = () => {
    [...tabs.children].forEach(b => b.classList.toggle('on', b.dataset.k === cat));
    camT = CAMS[WEAR[cat].cam];
    const box = $('wardList'); box.innerHTML = '';
    if (cat === 'look') {
      const L = OUTFITS[who] || [{ n: 'הרגיל', o: {} }]; const cur = (save.outfit && save.outfit[who]) || 0;
      L.forEach((o, i) => { const b = document.createElement('button'); b.className = 'wcard' + (i === cur ? ' on' : '');
        const sw = document.createElement('div'); sw.className = 'sw'; const c = { ...(CAST[who] || {}), ...o.o };
        for (const col of [c.shirt === 'skin' ? '#d9a27a' : c.shirt, c.jacket, c.pants, c.cap, c.robe].filter(x => typeof x === 'string')) { const d = document.createElement('i'); d.style.background = col; sw.appendChild(d); }
        const t = document.createElement('b'); t.textContent = o.n; b.append(sw, t);
        b.onclick = () => { save.outfit = save.outfit || {}; save.outfit[who] = i; if (save.wear) delete save.wear[who]; apply(); draw(); };
        box.appendChild(b); });
      return;
    }
    const W_ = (save.wear && save.wear[who]) || {};
    const mk = (label, colr, on, fn) => { const b = document.createElement('button'); b.className = 'wcard' + (on ? ' on' : ''); const sw = document.createElement('div'); sw.className = 'sw'; if (colr) { const d = document.createElement('i'); d.style.background = colr; sw.appendChild(d); } const t = document.createElement('b'); t.textContent = label; b.append(sw, t); b.onclick = fn; box.appendChild(b); };
    mk('כמו בלוק', null, W_[cat] == null, () => { if (save.wear && save.wear[who]) { delete save.wear[who][cat]; apply(); draw(); } });
    WEAR[cat].items.forEach(([n, o], k) => { const colr = Object.values(o).find(v => typeof v === 'string');
      mk(n, colr, W_[cat] === k, () => { save.wear = save.wear || {}; save.wear[who] = { ...(save.wear[who] || {}), [cat]: k }; apply(); draw(); }); });
  };
  for (const k of Object.keys(WEAR)) { const b = document.createElement('button'); b.dataset.k = k; b.textContent = WEAR[k].t; b.onclick = () => { cat = k; SFX.click(); draw(); }; tabs.appendChild(b); }
  // he turns round from the wardrobe to face the room; the camera stands in front of him and moves in on the part of
  // him you are dressing (the head for a hat, the feet for shoes), smoothly, like a fitting-room close-up
  const wt = W.triggers.find(t => t.id === 'wardrobe' && t.who === who); if (wt && wt.face != null) { me.yaw = wt.face; me.x = wt.x; me.z = wt.z; me.ch.root.position.set(me.x, me.y || 0, me.z); } else me.yaw += Math.PI;
  me.ch.root.rotation.y = me.yaw;
  const I = me.interior && W.interiors[me.interior];
  const camAt = (d, side) => { let cx = me.x + Math.sin(me.yaw + side) * d, cz = me.z + Math.cos(me.yaw + side) * d; if (I) { cx = Math.max(I.x - I.w / 2 + 0.25, Math.min(I.x + I.w / 2 - 0.25, cx)); cz = Math.max(I.z - I.d / 2 + 0.25, Math.min(I.z + I.d / 2 - 0.25, cz)); } return [cx, cz]; };
  clearInterval(wardAnim); wardAnim = setInterval(() => { if (me.ch) { me.ch.update(0.033, 0, {}); me.ch.root.rotation.y = me.yaw; } }, 33);
  draw();
  G.camOverride = cam => { cam = camera;
    for (const k of ['y', 'd', 'look']) camNow[k] += (camT[k] - camNow[k]) * 0.08;
    const land = camera.aspect > 1.15; const side = land ? 0.28 : 0;   // a little to the side in landscape, so he stands left of the panel
    const [cx, cz] = camAt(camNow.d * (land ? 1 : 1.12), side); cam.position.set(cx, camNow.y, cz);
    // the panel covers the bottom of the screen: aim a bit lower so he sits in the upper part
    cam.lookAt(me.x, camNow.look, me.z); };
}
function closeWardrobe() { if (!wardOpen) return; wardOpen = null; clearInterval(wardAnim); paused = false; $('wardrobe').classList.add('hide'); G.camOverride = null; }
$('wardClose').onclick = closeWardrobe;
// ---------------- the things to do in the friends' homes ----------------
const CHANNELS = [
  { n: 'ערוץ הטבע', s: 'להקה נדירה של זכרים שעירים, מפתח תקווה', bg: ['#2f6a3a', '#9fc37a'] },
  { n: 'בישול עם השף', s: 'ועכשיו: שרימפס בחמאה… (ברק: אין חותמת כשרות!)', bg: ['#7a3a1a', '#f2c08a'] },
  { n: 'מבזק חדשות', s: 'אזרחים פלשו לבסיס סודי בנגב · הצבא: "בודקים"', bg: ['#0a2a6a', '#4a7ad9'] },
  { n: 'ספורט', s: 'הפועל פתח תקווה הפסידה שוב', bg: ['#1f6a2a', '#4ad95a'] },
  { n: 'MTV', s: '♪ קליפים כל הלילה ♪', bg: ['#6a1a6a', '#ff4fd8'] },
  { n: 'ערוץ 33', s: 'שידורי הכנסת. אטיאס: "יאללה, עוברים!"', bg: ['#3a3a3a', '#9a9a9a'] },
];
let zapT = 0;
function drawChannel(t) {
  const S = W.atiasScreen; if (!S) return; const C = CHANNELS[S.ch % CHANNELS.length], x = S.x;
  const g = x.createLinearGradient(0, 0, 512, 256); g.addColorStop(0, C.bg[0]); g.addColorStop(1, C.bg[1]); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
  for (let k = 0; k < 7; k++) { x.fillStyle = `rgba(255,255,255,${0.05 + 0.05 * Math.sin(t * 2 + k)})`; x.beginPath(); x.arc((k * 90 + t * 40) % 560 - 20, 130 + Math.sin(t + k) * 50, 30 + k * 4, 0, 7); x.fill(); }
  if (zapT > t) { for (let k = 0; k < 900; k++) { x.fillStyle = Math.random() < 0.5 ? '#fff' : '#000'; x.fillRect(Math.random() * 512, Math.random() * 256, 3, 2); } }
  x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 196, 512, 60); x.fillStyle = '#fff'; x.font = 'bold 26px Rubik'; x.textAlign = 'right'; x.direction = 'rtl'; x.fillText(C.n, 496, 224); x.font = '18px Rubik'; x.fillText(C.s, 496, 248);
  x.fillStyle = '#39ff14'; x.font = 'bold 30px monospace'; x.textAlign = 'left'; x.direction = 'ltr'; x.fillText('CH ' + String(S.ch % CHANNELS.length + 1).padStart(2, '0'), 14, 38);
  S.t.needsUpdate = true;
}
let homeAnimT = 0;
function stepHomes(dt) {
  if (!me.interior || !me.interior.startsWith('home_')) return; homeAnimT -= dt; if (homeAnimT > 0) return; homeAnimT = 0.12;
  drawChannel(performance.now() / 1000);
  if (W.onAir) W.onAir.material.emissiveIntensity = W.onAirOn ? 1.6 + Math.sin(performance.now() / 200) * 0.4 : 0.25;
}
const RICO_DISCS = ['fm_rock2', 'fm_rock1', 'fm_mizrahi2', 'fm_trance2', 'fm_acoustic1'];
function homeAct(t) {
  const lineOf = (who, k) => { const L = CATCH[who] || []; return L[k % Math.max(1, L.length)]; };
  if (t.id === 'zap') { const S = W.atiasScreen; if (!S || !S.mesh) return; if (tvCur && tvCur.screen === S.mesh) tvNext(); else tvPlay(S.mesh, me.interior); S.ch++; if (me.char === 'atias' && S.ch % 4 === 0) setTimeout(() => G.say('atias_food'), 1500); }
  else if (t.id === 'flex') { me.ch.doEmote('hands', 1.6); G.toast(me.char === 'gili' ? 'גילי מול המראה: "תמיד בתחרות." 💪' : 'אתה מתפשט מול המראה של גילי. מוזר.', 2400); }
  else if (t.id === 'tapes') { paused = true; playFilm(true); const v = $('filmV'); const end = () => { paused = false; }; v.addEventListener('ended', end, { once: true }); $('filmSkip').addEventListener('click', end, { once: true }); }
  else if (t.id === 'berimbau') { if (A.ctx) { const t0 = A.ctx.currentTime; [196, 196, 220, 196, 175, 196, 220, 247, 196, 196, 220, 196, 175, 196, 220, 247].forEach((f, i) => berimbau(t0 + i * 0.28, f)); } me.ch.doEmote('berimbau', 4.6); me.speed = 0; G.toast('🎶 דוֹן־דוֹן־דין… ג׳ינגה!', 2000); }
  else if (t.id === 'podcast') { W.onAirOn = !W.onAirOn; if (W.onAirOn) { G.toast('🔴 ON AIR · "שלומפי חוגג ומארח" באוויר', 2600); G.say(lineOf('shlompi', 3) || 'shlompi_pod'); } else G.toast('⚪ סוף הפרק. תשובות שלא נשמעו מעולם.', 2200); }
  else if (t.id === 'stereo') { hifiNext('h_rico'); }
  else if (t.id === 'hifi') { hifiNext(t.home); }
  else if (t.id === 'do') { const a = t.act || {};
    if (t.face != null) me.yaw = t.face;
    if (a.sit) { sitDown({ x: me.x, z: me.z, ry: me.yaw }, { rest: a.sit }); }
    else if (a.emote) { me.ch.doEmote(a.emote, a.dur || 2); me.speed = 0; }
    if (a.beat && A.ctx) { const t0 = A.ctx.currentTime; for (let k = 0; k < 16; k++) beat(t0 + k * 0.22, k % 4 === 0 ? 70 : 110, k % 4 === 0 ? 0.6 : 0.35); }
    if (a.chords && A.ctx) { const t0 = A.ctx.currentTime; [[196, 247, 294], [220, 262, 330], [175, 220, 262], [196, 247, 294]].forEach((c, i) => c.forEach((f, j) => berimbau(t0 + i * 0.9 + j * 0.03, f))); }
    if (a.puff) setTimeout(() => { puff(me.x + Math.sin(me.yaw) * 0.4, me.z + Math.cos(me.yaw) * 0.4, 1.65); }, 2700);
    if (a.haze) { hazeT = Math.max(hazeT, a.haze); document.body.classList.add('haze'); }
    const msg = Array.isArray(a.toast) ? a.toast[(t.n = ((t.n ?? -1) + 1)) % a.toast.length] : a.toast;
    setTimeout(() => { if (a.power) me.powerT = Math.max(me.powerT || 0, a.power); if (a.money) G.money(a.money); if (msg) G.toast(msg, 2800); }, Math.min(2500, (a.dur || 1) * 600)); SFX.click(); }
  else if (t.id === 'gym') { if (t.face != null) me.yaw = t.face; me.ch.doEmote('lift', 4.6); SFX.click(); setTimeout(() => { me.powerT = Math.max(me.powerT || 0, 20); G.toast(['💪 סט של 10. "סעיף 7: לא מדלגים על חזה"', '💪 עוד חזרה! הכוח מלא', '💪 קידר: "יפה, עכשיו רגליים"'][(G.gymN = ((G.gymN ?? -1) + 1)) % 3], 2600); }, 4200); }
  else if (t.id === 'minifridge') { const D = [['🍺 גולדסטאר קרה', 'פססס… בירה קרה. העולם נעים יותר', 'beer'], ['⚡ XL', 'משקה אנרגיה XL: עכשיו אתה טס! (+כוח)', 'xl'], ['🍺 מכבי', 'בירה מכבי. חצי בקבוק, חצי חיוך', 'beer'], ['⚡ XL לימון', 'עוד XL. הלב דופק בקצב טראנס', 'xl']];
    const it = D[(G.mfN = ((G.mfN ?? -1) + 1)) % D.length]; me.ch.doEmote('reach', 1.3); SFX.click();
    if (it[2] === 'xl') me.powerT = Math.max(me.powerT || 0, 30); else { hazeT = Math.max(hazeT, 5); document.body.classList.add('haze'); }
    G.toast(`${it[0]} · ${it[1]}`, 2800); }
  else if (t.id === 'edit') { paused = true; playFilm(true); const v = $('filmV'); const end = () => { paused = false; }; v.addEventListener('ended', end, { once: true }); $('filmSkip').addEventListener('click', end, { once: true }); }
  else if (t.id === 'calc') { const q = [['כמה ברק חייב לגילי?', '1,240 ₪. כולל ריבית.'], ['כמה ביצים נזרקו השנה?', '3,118. ממוצע של 8.5 ליום.'], ['עודף מ־50 על פיצה ב־37?', '13 ₪. גילי בדק פעמיים.']][(G.calcN = ((G.calcN ?? -1) + 1)) % 3]; SFX.click(); G.toast('🧮 ' + q[0] + ' · ' + q[1], 3200); }
  else if (t.id === 'stats') { G.say('idan_stat'); const P = ['סיכוי שורדה תתעורר: 70%', 'סיכוי שסוויטי תענה לברק: 0.1%', 'סיכוי שאטיאס אכל את הקורנפלקס: 99%', 'סיכוי לפגוע ברונן מהמרפסת: 34%']; G.toast('📊 ' + P[Math.floor(Math.random() * P.length)], 2600); }
  else return false;
  return true;
}
// ---------------- Paprika: sit down and eat (pastries and the famous egg pita) ----------------
const PAPRIKA_MENU = [
  { n: 'פתות ביצים', p: 12, ic: '🥚', d: 'פיתה עם חביתה, סלט וחריף. הדבר האמיתי אחרי מסיבה', e: 25 },
  { n: 'ג׳חנון', p: 14, ic: '🥐', d: 'עם רסק עגבניות וביצה חומה', e: 25 },
  { n: 'מלאווח', p: 14, ic: '🫓', d: 'עם רסק וסחוג', e: 22 },
  { n: 'בורקס גבינה', p: 6, ic: '🥟', d: 'חם מהתנור, עם ביצה ומלפפון חמוץ', e: 12 },
  { n: 'בורקס תפו״א', p: 6, ic: '🥟', d: 'פריך, עם טחינה', e: 12 },
  { n: 'פיצה בייגל', p: 5, ic: '🍕', d: 'הקלאסיקה של שתיים בלילה', e: 10 },
  { n: 'סמבוסק', p: 5, ic: '🥮', d: 'גבינה או תפו״א', e: 10 },
  { n: 'תה עם נענע', p: 3, ic: '🍵', d: 'בכוס זכוכית', e: 5 },
];
function openPaprika() {
  paused = true; $('paprika').classList.remove('hide'); G.say('paprika_waiter', { noSub: false });
  const box = $('papList'); box.innerHTML = '';
  for (const it of PAPRIKA_MENU) {
    const b = document.createElement('button'); b.className = 'pitem';
    const i = document.createElement('i'); i.textContent = it.ic; const t = document.createElement('b'); t.textContent = it.n; const d = document.createElement('small'); d.textContent = it.d; const pr = document.createElement('em'); pr.textContent = it.p + ' ₪';
    b.append(i, t, d, pr);
    b.onclick = () => {
      if (save.money < it.p) { G.toast('אין מספיק כסף. אולי משימה קודם?', 2200); SFX.fail && SFX.fail(); return; }
      G.money(-it.p); SFX.coin(); me.powerT = Math.max(me.powerT || 0, it.e); closePaprika();
      me.ch.doEmote('jake', 1.4); G.toast(`${it.ic} ${it.n}! טעים רצח. +אנרגיה`, 2600);
      if (me.char === 'sapo') G.say('sapo_eat'); else if (me.char === 'omer' && it.n === 'פתות ביצים') G.say('omer_ptut'); else if (me.char === 'atias') G.say('atias_food');
      save.ate = (save.ate || 0) + 1; persist(); if (save.ate >= 5) G.trophy('paprika', 'קבוע בפפריקה');
    };
    box.appendChild(b);
  }
}
function closePaprika() { paused = false; $('paprika').classList.add('hide'); }
$('papClose').onclick = closePaprika;
// ---------------- Keydar's place: "head number fifty", and his father Dror dropping by ----------------
let hazeT = 0;
function puff(x, z, y = 1.0) {   // a little cloud of smoke rising
  for (let k = 0; k < 8; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.12 + Math.random() * 0.1, 8, 6), new THREE.MeshBasicMaterial({ color: '#dfe4e8', transparent: true, opacity: 0.55, depthWrite: false })); m.position.set(x + (Math.random() - 0.5) * 0.3, y + Math.random() * 0.2, z + (Math.random() - 0.5) * 0.3); scene.add(m);
    const v = 0.4 + Math.random() * 0.4, t0 = performance.now(); const iv = setInterval(() => { const t = (performance.now() - t0) / 1000; m.position.y += 0.02 * v; m.scale.setScalar(1 + t * 1.5); m.material.opacity = Math.max(0, 0.55 - t * 0.22); if (t > 2.5) { clearInterval(iv); scene.remove(m); m.geometry.dispose(); } }, 30); }
}
function bongHit() {
  if (me.bongT > 0) return; me.bongT = 1; setTimeout(() => { me.bongT = 0; }, 3800);
  me.ch.doEmote('bong', 3.6); me.speed = 0;
  // the bubbling while he pulls
  if (A.ctx) { const t0 = A.ctx.currentTime + 0.7; for (let k = 0; k < 14; k++) beat(t0 + k * 0.1 + Math.random() * 0.04, 55 + Math.random() * 40, 0.12); }
  setTimeout(() => { const f = Math.sin(me.yaw), g = Math.cos(me.yaw); puff(me.x + f * 0.35, me.z + g * 0.35, 1.65); setTimeout(() => puff(me.x + f * 0.6, me.z + g * 0.6, 1.7), 350); save.heads = (save.heads || 50) + 1; persist(); hazeT = 9; document.body.classList.add('haze');
    G.toast(`💨 ראש מספר ${save.heads}`, 2200); if (save.heads % 4 === 3) G.say('rico_head'); }, 2700);
}
// ---------- people dropping by: at Keydar's, his dad Dror, Tzumi or Haziza come in, have a head and go; in a friend's
// flat, another friend pops in to say hello. And the friend whose home it is, is usually there. ----------
const VISIT_KEYDAR = [
  { id: 'dror', hi: ['dror_hi'], mid: ['dror_ok', 'dror_what'], bye: ['dror_bye'], bong: false },
  { id: 'tzumi', hi: ['tzumi_hi1', 'tzumi_hi2'], mid: ['tzumi_mid1', 'tzumi_mid2'], bye: ['tzumi_bye1', 'tzumi_bye2'], bong: true },
  { id: 'haziza', hi: ['haziza_hi1', 'haziza_hi2'], mid: ['haziza_mid1', 'haziza_mid2'], bye: ['haziza_bye1', 'haziza_bye2'], bong: true },
];
const visCh = {}; let visS = null, visT = 50, visRoom = null;
G.drorNow = () => { visT = 0; };
const vChar = id => visCh[id] || (visCh[id] = (() => { const c = makeCharacter(id); c.root.visible = false; scene.add(c.root); return c; })());
function vSay(ch, line, who) { if (!line) return; if (Array.isArray(line) && line[0] === null) { G.bubble(ch, line[1], 2.8); return; } const id = Array.isArray(line) ? line[Math.floor(Math.random() * line.length)] : line; if (LINES[id]) { G.say(id, { noSub: true }); G.bubble(ch, LINES[id][1], 2.6); } }
function homeSpot(R, fx = 0.3, fz = 0.3) {   // a free spot on the floor of a flat (no furniture), near where you'd stand and chat
  for (let k = 0; k < 40; k++) { const x = R.hx + (k % 2 ? 1 : -1) * (fx + (k % 7) * 0.45), z = R.hz + (fz + Math.floor(k / 7) * 0.5) * (k % 3 ? 1 : -1);
    if (Math.abs(x - R.hx) > R.w / 2 - 0.6 || Math.abs(z - R.hz) > R.d / 2 - 0.6) continue;
    if (!W.colliders.some(b => b.tag !== 'in' && x + 0.4 > b.x0 && x - 0.4 < b.x1 && z + 0.4 > b.z0 && z - 0.4 < b.z1)) return { x, z }; }
  return { x: R.hx, z: R.hz };
}
let homeHost = null;
function stepHomeLife(dt) {
  if (hazeT > 0) { hazeT -= dt; if (hazeT <= 0) document.body.classList.remove('haze'); }
  const r = me.interior, k = r && r.startsWith('home_') ? r.slice(5) : null, owner = k && HOME_OWNER[k];
  // the owner is at home when you come in (back to where he was when you leave)
  if (homeHost && homeHost.k !== k) { const ch = chars[homeHost.id]; if (ch && !ch.busy && !(comp && comp.id === homeHost.id)) { const b = homeHost.back; ch.root.position.set(b.x, 0, b.z); ch.root.rotation.y = b.ry; ch.sit = b.sit; } homeHost = null; }
  if (owner && !homeHost && owner !== me.char) { const ch = chars[owner], R = (W.homeRects || []).find(h => h.k === k);
    if (ch && R && ch.allowed !== false && !ch.busy && !(comp && comp.id === owner) && !Missions.running) { const q = ch.root.position; homeHost = { k, id: owner, back: { x: q.x, z: q.z, ry: ch.root.rotation.y, sit: ch.sit } };
      const sp = homeSpot(R); ch.sit = false; ch.root.position.set(sp.x, 0, sp.z); ch.root.rotation.y = Math.atan2(me.x - sp.x, me.z - sp.z); ch.root.visible = true; } }
  // visitors
  const place = r === 'keydar' && W.keydarDoor ? 'keydar' : k;
  if (visS && visRoom !== place) { visS.ch.root.visible = false; visS = null; }
  if (!place) return;
  if (!visS) { visT -= dt; if (visT > 0) return; visT = (place === 'keydar' ? 70 : 110) + Math.random() * 70; visRoom = place;
    let V, door, to;
    if (place === 'keydar') { V = VISIT_KEYDAR[Math.floor(Math.random() * VISIT_KEYDAR.length)]; door = W.keydarDoor; const B = W.keydarBong; to = { x: B.x + 0.6, z: B.z + 0.6 }; }
    else { const R = (W.homeRects || []).find(h => h.k === k); if (!R) return; const pool = PLAYABLE.filter(id => id !== owner && id !== me.char && !(comp && comp.id === id) && TALK[id] && !G.netPlayerOf?.(id)); if (!pool.length) return;
      const id = pool[Math.floor(Math.random() * pool.length)], T = TALK[id]; V = { id, hi: [T.hi[0][0]], mid: null, bye: [T.bye[0]], bong: false, talk: T };
      door = { x: R.hx, z: R.hz + R.d / 2 - 0.6 }; to = homeSpot(R, 1.1, 0.8);
      for (const [vid, text] of [T.hi[0], T.bye]) if (!LINES[vid]) LINES[vid] = [id, text]; }
    const ch = vChar(V.id); visS = { V, ch, st: 'in', t: 0, door, to }; ch.root.position.set(door.x, 0, door.z); ch.root.visible = true; SFX.door && SFX.door(); return; }
  const S = visS, ch = S.ch, q = ch.root.position; S.t += dt;
  const walkTo = (x, z) => { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d < 0.15) { ch.update(dt, 0, {}); return true; } const st = Math.min(d, 1.3 * dt); q.x += dx / d * st; q.z += dz / d * st; ch.root.rotation.y = Math.atan2(dx, dz); ch.update(dt, 1.3, {}); return false; };
  if (S.st === 'in') { if (S.t > 0.6 && walkTo(S.to.x, S.to.z)) { S.st = 'stay'; S.t = 0; ch.root.rotation.y = Math.atan2(me.x - q.x, me.z - q.z); vSay(ch, S.V.hi); } }
  else if (S.st === 'stay') { ch.update(dt, 0, {});
    if (S.V.bong && S.t > 3 && !S.a) { S.a = 1; ch.doEmote('bong', 3.6); setTimeout(() => puff(q.x, q.z, 1.65), 2700); }
    if (!S.V.bong && S.V.id === 'dror' && S.t > 2.6 && !S.a) { S.a = 1; setTimeout(() => puff(q.x, q.z, 1.7), 300); }
    if (S.V.mid && S.t > 6.5 && !S.b) { S.b = 1; vSay(ch, S.V.mid); if (S.V.id === 'dror') { if (me.char === 'keydar') setTimeout(() => G.say('keydar_dad'), 2600); else if (Math.random() < 0.5) setTimeout(() => G.say('atias_legend'), 2600); } }
    if (S.t > (place === 'keydar' ? 11 : 22)) { S.st = 'out'; S.t = 0; vSay(ch, S.V.bye); } }
  else if (S.st === 'out') { if (S.t > 1.2 && walkTo(S.door.x, S.door.z)) { ch.root.visible = false; visS = null; SFX.door && SFX.door(); } }
}
// ---------------- Rico's back parking: the neighbour who comes out the back door with the rubbish ----------------
let ngb = null, ngbT = 20, ngbS = null; G.neighborNow = () => { ngbT = 0; };
function stepNeighbor(dt) {
  const R = W.ricoBack; if (!R) return;
  const near = !me.interior && Math.hypot(me.x - R.door.x, me.z - R.door.z) < 32;
  if (!near) { if (ngb && ngbS) { ngb.root.visible = false; ngbS = null; } return; }
  if (!ngb) { ngb = makeCharacter('neighbor'); ngb.root.visible = false; scene.add(ngb.root);
    const bag = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshStandardMaterial({ color: '#1b1b1f', roughness: 0.4 })); bag.scale.set(1, 1.3, 1); bag.position.set(0.32, 0.62, 0.08); ngb.root.add(bag); ngb.bag = bag; }
  if (!ngbS) { ngbT -= dt; if (ngbT > 0) return; ngbT = 70 + Math.random() * 50;
    ngbS = { st: 'out', t: 0 }; ngb.bag.visible = true; ngb.root.position.set(R.door.x, 0, R.door.z); ngb.root.visible = true; SFX.door && SFX.door(); return; }
  const S = ngbS; S.t += dt; const q = ngb.root.position;
  const walkTo = (x, z) => { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d < 0.2) { ngb.update(dt, 0, {}); return true; } const s = Math.min(d, 1.2 * dt); q.x += dx / d * s; q.z += dz / d * s; ngb.root.rotation.y = Math.atan2(dx, dz); ngb.update(dt, 1.2, {}); return false; };
  const line = (l, d = 2.6) => { G.say(l, { noSub: true }); G.bubble(ngb, LINES[l][1], d); };
  if (S.st === 'out') { if (S.t > 0.5 && walkTo(R.bins.x, R.bins.z)) { S.st = 'bins'; S.t = 0; ngb.doEmote('hands', 1.0); setTimeout(() => { if (ngb.bag) ngb.bag.visible = false; SFX.door && SFX.door(); }, 700); } }
  else if (S.st === 'bins') { ngb.update(dt, 0, {}); if (S.t > 1.4 && !S.a) { S.a = 1; ngb.root.rotation.y = Math.atan2(me.x - q.x, me.z - q.z); line(Math.random() < 0.5 ? 'ngb_again' : 'ngb_sleep'); }
    if (S.t > 4.2 && !S.b) { S.b = 1; const ans = Math.random() < 0.5 ? 'rico_ngb' : null; if (ans && LINES[ans]) G.say(ans); }
    if (S.t > 5.5) { S.st = 'back'; S.t = 0; if (Math.random() < 0.6) line('ngb_bye', 2.2); } }
  else if (S.st === 'back') { if (walkTo(R.door.x, R.door.z)) { ngb.root.visible = false; ngbS = null; SFX.door && SFX.door(); } }
}
// ---------------- the roda in Sapo's unit: your character plays capoeira in the circle, to the berimbau ----------------
// The berimbau keeps the beat; every other beat a move is called. Tap that move as the ring closes on the beat:
// meia lua, armada, au (cartwheel), mortal (back flip), queda. Between the moves the body keeps the ginga.
const RODA_MOVES = [['meia', 'מאיה לואה'], ['armada', 'ארמאדה'], ['au', 'אאו'], ['mortal', 'מורטל'], ['queda', 'קדה']];
let roda = null;
function startRoda(t) {
  if (roda || me.car) return; closeTalk(); if (me.seated) standUp();
  const cx = t.x, cz = t.z; me.x = cx; me.z = cz; me.yaw = 0; me.roda = true;
  const host = me.char !== 'sapo' ? chars.sapo : chars.cogumelo;
  if (host && host.root.visible) { host.busy = true; host._rodaHome = { x: host.root.position.x, z: host.root.position.z, ry: host.root.rotation.y, sit: host.sit }; host.sit = false; host.root.position.set(cx + 1.7, 0, cz + 0.3); host.root.rotation.y = Math.atan2(cx - host.root.position.x, cz - host.root.position.z); }
  const ov = document.createElement('div'); ov.id = 'roda'; ov.innerHTML = `<div class="rtop"><b>רודה · קפוארה ואקרובטיקה</b><span id="rodaScore">0</span><button id="rodaX">יציאה</button></div><div class="rcall"><div id="rodaRing"></div><div id="rodaCall">ג׳ינגה…</div></div><div class="rbtns"></div>`;
  document.body.appendChild(ov); $('hud').classList.add('rodaOn');
  const btns = ov.querySelector('.rbtns'); for (const [k, n] of RODA_MOVES) { const b = document.createElement('button'); b.textContent = n; b.dataset.k = k; b.onpointerdown = e => { e.preventDefault(); press(k); }; btns.appendChild(b); }
  const BEAT = 0.7, LEN = 36; let t0 = performance.now() / 1000 + 1.2, beatN = -1, call = null, score = 0, combo = 0, ended = false, moveCd = 0;
  roda = { cx, cz, ov, host, tick(dt) {
    const now = performance.now() / 1000 - t0; const bn = Math.floor(now / BEAT);
    if (bn > beatN && now >= 0) { beatN = bn; if (A.ctx) berimbau(A.ctx.currentTime + 0.01, bn % 4 === 3 ? 247 : bn % 2 ? 220 : 196);
      if (bn % 2 === 0 && now < LEN) { if (call && !call.done) { combo = 0; flash('פספוס'); } call = { k: RODA_MOVES[Math.floor(Math.random() * RODA_MOVES.length)], at: (bn + 2) * BEAT, done: false }; $('rodaCall').textContent = call.k[1]; ov.querySelectorAll('.rbtns button').forEach(b => b.classList.toggle('next', b.dataset.k === call.k[0])); }
      if (host && host.root.visible && bn % 4 === 0) host.doEmote && host.doEmote(me.char === 'sapo' ? 'ginga' : 'hands', 0.6); }
    if (call && !call.done) { const left = call.at - now; const k = Math.max(0, Math.min(1, left / (BEAT * 2))); $('rodaRing').style.transform = `scale(${0.35 + k * 1.3})`; $('rodaRing').style.opacity = String(0.4 + (1 - k) * 0.6); if (left < -0.35) { call.done = true; combo = 0; flash('פספוס'); } }
    if ((me.ch.emote || 0) <= 0) me.ch.doEmote('ginga', 99);
    me.x = cx; me.z = cz; me.ch.root.position.set(cx, 0, cz); me.ch.root.rotation.y = me.yaw; me.ch.update(dt, 0, {});
    if (now > LEN + 1 && !ended) { ended = true; finish(); }
  } };
  const flash = txt => { const c = $('rodaCall'); if (c) { c.textContent = txt; c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); } };
  function press(k) {
    const now = performance.now() / 1000 - t0; if (moveCd > now) return; moveCd = now + 0.35;
    const dur = { meia: 1.1, armada: 1.0, au: 1.3, mortal: 1.25, queda: 1.2 }[k]; me.ch.doEmote(k, dur); setTimeout(() => { if (roda) me.ch.doEmote('ginga', 99); }, dur * 1000);
    if (k === 'mortal' || k === 'au') SFX.jump();
    if (!call || call.done) { flash('לא בזמן'); combo = 0; return; }
    const d = Math.abs(call.at - now);
    if (call.k[0] !== k) { flash('לא התנועה הזאת'); combo = 0; call.done = true; return; }
    call.done = true; combo++; const pts = (d < 0.18 ? 150 : d < 0.4 ? 90 : 40) * (1 + Math.min(4, combo - 1) * 0.25); score += Math.round(pts);
    $('rodaScore').textContent = score + (combo > 1 ? ` · ×${combo}` : ''); flash(d < 0.18 ? 'אשה! מושלם' : d < 0.4 ? 'יפה!' : 'כמעט'); if (combo % 5 === 0) SFX.coin();
  }
  function finish() {
    const ok = score >= 1800; if (ok) G.trophy('roda', 'מלך הרודה'); G.money(Math.floor(score / 250)); addBond(me.char === 'sapo' ? 'cogumelo' : 'sapo', 'roda');
    const c = $('rodaCall'); if (c) c.textContent = `${score} נקודות · ${ok ? 'אשה! הרודה שלך' : 'עוד אימון ואתה שם'}`; ov.querySelector('.rbtns').innerHTML = '<button id="rodaAgain">עוד סיבוב</button>';
    $('rodaAgain').onclick = () => { endRoda(); startRoda(t); };
  }
  $('rodaX').onclick = endRoda;
  // the camera sways around the circle on the side where the room is widest, and never goes through a wall
  const I = me.interior && W.interiors[me.interior]; const base = I ? Math.atan2(I.x - cx, I.z - cz) : 0;
  G.camOverride = cam => { cam = camera; const a = base + Math.sin(performance.now() / 2600) * 0.55; let px = cx + Math.sin(a) * 3.3, pz = cz + Math.cos(a) * 3.3;
    if (I) { px = Math.max(I.x - I.w / 2 + 0.3, Math.min(I.x + I.w / 2 - 0.3, px)); pz = Math.max(I.z - I.d / 2 + 0.3, Math.min(I.z + I.d / 2 - 0.3, pz)); }
    cam.position.set(px, 1.75, pz); cam.lookAt(cx, 0.85, cz); };
  G.toast('הברימבאו מתחיל. לחצו על התנועה כשהעיגול נסגר', 2600);
}
function endRoda() {
  if (!roda) return; const { ov, host } = roda; ov.remove(); $('hud').classList.remove('rodaOn'); G.camOverride = null; me.roda = false; me.ch.emote = 0; me.ch.doEmote && me.ch.doEmote('jake', 0.01);
  if (host && host._rodaHome) { const h = host._rodaHome; host.root.position.set(h.x, 0, h.z); host.root.rotation.y = h.ry; host.sit = h.sit; host.busy = false; host._rodaHome = null; }
  roda = null;
}
G.startRoda = () => { const t = W.triggers.find(q => q.game === 'roda'); if (t) startRoda(t); };
// sitting down (a sofa), lying down for a rest (a bed), watching TV, opening a fridge
function sitDown(seat, extra = {}) {
  if (me.car) return; closeTalk(); me.seated = { ...seat, ...extra }; me.x = seat.x; me.z = seat.z; me.yaw = seat.ry; me.ch.sit = true;
  if (comp && !comp.car) compBeside();
  G.toast(extra.rest ? '😴 נחים קצת… (להזיז את הג׳ויסטיק כדי לקום)' : '🛋️ ישבת. להזיז את הג׳ויסטיק כדי לקום', 2400);
}
function standUp() { const S = me.seated; if (!S) return; me.seated = null; me.ch.sit = false; me.x += Math.sin(S.ry) * 0.75; me.z += Math.cos(S.ry) * 0.75; pushOut(me, 0.35); if (S.tv) { tvStop(); if (G.camOverride === tvCam) G.camOverride = null; camYaw = S.ry; } }
G.standUp = standUp;
G.fadeRest = () => { const f = document.createElement('div'); f.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;transition:opacity 1.2s;z-index:40;pointer-events:none;display:grid;place-items:center;color:#fff;font:700 24px Rubik'; f.textContent = '💤'; document.body.appendChild(f);
  requestAnimationFrame(() => f.style.opacity = '0.85'); setTimeout(() => { G.setTime && G.setTime(((G.getTime ? G.getTime() : 12) + 1.5) % 24); me.powerT = 30; }, 2200); setTimeout(() => { f.style.opacity = '0'; G.toast('😌 נחת שעה וחצי. מלא אנרגיה', 2600); }, 4200); setTimeout(() => f.remove(), 5600); };
// ---------- the TVs show the real episodes of "הזולה של ברק" (45-second pieces, the original footage) ----------
const EPS = { 1: 'ג׳ייק', 2: 'אילת – שקשוקה?!', 3: 'אצל קידר – ראש מספר 50', 4: 'האודיסיאה של לביא', 5: 'החמסה – ספיישל רונן', 6: 'באג 2000', 7: 'שלומפי חוגג ומארח', 8: 'תעלומת המק״טים והכיור', 9: 'האפטר של ברק', 10: 'הפלישה לסביון', 11: 'הבונקר של אטיאס', 12: 'סאפו בעל לב הזהב', 13: 'Call of Zula', 14: 'מבצע קפלינסקי', 15: 'בוא רק אני אתה וירון!', 16: 'לילות הצוף', 17: 'יומולדת לועזי לברק', 18: 'Grand Theft Zula VI', 19: 'הממיר של אטיאס', 20: 'המרד של שלומפי' };
// each place starts with the episodes that happened there, or star its owner; then all the rest
const TV_PREF = { zula: [1, 6, 17, 18], keydar: [3, 13], home_h_atias: [19, 11, 5], home_h_sapo: [12, 2], home_h_sagy: [13, 4, 2], home_h_rico: [9, 3, 8], home_h_shimesh: [5, 3, 1, 10], home_h_omer: [15, 16], home_h_cogu: [4, 7], home_h_shlompi: [7, 20], home_h_gili: [14, 10], home_h_idan: [10, 14], home_h_pesach: [8, 16], after: [9] };
let tvEl = null, tvTex = null, tvCur = null;
function tvList(room) { const pref = TV_PREF[room] || []; const rest = Object.keys(EPS).map(Number).filter(n => !pref.includes(n)).sort(() => Math.random() - 0.5); return [...pref, ...rest, 'trailer']; }
function tvPlay(screen, room, opts = {}) {
  tvStop();
  if (!tvEl) { tvEl = document.createElement('video'); tvEl.playsInline = true; tvEl.setAttribute('playsinline', ''); tvEl.preload = 'auto'; tvEl.crossOrigin = 'anonymous';
    tvTex = new THREE.VideoTexture(tvEl); tvTex.colorSpace = THREE.SRGBColorSpace; tvTex.minFilter = THREE.LinearFilter; tvTex.generateMipmaps = false;
    tvEl.addEventListener('ended', () => { if (tvCur) tvNext(); }); }
  const m = screen.material; const keep = { map: m.map, emissiveMap: m.emissiveMap, color: m.color && m.color.clone(), emissive: m.emissive && m.emissive.clone(), ei: m.emissiveIntensity };
  // the picture is 16:9; crop it to the screen's own shape (old TVs are 4:3) instead of squashing it
  // the whole picture, never cropped or zoomed: on an old 4:3 set it is letterboxed (the screen shrinks to 16:9 inside
  // its frame, the dark set around it shows as the black bars)
  const g = screen.geometry.parameters || {}; const sa = (g.width || 16) / (g.height || 9), va = 16 / 9;
  tvTex.repeat.set(1, 1); tvTex.offset.set(0, 0); keep.scale = screen.scale.clone();
  if (sa < va) screen.scale.y = keep.scale.y * sa / va; else if (sa > va) screen.scale.x = keep.scale.x * va / sa;
  if (m.isMeshBasicMaterial) { m.map = tvTex; m.color.set('#ffffff'); }
  else { m.map = null; m.color.set('#000000'); m.emissive.set('#ffffff'); m.emissiveMap = tvTex; m.emissiveIntensity = 1; }
  m.needsUpdate = true;
  tvCur = { screen, keep, room, list: tvList(room), i: -1, sound: opts.sound !== false };
  tvNext(); return tvCur;
}
function tvNext() {
  if (!tvCur) return; const T = tvCur; T.i = (T.i + 1) % T.list.length; const e = T.list[T.i];
  tvEl.src = 'tv/' + (e === 'trailer' ? 'trailer' : 'ep' + e) + '.mp4';
  tvEl.muted = !T.sound; tvEl.volume = Math.min(1, ((save.set.voice ?? 100) / 100) * 0.9);
  tvEl.play().catch(() => { tvEl.muted = true; tvEl.play().catch(() => { }); });
  SFX.click(); G.toast('📺 ' + (e === 'trailer' ? 'הזולה של ברק · הטריילר הרשמי' : `הזולה של ברק · פרק ${e}: ${EPS[e]}`) + (IS_TOUCH ? '  ·  פעולה = ערוץ הבא' : '  ·  E = ערוץ הבא'), 3200);
}
function tvStop() {
  if (!tvCur) return; const { screen, keep } = tvCur; tvCur = null;
  try { tvEl.pause(); tvEl.removeAttribute('src'); tvEl.load(); } catch (e) { }
  if (keep.scale) screen.scale.copy(keep.scale);
  const m = screen.material; m.map = keep.map; m.emissiveMap = keep.emissiveMap; if (keep.color) m.color.copy(keep.color); if (keep.emissive) m.emissive.copy(keep.emissive); if (keep.ei != null) m.emissiveIntensity = keep.ei; m.needsUpdate = true;
}
G.tvPlaying = () => !!tvCur;
// ---------- online helpers: where someone is, calling a real friend, the players panel, the invite ----------
const PLACE_OF_ROOM = { zula: 'zula', after: 'after', keydar: 'keydar', tsuf: 'tsuf' };
G.whereIs = p => {
  if (!p) return '';
  if (p.interior || p.i) { const r = p.interior || p.i; const k = r.startsWith('home_') ? r.slice(5) : PLACE_OF_ROOM[r] || r; const P = PLACES[k]; return (P ? P.name.split(' – ')[0] : 'בפנים') ; }
  let best = null, bd = 1e9; for (const P of Object.values(PLACES)) { const d = Math.hypot(P.x - p.x, P.z - p.z); if (d < bd) { bd = d; best = P; } }
  const n = best ? best.name.split(' – ')[0] : ''; return (p.car ? '🚗 ' : '') + (bd < 25 ? n : 'ליד ' + n);
};
G.netPlayerOf = char => { for (const r of Net.remotes.values()) if (r.char === char) return r; return null; };
G.netCall = id => { const p = G.player(); const o = p.interior ? outside[p.interior] : p; Net.send({ t: 'call', to: id, x: o ? o.x : p.x, z: o ? o.z : p.z, nick: save.nick || CAST[me.char].name, char: me.char }); };
G.netCalled = (from, d) => { SFX.nokia && SFX.nokia(); G.vib && G.vib(200); G.gps = { x: d.x, z: d.z }; GPSR.key = ''; updateGPS(0); G.big && G.big('📞 ' + (d.nick || 'חבר') + ' קורא לך', 'הוא מסומן לך במפה. יאללה, בוא!'); };
function openPlayers() {
  const box = $('playersList'); if (!box) return; box.innerHTML = '';
  for (const P of roomInfo()) { const row = document.createElement('div'); row.className = 'prow';
    const img = document.createElement('img'); img.src = 'heads/' + P.char + '.webp'; img.alt = '';
    const t = document.createElement('div'); t.innerHTML = `<b style="color:${(CAST[P.char] || {}).col || '#fff'}"></b><small></small>`; t.querySelector('b').textContent = P.nick + (P.me ? ' (אני)' : '') + (P.host ? ' 👑' : '') + (P.talking ? ' 🎙️' : ''); t.querySelector('small').textContent = (CAST[P.char] ? CAST[P.char].name : '') + ' · ' + (P.where || '');
    row.append(img, t);
    if (!P.me) { const go = document.createElement('button'); go.className = 'btn alt'; go.textContent = '📍 לסמן'; go.onclick = () => { const o = P.i ? outside[P.i] || (P.i.startsWith('home_') && PLACES[P.i.slice(5)]) : { x: P.x, z: P.z }; if (o) { G.gps = { x: o.x, z: o.z }; GPSR.key = ''; updateGPS(0); G.toast('📍 ' + P.nick + ' מסומן במפה'); } $('players').classList.add('hide'); };
      const call = document.createElement('button'); call.className = 'btn'; call.textContent = '📞 לקרוא'; call.onclick = () => { G.netCall(P.id); G.toast('📞 שלחתי ל' + P.nick + ' את המיקום שלך'); $('players').classList.add('hide'); }; row.append(go, call); }
    box.appendChild(row); }
  $('playersCount').textContent = `${roomInfo().length} מתוך ${NET_MAX} בחדר · קוד ${Net.code || ''}`;
  $('players').classList.remove('hide');
}
function shareInvite() {
  const code = Net.code; if (!code) return; const url = location.origin + location.pathname + '#join-' + code;
  const txt = `בואו לזולה! 🥚 הזולה של ברק – המשחק\nלוחצים על הקישור ונכנסים ישר לחדר (קוד ${code}):`;
  if (navigator.share) navigator.share({ title: 'הזולה של ברק', text: txt, url }).catch(() => { });
  else (navigator.clipboard ? navigator.clipboard.writeText(txt + '\n' + url) : Promise.reject()).then(() => G.toast('ההזמנה הועתקה. הדביקו בקבוצה'), () => G.toast('קוד החדר: ' + code));
}
G.shareInvite = shareInvite;
// watching: the camera sits just behind and above your shoulder and looks at the screen, which fills the middle of the view
let tvCamAt = null; const _sp = new THREE.Vector3(), _cp = new THREE.Vector3();
function tvCam(cam) {
  cam = camera; if (!tvCamAt || !me.seated) return; tvCamAt.getWorldPosition(_sp);
  const dx = _sp.x - me.x, dz = _sp.z - me.z, d = Math.hypot(dx, dz) || 1;
  // close enough that the picture fills the view, never further back than your seat
  const g = tvCamAt.geometry.parameters || {}; const back = Math.min(d + 0.5, (g.width || 0.6) * 2.1 + 0.35);
  _cp.set(_sp.x - dx / d * back, _sp.y + 0.12 + back * 0.08 + (back > d ? 0.5 : 0), _sp.z - dz / d * back);
  cam.position.lerp(_cp, 0.15); cam.lookAt(_sp.x, _sp.y - 0.05, _sp.z);
}
const FRIDGE = [['🥣 קורנפלקס עם חלב', 'קורנפלקס. אטיאס היה גאה בך.'], ['🥤 קולה קרה', 'קולה של אחרי חצות. אין כמו זה.'], ['🍳 שקשוקה מאתמול', 'שקשוקה קרה ישר מהמחבת. מושלם.'], ['🥚 ביצה קשה', 'ביצה קשה. אריה בטח ספר אותן.'], ['🍉 אבטיח', 'חתיכת אבטיח. הקיץ בפתח תקווה.'], ['🧀 גבינה לבנה', 'גבינה לבנה עם הכפית. אל תספר.']];
function openFridge(t) {
  const it = FRIDGE[(G.fridgeN = ((G.fridgeN ?? -1) + 1)) % FRIDGE.length]; me.ch.doEmote && me.ch.doEmote('reach', 1.4); SFX.click();
  me.powerT = Math.max(me.powerT || 0, 15); G.toast(`${it[0]} · ${it[1]} (+אנרגיה)`, 3000);
  if (t.who === 'sapo' && me.char !== 'sapo' && chars.sapo && chars.sapo.root.visible) setTimeout(() => { const l = 'sapo_t_tease'; if (LINES[l]) friendSay('sapo', l); }, 900);
}
function triggerUse(t) {
  if (t.id === 'sit') { sitDown(t.seat); return; }
  if (t.id === 'bed') { sitDown(t.seat, { rest: 7 }); G.fadeRest && G.fadeRest(); return; }
  if (t.id === 'tv') { const sofaT = W.triggers.filter(q => q.id === 'sit' && Math.hypot(q.seat.x - t.x, q.seat.z - t.z) < 7 && Math.cos(q.seat.ry - t.face) > 0.5).sort((a, b) => Math.hypot(a.seat.x - t.x, a.seat.z - t.z) - Math.hypot(b.seat.x - t.x, b.seat.z - t.z))[0];
    const T = { screen: t.screen }; const seat = t.seat || (sofaT ? sofaT.seat : { x: me.x, z: me.z, ry: t.face }); if (!t.seat && !sofaT) me.yaw = t.face; sitDown(seat, { tv: T }); if (t.screen) { tvPlay(t.screen, me.interior); tvCamAt = t.screen; G.camOverride = tvCam; } return; }
  if (t.id === 'fridge' && t.who) { openFridge(t); return; }
  if (Missions.trigger(t.id)) return;
  if (t.id === 'fridge') { if (me.char === 'atias') { G.say('atias_corn'); G.toast('אטיאס חיסל את הקורנפלקס של ברק. +אנרגיה'); me.powerT = 20; } else { G.say('barak_corn'); bumpWanted('v', 1); } }
  else if (t.id === 'pc') Missions.openPhone('icq');
  else if (t.id === 'backgammon') Mini.start('backgammon');
  else if (t.id === 'dance') Mini.start('dance');
  else if (t.id === 'wardrobe') openWardrobe(t.who);
  else if (t.id === 'paprika_menu') openPaprika();
  else if (t.id === 'bong' || t.id === 'trunk') bongHit();
  else if (homeAct(t)) { }
  else if (t.game === 'roda') startRoda(t);
  else if (t.game) Mini.start(t.game);   // the activity in a friend's home
}
function doCar() {
  initAudio(); if (!playing || paused || inMini) return;
  if (ride) { rideAction(); return; }
  if (me.car) { exitCar(); return; }
  let best = null, bd = 5.2; for (const c of [...cars, ...traffic]) { if (!c.drivable || c.driver) continue; const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < bd) { bd = d; best = c; } }
  if (!best) {   // a car parked on the street: it becomes a real car you can drive off in
    let pc = null, pd = 4.2; for (const c of (W.parkedCars || [])) { if (c.taken) continue; const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < pd) { pd = d; pc = c; } }
    if (pc) { W.takeParked(pc); const types = ['subaru', 'rover', 'uno', 'subaru', 'uno']; const t = types[Math.floor(Math.abs(Math.sin(pc.x * 12.9 + pc.z * 78.2)) * types.length)];
      best = addCar(t, pc.x, pc.z, pc.yaw, { col: pc.col }); SFX.door && SFX.door(); }
  }
  if (best) enterCar(best); else G.toast('אין רכב קרוב');
}
let jakeCd = 0;
function doJake() {
  initAudio(); if (!playing || jakeCd > 0) return; jakeCd = 2.2;
  me.ch.doEmote('jake', 1.8); G.say(JAKE[me.char] || 'barak_jake'); Net.send({ t: 'emo', k: 'jake' }); G.emit('jake');
}
// in a car the yellow button becomes the radio: it shows a radio icon, and a strip on top names the station and says how to change it
function radioUI(on) {
  const b = $('bPow'), rp = $('radioPill'); if (!b || !rp) return;
  b.classList.toggle('radio', on); $('powLbl').textContent = on ? 'תחנה' : 'כוח'; $('keys') && $('keys').classList.toggle('carhide', on);
  if (on) { rp.innerHTML = ''; const n = document.createElement('b'); n.textContent = '📻 ' + radioName(); const h = document.createElement('small'); h.textContent = IS_TOUCH ? 'להחלפת תחנה: הכפתור 📻' : 'להחלפת תחנה: R'; rp.append(n, h); rp.classList.remove('hide'); rp.classList.remove('flash'); void rp.offsetWidth; rp.classList.add('flash'); clearTimeout(radioUI.t); radioUI.t = setTimeout(() => rp.classList.add('hide'), 2600); }
  else rp.classList.add('hide');
}
// which music plays where: inside a place it is loud and clear; outside, close by, you hear it muffled through the walls
const VENUES = [
  { place: 'tsuf', room: 'tsuf', track: 'fm_trance1', vol: 0.9, out: 30 },
  { place: 'pitz', room: null, track: 'fm_mizrahi1', vol: 0.32, out: 14 },
  { place: 'zula', room: 'zula', track: 'fm_mizrahi2', vol: 0.3, out: 0 },
  { place: 'after', room: 'after', track: 'fm_rock1', vol: 0.55, out: 12 },
  { place: 'keydar', room: 'keydar', track: 'fm_acoustic1', vol: 0.35, out: 0 },
  { place: 'paprika', room: null, track: 'fm_mizrahi2', vol: 0.3, out: 16 },
];
const HOME_TRACK = { h_cogu: 'fm_hiphop1', h_atias: 'fm_mizrahi1', h_rico: 'fm_rock2', h_idan: 'fm_acoustic2', h_shimesh: 'fm_rock1', h_shlompi: 'fm_acoustic1', h_gili: 'fm_hiphop2', h_sagy: 'fm_rock1', h_pesach: 'fm_hiphop1', h_omer: 'fm_trance2', h_sapo: 'fm_mizrahi2' };
// what each home's stereo plays: its own disc by default; you can put on another disc, or switch it off
const HIFI = ['fm_mizrahi1', 'fm_rock1', 'fm_hiphop1', 'fm_acoustic1', 'fm_trance1', 'fm_mizrahi2', 'fm_rock2', 'fm_hiphop2', 'fm_acoustic2', 'fm_trance2'];
const HIFI_NAME = { fm_mizrahi1: 'מזרחית', fm_mizrahi2: 'מזרחית', fm_rock1: 'רוק ישראלי', fm_rock2: 'רוק ישראלי', fm_hiphop1: 'היפ הופ', fm_hiphop2: 'היפ הופ', fm_acoustic1: 'אקוסטי', fm_acoustic2: 'אקוסטי', fm_trance1: 'טראנס', fm_trance2: 'טראנס' };
const hifiState = {};   // home -> track, or 'off'
const homeTrack = k => hifiState[k] === 'off' ? null : hifiState[k] || HOME_TRACK[k];
function hifiNext(k) {
  const cur = homeTrack(k);
  if (!cur) { hifiState[k] = HOME_TRACK[k] || HIFI[0]; }
  else { const own = HOME_TRACK[k]; const order = [own, ...HIFI.filter(t => t !== own)]; const i = order.indexOf(cur); hifiState[k] = i === order.length - 1 ? 'off' : order[i + 1]; }
  venueT = 0; SFX.click(); const t = homeTrack(k);
  G.toast(t ? '📻 ' + HIFI_NAME[t] + (t === HOME_TRACK[k] ? ' · הדיסק של הבית' : '') : '📻 הסטריאו כבוי', 1800);
}
let venueT = 0;
function stepVenue(dt) {
  venueT -= dt; if (venueT > 0) return; venueT = 0.3;
  if (!playing || me.car || inMini || (tvCur && tvCur.sound)) { venueMusic(null, 0); if (tvCur && me.interior !== tvCur.room) tvStop(); return; }
  if (tvCur && me.interior !== tvCur.room) tvStop();
  const r = me.interior;
  if (r && r.startsWith('home_')) { const k = r.slice(5); const tr = homeTrack(k);
    if (tr) { const S = W.stereos && W.stereos[k]; const dd = S ? Math.hypot(S.x - me.x, S.z - me.z) : 3; venueMusic(tr, 0.13 * Math.max(0.4, Math.min(1, 1.6 / Math.max(1, dd)))); return; }
    venueMusic(null, 0); return; }
  for (const v of VENUES) {
    if (r && r === v.room) { venueMusic(v.track, v.vol); return; }
    const p = PLACES[v.place]; if (!r && p && v.out) { const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < v.out) { venueMusic(v.track, v.vol * (v.room ? 0.5 : 1) * Math.pow(1 - d / v.out, 1.3), !!v.room); return; } }
  }
  venueMusic(null, 0);
}
// arriving somewhere, your friend says a few words (his own home gets "oh... I'm home")
const HOME_OWNER = { h_cogu: 'cogumelo', h_atias: 'atias', h_rico: 'rico', h_idan: 'idan', h_shimesh: 'shimesh', h_shlompi: 'shlompi', h_gili: 'gili', h_sagy: 'sagy', h_pesach: 'pesach', h_omer: 'omer', h_sapo: 'sapo' };
let arriveCd = 0, lastArr = '';
function arriveSay(where) {
  if (arriveCd > performance.now() || where === lastArr) return; const c = me.char; let k = null;
  if (where.startsWith('home_')) k = HOME_OWNER[where.slice(5)] === c ? 'home' : 'friend';
  else if (['zula', 'tsuf', 'after', 'pitz'].includes(where)) k = where;
  if (!k || !LINES[`${c}_arr_${k}`]) return;
  lastArr = where; arriveCd = performance.now() + 8000;
  setTimeout(() => { if (!talkOpen) G.say(`${c}_arr_${k}`, { amb: true }); }, 700);
}
let pitzNear = false;
function stepArrive() { const p = PLACES.pitz; if (!p || me.interior || me.car) return; const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < 7 && !pitzNear) { pitzNear = true; arriveSay('pitz'); } else if (d > 16) { pitzNear = false; if (lastArr === 'pitz') lastArr = ''; } }
function doPower() {
  initAudio(); if (!playing || paused) return;
  if (me.car) { radioCycle(); radioUI(true); SFX.click && SFX.click(); return; }
  if (me.powerCd > 0) { G.toast('הכוח נטען עוד ' + Math.ceil(me.powerCd) + ' שניות'); return; }
  me.powerCd = 30; me.powerT = 12; const c = CAST[me.char]; G.toast('⚡ ' + c.power + ': ' + c.powerDesc, 3000);
  const lines = CATCH[me.char]; if (lines) G.say(lines[0]);
  me.ch.doEmote(me.char === 'cogumelo' || me.char === 'sapo' ? 'ginga' : 'hands', 1.6);
  if (me.char === 'rico' && G.wanted.k > 0) { G.wanted.k = Math.max(0, G.wanted.k - 2); G.toast('ריקו לחש לקפלינסקי משהו. הוא מבולבל.'); }
  if (me.char === 'sapo') { me.powerT = 12; }
  if (me.char === 'atias') { me.eggs += 6; }
  if (me.char === 'barak') { me.eggs += 12; bumpNoise(1); }
  if (me.char === 'omer') { /* pulls nearest friend: purely for fun */ }
  Net.send({ t: 'emo', k: 'power' });
}

// ---------------- eggs ----------------
const eggGeo = new THREE.SphereGeometry(0.075, 14, 10); const eggMat = new THREE.MeshStandardMaterial({ color: '#fbf3e2', roughness: 0.35, emissive: '#3a3020', emissiveIntensity: 0.15 });
// a splat: an irregular wet white with a glossy yolk, drawn once into a texture
const splatTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.translate(128, 128);
  x.fillStyle = 'rgba(255,248,225,0.85)'; x.beginPath(); for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, r = 70 + Math.sin(i * 2.7) * 18 + (i % 5 === 0 ? 34 : 0); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill();
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.3, r = 95 + (i % 3) * 14; x.beginPath(); x.arc(Math.cos(a) * r, Math.sin(a) * r, 6 + (i % 4) * 3, 0, 7); x.fill(); }
  const g = x.createRadialGradient(-8, -10, 4, 0, 0, 40); g.addColorStop(0, '#ffe9a0'); g.addColorStop(0.35, '#ffbf1f'); g.addColorStop(1, '#f29a00'); x.fillStyle = g; x.beginPath(); x.ellipse(0, 0, 40, 34, 0.3, 0, 7); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.8)'; x.beginPath(); x.ellipse(-12, -12, 10, 6, -0.6, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const splatGeo = new THREE.PlaneGeometry(0.62, 0.62); const splatMat = new THREE.MeshStandardMaterial({ map: splatTex, roughness: 0.15, metalness: 0.05, emissive: '#ffffff', emissiveMap: splatTex, emissiveIntensity: 0.25, transparent: true, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const yolkGeo = new THREE.SphereGeometry(0.085, 12, 8).scale(1, 1, 0.45); const yolkMat = new THREE.MeshStandardMaterial({ color: '#ffb000', roughness: 0.15, emissive: '#5a3000', emissiveIntensity: 0.2 });
// shell bits and droplets that fly out when an egg breaks
const shellGeo = new THREE.TetrahedronGeometry(0.035); const shellMat = new THREE.MeshStandardMaterial({ color: '#fbf3e2', roughness: 0.5 });
const dropGeo = new THREE.SphereGeometry(0.025, 6, 4); const dropMat = new THREE.MeshStandardMaterial({ color: '#ffc21f', roughness: 0.2 });
const bits = [];
function burstAt(x, y, z, n) {
  for (let i = 0; i < 12; i++) { const shell = i < 6; const m = new THREE.Mesh(shell ? shellGeo : dropGeo, shell ? shellMat : dropMat); m.position.set(x, y, z); scene.add(m);
    const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 2.5; bits.push({ m, vx: Math.cos(a) * sp + n.x * 2, vy: 2 + Math.random() * 2.5 + n.y * 1.5, vz: Math.sin(a) * sp + n.z * 2, t: 0 }); }
}
function stepBits(dt) { for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.t += dt; b.vy -= 14 * dt; b.m.position.x += b.vx * dt; b.m.position.y = Math.max(0.02, b.m.position.y + b.vy * dt); b.m.position.z += b.vz * dt; b.m.rotation.x += dt * 9; if (b.m.position.y <= 0.02) { b.vx *= 0.6; b.vz *= 0.6; } if (b.t > 0.7) { scene.remove(b.m); bits.splice(i, 1); } } }
function eggTargets() {
  const t = [];
  for (const c of [...cars, ...traffic, ...(chaser ? [chaser] : [])]) if (c !== me.car) t.push({ kind: 'car', o: c, x: c.x, y: 1.0, z: c.z, r: 2.0 });
  for (const [id, ch] of Object.entries(chars)) if (ch.root.visible && ch.root.parent === scene) { const p = ch.root.position; t.push({ kind: 'char', id, o: ch, x: p.x, y: 1.2, z: p.z, r: 0.72 }); }
  for (const c of G.extraCars) t.push({ kind: 'car', o: c, x: c.x, y: 1.0, z: c.z, r: 2.0 });
  for (const p of peds) if (p.ch.root.visible) t.push({ kind: 'ped', id: p.id, o: p, x: p.x, y: 1.2, z: p.z, r: 0.72 });
  for (const r of Net.remotes.values()) if (r.ch) { const p = r.ch.root.getWorldPosition(new THREE.Vector3()); t.push({ kind: 'player', id: r.id, o: r, x: p.x, y: 1.2, z: p.z, r: 0.65 }); }
  return t;
}
function targetVel(t) {
  if (t.kind === 'car') { const c = t.o; return { x: Math.sin(c.yaw || 0) * (c.speed || 0), z: Math.cos(c.yaw || 0) * (c.speed || 0) }; }
  if (t.kind === 'player') { const r = t.o; if (r.tgt && r.pos) return { x: (r.tgt.x - r.pos.x) * 8, z: (r.tgt.z - r.pos.z) * 8 }; }
  if (t.kind === 'ped') { const q = t.o; if (q.vx != null) return { x: q.vx, z: q.vz }; }
  if (t.kind === 'char') { const v = t.o.root.userData.v; if (v) return v; }
  return { x: 0, z: 0 };
}
// an egg in the face: yolk running down your screen for a moment
function yolkScreen() {
  let f = $('yolk'); if (!f) { f = document.createElement('div'); f.id = 'yolk'; f.style.cssText = 'position:fixed;inset:0;z-index:19;pointer-events:none;opacity:0;transition:opacity .25s'; document.body.appendChild(f); }
  const blobs = []; for (let k = 0; k < 5; k++) { const x = 20 + Math.random() * 60, y = 15 + Math.random() * 50, r = 10 + Math.random() * 14; blobs.push(`radial-gradient(circle at ${x}% ${y}%, rgba(255,196,40,.85) 0 ${r * 0.35}vmin, rgba(255,248,225,.7) ${r * 0.4}vmin ${r}vmin, transparent ${r + 1}vmin)`); }
  f.style.background = blobs.join(','); f.style.opacity = '1'; f.style.transition = 'opacity .2s'; clearTimeout(yolkScreen.t); yolkScreen.t = setTimeout(() => { f.style.transition = 'opacity 1.6s'; f.style.opacity = '0'; }, 1400);
}
function throwEgg() {
  initAudio(); if (!playing || paused || inMini || me.car) return;
  if (me.eggs <= 0) { G.toast('נגמרו הביצים. קונים בפיצוצייה (₪10 לתבנית)'); return; }
  if (me.throwCd > 0) return; me.throwCd = 0.35;
  me.eggs--; $('eggN').textContent = me.eggs;
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -fz, rz = fx;
  // a real throw: from the right hand, about 16 m/s, a gentle help aiming at whatever is right in front (and where it
  // will be when the egg arrives - a running friend or a moving car), and a little human wobble the further it goes
  const ox = me.x + fx * 0.35 + rx * 0.22, oy = 1.55, oz = me.z + fz * 0.35 + rz * 0.22;
  // aim help: anything within ~40 degrees of where you face and 30 m; the one nearest your aim line wins (people a little before cars)
  let tgt = null, best = -1;
  for (const t of eggTargets()) { if (t.kind === 'player' && t.id === Net.id) continue; const dx = t.x - me.x, dz = t.z - me.z, d = Math.hypot(dx, dz); if (d < 1 || d > 30) continue; const dot = (dx * fx + dz * fz) / d; if (dot < 0.76) continue;
    const sc = dot - d * 0.004 + (t.kind === 'char' || t.kind === 'player' ? 0.03 : 0); if (sc > best) { best = sc; tgt = t; } }
  const SP = 16; let vx, vy, vz;
  if (tgt) {
    let tx = tgt.x, tz = tgt.z; const d0 = Math.hypot(tx - ox, tz - oz); const T0 = clamp(d0 / SP, 0.15, 1.6);
    const tv = targetVel(tgt); tx += tv.x * T0; tz += tv.z * T0;   // lead the target
    const wob = Math.max(0, d0 - 12) * 0.01; tx += (Math.random() - 0.5) * wob * 2; tz += (Math.random() - 0.5) * wob * 2;
    const dx = tx - ox, dz = tz - oz, d = Math.hypot(dx, dz); const T = clamp(d / SP, 0.15, 1.6);
    vx = dx / T; vz = dz / T; vy = (tgt.y + 0.15 - oy + 0.5 * 18 * T * T) / T;
  } else { const el = clamp(0.32 - camPitch * 0.7, -0.15, 0.75); vx = fx * SP * Math.cos(el); vz = fz * SP * Math.cos(el); vy = SP * Math.sin(el) + 2.2; }
  me.yaw = Math.atan2(vx, vz); me.ch.throwAnim(); SFX.throw();
  spawnEgg(ox, oy, oz, vx, vy, vz, 'me');
  Net.send({ t: 'egg', p: [ox, oy, oz], v: [vx, vy, vz] });
  if (me.interior === null && Math.hypot(me.x, me.z - 30) < 50 && (gameTime > 21 || gameTime < 6)) bumpNoise(0.35);
  G.emit('egg-thrown');
}
function spawnEgg(x, y, z, vx, vy, vz, owner) { const m = new THREE.Mesh(eggGeo, eggMat); m.scale.y = 1.3; m.position.set(x, y, z); scene.add(m); eggs.push({ m, x, y, z, vx, vy, vz, owner, t: 0 }); }
G.spawnEgg = spawnEgg;
function splatAt(x, y, z, normal, parent, life = 12) {
  const g = new THREE.Group(); const a = new THREE.Mesh(splatGeo, splatMat), b = new THREE.Mesh(yolkGeo, yolkMat); b.position.z = 0.02; const sc = 0.7 + Math.random() * 0.35; g.scale.set(sc, sc, sc); g.add(a, b); burstAt(x, y, z, normal);
  g.position.set(x, y, z); g.lookAt(x + normal.x, y + normal.y, z + normal.z); g.rotateZ(Math.random() * 6);
  if (parent) { parent.worldToLocal(g.position); g.quaternion.premultiply(parent.getWorldQuaternion(new THREE.Quaternion()).invert()); parent.add(g); } else scene.add(g);
  splats.push({ g, t: 0, parent, life, sc }); if (splats.length > 70) { const s = splats.shift(); s.g.parent && s.g.parent.remove(s.g); }
  SFX.splat();
}
// eggs fly in small steps (at most 1/40 s), so a slow frame rate can't make them skip through people or the ground
function stepEggs(dt) {
  stepBits(dt);
  if (dt > 0) for (const ch of Object.values(chars)) { const r = ch.root, u = r.userData, p = r.position; if (u.lx != null) { const vx = (p.x - u.lx) / dt, vz = (p.z - u.lz) / dt; u.v = u.v || { x: 0, z: 0 }; u.v.x += (vx - u.v.x) * 0.3; u.v.z += (vz - u.v.z) * 0.3; } u.lx = p.x; u.lz = p.z; }
  const n = Math.min(10, Math.ceil(dt / 0.025)); for (let k = 0; k < n && eggs.length; k++) stepEggsOnce(dt / n);
}
function stepEggsOnce(dt) {
  for (let i = eggs.length - 1; i >= 0; i--) {
    const e = eggs[i]; e.t += dt; e.px = e.x; e.py = e.y; e.pz = e.z; e.vy -= 18 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; e.m.position.set(e.x, e.y, e.z); e.m.rotation.x += dt * 12;
    let hit = null;
    if (e.y <= 0.03) hit = { n: new THREE.Vector3(0, 1, 0), y: 0.03 };
    if (!hit) for (const b of W.colliders.near(e.x - 0.3, e.z - 0.3, e.x + 0.3, e.z + 0.3)) { if (b.tag === 'edge') continue; if (pointIn(b, e.x, e.z) && e.y < (b.tag === 'bin' ? 1.3 : b.tag === 'tree' ? 3 : b.tag === 'pole' ? 3.2 : (b.h || 30))) { const nn = polyNormal(b, e.x, e.z); hit = { n: new THREE.Vector3(nn[0], 0, nn[1]), wall: true, thin: b.tag === 'tree' || b.tag === 'pole' || b.tag === 'bin' || !b.h }; break; } }
    let target = null;
    if (!hit && e.t > 0.06) { const sx = e.x - e.px, sz = e.z - e.pz, sl = sx * sx + sz * sz || 1e-9;
      for (const t of eggTargets()) { if (t.kind === 'player' && e.owner === t.id) continue; if (e.owner === 'bot' && t.kind === 'char' && /^bot_/.test(t.id)) continue;
        // closest point of this frame's flight (from where it was to where it is) to the target: no egg slips through between frames
        const k = clamp(((t.x - e.px) * sx + (t.z - e.pz) * sz) / sl, 0, 1), qx = e.px + sx * k, qz = e.pz + sz * k, qy = e.py + (e.y - e.py) * k, dx = qx - t.x, dz = qz - t.z;
        if (dx * dx + dz * dz < t.r * t.r && qy > 0 && qy < (t.kind === 'car' ? 2.2 : 2.1)) { target = t; e.x = qx; e.y = qy; e.z = qz; hit = { n: new THREE.Vector3(-e.vx, 0, -e.vz).normalize() }; break; } } }
    // remote eggs can hit me
    if (!hit && e.owner !== 'me' && !me.car) { const dx = e.x - me.x, dz = e.z - me.z; if (dx * dx + dz * dz < 0.36 && e.y > 0 && e.y < 2.1) { hit = { n: new THREE.Vector3(-e.vx, 0, -e.vz).normalize() }; target = { kind: 'me' }; } }
    if (hit || e.t > 4) {
      scene.remove(e.m); eggs.splice(i, 1);
      if (hit) {
        const parent = target && target.kind === 'car' ? target.o.mesh : target && target.kind === 'char' ? target.o.root : target && target.kind === 'ped' ? target.o.ch.root : target && target.kind === 'me' ? me.ch.root : target && target.kind === 'player' && target.o.ch ? target.o.ch.root : null;
        // how long the mess stays: a moment on people and thin things (no floating yolk in mid-air), longer on the ground and walls
        const life = target ? (target.kind === 'car' ? 14 : 3) : hit.thin ? 1.2 : hit.wall ? 9 : 16;
        if (hit.wall) { e.x = e.px; e.y = e.py; e.z = e.pz; }   // a splat on a wall sits on its face, not inside it
        splatAt(e.x, Math.max(0.03, e.y), e.z, hit.n, parent, life);
        if (target) {
          if (target.kind === 'car') { target.o.eggs++; }
          const head = e.y > 1.5;
          if (target.kind === 'char') { target.o.doEmote('hit', 0.9); if (target.id === 'ronen' && Math.random() < 0.5) G.say(Math.random() < 0.5 ? 'ronen_eggs' : 'ronen_crazy'); }
          if (target.kind === 'ped' && e.owner === 'me') pedHit(target.o);
          if (target.kind === 'me') { G.toast(head ? 'ביצה בפרצוף! 🥚' : 'חטפת ביצה! 🥚'); G.vib(head ? 140 : 60); if (head) yolkScreen(); me.ch.doEmote('hit', 0.9); G.emit('hit-me', e.owner); Net.send({ t: 'hitme', by: e.owner, head }); }
          if (target.kind === 'player' && target.o.ch) target.o.ch.doEmote('hit', 0.9);
          if (target.kind === 'ped') target.o.ch && target.o.ch.doEmote && target.o.ch.doEmote('hit', 0.9);
          if (e.owner === 'me' && head && (target.kind === 'player' || target.kind === 'char')) G.toast('🎯 בול בראש!', 1400);
          if (e.owner === 'me') G.emit('egg-hit', { kind: target.kind, id: target.kind === 'car' ? target.o.id : target.id, target });
          if (target.kind === 'player' && e.owner === 'me') Net.send({ t: 'egghit', to: target.id });
        }
      }
    }
  }
  for (let i = splats.length - 1; i >= 0; i--) { const s = splats[i]; s.t += dt; const left = s.life - s.t; if (left < 0.6) { const k = Math.max(0.001, left / 0.6) * s.sc; s.g.scale.set(k, k, k); } if (s.t > s.life) { s.g.parent && s.g.parent.remove(s.g); splats.splice(i, 1); } }
}

// ---------------- the police: patrol cars flash and the helicopter comes over when Kaplinsky is really after you ----------------
let heli = null, lawT = 0, rotorT = 0;
function stepLaw(dt) {
  lawT += dt; const alert = G.wanted.k >= 2, p = G.player();
  for (const c of traffic) if (c.pub === 'police') { const near = Math.hypot(c.x - p.x, c.z - p.z) < 140; stepPolice(c, lawT, alert && near); }
  if (heli) { const night = gameTime > 19.5 || gameTime < 6; const d = stepHeli(heli, dt, PLACES.zula.x, PLACES.zula.z, me.interior ? null : p, alert && !me.interior, night);
    // the rotor: a low thump that gets louder as it comes over
    rotorT -= dt; if (rotorT <= 0 && A.ctx && d < 220 && !me.interior) { rotorT = 0.105; beat(A.ctx.currentTime, 62, Math.max(0, 0.28 - d / 800) * (alert ? 1.3 : 0.8)); } }
}
G.heli = () => heli; G._traffic = () => traffic;
// ---------------- wanted levels ----------------
function bumpWanted(kind, n) {
  const w = G.wanted; const before = Math.floor(w[kind]);
  w[kind] = clamp(w[kind] + n, 0, 5); if (kind === 'k') w.kCool = 0; else w.vCool = 0;
  if (kind === 'k' && w.k >= 1 && !chaser) G.spawnChaser();
  if (kind === 'v' && Math.floor(w.v) > before) {
    if (w.v >= 1 && w.v < 2 && !G.noiseHint) { G.noiseHint = true; G.toast('🔊 ששש! ורדה ישנה. רעש ליד הזולה בלילה מעיר אותה', 3600); }
    if (w.v >= 2 && w.v < 4) { G.say('varda_noise'); G.vardaOut(true, false); vardaOutT = 12; G.bubble(chars.varda, 'מי עושה רעש?!', 2.5); }
    if (w.v >= 4 && w.v < 5) { G.say('varda_hotel'); G.vardaOut(true, false); vardaOutT = 14; G.bubble(chars.varda, 'עוד רעש אחד ואני יורדת!', 3); G.toast('ורדה במרפסת! עוד קצת רעש והיא יורדת למטה.'); }
    if (w.v >= 5) caughtBy('varda');
  }
}
G.bumpWanted = bumpWanted;
// Varda comes out on Barak's balcony (with her flashlight) when there's noise at night, or in the After mission
let vardaBeam = null, vardaOutT = 0;
G.vardaOut = (on, beam = true) => {
  const v = chars.varda, s = W.npcSpots.varda_balcony; if (!v || !s) return;
  if (on) {
    v.root.position.set(s.x, s.y, s.z); v.root.rotation.y = s.ry; v.busy = true; v.out = true; v.root.visible = true;
    if (beam && !vardaBeam) { vardaBeam = new THREE.Mesh(new THREE.ConeGeometry(0.75, 7, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      vardaBeam.geometry.translate(0, -3.5, 0); vardaBeam.rotation.x = -1.0; vardaBeam.position.set(0.25, 1.35, 0.3); v.root.add(vardaBeam); }
  } else if (v.out) {
    const h = v.home; v.root.position.set(h.x, 0, h.z); v.root.rotation.y = h.ry; v.busy = false; v.out = false;
    if (vardaBeam) { v.root.remove(vardaBeam); vardaBeam = null; }
  }
};
G.vardaAim = (x, z) => { const v = chars.varda; if (!v || !v.out) return; const p = v.root.position; v.root.rotation.y = Math.atan2(x - p.x, z - p.z); if (vardaBeam) { const dd = Math.hypot(x - p.x, z - p.z); vardaBeam.rotation.x = -Math.atan2(dd, 4.4); const L = Math.hypot(dd, 4.4); vardaBeam.scale.set(L / 7, L / 7, L / 7); } };
function bumpNoise(n) { if (gameTime > 21.5 || gameTime < 6.5) bumpWanted('v', n); }
G.bumpNoise = bumpNoise;
function caughtBy(who) {
  if (who === 'kaplinsky') { G.say('kaplinsky_wall'); G.big('נתפסת!', 'קפלינסקי מחפש לך בכיסים…'); setTimeout(() => { if (me.char === 'rico') G.say('rico_disk'); }, 1500); }
  else { G.big('ורדה תפסה אותך', 'פה זה לא בית מלון!'); G.say('varda_hotel'); const v = chars.varda; if (v && !me.interior) { G.vardaOut(false); v.root.position.set(me.x + Math.sin(me.yaw) * 1.4, 0, me.z + Math.cos(me.yaw) * 1.4); v.root.rotation.y = me.yaw + Math.PI; v.busy = true; v.doEmote && v.doEmote('hands', 1.5); setTimeout(() => { const h = v.home; v.root.position.set(h.x, 0, h.z); v.root.rotation.y = h.ry; v.busy = false; }, 2600); } }
  SFX.fail(); G.money(-15);
  G.wanted.k = 0; G.wanted.v = 0; G.removeChaser();
  G.emit('busted', who);
  setTimeout(() => fadeTo(() => { const o = outside.zula; G.teleport(o.x, o.z - 1.5, o.ry, null); }), 1600);
}
G.caughtBy = caughtBy;
function stepWanted(dt) {
  const w = G.wanted, p = G.player();
  if (vardaOutT > 0) { vardaOutT -= dt; if (chars.varda && chars.varda.out && !p.interior) G.vardaAim(p.x, p.z); if (vardaOutT <= 0 && !G.vardaHold) G.vardaOut(false); }
  if (chaser) {
    const target = me.car || me;
    chaser.sirenT = (chaser.sirenT || 0) - dt; if (chaser.sirenT <= 0) { chaser.sirenT = 1.95; const dd = Math.hypot(chaser.x - me.x, chaser.z - me.z); sample('siren', Math.max(0.05, 0.6 - dd / 160)); }   // Kaplinsky's siren
    const r = stepChaser(chaser, dt, { x: target.x, z: target.z }, W.colliders);
    if (r.crash > 8) SFX.crash();
    const slow = me.car ? Math.abs(me.car.speed) < 2.5 : true;
    if (r.dist < (me.car ? 4.2 : 3.4) && slow) { w.catchT = (w.catchT || 0) + dt; if (w.catchT > 1.4) { w.catchT = 0; caughtBy('kaplinsky'); } } else w.catchT = 0;
    if (r.dist < 45) chaser.engaged = true;   // you can only lose him once he has actually been on your tail
    if (r.dist > 85 && chaser.engaged) { w.kCool += dt; if (w.kCool > 7) { w.k = Math.max(0, w.k - 1); w.kCool = 0; if (w.k < 1) { G.removeChaser(); G.toast('ברחת מקפלינסקי! 😎'); G.emit('escaped'); } } } else w.kCool = 0;
    if (me.interior && r.dist > 30 && chaser.engaged) { w.kCool += dt * 2; }
    if (!chaser.engaged) { chaser.wait = (chaser.wait || 0) + dt; if (chaser.wait > 25) chaser.engaged = true; }
  } else if (w.k > 0 && w.k < 1) w.k = Math.max(0, w.k - dt * 0.05);
  w.vCool += dt; if (w.vCool > 10) w.v = Math.max(0, w.v - dt * 0.15);
  const set = (el, n) => { [...el.children].forEach((c, i) => c.classList.toggle('on', i < Math.ceil(n - 0.25))); };
  set($('mV'), w.v); set($('mK'), w.k);
  $('wV').classList.toggle('hide', w.v < 0.75); $('wK').classList.toggle('hide', w.k < 0.75); $('wK').classList.toggle('flash', !!chaser);
}

// ---------------- player step ----------------
function stepPlayer(dt) {
  const k = keyAxes(); let ix = k.x + stickV.x, iy = k.y + stickV.y; const il = Math.hypot(ix, iy); if (il > 1) { ix /= il; iy /= il; }
  if (me.throwCd > 0) me.throwCd -= dt; if (me.powerCd > 0) me.powerCd -= dt; if (me.powerT > 0) me.powerT -= dt; if (jakeCd > 0) jakeCd -= dt; if (me.hitT > 0) me.hitT -= dt;
  if (ride) { try { stepRide(dt); } catch (e) { console.error(e); leaveRide(); } return; }
  if (me.car) {
    const c = me.car; const crash = stepCar(c, dt, { throttle: iy, steer: -ix, brake: keys.Space || inp.jump, boost: keys.ShiftLeft || inp.runBtn }, W.colliders);
    inp.jump = false;
    if (crash > 9) { SFX.crash(); G.vib(Math.min(200, crash * 8)); G.emit('crash', crash); bumpNoise(0.4); if (crash > 16) G.toast('בום!'); }
    engineSound(true, c.speed); me.x = c.x; me.z = c.z; me.yaw = c.yaw;
    // the camera swings in behind the car quicker the faster you go (you always see the road ahead), and pulls back a little at speed
    if (camManualT <= 0) camYaw += angDiff(camYaw, c.yaw + (c.speed < -1 ? Math.PI : 0)) * Math.min(1, dt * (2.2 + Math.abs(c.speed) * 0.12));
    camDistT = 7.6 + Math.min(3, Math.abs(c.speed) * 0.09);
    me.ch.update(dt, 0, { sit: true }); return;
  }
  if (me.roda && roda) { roda.tick(dt); inp.jump = false; return; }
  if (me.seated) {
    if (il > 0.35 || inp.jump) { standUp(); inp.jump = false; }
    else { const S = me.seated; me.x = S.x; me.z = S.z; me.yaw = S.ry; me.speed = 0; me.ch.sit = true; me.ch.root.position.set(me.x, me.y || 0, me.z); me.ch.root.rotation.y = me.yaw; me.ch.update(dt, 0, { sit: true });
      // watching: the camera comes round behind you, low, so the screen fills the view
      if (S.rest) { S.rest -= dt; if (S.rest <= 0) { S.rest = 0; standUp(); } }
      return; }
  }
  // walking is the stick (or WASD); running is the run button / Shift and stays on until you turn it off, at a clearly
  // faster pace (the stick alone never switches you into a run, so easing your thumb never "tires" you out mid-run)
  const running = keys.ShiftLeft || keys.ShiftRight || inp.runBtn;
  let sp = (running ? 7.4 : 3.4) * (me.char === 'sagy' && me.powerT > 0 ? 1.6 : 1) * (me.char === 'sapo' && me.powerT > 0 ? 1.25 : 1);
  const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
  const mx = (fx * iy + rx * ix) * sp * Math.min(1, il * 1.2), mz = (fz * iy + rz * ix) * sp * Math.min(1, il * 1.2);
  // move in small steps so a slow frame never carries you through a table or a thin wall
  { const n = Math.max(1, Math.ceil(Math.hypot(mx, mz) * dt / 0.15)); for (let k = 0; k < n; k++) { me.x += mx * dt / n; me.z += mz * dt / n; if (n > 1) pushOut(me, 0.35); } }
  me.speed = Math.hypot(mx, mz);
  if (me.speed > 0.2) me.yaw += angDiff(me.yaw, Math.atan2(mx, mz)) * Math.min(1, dt * 12);
  // jump & gravity (double jump for Cogumelo, big jump for Arie)
  if (inp.jump) { inp.jump = false; if (me.ground) { me.vy = me.char === 'pesach' && me.powerT > 0 ? 12 : 6.9; me.ground = false; me.jumps = 1; SFX.jump(); } else if (me.char === 'cogumelo' && me.jumps === 1) { me.vy = 6.5; me.jumps = 2; SFX.jump(); me.ch.doEmote('ginga', 0.6); } }
  const gy = me.interior ? 0 : Math.max(groundY(me.x, me.z), supportY(me.x, me.z, me.y)); me.vy -= 18 * dt; me.y += me.vy * dt; if (me.y <= gy) { me.y = me.ground ? gy : Math.max(me.y, gy); if (me.y <= gy) { me.y = gy; me.vy = 0; me.ground = true; } }
  pushOut(me, 0.35);
  if (!me.interior) { me.x = clamp(me.x, B.x0, B.x1); me.z = clamp(me.z, B.z0, B.z1); }
  me.ch.root.position.set(me.x, me.y, me.z); me.ch.root.rotation.y = me.yaw;
  me.ch.update(dt, me.speed, { air: !me.ground });
  if (me.speed > 0.5 && me.ground) { me.stepT = (me.stepT || 0) + dt * me.speed; if (me.stepT > 1.6) { me.stepT = 0; SFX.step(); } }
  if (camManualT <= 0 && me.speed > 1 && !IS_TOUCH) camYaw += angDiff(camYaw, me.yaw) * Math.min(1, dt * 0.8);
}

// ---------------- camera ----------------
function rayBoxHit(ox, oz, dx, dz, maxT, oy, dy) {
  let tMin = maxT; const ex = ox + dx * maxT, ez = oz + dz * maxT;
  for (const b of W.colliders.near(Math.min(ox, ex), Math.min(oz, ez), Math.max(ox, ex), Math.max(oz, ez))) {
    // a tree trunk between you and the camera: come in front of it (only when the camera would be at trunk height there)
    if (b.tag === 'tree' && oy !== undefined) { const t = rayHit(b, ox, oz, dx, dz, maxT); if (t > 0.9 && t < tMin && oy + dy * t < 2.6) tMin = t; continue; }
    if (b.tag === 'tree' || b.tag === 'bin' || b.tag === 'edge' || b.tag === 'pole' || b.tag === 'fence' || b.tag === 'pcar') continue;
    const t = rayHit(b, ox, oz, dx, dz, maxT); if (t < tMin && t > 0.05) tMin = t;
  }
  return tMin;
}
function camInWall(x, z, y) {
  for (const b of W.colliders.near(x - 0.3, z - 0.3, x + 0.3, z + 0.3)) {
    if (b.tag === 'tree' || b.tag === 'bin' || b.tag === 'edge' || b.tag === 'pole' || b.tag === 'fence' || b.tag === 'pcar') continue;
    if (y < (b.h || 30) && pointIn(b, x, z)) return true;
  }
  return false;
}
let occD = 0;
function stepCamera(dt) {
  if (G.camOverride) { G.camOverride(camera); return; }   // dev: a fixed camera for screenshots
  camManualT -= dt;
  camDist += (camDistT - camDist) * Math.min(1, dt * 4);
  const target = me.car ? new THREE.Vector3(me.car.x, 1.4, me.car.z) : new THREE.Vector3(me.x, me.y + 1.55, me.z);
  const pitch = me.car ? Math.max(camPitch, 0.22) : camPitch;
  const dx = -Math.sin(camYaw) * Math.cos(pitch), dz = -Math.cos(camYaw) * Math.cos(pitch), dy = Math.sin(pitch);
  // never let the camera end up inside a wall (from there the wall is invisible and the room "vanishes"):
  // pull it in front of whatever is between it and the player, and snap in at once (only easing back out)
  let d = camDist; const hit = rayBoxHit(target.x, target.z, dx, dz, d + 0.4, target.y, dy); let blocked = false;
  // the pulled-in distance moves smoothly (quick to come in, slow to go back out), so walking past a tree trunk or a
  // building corner doesn't make the camera jump in and out every few frames
  const want = hit < d + 0.4 ? Math.max(0.55, Math.min(d, hit - 0.4)) : d;
  if (!(occD > 0)) occD = want;
  occD += (want - occD) * Math.min(1, dt * (want < occD ? 14 : 2.5)); occD = Math.min(occD, d);
  d = occD; blocked = want < camDist - 0.05;
  camPos.set(target.x + dx * d, Math.max(0.4, target.y + dy * d), target.z + dz * d);
  if (camInWall(camPos.x, camPos.z, camPos.y)) { camPos.y = Math.max(camPos.y, target.y + 0.5); d = 0.55; camPos.set(target.x + dx * d, camPos.y, target.z + dz * d); blocked = true; }
  // rooms and the lobby under the building: keep the camera under the ceiling and inside the walls
  if (me.interior && W.interiors[me.interior]) {
    const I = W.interiors[me.interior], mx = I.w / 2 - 0.3, mz = I.d / 2 - 0.3;
    const nx = clamp(camPos.x, I.x - mx, I.x + mx), nz = clamp(camPos.z, I.z - mz, I.z + mz), ny = Math.min(camPos.y, (I.h || 2.6) - 0.25);
    if (nx !== camPos.x || nz !== camPos.z || ny !== camPos.y) { camPos.set(nx, ny, nz); blocked = true; }
  } else if (!me.car) {
    for (const c of (W.ceils || [])) {
      if ((pointIn(c, target.x, target.z) || pointIn(c, camPos.x, camPos.z)) && camPos.y > c.h - 0.3) { camPos.y = c.h - 0.3; blocked = true; }
    }
  }
  const curD = Math.hypot(camera.position.x - target.x, camera.position.z - target.z);
  if (camInWall(camera.position.x, camera.position.z, camera.position.y) || (blocked && curD > d + 1.2)) camera.position.copy(camPos);   // only a camera really inside a wall jumps
  else camera.position.lerp(camPos, Math.min(1, dt * 12));
  camLook.lerp(target, Math.min(1, dt * 14));
  camera.lookAt(camLook);
}

// ---------------- day / night ----------------
const C = (h) => new THREE.Color(h);
// the street you are on, under the minimap (like the street plates, in blue)
let streetT = 0, streetCur = '';
function stepStreet(dt) {
  streetT -= dt; if (streetT > 0) return; streetT = 0.4;
  const p = G.player(); const n = p.interior ? '' : streetName(p.x, p.z) || '';
  if (n !== streetCur) { streetCur = n; const el = $('street'); el.textContent = n ? (/^(שד|דרך|כיכר|רחוב)/.test(n) ? n : 'רחוב ' + n) : ''; el.classList.toggle('hide', !n); }
}
function stepSky(dt) {
  // days are long and nights pass quickly: about three quarters of real play time is daylight
  if (!Missions.freezeTime) { const g = gameTime, nk = g > 19 && g < 20.5 ? (g - 19) / 1.5 : g > 5 && g < 6.5 ? 1 - (g - 5) / 1.5 : (g >= 20.5 || g <= 5) ? 1 : 0; gameTime = (gameTime + dt * timeScale * (1 + 1.6 * nk)) % 24; }   // nights pass faster, easing in and out (no sudden jump in the sun's speed)
  const h = gameTime; const sunA = (h - 6) / 12 * Math.PI; // 6:00 sunrise, 18:00 sunset
  const sy = Math.sin(sunA), day = clamp(sy * 3 + 0.25, 0, 1), dusk = clamp(1 - Math.abs(sy) * 2.8, 0, 1) * (h > 4 && h < 21 ? 1 : 0);   // a long golden hour: orange sun, pink and purple sky
  const px = me.car ? me.car.x : me.x, pz = me.car ? me.car.z : me.z;
  // the shadow box follows you in whole shadow-map texels (in the light's own frame): shadows don't shimmer or crawl as you move
  { const ox = Math.cos(sunA) * 90, oy = Math.max(8, sy * 120), oz = 40; _sd.set(ox, oy, oz).normalize(); _sr.crossVectors(_up, _sd).normalize(); _su.crossVectors(_sd, _sr);
    const tex = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x; _sc.set(px, 0, pz); const a = _sc.dot(_sr), b = _sc.dot(_su);
    _sc.addScaledVector(_sr, Math.round(a / tex) * tex - a).addScaledVector(_su, Math.round(b / tex) * tex - b);
    sun.target.position.copy(_sc); sun.position.set(_sc.x + ox, _sc.y + oy, _sc.z + oz); }
  sunShadow = day > 0.02 || !!me.interior;   // no sun, no shadow map to draw (the light itself stays, so no shader rebuild at dusk)
  sun.intensity = 2.8 * day; sun.color.copy(C('#ffd7a8')).lerp(C('#fff4e0'), clamp(sy * 2, 0, 1)).lerp(C('#ff9450'), dusk * 0.55);
  hemi.intensity = 1.15 + 0.05 * day; hemi.color.copy(C('#8492c8')).lerp(C('#bcd2ff'), day); hemi.groundColor.copy(C('#3a3040')).lerp(C('#6b5a3a'), day); hemi.color.lerp(C('#d69ac8'), dusk * 0.35);
  const skyTop = C('#0b1030').lerp(C('#3f78cf'), day).lerp(C('#5b3c93'), dusk * 0.7), skyBot = C('#2a2448').lerp(C('#dfe9f5'), day).lerp(C('#ff8f62'), dusk * 0.8);
  skyMat.uniforms.top.value.copy(skyTop); skyMat.uniforms.bot.value.copy(skyBot); skyMat.uniforms.sunDir.value.set(Math.cos(sunA), sy, 0.3);
  scene.fog.color.copy(skyBot); { const R = CULL_R(); scene.fog.near = me.interior ? 200 : Math.min(70, R * 0.3); scene.fog.far = me.interior ? 600 : R - 12; }
  stars.material.opacity = clamp(1 - day * 2, 0, 0.9); stars.position.set(px, 0, pz); sky.position.set(px, 0, pz);
  moon.position.set(px - Math.cos(sunA) * 300, Math.max(-40, -sy * 280), pz - 150); moon.visible = sy < 0.1;
  const night = 1 - day;
  for (const nm of W.nightMats) nm.m.emissiveIntensity = (nm.base || 0) + nm.k * night;
  if (W.poolMat) W.poolMat.opacity = Math.min(0.9, 1.2 * Math.max(0, night - 0.25));
  clouds.forEach((c, i) => { c.position.set(px + c.userData.x + Math.sin(performance.now() / 60000 + i) * 20, c.userData.y, pz + c.userData.z); c.material.opacity = 0.15 + 0.6 * day; c.material.color.copy(C('#5a5470')).lerp(C('#ffffff'), day).lerp(C('#ff9fb0'), dusk * 0.65); });
  if (bloom) { bloom.strength = me.interior ? 0.08 : 0.1 + 0.4 * night; bloom.threshold = me.interior ? 1.3 : 1.0; bloom.radius = 0.35; }
  for (const m of CAR_LIGHT_MATS) m.emissiveIntensity = 0.25 + 2.2 * night;
  if (W.roadMat) { const wet = me.interior ? 0 : clamp(night * 1.3 - 0.2, 0, 1); W.roadMat.roughness = 0.95 - 0.55 * wet; W.roadMat.metalness = 0.25 * wet; }
  renderer.toneMappingExposure = 0.95 + night * 0.38; scene.environment = me.interior ? ENV.room : night > 0.6 ? ENV.night : ENV.day;
  // the reflections change from day to night where they are faintest, fading out and back in (no visible switch at dusk)
  { const f = clamp(Math.abs(night - 0.6) / 0.12, 0, 1); scene.environmentIntensity = me.interior ? 0.3 : (night > 0.6 ? 0.5 : 0.25 + 0.3 * day) * (0.15 + 0.85 * f); }
  // street lamps: every lamp has its own glowing pool of light on the ground (no lights switching on as you walk by)
  lampLights.forEach(l => l.intensity = 0); fill.intensity = 0;
  { const out = !me.interior && playing && !paused, rd = me.car && me.car.radioOn; ambience(out ? 0.42 * day * (rd ? 0.4 : 1) : 0, out ? 0.32 * night * (rd ? 0.4 : 1) : 0); }
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60); $('clock').textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  if (W.discoLights) W.discoLights.forEach((L, i) => { L.intensity = 12 + Math.sin(performance.now() / 180 + i * 2) * 10; });
  if (W.tvScreen && !tvCur) W.tvScreen.material.color.setHSL((performance.now() / 4000) % 1, 0.5, 0.45 + Math.random() * 0.08);
  if (W.tvGlow && !tvCur) { W.tvGlow.color.copy(W.tvScreen.material.color); W.tvGlow.intensity = me.interior === 'zula' ? 2.2 + Math.random() * 0.8 : 0; }
}

// ---------------- NPC idle life ----------------
function stepNPCs(dt) {
  const p = G.player();
  { let best = null, bd = 4.5; if (!me.car) for (const ch of Object.values(chars)) { if (!ch.root.visible || ch.root.parent !== scene) continue; const q = ch.root.position; const d = Math.hypot(q.x - me.x, q.z - me.z); if (d < bd) { bd = d; best = q; } } if (me.ch) me.ch.lookAt = best; }
  for (const [id, ch] of Object.entries(chars)) {
    if (id.startsWith('bot_')) { continue; }
    if (ch.allowed === false || (ch.allowed === undefined && !ch.root.visible)) continue;
    const q = ch.root.getWorldPosition(new THREE.Vector3()); const d = Math.hypot(q.x - p.x, q.z - p.z);
    // friends far away (in another part of town) are not drawn at all
    ch.root.visible = d < 95 || !!ch.busy; setFar(ch, d > FAR_R && !ch.busy);
    ch.lookAt = d < 7 && !ch.sit ? p : null;
    if (d > 70) continue; // only animate nearby
    if (ch.home && ch.home.emote && !ch.home.emoteOff && !ch.waiting && ch.emote <= 0) ch.doEmote(ch.home.emote, 4);
    ch.update(dt, ch.walkSpeed || 0, { sit: ch.sit });
    if (d < 6 && !ch.sit && ch.root.parent === scene && !ch.busy && !ch.home?.emote) { const want = Math.atan2(p.x - q.x, p.z - q.z); ch.root.rotation.y += angDiff(ch.root.rotation.y, want) * Math.min(1, dt * 3); }
  }
}

// ---------------- public transport: the bus from the stop, and a special taxi ordered on the Nokia ----------------
// you ride as a passenger: the bus keeps to the main streets and stops where you ring; the taxi takes you where you ask
let ride = null, busWait = null, taxiWait = null; G.riding = () => ride && ride.kind; G.rideDbg = () => ({ ride, busWait, taxiWait, hint: findAction() }); G.doAction = () => doAction();
const rideStops = new Map(); const stopsOn = (e, dir) => { if (!rideStops.size) for (const s of W.busStops || []) { const k = s.e.i + ':' + s.dir; if (!rideStops.has(k)) rideStops.set(k, []); rideStops.get(k).push(s); } return rideStops.get(e.i + ':' + dir) || []; };
function driverOf(c, id) {
  if (c.drvCh && c.drvCh.root.parent === c.mesh) return c.drvCh;
  const d = makeCharacter(id); d.sit = true; d.driving = true; d.allowed = true; c.mesh.add(d.root); d.root.rotation.set(0, 0, 0);
  if (c.type === 'bus') d.root.position.set(0.72, 0.62, c.T.L / 2 - 1.25); else { d.root.position.set(...seatPos(c.type)); fitDriver(d, c.mesh); }
  chars[id] = d; c.drvCh = d; return d;
}
// a line in a ride: the voice, the lips and a bubble over the head (and in the talk box when it is open)
async function rideSay(who, key, fallback) {
  const L = LINES[key]; const text = L ? L[1] : fallback; if (!text) return;
  if (talkOpen && talkOpen.ride) { await turn(who, text, L ? key : null); return; }
  const ch = who === me.char ? me.ch : chars[who]; if (ch) G.bubble(ch, text, 3.2);
  const d = L ? await Promise.race([G.say(key, { noSub: true }), G.wait(6)]) : 0; await G.wait((d || 1.6) + 0.35);
}
function boardRide(c, kind) {
  if (me.car) exitCar(true); closeTalk();
  ride = { kind, c, bell: false, chatT: 16, chatN: 0, saidNext: null }; me.car = c; c.driver = 'ride'; c.ai.keep = true; c.ai.hold = 0;
  me.ch.sit = true; me.ch.driving = false; c.mesh.add(me.ch.root); me.ch.root.rotation.set(0, 0, 0); me.ch.root.scale.setScalar(1);
  if (kind === 'bus') me.ch.root.position.set(-0.68, 0.62, c.T.L / 2 - 3.4); else { const s = seatPos(c.type); me.ch.root.position.set(-s[0], s[1], s[2]); fitDriver(me.ch, c.mesh); }
  camDistT = kind === 'bus' ? 14 : 8.5; camPitch = Math.max(camPitch, 0.32); SFX.door(); $('hud').classList.add('riding'); G.emit('ride', kind);
}
function leaveRide(at) {
  const r = ride; if (!r) return; const c = r.c; ride = null; me.car = null; c.driver = null; closeTalk();
  me.ch.sit = false; c.mesh.remove(me.ch.root); me.ch.root.scale.setScalar(1); scene.add(me.ch.root);
  const rx = -Math.cos(c.yaw), rz = Math.sin(c.yaw), off = c.T.W / 2 + 1.4;   // out on the kerb side
  me.x = at ? at.x : c.x + rx * off; me.z = at ? at.z : c.z + rz * off; me.y = 0; me.yaw = c.yaw + Math.PI / 2; pushOut(me, 0.35);
  camDistT = 4.6; SFX.door(); $('hud').classList.remove('riding');
  Object.assign(c.ai, { keep: false, stopAt: null, pick: null, hold: 1.6, v: c.ai.v0 || c.ai.v }); if (r.kind === 'taxi') taxiWait = null;
  G.emit('ride-off', r.kind);
}
// ---- the bus ----
const nearStop = () => { if (me.car || me.interior || ride) return null; let b = null, bd = 4.2; for (const s of W.busStops || []) { const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < bd) { bd = d; b = s; } } return b; };
const busPref = (f, dir) => stopsOn(f, dir).length ? 6 : /primary|secondary|tertiary/.test(f.road.c) ? 3 : 0.25;
function callBus(stop) {
  if (busWait) { G.toast('🚌 האוטובוס כבר בדרך'); return; }
  const list = traffic.filter(t => t.type === 'bus' && t.driver !== 'ride'); if (!list.length) { G.toast('אין אוטובוס באזור... תנסה עוד רגע'); return; }
  list.sort((a, b) => G.dist(b.x, b.z) - G.dist(a.x, a.z)); const b = list[0];
  placeOnEdge(b, stop.e, stop.dir, stop.tp - Math.min(stop.tp - 2, 70)); b.ai.v0 = b.ai.v0 || b.ai.v;
  Object.assign(b.ai, { keep: true, hold: 2 + Math.random() * 3, pick: a => nextEdgePref(a.e, a.dir, busPref), stopAt: { e: stop.e, dir: stop.dir, tp: stop.tp, stop } });
  driverOf(b, 'busdrv'); busWait = { b, stop, t: 0 };
  G.toast('🚌 ' + (b.T.name || 'אוטובוס') + ' בדרך לתחנה. חכה פה', 2600); SFX.click();
}
function stepBusWait(dt) {
  const W2 = busWait; if (!W2) return; if (!W2.b.ai) { busWait = null; return; } W2.t += dt; const S = W2.b.ai.stopAt;
  const atStop = S && S.reached; const near = Math.hypot(W2.stop.x - me.x, W2.stop.z - me.z) < 9 && !me.car;
  if (atStop) { W2.wait = (W2.wait || 0) + dt; if (!W2.said) { W2.said = 1; rideSay('busdrv', 'bus_hi'); }
    if (W2.wait > 14 || (!near && W2.wait > 4)) { W2.b.ai.stopAt = null; W2.b.ai.keep = false; W2.b.ai.pick = null; busWait = null; if (near) G.toast('האוטובוס נסע בלעדיך 🚌💨'); } }
  if (W2.t > 120 && !atStop) { W2.b.ai.stopAt = null; W2.b.ai.keep = false; W2.b.ai.pick = null; busWait = null; }
}
async function boardBus() {
  const W2 = busWait; if (!W2) return; busWait = null; const b = W2.b; b.ai.stopAt.reached = true;
  boardRide(b, 'bus'); ride.stopHold = W2.stop; ride.busy = true;
  await rideSay(me.char, `${me.char}_pl_b_hi`, 'ערב טוב, נהג.');
  if (save.money >= 5) { G.money(-5); await rideSay('busdrv', 'bus_card'); G.toast('🎫 כרטיסייה: ₪5', 1800); } else await rideSay('busdrv', 'bus_hi');
  if (ride && ride.c === b) { ride.busy = false; b.ai.stopAt = null; G.toast('🔔 כפתור הפעולה: לרדת בתחנה הבאה', 2600); }
}
// the bus line: from stop to stop along the streets (the next stop is one a few blocks on, on the bus's side of the road)
function nextBusStop(b) {
  const a = b.ai, all = (W.busStops || []).filter(s => s !== ride.lastStop && s !== ride.stopHold);
  const cand = all.map(s => ({ s, d: Math.hypot(s.x - b.x, s.z - b.z) })).filter(o => o.d > 90 && o.d < 420).sort(() => Math.random() - 0.5).slice(0, 8);
  for (const { s } of cand) { const Z = { e: s.e, s: s.dir > 0 ? s.tp : s.e.L - s.tp }; const p = edgePath(a.e, a.dir, a.s, Z); if (p && p.last.dir === s.dir) return { s, p }; }
  return null;
}
function stepBusRide(dt) {
  const b = ride.c, a = b.ai; if (ride.busy) return;
  if (!a.stopAt) {
    const n = nextBusStop(b);
    if (n) { const steps = n.p.steps.slice(); if (!(steps.length === 0 && a.e === n.p.last.e)) steps.push(n.p.last); a.pick = () => steps.shift() || nextEdgePref(a.e, a.dir, busPref); a.stopAt = { e: n.s.e, dir: n.s.dir, tp: n.p.tp, stop: n.s };
      if (ride.saidNext !== n.s) { ride.saidNext = n.s; G.toast('🚏 התחנה הבאה: ' + n.s.name, 2400); } }
    else { a.pick = x => nextEdgePref(x.e, x.dir, busPref); return; }
  }
  const S = a.stopAt; if (!S) return;
  if (S.reached) { S.t += dt;
    if (!S.said) { S.said = 1; rideSay('busdrv', 'bus_stop'); }
    if (ride.bell && S.t > 1.2) { ride.lastStop = S.stop; leaveRide(S.stop); return; }
    if (S.t > 4.5) { ride.lastStop = S.stop; ride.stopHold = null; a.stopAt = null; } }
}
async function busBell() {
  const a = ride.c.ai; if (a.stopAt && a.stopAt.reached && !ride.busy && a.stopAt.stop !== ride.stopHold) { ride.lastStop = a.stopAt.stop; leaveRide(a.stopAt.stop); return; }
  if (ride.bell) return; ride.bell = true; SFX.ok && SFX.ok(); G.vib && G.vib(40); G.toast('🔔 הנהג יעצור בתחנה הבאה', 1800);
  if (ride.busy) return; ride.busy = true; await rideSay(me.char, `${me.char}_pl_b_off`, 'נהג, אני יורד בתחנה הבאה!'); await rideSay('busdrv', 'bus_ok'); if (ride) ride.busy = false;
}
// ---- the special taxi ----
const TAXI_TO = [['zula', 'הזולה של ברק'], ['tsuf', 'הצוף'], ['pitz', 'הפיצוצייה'], ['ortal', 'אורטל אוכל'], ['park', 'הגינה'], ['keydar', 'הבית של קידר'], ['paprika', 'פפריקה']];
G.orderTaxi = async () => {
  if (ride) { G.toast('אתה כבר בנסיעה'); return; } if (me.interior) { G.toast('צא קודם לרחוב, שהמונית תמצא אותך 🚕'); return; }
  if (taxiWait) { G.toast('🚕 המונית כבר בדרך אליך'); return; }
  taxiWait = { t: 0, pending: true };
  await rideSay(me.char, `${me.char}_pl_t_order`, 'שלום, אפשר מונית ספיישל?');
  const L = LINES.taxi_phone; if (L) { subtitle('📞 מוניות ספיישל', L[1], '#ffd23f', 3800, 'phone'); await Promise.race([playLine('taxi_phone', () => { }, { ch: 'phone' }), G.wait(6)]); }
  setTimeout(sendTaxi, 5000 + Math.random() * 3000);
};
function sendTaxi() {
  if (!taxiWait || ride) return;
  let c = traffic.find(t => t.pub === 'taxi' && t.driver !== 'ride' && G.dist(t.x, t.z) > 60) || traffic.find(t => t.pub === 'taxi' && t.driver !== 'ride');
  if (!c) { c = makePublic('taxi'); scene.add(c.mesh); traffic.push(c); }
  const ne = nearestEdge(me.x, me.z); if (!ne) { taxiWait = null; return; }
  // pull up on the side of the street where you are standing
  let best = null; for (const dir of [1, -1]) { const tp = dir > 0 ? ne.s : ne.e.L - ne.s; const q = trafficPose({ e: ne.e, dir, s: tp }); const d = Math.hypot(q.x - me.x, q.z - me.z); if ((!best || d < best.d) && !(ne.e.ow && ne.e.ow !== dir)) best = { dir, tp, d }; }
  if (!best) best = { dir: ne.e.ow || 1, tp: (ne.e.ow || 1) > 0 ? ne.s : ne.e.L - ne.s };
  c.ai.v0 = c.ai.v0 || c.ai.v; placeOnEdge(c, ne.e, best.dir, Math.max(0, best.tp - 35));
  Object.assign(c.ai, { keep: true, hold: 0, pick: null, stopAt: { e: ne.e, dir: best.dir, tp: best.tp } });
  driverOf(c, 'taxi'); taxiWait = { c, t: 0 }; G.toast('🚕 המונית מגיעה! תעלה כשהיא עוצרת לידך', 2800); SFX.horn && setTimeout(() => SFX.horn(), 2500);
}
function stepTaxiWait(dt) {
  const T = taxiWait; if (!T || !T.c) return; if (!T.c.ai) { taxiWait = null; return; } T.t += dt;
  { const c = T.c, a = c.ai; if (!(a.stopAt && a.stopAt.reached) && Math.hypot(c.x - me.x, c.z - me.z) < 7 && Math.abs(c.speed) < 6 && !me.car) a.stopAt = { e: a.e, dir: a.dir, tp: a.s, reached: true, t: 0 }; }   // you are right by it: it stops for you here
  const S = T.c.ai.stopAt; if (S && S.reached && !T.told) { T.told = 1; SFX.horn && SFX.horn(); if (G.dist(T.c.x, T.c.z) > 8) { G.gps = { x: T.c.x, z: T.c.z, taxi: 1 }; GPSR.key = ''; updateGPS(0); G.toast('🚕 המונית מחכה לך ברחוב (מסומנת במפה)', 2800); } else G.toast('🚕 המונית כאן!', 1800); } if (T.t > 90) { Object.assign(T.c.ai, { keep: false, stopAt: null, hold: 0 }); taxiWait = null; G.toast('המונית לא חיכתה יותר 🚕💨'); }
}
function boardTaxi() {
  const c = taxiWait.c; if (G.gps && G.gps.taxi) { G.gps = null; updateGPS(0); } boardRide(c, 'taxi'); taxiWait = null; c.ai.stopAt = { e: c.ai.e, dir: c.ai.dir, tp: c.ai.s, reached: true, t: 0 };
  const drv = chars.taxi; talkOpen = { id: 'taxi', ch: drv, t0: performance.now(), ride: true };
  $('talk').classList.remove('hide'); $('actLabel').classList.add('hide');
  taxiMenu('hi');
}
function taxiOpts(list) { const opts = $('talkOpts'); opts.innerHTML = ''; opts.classList.remove('wait'); for (const [label, fn] of list) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { if (tooSoon() || ride?.busy) return; initAudio(); SFX.click(); fn(); }; opts.appendChild(b); } }
async function taxiMenu(st) {
  if (!ride || ride.kind !== 'taxi') return; const drv = chars.taxi;
  if (st === 'hi') { ride.busy = true; $('talkOpts').innerHTML = ''; await rideSay('taxi', 'taxi_hi'); if (ride) ride.busy = false; }
  if (!ride) return;
  if (!ride.dest) {
    const home = Object.entries(HOME_OWNER).find(([, o]) => o === me.char);
    const list = (home ? [[home[0], 'הביתה']] : []).concat(TAXI_TO).concat(G.gps ? [['gps', 'למקום שסימנתי במפה']] : []);
    taxiOpts(list.map(([k, name]) => ['📍 ' + name, () => taxiGo(k, name)]).concat([['🛑 עזוב, אני יורד', () => leaveRide()]]));
  } else taxiOpts([['נו, איך העבודה?', () => taxiChat(`${me.char}_pl_t_how`, 'נו, איך העבודה?', 'taxi_how')], ['אפשר קצת יותר מהר?', () => taxiChat(`${me.char}_pl_t_fast`, 'אפשר קצת יותר מהר?', 'taxi_fast', () => { ride.c.ai.v = 15; })], ['🛑 תעצור כאן', () => taxiStopHere()]]);
}
async function taxiGo(k, name) {
  const P = k === 'gps' ? G.gps : PLACES[k]; if (!P || !ride) return; const c = ride.c, a = c.ai;
  const Z = nearestEdge(P.x, P.z); const path = Z && edgePath(a.e, a.dir, a.s, Z); if (!path) { G.toast('הנהג לא מכיר את הדרך לשם 🤷'); return; }
  ride.busy = true; ride.dest = { name, path }; $('talkOpts').innerHTML = '';
  await rideSay('taxi', 'taxi_go');
  if (!ride) return; const steps = path.steps.slice(); steps.push(path.last);
  Object.assign(a, { stopAt: { e: path.last.e, dir: path.last.dir, tp: path.tp, dest: true }, pick: () => steps.shift() || null, v: 12.5, hold: 0 });
  if (path.steps.length === 0 && a.e === path.last.e) steps.length = 0;
  ride.busy = false; ride.chatT = 9; taxiMenu();
}
async function taxiChat(myKey, myText, drvKey, after) { ride.busy = true; $('talkOpts').classList.add('wait'); await rideSay(me.char, myKey, myText); await rideSay('taxi', drvKey); if (after && ride) after(); if (ride) { ride.busy = false; ride.chatT = Math.max(ride.chatT, 10); taxiMenu(); } }
async function taxiStopHere() { const a = ride.c.ai; a.stopAt = { e: a.e, dir: a.dir, tp: Math.min(a.e.L, a.s + 6), dest: true, here: true }; a.pick = null; ride.busy = true; $('talkOpts').innerHTML = ''; await rideSay(me.char, null, 'תעצור כאן, בבקשה.'); if (ride) ride.busy = false; }
function stepTaxiRide(dt) {
  const a = ride.c.ai, S = a.stopAt;
  if (S && S.here && a.e !== S.e) a.stopAt = { e: a.e, dir: a.dir, tp: Math.min(a.e.L, a.s + 6), dest: true, here: true };
  if (ride.dest && !ride.paid && S && S.dest && S.reached) { ride.paid = true; taxiEnd(); return; }
  if (!ride.dest || ride.busy || ride.paid) return;
  // the driver talks on the way (each story once)
  ride.chatT -= dt; if (ride.chatT <= 0 && !floorBusy()) { ride.chatT = 14 + Math.random() * 8; const n = ['taxi_c1', 'taxi_c2', 'taxi_c3', 'taxi_c4', 'taxi_c5'].filter(k => !(ride.told || []).includes(k)); if (n.length) { const k = n[Math.floor(Math.random() * n.length)]; (ride.told = ride.told || []).push(k); ride.busy = true; rideSay('taxi', k).then(() => { if (ride) { ride.busy = false; taxiMenu(); } }); } }
}
async function taxiEnd() {
  ride.busy = true; $('talkOpts').innerHTML = '';
  const fare = 30; if (save.money >= fare) { await rideSay('taxi', 'taxi_end'); G.money(-fare); G.toast('🚕 נסיעה: ₪' + fare, 1800); } else await rideSay('taxi', 'taxi_free');
  if (!ride) return; ride.busy = false;
  taxiOpts([['תודה, נהג. לילה טוב.', async () => { ride.busy = true; await rideSay(me.char, `${me.char}_pl_t_thx`, 'תודה, נהג. לילה טוב.'); await rideSay('taxi', 'taxi_bye'); leaveRide(); }], ['🚪 לרדת', () => leaveRide()]]);
}
// every frame while riding
function stepRide(dt) {
  const c = ride.c; me.x = c.x; me.z = c.z; me.yaw = c.yaw;
  if (camManualT <= 0) camYaw += angDiff(camYaw, c.yaw) * Math.min(1, dt * 1.6);
  me.ch.update(dt, 0, { sit: true });
  // stuck behind something for a long time: get off here
  if (Math.abs(c.speed) < 0.3 && !(c.ai.stopAt && c.ai.stopAt.reached) && !ride.busy && !(c.ai.hold > 0)) { ride.stuck = (ride.stuck || 0) + dt; if (ride.stuck > 20) { G.toast('נתקענו בפקק... יורדים כאן'); leaveRide(); return; } } else ride.stuck = 0;
  if (ride.kind === 'bus') stepBusRide(dt); else if (ride) stepTaxiRide(dt);
}
function rideHint() {
  if (!ride) return null; const S = ride.c.ai.stopAt;
  if (ride.kind === 'bus') return { kind: 'ride', d: 0, label: S && S.reached && !ride.busy && S.stop !== ride.stopHold ? '🚏 לרדת כאן' : ride.bell ? '🔔 עוצרים בתחנה הבאה' : '🔔 לרדת בתחנה הבאה' };
  return { kind: 'ride', d: 0, label: ride.paid ? '🚪 לרדת מהמונית' : ride.dest ? '🛑 לעצור כאן' : '🚪 לרדת' };
}
function rideAction() {
  if (!ride || (ride.busy && ride.kind !== 'bus')) return;
  if (ride.kind === 'bus') busBell(); else if (ride.paid || !ride.dest) leaveRide(); else taxiStopHere();
}
function rideTargets() {   // the action button outside: wait for the bus, get on the bus, get in the taxi
  if (me.car || me.interior) return null;
  if (taxiWait && taxiWait.c) { const c = taxiWait.c; const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < 6.5 && c.ai && ((c.ai.stopAt && c.ai.stopAt.reached) || Math.abs(c.speed) < 1.2)) return { kind: 'taxiIn', d: d - 1, label: '🚕 לעלות למונית' }; }
  if (busWait) { const b = busWait.b; if (b.ai.stopAt && b.ai.stopAt.reached && Math.hypot(b.x - me.x, b.z - me.z) < 9) return { kind: 'busIn', d: 0, label: '🚌 לעלות לאוטובוס' }; }
  const s = nearStop(); if (s && !busWait) return { kind: 'busCall', s, d: 1.5, label: '🚌 לחכות לאוטובוס' };
  return null;
}

// ---------------- minimap ----------------
let mapBase = null;
function buildMiniMap() {
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const span = Math.max(B.x1 - B.x0, B.z1 - B.z0) + 40, k = S / span, o = { x: -B.x0 + 20, z: -B.z0 + 20 };
  x.fillStyle = '#3d4a2f'; x.fillRect(0, 0, S, S); x.fillStyle = '#4c5638'; x.fillRect((B.x0 + o.x) * k, (B.z0 + o.z) * k, (B.x1 - B.x0) * k, (B.z1 - B.z0) * k);
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (const r of ROADS) { x.strokeStyle = r.svc ? '#7d7d84' : '#a3a3ab'; x.lineWidth = r.w * k; x.beginPath(); r.P.forEach(([px, pz], i) => i ? x.lineTo((px + o.x) * k, (pz + o.z) * k) : x.moveTo((px + o.x) * k, (pz + o.z) * k)); x.stroke(); }
  x.fillStyle = '#6a6056';
  for (const b of W.colliders) { if (b.tag !== 'bld' && b.tag !== 'lm') continue; x.beginPath(); if (b.poly) { for (let i = 0; i < b.poly.length; i += 2) { const px = (b.poly[i] + o.x) * k, pz = (b.poly[i + 1] + o.z) * k; i ? x.lineTo(px, pz) : x.moveTo(px, pz); } } else x.rect((b.x0 + o.x) * k, (b.z0 + o.z) * k, (b.x1 - b.x0) * k, (b.z1 - b.z0) * k); x.fill(); }
  mapBase = { c, k, o };
}
const HEADIMG = {}; const headImg = c => HEADIMG[c] || (HEADIMG[c] = Object.assign(new Image(), { src: 'heads/' + c + '.webp' }));
// a bus-stop sign on the maps: a small blue square with a white bus
function busIcon(x, a, b, S) { x.fillStyle = '#1f5fd6'; x.strokeStyle = '#fff'; x.lineWidth = Math.max(1, S * 0.12); x.beginPath(); x.roundRect(a - S / 2, b - S / 2, S, S, S * 0.22); x.fill(); x.stroke();
  x.fillStyle = '#fff'; x.fillRect(a - S * 0.3, b - S * 0.28, S * 0.6, S * 0.44); x.fillStyle = '#1f5fd6'; x.fillRect(a - S * 0.22, b - S * 0.2, S * 0.44, S * 0.16); x.fillStyle = '#fff'; for (const sx of [-0.18, 0.18]) { x.beginPath(); x.arc(a + S * sx, b + S * 0.24, S * 0.08, 0, 7); x.fill(); } }
// the nearest bus stop (along the streets), for the GPS
function nearestBusStop() { const p = me.interior ? (outside[me.interior] || me) : me; let best = null, bd = 1e9; for (const t of W.busStops || []) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < bd) { bd = d; best = t; } } return best; }
G.navBusStop = () => { const t = nearestBusStop(); if (!t) return; G.gps = { x: t.x, z: t.z }; GPSR.key = ''; updateGPS(0); G.toast('🚏 מנווט לתחנה הקרובה: ' + t.name, 2400); };
function drawMap(cv, zoom, rot, big) {
  const x = cv.getContext('2d'), W2 = cv.width; let p = G.player();
  if (p.interior && Net.code) { const o = outside[p.interior] || (p.interior.startsWith('home_') && PLACES[p.interior.slice(5)]); if (o) p = { x: o.x, z: o.z, interior: null }; }
  x.save(); x.clearRect(0, 0, W2, W2);
  if (!big) { x.beginPath(); x.arc(W2 / 2, W2 / 2, W2 / 2, 0, Math.PI * 2); x.clip(); }
  x.fillStyle = '#232028'; x.fillRect(0, 0, W2, W2);
  const inside = p.interior && W.interiors[p.interior];
  if (inside) { x.fillStyle = '#fff'; x.font = 'bold 26px Rubik'; x.textAlign = 'center'; x.fillText('בפנים', W2 / 2, W2 / 2); x.restore(); return; }
  x.translate(W2 / 2, W2 / 2); if (rot) x.rotate(Math.PI + camYaw); x.scale(zoom, zoom);
  const { c, k, o } = mapBase; x.drawImage(c, -(p.x + o.x) * k, -(p.z + o.z) * k);
  const pt = (wx, wz) => [(wx - p.x) * k, (wz - p.z) * k];
  for (const P of Object.values(PLACES)) { const [a, b] = pt(P.x, P.z); x.fillStyle = P.col; x.beginPath(); x.arc(a, b, (P.home ? 4.5 : 7) / zoom * (big ? 1.4 : 1), 0, Math.PI * 2); x.fill(); if (big && !P.home) { x.save(); x.translate(a, b); x.scale(1 / zoom, 1 / zoom); x.fillStyle = '#fff'; x.font = 'bold 22px Rubik'; x.textAlign = 'center'; x.fillText(P.name, 0, -14); x.restore(); } }
  { const lim = (W2 / 2 + 20) / zoom / k; for (const t of W.busStops || []) { if (Math.abs(t.x - p.x) > lim || Math.abs(t.z - p.z) > lim) continue; const [a, b] = pt(t.x, t.z); x.save(); x.translate(a, b); if (rot) x.rotate(-(Math.PI + camYaw)); busIcon(x, 0, 0, (big ? 14 : 11) / zoom); x.restore(); } }
  for (const r of Net.remotes.values()) { if (!r.pos || !r.char) continue; let wx = r.pos.x, wz = r.pos.z; const ri = r.tgt && r.tgt.i;
    if (ri) { const o = outside[ri] || (ri.startsWith('home_') && PLACES[ri.slice(5)]); if (!o) continue; wx = o.x; wz = o.z; }
    let [a, b] = pt(wx, wz); const L = Math.hypot(a, b), R = (W2 / 2 - 16) / zoom; const edge = !big && L > R; if (edge) { a *= R / L; b *= R / L; }
    x.save(); x.translate(a, b); if (rot) x.rotate(-(Math.PI + camYaw)); x.scale(1 / zoom, 1 / zoom); const rr = big ? 15 : edge ? 9 : 12;
    x.fillStyle = (CAST[r.char] || {}).col || '#fff'; x.beginPath(); x.arc(0, 0, rr + 3, 0, 7); x.fill();
    const hi = headImg(r.char); if (hi && hi.complete && hi.naturalWidth) { x.save(); x.beginPath(); x.arc(0, 0, rr, 0, 7); x.clip(); x.drawImage(hi, -rr, -rr, rr * 2, rr * 2); x.restore(); }
    if (big) { x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 4; x.font = 'bold 20px Rubik'; x.textAlign = 'center'; x.direction = 'rtl'; const nm = r.nick || CAST[r.char].name; x.strokeText(nm, 0, rr + 24); x.fillText(nm, 0, rr + 24); x.direction = 'ltr'; }
    x.restore(); }
  if (chaser) { const [a, b] = pt(chaser.x, chaser.z); x.fillStyle = Math.floor(performance.now() / 250) % 2 ? '#3b82f6' : '#ef4444'; x.beginPath(); x.arc(a, b, 8 / zoom, 0, Math.PI * 2); x.fill(); }
  drawRoute(x, pt, 5 / zoom);
  const wp = G.waypoint || G.gps; if (wp && !wp.interior) { let [a, b] = pt(wp.x, wp.z); const L = Math.hypot(a, b), R = (W2 / 2 - 14) / zoom; if (!big && L > R) { a *= R / L; b *= R / L; } x.fillStyle = '#ffd23f'; x.strokeStyle = '#000'; x.lineWidth = 3 / zoom; x.beginPath(); x.arc(a, b, 9 / zoom, 0, Math.PI * 2); x.fill(); x.stroke(); }
  x.restore();
  // player arrow
  x.save(); x.translate(W2 / 2, W2 / 2); x.rotate(rot ? Math.PI + camYaw - (me.car ? me.car.yaw : me.yaw) + Math.PI : -(me.car ? me.car.yaw : me.yaw) + Math.PI);
  x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -14); x.lineTo(9, 10); x.lineTo(0, 5); x.lineTo(-9, 10); x.closePath(); x.fill(); x.stroke(); x.restore();
}
G.gps = null;
// ---- GPS route (GTA style): the shortest way along the streets to the mission target or the chosen destination,
// drawn on the minimap, on the big map, and as a glowing line on the road ahead
const GPSR = { pts: null, key: '', from: null, t: 0, mesh: null };
function gpsTarget() {
  const wp = G.waypoint || G.gps; if (!wp) return null;
  if (wp.interior) { const o = outside[wp.interior]; return o ? { x: o.x, z: o.z } : null; }
  return wp;
}
function updateGPS(dt) {
  GPSR.t -= dt; const t = gpsTarget();
  const p = me.interior ? (outside[me.interior] || null) : { x: me.x, z: me.z };
  if (!t || !p) { GPSR.pts = null; if (GPSR.mesh) GPSR.mesh.visible = false; return; }
  const key = t.x.toFixed(0) + ',' + t.z.toFixed(0);
  const moved = !GPSR.from || Math.hypot(p.x - GPSR.from.x, p.z - GPSR.from.z) > 6;
  if (key !== GPSR.key || (moved && GPSR.t <= 0)) {
    GPSR.key = key; GPSR.from = { x: p.x, z: p.z }; GPSR.t = 0.8;
    GPSR.pts = Math.hypot(t.x - p.x, t.z - p.z) < 25 ? [[p.x, p.z], [t.x, t.z]] : cityRoute(p.x, p.z, t.x, t.z);
    buildRouteMesh();
  }
  if (GPSR.mesh) { GPSR.mesh.visible = !me.interior; GPSR.mesh.material.opacity = 0.55 + 0.25 * Math.sin(performance.now() / 260); }
}
function buildRouteMesh() {
  // the next ~120 m of the route as a ribbon floating just above the road
  const P = GPSR.pts; if (!P) return; const pts = []; let L = 0;
  for (let i = 0; i < P.length; i++) { if (i) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); pts.push(P[i]); if (L > 120) break; }
  const pos = [], idx = []; const w = 0.55;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    pos.push(pts[i][0] - dz * w, 0.09, pts[i][1] + dx * w, pts[i][0] + dz * w, 0.09, pts[i][1] - dx * w);
    if (i) { const k = (i - 1) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  if (!GPSR.mesh) { GPSR.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide })); GPSR.mesh.renderOrder = 3; GPSR.mesh.frustumCulled = false; scene.add(GPSR.mesh); }
  else { GPSR.mesh.geometry.dispose(); GPSR.mesh.geometry = g; }
}
function drawRoute(x, pt, lw) {
  const P = GPSR.pts; if (!P || P.length < 2) return;
  x.save(); x.lineJoin = x.lineCap = 'round';
  for (const [col, w] of [['#000', lw + 4], ['#ffd23f', lw]]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); P.forEach((q, i) => { const [a, b] = pt(q[0], q[1]); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke(); }
  x.restore();
}
function drawFullMap() {
  const cv = $('bigmap'), x = cv.getContext('2d'), W2 = cv.width, { c, k, o } = mapBase, sc = W2 / c.width;
  x.clearRect(0, 0, W2, W2); x.drawImage(c, 0, 0, W2, W2);
  const P = (wx, wz) => [(wx + o.x) * k * sc, (wz + o.z) * k * sc];
  x.font = 'bold 22px Rubik'; x.textAlign = 'center'; x.direction = 'rtl';
  // street names along the roads
  x.font = 'bold 17px Rubik'; x.fillStyle = '#1b2a44'; x.strokeStyle = '#fff'; x.lineWidth = 4;
  { const longest = new Map(); for (const r of ROADS) { if (!r.n || r.svc) continue; let L = 0; for (let i = 1; i < r.P.length; i++) L += Math.hypot(r.P[i][0] - r.P[i - 1][0], r.P[i][1] - r.P[i - 1][1]); if (!longest.has(r.n) || longest.get(r.n).L < L) longest.set(r.n, { L, r }); }
    for (const [n, { r, L }] of longest) { if (L < 120) continue; const m = Math.floor(r.P.length / 2), a0 = r.P[Math.max(0, m - 1)], a1 = r.P[Math.min(r.P.length - 1, m)]; const [ax, az] = P((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2); let ang = Math.atan2(a1[1] - a0[1], a1[0] - a0[0]); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI; x.save(); x.translate(ax, az); x.rotate(ang); x.strokeText(n, 0, 6); x.fillText(n, 0, 6); x.restore(); } }
  for (const t of W.busStops || []) { const [a, b] = P(t.x, t.z); busIcon(x, a, b, 13); }
  { // places: dots first, then labels placed so they don't sit on top of each other (main places first, then homes)
    const used = []; const free = (r) => !used.some(u => r.x0 < u.x1 && r.x1 > u.x0 && r.y0 < u.y1 && r.y1 > u.y0);
    const list = Object.values(PLACES).sort((p1, p2) => (p1.home || 0) - (p2.home || 0));
    for (const pl of list) { const [a, b] = P(pl.x, pl.z), R = pl.home ? 7 : 11; x.fillStyle = pl.col; x.strokeStyle = '#000'; x.lineWidth = 3; x.beginPath(); x.arc(a, b, R, 0, 7); x.fill(); x.stroke(); used.push({ x0: a - R, x1: a + R, y0: b - R, y1: b + R }); }
    for (const pl of list) {
      const [a, b] = P(pl.x, pl.z), R = pl.home ? 7 : 11; const fs = pl.home ? 15 : 20; x.font = 'bold ' + fs + 'px Rubik';
      const lbl = pl.home ? pl.name.split(' – ')[0] : pl.name.split(' – ')[0]; const w = x.measureText(lbl).width + 6, h = fs + 4;
      const opts = [[a, b - R - 6], [a, b + R + h], [a + R + w / 2 + 4, b + h / 3], [a - R - w / 2 - 4, b + h / 3], [a, b - R - 6 - h], [a, b + R + 2 * h]];
      for (const [lx, ly] of opts) { const r = { x0: lx - w / 2, x1: lx + w / 2, y0: ly - h + 2, y1: ly + 3 }; if (!free(r)) continue; used.push(r); x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 5; x.strokeText(lbl, lx, ly); x.fillText(lbl, lx, ly); break; }
    }
  }
  drawRoute(x, P, 6);
  const t = G.waypoint || G.gps; if (t && !t.interior) { const [a, b] = P(t.x, t.z); x.fillStyle = '#ffd23f'; x.strokeStyle = '#000'; x.lineWidth = 4; x.beginPath(); x.moveTo(a, b); x.lineTo(a - 12, b - 30); x.lineTo(a + 12, b - 30); x.closePath(); x.fill(); x.stroke(); }
  const p = G.player(); if (!p.interior) { const [a, b] = P(p.x, p.z); x.save(); x.translate(a, b); x.rotate(-(me.car ? me.car.yaw : me.yaw) + Math.PI); x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -16); x.lineTo(11, 12); x.lineTo(0, 6); x.lineTo(-11, 12); x.closePath(); x.fill(); x.stroke(); x.restore(); }
}
function openMap() {
  $('map').classList.remove('hide'); paused = true; drawFullMap();
  const box = $('places'); box.innerHTML = '';
  { const b = document.createElement('button'); b.className = 'pl'; const i = document.createElement('i'); i.style.background = '#1f5fd6'; const t = nearestBusStop(); b.append(i, document.createTextNode('🚌 לתחנת האוטובוס הקרובה' + (t ? ' (' + t.name + ')' : ''))); b.onclick = () => { G.navBusStop(); drawFullMap(); }; box.appendChild(b); }
  for (const pl of Object.values(PLACES)) { const b = document.createElement('button'); b.className = 'pl'; const i = document.createElement('i'); i.style.background = pl.col; b.append(i, document.createTextNode(pl.name)); b.onclick = () => { G.gps = { x: pl.x, z: pl.z }; GPSR.key = ''; updateGPS(0); G.toast('📍 יעד: ' + pl.name); drawFullMap(); }; box.appendChild(b); }
}
$('bigmap').addEventListener('pointerdown', e => { const r = e.target.getBoundingClientRect(); const { k, o } = mapBase; const wx = (e.clientX - r.left) / r.width * mapBase.c.width / k - o.x, wz = (e.clientY - r.top) / r.height * mapBase.c.width / k - o.z; G.gps = { x: wx, z: wz }; GPSR.key = ''; updateGPS(0); drawFullMap(); });
$('mapClear').onclick = () => { G.gps = null; updateGPS(0); drawFullMap(); };
$('mapClose').onclick = $('mapX').onclick = () => { $('map').classList.add('hide'); paused = false; };
// the opening film (made with HyperFrames): plays once on the first visit, and from the pause menu
function playFilm(withSound) {
  const f = $('film'), v = $('filmV'); if (!v.src) v.src = 'film/intro.mp4';
  f.classList.remove('hide'); v.currentTime = 0; v.muted = !withSound; $('filmSound').style.display = withSound ? 'none' : '';
  const done = () => { v.pause(); f.classList.add('hide'); save.filmSeen = true; persist(); };
  v.onended = done; $('filmSkip').onclick = done; $('filmSound').onclick = () => { v.muted = false; $('filmSound').style.display = 'none'; };
  v.play().catch(() => { v.muted = true; v.play().catch(done); });
}
$('btnFilm').onclick = () => { $('pause').classList.add('hide'); paused = true; playFilm(true); const v = $('filmV'); const end = () => { paused = false; }; v.addEventListener('ended', end, { once: true }); $('filmSkip').addEventListener('click', end, { once: true }); };
G.playFilm = playFilm;
$('btnHelp').onclick = () => { $('pause').classList.add('hide'); paused = false; showIntro(); };
function showIntro() { $('intro').classList.remove('hide'); paused = true; }
$('introGo').onclick = () => { initAudio(); $('intro').classList.add('hide'); paused = false; save.introSeen = true; persist(); SFX.ok(); };
$('btnMap').onclick = () => { $('pause').classList.add('hide'); openMap(); };
$('mini').style.cursor = 'pointer'; $('mini').addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); if (!paused && $('menu').classList.contains('hide')) { SFX.ok && SFX.ok(); openMap(); } });
$('btnRace').onclick = () => { togglePause(); Party.race(); };
$('btnWar').onclick = () => { togglePause(); Party.war(); };

// waypoint marker in 3D
const wpMesh = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 4), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.9 })); wpMesh.rotation.x = Math.PI; scene.add(wpMesh);
const wpBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 60, 16, 1, true), new THREE.MeshBasicMaterial({ color: "#ffd23f", transparent: true, opacity: 0.15, depthWrite: false, side: THREE.DoubleSide })); scene.add(wpBeam);

// ---------------- menu ----------------
let previewCh = null;
function buildMenu() {
  const box = $('cast'); box.innerHTML = '';
  for (const id of PLAYABLE) {
    const b = document.createElement('button'); b.setAttribute('role', 'option'); b.dataset.id = id; b.style.setProperty('--i', PLAYABLE.indexOf(id)); b.setAttribute('aria-pressed', id === save.char);
    const img = document.createElement('img'); img.alt = ''; img.src = 'heads/' + id + '.webp';
    const s = document.createElement('span'); s.textContent = CAST[id].name; b.append(img, s);
    b.onclick = () => { initAudio(); selectChar(id); };
    box.appendChild(b);
  }
  $('nick').value = save.nick || '';
  selectChar(save.char);
  $('btnPlay').onclick = () => { initAudio(); startGame(); }; menuLabels();
  // the open rooms, refreshed every few seconds while the online screen is open; one tap joins
  let roomsT = null;
  const drawRooms = list => { const box = $('roomList'); box.innerHTML = '';
    if (list === null) { box.innerHTML = '<div class="rempty">לא מצליחים לבדוק חדרים כרגע. אפשר לפתוח חדר או להצטרף עם קוד.</div>'; return; }
    if (!list.length) { box.innerHTML = '<div class="rempty">אין כרגע חדרים פתוחים. פתחו אחד ושלחו לחבר׳ה 👇</div>'; return; }
    for (const r of list) { const row = document.createElement('div'); row.className = 'rrow'; const im = document.createElement('img'); im.src = 'heads/' + (CAST[r.char] ? r.char : 'barak') + '.webp'; im.alt = '';
      const t = document.createElement('div'); const b = document.createElement('b'); b.textContent = 'החדר של ' + (r.nick || 'חבר'); const sm = document.createElement('small'); sm.textContent = `${r.n || 1} ${r.n === 1 ? 'שחקן' : 'שחקנים'} · קוד ${r.code}`; t.append(b, sm);
      const go = document.createElement('button'); go.className = 'btn green'; go.textContent = 'להצטרף'; go.disabled = (r.n || 1) >= NET_MAX; go.onclick = () => { initAudio(); save.nick = $('nick').value.trim(); persist(); stopRooms(); Net.join(r.code); };
      row.append(im, t, go); box.appendChild(row); } };
  const pollRooms = async () => { const l = await listRooms(); if (!$('online').classList.contains('hide')) { drawRooms(l); roomsT = setTimeout(pollRooms, 5000); } };
  const stopRooms = () => { clearTimeout(roomsT); roomsT = null; };
  const showOnline = on => { $('online').classList.toggle('hide', !on); if (on) { $('onlChar').textContent = CAST[save.char] ? CAST[save.char].name : ''; stopRooms(); pollRooms(); } else { stopRooms(); stopListing(); } };
  $('btnOnline').onclick = () => { initAudio(); showOnline(true); };
  $('btnOnlineBack').onclick = () => showOnline(false); $('btnOnlChar').onclick = () => showOnline(false);
  G.showOnlineMenu = showOnline;
  $('btnHost').onclick = () => { initAudio(); clearTimeout(roomsT); stopListing(); save.nick = $('nick').value.trim(); persist(); Net.host(); };
  $('btnJoin').onclick = () => { initAudio(); save.nick = $('nick').value.trim(); persist(); const c = $('code').value.trim().toUpperCase(); if (c.length !== 4) { $('netMsg').textContent = 'קוד חדר הוא 4 תווים'; return; } Net.join(c); };
  const snd = () => { save.sound = !save.sound; persist(); setMuted(!save.sound); $('btnSound').textContent = save.sound ? '🔊' : '🔇'; $('sMute').checked = !save.sound; };
  $('btnSound').onclick = snd; setMuted(!save.sound); $('btnSound').textContent = save.sound ? '🔊' : '🔇';
  setupSettings();
  initInstall(); $('btnSettings').onclick = () => { initAudio(); openSettings(); }; $('btnSettings2').onclick = () => openSettings();
  $('btnNew').onclick = () => { initAudio(); openSaves(); }; $('savesClose').onclick = () => $('saves').classList.add('hide');
  $('btnNew2').onclick = () => { togglePause(); showMenu(); openSaves(); };
  $('btnSaveNow').onclick = () => { saveNow(); SFX.ok(); G.toast('💾 המשחק נשמר'); };
  $('btnChar').onclick = () => { const cp = $('charPick'); cp.classList.toggle('hide'); if (!cp.classList.contains('hide')) buildCharPick(); };
  $('menuBtn').onclick = () => togglePause(); $('btnResume').onclick = () => togglePause(); $('btnQuit').onclick = () => { togglePause(); if (Net.code) { Net.leave(); G.toast('יצאת מהחדר'); } showMenu(); if (onlineMode) location.reload(); };
  $('phoneBtn').onclick = () => Missions.openPhone();
  $('btnShare').onclick = () => shareInvite(); $('inviteBtn').onclick = () => shareInvite(); $('playersInvite').onclick = () => shareInvite();
  $('playersBtn').onclick = () => openPlayers(); $('roster').onclick = () => openPlayers(); $('playersClose').onclick = () => $('players').classList.add('hide');
  $('btnWa') && ($('btnWa').onclick = () => { const code = Net.code; if (!code) return; const url = location.origin + location.pathname + '#join-' + code; open('https://wa.me/?text=' + encodeURIComponent('בואו לזולה! 🥚 הזולה של ברק – המשחק\nלוחצים ונכנסים ישר לחדר: ' + url), '_blank'); });
  $('btnCopy').onclick = () => { const code = Net.code; const url = location.origin + location.pathname + '#join-' + code; const txt = `בואו לזולה! 🥚 הזולה של ברק – המשחק\nקוד חדר: ${code}\n${url}`; (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => G.toast('ההזמנה הועתקה. הדביקו בקבוצה'), () => G.toast('קוד החדר: ' + code)); };
}
// ---------------- settings, saving, new game, switching friends ----------------
function applySettings() { const v = save.set; setVolumes(v); $('keys') && $('keys').classList.toggle('hide', !v.keys); }
function setupSettings() {
  const sl = [['sMusic', 'oMusic', 'music'], ['sSfx', 'oSfx', 'sfx'], ['sVoice', 'oVoice', 'voice'], ['sRadio', 'oRadio', 'radio'], ['sCam', 'oCam', 'cam']];
  for (const [i, o, k] of sl) { const el = $(i); el.value = save.set[k]; $(o).textContent = save.set[k]; el.oninput = () => { save.set[k] = +el.value; $(o).textContent = el.value; applySettings(); persist(); }; }
  for (const [i, k] of [['sSubs', 'subs'], ['sInv', 'inv'], ['sVib', 'vib'], ['sKeys', 'keys']]) { const el = $(i); el.checked = !!save.set[k]; el.onchange = () => { save.set[k] = el.checked; applySettings(); persist(); }; }
  $('sMute').checked = !save.sound; $('sMute').onchange = () => { save.sound = !$('sMute').checked; persist(); setMuted(!save.sound); $('btnSound').textContent = save.sound ? '🔊' : '🔇'; };
  document.querySelectorAll('#sQual button').forEach(b => b.onclick = () => { save.quality = +b.dataset.q; save.qualityLocked = 1; persist(); applyQuality(); SFX.click(); });
  $('sClose').onclick = () => { $('settings').classList.add('hide'); SFX.click(); };
  applySettings();
}
G.openMap = () => openMap(); G.openSettings = () => openSettings();
function openSettings() { document.querySelectorAll('#sQual button').forEach(b => b.classList.toggle('on', +b.dataset.q === save.quality)); $('settings').classList.remove('hide'); }
function askConfirm(title, text, yes) { $('cfT').textContent = title; $('cfP').textContent = text; $('confirm').classList.remove('hide'); $('cfNo').onclick = () => $('confirm').classList.add('hide'); $('cfYes').onclick = () => { $('confirm').classList.add('hide'); yes(); }; }
function saveNow() {
  if (playing) { const p = G.player(); save.pos = { x: +p.x.toFixed(2), z: +p.z.toFixed(2), ry: +(me.car ? me.car.yaw : me.yaw).toFixed(2), int: me.interior || null }; save.time = +gameTime.toFixed(2); save.eggs = me.eggs; save.started = true; }
  save.savedAt = Date.now(); persist(); const d = new Date(save.savedAt); $('saveInfo').textContent = '(נשמר ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ')';
}
G.saveNow = saveNow;
G.vib = ms => { try { if (save.set.vib && navigator.vibrate) navigator.vibrate(ms); } catch (e) { } };
function loadSlot(n, fresh) {
  saveNow();
  const keep = {}; for (const k of GLOBAL_KEYS) keep[k] = save[k];
  const base = fresh ? { money: 40, done: {}, trophies: {}, char: save.char } : (readSlot(n) || { money: 40, done: {}, trophies: {}, char: save.char });
  Object.assign(base, keep); if (fresh) delete base.started;
  LS.set('zula-slot-active', String(n)); LS.set(SAVE_KEY, JSON.stringify(base)); if (fresh) { try { localStorage.removeItem('zula-slot-' + n); } catch (e) { } }
  location.reload();
}
function openSaves() {
  const box = $('slotList'); box.innerHTML = '';
  for (let n = 1; n <= SLOTS; n++) {
    const S = n === activeSlot && save.started ? save : readSlot(n); const row = document.createElement('div'); row.className = 'srow' + (n === activeSlot ? ' on' : '');
    const im = document.createElement('img'); im.alt = ''; im.src = 'heads/' + ((S && CAST[S.char]) ? S.char : 'barak') + '.webp'; if (!S) im.style.opacity = '.25';
    const t = document.createElement('div'); const b = document.createElement('b'); const sm = document.createElement('small');
    if (S && S.started) { const done = Object.keys(S.done || {}).length, tr = Object.values(S.trophies || {}).filter(Boolean).length; const d = S.savedAt ? new Date(S.savedAt) : null;
      b.textContent = `שמירה ${n} · ${CAST[S.char] ? CAST[S.char].name : ''}` + (n === activeSlot ? ' (פעילה)' : ''); sm.textContent = `₪${S.money ?? 0} · ${done} משימות · ${tr} גביעים` + (d ? ` · נשמר ${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : '');
    } else { b.textContent = `שמירה ${n} · ריקה`; sm.textContent = 'מקום פנוי למשחק חדש'; }
    t.append(b, sm); row.append(im, t);
    const btn = (txt, cls, fn) => { const x = document.createElement('button'); x.className = 'btn ' + cls; x.textContent = txt; x.onclick = fn; row.appendChild(x); };
    if (S && S.started) {
      if (n === activeSlot) btn('▶ להמשיך', '', () => { $('saves').classList.add('hide'); startGame(); });
      else btn('לטעון', '', () => loadSlot(n));
      btn('🗑️', 'alt', () => askConfirm(`למחוק את שמירה ${n}?`, 'הכסף, המשימות והגביעים בשמירה הזאת יימחקו. שאר השמירות לא נפגעות.', () => { if (n === activeSlot) loadSlot(n, true); else { try { localStorage.removeItem('zula-slot-' + n); } catch (e) { } openSaves(); } }));
    } else btn('✨ משחק חדש', 'green', () => loadSlot(n, true));
    box.appendChild(row);
  }
  $('saves').classList.remove('hide');
}
G.openSaves = openSaves;
function newGame() {
  const keep = { set: save.set, nick: save.nick, sound: save.sound, quality: save.quality, qualityLocked: save.qualityLocked, q2: 1, q3: 1, introSeen: save.introSeen, char: save.char };
  for (const k of Object.keys(save)) delete save[k]; Object.assign(save, { money: 40, done: {}, trophies: {}, ...keep }); persist();
  location.reload();
}
function buildCharPick() {
  const cp = $('charPick'); cp.innerHTML = ''; const taken = new Set([...Net.remotes.values()].map(r => r.char));
  for (const id of PLAYABLE) { const b = document.createElement('button'); b.className = id === me.char ? 'on' : ''; b.disabled = taken.has(id);
    const img = document.createElement('img'); img.src = 'heads/' + id + '.webp'; img.alt = ''; const sp = document.createElement('span'); sp.textContent = CAST[id].name; b.append(img, sp);
    b.onclick = () => { if (id === me.char || me.car) { if (me.car) G.toast('קודם לצאת מהרכב'); return; } const keep = { x: me.x, z: me.z, y: me.y, yaw: me.yaw }; setPlayerChar(id); me.ch.root.position.set(keep.x, keep.y, keep.z); me.ch.root.rotation.y = keep.yaw; me.ch.root.visible = true; me.ch.doEmote && me.ch.doEmote('wave', 1.2); buildCharPick(); SFX.ok(); G.toast('עכשיו אתה ' + CAST[id].name); const L = CATCH[id]; if (L && L[0]) G.say(L[0], { ch: 'pick' }); };
    cp.appendChild(b); }
}
function selectChar(id) {
  save.char = id; persist();
  [...$('cast').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id));
  $('who').textContent = CAST[id].name; $('whoPow').innerHTML = ''; const pb = document.createElement('b'); pb.textContent = '⚡ ' + CAST[id].power + ': '; $('whoPow').append(pb, document.createTextNode(CAST[id].powerDesc));
  $('nameTag').textContent = CAST[id].name;
  if (previewCh) scene.remove(previewCh.root);
  previewCh = makeCharacter(id); previewCh.root.position.set(1001.5, 0, 0.6); previewCh.root.rotation.y = 0; scene.add(previewCh.root);
  previewCh.doEmote('wave', 1.5); G.previewCh = previewCh;
  const lines = CATCH[id]; if (lines && A.ctx) { const pc = previewCh; playLine(lines[0], lv => pc && (pc.talkLevel = lv), { ch: 'pick' }).then(d => d && previewCh === pc && subtitle(CAST[id].name, LINES[lines[0]][1], CAST[id].col, d * 1000 + 500, 'pick')); }
}
for (const ev of ['pointerdown', 'click', 'touchend', 'keydown']) addEventListener(ev, function firstTouch() { initAudio(); if (menuMode && $('load').classList.contains('hide')) themePlay(); }, { once: true });
function menuLabels() { $('btnPlay').textContent = save.started ? '▶ להמשיך לשחק' : '▶ יאללה, לשחק'; }
G.showMenu = () => showMenu();
function showMenu() {
  menuLabels(); if (playing) saveNow();
  playing = false; menuMode = true; document.body.classList.add('inmenu'); closeTalk(); $('menu').classList.remove('hide'); $('nameTag').classList.remove('hide'); $('hud').classList.add('hide'); G.setObjective('');
  if (me.car) exitCar(true); if (me.ch) me.ch.root.visible = false;
  selectChar(save.char);
  if (A.ctx) themePlay();
}
let resumed = false;
function startGame() {
  statEv('play'); statEv('char/' + save.char);
  menuMode = false; themeStop(); document.body.classList.remove('inmenu'); $('menu').classList.add('hide'); $('nameTag').classList.add('hide'); $('hud').classList.remove('hide'); $('hud').classList.toggle('nottouch', !IS_TOUCH);
  if (previewCh) { scene.remove(previewCh.root); previewCh = null; }
  setPlayerChar(save.char); me.ch.root.visible = true;
  if (!playing) {
    const sp = save.pos; if (sp && (!sp.int || W.interiors[sp.int])) G.teleport(sp.x, sp.z, sp.ry || 0, sp.int || null); else { const o = outside.zula; G.teleport(o.x, o.z, o.ry, null); }
    if (save.time != null && !resumed) gameTime = save.time; if (save.eggs != null && !resumed) { me.eggs = save.eggs; } resumed = true;
  }
  save.started = true; persist();
  playing = true; $('eggN').textContent = me.eggs;
  preloadLines(Object.keys(LINES));
  Missions.onStart();
  if (!save.introSeen) setTimeout(showIntro, 600);
}
G.startGame = startGame;
function togglePause() { if (!playing) return; paused = !paused; if (paused) { $('charPick').classList.add('hide'); saveNow(); } $('pause').classList.toggle('hide', !paused); if (paused) renderTrophies(); $('roomBox').classList.toggle('hide', !Net.code); $('roomCode').textContent = Net.code || ''; $('btnWar').textContent = Net.code ? '🥚 מלחמת ביצים עם כולם' : '🥚 מלחמת ביצים (נגד בוטים)'; $('partyHint').textContent = Net.code ? 'כל מי שבחדר מצטרף אוטומטית' : 'פתחו חדר בתפריט הראשי כדי לשחק עם החבר׳ה'; }
function renderTrophies() { const t = $('trophies'); t.innerHTML = ''; const all = Missions.trophyList(); for (const [id, name] of all) { const s = document.createElement('span'); s.textContent = (save.trophies[id] ? '🏆 ' : '◻︎ ') + name; if (save.trophies[id]) s.className = 'got'; t.appendChild(s); } }
G.setPaused = v => { paused = v; }; G.setInMini = v => { inMini = v; };

// ---------------- remote players ----------------
G.makeRemoteChar = id => { const ch = makeCharacter(id); ch.ring.material.opacity = 0.6; scene.add(ch.root); return ch; };
// a name over a friend's head in online games
G.nameTag = (ch, name, col) => {
  const c = document.createElement('canvas'); const x = c.getContext('2d'); x.font = 'bold 40px Rubik, Arial'; const w = Math.ceil(x.measureText(name).width) + 36; c.width = w; c.height = 60;
  x.font = 'bold 40px Rubik, Arial'; x.fillStyle = 'rgba(14,10,24,.72)'; x.beginPath(); x.roundRect(0, 4, w, 52, 22); x.fill(); x.fillStyle = col || '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.fillText(name, w / 2, 31);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, depthWrite: false, transparent: true }));
  sp.renderOrder = 9; sp.scale.set(w * 0.0045, 60 * 0.0045, 1); sp.position.y = 2.05; ch.root.add(sp); ch.tag = sp;
};
G.removeRemoteChar = ch => { if (!ch) return; ch.root.parent && ch.root.parent.remove(ch.root); };
G.myState = () => ({ p: [+(me.car ? me.car.x : me.x).toFixed(2), +me.y.toFixed(2), +(me.car ? me.car.z : me.z).toFixed(2)], r: +(me.car ? me.car.yaw : me.yaw).toFixed(3), s: +(me.car ? 0 : me.speed).toFixed(2), a: me.ground ? 0 : 1, car: me.car ? me.car.type : null, cc: me.car ? me.car.mesh.children[0].material.color.getHexString() : null, i: me.interior, ch: me.char });
G.remoteEgg = (p, v, owner) => spawnEgg(p[0], p[1], p[2], v[0], v[1], v[2], owner);
G.camYaw = () => camYaw; G.setCamYaw = v => { camYaw = v; camManualT = 3; }; G.setCamDist = d => { camDistT = d; };
G.scene = scene; G.THREE = THREE; G.Party = Party; G.Net = Net; G.Missions = Missions;

// ---------------- loop ----------------
let last = performance.now(), hudT = 0; const DT_MAX = location.search.includes('fastdt') ? 0.4 : 0.05;
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); if (composer) { composer.setSize(w, h); if (ao) ao.setSize(Math.round(w * renderer.getPixelRatio() / 2), Math.round(h * renderer.getPixelRatio() / 2)); } camera.aspect = w / h; camera.fov = w < h ? 72 : 62; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
setInterval(() => { if (playing) saveNow(); }, 15000);
addEventListener('visibilitychange', () => { if (document.hidden && playing) saveNow(); });
// most of the town never moves: after a few seconds of play, everything that stayed put stops recomputing its matrix
let frozenOnce = false;
function freezeStatic() {
  if (frozenOnce) return; frozenOnce = true;
  const dyn = new Set([me.ch && me.ch.root, ...Object.values(chars).map(c => c.root), ...peds.map(p => p.ch.root), ...cars.map(c => c.mesh), ...traffic.map(c => c.mesh), ...cats.map(c => c.root || c.mesh), chaser && chaser.mesh, heli && heli.g, heli && heli.cone, heli && heli.spot, sun, sun.target, camera].filter(Boolean));
  for (const v of Object.values(W)) if (v && v.isObject3D) dyn.add(v);
  const snap = new Map();
  const walk = (o, cb) => { if (dyn.has(o) || o.isLight || o.isSprite || o.isCamera) return; cb(o); for (const c of o.children) walk(c, cb); };
  for (const o of scene.children) walk(o, o => snap.set(o, o.position.toArray().concat(o.quaternion.toArray(), o.scale.toArray()).join(',')));
  setTimeout(() => buildCull(dyn), 5200);
  setTimeout(() => { let n = 0; for (const [o, k] of snap) { if (!o.parent) continue; if (o.position.toArray().concat(o.quaternion.toArray(), o.scale.toArray()).join(',') !== k) continue; o.updateMatrix(); o.matrixAutoUpdate = false; n++; } G.frozen = n; }, 5000);
}
const trafficOthers = [], meProxy = { x: 0, z: 0 };   // reused every frame (no garbage, no collector pauses)
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(DT_MAX, (now - last) / 1000); last = now;
  if (!W) return;
  if (menuMode) {
    // menu: preview the chosen friend in the zula
    const t = now / 1000; if (previewCh) { previewCh.update(dt, 0, {}); previewCh.root.rotation.y = Math.sin(t * 0.6) * 0.5; }
    // landscape: the friend stands on the right of the screen, beside the panel; portrait: at the top
    const land = camera.aspect > 1.15, off = land ? 0.62 : 0, ly = land ? 1.42 : 0.55;
    camera.position.set(1001.5 - off + Math.sin(t * 0.15) * 0.15, land ? 1.62 : 1.5, land ? 2.7 : 3.6); camera.lookAt(1001.5 - off, ly, 0.6);
    stepSky(0); cullT = 0; stepCull(dt); draw(); return;
  }
  if (!paused && !inMini) {
    if (!frozenOnce && playing) freezeStatic();
    stepPlayer(dt);
    { const pl = G.player(); const others = trafficOthers; others.length = 0; for (const t of traffic) others.push(t); for (const c of cars) others.push(c); meProxy.x = me.x; meProxy.z = me.z; others.push(me.car ? me.car : meProxy); for (const t of traffic) stepTraffic(t, dt, others, pl); }
    separateCars([...cars, ...traffic, ...(chaser ? [chaser] : [])]);
    for (const c of cars) if (c !== me.car && Math.abs(c.speed) > 0.05) stepCar(c, dt, {}, W.colliders);
    stepEggs(dt); stepWanted(dt); stepNPCs(dt); stepPeds(dt); stepBubbles(dt); stepBarks(dt); stepStreet(dt); stepCats(dt); stepVenue(dt); stepClub(dt); stepArrive(); stepComp(dt); stepBanter(dt); stepHomes(dt); stepHomeLife(dt); stepNeighbor(dt);
    // rides and the police: a fault here must never stop the whole game (it would freeze the picture)
    try { stepBusWait(dt); stepTaxiWait(dt); stepLaw(dt); } catch (e) { if (!loop.err) { loop.err = 1; console.error(e); } busWait = null; taxiWait = null; }
    if (chaser && chaser.driverCh) chaser.driverCh.update(dt, 0, { sit: true });
    Missions.update(dt); Party.update(dt);
    if (G.timerSec !== null) { G.timerSec -= dt; const s = Math.max(0, G.timerSec); $('timer').textContent = Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); if (G.timerSec <= 0) { G.timerSec = null; G.emit('timeout'); } }
  }
  Net.update(dt);
  stepSky(paused ? 0 : dt);
  stepCamera(dt);
  // action button
  hudT -= dt; if (hudT <= 0) {
    hudT = 0.12; actTarget = playing && !paused ? findAction() : null; const b = $('bAct');
    const lbl = actTarget && !me.seated && !me.roda ? actTarget.label : ''; $('actLabel').textContent = lbl ? '👆 ' + lbl : ''; $('actLabel').classList.toggle('hide', !lbl);   // in a car the button itself says 'לצאת'
    b.classList.toggle('empty', !actTarget && !me.car);
    $('hud').classList.toggle('driving', !!me.car && !ride); $('carLbl').textContent = ride ? 'לרדת' : me.car ? 'לצאת' : 'רכב'; $('jumpLbl').textContent = me.car ? 'בלם' : 'קפיצה';
    if (me.car) { $('kmh').textContent = Math.round(Math.abs(me.car.speed) * 3.6); $('station').textContent = '📻 ' + radioName(); }
    $('pow').style.setProperty('--p', (me.powerCd > 0 ? 100 - me.powerCd / 30 * 100 : 100) + '%'); $('powLbl').textContent = me.car ? 'רדיו' : me.powerCd > 0 ? Math.ceil(me.powerCd) + '' : 'כוח';
    $('bRun').classList.toggle('on', !!inp.runBtn);
    drawMap($('mini'), 1.25, true, false);
  }
  // waypoint
  if (G.gps && !G.waypoint && G.dist(G.gps.x, G.gps.z) < 8 && !me.interior) { G.gps = null; G.toast('📍 הגעת!'); SFX.coin(); }
  if (talkOpen && !talkOpen.ride && (G.dist(talkOpen.ch.root.position.x, talkOpen.ch.root.position.z) > 4.5 || me.car)) closeTalk();
  updateGPS(dt);
  ambT -= dt; if (ambT <= 0) { ambT = 18 + Math.random() * 25; if (!me.interior && playing && !paused) sample('dog', 0.18 + Math.random() * 0.15, 0.85 + Math.random() * 0.3, Math.random() * 1.6 - 0.8); }   // a dog somewhere in the block
  // a destination you picked on the map is done once you get there: the marker goes and you're told so
  if (G.gps && !G.waypoint && !me.interior && G.dist(G.gps.x, G.gps.z) < 5) { G.gps = null; updateGPS(0); G.toast('📍 הגעת ליעד'); SFX.ok && SFX.ok(); }
  const wp = G.waypoint || G.gps; wpMesh.visible = wpBeam.visible = !!wp && (!!wp.interior === !!me.interior) && (!wp.interior || wp.interior === me.interior);
  if (wpMesh.visible) { wpMesh.position.set(wp.x, 3 + Math.sin(now / 300) * 0.3, wp.z); wpMesh.rotation.y = now / 600; wpBeam.position.set(wp.x, 30, wp.z); wpBeam.visible = !wp.interior && G.dist(wp.x, wp.z) > 8; wpMesh.visible = G.dist(wp.x, wp.z) > 2.5; }
  stepCull(dt); draw(); if (!paused && !inMini) { watchFps(dt); stepRes(dt); }
}
boot().catch(e => { console.error(e); $('loadTxt').textContent = 'משהו נתקע בטעינה: ' + e.message; });
