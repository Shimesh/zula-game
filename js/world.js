// "פתח תקווה סיטי" around the year 2000: streets, shikunim with solar heaters, kiosks, the park, orchards, and the interiors.
import * as THREE from 'three';
import { surface, surfaceMat, worldUV } from './textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from './chars.js';

// המרכז השקט, פתח תקווה (~2000), דחוס לרשת אחת: סלנט באמצע, ההסתדרות בצפון, קטרוני בדרום
export const ROADS_H = [{ z: 0, w: 14, name: 'סלנט' }, { z: -100, w: 10, name: 'ההסתדרות' }, { z: 100, w: 10, name: 'קטרוני' }];
export const ROADS_V = [{ x: -140, w: 10, name: 'אורלנסקי' }, { x: -50, w: 10, name: 'ביאליק' }, { x: 50, w: 10, name: 'חפץ חיים' }, { x: 140, w: 10, name: 'בלפור' }];
// שכונות מסביב (אזורי קצה של המפה)
export const HOODS = [
  { name: 'שכונת פג\'ה', x: -147, z: -192, rot: Math.PI / 2 },
  { name: 'שכונת ותיקים', x: 112, z: 107, rot: Math.PI },
  { name: 'שכונת עמישב', x: 147, z: 192, rot: -Math.PI / 2 },
];
export const EXT = 235;

// places the missions and the map use
export const PLACES = {
  zula:     { x: 0, z: 21, name: 'הזולה של ברק', icon: 'Z', col: '#ff9f43' },
  after:    { x: 22, z: 19, name: 'האפטר (המקלט)', icon: 'A', col: '#9aa' },
  pitz:     { x: 62, z: -12, name: 'הפיצוצייה', icon: 'P', col: '#ffd23f' },
  ortal:    { x: 152, z: 13, name: 'אורטל אוכל', icon: 'O', col: '#ff6b9a' },
  rico:     { x: -95, z: -30, name: 'החניה של ריקו', icon: 'R', col: '#9fc3d9' },
  keydar:   { x: 95, z: 127, name: 'הבית של קידר (ותיקים)', icon: 'K', col: '#ff6b6b' },
  tsuf:     { x: 0, z: -124, name: 'הצוף', icon: 'T', col: '#d99bff' },
  paprika:  { x: -95, z: -108, name: 'פפריקה (הנרגילה)', icon: 'N', col: '#ff8a3d' },
  ronen:    { x: 95, z: 25, name: 'הבית של רונן', icon: 'J', col: '#b39ddb' },
  park:     { x: -95, z: 50, name: 'הפארק – הרודה', icon: 'C', col: '#63d16b' },
  itche:    { x: -185, z: 30, name: 'החצר של איצ\'ה', icon: 'I', col: '#ffb000' },
  // הבתים של החבר'ה (שם רחוב/שכונה בלבד, בלי מספרי בתים)
  h_cogu:   { x: -56.5, z: 40, name: 'קוגומלו – ביאליק', icon: 'H', col: '#7fd1ff', home: 1, face: Math.PI / 2 },
  h_atias:  { x: -43.5, z: 52, name: 'אטיאס – ביאליק', icon: 'H', col: '#7fd1ff', home: 1, face: -Math.PI / 2 },
  h_rico:   { x: -26, z: 93.5, name: 'ריקו – קטרוני', icon: 'H', col: '#7fd1ff', home: 1, face: 0 },
  h_idan:   { x: 84, z: 93.5, name: 'עידן – קטרוני', icon: 'H', col: '#7fd1ff', home: 1, face: 0 },
  h_shimesh:{ x: -133.5, z: -50, name: 'שימש – אורלנסקי', icon: 'H', col: '#7fd1ff', home: 1, face: -Math.PI / 2 },
  h_shlompi:{ x: 56.5, z: 72, name: 'שלומפי – חפץ חיים', icon: 'H', col: '#7fd1ff', home: 1, face: -Math.PI / 2 },
  h_gili:   { x: 133.5, z: -56, name: 'גילי – בלפור', icon: 'H', col: '#7fd1ff', home: 1, face: Math.PI / 2 },
  h_sapo:   { x: -146.5, z: -175, name: 'סאפו – פג\'ה', icon: 'H', col: '#7fd1ff', home: 1, face: Math.PI / 2 },
  h_omer:   { x: 146.5, z: 175, name: 'עומר כהן – עמישב', icon: 'H', col: '#7fd1ff', home: 1, face: -Math.PI / 2 },
};

const rand = (() => { let s = 1234567; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); draw(x, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
export function signTex(text, o = {}) {
  const fs = o.fs || 64, pad = o.pad || 24;
  const c = document.createElement('canvas'); const x = c.getContext('2d');
  x.font = `${o.weight || 700} ${fs}px ${o.font || 'Rubik, Arial'}`; const w = Math.ceil(x.measureText(text).width) + pad * 2;
  c.width = w; c.height = fs + pad * 1.6;
  x.fillStyle = o.bg || '#fff'; x.fillRect(0, 0, c.width, c.height);
  if (o.border) { x.strokeStyle = o.border; x.lineWidth = 8; x.strokeRect(4, 4, c.width - 8, c.height - 8); }
  x.font = `${o.weight || 700} ${fs}px ${o.font || 'Rubik, Arial'}`; x.fillStyle = o.fg || '#111'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl';
  if (o.glow) { x.shadowColor = o.glow; x.shadowBlur = 18; }
  x.fillText(text, c.width / 2, c.height / 2 + fs * 0.05);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { tex: t, aspect: c.width / c.height };
}
export function signMesh(text, h, o = {}) {
  const { tex, aspect } = signTex(text, o);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(h * aspect, h), new THREE.MeshStandardMaterial({ map: tex, emissive: o.emissive ? '#fff' : '#000', emissiveMap: o.emissive ? tex : null, emissiveIntensity: o.emissive || 0, roughness: 0.6 }));
  return m;
}

// ---------- façade textures (colour, relief, roughness, lit windows) ----------
function buildFacade() {
  const S = 1024, PX = S / 12;              // 85 px per metre
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')]; };
  const [cc, x] = mk(), [hc, hx] = mk(), [rc, rx] = mk(), [lc, lx] = mk();
  const pl = surface('plaster').map.image;
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) x.drawImage(pl, i * 512, j * 512);
  hx.fillStyle = '#8c8c8c'; hx.fillRect(0, 0, S, S); rx.fillStyle = '#f0f0f0'; rx.fillRect(0, 0, S, S); lx.fillStyle = '#000'; lx.fillRect(0, 0, S, S);
  // plaster grain in the height map too
  const gr = hx.getImageData(0, 0, S, S); for (let i = 0; i < gr.data.length; i += 4) { const v = 130 + Math.random() * 30; gr.data[i] = gr.data[i + 1] = gr.data[i + 2] = v; } hx.putImageData(gr, 0, 0);
  // a horizontal concrete band at every slab
  for (let f = 0; f < 4; f++) { const y = S - f * 3 * PX - 6; x.fillStyle = 'rgba(120,110,95,.18)'; x.fillRect(0, y - 4, S, 8); hx.fillStyle = '#9a9a9a'; hx.fillRect(0, y - 4, S, 8); }
  const shut = ['#d8cfb9', '#cfc8b4', '#9aa0a4', '#b9a88a', '#7b5b3a', '#e3ded2'];
  for (let f = 0; f < 4; f++) for (let k = 0; k < 4; k++) {
    const cx = (k * 3 + 1.5) * PX, top = S - (f * 3 + 2.25) * PX, ww = 1.45 * PX, wh = 1.3 * PX, l = cx - ww / 2;
    const state = Math.random(); const down = state < 0.3 ? 1 : state < 0.65 ? 0.3 + Math.random() * 0.5 : 0.05; const sc = shut[Math.floor(Math.random() * shut.length)];
    // water stain under the sill
    const g = x.createLinearGradient(0, top + wh, 0, top + wh + 1.4 * PX); g.addColorStop(0, 'rgba(70,62,50,.22)'); g.addColorStop(1, 'rgba(70,62,50,0)'); x.fillStyle = g; x.fillRect(l + 6, top + wh, ww - 12, 1.4 * PX);
    // roller-shutter box above
    x.fillStyle = '#d6d0c4'; x.fillRect(l - 4, top - 18, ww + 8, 16); hx.fillStyle = '#c8c8c8'; hx.fillRect(l - 4, top - 18, ww + 8, 16);
    // frame + glass (sky reflection) + mullion
    x.fillStyle = '#b9bdc0'; x.fillRect(l, top, ww, wh); hx.fillStyle = '#505050'; hx.fillRect(l, top, ww, wh);
    const gg = x.createLinearGradient(0, top, 0, top + wh); gg.addColorStop(0, '#6f8aa6'); gg.addColorStop(0.5, '#33465a'); gg.addColorStop(1, '#232f3b');
    x.fillStyle = gg; x.fillRect(l + 6, top + 6, ww / 2 - 9, wh - 12); x.fillRect(cx + 3, top + 6, ww / 2 - 9, wh - 12);
    hx.fillStyle = '#202020'; hx.fillRect(l + 6, top + 6, ww - 12, wh - 12); rx.fillStyle = '#141414'; rx.fillRect(l + 6, top + 6, ww - 12, wh - 12);
    if (Math.random() < 0.5) { x.fillStyle = ['rgba(240,230,210,.85)', 'rgba(200,170,140,.8)', 'rgba(230,220,235,.8)'][Math.floor(Math.random() * 3)]; x.fillRect(l + 8, top + 8, ww * 0.22, wh - 16); x.fillRect(l + ww * 0.78 - 8, top + 8, ww * 0.22, wh - 16); }
    // lit at night (unless the shutter is closed)
    if (down < 0.9 && Math.random() < 0.55) { lx.fillStyle = Math.random() < 0.75 ? '#ffcf86' : '#a8c8ff'; lx.fillRect(l + 6, top + 6 + (wh - 12) * down, ww - 12, (wh - 12) * (1 - down)); }
    // the shutter (slats) rolled down part of the way
    const sh = (wh - 4) * down; x.fillStyle = sc; x.fillRect(l + 3, top + 2, ww - 6, sh); hx.fillStyle = '#6a6a6a'; hx.fillRect(l + 3, top + 2, ww - 6, sh); rx.fillStyle = '#b0b0b0'; rx.fillRect(l + 3, top + 2, ww - 6, sh);
    for (let y = top + 2; y < top + 2 + sh; y += 5) { x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(l + 3, y, ww - 6, 1.5); hx.fillStyle = '#4a4a4a'; hx.fillRect(l + 3, y, ww - 6, 1.5); }
    lx.fillStyle = '#000'; lx.fillRect(l, top, ww, sh);
    // concrete sill
    x.fillStyle = '#cfcabf'; x.fillRect(l - 8, top + wh, ww + 16, 9); hx.fillStyle = '#ffffff'; hx.fillRect(l - 8, top + wh, ww + 16, 9);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(l - 8, top + wh + 9, ww + 16, 3);
  }
  // grime at the bottom of the wall
  const gb = x.createLinearGradient(0, S - 60, 0, S); gb.addColorStop(0, 'rgba(90,80,60,0)'); gb.addColorStop(1, 'rgba(90,80,60,.25)'); x.fillStyle = gb; x.fillRect(0, S - 60, S, 60);
  // normal map from the height canvas
  const H = hx.getImageData(0, 0, S, S).data, nc = document.createElement('canvas'); nc.width = nc.height = S; const nx_ = nc.getContext('2d'); const nd = nx_.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let xx = 0; xx < S; xx++) {
    const h = (a, b) => H[(((b + S) % S) * S + (a + S) % S) * 4] / 255; const dx = (h(xx - 1, y) - h(xx + 1, y)) * 4, dy = (h(xx, y + 1) - h(xx, y - 1)) * 4; const k = 1 / Math.hypot(dx, dy, 1);
    const o = (y * S + xx) * 4; nd.data[o] = (dx * k * 0.5 + 0.5) * 255; nd.data[o + 1] = (dy * k * 0.5 + 0.5) * 255; nd.data[o + 2] = (k * 0.5 + 0.5) * 255; nd.data[o + 3] = 255;
  }
  nx_.putImageData(nd, 0, 0);
  const T = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  // closed-in balcony: three sliding aluminium panes; solar panel glass; AC unit grille
  const enc = canvasTex(256, 128, (q, w, h) => { q.fillStyle = '#b5b9bc'; q.fillRect(0, 0, w, h); for (let i = 0; i < 3; i++) { const gg2 = q.createLinearGradient(0, 0, 0, h); gg2.addColorStop(0, '#7c95ad'); gg2.addColorStop(1, '#2a3846'); q.fillStyle = gg2; q.fillRect(6 + i * (w / 3), 6, w / 3 - 12, h - 12); if (Math.random() < 0.5) { q.fillStyle = 'rgba(230,220,200,.8)'; q.fillRect(8 + i * (w / 3), 8, (w / 3 - 16) * 0.5, h - 16); } } }, false);
  const encRough = canvasTex(256, 128, (q, w, h) => { q.fillStyle = '#777'; q.fillRect(0, 0, w, h); q.fillStyle = '#151515'; for (let i = 0; i < 3; i++) q.fillRect(6 + i * (w / 3), 6, w / 3 - 12, h - 12); }, false); encRough.colorSpace = THREE.NoColorSpace;
  const panel = canvasTex(128, 256, (q, w, h) => { q.fillStyle = '#c9ccd0'; q.fillRect(0, 0, w, h); q.fillStyle = '#1d2c3f'; q.fillRect(5, 5, w - 10, h - 10); q.strokeStyle = 'rgba(160,180,200,.35)'; for (let i = 1; i < 10; i++) { q.beginPath(); q.moveTo(10 * i + 5, 5); q.lineTo(10 * i + 5, h - 5); q.stroke(); } }, false);
  const ac = canvasTex(128, 96, (q, w, h) => { q.fillStyle = '#e9e9e4'; q.fillRect(0, 0, w, h); q.fillStyle = '#4a4d50'; q.beginPath(); q.arc(w * 0.38, h / 2, 34, 0, 7); q.fill(); q.strokeStyle = '#d0d0cc'; q.lineWidth = 3; for (let r = 8; r < 34; r += 7) { q.beginPath(); q.arc(w * 0.38, h / 2, r, 0, 7); q.stroke(); } q.fillStyle = '#bbb'; for (let y = 10; y < h - 10; y += 6) q.fillRect(w * 0.72, y, 26, 3); q.fillStyle = 'rgba(120,100,70,.3)'; q.fillRect(0, h - 10, w, 10); }, false);
  return { map: T(cc), normal: T(nc, false), rough: T(rc, false), lit: T(lc), enc, encRough, panel, ac };
}

export function buildWorld(scene) {
  const W = { colliders: [], doors: [], npcSpots: {}, lamps: [], nightMats: [], interiors: {}, triggers: [] };
  const box = (x0, z0, x1, z1, tag) => { W.colliders.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), tag }); };

  // ---------- ground, roads, sidewalks (real surfaces with relief) ----------
  const ground = new THREE.Mesh(worldUV(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), 5), surfaceMat('grass'));
  ground.receiveShadow = true; scene.add(ground);
  const sandMat = surfaceMat('dirt');
  const roadMat = surfaceMat('asphalt');
  const walkMat = surfaceMat('pavers');
  const lineMat = new THREE.MeshStandardMaterial({ color: '#ecebe4', roughness: 0.7 });
  // curbs: painted red-white on the main road (no stopping), plain concrete elsewhere
  const stripe = canvasTex(256, 64, (x, w, h) => { const c = surface('concrete'); x.fillStyle = '#d8d2c6'; x.fillRect(0, 0, w, h); x.fillStyle = '#c8322a'; x.fillRect(0, 0, w / 2, h); x.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 400; i++) x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }, true);
  const curbRW = new THREE.MeshStandardMaterial({ map: stripe, normalMap: surface('concrete').normalMap, roughness: 0.85 });
  const curbMat = surfaceMat('concrete');
  const rg = [], wg = [], lg = [], cg = [], cgRW = [];
  const plane = (w, d, x, y, z) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(x, y, z); return g; };
  // sidewalk / curb runs stop at the crossing roads
  const segs = cuts => { const out = []; let a = -EXT; for (const [c0, c1] of cuts.sort((p, q) => p[0] - q[0])) { if (c0 > a) out.push([a, c0]); a = Math.max(a, c1); } if (a < EXT) out.push([a, EXT]); return out; };
  const runsH = segs(ROADS_V.map(v => [v.x - v.w / 2, v.x + v.w / 2])), runsV = segs(ROADS_H.map(h => [h.z - h.w / 2, h.z + h.w / 2]));
  for (const r of ROADS_H) {
    rg.push(plane(EXT * 2, r.w, 0, 0.02, r.z));
    for (const [a0, a1] of runsH) for (const s2 of [-1, 1]) wg.push(plane(a1 - a0, 3, (a0 + a1) / 2, 0.12, r.z + s2 * (r.w / 2 + 1.5)));
    for (let x = -EXT; x < EXT; x += 8) { if (ROADS_V.some(v => Math.abs(v.x - x) < v.w / 2 + 6)) continue; lg.push(plane(3.5, 0.15, x, 0.035, r.z)); }
    for (const s2 of [-1, 1]) lg.push(plane(EXT * 2, 0.12, 0, 0.034, r.z + s2 * (r.w / 2 - 0.35)));
    const cgx = r.z === 0 ? cgRW : cg;
    for (const [a0, a1] of runsH) for (const s2 of [-1, 1]) cgx.push(worldUV(new THREE.BoxGeometry(a1 - a0, 0.16, 0.22).translate((a0 + a1) / 2, 0.08, r.z + s2 * r.w / 2), 2, 'z'));
  }
  for (const r of ROADS_V) {
    rg.push(plane(r.w, EXT * 2, r.x, 0.021, 0));
    for (const [a0, a1] of runsV) for (const s2 of [-1, 1]) wg.push(plane(3, a1 - a0, r.x + s2 * (r.w / 2 + 1.5), 0.121, (a0 + a1) / 2));
    for (let z = -EXT; z < EXT; z += 8) { if (ROADS_H.some(h => Math.abs(h.z - z) < h.w / 2 + 6)) continue; lg.push(plane(0.15, 3.5, r.x, 0.036, z)); }
    for (const [a0, a1] of runsV) for (const s2 of [-1, 1]) cg.push(worldUV(new THREE.BoxGeometry(0.22, 0.16, a1 - a0).translate(r.x + s2 * r.w / 2, 0.08, (a0 + a1) / 2), 2, 'x'));
  }
  // zebra crossings on every side of every junction
  for (const v of ROADS_V) for (const h of ROADS_H) {
    for (let k = -Math.floor(v.w / 2) + 1; k < v.w / 2; k += 1.1) { for (const s2 of [-1, 1]) lg.push(plane(0.55, 3, v.x + k, 0.037, h.z + s2 * (h.w / 2 + 2.2))); }
    for (let k = -Math.floor(h.w / 2) + 1; k < h.w / 2; k += 1.1) { for (const s2 of [-1, 1]) lg.push(plane(3, 0.55, v.x + s2 * (v.w / 2 + 2.2), 0.037, h.z + k)); }
  }
  const addMerged = (geos, m, shadow = false) => { const o = new THREE.Mesh(mergeGeometries(geos), m); o.receiveShadow = true; o.castShadow = shadow; scene.add(o); return o; };
  addMerged(rg.map(g => worldUV(g, 6)), roadMat); W.roadMat = roadMat; addMerged(wg.map(g => worldUV(g, 1.2)), walkMat); addMerged(lg, lineMat); addMerged(cg, curbMat); addMerged(cgRW, curbRW);

  // ---------- blocks ----------
  const xs = [-EXT, ...ROADS_V.map(r => r.x), EXT], zs = [-EXT, ...ROADS_H.map(r => r.z), EXT];
  const halfW = (arr, v) => (arr.find(r => (r.x ?? r.z) === v)?.w || 0) / 2 + 3;
  const blocks = [];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const x0 = xs[i] + (i > 0 ? halfW(ROADS_V, xs[i]) : 0), x1 = xs[i + 1] - (i < xs.length - 2 ? halfW(ROADS_V, xs[i + 1]) : 0);
    const z0 = zs[j] + (j > 0 ? halfW(ROADS_H, zs[j]) : 0), z1 = zs[j + 1] - (j < zs.length - 2 ? halfW(ROADS_H, zs[j + 1]) : 0);
    blocks.push({ x0, x1, z0, z1 });
  }
  const lotG = blocks.map(b => worldUV(plane(b.x1 - b.x0, b.z1 - b.z0, (b.x0 + b.x1) / 2, 0.01, (b.z0 + b.z1) / 2), 6));
  addMerged(lotG, sandMat);
  // lawns in the courtyards (irregular patches of dry grass)
  const lawnG = [];
  for (const b of blocks) for (let k = 0; k < 5; k++) {
    const cx = b.x0 + 4 + rand() * (b.x1 - b.x0 - 8), cz = b.z0 + 4 + rand() * (b.z1 - b.z0 - 8), r = 4 + rand() * 7;
    const g = new THREE.CircleGeometry(r, 18); const p = g.attributes.position; for (let i = 1; i < p.count; i++) { const f = 0.75 + rand() * 0.4; p.setXY(i, p.getX(i) * f * 1.4, p.getY(i) * f); }
    g.rotateX(-Math.PI / 2); g.rotateY(rand() * 3); g.translate(cx, 0.018, cz); lawnG.push(worldUV(g, 5));
  }
  addMerged(lawnG, surfaceMat('grass'));

  // ---------- shikun buildings ----------
  // façade: 12 m x 12 m tile, 4 windows x 4 floors, every window different (shutters, curtains, lights)
  const FT = buildFacade();
  const bMat = new THREE.MeshStandardMaterial({ map: FT.map, normalMap: FT.normal, roughnessMap: FT.rough, roughness: 1, metalness: 0, emissiveMap: FT.lit, emissive: '#ffffff', emissiveIntensity: 0, envMapIntensity: 1.3 });
  W.nightMats.push({ m: bMat, k: 1.4 });
  const roofMat = surfaceMat('concrete', { color: '#cfc8bb' });
  const tankMat = new THREE.MeshStandardMaterial({ color: '#e8e6df', roughness: 0.35, metalness: 0.5 });
  const panelMat = new THREE.MeshStandardMaterial({ map: FT.panel, roughness: 0.12, metalness: 0.3, envMapIntensity: 1.6 });
  const balcMat = surfaceMat('plaster', { color: '#efe8da' });
  const pilMat = surfaceMat('concrete');
  const metalMat = new THREE.MeshStandardMaterial({ color: '#8d9296', roughness: 0.45, metalness: 0.8 });
  const encMat = new THREE.MeshStandardMaterial({ map: FT.enc, roughnessMap: FT.encRough, roughness: 1, metalness: 0.1, envMapIntensity: 1.4 });
  const acMat = new THREE.MeshStandardMaterial({ map: FT.ac, roughness: 0.55 });
  const bG = [], rG = [], tG = [], pG = [], baG = [], piG = [], mG = [], eG = [], acG = [];
  const reserved = [
    [-30, 15, 30, 45], [10, 12, 30, 26], [48, -40, 135, -6], [142, 6, 175, 30], [-135, -95, -55, -6], [55, 105, 135, 175],
    [-40, -200, 40, -105], [-135, -140, -55, -105], [55, 6, 135, 60], [-135, 6, -55, 95], [-230, 6, -145, 70], [-28, 6, -6, 18]
  ];
  const free = (x0, z0, x1, z1) => !reserved.some(r => x1 > r[0] && x0 < r[2] && z1 > r[1] && z0 < r[3]);
  function shikun(cx, cz, w, d, floors, rotY = 0) {
    const h = floors * 3 + 2.2; // on pillars (kumat amudim)
    const g = new THREE.BoxGeometry(w, h - 2.2, d);
    // scale UVs so each window tile = 3m
    const uv = g.attributes.uv, n = g.attributes.normal;
    const off = Math.floor(rand() * 4) * 3;   // start the façade tile at a different window column per building
    for (let i = 0; i < uv.count; i++) { const nx = Math.abs(n.getX(i)), nz = Math.abs(n.getZ(i)); const sx = nx > 0.5 ? d : w; uv.setXY(i, (uv.getX(i) * sx + off) / 12, uv.getY(i) * (h - 2.2) / 12); }
    g.translate(0, 2.2 + (h - 2.2) / 2, 0);
    const ry = new THREE.Matrix4().makeRotationY(rotY), tr = new THREE.Matrix4().makeTranslation(cx, 0, cz);
    const place = gg => gg.applyMatrix4(ry).applyMatrix4(tr);
    bG.push(place(g));
    // roof: slab, low parapet, stairwell box, solar water heaters (tank + 2 panels on a frame) and TV antennas
    rG.push(place(worldUV(new THREE.BoxGeometry(w + 0.3, 0.25, d + 0.3).translate(0, h + 0.12, 0), 3, 'auto')));
    for (const [pw, pd, px, pz] of [[w + 0.3, 0.2, 0, d / 2 + 0.05], [w + 0.3, 0.2, 0, -d / 2 - 0.05], [0.2, d + 0.3, w / 2 + 0.05, 0], [0.2, d + 0.3, -w / 2 - 0.05, 0]]) rG.push(place(worldUV(new THREE.BoxGeometry(pw, 0.7, pd).translate(px, h + 0.6, pz), 3, 'auto')));
    rG.push(place(worldUV(new THREE.BoxGeometry(3, 2.6, 3).translate(0, h + 1.5, 0), 3, 'auto')));
    const nHeat = Math.floor(w / 3.2);
    for (let k = 0; k < nHeat; k++) {
      const x = -w / 2 + 1.6 + k * 3.2; if (Math.abs(x) < 2.2) continue; const zz = (k % 2 ? 1 : -1) * d / 4;
      tG.push(place(new THREE.CylinderGeometry(0.3, 0.3, 1.5, 12).rotateZ(Math.PI / 2).translate(x, h + 1.55, zz - 0.55)));
      for (const px of [-0.5, 0.5]) pG.push(place(new THREE.BoxGeometry(0.95, 0.05, 1.9).rotateX(-0.55).translate(x + px, h + 0.95, zz + 0.35)));
      mG.push(place(new THREE.BoxGeometry(1.9, 0.05, 0.05).translate(x, h + 0.55, zz + 1.2)), place(new THREE.BoxGeometry(0.05, 1.1, 0.05).translate(x - 0.9, h + 0.8, zz - 0.5)), place(new THREE.BoxGeometry(0.05, 1.1, 0.05).translate(x + 0.9, h + 0.8, zz - 0.5)));
    }
    for (let k = 0; k < 2 + Math.floor(rand() * 3); k++) {
      const x = (rand() - 0.5) * (w - 3), zz = (rand() - 0.5) * (d - 3), ht = 2.5 + rand() * 2.5;
      mG.push(place(new THREE.CylinderGeometry(0.03, 0.03, ht, 4).translate(x, h + 0.25 + ht / 2, zz)));
      for (let j = 0; j < 5; j++) mG.push(place(new THREE.BoxGeometry(1.4 - j * 0.18, 0.02, 0.02).translate(x, h + ht - 0.1 - j * 0.12, zz + 0.05).rotateY(0)));
    }
    // balconies on the street side: slab + parapet, about half of them closed in with aluminium windows
    for (let f = 0; f < floors; f++) for (let k = 0; k < Math.floor(w / 6); k++) {
      const bx = -w / 2 + off % 6 + 1.5 + k * 6; if (bx > w / 2 - 1.8) continue;
      const by = 2.2 + f * 3, bz = d / 2;
      baG.push(place(worldUV(new THREE.BoxGeometry(3.3, 0.18, 1.3).translate(bx, by, bz + 0.65), 2, 'auto')));
      baG.push(place(worldUV(new THREE.BoxGeometry(3.3, 1.0, 0.12).translate(bx, by + 0.59, bz + 1.24), 2, 'auto')));
      for (const sx of [-1, 1]) baG.push(place(worldUV(new THREE.BoxGeometry(0.12, 1.0, 1.2).translate(bx + sx * 1.59, by + 0.59, bz + 0.65), 2, 'auto')));
      if (rand() < 0.5) eG.push(place(new THREE.BoxGeometry(3.25, 1.75, 1.2).translate(bx, by + 1.97, bz + 0.65)));
      else mG.push(place(new THREE.BoxGeometry(3.3, 0.05, 0.06).translate(bx, by + 1.12, bz + 1.24)));
    }
    // air conditioners hanging under windows, on both long walls
    for (let f = 0; f < floors; f++) for (let k = 0; k < Math.floor(w / 3); k++) {
      if (rand() > 0.28) continue; const ax = -w / 2 + 1.5 + k * 3 + 0.9, side = rand() < 0.5 ? -1 : 1; if (Math.abs(ax) > w / 2 - 0.6) continue;
      const g = new THREE.BoxGeometry(0.82, 0.55, 0.3); if (side < 0) g.rotateY(Math.PI);
      acG.push(place(g.translate(ax, 2.2 + f * 3 + 0.45, side * (d / 2 + 0.17)))); mG.push(place(new THREE.BoxGeometry(0.7, 0.04, 0.34).translate(ax, 2.2 + f * 3 + 0.16, side * (d / 2 + 0.17))));
    }
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) piG.push(place(worldUV(new THREE.BoxGeometry(0.5, 2.2, 0.5).translate(sx * (w / 2 - 0.4), 1.1, sz * (d / 2 - 0.4)), 1.5, 'auto')));
    const hw = (Math.abs(Math.cos(rotY)) * w + Math.abs(Math.sin(rotY)) * d) / 2, hd = (Math.abs(Math.sin(rotY)) * w + Math.abs(Math.cos(rotY)) * d) / 2;
    box(cx - hw, cz - hd, cx + hw, cz + hd, 'bld');
  }
  for (const b of blocks) {
    const bw = b.x1 - b.x0, bd = b.z1 - b.z0;
    const nx = Math.max(1, Math.floor(bw / 34)), nz = Math.max(1, Math.floor(bd / 30));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const cx = b.x0 + bw * (i + 0.5) / nx + (rand() - 0.5) * 4, cz = b.z0 + bd * (j + 0.5) / nz + (rand() - 0.5) * 4;
      const w = 20 + rand() * 6, d = 11 + rand() * 2, rot = rand() < 0.3 ? Math.PI / 2 : 0;
      const hw = rot ? d / 2 : w / 2, hd = rot ? w / 2 : d / 2;
      if (cx - hw < b.x0 + 2 || cx + hw > b.x1 - 2 || cz - hd < b.z0 + 2 || cz + hd > b.z1 - 2) continue;
      if (!free(cx - hw - 2, cz - hd - 2, cx + hw + 2, cz + hd + 2)) continue;
      shikun(cx, cz, w, d, 3 + Math.floor(rand() * 2), rot + (j % 2 ? Math.PI : 0));
    }
  }
  // Barak's building: the zula is on the ground floor (door facing the main road)
  shikun(0, 32, 28, 14, 4, 0);
  const shk = (geos, m) => addMerged(geos, m, true);
  shk(bG, bMat); shk(rG, roofMat); shk(tG, tankMat); shk(pG, panelMat); shk(baG, balcMat); shk(piG, pilMat); shk(mG, metalMat); shk(eG, encMat); shk(acG, acMat);

  // ---------- helpers for landmark buildings ----------
  const pmc = {}; const plasterM = c => pmc[c] || (pmc[c] = surfaceMat('plaster', { color: new THREE.Color(c).multiplyScalar(1.08) }));
  const solid = (w, h, d, x, z, m, y = 0, collide = true) => { const o = new THREE.Mesh(worldUV(new THREE.BoxGeometry(w, h, d), 2.5, 'auto'), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; scene.add(o); if (collide) box(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 'lm'); return o; };
  const sign = (text, h, x, y, z, rotY = 0, o = {}) => { const s = signMesh(text, h, o); s.position.set(x, y, z); s.rotation.y = rotY; scene.add(s); if (o.emissive) W.nightMats.push({ m: s.material, k: o.emissive * 2.2, base: o.emissive * 0.3 }); return s; };
  const door = (x, z, rotY, label, to, col = '#5a3b22') => {
    const d = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 0.15), mat(col)); d.position.set(x, 1.15, z); d.rotation.y = rotY; scene.add(d);
    W.doors.push({ x, z, r: 2.2, label, to });
  };

  // Zula entrance + "Pozailov" mailbox sign
  door(0, 24.9, 0, 'כניסה לזולה', 'zula', '#6b4a2b');
  sign('פוזיילוב', 0.4, 1.6, 1.9, 24.95, Math.PI, { bg: '#f6f0e0', fs: 48 });
  sign('הזולה של ברק', 0.8, 0, 3.0, 24.85, Math.PI, { bg: '#1e2b45', fg: '#ffcf3f', fs: 72, emissive: 0.6 });
  // shelter (Miklat) entrance: low concrete box with stairs down
  solid(5, 2.4, 4, 22, 22, surfaceMat('concrete'));
  door(22, 19.9, 0, 'ירידה לאפטר', 'after', '#4b5320');
  sign('מקלט', 0.6, 22, 2.75, 19.95, Math.PI, { bg: '#e9e4d0', fg: '#222', fs: 56 });
  // pitzutsia
  solid(9, 3.4, 6, 62, -15, plasterM('#efe7d4'));
  const awn = new THREE.Mesh(new THREE.BoxGeometry(10, 0.15, 2.4), mat('#d62839')); awn.position.set(62, 3.2, -11.2); awn.rotation.x = 0.18; awn.castShadow = true; scene.add(awn);
  sign('פיצוצייה 24/7', 1.0, 62, 4.1, -11.9, 0, { bg: '#ffd23f', fg: '#c1121f', fs: 70, emissive: 0.8 });
  solid(6, 1.1, 0.8, 62, -11.6, mat('#7a4a2a'), 0, false);
  for (let k = 0; k < 6; k++) { const crate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.35), mat(['#2a7d3b', '#c1121f', '#1f5fbf'][k % 3])); crate.position.set(58 + k * 0.6, 1.3, -11.6); scene.add(crate); }
  W.npcSpots.pitz = { x: 62, z: -13.2, ry: 0 };
  // Ortal food (kiosk with tables)
  solid(8, 3.2, 6, 155, 18, plasterM('#f4e3c3'));
  sign('אורטל אוכל', 1.0, 155, 3.7, 14.9, Math.PI, { bg: '#ff6b9a', fg: '#fff', fs: 70, emissive: 0.7 });
  for (let k = 0; k < 3; k++) { solid(1.2, 0.75, 1.2, 147 + k * 3.2, 10.2, mat('#e9e4d0'), 0, false); }
  W.npcSpots.ortal = { x: 155, z: 14.5, ry: 0 };
  // Rico's mom's building + parking lot + the concrete wall (firing squad)
  shikunLike(-95, -75, 30, 13);
  solid(34, 2.6, 0.5, -95, -55, surfaceMat('concrete'));
  for (let k = 0; k < 6; k++) { const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 5), lineMat); ln.rotation.x = -Math.PI / 2; ln.position.set(-110 + k * 5, 0.03, -44); scene.add(ln); }
  sign('חניה לדיירים בלבד', 0.6, -95, 2.2, -54.7, 0, { bg: '#1f5fbf', fg: '#fff', fs: 48 });
  // Keydar's villa
  solid(16, 6, 12, 95, 140, plasterM('#f1ece2'));
  const kroof = new THREE.Mesh(new THREE.ConeGeometry(12, 3.4, 4), mat('#b5452f')); kroof.position.set(95, 7.7, 140); kroof.rotation.y = Math.PI / 4; kroof.scale.set(1, 1, 0.75); kroof.castShadow = true; scene.add(kroof);
  door(95, 133.9, 0, 'כניסה לבית של קידר', 'keydar', '#3c2a1c');
  hedge(75, 118, 115, 120);
  // Club Tsuf
  solid(30, 8, 22, 0, -140, mat('#2a2633'));
  sign('הצוף', 2.4, 0, 9.2, -128.8, 0, { bg: '#120f1e', fg: '#ff4fd8', glow: '#ff4fd8', fs: 90, emissive: 1.6 });
  door(0, -128.8, 0, 'כניסה להצוף', 'tsuf', '#111');
  for (let k = 0; k < 5; k++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), mat('#c0a060', { metalness: 0.7 })); p.position.set(-6 + k * 3, 0.5, -126); scene.add(p); }
  // Paprika / "Ha-Nargila" (no hookahs inside)
  solid(14, 4, 10, -95, -114, plasterM('#f2d7b3'));
  sign('פפריקה', 1.2, -95, 4.9, -108.9, 0, { bg: '#7a1f1f', fg: '#ffd8a8', fs: 72, emissive: 0.8 });
  sign('(הנרגילה)', 0.6, -95, 3.6, -108.9, 0, { bg: '#7a1f1f', fg: '#fff', fs: 44, emissive: 0.6 });
  W.npcSpots.paprika = { x: -95, z: -106, ry: 0 };
  // Ronen's house
  solid(12, 5, 10, 95, 35, plasterM('#e7e0f0'));
  W.npcSpots.ronen = { x: 92, z: 27, ry: 0 };
  // park with the capoeira roda
  const roda = new THREE.Mesh(new THREE.CircleGeometry(7, 32), mat('#d8c39a')); roda.rotation.x = -Math.PI / 2; roda.position.set(-95, 0.04, 50); roda.receiveShadow = true; scene.add(roda);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; solid(2.4, 0.5, 0.6, -95 + Math.cos(a) * 9, 50 + Math.sin(a) * 9, mat('#7a5232'), 0, false).rotation.y = -a + Math.PI / 2; }
  // Itche's yard + pergola
  solid(12, 4, 9, -190, 48, plasterM('#efe2c8'));
  for (const [px, pz] of [[-192, 30], [-178, 30], [-192, 40], [-178, 40]]) solid(0.3, 2.8, 0.3, px, pz, mat('#6b4a2b'), 0, false);
  for (let k = 0; k < 8; k++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(15, 0.12, 0.25), mat('#7a5a3a')); sl.position.set(-185, 2.85, 29.5 + k * 1.5); sl.castShadow = true; scene.add(sl); }
  solid(2, 0.75, 1.2, -185, 35, mat('#e9e4d0'), 0, false);
  W.npcSpots.itche = { x: -185, z: 33.6, ry: 0 };

  function shikunLike(cx, cz, w, d) { const o = solid(w, 13, d, cx, cz, bMat); o.geometry.dispose(); const g = new THREE.BoxGeometry(w, 13, d); const uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const sx = Math.abs(n.getX(i)) > 0.5 ? d : w; uv.setXY(i, uv.getX(i) * sx / 12, uv.getY(i) * 13 / 12); } o.geometry = g; }
  function hedge(x0, z0, x1, z1) { const o = solid(x1 - x0, 1.2, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2, mat('#3f6b2a'), 0, false); o.position.x -= 6; o.scale.x = 0.6; }

  // ---------- trees, lamps, bins, bus stop ----------
  // trees: ficus/carob canopies built from many leaf cards (alpha leaf texture), palms with real fronds and ringed trunks
  const leafTex = canvasTex(256, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const px = 20 + rand() * (w - 40), py = 20 + rand() * (h - 40), a = rand() * 6.28, L = 9 + rand() * 9; const l = 22 + rand() * 22; x.fillStyle = `hsl(${85 + rand() * 30},${35 + rand() * 25}%,${l}%)`; x.save(); x.translate(px, py); x.rotate(a); x.beginPath(); x.ellipse(0, 0, L, L * 0.45, 0, 0, 7); x.fill(); x.restore(); }
  }, false);
  const frondTex = canvasTex(128, 512, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.strokeStyle = '#6b6a3a'; x.lineWidth = 4; x.beginPath(); x.moveTo(w / 2, 0); x.lineTo(w / 2, h); x.stroke();
    for (let y = 8; y < h - 4; y += 7) { const L = (w / 2 - 4) * Math.sin(Math.min(1, y / h * 1.15) * Math.PI) * 0.95 + 6; for (const sdir of [-1, 1]) { x.strokeStyle = `hsl(${88 + rand() * 18},${38 + rand() * 18}%,${24 + rand() * 14}%)`; x.lineWidth = 3; x.beginPath(); x.moveTo(w / 2, y); x.quadraticCurveTo(w / 2 + sdir * L * 0.6, y + 6, w / 2 + sdir * L, y + 20); x.stroke(); } }
  }, false);
  const barkTex = canvasTex(64, 256, (x, w, h) => { x.fillStyle = '#6e5a43'; x.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 10) { x.fillStyle = 'rgba(40,30,20,.55)'; x.fillRect(0, y, w, 3); x.fillStyle = 'rgba(160,140,110,.35)'; x.fillRect(0, y + 4, w, 2); } for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(30,22,14,${rand() * 0.3})`; x.fillRect(rand() * w, rand() * h, 2, 4); } }, true);
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 });
  const frondMat = new THREE.MeshStandardMaterial({ map: frondTex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
  const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.95 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#5b4632', roughness: 0.95 });
  const orange = mat('#ff8c1a');
  const tG2 = [], lG2 = [], pl = [], bk = [];
  const cards = (cx, cy, cz, R, n, sz) => { for (let k = 0; k < n; k++) { const u = rand() * 2 - 1, a = rand() * 6.283, r = Math.cbrt(rand()) * R; const g = new THREE.PlaneGeometry(sz, sz); g.rotateX(rand() * 3.14); g.rotateY(rand() * 3.14); g.translate(cx + Math.sqrt(1 - u * u) * Math.cos(a) * r, cy + u * r * 0.7, cz + Math.sqrt(1 - u * u) * Math.sin(a) * r); lG2.push(g); } };
  const tree = (x, z, s = 1) => {
    tG2.push(new THREE.CylinderGeometry(0.16 * s, 0.3 * s, 3 * s, 8).translate(x, 1.5 * s, z));
    for (let k = 0; k < 3; k++) { const a = rand() * 6.28; tG2.push(new THREE.CylinderGeometry(0.06 * s, 0.12 * s, 1.6 * s, 5).rotateZ(0.8).rotateY(a).translate(x + Math.cos(a) * 0.5 * s, 3.2 * s, z + Math.sin(a) * 0.5 * s)); }
    cards(x, 3.9 * s, z, 2.0 * s, 26, 2.2 * s); box(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 'tree');
  };
  const palm = (x, z) => {
    const H = 6.5 + rand() * 2, lean = (rand() - 0.5) * 0.12;
    bk.push(worldUV(new THREE.CylinderGeometry(0.2, 0.3, H, 10, 1, true), 1, 'z').translate(0, H / 2, 0).rotateZ(lean).translate(x, 0, z));
    const tx = x - Math.sin(lean) * H, tz = z;
    for (let k = 0; k < 11; k++) {
      const a = k / 11 * Math.PI * 2 + rand() * 0.3, droop = 0.35 + rand() * 0.6, L = 3.2 + rand() * 0.8;
      const g = new THREE.PlaneGeometry(1.1, L, 1, 6); g.translate(0, L / 2, 0);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / L; p.setZ(i, -t * t * L * droop * 0.9); p.setY(i, p.getY(i) * (1 - 0.25 * t)); }
      g.rotateX(-Math.PI / 2 + 0.55); g.rotateY(a); g.translate(tx, H - 0.1, tz); pl.push(g);
    }
    tG2.push(new THREE.SphereGeometry(0.42, 8, 6).translate(tx, H - 0.1, tz));
    box(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 'tree');
  };
  for (const r of ROADS_H) for (let x = -EXT + 10; x < EXT; x += 18) for (const s of [-1, 1]) { const z = r.z + s * (r.w / 2 + 2.3); if (ROADS_V.some(v => Math.abs(v.x - x) < 9)) continue; (r.z === 0 ? palm : tree)(x + rand() * 3, z); }
  for (const r of ROADS_V) for (let z = -EXT + 12; z < EXT; z += 22) for (const s of [-1, 1]) { const x = r.x + s * (r.w / 2 + 2.3); if (ROADS_H.some(h => Math.abs(h.z - z) < 10)) continue; tree(x, z + rand() * 3, 0.9); }
  for (let k = 0; k < 18; k++) { const a = rand() * Math.PI * 2, rr = 12 + rand() * 25; tree(-95 + Math.cos(a) * rr, 50 + Math.sin(a) * rr * 0.9, 1.1); }
  for (let k = 0; k < 6; k++) palm(-125 + k * 12, 88);
  // orchards around the city (pardesim): rows of round citrus trees with oranges
  const oG = [];
  for (let x = -330; x <= 330; x += 9) for (let z = -330; z <= 330; z += 9) {
    if (Math.abs(x) < EXT + 12 && Math.abs(z) < EXT + 12) continue; if (rand() < 0.15) continue;
    tG2.push(new THREE.CylinderGeometry(0.12, 0.18, 1.2, 5).translate(x, 0.6, z)); cards(x, 2.0, z, 1.4, 8, 1.9);
    for (let k = 0; k < 4; k++) oG.push(new THREE.SphereGeometry(0.13, 5, 4).translate(x + (rand() - 0.5) * 2.2, 1.4 + rand() * 1.3, z + (rand() - 0.5) * 2.2));
  }
  shk(tG2, woodMat); shk(lG2, leafMat); shk(pl, frondMat); shk(bk, barkMat); addMerged(oG, orange);
  // city edge: low fence so cars stay in town
  box(-EXT - 20, -EXT - 22, EXT + 20, -EXT - 20, 'edge'); box(-EXT - 20, EXT + 20, EXT + 20, EXT + 22, 'edge'); box(-EXT - 22, -EXT - 20, -EXT - 20, EXT + 20, 'edge'); box(EXT + 20, -EXT - 20, EXT + 22, EXT + 20, 'edge');
  // street lamps
  const poleG = [], headG = [];
  for (const r of ROADS_H) for (let x = -EXT + 4; x < EXT; x += 30) { const z = r.z - r.w / 2 - 0.6; poleG.push(new THREE.CylinderGeometry(0.08, 0.1, 6.5, 6).translate(x, 3.25, z), new THREE.BoxGeometry(0.12, 0.12, 1.6).translate(x, 6.4, z + 0.8)); headG.push(new THREE.BoxGeometry(0.5, 0.15, 0.35).translate(x, 6.3, z + 1.5)); W.lamps.push(new THREE.Vector3(x, 6.2, z + 1.5)); }
  shk(poleG, mat('#5b5f63', { metalness: 0.5 }));
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff4d6', emissive: '#ffcf7a', emissiveIntensity: 0.2 });
  addMerged(headG, lampMat); W.nightMats.push({ m: lampMat, k: 3, base: 0.2 });
  // warm pools of light under the street lamps (seen at night)
  const poolTex = canvasTex(128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,214,140,1)'); g.addColorStop(0.5, 'rgba(255,190,110,.45)'); g.addColorStop(1, 'rgba(255,170,90,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  addMerged(W.lamps.map(v => plane(9, 9, v.x, 0.06, v.z)), poolMat).receiveShadow = false; W.poolMat = poolMat;
  // green garbage containers
  // green municipal containers: tapered body, curved lid, ribs, wheels
  const binTex = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#2f6b3a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 600; i++) { x.fillStyle = `rgba(${rand() < 0.5 ? '20,40,20' : '120,150,110'},${rand() * 0.25})`; x.fillRect(rand() * w, rand() * h, 3, 2); } x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 6; i++) x.fillRect(20 + i * 40, 0, 6, h); x.fillStyle = '#e8e4d8'; x.font = 'bold 18px Rubik, Arial'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText('עיריית פתח תקווה', w / 2, h * 0.45); const g = x.createLinearGradient(0, h * 0.7, 0, h); g.addColorStop(0, 'rgba(60,40,20,0)'); g.addColorStop(1, 'rgba(60,40,20,.5)'); x.fillStyle = g; x.fillRect(0, h * 0.7, w, h * 0.3); }, false);
  const binM = new THREE.MeshStandardMaterial({ map: binTex, roughness: 0.55, metalness: 0.35 }), lidM = new THREE.MeshStandardMaterial({ color: '#265a31', roughness: 0.5, metalness: 0.3 });
  const binG = [], lidG = [], whG = [];
  for (let k = 0; k < 40; k++) {
    const r = ROADS_H[k % 3]; const x = -EXT + 15 + rand() * (EXT * 2 - 30), z = r.z + (k % 2 ? 1 : -1) * (r.w / 2 + 4.6);
    const b = new THREE.CylinderGeometry(0.85, 0.7, 1.1, 4, 1).rotateY(Math.PI / 4); b.scale(1.15, 1, 0.75); b.translate(x, 0.75, z); binG.push(b);
    lidG.push(new THREE.CylinderGeometry(0.62, 0.62, 1.95, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.35, 1.05).translate(x, 1.3, z));
    for (const sx of [-0.6, 0.6]) for (const sz of [-0.35, 0.35]) whG.push(new THREE.CylinderGeometry(0.09, 0.09, 0.06, 8).rotateZ(Math.PI / 2).translate(x + sx, 0.1, z + sz));
    box(x - 0.9, z - 0.6, x + 0.9, z + 0.6, 'bin');
  }
  shk(binG, binM); shk(lidG, lidM); shk(whG, mat('#1a1a1a'));
  // bus stop on the main road
  solid(4, 0.1, 1.6, -20, -9.5, mat('#c0c4c8'), 2.6, false);
  for (const sx of [-1.9, 1.9]) solid(0.1, 2.6, 0.1, -20 + sx, -10.2, mat('#7b8085'), 0, false);
  sign('קו 51 · קו 66', 0.45, -20, 2.25, -9.0, 0, { bg: '#ffffff', fg: '#0b5d1e', fs: 44 });

  // ---------- street signs ----------
  // עירוני כחול-לבן בכל צומת: שלט לכל רחוב, דו-צדדי, על עמוד בפינה
  const poleM = mat('#777');
  const plate = (text, x, y, z, rot) => { for (const flip of [0, Math.PI]) { const s = signMesh(text, 0.42, { bg: '#1f4f9f', fg: '#fff', fs: 52, border: '#ffffff' }); s.position.set(x + Math.sin(rot + flip) * 0.02, y, z + Math.cos(rot + flip) * 0.02); s.rotation.y = rot + flip; scene.add(s); } };
  for (const v of ROADS_V) for (const h of ROADS_H) {
    const px = v.x + v.w / 2 + 2.6, pz = h.z + h.w / 2 + 2.6;
    solid(0.08, 3.1, 0.08, px, pz, poleM, 0, false);
    plate(v.name, px, 2.95, pz, Math.PI / 2); plate(h.name, px, 2.5, pz, 0);
  }
  // שלטי שכונות בכניסה (ירוק עירוני של פעם)
  for (const hd of HOODS) {
    for (const sx of [-1.4, 1.4]) solid(0.1, 2.6, 0.1, hd.x + Math.cos(hd.rot) * sx, hd.z - Math.sin(hd.rot) * sx, poleM, 0, false);
    sign(hd.name, 0.9, hd.x, 2.3, hd.z, hd.rot, { bg: '#0b6b3a', fg: '#fff', fs: 60, border: '#ffffff' });
  }
  sign('ברוכים הבאים לפתח תקווה · אם המושבות', 1.1, -EXT + 6, 3.2, -14, Math.PI / 2, { bg: '#ffffff', fg: '#0b4a8f', fs: 60, border: '#0b4a8f' });
  for (const sz of [-3.5, 3.5]) solid(0.12, 3.2, 0.12, -EXT + 6, -14 + sz, poleM, 0, false);
  // שלטי בית של החבר'ה: לוחית קרמיקה עם השם, ליד הכניסה
  for (const pl of Object.values(PLACES)) if (pl.home) {
    const nm = pl.name.split(' – ')[0];
    solid(0.07, 1.9, 0.07, pl.x, pl.z, poleM, 0, false);
    sign('הבית של ' + nm, 0.5, pl.x + Math.sin(pl.face) * 0.05, 2.05, pl.z + Math.cos(pl.face) * 0.05, pl.face, { bg: '#f4ecd8', fg: '#2a4f8a', fs: 52, border: '#2a4f8a' });
  }

  buildInteriors(scene, W, solid, sign);
  return W;
}

// ---------- interiors (placed far away; doors teleport) ----------
function buildInteriors(scene, W, solid, sign) {
  const room = (cx, cz, w, d, h, wallCol, floorCol, name, exitTo, opt = {}) => {
    const fmat = opt.floorMat || surfaceMat('concrete', { color: floorCol });
    const floor = new THREE.Mesh(worldUV(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(cx, 0.02, cz), opt.floorSize || 2), fmat); floor.receiveShadow = true; scene.add(floor);
    const wm = surfaceMat('plaster', { color: new THREE.Color(wallCol).multiplyScalar(1.12), side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.18, 0.18) });
    const ceil = new THREE.Mesh(worldUV(new THREE.PlaneGeometry(w, d), 0.8, 'z'), surfaceMat('plaster', { color: opt.ceil || '#f3efe6', side: THREE.DoubleSide, normalScale: new THREE.Vector2(0.15, 0.15) })); ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, h, cz); scene.add(ceil);
    const wall = (ww, x, z, ry) => { const g0 = new THREE.PlaneGeometry(ww, h); const uv = g0.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ww / 0.8, uv.getY(i) * h / 0.8); const m = new THREE.Mesh(g0, wm); m.position.set(x, h / 2, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m); };
    wall(w, cx, cz - d / 2, 0); wall(w, cx, cz + d / 2, Math.PI); wall(d, cx - w / 2, cz, Math.PI / 2); wall(d, cx + w / 2, cz, -Math.PI / 2);
    const t = 0.3; W.colliders.push({ x0: cx - w / 2 - t, z0: cz - d / 2 - t, x1: cx + w / 2 + t, z1: cz - d / 2, tag: 'in' }, { x0: cx - w / 2 - t, z0: cz + d / 2, x1: cx + w / 2 + t, z1: cz + d / 2 + t, tag: 'in' }, { x0: cx - w / 2 - t, z0: cz - d / 2, x1: cx - w / 2, z1: cz + d / 2, tag: 'in' }, { x0: cx + w / 2, z0: cz - d / 2, x1: cx + w / 2 + t, z1: cz + d / 2, tag: 'in' });
    const L = new THREE.PointLight(opt.light || '#ffe3b0', opt.li || 14, Math.max(w, d) * 1.5, 1.6); L.position.set(cx, h - 0.4, cz); scene.add(L);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: '#fff3d0' })); bulb.position.copy(L.position); scene.add(bulb);
    const ex = { x: cx, z: cz + d / 2 - 0.6 };
    const dr = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.2, 0.1), mat(opt.door || '#6b4a2b')); dr.position.set(ex.x, 1.1, cz + d / 2 - 0.06); scene.add(dr);
    W.doors.push({ x: ex.x, z: ex.z, r: 1.6, label: 'יציאה', to: exitTo });
    W.interiors[name] = { x: cx, z: cz, w, d, spawn: { x: cx, z: cz + d / 2 - 1.8, ry: Math.PI }, h };
    return W.interiors[name];
  };
  const I = (x, z) => ({ x, z });
  // ---- the zula ----
  const zx = 1000, zz = 0;
  room(zx, zz, 10, 8, 2.7, '#e6dcc4', '#8a6a48', 'zula', 'out_zula', { li: 12, floorMat: terrazzoMat(), floorSize: 1.32 });
  furnishZula(scene, W, zx, zz, solid, sign);
  W.npcSpots.zula_barak = { x: zx - 2.2, z: zz - 2.9, ry: 0, sit: true };
  W.npcSpots.zula_atias = { x: zx - 0.8, z: zz - 2.9, ry: 0, sit: true };
  W.npcSpots.varda_kitchen = { x: zx - 3.6, z: zz + 1.0, ry: Math.PI / 2 };
  // ---- the shelter: "the After" ----
  const ax = 1100, az = 0;
  room(ax, az, 9, 7, 2.4, '#9c9a92', '#6f6d66', 'after', 'out_after', { li: 10, light: '#ffd9a0', door: '#4b5320', ceil: '#8d8b84' });
  solid(3, 0.45, 1, ax - 1.5, az - 2.8, mat('#3f4f6b')); solid(3, 0.8, 0.25, ax - 1.5, az - 3.3, mat('#344257'), 0.3, false);
  solid(1.2, 1.8, 0.5, ax + 3.6, az - 3.0, mat('#5b5f53'));
  sign('האפטר', 0.6, ax, 1.9, az - 3.47, 0, { bg: '#111', fg: '#ff4fd8', fs: 56, emissive: 1 });
  W.npcSpots.after_cogumelo = { x: ax - 2, z: az - 2.6, ry: 0, sit: true };
  // ---- Keydar's living room (backgammon) ----
  const kx = 1200, kz = 0;
  room(kx, kz, 10, 8, 2.8, '#efe8dc', '#b79f7c', 'keydar', 'out_keydar', { li: 16 });
  solid(1.6, 0.7, 1.0, kx, kz - 1, mat('#5a3b22'));
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.6), mat('#a0522d')); board.position.set(kx, 0.74, kz - 1); scene.add(board);
  solid(3.2, 0.45, 1, kx - 2.6, kz - 3.2, mat('#3f3a35'));
  W.triggers.push({ id: 'backgammon', x: kx, z: kz + 0.2, r: 1.5, label: 'שש־בש עם קידר' });
  W.npcSpots.keydar_home = { x: kx, z: kz - 2.0, ry: 0 };
  // ---- club Tsuf ----
  const tx = 1300, tz = 0;
  room(tx, tz, 16, 14, 4, '#15121f', '#211b2e', 'tsuf', 'out_tsuf', { li: 6, light: '#ff4fd8', door: '#111', ceil: '#0d0b14' });
  W.discoLights = [];
  for (let k = 0; k < 3; k++) { const L = new THREE.PointLight(['#ff2fd0', '#2fd6ff', '#7dff2f'][k], 18, 14, 1.4); L.position.set(tx - 4 + k * 4, 3.4, tz - 2); scene.add(L); W.discoLights.push(L); }
  solid(5, 1.1, 1.4, tx, tz - 5.8, mat('#2b2b33'));
  sign('DJ', 0.6, tx, 1.6, tz - 5.08, 0, { bg: '#000', fg: '#2fd6ff', fs: 60, emissive: 1.5 });
  W.triggers.push({ id: 'dance', x: tx, z: tz - 1, r: 3, label: 'רחבת ריקודים' });
}

// ---------- the zula, furnished like a real room in 2000 ----------
function terrazzoMat() {   // Israeli "balatot": 33 cm terrazzo tiles, speckled, with grout lines (texture = 4 tiles)
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), hc = document.createElement('canvas'); hc.width = hc.height = N; const hx = hc.getContext('2d');
  x.fillStyle = '#b9ad98'; x.fillRect(0, 0, N, N); hx.fillStyle = '#c0c0c0'; hx.fillRect(0, 0, N, N);
  for (let i = 0; i < 9000; i++) { const r = Math.random() * 2.4 + 0.6; const k = Math.random(); x.fillStyle = k < 0.45 ? `rgba(90,80,70,${0.5 + Math.random() * 0.4})` : k < 0.8 ? `rgba(235,228,214,${0.6 + Math.random() * 0.4})` : `rgba(150,110,80,.7)`; x.beginPath(); x.arc(Math.random() * N, Math.random() * N, r, 0, 7); x.fill(); }
  for (let t = 0; t < 4; t++) { const tx = (t % 2) * N / 2, ty = Math.floor(t / 2) * N / 2; x.fillStyle = `rgba(${Math.random() < 0.5 ? '255,250,240' : '60,50,40'},.05)`; x.fillRect(tx, ty, N / 2, N / 2); }
  x.fillStyle = '#7d7466'; hx.fillStyle = '#404040'; for (const p of [0, N / 2]) { x.fillRect(p, 0, 3, N); x.fillRect(0, p, N, 3); hx.fillRect(p, 0, 3, N); hx.fillRect(0, p, N, 3); }
  const T = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const H = hx.getImageData(0, 0, N, N).data, nc = document.createElement('canvas'); nc.width = nc.height = N; const nx = nc.getContext('2d'), nd = nx.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let xx = 0; xx < N; xx++) { const h = (a, b) => H[(((b + N) % N) * N + (a + N) % N) * 4] / 255; const dx = (h(xx - 1, y) - h(xx + 1, y)) * 3, dy = (h(xx, y + 1) - h(xx, y - 1)) * 3, k = 1 / Math.hypot(dx, dy, 1); const o = (y * N + xx) * 4; nd.data[o] = (dx * k * .5 + .5) * 255; nd.data[o + 1] = (dy * k * .5 + .5) * 255; nd.data[o + 2] = (k * .5 + .5) * 255; nd.data[o + 3] = 255; }
  nx.putImageData(nd, 0, 0);
  return new THREE.MeshStandardMaterial({ map: T(c, true), normalMap: T(nc, false), roughness: 0.32, metalness: 0, envMapIntensity: 0.8 });
}
function fabricTex(base, kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  if (kind === 'cord') for (let i = 0; i < 256; i += 6) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(i, 0, 2, 256); x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(i + 3, 0, 2, 256); }
  if (kind === 'stripes') { const cols = ['rgba(30,60,140,.6)', 'rgba(200,40,40,.5)', 'rgba(250,240,220,.5)']; for (let i = 0; i < 256; i += 32) { x.fillStyle = cols[(i / 32) % 3]; x.fillRect(0, i, 256, 12); } }
  if (kind === 'rug') { x.strokeStyle = 'rgba(240,220,170,.7)'; x.lineWidth = 10; x.strokeRect(14, 14, 228, 228); x.strokeStyle = 'rgba(30,40,90,.6)'; x.lineWidth = 6; x.strokeRect(34, 34, 188, 188); for (let i = 0; i < 6; i++) { x.save(); x.translate(128, 128); x.rotate(i * Math.PI / 3); x.fillStyle = 'rgba(240,220,170,.55)'; x.beginPath(); x.ellipse(0, 40, 16, 40, 0, 0, 7); x.fill(); x.restore(); } }
  for (let i = 0; i < 5000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.06})`; x.fillRect(Math.random() * 256, Math.random() * 256, 1, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function woodTex(base) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) { const y = Math.random() * 256; x.strokeStyle = `rgba(40,20,5,${0.05 + Math.random() * 0.12})`; x.lineWidth = 1 + Math.random() * 2; x.beginPath(); x.moveTo(0, y); for (let k = 0; k <= 256; k += 32) x.lineTo(k, y + Math.sin(k / 40 + i) * 4); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function furnishZula(scene, W, zx, zz, solid, sign) {
  const add = (g, m, x, y, z, ry = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = cast; o.receiveShadow = true; scene.add(o); return o; };
  const RB = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, 3, r);
  const col = (x0, z0, x1, z1) => W.colliders.push({ x0, z0, x1, z1, tag: 'lm' });
  // --- the sofa (dark red velour, three seat + three back cushions, rolled arms) ---
  const sofaM = new THREE.MeshStandardMaterial({ map: fabricTex('#7a2a2a', 'cord'), roughness: 0.95, sheen: 0 });
  const sx = zx - 1.5, sz = zz - 3.25;
  add(RB(3.7, 0.38, 1.0, 0.06), sofaM, sx, 0.25, sz);
  add(RB(3.7, 0.75, 0.25, 0.08), sofaM, sx, 0.7, sz - 0.42);
  for (const k of [-1, 0, 1]) { add(RB(1.12, 0.17, 0.82, 0.07), sofaM, sx + k * 1.12, 0.52, sz + 0.05); add(RB(1.1, 0.5, 0.2, 0.09), sofaM, sx + k * 1.12, 0.84, sz - 0.27).rotation.x = -0.12; }
  for (const k of [-1, 1]) add(RB(0.25, 0.62, 1.0, 0.11), sofaM, sx + k * 1.85, 0.43, sz);
  col(sx - 1.95, sz - 0.55, sx + 1.95, sz + 0.5);
  // --- rug + coffee table with sunflower seeds, a cola bottle and backgammon ---
  add(new THREE.PlaneGeometry(3.2, 2.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: fabricTex('#8e3b2a', 'rug'), roughness: 1 }), sx, 0.03, zz - 1.4, 0, false);
  const woodM = new THREE.MeshStandardMaterial({ map: woodTex('#6b4526'), roughness: 0.55 });
  add(RB(1.4, 0.06, 0.7, 0.02), woodM, sx, 0.44, zz - 1.55); for (const a of [-1, 1]) for (const b of [-1, 1]) add(new THREE.CylinderGeometry(0.03, 0.025, 0.42, 8), woodM, sx + a * 0.62, 0.21, zz - 1.55 + b * 0.28);
  col(sx - 0.72, zz - 1.92, sx + 0.72, zz - 1.18);
  const bowl = add(new THREE.SphereGeometry(0.16, 16, 8, 0, 7, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d9d4c8', roughness: 0.3, side: THREE.DoubleSide }), sx - 0.3, 0.63, zz - 1.55); bowl.rotation.x = Math.PI;
  add(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 16), new THREE.MeshStandardMaterial({ color: '#3b3226', roughness: 0.9 }), sx - 0.3, 0.6, zz - 1.55);
  const bottle = new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.052, 0.02], [0.05, 0.2], [0.03, 0.27], [0.014, 0.31], [0.014, 0.33], [0, 0.33]].map(([a, b]) => new THREE.Vector2(a, b)), 16);
  add(bottle, new THREE.MeshPhysicalMaterial({ color: '#3a1a0e', roughness: 0.05, transmission: 0, clearcoat: 1, metalness: 0 }), sx + 0.35, 0.47, zz - 1.45);
  add(new THREE.CylinderGeometry(0.052, 0.052, 0.07, 16), new THREE.MeshStandardMaterial({ color: '#d1121b', roughness: 0.5 }), sx + 0.35, 0.6, zz - 1.45);
  add(RB(0.5, 0.05, 0.3, 0.01), woodM, sx + 0.05, 0.49, zz - 1.7);
  // --- CRT TV on a cabinet with a VCR ---
  const tvx = sx, tvz = zz + 0.25;
  const cabM = new THREE.MeshStandardMaterial({ map: woodTex('#4a3018'), roughness: 0.6 });
  add(RB(1.5, 0.6, 0.55, 0.02), cabM, tvx, 0.3, tvz); col(tvx - 0.75, tvz - 0.3, tvx + 0.75, tvz + 0.3);
  add(RB(0.44, 0.09, 0.32, 0.01), new THREE.MeshStandardMaterial({ color: '#1c1c1e', roughness: 0.4 }), tvx + 0.35, 0.65, tvz - 0.05);
  const plast = new THREE.MeshStandardMaterial({ color: '#2a2a2c', roughness: 0.45 });
  add(RB(0.85, 0.66, 0.55, 0.06), plast, tvx - 0.15, 0.93, tvz + 0.05);
  add(new THREE.BoxGeometry(0.55, 0.5, 0.3), plast, tvx - 0.15, 0.95, tvz + 0.38);
  const scrG = new THREE.PlaneGeometry(0.66, 0.5, 8, 6); { const p = scrG.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / 0.33, b = p.getY(i) / 0.25; p.setZ(i, 0.025 * (1 - a * a) * (1 - b * b)); } scrG.computeVertexNormals(); }
  const scr = add(scrG, new THREE.MeshStandardMaterial({ color: '#0d1a24', emissive: '#7fb6ff', emissiveIntensity: 0.9, roughness: 0.05 }), tvx - 0.15, 0.95, tvz - 0.23, Math.PI, false); W.tvScreen = { material: { color: scr.material.emissive } };
  const tvGlow = new THREE.PointLight('#8fb8ff', 2.5, 4, 1.5); tvGlow.position.set(tvx - 0.15, 1.0, tvz - 0.5); scene.add(tvGlow); W.tvGlow = tvGlow;
  // --- PC corner: desk, beige tower, CRT monitor, keyboard, mouse, chair ---
  const dx = zx + 3.3, dz = zz - 3.3;
  add(RB(1.8, 0.05, 0.8, 0.01), new THREE.MeshStandardMaterial({ map: woodTex('#c4a77c'), roughness: 0.5 }), dx, 0.74, dz);
  for (const a of [-1, 1]) add(new THREE.BoxGeometry(0.04, 0.72, 0.75), woodM, dx + a * 0.86, 0.36, dz);
  col(dx - 0.92, dz - 0.42, dx + 0.92, dz + 0.42);
  const beige = new THREE.MeshStandardMaterial({ color: '#ddd5c0', roughness: 0.5 });
  add(RB(0.2, 0.42, 0.45, 0.015), beige, dx + 0.65, 0.98, dz - 0.05);
  add(RB(0.44, 0.38, 0.4, 0.04), beige, dx - 0.05, 0.97, dz - 0.12); add(new THREE.BoxGeometry(0.3, 0.28, 0.25), beige, dx - 0.05, 0.96, dz - 0.38);
  add(new THREE.CylinderGeometry(0.12, 0.14, 0.04, 16), beige, dx - 0.05, 0.78, dz - 0.12);
  const icq = document.createElement('canvas'); icq.width = 128; icq.height = 96; { const q = icq.getContext('2d'); q.fillStyle = '#008080'; q.fillRect(0, 0, 128, 96); q.fillStyle = '#c0c0c0'; q.fillRect(70, 10, 50, 76); q.fillStyle = '#0a246a'; q.fillRect(70, 10, 50, 8); q.fillStyle = '#2ea52e'; for (let i = 0; i < 6; i++) { q.beginPath(); q.arc(78, 26 + i * 10, 3, 0, 7); q.fill(); q.fillStyle = '#000'; q.fillRect(84, 24 + i * 10, 28, 3); q.fillStyle = '#2ea52e'; } q.fillStyle = '#c0c0c0'; q.fillRect(0, 86, 128, 10); }
  const icqT = new THREE.CanvasTexture(icq); icqT.colorSpace = THREE.SRGBColorSpace;
  const mon = add(new THREE.PlaneGeometry(0.33, 0.25), new THREE.MeshBasicMaterial({ map: icqT }), dx - 0.05, 0.98, dz + 0.085, 0, false); W.pcScreen = mon;
  const kb = document.createElement('canvas'); kb.width = 256; kb.height = 80; { const q = kb.getContext('2d'); q.fillStyle = '#cfc8b4'; q.fillRect(0, 0, 256, 80); q.fillStyle = '#eae5d6'; for (let r = 0; r < 5; r++) for (let k = 0; k < 15; k++) q.fillRect(6 + k * 16.5, 6 + r * 14.5, 14, 12); }
  const kbT = new THREE.CanvasTexture(kb); kbT.colorSpace = THREE.SRGBColorSpace;
  add(new THREE.BoxGeometry(0.46, 0.03, 0.16), [beige, beige, new THREE.MeshStandardMaterial({ map: kbT, roughness: 0.6 }), beige, beige, beige], dx - 0.05, 0.78, dz + 0.22);
  add(RB(0.06, 0.03, 0.1, 0.012), beige, dx + 0.28, 0.78, dz + 0.22);
  const chairM = new THREE.MeshStandardMaterial({ color: '#23324f', roughness: 0.9 });
  add(RB(0.48, 0.08, 0.46, 0.03), chairM, dx - 0.05, 0.5, dz + 0.75); add(RB(0.46, 0.5, 0.07, 0.03), chairM, dx - 0.05, 0.82, dz + 0.98);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 8), new THREE.MeshStandardMaterial({ color: '#333', metalness: 0.8, roughness: 0.3 }), dx - 0.05, 0.26, dz + 0.75);
  W.triggers.push({ id: 'pc', x: dx, z: dz + 0.8, r: 1.3, label: 'מחשב (ICQ)' });
  // --- mattress on the floor with a striped blanket and a pillow ---
  add(RB(2.0, 0.22, 1.4, 0.08), new THREE.MeshStandardMaterial({ color: '#ece6d6', roughness: 0.95 }), zx + 3.6, 0.11, zz + 1.6);
  add(RB(1.4, 0.06, 1.42, 0.03), new THREE.MeshStandardMaterial({ map: fabricTex('#2a3e7a', 'stripes'), roughness: 1 }), zx + 3.9, 0.25, zz + 1.6);
  add(RB(0.35, 0.12, 0.6, 0.06), new THREE.MeshStandardMaterial({ color: '#f4efe4', roughness: 1 }), zx + 2.85, 0.28, zz + 1.6);
  // --- framed posters ---
  const poster = (text, sub, bg, fg, x, z, ry) => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 360; const q = c.getContext('2d'); const g = q.createLinearGradient(0, 0, 0, 360); g.addColorStop(0, bg); g.addColorStop(1, '#000'); q.fillStyle = g; q.fillRect(0, 0, 256, 360);
    q.fillStyle = fg; q.textAlign = 'center'; q.font = 'bold 44px Rubik, Arial'; q.direction = 'rtl'; q.fillText(text, 128, 150); q.font = '22px Rubik, Arial'; q.fillText(sub, 128, 200); for (let i = 0; i < 40; i++) { q.fillStyle = `rgba(255,255,255,${Math.random() * 0.4})`; q.beginPath(); q.arc(Math.random() * 256, 240 + Math.random() * 110, Math.random() * 3, 0, 7); q.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const gr = new THREE.Group(); gr.add(new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.0, 0.03), new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.4 }))); const p = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.9), new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.15, clearcoat: 0.8 })); p.position.z = 0.017; gr.add(p);
    gr.position.set(x, 1.65, z); gr.rotation.y = ry; scene.add(gr);
  };
  poster('TRANCE 2000', 'X-BOY · LIVE', '#2a0f5a', '#39ff14', zx - 4.96, zz - 1.2, Math.PI / 2);
  poster('מכבי פ"ת', 'עונת 99/2000', '#1f5fbf', '#ffffff', zx + 4.96, zz - 0.6, -Math.PI / 2);
  poster('אינפקטד', 'מאשרום', '#7a1010', '#ffd23f', zx - 0.2, zz - 3.97, 0);
  // --- Varda's kitchen corner: fridge (with magnets) and a counter ---
  const fr = add(RB(0.72, 1.75, 0.68, 0.05), new THREE.MeshStandardMaterial({ color: '#f2efe6', roughness: 0.3, metalness: 0.1 }), zx - 4.5, 0.88, zz + 1.6); col(zx - 4.86, zz + 1.26, zx - 4.14, zz + 1.94);
  add(new THREE.BoxGeometry(0.03, 0.4, 0.03), new THREE.MeshStandardMaterial({ color: '#aaa', metalness: 0.9, roughness: 0.25 }), zx - 4.13, 1.2, zz + 1.3);
  add(RB(1.4, 0.9, 0.6, 0.02), new THREE.MeshStandardMaterial({ map: woodTex('#e8e0cc'), roughness: 0.6 }), zx - 4.2, 0.45, zz + 2.6); col(zx - 4.9, zz + 2.3, zx - 3.5, zz + 2.9);
  add(new THREE.BoxGeometry(1.42, 0.04, 0.62), new THREE.MeshStandardMaterial({ color: '#7d7a72', roughness: 0.25 }), zx - 4.2, 0.92, zz + 2.6);
  W.triggers.push({ id: 'fridge', x: zx - 3.6, z: zz + 2.0, r: 1.3, label: 'מקרר (קורנפלקס)' });
  // --- window with a half-closed shutter (night outside) + ceiling lamp with a shade ---
  const win = new THREE.Group(); win.add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 0.05), new THREE.MeshStandardMaterial({ color: '#b8bcc0', metalness: 0.6, roughness: 0.35 })));
  const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.62), new THREE.MeshStandardMaterial({ color: '#0e1624', emissive: '#14203a', emissiveIntensity: 0.6, roughness: 0.05 })); gl.position.set(0, -0.26, 0.03); win.add(gl);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.5), new THREE.MeshStandardMaterial({ color: '#d8cfb9', roughness: 0.6 })); sh.position.set(0, 0.32, 0.03); win.add(sh);
  win.position.set(zx + 1.8, 1.55, zz - 3.96); scene.add(win);
  const shade = add(new THREE.CylinderGeometry(0.16, 0.32, 0.25, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#f3e6c4', emissive: '#ffd890', emissiveIntensity: 0.5, side: THREE.DoubleSide }), zx, 2.35, zz - 0.5, 0, false);
  add(new THREE.CylinderGeometry(0.005, 0.005, 0.3, 4), new THREE.MeshStandardMaterial({ color: '#222' }), zx, 2.55, zz - 0.5, 0, false);
}
