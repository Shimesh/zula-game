// "פתח תקווה סיטי" around the year 2000: streets, shikunim with solar heaters, kiosks, the park, orchards, and the interiors.
import * as THREE from 'three';
import { surface, surfaceMat, worldUV } from './textures.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from './chars.js';


// המרכז השקט, פתח תקווה (~2000), דחוס לרשת אחת: סלנט באמצע, ההסתדרות בצפון, קטרוני בדרום
import { buildCity, B, ANCHORS, ROADS as CROADS, BLDS, BLDK, roadAt, polysOverlap } from './city.js';
export { B };
// The old hand-made town was laid out on a grid; every game place (and every mission coordinate) is kept in
// those old coordinates and moved into the real streets: each place has an old anchor on its old street and a
// real anchor (point + direction) on a real street of Petah Tikva.
const OLD = { zula: [0, 0], pitz: [62, 0], ortal: [155, 0], paprika: [-95, -100], ronen: [95, 18], rico: [-95, -30], kitroni: [-50, 100], keydar: [95, 112], tsuf: [0, -100], itche: [-185, 20], park: [-95, 50] };
const CENTER = { zula: [0, 15], pitz: [62, -12], ortal: [152, 14], paprika: [-95, -108], ronen: [92, 28], rico: [-98, -50], kitroni: [-55, 92], keydar: [95, 135], tsuf: [0, -135], itche: [-185, 38], park: [-95, 52] };
export function toWorld(k, x, z) { const A = ANCHORS[k], o = OLD[k]; const lx = x - o[0], lz = z - o[1], c = Math.cos(A.a), s = Math.sin(A.a); return [A.x + lx * c - lz * s, A.z + lx * s + lz * c]; }
const clusterOf = (x, z) => { let best = null, bd = Infinity; for (const [k, c] of Object.entries(CENTER)) { const d = Math.hypot(x - c[0], z - c[1]); if (d < bd) { bd = d; best = k; } } return best; };
// old (x,z) -> real world; interiors (x > 600) stay where they are
export function remap(x, z) { if (x > 600) return [x, z]; return toWorld(clusterOf(x, z), x, z); }
export function remapYaw(x, z, yaw) { if (x > 600) return yaw; return yaw - ANCHORS[clusterOf(x, z)].a; }
export const R = (x, z) => { const [a, b] = remap(x, z); return { x: a, z: b }; };
// plots taken by the game's places (the real buildings there are left out) and the buildings the game adds
const rect = (k, x0, z0, x1, z1) => ({ k, poly: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([a, b]) => toWorld(k, a, b)) });
const RESERVED = [rect('zula', -18, 9, 32, 44), rect('pitz', 54, -21, 70, -8), rect('ortal', 143, 6, 167, 23), rect('rico', -114, -82, -77, -38), rect('keydar', 70, 114, 120, 148),
  rect('tsuf', -17, -153, 17, -124), rect('paprika', -144, -126, -93, -103), rect('itche', -222, 24, -140, 62)];
const EXTRA = [{ poly: rect('zula', -14, 25, 14, 39).poly, lv: 4, pilotis: true }, { poly: rect('rico', -110, -57.5, -80, -44.5).poly, lv: 4, pilotis: true }];
// a point on the sidewalk of a named street, nearest to a hint
function onStreet(name, hx, hz, side) {
  let best = null;
  for (const r of CROADS) { if (r.n !== name) continue; for (let i = 0; i < r.P.length - 1; i++) { const [ax, az] = r.P[i], [bx, bz] = r.P[i + 1]; const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((hx - ax) * dx + (hz - az) * dz) / L2)); const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(hx - px, hz - pz); if (!best || d < best.d) { const l = Math.sqrt(L2); best = { d, px, pz, dx: dx / l, dz: dz / l, w: r.w }; } } }
  let nx = -best.dz, nz = best.dx; if (nx * side[0] + nz * side[1] < 0) { nx = -nx; nz = -nz; }
  const off = best.w / 2 + 2.4; return { x: best.px + nx * off, z: best.pz + nz * off, face: Math.atan2(-nx, -nz) };
}
const home = (name, street, hx, hz, side) => { const s = onStreet(street, hx, hz, side); return { x: s.x, z: s.z, face: s.face, name, icon: 'H', col: '#7fd1ff', home: 1 }; };
// every friend's home sign stands in front of a real house: where the map has no building right behind the sign,
// a small apartment block is put there (so no sign stands alone in an empty lot)
let LIVE = null;   // the map's buildings that are really drawn (the ones on the game's own plots are cleared away)
function homeBuilding(pl) {
  const inP = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  if (!LIVE) LIVE = BLDS.filter(P => !RESERVED.some(R => polysOverlap(R.poly, P)));
  const BLDS_ = LIVE;
  const fx = Math.sin(pl.face), fz = Math.cos(pl.face), tx = fz, tz = -fx;   // f: towards the street, t: along it
  const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  for (const d of [5, 8, 11]) { const x = pl.x - fx * d, z = pl.z - fz * d; if (BLDS_.some(P => inside(P, x, z))) return null; }
  for (const [hw, hd] of [[7, 5.5], [5.5, 4.5], [4, 3.5]]) {
    const c = [pl.x - fx * (2.2 + hd), pl.z - fz * (2.2 + hd)];
    const poly = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [c[0] + tx * a + fx * b, c[1] + tz * a + fz * b]);
    const pts = [...poly, c, ...poly.map((q, i) => [(q[0] + poly[(i + 1) % 4][0]) / 2, (q[1] + poly[(i + 1) % 4][1]) / 2])];
    if (pts.some(([x, z]) => { const r = roadAt(x, z); return r && r.d < r.w / 2 + 1.5; })) continue;
    if (pts.some(([x, z]) => BLDS_.some(P => inside(P, x, z)))) continue;
    return { poly, lv: 3 };
  }
  return null;
}
const HOME_OWNER_OF = { h_cogu: 'cogumelo', h_atias: 'atias', h_rico: 'rico', h_idan: 'idan', h_shimesh: 'shimesh', h_shlompi: 'shlompi', h_gili: 'gili', h_sagy: 'sagy', h_pesach: 'pesach', h_omer: 'omer' };
const CAST_COL = { cogumelo: '#ffb000', atias: '#5fd35f', rico: '#9fc3d9', idan: '#7fc8ff', shimesh: '#ff7a59', shlompi: '#ff9ff3', gili: '#ffd23f', sagy: '#d99bff', pesach: '#ffcf3f', omer: '#4dd0e1' };
// how far behind a home sign the building's wall is (the real map buildings plus the ones the game adds)
function wallBehind(pl) {
  const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  const polys = [...(LIVE || []), ...EXTRA.map(e => e.poly)]; const fx = Math.sin(pl.face), fz = Math.cos(pl.face);
  for (let d = 1.4; d < 16; d += 0.15) { const x = pl.x - fx * d, z = pl.z - fz * d; if (polys.some(P => inside(P, x, z))) return Math.max(1.4, d - 0.08); }
  return null;
}
// neighbourhood boards where the streets leave the map towards them
export const HOODS = [
  (() => { const s = onStreet('אורלנסקי', 140, -260, [1, 0]); return { name: 'לשכונת פג\'ה ←', x: s.x, z: s.z, rot: s.face }; })(),
  (() => { const s = onStreet('אורלנסקי', 250, 160, [1, 0]); return { name: 'לשכונת עמישב ←', x: s.x, z: s.z, rot: s.face }; })(),
  { name: 'שכונת ותיקים', ...(() => { const [x, z] = toWorld('keydar', 80, 106); return { x, z }; })(), rot: -ANCHORS.keydar.a + Math.PI },
];
const OP = (x, z) => { const [a, b] = remap(x, z); return { x: a, z: b }; };
// places the missions and the map use
export const PLACES = {
  zula:     { ...OP(0, 21), name: 'הזולה של ברק – סלנט', icon: 'Z', col: '#ff9f43' },
  after:    { ...OP(3, 31), name: 'האפטר (המקלט)', icon: 'A', col: '#9aa' },
  pitz:     { ...OP(62, -10.2), name: 'הפיצוצייה – ביאליק', icon: 'P', col: '#ffd23f' },
  ortal:    { ...OP(152, 13), name: 'אורטל אוכל – ההסתדרות', icon: 'O', col: '#ff6b9a' },
  rico:     { ...OP(-95, -66), name: 'החניה של ריקו (מאחורי הבניין)', icon: 'R', col: '#9fc3d9' },
  keydar:   { ...OP(95, 127), name: 'הבית של קידר (ותיקים)', icon: 'K', col: '#ff6b6b' },
  tsuf:     { ...OP(0, -124), name: 'הצוף', icon: 'T', col: '#d99bff' },
  paprika:  { ...OP(-99, -108), name: 'פפריקה – תחנת הדלק של האורווה', icon: 'N', col: '#ff8a3d' },
  ronen:    { ...OP(95, 22), name: 'רונן והג׳יפ', icon: 'J', col: '#b39ddb' },
  park:     { ...OP(-95, 50), name: 'הגינה – הרודה', icon: 'C', col: '#63d16b' },
  itche:    { ...OP(-185, 30), name: 'החצר של איצ\'ה', icon: 'I', col: '#ffb000' },
  // the friends' homes (street only, no house numbers)
  h_cogu:   home('קוגומלו – ביאליק', 'ביאליק', 48, -12, [0, 1]),
  h_atias:  home('אטיאס – ביאליק', 'ביאליק', 52, -14, [0, -1]),
  h_rico:   (() => { const [x, z] = toWorld('rico', -95, -33.5); return { x, z, face: -ANCHORS.rico.a, name: 'ריקו – קיטרוני', icon: 'H', col: '#7fd1ff', home: 1, own: 1 }; })(),
  h_idan:   home('עידן – קיטרוני', 'קיטרוני', 125, 80, [1, 0]),
  h_shimesh:home('שימש – אורלנסקי', 'אורלנסקי', 205, 0, [-1, 0]),
  h_shlompi:home('שלומפי – חפץ חיים', 'חפץ חיים', -95, 45, [1, 0]),
  h_gili:   home('גילי – בלפור', 'בלפור', -150, -70, [0, 1]),
  h_sagy:   home('שגיא – אחד העם', 'אחד העם', 280, -300, [0, 1]),
  h_pesach: home('אריה – רוטשילד', 'רוטשילד', -450, 60, [1, 0]),
  h_omer:   home('עומר – עמישב', 'שבזי', 300, 140, [0, -1]),
  h_sapo:   { ...OP(-186, 51.6), name: 'סאפו – קריית אלון (פג׳ה)', icon: 'H', col: '#7fd1ff', unit: 1 },
};
for (const pl of Object.values(PLACES)) if (pl.home && !pl.own) { const hb = homeBuilding(pl); if (hb) EXTRA.push(hb); }
// points just inside each friend's building, behind his door: those buildings keep a closed ground floor
// each friend's entrance: where the wall is, and whether his building stands on pillars (then the entrance is a closed
// lobby between the pillars, the way Petah Tikva's apartment blocks have it)
const inPolyW = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const HOME_ENT = {}; const LIVE_SET = new Set(LIVE || []);
for (const [hk, pl] of Object.entries(PLACES)) { if (!pl.home) continue; const d = wallBehind(pl); if (d == null) continue;
  const fx = Math.sin(pl.face), fz = Math.cos(pl.face), qx = pl.x - fx * (d + 0.8), qz = pl.z - fz * (d + 0.8);
  let info = null; for (let i = 0; i < BLDS.length && !info; i++) if (LIVE_SET.has(BLDS[i]) && inPolyW(BLDS[i], qx, qz)) info = BLDK[i]; if (!info) { const e = EXTRA.find(e => inPolyW(e.poly, qx, qz)); if (e) info = { lv: e.lv, kind: 'apt' }; }
  const pil = !!info && info.kind === 'apt' && info.lv >= 2; const wx = pl.x - fx * d, wz = pl.z - fz * d;
  const rectW = (a0, a1, b0, b1) => [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].map(([a, b]) => [wx + a * fz + b * fx, wz - a * fx + b * fz]);
  HOME_ENT[hk] = { d, pil, wx, wz, q: [qx, qz], avoid: rectW(-2.4, 2.4, -3.9, 0.8) };
}
const HOME_PTS = Object.values(HOME_ENT).map(e => e.q);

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
  const addMerged = (geos, m, shadow = false) => { const o = new THREE.Mesh(mergeGeometries(geos.map(g => g.index ? g.toNonIndexed() : g)), m); o.receiveShadow = true; o.castShadow = shadow; scene.add(o); return o; };
  const shk = (geos, m) => addMerged(geos, m, true);
  // ---------- façade texture (shared by every apartment building) ----------
  const FT = buildFacade();
  const bMat = new THREE.MeshStandardMaterial({ map: FT.map, normalMap: FT.normal, roughnessMap: FT.rough, roughness: 1, metalness: 0, emissiveMap: FT.lit, emissive: '#ffffff', emissiveIntensity: 0, envMapIntensity: 1.3 });
  W.nightMats.push({ m: bMat, k: 1.4 });
  // ---------- trees (instanced, per district so the camera can skip far ones) ----------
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
  const T = { forcePilotis: Object.values(HOME_ENT).filter(e => e.pil).map(e => e.q), doorPts: Object.values(HOME_ENT).map(e => [e.wx, e.wz]), facade: { ...FT, mat: bMat }, box, nightMats: W.nightMats, plain: (c, o) => mat(c, o), reserved: RESERVED.map(r => r.poly), extra: EXTRA, clear: Object.values(PLACES).filter(p => p.home || p.door).map(p => [p.x, p.z]), pilotisAvoid: [rect('zula', -4.8, 23.6, 4.8, 33.6).poly, ...Object.values(HOME_ENT).filter(e => e.pil).map(e => e.avoid)] };
  const variants = [0, 1, 2].map(v => {
    const tr = [], lf = []; const cards = (cx, cy, cz, R, n, sz) => { for (let k = 0; k < n; k++) { const u = rand() * 2 - 1, a = rand() * 6.283, r = Math.cbrt(rand()) * R; const g = new THREE.PlaneGeometry(sz, sz); g.rotateX(rand() * 3.14); g.rotateY(rand() * 3.14); g.translate(cx + Math.sqrt(1 - u * u) * Math.cos(a) * r, cy + u * r * 0.7, cz + Math.sqrt(1 - u * u) * Math.sin(a) * r); lf.push(g); } };
    tr.push(new THREE.CylinderGeometry(0.16, 0.3, 3, 8).translate(0, 1.5, 0));
    for (let k = 0; k < 3; k++) { const a = rand() * 6.28; tr.push(new THREE.CylinderGeometry(0.06, 0.12, 1.6, 5).rotateZ(0.8).rotateY(a).translate(Math.cos(a) * 0.5, 3.2, Math.sin(a) * 0.5)); }
    cards(0, 3.9 + v * 0.3, 0, 2.0 + v * 0.25, 22, 2.2);
    return { trunk: mergeGeometries(tr.map(g => g.toNonIndexed())), leaves: mergeGeometries(lf) };
  });
  const palmGeo = (() => { const bk = [], fr = []; const H = 7.2;
    bk.push(worldUV(new THREE.CylinderGeometry(0.2, 0.3, H, 10, 1, true), 1, 'z').translate(0, H / 2, 0));
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2 + rand() * 0.3, droop = 0.35 + rand() * 0.6, L = 3.2 + rand() * 0.8; const g = new THREE.PlaneGeometry(1.1, L, 1, 6); g.translate(0, L / 2, 0); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / L; p.setZ(i, -t * t * L * droop * 0.9); p.setY(i, p.getY(i) * (1 - 0.25 * t)); } g.rotateX(-Math.PI / 2 + 0.55); g.rotateY(a); g.translate(0, H - 0.1, 0); fr.push(g); }
    return { trunk: mergeGeometries(bk), fronds: mergeGeometries(fr) }; })();
  const instChunks = (geo, m, list, shadow) => { const by = new Map(); for (const M of list) { const e = M.elements; const k = Math.floor(e[12] / 200) + ',' + Math.floor(e[14] / 200); if (!by.has(k)) by.set(k, []); by.get(k).push(M); }
    for (const L of by.values()) { const im = new THREE.InstancedMesh(geo, m, L.length); L.forEach((M, i) => im.setMatrixAt(i, M)); im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); } };
  const tm = (x, z, s, ry) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s * (0.9 + rand() * 0.25), s));
  T.trees = (spots, palms) => {
    const V = [[], [], []]; for (const [x, z, s] of spots) V[Math.floor(rand() * 3)].push(tm(x, z, s, rand() * 6.28));
    V.forEach((L, v) => { instChunks(variants[v].trunk, woodMat, L, true); instChunks(variants[v].leaves, leafMat, L, true); });
    const PL = palms.map(([x, z]) => tm(x, z, 0.9 + rand() * 0.25, rand() * 6.28)); instChunks(palmGeo.trunk, barkMat, PL, true); instChunks(palmGeo.fronds, frondMat, PL, true);
  };
  const binTex = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#2f6b3a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 600; i++) { x.fillStyle = `rgba(${rand() < 0.5 ? '20,40,20' : '120,150,110'},${rand() * 0.25})`; x.fillRect(rand() * w, rand() * h, 3, 2); } for (let i = 0; i < 8; i++) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(i * w / 8, 0, 3, h); } });
  const binM = new THREE.MeshStandardMaterial({ map: binTex, roughness: 0.55, metalness: 0.35 }), lidM = new THREE.MeshStandardMaterial({ color: '#265a31', roughness: 0.5, metalness: 0.3 });
  T.bins = spots => { const binG = [], lidG = [], whG = []; for (const [x, z, ry] of spots) {
    const b = new THREE.CylinderGeometry(0.85, 0.7, 1.1, 4, 1).rotateY(Math.PI / 4); b.scale(1.15, 1, 0.75); b.rotateY(ry); b.translate(x, 0.75, z); binG.push(b);
    lidG.push(new THREE.CylinderGeometry(0.62, 0.62, 1.95, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.35, 1.05).rotateY(ry).translate(x, 1.3, z));
    box(x - 0.9, z - 0.9, x + 0.9, z + 0.9, 'bin');
  } if (binG.length) { shk(binG, binM); shk(lidG, lidM); } };
  // bus stops: shelter with a roof, a back panel, a bench and the line numbers
  T.busStops = spots => { const roofG = [], postG = [], backG = [], signG = [];
    for (const [x, z, ry] of spots) { const t = g => g.rotateY(ry).translate(x, 0, z);
      roofG.push(t(new THREE.BoxGeometry(4, 0.1, 1.7).translate(0, 2.6, 0))); for (const sx of [-1.9, 1.9]) postG.push(t(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6).translate(sx, 1.3, -0.7)));
      backG.push(t(new THREE.BoxGeometry(4, 1.8, 0.05).translate(0, 1.4, -0.75))); postG.push(t(new THREE.BoxGeometry(3, 0.08, 0.4).translate(0, 0.48, -0.5)));
      for (const u of [-1.5, 0, 1.5]) { const bx = x + Math.cos(ry) * u - Math.sin(ry) * 0.75, bz = z - Math.sin(ry) * u - Math.cos(ry) * 0.75; box(bx - 0.4, bz - 0.4, bx + 0.4, bz + 0.4, 'pole'); } }
    if (roofG.length) { addMerged(roofG, mat('#c0c4c8')); addMerged(postG, mat('#7b8085', { metalness: 0.6 })); addMerged(backG, new THREE.MeshStandardMaterial({ color: '#9fb4c4', transparent: true, opacity: 0.35, roughness: 0.1 })); }
  };
  const city = buildCity(scene, W, T);
  // keep everyone inside the playable part of the city
  box(B.x0 - 4, B.z0 - 4, B.x1 + 4, B.z0, 'edge'); box(B.x0 - 4, B.z1, B.x1 + 4, B.z1 + 4, 'edge'); box(B.x0 - 4, B.z0, B.x0, B.z1, 'edge'); box(B.x1, B.z0, B.x1 + 4, B.z1, 'edge');

  // ---------- the game's places, set into the real streets ----------
  const pmc = {}; const plasterM = c => pmc[c] || (pmc[c] = surfaceMat('plaster', { color: new THREE.Color(c).multiplyScalar(1.08) }));
  let cur = scene, curK = null;
  const F = k => { const A = ANCHORS[k], o = OLD[k]; const g = new THREE.Group(); g.position.set(A.x, 0, A.z); g.rotation.y = -A.a; const inner = new THREE.Group(); inner.position.set(-o[0], 0, -o[1]); g.add(inner); scene.add(g); cur = inner; curK = k; };
  const TP = (x, z) => curK ? toWorld(curK, x, z) : [x, z];
  const TS = s => { const [x, z] = TP(s.x, s.z); return { ...s, x, z, ry: (s.ry || 0) - ANCHORS[curK].a }; };
  const solid = (w, h, d, x, z, m, y = 0, collide = true) => { const o = new THREE.Mesh(worldUV(new THREE.BoxGeometry(w, h, d), 2.5, 'auto'), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; cur.add(o);
    if (collide) { const P = [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]].map(([a, b]) => TP(a, b)); const xs = P.map(p => p[0]), zs = P.map(p => p[1]); W.colliders.push({ x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs), tag: 'lm', poly: P.flat() }); }
    return o; };
  const sign = (text, h, x, y, z, rotY = 0, o = {}) => { const s = signMesh(text, h, o); s.position.set(x, y, z); s.rotation.y = rotY; cur.add(s); if (o.emissive) W.nightMats.push({ m: s.material, k: o.emissive * 2.2, base: o.emissive * 0.3 }); return s; };
  const door = (x, z, rotY, label, to, col = '#5a3b22') => {
    const d = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 0.15), mat(col)); d.position.set(x, 1.15, z); d.rotation.y = rotY; cur.add(d);
    const [wx, wz] = TP(x, z); W.doors.push({ x: wx, z: wz, r: 2.2, label, to });
  };
  function hedge(x0, z0, x1, z1) { const o = solid(x1 - x0, 1.2, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2, mat('#3f6b2a'), 0, false); o.position.x -= 6; o.scale.x = 0.6; }
  F('zula');
  // Barak's building stands on pillars; under it, a closed lobby: the zula's door on the right, mailboxes, the stairs at the
  // back, and at the end of the lobby on the left the way down to the building's shelter (the After)
  {
    const LW = plasterM('#efe9dc'), T = 0.2, X0 = -4, X1 = 4, Z0 = 25, Z1 = 33, LH = 3.0;
    solid(3.1, LH, T, -2.45, Z0, LW); solid(3.1, LH, T, 2.45, Z0, LW);           // front, either side of the glass entrance
    solid(1.8, 0.55, T, 0, Z0, LW, LH - 0.55, false);                                  // lintel over the entrance
    solid(T, LH, Z1 - Z0, X0, (Z0 + Z1) / 2, LW); solid(T, LH, Z1 - Z0, X1, (Z0 + Z1) / 2, LW); solid(X1 - X0, LH, T, 0, Z1, LW);
    const fm = terrazzoMat(); fm.polygonOffset = true; fm.polygonOffsetFactor = -4; fm.polygonOffsetUnits = -4;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), fm); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0.07, (Z0 + Z1) / 2); fl.receiveShadow = true; cur.add(fl);
    { const cm = mat('#f4f0e6', { emissive: '#fff6df', emissiveIntensity: 0.25 }); const ceil = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0 + 0.4, 0.3, Z1 - Z0 + 0.4), cm); ceil.position.set(0, LH + 0.13, (Z0 + Z1) / 2); ceil.castShadow = ceil.receiveShadow = true; cur.add(ceil); }
    // glass doors standing open (pushed back against the front wall, out of the way)
    for (const sx of [-1, 1]) { const g = new THREE.Mesh(new THREE.BoxGeometry(0.85, 2.3, 0.05), mat('#9fc6d6', { transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false })); g.position.set(sx * 1.32, 1.15, Z0 + 0.5); g.rotation.y = sx * 1.45; cur.add(g); }
    // mailboxes by the entrance
    const mbTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#8d9196'; x.fillRect(0, 0, 256, 128);
      for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) { x.fillStyle = '#a7abb0'; x.fillRect(4 + k * 42, 4 + r * 41, 38, 37); x.fillStyle = '#2b2e31'; x.fillRect(10 + k * 42, 10 + r * 41, 26, 3); x.fillStyle = '#e8e2cf'; x.fillRect(12 + k * 42, 28 + r * 41, 20, 7); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
    const mb = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 1.7), [mat('#8d9196'), new THREE.MeshStandardMaterial({ map: mbTex, roughness: 0.45, metalness: 0.4 }), mat('#8d9196'), mat('#8d9196'), mat('#8d9196'), mat('#8d9196')]);
    mb.position.set(X0 + 0.2, 1.35, Z0 + 1.45); cur.add(mb);
    // at the back: the lift and the door to the stairwell (no stairs climbing into the ceiling)
    const steel = mat('#b8bcc0', { metalness: 0.75, roughness: 0.3 });
    solid(1.7, 2.5, 0.12, -1.6, Z1 - 0.1, mat('#6e6a62'), 0, false);                 // lift frame
    for (const sx of [-0.4, 0.4]) { const d = new THREE.Mesh(new THREE.BoxGeometry(0.78, 2.2, 0.06), steel); d.position.set(-1.6 + sx, 1.1, Z1 - 0.18); cur.add(d); }
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.04), mat('#d9d5cc', { emissive: '#ffcf6a', emissiveIntensity: 0.3 })); btn.position.set(-0.45, 1.25, Z1 - 0.13); cur.add(btn);
    sign('מעלית', 0.24, -1.6, 2.72, Z1 - 0.13, Math.PI, { bg: '#f6f0e0', fs: 40 });
    const sd = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.2, 0.08), mat('#7a5a3a')); sd.position.set(0.55, 1.1, Z1 - 0.14); cur.add(sd);
    sign('מדרגות', 0.24, 0.55, 2.45, Z1 - 0.13, Math.PI, { bg: '#f6f0e0', fs: 40 });
    // Barak's balcony above the entrance: where Varda stands with her flashlight
    { const bm = mat('#d8d2c4'); const sl = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 1.5), bm); sl.position.set(5.6, 3.02, Z0 - 0.7); sl.castShadow = sl.receiveShadow = true; cur.add(sl);
      const rl = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.95, 0.08), mat('#b9b2a2')); rl.position.set(5.6, 3.55, Z0 - 1.42); rl.castShadow = true; cur.add(rl);
      for (const sx of [-1, 1]) { const sd = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 1.5), mat('#b9b2a2')); sd.position.set(5.6 + sx * 1.66, 3.55, Z0 - 0.7); cur.add(sd); }
      const bd = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.1, 0.05), mat('#5a4632')); bd.position.set(5.6, 4.15, Z0 + 0.02); cur.add(bd); }
    // the zula: Barak's flat, door on the right wall
    door(X0 + 0.12, 29.6, Math.PI / 2, 'כניסה לזולה', 'zula', '#6b4a2b');
    sign('פוזיילוב', 0.32, X0 + 0.14, 2.6, 29.6, Math.PI / 2, { bg: '#f6f0e0', fs: 48 });
    // the After: end of the lobby, on the left
    door(X1 - 0.12, 31.9, -Math.PI / 2, 'ירידה לאפטר (המקלט)', 'after', '#4b5320');
    sign('מקלט', 0.5, X1 - 0.14, 2.6, 31.9, -Math.PI / 2, { bg: '#e9e4d0', fg: '#222', fs: 56 });
    sign('←  מקלט', 0.32, 2.4, 2.55, Z1 - 0.13, Math.PI, { bg: '#2a7d3b', fg: '#fff', fs: 48 });
    // the building's name over the entrance
    sign('הזולה של ברק', 0.5, 0, 2.72, Z0 - 0.13, Math.PI, { bg: '#1e2b45', fg: '#ffcf3f', fs: 72, emissive: 0.6 });
    sign('סלנט', 0.3, 2.9, 2.2, Z0 - 0.12, Math.PI, { bg: '#1f4f9c', fg: '#fff', fs: 48 });
  }
  // ---- facade dressing for the game's own buildings: framed windows with roller shutters, a glass shopfront, a roof
  // parapet with a solar heater, AC units (so they read as real Petah Tikva buildings, not plain boxes) ----
  const winTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 96; const x = c.getContext('2d');
    x.fillStyle = '#f1ede4'; x.fillRect(0, 0, 64, 96); x.fillStyle = '#3c4c5c'; x.fillRect(7, 7, 50, 82); const g = x.createLinearGradient(0, 7, 64, 89); g.addColorStop(0, 'rgba(200,220,235,0.55)'); g.addColorStop(0.5, 'rgba(60,80,100,0)'); x.fillStyle = g; x.fillRect(7, 7, 50, 82);
    x.fillStyle = '#f1ede4'; x.fillRect(30, 7, 4, 82); x.fillStyle = '#b9b2a2'; x.fillRect(7, 7, 50, 24); for (let k = 0; k < 6; k++) { x.fillStyle = '#a39c8c'; x.fillRect(7, 9 + k * 4, 50, 1); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const shopTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#9aa1a6'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#1e2a33'; x.fillRect(6, 6, 244, 116); const g = x.createLinearGradient(0, 0, 256, 128); g.addColorStop(0, 'rgba(210,230,240,0.45)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(6, 6, 244, 116);
    x.fillStyle = '#9aa1a6'; for (const k of [86, 170]) x.fillRect(k, 6, 4, 116); x.fillStyle = '#c8b27a'; for (let k = 0; k < 7; k++) x.fillRect(16 + k * 10, 70, 8, 12 + (k % 3) * 6);   // shelves of goods
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const winM = new THREE.MeshStandardMaterial({ map: winTex, roughness: 0.4 }), shopM = new THREE.MeshStandardMaterial({ map: shopTex, roughness: 0.15, metalness: 0.3, emissive: '#ffe7b0', emissiveIntensity: 0.0, emissiveMap: shopTex });
  W.nightMats.push({ m: shopM, k: 0.9, base: 0.05 });
  const deco = (x, z, w, d, h, o = {}) => {
    const front = o.front ?? 1;   // +1: the front faces +z, -1: it faces -z
    const floors = Math.max(1, Math.round(h / 3));
    const faces = [[0, front * d / 2, w, front], [0, -front * d / 2, w, -front], [w / 2, 0, d, 'x+'], [-w / 2, 0, d, 'x-']];
    for (const [fx, fz, L, side] of faces) {
      const isFront = side === front;
      const n = side === 'x+' ? [1, 0] : side === 'x-' ? [-1, 0] : [0, side]; const ry = Math.atan2(n[0], n[1]);
      const tx = n[1], tz = -n[0];   // along the wall
      if (isFront && o.shop) { const g = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(L - 1.2, o.shopW || L * 0.7), 2.5), shopM); g.position.set(x + fx + n[0] * 0.03 + tx * (o.shopOff || 0), 1.35, z + fz + n[1] * 0.03 + tz * (o.shopOff || 0)); g.rotation.y = ry; cur.add(g); }
      if (o.blank) continue;
      const cols = Math.max(1, Math.floor((L - 1.5) / 3.1));
      for (let f = (isFront && o.shop) ? 1 : 0; f < floors; f++) for (let c = 0; c < cols; c++) {
        if ((c * 7 + f * 3 + Math.round(x)) % 5 === 4) continue;
        const u = (c - (cols - 1) / 2) * 3.1;
        if (isFront && o.door != null && f === 0 && Math.abs(u - o.door) < 1.5) continue;   /* no window over the door */ const wm = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.6), winM);
        wm.position.set(x + fx + n[0] * 0.03 + tx * u, f * 3 + 1.7, z + fz + n[1] * 0.03 + tz * u); wm.rotation.y = ry; cur.add(wm);
        if ((c + f) % 3 === 0 && !(isFront && o.door != null && f === 0 && Math.abs(u + 1.0 - o.door) < 1.6)) { const ac = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.55, 0.3), mat('#e8e6e0')); ac.position.set(x + fx + n[0] * 0.18 + tx * (u + 1.0), f * 3 + 0.9, z + fz + n[1] * 0.18 + tz * (u + 1.0)); ac.rotation.y = ry; cur.add(ac); }
      }
    }
    // roof: parapet and a solar water heater
    const par = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.5, d + 0.2), plasterM(o.parapet || '#e2dccf')); par.position.set(x, h + 0.25, z); cur.add(par);
    const top = new THREE.Mesh(new THREE.BoxGeometry(w - 0.3, 0.1, d - 0.3), surfaceMat('concrete', { color: '#bdb6a8' })); top.position.set(x, h + 0.45, z); cur.add(top);
    if (!o.noHeater) { const tk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.4, 10).rotateZ(Math.PI / 2), mat('#e8e6df', { metalness: 0.5, roughness: 0.35 })); tk.position.set(x, h + 1.4, z); cur.add(tk);
      const pn = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 1.1), mat('#1f2d4a', { metalness: 0.4, roughness: 0.3 })); pn.position.set(x, h + 1.0, z + 0.9 * front); pn.rotation.x = -0.6 * front; cur.add(pn); }
  };
  // a café table with plastic chairs (instead of plain boxes)
  const tableSet = (x, z, o = {}) => { const g = new THREE.Group(); const topM = mat(o.top || '#f2f0ea', { roughness: 0.5 }), legM = mat('#9a9ea3', { metalness: 0.6, roughness: 0.4 }), chM = mat(o.chair || '#f4f2ec', { roughness: 0.45 });
    const tw = o.w || 0.9, td = o.d || 0.9; const top = new THREE.Mesh(new THREE.BoxGeometry(tw, 0.04, td), topM); top.position.y = 0.74; g.add(top);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6), legM); l.position.set(a * (tw / 2 - 0.06), 0.36, b * (td / 2 - 0.06)); g.add(l); }
    for (const [cx, cz, r] of (o.chairs || [[0, td / 2 + 0.38, Math.PI], [0, -td / 2 - 0.38, 0]])) { const c = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.42), chM); seat.position.y = 0.44; c.add(seat);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.04), chM); back.position.set(0, 0.68, -0.2); back.rotation.x = -0.12; c.add(back);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.44, 0.035), chM); l.position.set(a * 0.19, 0.22, b * 0.18); c.add(l); }
      c.position.set(cx, 0, cz); c.rotation.y = r; g.add(c); }
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); g.position.set(x, 0, z); g.rotation.y = o.ry || 0; cur.add(g); return g; };
  F('pitz');
  // pitzutsia
  solid(9, 3.4, 6, 62, -15, plasterM('#efe7d4')); deco(62, -15, 9, 6, 3.4, { front: 1, shop: true, shopW: 7.2 });
  const awn = new THREE.Mesh(new THREE.BoxGeometry(10, 0.15, 2.4), mat('#d62839')); awn.position.set(62, 3.2, -11.2); awn.rotation.x = 0.18; awn.castShadow = true; cur.add(awn);
  sign('פיצוצייה 24/7', 1.0, 62, 4.1, -11.9, 0, { bg: '#ffd23f', fg: '#c1121f', fs: 70, emissive: 0.8 });
  solid(6, 1.1, 0.8, 62, -11.6, mat('#7a4a2a'), 0, false);
  for (let k = 0; k < 6; k++) { const crate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.35), mat(['#2a7d3b', '#c1121f', '#1f5fbf'][k % 3])); crate.position.set(58 + k * 0.6, 1.3, -11.6); cur.add(crate); }
  // the kiosk front: plastic tables, an ice-cream freezer, a drinks fridge, the newspapers and the lotto sign
  { const colL = (x, z, hw, hd, h) => { const P = [[x - hw, z - hd], [x + hw, z - hd], [x + hw, z + hd], [x - hw, z + hd]].map(([a, b]) => TP(a, b)); const xs = P.map(p => p[0]), zs = P.map(p => p[1]); W.colliders.push({ x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs), tag: 'lm', poly: P.flat(), ...(h ? { h } : {}) }); };
    for (const x of [56.2, 67.8]) { tableSet(x, -9.0, { top: '#f4f2ec', chair: '#f4f2ec', chairs: [[0.8, 0, -Math.PI / 2], [-0.8, 0, Math.PI / 2]] }); colL(x, -9.0, 0.5, 0.5, 0.78);
      const um = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.45, 10, 1, true), mat('#c1121f', { side: THREE.DoubleSide })); um.position.set(x, 2.25, -9.0); cur.add(um); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 6), mat('#ddd')); pole.position.set(x, 1.1, -9.0); cur.add(pole); }
    const fz = new THREE.Group(); fz.position.set(66.6, 0, -11.4); cur.add(fz); { const b = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.85, 0.7), mat('#f4f6f8', { roughness: 0.3 })); b.position.y = 0.43; fz.add(b); const g = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.6), mat('#9fd6ff', { roughness: 0.05, metalness: 0.2, emissive: '#5aa0d0', emissiveIntensity: 0.4 })); g.position.y = 0.87; fz.add(g); }
    sign('גלידות', 0.32, 66.6, 0.55, -11.04, 0, { bg: '#1f5fbf', fg: '#fff', fs: 60 }); colL(66.6, -11.4, 0.68, 0.38, 0.88);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.9, 0.6), mat('#c1121f', { roughness: 0.4 })); fr.position.set(56.7, 0.95, -11.5); cur.add(fr);
    const frg = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 1.5), mat('#e9f6ff', { emissive: '#bfe6ff', emissiveIntensity: 0.9, roughness: 0.05 })); frg.position.set(56.7, 1.0, -11.19); cur.add(frg); W.nightMats.push({ m: frg.material, k: 1.6, base: 0.6 });
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { const bt = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 8), mat(['#c1121f', '#2a7d3b', '#f2a900', '#1f5fbf'][k])); bt.position.set(56.48 + k * 0.15, 0.45 + r * 0.36, -11.25); cur.add(bt); }
    sign('קר', 0.24, 56.7, 2.05, -11.19, 0, { bg: '#fff', fg: '#c1121f', fs: 70 }); colL(56.7, -11.5, 0.44, 0.34);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.35), mat('#6b6f73', { metalness: 0.6, roughness: 0.4 })); rack.position.set(59.6, 0.55, -10.95); cur.add(rack);
    for (let k = 0; k < 3; k++) { const np = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.04), mat(['#f2efe6', '#f7e9d0', '#eef2f6'][k])); np.position.set(59.32 + k * 0.28, 0.95, -10.76); np.rotation.x = -0.25; cur.add(np); }
    sign('ידיעות · מעריב · חדשות', 0.16, 59.6, 1.25, -10.76, 0, { bg: '#111', fg: '#ffd23f', fs: 44 }); colL(59.6, -10.95, 0.48, 0.22);
    sign('לוטו 🎱', 0.42, 65.0, 2.6, -11.95, 0, { bg: '#e30613', fg: '#fff', fs: 64 });
    for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.45), mat('#f4f2ec')); c.position.set(53.7, 0.46 + k * 0.07, -11.2); cur.add(c); }
  }
  W.npcSpots.pitz = TS({ x: 58.4, z: -10.9, ry: 0 });
  F('ortal');
  // Ortal food (kiosk with tables)
  solid(8, 3.2, 6, 155, 18, plasterM('#f4e3c3')); deco(155, 18, 8, 6, 3.2, { front: -1, shop: true, shopW: 6 });
  { const aw = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.12, 2.2), mat('#ff6b9a')); aw.position.set(155, 3.0, 13.9); aw.rotation.x = -0.18; aw.castShadow = true; cur.add(aw); }
  sign('אורטל אוכל', 1.0, 155, 3.7, 14.9, Math.PI, { bg: '#ff6b9a', fg: '#fff', fs: 70, emissive: 0.7 });
  for (let k = 0; k < 3; k++) tableSet(147 + k * 3.2, 10.2, { top: '#ffffff', chair: '#e94f7a' });
  W.npcSpots.ortal = TS({ x: 155, z: 14.5, ry: 0 });
  F('rico');
  // Rico's building stands on pillars; the parking is behind it and under it. At the back: the concrete wall
  // ("the firing line"), the bins, the back door the neighbour comes out of with the rubbish, and a car with its boot open
  { const lot = new THREE.Mesh(new THREE.PlaneGeometry(34, 26), mat('#8d8a84', { roughness: 0.95 })); lot.rotation.x = -Math.PI / 2; lot.position.set(-95, 0.025, -67); lot.receiveShadow = true; cur.add(lot); }
  for (let k = 0; k < 7; k++) for (const lz of [-51, -66]) { const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 5), mat('#f2f0e8')); ln.rotation.x = -Math.PI / 2; ln.position.set(-110 + k * 5, 0.035, lz); cur.add(ln); }
  solid(36, 2.4, 0.5, -95, -80.5, surfaceMat('concrete')); solid(0.5, 2.4, 25, -113.2, -68, surfaceMat('concrete'));
  { const fl = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.25), mat('#ffd23f')); fl.rotation.x = -Math.PI / 2; fl.position.set(-91, 0.04, -77.5); cur.add(fl); }
  sign('חניה לדיירים בלבד', 0.6, -104, 1.9, -80.2, 0, { bg: '#1f5fbf', fg: '#fff', fs: 48 });
  sign('קו היורים', 0.3, -91, 1.5, -80.2, 0, { bg: '#ffd23f', fg: '#111', fs: 48 });
  W.triggers.push({ id: 'peeline', ...(() => { const [x, z] = TP(-91, -75.5); return { x, z }; })(), r: 1.6, label: 'קו היורים (תחרות)', game: 'pee' });
  // the bins and the back door
  for (const [bx2, c] of [[-106, '#2f6a3a'], [-103.4, '#2f6a3a']]) { solid(2.2, 1.4, 1.3, bx2, -78.6, mat(c, { roughness: 0.6 })); const lid = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.1, 1.4), mat('#1f4a28')); lid.position.set(bx2, 1.45, -78.6); cur.add(lid); }
  door(-88, -57.2, Math.PI, 'הדלת האחורית', null, '#4a3a2a'); W.doors.pop();
  W.ricoBack = { door: TS({ x: -88, z: -58.4, ry: Math.PI }), bins: TS({ x: -104.6, z: -76.8, ry: Math.PI }) };
  // the cars parked behind: the Subaru with its boot open (the friends' spot) and two more
  const parkedCar = (x, z, ry, col, open) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; cur.add(g); const cm = mat(col, { roughness: 0.35, metalness: 0.3 });
    const add = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = true; g.add(o); return o; };
    add(new RoundedBoxGeometry(1.75, 0.6, 4.2, 3, 0.18), cm, 0, 0.62, 0); add(new RoundedBoxGeometry(1.5, 0.46, 1.9, 3, 0.1), mat('#2a3440', { roughness: 0.1, metalness: 0.5 }), 0, 1.13, -0.2); add(new RoundedBoxGeometry(1.58, 0.08, 1.75, 2, 0.04), cm, 0, 1.38, -0.2);
    for (const sx of [-0.62, 0.62]) { add(new THREE.BoxGeometry(0.28, 0.12, 0.05), mat('#fff6c8', { emissive: '#fff2b0', emissiveIntensity: 0.3 }), sx, 0.72, 2.1); add(new THREE.BoxGeometry(0.3, 0.12, 0.05), mat('#b3121b'), sx, 0.72, -2.1); }
    for (const [wx, wz] of [[-0.8, 1.3], [0.8, 1.3], [-0.8, -1.3], [0.8, -1.3]]) { const w = add(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16), mat('#111'), wx, 0.34, wz); w.rotation.z = Math.PI / 2; }
    if (open) { const lid = add(new THREE.BoxGeometry(1.6, 0.06, 1.0), cm, 0, 1.45, -2.25); lid.rotation.x = -1.1; add(new THREE.BoxGeometry(1.5, 0.3, 0.9), mat('#2a2622'), 0, 0.82, -1.65); }
    const [ax, az] = TP(x, z); W.colliders.push({ x0: ax - 2.3, z0: az - 2.3, x1: ax + 2.3, z1: az + 2.3, tag: 'lm', h: 1.4 }); return g; };
  parkedCar(-99, -68.5, 0, '#c9c2a8', true); parkedCar(-109, -51, 0, '#7a1f1f'); parkedCar(-84, -51, 0, '#2c4a6e'); parkedCar(-104, -68.5, 0, '#e8e4d8');
  { const glm = new THREE.MeshPhysicalMaterial({ color: '#9fe0c8', roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.55 }); const bg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.34, 12), glm); bg.position.set(-99.3, 1.14, -70.3); cur.add(bg); const bb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 14, 10), glm); bb.position.set(-99.3, 0.98, -70.3); cur.add(bb); }
  W.triggers.push({ id: 'trunk', ...(() => { const [x, z] = TP(-99, -72); return { x, z }; })(), r: 1.4, label: 'להוריד ראש מהבגאז׳' });
  W.ricoTrunk = TS({ x: -99, z: -71.5, ry: 0 });
  F('keydar');
  // Keydar's: his parents' private house at the back, and his own unit in the yard in front of it (built further down, once the roof helpers exist)
  door(95, 133.9, 0, 'להיכנס ליחידה של קידר', 'keydar', '#3c2a1c');
  hedge(75, 118, 115, 120);
  F('tsuf');
  // Club Tsuf
  solid(30, 8, 22, 0, -140, mat('#2a2633')); deco(0, -140, 30, 22, 8, { front: 1, blank: true, noHeater: true, parapet: '#1b1822' });
  for (const yy of [1.2, 7.4]) { const nl = new THREE.Mesh(new THREE.BoxGeometry(30.2, 0.08, 0.08), mat('#ff4fd8', { emissive: '#ff4fd8', emissiveIntensity: 1.5 })); nl.position.set(0, yy, -128.95); cur.add(nl); W.nightMats.push({ m: nl.material, k: 2.5, base: 0.6 }); }
  { const cn = new THREE.Mesh(new THREE.BoxGeometry(6, 0.2, 2.6), mat('#120f1e')); cn.position.set(0, 3.1, -127.6); cn.castShadow = true; cur.add(cn); }
  sign('הצוף', 2.4, 0, 9.2, -128.8, 0, { bg: '#120f1e', fg: '#ff4fd8', glow: '#ff4fd8', fs: 90, emissive: 1.6 });
  door(0, -128.8, 0, 'כניסה להצוף', 'tsuf', '#111');
  for (let k = 0; k < 5; k++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), mat('#c0a060', { metalness: 0.7 })); p.position.set(-6 + k * 3, 0.5, -126); cur.add(p); }
  F('paprika');
  // the fuel station by the Urva stadium (the old municipal stadium) and Paprika ("Ha-Nargila", it had no hookahs) inside it
  { const pad = new THREE.Mesh(new THREE.PlaneGeometry(26, 17), mat('#a9a59c', { roughness: 0.85 })); pad.rotation.x = -Math.PI / 2; pad.position.set(-126, 0.03, -112); pad.receiveShadow = true; cur.add(pad);
    for (const [px, pz] of [[-136, -105.5], [-116, -105.5], [-136, -118.5], [-116, -118.5]]) solid(0.45, 5, 0.45, px, pz, mat('#e9e9e4'), 0, false);
    const can = new THREE.Mesh(new THREE.BoxGeometry(24, 0.8, 16), mat('#f4f4f0')); can.position.set(-126, 5.3, -112); can.castShadow = true; cur.add(can);
    const band = new THREE.Mesh(new THREE.BoxGeometry(24.2, 0.5, 16.2), mat('#c1121f', { emissive: '#c1121f', emissiveIntensity: 0.25 })); band.position.set(-126, 5.0, -112); cur.add(band);
    sign('תחנת דלק האורווה', 0.6, -126, 5.35, -103.88, 0, { bg: '#c1121f', fg: '#fff', fs: 60, emissive: 0.7 });
    for (const [px, pz] of [[-132, -109], [-120, -109], [-132, -115], [-120, -115]]) { solid(1.0, 1.7, 0.7, px, pz, mat('#d9d9d4')); const sc = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), mat('#111', { emissive: '#3aff6a', emissiveIntensity: 0.6 })); sc.position.set(px, 1.35, pz + 0.36); cur.add(sc); const sc2 = sc.clone(); sc2.position.z = pz - 0.36; sc2.rotation.y = Math.PI; cur.add(sc2); const hs = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.03, 6, 12, Math.PI), mat('#222')); hs.position.set(px + 0.55, 1.1, pz); hs.rotation.y = Math.PI / 2; cur.add(hs); }
    // the price pylon
    solid(0.5, 6, 0.5, -141, -102.5, mat('#777'), 0, false); sign('95 · 4.69 ₪', 0.45, -141, 5.4, -102.2, 0, { bg: '#111', fg: '#ffd23f', fs: 56 }); sign('סולר · 3.41 ₪', 0.45, -141, 4.8, -102.2, 0, { bg: '#111', fg: '#ffd23f', fs: 56 }); sign('דלק', 0.6, -141, 6.2, -102.2, 0, { bg: '#c1121f', fg: '#fff', fs: 70 });
  }
  solid(18, 4.2, 12, -104, -117, plasterM('#f2d7b3')); deco(-104, -117, 18, 12, 4.2, { front: 1, shop: true, shopW: 13 });
  { const aw = new THREE.Mesh(new THREE.BoxGeometry(18.4, 0.12, 2.8), mat('#7a1f1f')); aw.position.set(-104, 3.3, -109.6); aw.rotation.x = 0.18; aw.castShadow = true; cur.add(aw); for (let k = 0; k < 4; k++) tableSet(-111 + k * 4.6, -106.4, { top: '#f4f2ec', chair: '#7a1f1f' }); }
  sign('פפריקה', 1.2, -104, 5.0, -110.9, 0, { bg: '#7a1f1f', fg: '#ffd8a8', fs: 72, emissive: 0.8 });
  sign('(הנרגילה) · מאפים · פתות ביצים · 24 שעות', 0.42, -104, 3.85, -110.9, 0, { bg: '#7a1f1f', fg: '#fff', fs: 44, emissive: 0.6 });
  // the menu boards by the counter window
  sign('פתות ביצים 12 ₪ · ג׳חנון 14 ₪ · מלאווח 14 ₪', 0.32, -99, 2.35, -110.92, 0, { bg: '#1b1b1b', fg: '#ffd23f', fs: 40 });
  sign('בורקס 6 ₪ · פיצה בייגל 5 ₪ · סמבוסק 5 ₪', 0.32, -99, 1.95, -110.92, 0, { bg: '#1b1b1b', fg: '#ffd23f', fs: 40 });
  W.triggers.push({ id: 'paprika_menu', ...(() => { const [x, z] = TP(-99, -109.4); return { x, z }; })(), r: 2.0, label: 'לאכול בפפריקה (תפריט)' });
  W.npcSpots.paprika = TS({ x: -95, z: -106, ry: 0 });
  // the Urva stadium behind the station: two long stands and the floodlights, seen over the roofs
  { const sx = -55, sz = 0, sm = plasterM('#c9c3b5');
    for (const side of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(80, 9, 10), sm); st.position.set(sx, 4.5, sz + side * 28); st.castShadow = true; cur.add(st);
      for (let r = 0; r < 6; r++) { const row = new THREE.Mesh(new THREE.BoxGeometry(78, 0.5, 1.4), mat(r % 2 ? '#1f4fd1' : '#ffd23f')); row.position.set(sx, 1.6 + r * 1.3, sz + side * (23.5 + r * 1.4)); cur.add(row); } }
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(76, 44), mat('#3f8a3a', { roughness: 1 })); pitch.rotation.x = -Math.PI / 2; pitch.position.set(sx, 0.04, sz); cur.add(pitch);
    for (const [fx, fz] of [[-38, -32], [38, -32], [-38, 32], [38, 32]]) { const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 30, 8), mat('#8a8f96', { metalness: 0.5 })); tw.position.set(sx + fx, 15, sz + fz); cur.add(tw);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 0.8), mat('#eeeeea', { emissive: '#fff6d8', emissiveIntensity: 1.2 })); lamp.position.set(sx + fx, 30.5, sz + fz); lamp.rotation.y = Math.atan2(-fx, -fz); cur.add(lamp); W.nightMats && W.nightMats.push({ m: lamp.material, k: 2.2, base: 0.4 }); }
    sign('אצטדיון האורווה · הפועל ומכבי פתח תקווה', 1.6, sx, 11, sz - 33.1, Math.PI, { bg: '#1f4fd1', fg: '#fff', fs: 60 });
    sign('אצטדיון האורווה', 2.2, sx, 11, sz + 33.1, 0, { bg: '#1f4fd1', fg: '#ffd23f', fs: 60 }); }
  F('ronen');
  // Ronen has no house in the game: he is just around here with his jeep (the friends know where to find him)
  W.npcSpots.ronen = TS({ x: 92, z: 22.6, ry: 0 });
  F('park');
  // park with the capoeira roda
  const roda = new THREE.Mesh(new THREE.CircleGeometry(7, 32), mat('#d8c39a')); roda.rotation.x = -Math.PI / 2; roda.position.set(-95, 0.04, 50); roda.receiveShadow = true; cur.add(roda);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; solid(2.4, 0.5, 0.6, -95 + Math.cos(a) * 9, 50 + Math.sin(a) * 9, mat('#7a5232'), 0, false).rotation.y = -a + Math.PI / 2; }
  F('itche');
  // Kiryat Alon ("Pagi"): the private house of Ruti's and Itche's mother, with a yard, and Sapo's unit at the back of the yard;
  // two-family houses on each side, like the ones the neighbourhood was built with
  const roofOn = (x, z, w, d, h, col) => { const r = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 * 1.02, 2.2, 4, 1), mat(col, { roughness: 0.7 })); r.rotation.y = Math.PI / 4; r.scale.set(w / Math.hypot(w, d) * 1.414, 1, d / Math.hypot(w, d) * 1.414); r.position.set(x, h + 1.1, z); r.castShadow = true; cur.add(r); };
  const fenceRun = (x0, z0, x1, z1, col = '#d9d1c0') => { const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(z1 - z0, x1 - x0); const f = new THREE.Mesh(new THREE.BoxGeometry(L, 1.1, 0.22), plasterM(col)); f.position.set((x0 + x1) / 2, 0.55, (z0 + z1) / 2); f.rotation.y = -a; f.castShadow = true; cur.add(f);
    const [ax, az] = TP(x0, z0), [bx, bz] = TP(x1, z1); const nx = -(bz - az) / L * 0.15, nz = (bx - ax) / L * 0.15; W.colliders.push({ x0: Math.min(ax, bx) - 0.2, z0: Math.min(az, bz) - 0.2, x1: Math.max(ax, bx) + 0.2, z1: Math.max(az, bz) + 0.2, tag: 'lm', poly: [ax + nx, az + nz, bx + nx, bz + nz, bx - nx, bz - nz, ax - nx, az - nz], h: 1.1 }); };
  const lawn = (x, z, w, d, col = '#6f9a45') => { const g = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(col, { roughness: 1 })); g.rotation.x = -Math.PI / 2; g.position.set(x, 0.045, z); g.receiveShadow = true; g.renderOrder = 1; cur.add(g); };
  // the mother's house
  lawn(-178, 42, 28, 30);
  solid(11, 5.6, 9, -177, 47, plasterM('#f1e6cf')); deco(-177, 47, 11, 9, 5.6, { front: -1, door: 0 }); roofOn(-177, 47, 11.6, 9.6, 5.6, '#b5482e');
  { const dr = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.12), mat('#6b3f22')); dr.position.set(-177, 1.1, 42.45); cur.add(dr); const st = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.2), mat('#b8b1a2')); st.position.set(-177, 0.08, 41.8); cur.add(st); }
  sign('משפחת איצ׳ה ורותי', 0.18, -175.9, 1.6, 42.36, Math.PI, { bg: '#f2efe2', fg: '#6b3f22', fs: 40 });
  // the front fence with a gate, the side fences
  fenceRun(-192, 27, -186, 27); fenceRun(-182.6, 27, -164, 27); fenceRun(-192, 27, -192, 60); fenceRun(-164, 27, -164, 60);
  { const gt = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.12), mat('#2b2b2b', { metalness: 0.6 })); gt.position.set(-184.3, 1.9, 27); cur.add(gt); for (const gx of [-185.9, -182.7]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.9, 0.3), plasterM('#d9d1c0')); p.position.set(gx, 0.95, 27); cur.add(p); } }
  // a path from the gate, the lemon tree, the clothes line
  { const pth = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 15), mat('#c9c0ae', { roughness: 0.9 })); pth.rotation.x = -Math.PI / 2; pth.position.set(-184.3, 0.08, 34.5); cur.add(pth); }
  { const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 2.2, 8), mat('#6b4a2b')); tr.position.set(-169, 1.1, 33); cur.add(tr); const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), mat('#3f7a3a', { flatShading: true })); cr.position.set(-169, 3.0, 33); cr.castShadow = true; cur.add(cr);
    for (let k = 0; k < 9; k++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mat('#f2d23a')); l.position.set(-169 + Math.cos(k * 2.1) * 1.4, 2.6 + Math.sin(k) * 0.6, 33 + Math.sin(k * 2.1) * 1.4); cur.add(l); } solid(0.5, 3, 0.5, -169, 33, mat('#6b4a2b'), 0, false); }
  for (const lx of [-168.5, -165.5]) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6), mat('#999')); pl.position.set(lx, 0.9, 54); cur.add(pl); }
  { const ln = new THREE.Mesh(new THREE.BoxGeometry(3, 0.01, 0.01), mat('#eee')); ln.position.set(-167, 1.75, 54); cur.add(ln); for (let k = 0; k < 4; k++) { const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.6), mat(['#c1121f', '#ffffff', '#2f7d3b', '#1f4fd1'][k], { side: THREE.DoubleSide })); cl.position.set(-168.2 + k * 0.75, 1.42, 54); cur.add(cl); } }
  // Itche's pergola and table, where he peels oranges
  for (const [px, pz] of [[-189, 31.5], [-181, 31.5], [-189, 38.5], [-181, 38.5]]) solid(0.22, 2.6, 0.22, px, pz, mat('#6b4a2b'), 0, false);
  for (const pz of [31.5, 38.5]) { const bm = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.16, 0.16), mat('#6b4a2b')); bm.position.set(-185, 2.6, pz); bm.castShadow = true; cur.add(bm); }
  for (let k = 0; k < 9; k++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 7.6), mat('#7a5a3a')); sl.position.set(-188.8 + k * 0.95, 2.73, 35); sl.castShadow = true; cur.add(sl); }
  tableSet(-185, 35, { w: 1.8, d: 0.9, top: '#e9e4d0', chair: '#3d6b45', chairs: [[-0.45, 0.85, Math.PI], [0.45, 0.85, Math.PI], [-0.45, -0.85, 0], [0.45, -0.85, 0]] });
  W.npcSpots.itche = TS({ x: -185, z: 33.6, ry: 0 });
  // Sapo's unit at the back of the yard: a small one-room house of its own, with its own door
  solid(6, 2.9, 4.6, -186, 55.5, plasterM('#e8dcc4')); deco(-186, 55.5, 6, 4.6, 2.9, { front: -1, door: 0 });
  { const rf = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.18, 5.2), mat('#8a8278')); rf.position.set(-186, 3.0, 55.5); rf.castShadow = true; cur.add(rf); const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.4, 12), mat('#ddd', { metalness: 0.4 })); tank.rotation.z = Math.PI / 2; tank.position.set(-186.5, 3.5, 56.2); cur.add(tank); }
  sign('היחידה של סאפו', 0.22, -186, 2.55, 53.13, Math.PI, { bg: '#2f7d3b', fg: '#fff', fs: 44 });
  { const pth = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 8), mat('#c9c0ae', { roughness: 0.9 })); pth.rotation.x = -Math.PI / 2; pth.rotation.z = 0.5; pth.position.set(-185.6, 0.08, 47); cur.add(pth); }
  door(-186, 53.18, Math.PI, 'להיכנס ליחידה של סאפו', 'home_h_sapo', '#2f5a35');
  { const o = TS({ x: -186, z: 51.6, ry: Math.PI }); W.homeOut = W.homeOut || {}; W.homeOut.h_sapo = { x: o.x, z: o.z, ry: o.ry }; }
  F('keydar');
  // Keydar's yard: a lawn, the path from the street, his parents' house with a tiled roof at the back, and in front of it
  // the unit that is all his (flat roof, a water heater, its own door and sign)
  lawn(95, 131, 44, 28, '#6f9a45');
  { const pth = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 13), mat('#c9c0ae', { roughness: 0.9 })); pth.rotation.x = -Math.PI / 2; pth.position.set(95, 0.08, 126.8); cur.add(pth); }
  solid(13, 5.6, 7.5, 95, 144.5, plasterM('#f1ece2')); deco(95, 144.5, 13, 7.5, 5.6, { front: -1, door: 0, noHeater: true }); roofOn(95, 144.5, 13.6, 8.1, 5.6, '#b5452f');
  { const dr = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.12), mat('#5a3d24')); dr.position.set(101, 1.1, 140.7); cur.add(dr); }
  sign('משפחת קידר', 0.18, 99.7, 1.7, 140.7, Math.PI, { bg: '#f2efe2', fg: '#5a3d24', fs: 40 });
  solid(7, 2.9, 4.6, 95, 136.2, plasterM('#e9dfcc')); deco(95, 136.2, 7, 4.6, 2.9, { front: -1, door: 0 });
  { const rf = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.18, 5.2), mat('#8a8278')); rf.position.set(95, 3.0, 136.2); rf.castShadow = true; cur.add(rf);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.4, 12), mat('#ddd', { metalness: 0.4 })); tank.rotation.z = Math.PI / 2; tank.position.set(97, 3.5, 137); cur.add(tank); }
  sign('היחידה של קידר', 0.24, 95, 2.55, 133.86, Math.PI, { bg: '#7a1f1f', fg: '#ffd23f', fs: 44 });
  sign('סעיף 1: נכנסים בלי נעליים', 0.12, 96.6, 1.55, 133.86, Math.PI, { bg: '#fff', fg: '#111', fs: 36 });
  F('itche');
  // the neighbours: two-family houses with tiled roofs and low fences
  for (const [nx, c1, c2] of [[-210, '#efe0c0', '#e4d4c8'], [-150, '#e8e4d0', '#f0dcc0']]) {
    solid(8, 5.2, 9, nx - 4, 44, plasterM(c1)); deco(nx - 4, 44, 8, 9, 5.2, { front: -1, door: 0 }); solid(8, 5.2, 9, nx + 4, 44, plasterM(c2)); deco(nx + 4, 44, 8, 9, 5.2, { front: -1, door: 0 });
    roofOn(nx, 44, 16.6, 9.6, 5.2, '#a8452c'); lawn(nx, 34, 16, 12, '#7aa04c');
    for (const dx of [-4, 4]) { const dr = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.12), mat('#5a3d24')); dr.position.set(nx + dx, 1.05, 39.45); cur.add(dr); }
    fenceRun(nx - 8, 27, nx - 1, 27, '#ece6d6'); fenceRun(nx + 1, 27, nx + 8, 27, '#ece6d6');
  }
  { // the neighbourhood sign: readable from both sides, hung between its two posts
    const [bx, bz] = TP(-200, 24.8), ry = -ANCHORS.itche.a; const g = new THREE.Group(); g.position.set(bx, 0, bz); g.rotation.y = ry; scene.add(g);
    const s2 = signMesh('קריית אלון (פג׳ה)', 0.8, { bg: '#0b6b3a', fg: '#fff', fs: 60, border: '#ffffff' }); s2.position.y = 2.3; g.add(s2);
    const back = s2.clone(); back.rotation.y = Math.PI; back.position.z = -0.03; g.add(back);
    const hw = s2.geometry.parameters.width / 2 + 0.08;
    for (const sx of [-hw, hw]) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.75, 0.1), mat('#777')); pl.position.set(sx, 1.37, -0.015); g.add(pl); } }
  cur = scene; curK = null;

  // ---------- signs: neighbourhoods at the edges, the friends' homes ----------
  const poleM = mat('#777');
  const solidW = (w, h, d, x, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, h / 2, z); o.castShadow = true; scene.add(o); return o; };
  for (const hd of HOODS) {
    // a board readable from both sides (a thin plate with the text on each face), its two posts outside the board's ends
    const g = new THREE.Group(); g.position.set(hd.x, 0, hd.z); g.rotation.y = hd.rot; scene.add(g);
    const s = signMesh(hd.name, 0.9, { bg: '#0b6b3a', fg: '#fff', fs: 60, border: '#ffffff' }); s.position.set(0, 2.3, 0.03); g.add(s);
    const bk = hd.name.includes('←') ? signMesh(hd.name.replace('←', '→'), 0.9, { bg: '#0b6b3a', fg: '#fff', fs: 60, border: '#ffffff' }) : s.clone(); bk.rotation.y = Math.PI; bk.position.set(0, 2.3, -0.03); g.add(bk);   // seen from behind, the arrow points the other way
    const w = s.geometry.parameters.width; const plate = new THREE.Mesh(new THREE.BoxGeometry(w, 0.9, 0.05), mat('#0b5a31')); plate.position.y = 2.3; plate.castShadow = true; g.add(plate);
    for (const sx of [-(w / 2 + 0.06), w / 2 + 0.06]) { const pl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.75, 0.1), poleM); pl.position.set(sx, 1.375, 0); pl.castShadow = true; g.add(pl); }
  }
  for (const [hk, pl] of Object.entries(PLACES)) if (pl.home) {
    const nm = pl.name.split(' – ')[0];
    // the building entrance sits right on the building's wall (found by walking back from the sign until we hit the
    // building), with a paved path from the sidewalk, so the porch never stands on its own in the yard
    { const fx = Math.sin(pl.face), fz = Math.cos(pl.face); const ENT = HOME_ENT[hk]; const dW = ENT ? ENT.d : 2.6; const px = pl.x - fx * dW, pz = pl.z - fz * dW;
      const g = new THREE.Group(); g.position.set(px, 0, pz); g.rotation.y = pl.face; scene.add(g);
      const pm = mat('#d9d1c0'); const box = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
      const lobby = ENT && ENT.pil;
      if (lobby) {   // a closed lobby between the pillars: plaster walls, glass beside the door, the mailboxes seen through it
        box(3.4, 3.0, 3.2, 0, 1.5, -1.6, mat('#e4ddcf')); box(1.1, 2.15, 0.08, 0, 1.08, 0.03, mat('#5a3d24')); box(0.06, 0.06, 0.12, 0.38, 1.05, 0.09, mat('#d6b35a'));
        for (const sx of [-1.1, 1.1]) { const gl = box(0.8, 2.2, 0.05, sx, 1.15, 0.02, new THREE.MeshStandardMaterial({ color: '#9fc3d6', roughness: 0.1, metalness: 0.3, emissive: '#ffe6b0', emissiveIntensity: 0.15 })); gl.castShadow = false; }
        for (let k = 0; k < 6; k++) box(0.22, 0.16, 0.02, -1.25 + (k % 3) * 0.25, 1.2 + Math.floor(k / 3) * 0.2, 0.05, mat('#8a8f96', { metalness: 0.5 }));
        box(2.0, 0.12, 0.8, 0, 0.06, 0.45, mat('#a8a193'));
      } else {
        box(2.4, 3.0, 0.6, 0, 1.5, 0.05, pm); box(2.8, 0.14, 1.4, 0, 2.96, 0.55, mat('#bfb6a3')); box(1.1, 2.15, 0.06, 0, 1.08, 0.38, mat('#5a3d24'));
        box(0.06, 0.06, 0.12, 0.38, 1.05, 0.44, mat('#d6b35a')); box(2.0, 0.12, 0.8, 0, 0.06, 0.8, mat('#a8a193'));
        for (const sx of [-1.25, 1.25]) box(0.16, 3.0, 0.16, sx, 1.5, 1.15, pm);
      }
      // a sign over the door in the friend's own colour and with his thing, instead of a pole on the sidewalk
      { const HS = { cogumelo: '🤸', atias: '🥣', rico: '💿', idan: '📊', shimesh: '🎥', shlompi: '✨', gili: '🧮', sagy: '🪖', pesach: '🏋️', omer: '🕺' }; const who = HOME_OWNER_OF[hk];
        const col = (CAST_COL[who] || '#2a4f8a'); const s2 = signMesh((HS[who] || '') + ' הבית של ' + nm, 0.5, { bg: '#1b1530', fg: col, fs: 52, border: col, emissive: 0.5 }); if (lobby) s2.position.set(0, 2.42, 0.07); else s2.position.set(0, 3.42, 0.38); if (lobby) s2.scale.setScalar(0.72); g.add(s2); }
      if (dW > 1.6) { const p0 = lobby ? 0.85 : 1.2; const path = new THREE.Mesh(new THREE.PlaneGeometry(1.4, dW - p0), mat('#b9b2a4', { roughness: 0.9 })); path.rotation.x = -Math.PI / 2; path.position.set(0, 0.035, p0 + (dW - p0) / 2); path.receiveShadow = true; g.add(path); }
      const c = Math.cos(pl.face), sn = Math.sin(pl.face);
      W.colliders.push({ x0: px - 3.6, z0: pz - 3.6, x1: px + 3.6, z1: pz + 3.6, tag: 'bld', poly: (lobby ? [[-1.7, -3.2], [1.7, -3.2], [1.7, 0.06], [-1.7, 0.06]] : [[-1.2, -0.25], [1.2, -0.25], [1.2, 0.35], [-1.2, 0.35]]).map(([a, b]) => [px + a * c + b * fx, pz - a * sn + b * fz]).flat() });
      W.doors.push({ x: px + fx * 1.2, z: pz + fz * 1.2, r: 2.0, label: 'להיכנס לבית של ' + nm, to: 'home_' + hk });
      W.homeOut = W.homeOut || {}; W.homeOut[hk] = { x: px + fx * 1.9, z: pz + fz * 1.9, ry: pl.face }; }
    // (the name sign hangs over the entrance itself: see homeSign above)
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
    const L = opt.noLight ? new THREE.Object3D() : new THREE.PointLight(opt.light || '#ffe3b0', opt.li || 14, Math.max(w, d) * 1.5, 1.6); L.position.set(cx, h - 0.4, cz); scene.add(L);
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
  { const q = R(5.6, 24.4); W.npcSpots.varda_balcony = { x: q.x, z: q.z, y: 3.1, ry: remapYaw(5.6, 24.4, Math.PI) }; }
  // ---- the friends' homes: a small flat each (one shared light that main.js moves into the flat you are in) ----
  W.homeLight = new THREE.PointLight('#ffe6bf', 0, 12, 1.4); scene.add(W.homeLight);
  const HOME_OF = { h_cogu: 'cogumelo', h_atias: 'atias', h_rico: 'rico', h_idan: 'idan', h_shimesh: 'shimesh', h_shlompi: 'shlompi', h_gili: 'gili', h_sagy: 'sagy', h_pesach: 'pesach', h_omer: 'omer', h_sapo: 'sapo' };
  const texLoader = new THREE.TextureLoader();
  Object.entries(HOME_OF).forEach(([k, who], i) => {
    const pl = PLACES[k]; if (!pl) return;
    const hx = 1400 + i * 14, hz = 0, w = 9, d = 7;
    const TH = HOME_THEME[who] || {}; const fl = TH.floor || 'terrazzo';
    room(hx, hz, w, d, 2.7, TH.wall || '#e9e1cf', '#9a7a58', 'home_' + k, 'out_home_' + k, { noLight: true, floorMat: fl === 'terrazzo' ? terrazzoMat() : floorMat(fl), floorSize: fl === 'terrazzo' ? 1.32 : 2 });
    W.interiors['home_' + k].lightCol = TH.light;
    furnishHome(scene, W, hx, hz, w, d, who, pl.name.split(' – ')[0], solid, sign, texLoader);
    (W.homeRects = W.homeRects || []).push({ k, who, hx, hz, w, d });
  });
  // ---- the shelter: "the After" ----
  const ax = 1100, az = 0;
  room(ax, az, 9, 7, 2.4, '#9c9a92', '#6f6d66', 'after', 'out_after', { li: 10, light: '#ffd9a0', door: '#4b5320', ceil: '#8d8b84' });
  furnishAfter(scene, W, ax, az);
  W.npcSpots.after_cogumelo = { x: ax - 1.5, z: az - 2.75, ry: 0, sit: true };
  // ---- Keydar's living room (backgammon) ----
  const kx = 1200, kz = 0;
  room(kx, kz, 10, 8, 2.8, '#efe8dc', '#b79f7c', 'keydar', 'out_keydar', { li: 16 });
  furnishKeydar(scene, W, kx, kz);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.6), mat('#a0522d')); board.position.set(kx, 0.745, kz - 1); scene.add(board);
  W.triggers.push({ id: 'backgammon', x: kx, z: kz + 0.2, r: 1.5, label: 'שש־בש עם קידר' });
  W.npcSpots.keydar_home = { x: kx, z: kz - 2.0, ry: 0 };
  // ---- club Tsuf ----
  const tx = 1300, tz = 0;
  room(tx, tz, 16, 14, 4, '#15121f', '#211b2e', 'tsuf', 'out_tsuf', { li: 6, light: '#ff4fd8', door: '#111', ceil: '#0d0b14' });
  W.discoLights = [];
  for (let k = 0; k < 3; k++) { const L = new THREE.PointLight(['#ff2fd0', '#2fd6ff', '#7dff2f'][k], 18, 14, 1.4); L.position.set(tx - 4 + k * 4, 3.4, tz - 2); scene.add(L); W.discoLights.push(L); }
  { const dj = new THREE.Mesh(new THREE.BoxGeometry(5, 1.1, 1.4), mat('#2b2b33')); dj.position.set(tx, 0.8, tz - 5.8); scene.add(dj); W.colliders.push({ x0: tx - 2.5, z0: tz - 6.5, x1: tx + 2.5, z1: tz - 5.1, tag: 'lm' }); }
  furnishTsuf(scene, W, tx, tz);
  sign('DJ', 0.6, tx, 1.8, tz - 5.08, 0, { bg: '#000', fg: '#2fd6ff', fs: 60, emissive: 1.5 });
  W.triggers.push({ id: 'dance', x: tx, z: tz - 1, r: 3, label: 'רחבת ריקודים' });
}

// ---------- the other places get their own character: the shelter party room, Keydar's villa living room, the club ----------
// furniture you can use: sit on a sofa, lie on a bed, watch a TV, open a fridge
export function seatTrig(W, x, z, ry, label = 'לשבת על הספה', id = 'sit') { const fx = Math.sin(ry), fz = Math.cos(ry); W.triggers.push({ id, x: x + fx * 0.75, z: z + fz * 0.75, r: 0.95, label, seat: { x: x + fx * 0.12, z: z + fz * 0.12, ry } }); }
function kit(scene, W) {
  const add = (g, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; scene.add(o); return o; };
  const RB = (a, b, c, r = 0.05) => new RoundedBoxGeometry(a, b, c, 3, r);
  const col = (x0, z0, x1, z1) => W.colliders.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), tag: 'lm' });
  const colAt = (x, z, hw, hd) => col(x - hw, z - hd, x + hw, z + hd);
  const M = (c, r = 0.6, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o });
  const E = (c, k = 1.2) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.4 });
  // a painted/sprayed text on a wall (canvas texture, transparent)
  const paint = (txt, x, y, z, ry, o = {}) => { const c = document.createElement('canvas'); c.width = 512; c.height = 160; const q = c.getContext('2d'); q.font = `${o.w || 900} ${o.fs || 96}px ${o.font || 'Secular, Rubik, Arial'}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.direction = 'rtl';
    q.lineJoin = 'round'; if (o.stroke) { q.strokeStyle = o.stroke; q.lineWidth = 14; q.strokeText(txt, 256, 84); } q.fillStyle = o.col || '#ff4fd8'; q.fillText(txt, 256, 80); if (o.drip) for (let i = 0; i < 9; i++) { q.fillRect(60 + Math.random() * 390, 110, 3, 10 + Math.random() * 40); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(o.s || 2, (o.s || 2) * 160 / 512), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, emissive: o.glow ? '#ffffff' : '#000', emissiveMap: o.glow ? t : null, emissiveIntensity: o.glow || 0 }));
    m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m; };
  const crate = (x, y, z, c = '#2a7d3b', ry = 0) => { add(RB(0.42, 0.3, 0.32, 0.02), M(c, 0.5), x, y + 0.15, z, ry); for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), M('#3a1a0e', 0.1), x - 0.13 + (i % 3) * 0.13, y + 0.36, z - 0.06 + Math.floor(i / 3) * 0.12); };
  const speaker = (x, z, h = 1.1, ry = 0) => { add(RB(0.55, h, 0.45, 0.02), M('#151517', 0.7), x, h / 2, z, ry); for (const [yy, r] of [[h * 0.7, 0.17], [h * 0.3, 0.1]]) { const s = add(new THREE.CylinderGeometry(r, r, 0.04, 24), M('#2c2c30', 0.3, { metalness: 0.4 }), x + Math.sin(ry) * 0.23, yy, z + Math.cos(ry) * 0.23, ry); s.rotation.x = Math.PI / 2; s.rotation.z = 0; } colAt(x, z, 0.3, 0.26); };
  return { add, RB, col, colAt, M, E, paint, crate, speaker };
}
function furnishAfter(scene, W, ax, az) {
  const { add, RB, col, colAt, M, E, paint, crate, speaker } = kit(scene, W);
  const w = 9, d = 7, back = az - d / 2, L = ax - w / 2, Rx = ax + w / 2, front = az + d / 2;
  // the shelter itself: pipes under the ceiling, the heavy blast door frame, stencils, the emergency water tanks
  for (const k of [0, 1]) { const p = add(new THREE.CylinderGeometry(0.06, 0.06, w, 10), M(k ? '#8b2b1f' : '#6a6f73', 0.4, { metalness: 0.5 }), ax, 2.2 - k * 0.12, back + 0.25 + k * 0.18); p.rotation.z = Math.PI / 2; }
  { const fm = M('#4b5320', 0.5, { metalness: 0.3 }); for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.28, 2.35, 0.3), fm, ax + s * 0.8, 1.17, front - 0.12); add(new THREE.BoxGeometry(1.9, 0.22, 0.3), fm, ax, 2.27, front - 0.12); add(new THREE.TorusGeometry(0.2, 0.035, 8, 20), M('#2b2f20', 0.4, { metalness: 0.6 }), ax + 0.42, 1.15, front - 0.13); }
  paint('מקלט', ax - 2.4, 1.85, front - 0.03, Math.PI, { col: '#1b1b1b', font: 'Rubik', fs: 110, s: 1.3 });
  for (const k of [0, 1]) { add(new THREE.CylinderGeometry(0.28, 0.28, 1.0, 16), M('#3d6b9c', 0.5), Rx - 0.45, 0.5, front - 0.5 - k * 0.65); } colAt(Rx - 0.45, front - 0.83, 0.32, 0.66);
  // graffiti all over: the party room the friends made
  paint('האפטר', ax + 1.6, 1.55, back + 0.03, 0, { col: '#39ff14', stroke: '#0b0b0b', fs: 120, s: 2.4, drip: true, glow: 0.6 });
  paint('ZULA 2000', L + 0.03, 1.6, az - 0.6, Math.PI / 2, { col: '#ff4fd8', stroke: '#111', font: 'Arial Black, Arial', fs: 86, s: 2.2, glow: 0.5 });
  paint('ג׳ייק', Rx - 0.03, 1.7, az - 1.6, -Math.PI / 2, { col: '#ffd23f', stroke: '#111', fs: 120, s: 1.4, drip: true, glow: 0.5 });
  paint('ורדה לא יודעת', Rx - 0.03, 1.1, az + 0.6, -Math.PI / 2, { col: '#ffffff', fs: 70, s: 1.6 });
  // the old army sofa, a mattress, the bunk bed
  const sm = new THREE.MeshStandardMaterial({ map: fabricTex('#3f4f6b', 'cord'), roughness: 0.95 });
  add(RB(2.6, 0.42, 0.9, 0.08), sm, ax - 1.5, 0.3, back + 0.6); add(RB(2.6, 0.6, 0.22, 0.08), sm, ax - 1.5, 0.75, back + 0.25); for (const s of [-1, 1]) add(RB(0.22, 0.55, 0.9, 0.08), sm, ax - 1.5 + s * 1.3, 0.48, back + 0.6); colAt(ax - 1.5, back + 0.55, 1.45, 0.5);
  add(RB(1.9, 0.18, 1.3, 0.07), M('#d9cfb4', 0.95), ax - 1.4, 0.09, az + 1.2); add(RB(1.2, 0.05, 1.32, 0.03), new THREE.MeshStandardMaterial({ map: fabricTex('#7a1f2a', 'stripes'), roughness: 1 }), ax - 1.1, 0.2, az + 1.2);
  const metal = M('#5e646a', 0.45, { metalness: 0.6 });
  for (const [a, b] of [[0, 0], [0.9, 0], [0, 1.95], [0.9, 1.95]]) add(new THREE.BoxGeometry(0.05, 1.9, 0.05), metal, L + 0.12 + a, 0.95, az - 1.2 + b - 0.97);
  for (const y of [0.35, 1.35]) { add(new THREE.BoxGeometry(0.95, 0.05, 2.0), metal, L + 0.57, y, az - 1.2); add(RB(0.85, 0.12, 1.9, 0.04), M('#e8e1cc', 0.95), L + 0.57, y + 0.09, az - 1.2); add(RB(0.86, 0.05, 1.4, 0.02), M(y < 1 ? '#3b5d2e' : '#6b2b5a', 1), L + 0.57, y + 0.17, az - 1.0); }
  colAt(L + 0.57, az - 1.2, 0.5, 1.0);
  // the party corner: a folding table with cards and sunflower seeds, crates, a boombox and two big speakers
  add(RB(1.2, 0.04, 0.75, 0.01), M('#d8d2bf', 0.6), ax + 0.6, 0.72, az - 0.1); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(new THREE.CylinderGeometry(0.015, 0.015, 0.72, 6), metal, ax + 0.6 + a * 0.55, 0.36, az - 0.1 + b * 0.32); colAt(ax + 0.6, az - 0.1, 0.62, 0.4);
  for (let i = 0; i < 8; i++) { const c = add(new THREE.BoxGeometry(0.06, 0.004, 0.09), M(i % 2 ? '#fff' : '#e8e0d0'), ax + 0.3 + Math.random() * 0.6, 0.745, az - 0.3 + Math.random() * 0.4); c.rotation.y = Math.random() * 3; }
  add(new THREE.CylinderGeometry(0.13, 0.08, 0.06, 16), M('#c9b98a'), ax + 0.95, 0.77, az + 0.05);
  for (const ch of [[ax + 0.6, az + 0.55, Math.PI], [ax + 0.6, az - 0.75, 0], [ax - 0.15, az - 0.1, Math.PI / 2]]) { add(RB(0.42, 0.04, 0.42, 0.01), M('#2d5fa0', 0.5), ch[0], 0.45, ch[1]); add(RB(0.42, 0.42, 0.03, 0.01), M('#2d5fa0', 0.5), ch[0] - Math.sin(ch[2]) * 0.2, 0.68, ch[1] - Math.cos(ch[2]) * 0.2, ch[2]); }
  crate(Rx - 0.5, 0, back + 0.4, '#c1121f'); crate(Rx - 0.5, 0.3, back + 0.4, '#2a7d3b'); crate(Rx - 1.0, 0, back + 0.4, '#1f5fbf'); colAt(Rx - 0.75, back + 0.4, 0.5, 0.25);
  add(RB(0.6, 0.32, 0.2, 0.04), M('#2a2a2c', 0.4), Rx - 0.75, 0.76, back + 0.4); for (const s of [-1, 1]) { const sp = add(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 20), M('#555', 0.3), Rx - 0.75 + s * 0.19, 0.76, back + 0.51); sp.rotation.x = Math.PI / 2; }
  speaker(ax + 3.2, back + 0.35, 1.0); speaker(ax - 0.1, back + 0.35, 1.0);
  add(new THREE.BoxGeometry(0.4, 0.4, 0.03), M('#1a1a1a'), L + 0.03, 1.5, az + 1.8, Math.PI / 2); { const db = add(new THREE.CircleGeometry(0.2, 24), M('#d8c79a'), L + 0.05, 1.5, az + 1.8, Math.PI / 2); for (let r = 0; r < 3; r++) add(new THREE.RingGeometry(0.05 + r * 0.05, 0.07 + r * 0.05, 24), M(r % 2 ? '#c1121f' : '#1b1b1b'), L + 0.055, 1.5, az + 1.8, Math.PI / 2); }
  // light: a buzzing fluorescent tube and coloured party bulbs on a string
  add(new THREE.BoxGeometry(1.3, 0.05, 0.1), E('#f4fbff', 1.6), ax, 2.33, az); const lights = [];
  for (let i = 0; i < 14; i++) { const t = i / 13; const x = L + 0.4 + t * (w - 0.8), z = back + 0.6 + Math.sin(t * Math.PI) * 1.8; const b = add(new THREE.SphereGeometry(0.045, 8, 6), E(['#ff3b3b', '#ffd23f', '#39ff14', '#2fd6ff', '#ff4fd8'][i % 5], 2), x, 2.2 - Math.sin(t * Math.PI * 3) * 0.06, z); b.castShadow = false; lights.push(b); }
  const party = new THREE.PointLight('#ff6fd8', 4, 7, 1.6); party.position.set(ax + 1.5, 1.9, back + 1); scene.add(party); W.afterParty = { light: party, bulbs: lights };
}
function furnishKeydar(scene, W, kx, kz) {
  const { add, RB, col, colAt, M, E, paint } = kit(scene, W);
  const w = 10, d = 8, back = kz - d / 2, L = kx - w / 2, Rx = kx + w / 2, front = kz + d / 2;
  // a villa living room in Vatikim: big brown leather corner sofa, a glass table with the backgammon board, a wall unit, a Persian rug
  const lea = M('#5a3420', 0.42, { metalness: 0.05 }); const sofa = (x, z, len, ry) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); const p = (geo, px, py, pz) => { const o = new THREE.Mesh(geo, lea); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); };
    p(RB(len, 0.42, 0.95, 0.1), 0, 0.28, 0); p(RB(len, 0.62, 0.25, 0.1), 0, 0.72, -0.37); for (let k = 0; k < Math.round(len / 0.9); k++) p(RB(0.86, 0.14, 0.82, 0.07), -len / 2 + 0.45 + k * 0.9, 0.55, 0.04); };
  sofa(kx - 0.6, back + 0.75, 3.6, 0); colAt(kx - 0.6, back + 0.7, 1.85, 0.55); seatTrig(W, kx - 1.2, back + 0.75, 0); sofa(L + 0.75, kz - 0.9, 2.6, Math.PI / 2); seatTrig(W, L + 0.75, kz - 0.9, Math.PI / 2); colAt(L + 0.7, kz - 0.9, 0.55, 1.35);
  { const r = add(new THREE.PlaneGeometry(4.2, 3.0), new THREE.MeshStandardMaterial({ map: fabricTex('#7a1f1f', 'rug'), roughness: 1 }), kx - 0.5, 0.03, kz - 1.0); r.rotation.x = -Math.PI / 2; r.castShadow = false; }
  // the coffee table (glass on brass legs) under the existing backgammon board
  const glass = new THREE.MeshPhysicalMaterial({ color: '#cfe6e6', roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.55, thickness: 0.02 });
  add(new THREE.BoxGeometry(1.7, 0.03, 1.05), glass, kx, 0.7, kz - 1); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 8), M('#c9a24a', 0.3, { metalness: 0.9 }), kx + a * 0.78, 0.35, kz - 1 + b * 0.45);
  colAt(kx, kz - 1, 0.88, 0.55);
  add(new THREE.CylinderGeometry(0.12, 0.08, 0.06, 16), M('#f2efe6', 0.3), kx - 0.55, 0.75, kz - 1.2);   // a bowl of seeds
  // the narghile next to the sofa
  { const nx = kx + 1.3, nz = back + 0.9; add(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#2a6f5a', roughness: 0.1, transmission: 0.4, transparent: true, opacity: 0.8 }), nx, 0.17, nz); add(new THREE.CylinderGeometry(0.025, 0.035, 0.55, 8), M('#c9a24a', 0.3, { metalness: 0.9 }), nx, 0.58, nz); add(new THREE.CylinderGeometry(0.07, 0.04, 0.07, 12), M('#6b3a1e'), nx, 0.89, nz); colAt(nx, nz, 0.18, 0.18); }
  // the wall unit: TV, VHS, trophies and the family photos, a framed "section 3"
  const wu = M('#3d2616', 0.5); add(RB(3.2, 0.55, 0.45, 0.02), wu, Rx - 1.8, 0.28, kz + 0.2, -Math.PI / 2); add(RB(3.2, 0.06, 0.38, 0.01), wu, Rx - 1.8 + 0.04, 1.7, kz + 0.2, -Math.PI / 2);
  for (const zz of [-1.55, 1.55]) add(new THREE.BoxGeometry(0.42, 1.2, 0.06), wu, Rx - 0.22, 1.15, kz + 0.2 + zz);
  colAt(Rx - 0.25, kz + 0.2, 0.28, 1.62);
  add(RB(0.6, 0.62, 0.8, 0.06), M('#232325', 0.45), Rx - 0.45, 0.86, kz + 0.2); const scr = add(new THREE.PlaneGeometry(0.62, 0.48), M('#203040', 0.2, { emissive: '#6a90c0', emissiveIntensity: 0.8 }), Rx - 0.76, 0.88, kz + 0.2, -Math.PI / 2); W.keydarTv = scr; W.triggers.push({ id: 'tv', x: Rx - 2.0, z: kz + 0.2, r: 1.0, label: 'לראות טלוויזיה', screen: scr, face: Math.PI / 2 });
  add(RB(0.36, 0.08, 0.3, 0.01), M('#151515', 0.4), Rx - 0.45, 0.6, kz + 0.75);
  for (let k = 0; k < 4; k++) { const tz = kz - 1.0 + k * 0.22; add(new THREE.CylinderGeometry(0.04, 0.06, 0.04, 10), M('#c9a24a', 0.25, { metalness: 0.9 }), Rx - 0.25, 1.75, tz); add(new THREE.CylinderGeometry(0.05, 0.02, 0.12, 10), M('#e0b84a', 0.25, { metalness: 0.9 }), Rx - 0.25, 1.85, tz); }
  for (let k = 0; k < 3; k++) { add(new THREE.BoxGeometry(0.04, 0.3, 0.24), M('#c9a24a', 0.3, { metalness: 0.8 }), Rx - 0.25, 1.88, kz + 0.7 + k * 0.3); add(new THREE.PlaneGeometry(0.2, 0.26), M(['#b48a6a', '#8aa2c0', '#c0a080'][k], 0.7), Rx - 0.27, 1.88, kz + 0.7 + k * 0.3, -Math.PI / 2); }
  paint('סעיף 3', kx - 0.6, 1.95, back + 0.03, 0, { col: '#1d2a5a', font: 'Rubik', w: 900, fs: 80, s: 0.9 }); add(new THREE.BoxGeometry(1.0, 0.42, 0.02), M('#c9a24a', 0.3, { metalness: 0.8 }), kx - 0.6, 1.95, back + 0.015); add(new THREE.PlaneGeometry(0.92, 0.34), M('#f4efe2', 0.8), kx - 0.6, 1.95, back + 0.027);
  paint('סעיף 3', kx - 0.6, 1.97, back + 0.035, 0, { col: '#1d2a5a', font: 'Rubik', w: 900, fs: 80, s: 0.8 });
  // his gym corner: a bench, a barbell on a rack, dumbbells and a mirror
  const iron = M('#2a2c30', 0.35, { metalness: 0.7 });
  add(RB(0.35, 0.08, 1.2, 0.03), M('#a01818', 0.6), Rx - 1.5, 0.45, back + 1.3); add(new THREE.BoxGeometry(0.06, 0.42, 0.06), iron, Rx - 1.5, 0.21, back + 0.9); add(new THREE.BoxGeometry(0.06, 0.42, 0.06), iron, Rx - 1.5, 0.21, back + 1.75);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.05, 1.2, 0.05), iron, Rx - 1.5 + s * 0.55, 0.6, back + 0.55);
  { const bar = add(new THREE.CylinderGeometry(0.02, 0.02, 1.8, 8), M('#b8bcc0', 0.2, { metalness: 0.95 }), Rx - 1.5, 1.15, back + 0.55); bar.rotation.z = Math.PI / 2; for (const s of [-1, 1]) for (const k of [0, 1]) { const p = add(new THREE.CylinderGeometry(0.2 - k * 0.04, 0.2 - k * 0.04, 0.05, 20), iron, Rx - 1.5 + s * (0.68 + k * 0.06), 1.15, back + 0.55); p.rotation.z = Math.PI / 2; } }
  colAt(Rx - 1.5, back + 1.0, 0.7, 0.85);
  for (let k = 0; k < 4; k++) { const db = add(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6), iron, Rx - 0.6, 0.08, back + 1.9 + k * 0.25); db.rotation.z = Math.PI / 2; for (const s of [-1, 1]) { const p = add(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10), iron, Rx - 0.6 + s * 0.12, 0.08, back + 1.9 + k * 0.25); p.rotation.z = Math.PI / 2; } }
  add(new THREE.PlaneGeometry(1.6, 1.7), M('#cfe3ea', 0.05, { metalness: 0.7 }), Rx - 1.6, 1.25, back + 0.03);
  W.triggers.push({ id: 'gym', x: Rx - 1.5, z: back + 2.25, r: 0.9, label: '💪 להתאמן עם המוט', face: Math.PI });
  miniFridge(scene, W, Rx - 0.32, back + 3.5, -Math.PI / 2, 'keydar');
  // a dining table with a fruit bowl, a big ceiling fan, a plant, a window with curtains
  const dw = M('#6b4526', 0.5); add(RB(1.6, 0.06, 0.9, 0.02), dw, L + 1.4, 0.76, front - 1.4); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(new THREE.BoxGeometry(0.06, 0.74, 0.06), dw, L + 1.4 + a * 0.72, 0.37, front - 1.4 + b * 0.38); colAt(L + 1.4, front - 1.4, 0.85, 0.5);
  add(new THREE.SphereGeometry(0.2, 16, 8, 0, 7, Math.PI / 2, Math.PI / 2), M('#c9a24a', 0.3, { metalness: 0.6, side: THREE.DoubleSide }), L + 1.4, 0.99, front - 1.4).rotation.x = Math.PI;
  for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(0.06, 10, 8), M(['#ff8a1f', '#e8d23a', '#c1121f'][i % 3], 0.5), L + 1.3 + (i % 3) * 0.09, 0.86 + Math.floor(i / 3) * 0.06, front - 1.42 + (i % 2) * 0.06);
  for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { add(RB(0.42, 0.05, 0.42, 0.01), dw, L + 1.4 + a * 1.05, 0.46, front - 1.4 + b * 0.68); }
  const fan = new THREE.Group(); fan.position.set(kx - 0.5, 2.55, kz - 0.8); scene.add(fan); fan.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.12, 12), M('#c9a24a', 0.3, { metalness: 0.8 })));
  for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.015, 0.14), M('#6b4526', 0.5)); b.position.set(Math.cos(k * Math.PI / 2) * 0.38, -0.04, Math.sin(k * Math.PI / 2) * 0.38); b.rotation.y = -k * Math.PI / 2; fan.add(b); } W.keydarFan = fan;
  add(new THREE.CylinderGeometry(0.22, 0.18, 0.45, 12), M('#b5653a'), L + 0.4, 0.23, back + 0.4); add(new THREE.IcosahedronGeometry(0.5, 1), M('#3f7a3a', 0.8, { flatShading: true }), L + 0.4, 0.95, back + 0.4); colAt(L + 0.4, back + 0.4, 0.3, 0.3);
  add(new THREE.PlaneGeometry(1.6, 1.2), M('#9fc3e8', 0.2, { emissive: '#3a5a80', emissiveIntensity: 0.35 }), L + 0.03, 1.55, front - 1.4, Math.PI / 2);
  // FIFA Street on the PlayStation under the TV, the bong on its side table ("head number fifty"), the darts board on the wall
  add(RB(0.3, 0.07, 0.24, 0.01), M('#1a1b20', 0.35), Rx - 0.45, 0.6, kz - 0.45); add(new THREE.BoxGeometry(0.01, 0.01, 0.02), E('#2f7dff', 3), Rx - 0.61, 0.6, kz - 0.4);
  for (const k of [0, 1]) { const c = add(RB(0.15, 0.04, 0.09, 0.02), M('#1a1b20', 0.4), kx + 0.4 + k * 0.3, 0.75, kz - 1.25 + k * 0.1); c.rotation.y = 0.5 + k; }
  W.triggers.push({ id: 'fifast', x: Rx - 1.6, z: kz + 1.0, r: 1.2, label: 'פיפא סטריט בפלייסטיישן', game: 'fifast' });
  { const bx = kx - 2.2, bz = kz - 1.1; add(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 16), M('#3d2616', 0.5), bx, 0.25, bz); colAt(bx, bz, 0.3, 0.3);
    const gl = new THREE.MeshPhysicalMaterial({ color: '#9fe0c8', roughness: 0.05, transmission: 0.6, transparent: true, opacity: 0.55 });
    add(new THREE.SphereGeometry(0.09, 16, 12), gl, bx, 0.6, bz); add(new THREE.CylinderGeometry(0.03, 0.035, 0.34, 12), gl, bx, 0.84, bz); add(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), M('#aaa', 0.3, { metalness: 0.8 }), bx + 0.06, 0.62, bz).rotation.z = 0.8;
    W.triggers.push({ id: 'bong', x: bx, z: bz + 0.7, r: 1.0, label: 'להוריד ראש' }); W.keydarBong = { x: bx, z: bz }; }
  { const DB = new THREE.Group(); DB.position.set(L + 0.04, 1.65, kz + 1.0); DB.rotation.y = Math.PI / 2; scene.add(DB); const ring = (r0, r1, c, z) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40), M(c, 0.8)); m.position.z = z; DB.add(m); };
    DB.add(new THREE.Mesh(new THREE.CircleGeometry(0.27, 40), M('#1b1b1b'))); ring(0.2, 0.225, '#c1121f', 0.002); ring(0.12, 0.14, '#1f7a35', 0.002); ring(0.025, 0.05, '#1f7a35', 0.003);
    W.triggers.push({ id: 'darts_k', x: L + 1.6, z: kz + 1.0, r: 1.1, label: 'חיצים על הלוח של קידר', game: 'darts' }); }
  W.keydarDoor = { x: kx, z: front - 0.8 };
  wardrobe(scene, W, Rx - 0.35, front - 1.0, -Math.PI / 2, 'keydar', 'קידר');

  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.06, 1.9, 0.55), M('#b03a2e', 0.9), L + 0.08, 1.4, front - 1.4 + s * 0.95);
}
function furnishTsuf(scene, W, tx, tz) {
  const { add, RB, colAt, M, E, paint, speaker } = kit(scene, W);
  const w = 16, d = 14, back = tz - d / 2, L = tx - w / 2, Rx = tx + w / 2, front = tz + d / 2;
  // a stage of speakers around the DJ, a mirror ball, lasers, the bar with stools and bottles, lounge sofas, neon on the walls
  for (const s of [-1, 1]) { speaker(tx + s * 3.3, back + 0.45, 1.6); speaker(tx + s * 3.3, back + 0.45, 0); add(RB(0.55, 0.7, 0.45, 0.02), M('#151517', 0.7), tx + s * 3.3, 1.95, back + 0.45); }
  add(new THREE.BoxGeometry(7.2, 0.08, 2.2), M('#1b1726', 0.6), tx, 0.04, back + 1.0); colAt(tx, back + 1.0, 3.6, 1.1);
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 2), new THREE.MeshStandardMaterial({ color: '#e8e8ef', metalness: 1, roughness: 0.15, flatShading: true, emissive: '#3a3a4a', emissiveIntensity: 0.4 })); ball.position.set(tx, 3.4, tz - 0.5); scene.add(ball);
  add(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 4), M('#222'), tx, 3.85, tz - 0.5);
  const lasers = new THREE.Group(); lasers.position.set(tx, 3.7, back + 0.8); scene.add(lasers);
  for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 14, 4), new THREE.MeshBasicMaterial({ color: ['#39ff14', '#ff2fd0', '#2fd6ff'][k % 3], transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); b.geometry.translate(0, -7, 0); b.rotation.x = -1.15; b.rotation.z = (k - 2.5) * 0.18; lasers.add(b); }
  W.clubSpin = { ball, lasers };
  // the bar on the right wall
  const bar = M('#2a1f38', 0.35); add(RB(0.8, 1.1, 5.0, 0.04), bar, Rx - 1.6, 0.55, tz + 1.5); add(new THREE.BoxGeometry(0.9, 0.05, 5.1), E('#ff4fd8', 0.6), Rx - 1.6, 1.12, tz + 1.5); colAt(Rx - 1.6, tz + 1.5, 0.45, 2.55);
  add(new THREE.BoxGeometry(0.3, 1.6, 5.2), M('#1a1424', 0.5), Rx - 0.18, 1.6, tz + 1.5);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 12; k++) { const bc = ['#2e7d32', '#8d6e63', '#c62828', '#f9a825', '#1565c0'][(k + r) % 5]; add(new THREE.CylinderGeometry(0.035, 0.04, 0.26, 8), new THREE.MeshPhysicalMaterial({ color: bc, roughness: 0.08, transmission: 0.3, transparent: true, opacity: 0.9, emissive: bc, emissiveIntensity: 0.25 }), Rx - 0.25, 1.0 + r * 0.45, tz - 0.4 + k * 0.33); }
  for (let k = 0; k < 5; k++) { const sz = tz - 0.4 + k * 0.95; add(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 16), M('#c1121f', 0.4), Rx - 2.35, 0.75, sz); add(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 8), M('#aaa', 0.2, { metalness: 0.9 }), Rx - 2.35, 0.37, sz); colAt(Rx - 2.35, sz, 0.18, 0.18); }
  paint('בר', Rx - 0.4, 2.85, tz + 1.5, -Math.PI / 2, { col: '#2fd6ff', fs: 120, s: 1.2, glow: 1.4 });
  // lounge on the left wall
  const vel = new THREE.MeshStandardMaterial({ map: fabricTex('#4a1a5a', 'cord'), roughness: 0.9 });
  for (const zz of [tz - 1.5, tz + 2.2]) { add(RB(0.9, 0.42, 2.6, 0.1), vel, L + 0.6, 0.25, zz); add(RB(0.25, 0.7, 2.6, 0.1), vel, L + 0.2, 0.7, zz); colAt(L + 0.55, zz, 0.5, 1.35); add(new THREE.CylinderGeometry(0.3, 0.3, 0.45, 16), M('#111', 0.3), L + 1.5, 0.23, zz); colAt(L + 1.5, zz, 0.3, 0.3); add(new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8), E('#ffd23f', 1.4), L + 1.5, 0.5, zz); }
  // neon on the walls and a glowing floor in front of the DJ
  paint('הצוף', tx - 5.2, 2.7, back + 0.03, 0, { col: '#ff4fd8', fs: 130, s: 2.6, glow: 1.6 });
  paint('TRANCE', tx + 5.2, 2.7, back + 0.03, 0, { col: '#39ff14', font: 'Arial Black, Arial', fs: 100, s: 2.6, glow: 1.6 });
  paint('ניר אליהו · הלכת · הצוף', L + 0.03, 2.9, tz + 0.3, Math.PI / 2, { col: '#2fd6ff', fs: 56, s: 4.2, glow: 1.2 });
  const tiles = []; for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) { const t = add(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshStandardMaterial({ color: '#111', emissive: '#ff2fd0', emissiveIntensity: 0.3, roughness: 0.3 }), tx + i * 1.2, 0.035, tz - 1 + j * 1.2); t.rotation.x = -Math.PI / 2; t.castShadow = false; tiles.push(t); }
  W.clubSpin.tiles = tiles;
}

// ---------- every friend's wardrobe: a tall wooden closet with a mirror; opening it lets him change clothes ----------
function wardrobe(scene, W, x, z, ry, who, name) {
  const { add, RB, colAt, M } = kit(scene, W); const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  const p = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const wood = M('#7a5432', 0.55), dark = M('#4a3220', 0.6);
  p(RB(1.3, 2.15, 0.58, 0.03), wood, 0, 1.075, 0); p(new THREE.BoxGeometry(1.36, 0.08, 0.62), dark, 0, 2.18, 0); p(new THREE.BoxGeometry(1.32, 0.1, 0.6), dark, 0, 0.05, 0);
  p(new THREE.BoxGeometry(0.012, 1.9, 0.01), dark, 0, 1.12, 0.292);
  p(new THREE.PlaneGeometry(0.5, 1.5), M('#cfe3ea', 0.05, { metalness: 0.7 }), 0.32, 1.2, 0.293);   // a mirror on the right door
  for (const sx of [-0.06, 0.06]) p(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), M('#c9a24a', 0.3, { metalness: 0.9 }), sx, 1.15, 0.31);
  // a few clothes peeking out on top: a folded pile and a cap
  for (let k = 0; k < 3; k++) p(RB(0.34, 0.06, 0.26, 0.02), M(['#c8a060', '#5a7a3a', '#8a5a9a'][k], 0.9), -0.3, 2.25 + k * 0.06, 0);
  const sx = Math.sin(ry), cz = Math.cos(ry); const hw = Math.abs(cz) > 0.5 ? 0.68 : 0.32, hd = Math.abs(cz) > 0.5 ? 0.32 : 0.68; colAt(x, z, hw, hd);
  W.triggers.push({ id: 'wardrobe', who, x: x + sx * 0.9, z: z + cz * 0.9, face: ry, r: 1.2, label: 'ארון הבגדים של ' + name });
}
// ---------- the things each friend is known for (from the episodes), and something to do with them ----------
function homeExtras(scene, W, who, hx, hz, w, d, sign, name) {
  const { add, RB, colAt, M, E, paint, speaker } = kit(scene, W);
  const back = hz - d / 2, L = hx - w / 2, Rx = hx + w / 2, front = hz + d / 2;
  const trig = (id, x, z, label, extra = {}) => W.triggers.push({ id, x, z, r: 1.3, label, ...extra });
  const screenTex = (wd, ht) => { const c = document.createElement('canvas'); c.width = wd; c.height = ht; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { c, x: c.getContext('2d'), t }; };
  const E2 = {
    atias() {
      // the projector on the ceiling throwing the hacked channels onto the wall over the TV
      const S = screenTex(512, 256); const scr = add(new THREE.PlaneGeometry(2.3, 1.15), new THREE.MeshBasicMaterial({ map: S.t }), Rx - 0.06, 1.85, hz + 0.9, -Math.PI / 2);
      add(new THREE.BoxGeometry(0.04, 1.25, 2.4), M('#eeeeea', 0.9), Rx - 0.02, 1.85, hz + 0.9);
      add(new THREE.BoxGeometry(0.32, 0.12, 0.28), M('#d9d9dc', 0.4), hx + 0.2, 2.45, hz + 0.9); add(new THREE.CylinderGeometry(0.01, 0.01, 0.2, 6), M('#555'), hx + 0.2, 2.6, hz + 0.9);
      { const ln = add(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 14), M('#111', 0.2), hx + 0.37, 2.45, hz + 0.9); ln.rotation.z = Math.PI / 2; }
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.75, Rx - hx - 0.4, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#cfe4ff', transparent: true, opacity: 0.03, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      beam.rotation.z = Math.PI / 2; beam.position.set((hx + 0.4 + Rx) / 2, 2.2, hz + 0.9); scene.add(beam);
      W.atiasScreen = { ...S, ch: 0, mesh: scr }; W.triggers.push({ id: 'tv', x: hx + 1.0, z: hz + 0.9, r: 1.0, label: 'לראות במקרן', screen: scr, face: Math.PI / 2 });
      // the PlayStation 2 on the TV stand, two controllers on the floor
      add(RB(0.3, 0.07, 0.24, 0.01), M('#1a1b20', 0.35), Rx - 0.5, 0.53, hz + 0.45); add(new THREE.BoxGeometry(0.01, 0.01, 0.02), E('#2f7dff', 3), Rx - 0.66, 0.53, hz + 0.5);
      for (const k of [0, 1]) { const c = add(RB(0.15, 0.04, 0.09, 0.02), M('#1a1b20', 0.4), Rx - 1.2 - k * 0.35, 0.03, hz + 0.6 + k * 0.25); c.rotation.y = 0.4 + k; }
      sign('PlayStation 2', 0.09, Rx - 0.5, 0.42, hz + 0.33, -Math.PI / 2, { bg: '#1a1b20', fg: '#7fa8ff', fs: 40 });
      trig('ps2', Rx - 1.5, hz + 0.9, 'פנדלים בפלייסטיישן', { game: 'penalty' });
      // the bench where he hacks the cable converter: soldering iron, a board, wires and the box with its green digits
      add(RB(1.1, 0.05, 0.6, 0.02), M('#6b4a2b', 0.6), L + 0.65, 0.8, back + 0.5); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(new THREE.BoxGeometry(0.04, 0.8, 0.04), M('#4a3220'), L + 0.65 + a * 0.5, 0.4, back + 0.5 + b * 0.26); colAt(L + 0.65, back + 0.5, 0.58, 0.33);
      add(RB(0.4, 0.09, 0.28, 0.01), M('#202024', 0.4), L + 0.45, 0.875, back + 0.45); add(new THREE.PlaneGeometry(0.16, 0.05), E('#39ff14', 1.5), L + 0.45, 0.88, back + 0.592);
      add(new THREE.BoxGeometry(0.26, 0.01, 0.18), M('#1f7a35', 0.5), L + 0.85, 0.83, back + 0.5); for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(0.02, 0.02, 0.03), M(['#222', '#c9a24a', '#c1121f'][k % 3]), L + 0.78 + (k % 3) * 0.06, 0.845, back + 0.45 + Math.floor(k / 3) * 0.08);
      { const si = add(new THREE.CylinderGeometry(0.008, 0.012, 0.22, 8), M('#c9c9c9', 0.3, { metalness: 0.8 }), L + 0.95, 0.88, back + 0.68); si.rotation.z = 1.2; add(new THREE.SphereGeometry(0.008, 6, 4), E('#ff5a1f', 3), L + 1.05, 0.85, back + 0.68); }
      for (let k = 0; k < 3; k++) { const wi = add(new THREE.TorusGeometry(0.06 + k * 0.02, 0.004, 4, 16, 3), M(['#c1121f', '#1f4fd1', '#f2a900'][k]), L + 0.3, 0.84, back + 0.65); wi.rotation.x = Math.PI / 2; }
      sign('פרצתי את כל הערוצים בעולם!', 0.13, L + 0.65, 1.4, back + 0.04, 0, { bg: '#111', fg: '#39ff14', fs: 40 });
      trig('zap', L + 0.65, back + 1.2, 'להעביר ערוץ במקרן');
      // a shelf of gadgets over the sofa: walkman, discman, remotes, a game boy, the big phone
      add(RB(1.6, 0.04, 0.22, 0.01), M('#6b4a2b'), L + 0.13, 1.6, hz + 0.9).rotation.y = Math.PI / 2;
      for (let k = 0; k < 6; k++) add(RB(0.12 + (k % 2) * 0.05, 0.08 + (k % 3) * 0.04, 0.09, 0.01), M(['#c9c9cc', '#3a3a40', '#c1121f', '#f2f2f2', '#1f4fd1', '#556b3a'][k], 0.35, { metalness: 0.3 }), L + 0.14, 1.66 + (k % 3) * 0.02, hz + 0.25 + k * 0.26);
    },
    gili() {
      // the dartboard (he always throws from too close) and his IOU board: who owes Gili how much
      const DB = new THREE.Group(); DB.position.set(L + 0.04, 1.6, hz + 2.0); DB.rotation.y = Math.PI / 2; scene.add(DB);
      const ring = (r0, r1, c) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40), M(c, 0.8)); DB.add(m); return m; };
      DB.add(new THREE.Mesh(new THREE.CircleGeometry(0.27, 40), M('#1b1b1b'))); ring(0.2, 0.225, '#c1121f').position.z = 0.002; ring(0.12, 0.14, '#1f7a35').position.z = 0.002; ring(0.025, 0.05, '#1f7a35').position.z = 0.003; { const b = new THREE.Mesh(new THREE.CircleGeometry(0.025, 20), M('#c1121f')); b.position.z = 0.004; DB.add(b); }
      for (let k = 0; k < 3; k++) { const dt = add(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 5), M(['#ffd23f', '#2fd6ff', '#ff4fd8'][k]), L + 0.1, 1.6 + (k - 1) * 0.09, hz + 2.0 + (k - 1) * 0.07); dt.rotation.z = Math.PI / 2; }
      trig('darts_g', L + 1.5, hz + 2.0, 'חיצים עם גילי', { game: 'darts' });
      add(new THREE.BoxGeometry(1.2, 0.95, 0.02), M('#2a3a2a', 0.9), hx - 2.4, 1.55, front - 0.03); 
      const IOU = screenTex(512, 400); const q = IOU.x; q.fillStyle = '#2a3a2a'; q.fillRect(0, 0, 512, 400); q.fillStyle = '#f2f2e8'; q.font = 'bold 46px Rubik'; q.textAlign = 'center'; q.direction = 'rtl'; q.fillText('חייבים לי:', 256, 60);
      q.font = '34px Rubik'; [['פסח', '12 ₪ (פלאפל)'], ['עידן', '8 ₪'], ['הזולה', '47 ₪'], ['קידר', '1 פיצה'], ['ברק', '3 גרעינים']].forEach(([n, v], i) => { q.textAlign = 'right'; q.fillText(n, 470, 120 + i * 54); q.textAlign = 'left'; q.fillText(v, 50, 120 + i * 54); }); IOU.t.needsUpdate = true;
      add(new THREE.PlaneGeometry(1.14, 0.89), new THREE.MeshStandardMaterial({ map: IOU.t, roughness: 0.95 }), hx - 2.4, 1.55, front - 0.045, Math.PI);
      // the body-building corner: a posing mirror, dumbbells, a trophy and the poster "מר פתח תקווה"
      add(new THREE.PlaneGeometry(0.9, 1.7), M('#cfe3ea', 0.05, { metalness: 0.7 }), hx + 2.6, 1.15, front - 0.03, Math.PI);
      for (let k = 0; k < 2; k++) { const db = add(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6), M('#2a2c30', 0.3, { metalness: 0.8 }), hx + 2.3 + k * 0.5, 0.06, front - 0.4); db.rotation.z = Math.PI / 2; for (const s of [-1, 1]) { const pl = add(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 10), M('#2a2c30', 0.3, { metalness: 0.8 }), hx + 2.3 + k * 0.5 + s * 0.12, 0.06, front - 0.4); pl.rotation.z = Math.PI / 2; } }
      add(new THREE.CylinderGeometry(0.05, 0.08, 0.06, 10), M('#c9a24a', 0.25, { metalness: 0.9 }), hx + 0.85, 0.84, back + 1.0); add(new THREE.CylinderGeometry(0.09, 0.03, 0.18, 12), M('#e0b84a', 0.25, { metalness: 0.9 }), hx + 0.85, 0.96, back + 1.0);
      sign('מר פתח תקווה 2000', 0.2, hx + 2.6, 2.2, front - 0.04, Math.PI, { bg: '#111', fg: '#ffd23f', fs: 48 });
      trig('flex', hx + 2.6, front - 1.2, 'להתפשט מול המראה (תמיד בתחרות)');
    },
    shimesh() {
      // the editing den: a TV with the VCR where you watch the tapes he shot
      const S = screenTex(256, 192); S.x.fillStyle = '#0a0a12'; S.x.fillRect(0, 0, 256, 192); S.x.fillStyle = '#39ff14'; S.x.font = 'bold 22px monospace'; S.x.fillText('PLAY ▶', 20, 40); S.x.fillText('SP 0:47:12', 20, 170); S.t.needsUpdate = true;
      add(RB(1.0, 0.5, 0.45, 0.03), M('#2a2a2c', 0.6), Rx - 0.5, 0.25, front - 0.9); add(RB(0.66, 0.52, 0.5, 0.05), M('#232325', 0.5), Rx - 0.5, 0.76, front - 0.9);
      add(new THREE.PlaneGeometry(0.54, 0.4), new THREE.MeshBasicMaterial({ map: S.t }), Rx - 0.76, 0.78, front - 0.9, -Math.PI / 2); colAt(Rx - 0.5, front - 0.9, 0.3, 0.55);
      for (let k = 0; k < 2; k++) add(RB(0.42, 0.09, 0.3, 0.01), M('#151515', 0.4), Rx - 0.5, 0.55 + k * 0.1 - 0.1, front - 0.9 - 0.45);
      trig('tapes', Rx - 1.6, front - 0.9, 'לצפות בקלטות של שימש');
      add(new THREE.BoxGeometry(0.4, 0.3, 0.02), M('#111'), hx - 2.6, 2.1, back + 0.03); sign('שימש מצלם הכל', 0.12, hx - 2.6, 2.1, back + 0.045, 0, { bg: '#111', fg: '#fff', fs: 40 });
      for (let k = 0; k < 5; k++) { const c = add(new THREE.BoxGeometry(0.19, 0.025, 0.11), M('#151515'), hx - 0.5 + k * 0.05, 0.02 + k * 0.026, back + 1.3); c.rotation.y = (k - 2) * 0.2; }
    },
    cogumelo() {
      // "hospital... fountain... snakes": a terrarium with snakes, a mural with the words, the CTI poster, chakras
      add(RB(1.0, 0.55, 0.5, 0.02), M('#4a3220', 0.6), hx - 2.8, 0.28, back + 0.35); colAt(hx - 2.8, back + 0.35, 0.55, 0.3);
      add(new THREE.BoxGeometry(0.95, 0.5, 0.45), new THREE.MeshPhysicalMaterial({ color: '#cfe8e0', transmission: 0.6, transparent: true, opacity: 0.35, roughness: 0.05 }), hx - 2.8, 0.82, back + 0.35);
      add(new THREE.BoxGeometry(0.9, 0.05, 0.42), M('#b58a4a', 1), hx - 2.8, 0.6, back + 0.35);
      for (let k = 0; k < 2; k++) { const sn = add(new THREE.TorusGeometry(0.09 + k * 0.03, 0.018, 8, 24, 5), M(k ? '#3f7a3a' : '#c9a24a', 0.5), hx - 2.95 + k * 0.3, 0.65, back + 0.35); sn.rotation.x = Math.PI / 2; }
      sign('בית חולים · מזרקה · נחשים נחשות', 0.17, hx - 2.8, 1.35, back + 0.04, 0, { bg: '#1f7a35', fg: '#ffd23f', fs: 40 });
      sign('ה־CTI של לביא · צפונה!', 0.16, L + 0.04, 2.15, hz + 1.5, Math.PI / 2, { bg: '#ffd23f', fg: '#1f3f9a', fs: 44 });
      for (let k = 0; k < 7; k++) { const ch = add(new THREE.CircleGeometry(0.09, 20), E(['#c1121f', '#ff7a1f', '#ffd23f', '#39d353', '#2fd6ff', '#3a4ad9', '#b04ad9'][k], 0.5), hx + 4.0, 0.6 + k * 0.2, back + 0.03); }
      sign('צ׳אקרות', 0.1, hx + 4.0, 2.1, back + 0.04, 0, { bg: '#2a1a3a', fg: '#fff', fs: 40 });
      trig('berimbau', Rx - 0.9, hz - 1.3, 'לנגן בברימבאו');
    },
    shlompi() {
      // the podcast studio corner: "שלומפי חוגג ומארח", two mics, headphones, the mixer and the ON AIR light; coffee with cardamom
      const dx = hx + 1.6, dz = front - 1.3;
      add(RB(1.6, 0.05, 0.7, 0.02), M('#2a1a3a', 0.5), dx, 0.76, dz); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(new THREE.BoxGeometry(0.04, 0.76, 0.04), M('#1a1020'), dx + a * 0.75, 0.38, dz + b * 0.3); colAt(dx, dz, 0.85, 0.4);
      for (const k of [-0.45, 0.45]) { add(new THREE.CylinderGeometry(0.008, 0.008, 0.35, 6), M('#333'), dx + k, 0.95, dz); add(new THREE.CapsuleGeometry(0.035, 0.08, 4, 10), M('#5a5a62', 0.3, { metalness: 0.7 }), dx + k, 1.17, dz + 0.04); }
      add(RB(0.4, 0.05, 0.25, 0.01), M('#111', 0.4), dx, 0.81, dz - 0.1); for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(0.02, 0.02, 0.02), E(['#39ff14', '#ffd23f', '#ff3b3b'][k % 3], 1.5), dx - 0.15 + k * 0.06, 0.84, dz - 0.1);
      { const hp = add(new THREE.TorusGeometry(0.08, 0.012, 6, 16, Math.PI), M('#111'), dx - 0.2, 0.84, dz + 0.15); hp.rotation.x = -Math.PI / 2; }
      const onair = add(new THREE.BoxGeometry(0.7, 0.22, 0.05), E('#ff2a2a', 0.25), dx, 2.2, front - 0.04); sign('ON AIR', 0.14, dx, 2.2, front - 0.07, Math.PI, { bg: '#5a0a0a', fg: '#ffdede', fs: 48 }); W.onAir = onair;
      sign('שלומפי חוגג ומארח · הפודקאסט המצליח ביותר ביקום', 0.12, dx, 1.75, front - 0.04, Math.PI, { bg: '#4a2a6a', fg: '#ff9ff3', fs: 34 });
      trig('podcast', dx, dz - 0.8, 'להקליט פרק בפודקאסט');
      add(new THREE.CylinderGeometry(0.05, 0.07, 0.12, 12), M('#c9a24a', 0.3, { metalness: 0.8 }), hx - 0.1, 0.38, hz - 0.35); add(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), M('#5a3a2a'), hx - 0.02, 0.45, hz - 0.35);
      for (let k = 0; k < 4; k++) add(new THREE.CylinderGeometry(0.025, 0.02, 0.04, 10), M('#f2efe6', 0.4), hx + 0.2 + (k % 2) * 0.1, 0.34, hz - 0.1 + Math.floor(k / 2) * 0.12);
    },
    rico() {
      // the TV nobody may move ("move it and I break your hands"), the CD that must not be stepped on, the stereo you can play
      add(RB(0.8, 0.6, 0.55, 0.05), M('#232325', 0.5), Rx - 0.5, 0.3, front - 1.0); add(new THREE.PlaneGeometry(0.62, 0.45), M('#203040', 0.3, { emissive: '#4a78a8', emissiveIntensity: 0.7 }), Rx - 0.78, 0.32, front - 1.0, -Math.PI / 2); colAt(Rx - 0.5, front - 1.0, 0.3, 0.42);
      sign('לא להזיז את הטלוויזיה!', 0.11, Rx - 0.5, 0.75, front - 1.0, -Math.PI / 2, { bg: '#fff', fg: '#c1121f', fs: 40 });
      { const cd = add(new THREE.CylinderGeometry(0.06, 0.06, 0.003, 24), M('#d8d8e0', 0.1, { metalness: 0.9 }), hx + 0.4, 0.035, hz + 0.6); add(new THREE.BoxGeometry(0.14, 0.01, 0.14), M('#2a4a7a'), hx + 0.55, 0.035, hz + 0.75).rotation.y = 0.4; }
      sign('הדיסק על הרצפה! לא לדרוך!', 0.1, hx + 0.45, 0.45, hz + 0.6, Math.PI, { bg: '#ffd23f', fg: '#111', fs: 36 });
      trig('stereo', hx, back + 1.2, 'לשים דיסק בסטריאו');
    },
    idan() {
      // the statistics board and a calculator wall
      add(new THREE.BoxGeometry(1.4, 1.0, 0.02), M('#f8f8f4'), Rx - 0.03, 1.55, hz + 0.6).rotation.y = Math.PI / 2;
      const S = screenTex(512, 360); const q = S.x; q.fillStyle = '#f8f8f4'; q.fillRect(0, 0, 512, 360); q.fillStyle = '#1d2b45'; q.font = 'bold 40px Rubik'; q.textAlign = 'center'; q.direction = 'rtl'; q.fillText('סיכויים להערב', 256, 50);
      q.font = '30px Rubik'; [['ורדה מתעוררת', 70], ['סוויטי עונה לברק', 0.1], ['קפלינסקי בשכונה', 70], ['אטיאס אוכל הכל', 99]].forEach(([n, v], i) => { q.textAlign = 'right'; q.fillStyle = '#1d2b45'; q.fillText(n, 490, 110 + i * 62); q.fillStyle = '#d94a2f'; q.fillRect(30, 88 + i * 62, Math.max(4, v * 2.2), 26); q.textAlign = 'left'; q.fillText(v + '%', 260, 110 + i * 62); });
      S.t.needsUpdate = true; add(new THREE.PlaneGeometry(1.36, 0.96), new THREE.MeshStandardMaterial({ map: S.t, roughness: 0.9 }), Rx - 0.045, 1.55, hz + 0.6, -Math.PI / 2);
      trig('stats', Rx - 1.2, hz + 0.6, 'לשאול את עידן מה הסיכויים');
    },
  };
  (E2[who] || (() => { }))();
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
// a friend's flat: living room with sofa, TV, rug, a dining table, shelves, framed photos of the friend, and one thing that is
// so him (Cogumelo's berimbau, Shimesh's camera, Gili's whiteboard...)
// each friend's flat is his own: its own floor, walls, light and furniture, laid out around what he does all day,
// with something to do in it. Everything is solid: you walk around furniture, not through it.
const HOME_THEME = {
  cogumelo: { wall: '#f3e6b8', floor: 'wood', light: '#ffe2a8', game: 'capoeira', label: 'רודה בסלון עם קוגומלו' },
  shimesh: { wall: '#3a3f48', floor: 'carpet:#2b2f36', light: '#cfe0ff', game: 'camera', label: 'לצלם עם השימש־קאם' },
  gili: { wall: '#dfe8f2', floor: 'carpet:#4a6a9a', light: '#fff4dc', game: 'change', label: 'לספור עודף עם גילי' },
  shlompi: { wall: '#5a3f6e', floor: 'wood', light: '#ffb3e6', game: 'breathe', label: 'לנשום עם שלומפי' },
  rico: { wall: '#1f2a3c', floor: 'carpet:#3a3a46', light: '#9fc3ff', game: 'cds', label: 'לסדר דיסקים עם ריקו' },
  idan: { wall: '#e6ece4', floor: 'terrazzo', light: '#fff8e8', game: 'odds', label: 'גבוה־נמוך עם עידן' },
  atias: { wall: '#f4e3c6', floor: 'tiles', light: '#ffeccc', game: 'cereal', label: 'קורנפלקס עם אטיאס' },
  sagy: { wall: '#c9c6a8', floor: 'carpet:#4a4a3a', light: '#f2ecd0', game: 'spikes', label: 'לסדר ספייקים מול המראה' },
  pesach: { wall: '#2b2e35', floor: 'carpet:#1a1a1e', light: '#e8f0ff', game: 'squat', label: 'סט סקוואט עם אריה' },
  omer: { wall: '#3a1f4a', floor: 'tiles', light: '#ff9ff3', game: 'dance', label: 'לרקוד עם עומר בסלון' },
  sapo: { wall: '#cfe6c8', floor: 'tiles', light: '#fff0d0', game: 'roda', label: 'רודה: קפוארה ואקרובטיקה' },
};
function floorMat(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  if (kind === 'wood') { for (let i = 0; i < 8; i++) { x.fillStyle = `hsl(${28 + Math.random() * 6},${42 + Math.random() * 12}%,${36 + Math.random() * 10}%)`; x.fillRect(0, i * 32, 256, 32); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, i * 32, 256, 2); x.fillRect((i * 97) % 256, i * 32, 2, 32); for (let k = 0; k < 40; k++) { x.fillStyle = 'rgba(0,0,0,.06)'; x.fillRect(0, i * 32 + Math.random() * 32, 256, 1); } } }
  else if (kind === 'tiles') { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#e9e2d2' : '#c9b48a'; x.fillRect(i * 64, j * 64, 64, 64); } x.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i <= 4; i++) { x.fillRect(i * 64, 0, 2, 256); x.fillRect(0, i * 64, 256, 2); } }
  else { const col = kind.split(':')[1] || '#555'; x.fillStyle = col; x.fillRect(0, 0, 256, 256); for (let k = 0; k < 9000; k++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.08})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: kind === 'wood' ? 0.5 : kind === 'tiles' ? 0.35 : 0.95 });
}
function furnishHome(scene, W, hx, hz, w, d, who, name, solid, sign, loader) {
  const add = (g, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; scene.add(o); return o; };
  const RB = (a, b, c, r = 0.05) => new RoundedBoxGeometry(a, b, c, 3, r);
  const col = (x0, z0, x1, z1) => W.colliders.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), tag: 'lm' });
  const colAt = (x, z, hw, hd) => col(x - hw, z - hd, x + hw, z + hd);
  const M = (c, r = 0.6, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o });
  const back = hz - d / 2, L = hx - w / 2, Rx = hx + w / 2, front = hz + d / 2;
  // --- pieces every flat can use ---
  const sofa = (x, z, ry, colr, len = 2.2) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); const sm = new THREE.MeshStandardMaterial({ map: fabricTex(colr, 'cord'), roughness: 0.95 }); const p = (geo, px, py, pz) => { const o = new THREE.Mesh(geo, sm); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); };
    p(RB(len, 0.42, 0.85, 0.08), 0, 0.3, 0); p(RB(len, 0.6, 0.22, 0.08), 0, 0.75, -0.35); p(RB(0.22, 0.55, 0.85, 0.08), -len / 2, 0.48, 0); p(RB(0.22, 0.55, 0.85, 0.08), len / 2, 0.48, 0);
    const c = Math.abs(Math.cos(ry)) > 0.5; colAt(x, z, c ? len / 2 + 0.15 : 0.5, c ? 0.5 : len / 2 + 0.15); seatTrig(W, x, z, ry); };
  const table = (x, z, tw, td, th, m) => { add(RB(tw, 0.05, td, 0.02), m, x, th, z); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(new THREE.BoxGeometry(0.05, th, 0.05), m, x + a * (tw / 2 - 0.06), th / 2, z + b * (td / 2 - 0.06)); colAt(x, z, tw / 2 + 0.05, td / 2 + 0.05); };
  const chair = (x, z, ry, m) => { add(RB(0.42, 0.05, 0.42, 0.01), m, x, 0.46, z, ry); add(RB(0.42, 0.45, 0.04, 0.01), m, x - Math.sin(ry) * 0.2, 0.7, z - Math.cos(ry) * 0.2, ry); for (const [a, b] of [[-0.18, -0.18], [0.18, -0.18], [0.18, 0.18], [-0.18, 0.18]]) add(new THREE.BoxGeometry(0.035, 0.46, 0.035), m, x + a, 0.23, z + b); colAt(x, z, 0.24, 0.24); };
  const tv = (x, z, ry) => { add(RB(1.2, 0.5, 0.45, 0.03), M('#3b2a1c', 0.7), x, 0.25, z, ry); add(RB(0.78, 0.6, 0.58, 0.06), M('#2a2a2c', 0.5), x, 0.8, z, ry); const scr = add(new THREE.PlaneGeometry(0.6, 0.45), M('#203040', 0.3, { emissive: '#4a78a8', emissiveIntensity: 0.7 }), x + Math.sin(ry) * 0.3, 0.82, z + Math.cos(ry) * 0.3, ry); W.triggers.push({ id: 'tv', x: x + Math.sin(ry) * 1.4, z: z + Math.cos(ry) * 1.4, r: 1.0, label: 'לראות טלוויזיה', screen: scr, face: ry + Math.PI }); const c = Math.abs(Math.cos(ry)) > 0.5; colAt(x, z, c ? 0.65 : 0.3, c ? 0.3 : 0.65); };
  const shelf = (x, z, ry, len, h, cols) => { add(RB(len, h, 0.34, 0.02), M('#7a5a3a', 0.6), x, h / 2, z, ry); const c = Math.abs(Math.cos(ry)) > 0.5; for (let r = 0; r < Math.floor(h / 0.42); r++) for (let k = 0; k < Math.floor(len / 0.16) - 1; k++) { const off = -len / 2 + 0.12 + k * 0.16; add(new THREE.BoxGeometry(c ? 0.12 : 0.24, 0.26 + (k % 3) * 0.04, c ? 0.24 : 0.12), M(cols[(k + r) % cols.length]), x + (c ? off : Math.sin(ry) * 0.06), 0.22 + r * 0.42, z + (c ? Math.cos(ry) * 0.06 : off)); } colAt(x, z, c ? len / 2 : 0.2, c ? 0.2 : len / 2); };
  const plant = (x, z, s = 1, leaf = '#3f7a3a') => { add(new THREE.CylinderGeometry(0.18 * s, 0.14 * s, 0.35 * s, 10), M('#b5653a'), x, 0.18 * s, z); add(new THREE.IcosahedronGeometry(0.42 * s, 1), M(leaf, 0.8, { flatShading: true }), x, 0.72 * s, z); colAt(x, z, 0.28 * s, 0.28 * s); };
  const rug = (x, z, rw, rd, c) => { const r = add(new THREE.PlaneGeometry(rw, rd), new THREE.MeshStandardMaterial({ map: fabricTex(c, 'rug'), roughness: 1 }), x, 0.03, z); r.rotation.x = -Math.PI / 2; r.castShadow = false; };
  const poster = (txt, x, y, z, ry, bg, fg, s = 0.3) => sign(txt, s, x, y, z, ry, { bg, fg, fs: 52, border: fg });
  const frame = (x, y, z, ry, s) => { add(new THREE.BoxGeometry(s + 0.08, s + 0.08, 0.03), M('#2b2118', 0.5), x, y, z, ry); const t = loader.load('heads/' + who + '.webp'); t.colorSpace = THREE.SRGBColorSpace; add(new THREE.PlaneGeometry(s, s), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }), x + Math.sin(ry) * 0.02, y, z + Math.cos(ry) * 0.02, ry); };
  const lamp = (x, z, glow = '#ffd890') => { add(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), M('#333'), x, 0.75, z); add(new THREE.ConeGeometry(0.22, 0.25, 12, 1, true), M('#f2e6c8', 0.6, { emissive: glow, emissiveIntensity: 0.8, side: THREE.DoubleSide }), x, 1.55, z); colAt(x, z, 0.18, 0.18); };
  const window_ = (x, z, ry) => { add(new THREE.PlaneGeometry(1.4, 1.1), M('#9fc3e8', 0.2, { emissive: '#6a8ab0', emissiveIntensity: 0.35 }), x, 1.55, z, ry); for (const k of [-0.7, 0, 0.7]) add(new THREE.BoxGeometry(0.06, 1.16, 0.06), M('#e8e2d6'), x + Math.cos(ry) * k, 1.55, z - Math.sin(ry) * k); add(new THREE.BoxGeometry(1.5, 0.06, 0.12), M('#e8e2d6'), x, 0.97, z, ry); };
  sign('הבית של ' + name, 0.26, hx, 2.35, back + 0.03, 0, { bg: '#f4ecd8', fg: '#2a4f8a', fs: 52, border: '#2a4f8a' });
  let act = { x: hx + 2.3, z: hz };
  const build = {
    cogumelo() {   // a capoeira living room: wooden floor, the roda in the middle, instruments on the wall, a mirror
      const r = add(new THREE.RingGeometry(1.25, 1.42, 48), M('#ffd23f', 0.9), hx, 0.035, hz - 0.3); r.rotation.x = -Math.PI / 2; r.castShadow = false;
      add(new THREE.PlaneGeometry(3.4, 1.8), M('#cfe3ea', 0.05, { metalness: 0.6 }), hx, 1.35, back + 0.03);   // the mirror wall
      add(new THREE.PlaneGeometry(1.3, 0.85), M('#1f9a3a'), L + 0.03, 1.6, hz - 1.2, Math.PI / 2); const dia = add(new THREE.PlaneGeometry(0.55, 0.55), M('#ffd23f'), L + 0.035, 1.6, hz - 1.2, Math.PI / 2); dia.rotateZ(Math.PI / 4); add(new THREE.CircleGeometry(0.18, 20), M('#1f3f9a'), L + 0.04, 1.6, hz - 1.2, Math.PI / 2);
      for (let k = 0; k < 3; k++) { const b = add(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 6), M('#8a5a2a'), Rx - 0.2, 0.8, hz - 2 + k * 0.5); b.rotation.x = 0.12; add(new THREE.SphereGeometry(0.11, 12, 8), M('#c9a060'), Rx - 0.22, 0.3, hz - 2.05 + k * 0.5); }
      col(Rx - 0.4, hz - 2.3, Rx, hz - 0.8);
      for (const k of [0, 1]) add(new THREE.TorusGeometry(0.16, 0.03, 8, 20), M('#c9a060'), Rx - 0.04, 1.6, hz + 0.3 + k * 0.45, -Math.PI / 2);
      add(RB(1.8, 0.45, 0.5, 0.05), M('#5a3d24', 0.7), L + 0.35, 0.23, hz + 1.5, Math.PI / 2); col(L, hz + 0.6, L + 0.6, hz + 2.4);   // a long bench
      for (const k of [0, 1, 2]) { const mt = add(new THREE.BoxGeometry(0.9, 0.04, 1.8), M(['#2f8a3a', '#ffd23f', '#1f3f9a'][k], 0.9), Rx - 1.6 + k * 0.05, 0.02, front - 1.5); mt.rotation.y = 0.05 * k; mt.castShadow = false; }
      poster('קפוארה · אשה!', hx + 2.6, 2.05, back + 0.04, 0, '#1f7a35', '#ffd23f'); frame(hx - 2.6, 1.7, back + 0.02, 0, 0.5); plant(L + 0.45, back + 0.45, 1.1);
      act = { x: hx, z: hz + 0.6 };
    },
    shimesh() {   // a dark editing den: two monitors, a VCR stack, a director's chair, the tripod, a wall of tapes
      add(RB(2.4, 0.05, 0.8, 0.02), M('#2a2a2c', 0.4), hx + 1.4, 0.78, back + 0.5); col(hx + 0.15, back, hx + 2.65, back + 0.95);
      let shimScr = null; for (const k of [-0.6, 0.6]) { add(RB(0.7, 0.55, 0.5, 0.05), M('#1a1a1c', 0.5), hx + 1.4 + k, 1.1, back + 0.42); const mon = add(new THREE.PlaneGeometry(0.56, 0.42), M('#0d1a2a', 0.3, { emissive: k < 0 ? '#3a78ff' : '#ff4a4a', emissiveIntensity: 0.6 }), hx + 1.4 + k, 1.12, back + 0.68); if (k < 0) shimScr = mon; }
      for (let k = 0; k < 3; k++) add(new THREE.BoxGeometry(0.42, 0.1, 0.32), M('#111'), hx + 1.4, 0.86 + k * 0.11 - 0.05, back + 0.8).position.y = 0.84 + k * 0.0;
      chair(hx + 1.4, back + 1.4, Math.PI, M('#151515', 0.5)); W.triggers.push({ id: 'tv', x: hx + 1.4, z: back + 1.9, r: 0.9, label: 'לצפות בחומרים של שימש', screen: shimScr, face: Math.PI, seat: { x: hx + 1.4, z: back + 1.4, ry: Math.PI } }); add(new THREE.PlaneGeometry(0.4, 0.3), M('#1a1a1a'), hx + 1.4, 0.72, back + 1.62, Math.PI);
      for (const a of [0, 2.1, 4.2]) { const l = add(new THREE.CylinderGeometry(0.015, 0.015, 1.3, 6), M('#222'), hx - 1.0 + Math.sin(a) * 0.22, 0.62, hz + 0.6 + Math.cos(a) * 0.22); l.rotation.set(Math.cos(a) * 0.17, 0, -Math.sin(a) * 0.17); }
      add(RB(0.32, 0.2, 0.16, 0.03), M('#1a1a1a'), hx - 1.0, 1.32, hz + 0.6); add(new THREE.SphereGeometry(0.02, 6, 6), new THREE.MeshBasicMaterial({ color: '#ff2d2d' }), hx - 0.88, 1.42, hz + 0.68); colAt(hx - 1.0, hz + 0.6, 0.3, 0.3);
      add(RB(0.3, 2.0, 2.4, 0.02), M('#4a3a2a'), L + 0.16, 1.0, hz - 0.4); col(L, hz - 1.6, L + 0.45, hz + 0.8);
      for (let r = 0; r < 6; r++) for (let k = 0; k < 13; k++) add(new THREE.BoxGeometry(0.19, 0.2, 0.11), M(k % 4 ? '#151515' : '#e8e2d6'), L + 0.39, 0.18 + r * 0.32, hz - 1.5 + k * 0.17);
      sofa(hx + 1.6, front - 1.1, Math.PI, '#3d4a5a', 1.8); poster('שימש הפקות · 1999', hx - 1.6, 2.0, back + 0.04, 0, '#1a1a1a', '#ff3b3b'); poster('REC ●', Rx - 0.04, 1.9, hz - 1.0, -Math.PI / 2, '#000', '#ff3b3b', 0.25); frame(hx - 1.6, 1.5, back + 0.02, 0, 0.4);
      act = { x: hx - 1.0, z: hz + 1.6 };
    },
    gili() {   // a tidy study: books floor to ceiling, a desk with the big calculator, the whiteboard, an armchair by the window
      shelf(hx - 2.2, back + 0.2, 0, 3.2, 2.2, ['#a83232', '#2f5d8a', '#d9b44a', '#3f7a4a', '#6b3f7a', '#e8e2d6']);
      add(new THREE.BoxGeometry(1.6, 1.0, 0.03), M('#f8f8f4'), hx + 1.6, 1.5, back + 0.02); sign('x² + y² = ₪', 0.2, hx + 1.6, 1.65, back + 0.04, 0, { bg: '#f8f8f4', fg: '#1f3f8a', fs: 48 }); sign('עודף = שילם − מחיר', 0.16, hx + 1.6, 1.32, back + 0.04, 0, { bg: '#f8f8f4', fg: '#a32020', fs: 44 });
      table(hx + 1.6, back + 1.3, 1.5, 0.7, 0.76, M('#8a6440', 0.55)); W.triggers.push({ id: 'calc', x: hx + 1.1, z: back + 2.0, r: 0.8, label: 'המחשבון של גילי' }); add(RB(0.32, 0.05, 0.44, 0.02), M('#2a2a2c'), hx + 1.3, 0.81, back + 1.3); chair(hx + 1.6, back + 2.0, Math.PI, M('#6b4a2b'));
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 6), M('#333'), hx + 2.1, 0.98, back + 1.2); add(new THREE.ConeGeometry(0.12, 0.14, 12, 1, true), M('#2f5d8a', 0.6, { emissive: '#ffd890', emissiveIntensity: 0.6, side: THREE.DoubleSide }), hx + 2.05, 1.2, back + 1.25);
      window_(Rx - 0.03, hz + 0.6, -Math.PI / 2); sofa(Rx - 0.7, hz + 0.6, -Math.PI / 2, '#6f7d3c', 1.0); rug(hx - 0.6, hz + 0.8, 2.6, 2.0, '#3a5a8a');
      table(hx - 0.8, hz + 0.9, 1.0, 0.6, 0.42, M('#6b4a2b')); poster('בגרות במתמטיקה: 100', hx - 2.2, 2.45, back + 0.04, 0, '#1e2e45', '#ffd23f', 0.22); frame(L + 0.02, 1.6, hz + 0.6, Math.PI / 2, 0.45); plant(L + 0.4, front - 0.5);
      act = { x: hx + 1.6, z: back + 2.6 };
    },
    shlompi() {   // a low, soft room in purple: floor cushions round a low table, tapestries, plants everywhere, the lava lamp
      for (const [dx, dz, c] of [[-1.2, 0, '#8a3a6a'], [1.2, 0, '#b05a8a'], [0, -1.1, '#d98a3a'], [0, 1.1, '#3a7a6a']]) { add(new THREE.CylinderGeometry(0.38, 0.42, 0.16, 18), M(c, 0.95), hx + dx, 0.08, hz - 0.2 + dz); }
      table(hx, hz - 0.2, 1.1, 1.1, 0.3, M('#5a3d2a', 0.7)); add(new THREE.CylinderGeometry(0.005, 0.005, 0.25, 4), M('#5a3a2a'), hx + 0.3, 0.45, hz - 0.3); add(new THREE.SphereGeometry(0.06, 8, 6), M('#d98a3a'), hx - 0.2, 0.36, hz - 0.1);
      for (const [x, ry, c] of [[L + 0.03, Math.PI / 2, '#d98a3a'], [Rx - 0.03, -Math.PI / 2, '#3a7a6a']]) { const t = add(new THREE.PlaneGeometry(2.2, 1.6), new THREE.MeshStandardMaterial({ map: fabricTex(c, 'rug'), roughness: 1 }), x, 1.4, hz - 0.5, ry); t.castShadow = false; }
      add(new THREE.CylinderGeometry(0.09, 0.12, 0.45, 12), M('#ff7ad9', 0.2, { emissive: '#ff3fb0', emissiveIntensity: 1.0, transparent: true, opacity: 0.85 }), Rx - 0.4, 0.95, back + 0.5); add(RB(0.5, 0.7, 0.5, 0.02), M('#5a3d2a'), Rx - 0.4, 0.35, back + 0.5); colAt(Rx - 0.4, back + 0.5, 0.28, 0.28);
      for (const [x, z, s] of [[L + 0.45, back + 0.45, 1.3], [hx - 1.5, back + 0.4, 0.9], [hx + 1.5, back + 0.4, 1.1], [L + 0.45, front - 0.5, 1], [Rx - 0.45, front - 0.6, 1.2], [Rx - 0.5, hz + 0.6, 0.8]]) plant(x, z, s, ['#3f7a3a', '#2f6a4a', '#5a8a3a'][Math.floor(s * 10) % 3]);
      poster('קארמה', hx, 2.0, back + 0.04, 0, '#4a2a6a', '#ff9ff3', 0.4); frame(hx - 0.9, 1.5, back + 0.02, 0, 0.4); frame(hx + 0.9, 1.5, back + 0.02, 0, 0.4);
      act = { x: hx, z: hz + 1.4 };
    },
    rico() {   // a dark-blue music den: CD towers, a big stereo with speakers, the PC with the burner, band posters, a beanbag
      for (let t = 0; t < 4; t++) { add(new THREE.BoxGeometry(0.22, 1.6, 0.22), M('#202020'), L + 0.3, 0.8, back + 0.5 + t * 0.4); for (let k = 0; k < 26; k++) add(new THREE.BoxGeometry(0.16, 0.012, 0.14), M(['#c0c0c8', '#ffd23f', '#3a7ad9', '#e8e2d6', '#d0402a'][(k + t) % 5]), L + 0.3, 0.12 + k * 0.057, back + 0.5 + t * 0.4); }
      col(L, back + 0.3, L + 0.5, back + 1.9);
      add(RB(1.4, 0.5, 0.4, 0.03), M('#1a1a1a'), hx, 0.25, back + 0.3); add(RB(0.9, 0.2, 0.32, 0.02), M('#c0c0c8', 0.3, { metalness: 0.5 }), hx, 0.62, back + 0.32); col(hx - 0.75, back, hx + 0.75, back + 0.55);
      for (const k of [-1, 1]) { add(RB(0.42, 1.0, 0.36, 0.03), M('#151515'), hx + k * 1.15, 0.5, back + 0.3); add(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 20).rotateX(Math.PI / 2), M('#333'), hx + k * 1.15, 0.65, back + 0.49); add(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 16).rotateX(Math.PI / 2), M('#333'), hx + k * 1.15, 0.28, back + 0.49); colAt(hx + k * 1.15, back + 0.3, 0.25, 0.22); }
      table(Rx - 1.0, hz - 0.3, 1.3, 0.65, 0.76, M('#5a5a62', 0.5)); W.triggers.push({ id: 'pc', x: Rx - 1.0, z: hz + 0.45, r: 0.85, label: 'מחשב (ICQ)' }); add(RB(0.45, 0.38, 0.4, 0.03), M('#e8e2d6'), Rx - 1.0, 1.0, hz - 0.45); add(new THREE.PlaneGeometry(0.36, 0.28), M('#103050', 0.3, { emissive: '#2a6ad9', emissiveIntensity: 0.8 }), Rx - 1.0, 1.02, hz - 0.24); add(RB(0.42, 0.12, 0.4, 0.02), M('#d6d0c0'), Rx - 0.55, 0.85, hz - 0.35); chair(Rx - 1.0, hz + 0.4, Math.PI, M('#333'));
      add(new THREE.SphereGeometry(0.55, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), M('#c0392b', 0.95), hx - 1.2, 0.35, hz + 1.2); colAt(hx - 1.2, hz + 1.2, 0.5, 0.5);
      rug(hx - 0.6, hz + 0.6, 2.4, 1.8, '#3a4a66');
      poster('צריבות ריקו · 10 ₪', hx, 1.95, back + 0.04, 0, '#101820', '#9fc3d9'); poster('משינה', L + 0.04, 1.95, hz + 1.2, Math.PI / 2, '#d0402a', '#fff', 0.28); poster('אתניקס', Rx - 0.04, 1.95, hz + 1.4, -Math.PI / 2, '#ffd23f', '#101820', 0.28); frame(hx - 2.4, 1.6, back + 0.02, 0, 0.4);
      act = { x: Rx - 1.0, z: hz + 1.2 };
    },
    idan() {   // a numbers man's room: a desk with the PC and charts, a chess table, files, a reading armchair
      add(new THREE.BoxGeometry(1.5, 0.95, 0.03), M('#f2f2ee'), hx + 1.6, 1.55, back + 0.02); for (let k = 0; k < 6; k++) add(new THREE.BoxGeometry(0.16, 0.1 + k * 0.1, 0.02), M(k === 5 ? '#d94a2f' : '#2f7ad9'), hx + 1.15 + k * 0.19, 1.15 + (0.1 + k * 0.1) / 2, back + 0.05);
      table(hx + 1.6, back + 1.0, 1.5, 0.7, 0.76, M('#8a6440', 0.55)); W.triggers.push({ id: 'pc', x: hx + 1.6, z: back + 1.75, r: 0.85, label: 'מחשב (ICQ)' }); add(RB(0.45, 0.38, 0.4, 0.03), M('#e8e2d6'), hx + 1.6, 1.0, back + 0.85); add(new THREE.PlaneGeometry(0.36, 0.28), M('#103050', 0.3, { emissive: '#3a9a5a', emissiveIntensity: 0.8 }), hx + 1.6, 1.02, back + 1.06); chair(hx + 1.6, back + 1.7, Math.PI, M('#333'));
      table(hx - 1.4, hz + 0.4, 0.8, 0.8, 0.7, M('#5a3d24')); const cb = add(new THREE.PlaneGeometry(0.6, 0.6), new THREE.MeshStandardMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? '#2b2118' : '#efe2c8'; x.fillRect(i * 8, j * 8, 8, 8); } const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t; })() }), hx - 1.4, 0.73, hz + 0.4); cb.rotation.x = -Math.PI / 2;
      chair(hx - 1.4, hz - 0.3, 0, M('#6b4a2b')); chair(hx - 1.4, hz + 1.1, Math.PI, M('#6b4a2b'));
      for (let k = 0; k < 3; k++) add(RB(0.5, 1.3, 0.6, 0.02), M('#8a8f96', 0.4, { metalness: 0.3 }), L + 0.32, 0.65, back + 0.5 + k * 0.62); col(L, back, L + 0.62, back + 2.0);
      sofa(Rx - 0.7, front - 1.4, -Math.PI / 2, '#50565f', 1.0); window_(hx - 1.5, back + 0.03, 0); lamp(Rx - 0.5, front - 0.4);
      poster('סטטיסטית, יהיה בסדר', hx - 1.4, 2.45, back + 0.04, 0, '#1d2b45', '#7fc8ff', 0.22); frame(Rx - 0.02, 1.7, hz - 0.8, -Math.PI / 2, 0.45);
      act = { x: hx - 1.4, z: hz + 1.8 };
    },
    atias() {   // the kitchen is the heart: counter and stove along the back, the big fridge, a dining table, cereal everywhere
      add(RB(4.0, 0.9, 0.62, 0.02), M('#c9b58f', 0.5), hx + 0.6, 0.45, back + 0.32); add(RB(4.05, 0.04, 0.66, 0.01), M('#e8e2d6', 0.3), hx + 0.6, 0.92, back + 0.32); col(hx - 1.45, back, hx + 2.65, back + 0.66);
      for (const k of [0, 1]) add(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 16), M('#222'), hx + 1.6 + k * 0.35, 0.95, back + 0.3);
      add(RB(4.0, 0.7, 0.35, 0.02), M('#b8a37c', 0.5), hx + 0.6, 1.85, back + 0.18);
      add(RB(0.8, 1.8, 0.66, 0.05), M('#eeeeea', 0.3), Rx - 0.45, 0.9, back + 0.36); col(Rx - 0.85, back, Rx, back + 0.72); W.triggers.push({ id: 'fridge', x: Rx - 0.5, z: back + 1.3, r: 0.9, label: 'לפתוח את המקרר', who }); for (const y of [1.2, 0.5]) add(new THREE.BoxGeometry(0.03, 0.3, 0.03), M('#999'), Rx - 0.75, y, back + 0.7);
      for (let k = 0; k < 7; k++) add(new THREE.BoxGeometry(0.22, 0.32, 0.08), M(['#e8c23a', '#d0402a', '#3a7ad9'][k % 3]), hx - 1.2 + k * 0.3, 1.1, back + 0.22);
      add(RB(0.5, 0.3, 0.35, 0.03), M('#e8e2d6'), hx - 0.9, 1.07, back + 0.4); add(new THREE.PlaneGeometry(0.3, 0.2), M('#111'), hx - 0.95, 1.07, back + 0.58);
      table(hx + 0.3, hz + 0.7, 1.6, 0.9, 0.76, M('#8a6440', 0.55)); for (const [a, b, r] of [[-0.45, -0.7, 0], [0.45, -0.7, 0], [-0.45, 0.7, Math.PI], [0.45, 0.7, Math.PI]]) chair(hx + 0.3 + a, hz + 0.7 + b, r, M('#6b4a2b'));
      for (let k = 0; k < 3; k++) add(new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M(['#3a6ea5', '#d0402a', '#e8c23a'][k], 0.4, { side: THREE.DoubleSide }), hx - 0.2 + k * 0.5, 0.88, hz + 0.6);
      sofa(L + 0.6, hz + 0.9, Math.PI / 2, '#7a5a3a', 1.8); add(RB(1.2, 0.5, 0.45, 0.03), M('#3b2a1c', 0.7), Rx - 0.5, 0.25, hz + 0.9, -Math.PI / 2); colAt(Rx - 0.5, hz + 0.9, 0.3, 0.65);   // the low stand under the projector's wall (the PS2 sits on it)
      poster('ארוחת בוקר של אלופים', hx - 2.4, 1.9, back + 0.04, 0, '#7a1f1f', '#ffd23f', 0.24); frame(L + 0.02, 1.7, hz - 1.0, Math.PI / 2, 0.45); window_(hx - 2.6, back + 0.03, 0);
      act = { x: hx + 0.3, z: hz - 0.6 };
    },
    sagy() {   // a Givati soldier's room: the field bed, the kitbag, the beret on its hook, boots, and the gel corner for the spikes
      const ol = M('#5a5f3a', 0.8);
      add(RB(0.9, 0.35, 2.0, 0.03), M('#4a4f30', 0.9), L + 0.6, 0.35, hz - 1.0); W.triggers.push({ id: 'bed', x: L + 1.45, z: hz - 1.0, r: 1.0, label: 'לנוח על מיטת השדה', seat: { x: L + 0.7, z: hz - 1.0, ry: Math.PI / 2 } }); for (const [a, b] of [[-0.4, -0.95], [0.4, -0.95], [0.4, 0.95], [-0.4, 0.95]]) add(new THREE.BoxGeometry(0.04, 0.35, 0.04), M('#333'), L + 0.6 + a, 0.17, hz - 1.0 + b); add(RB(0.6, 0.12, 0.4, 0.05), M('#e8e2d6'), L + 0.6, 0.58, hz - 1.8); colAt(L + 0.6, hz - 1.0, 0.5, 1.05);
      add(new THREE.CapsuleGeometry(0.28, 0.7, 6, 12), ol, L + 0.5, 0.3, hz + 0.9).rotation.z = Math.PI / 2;   // the kitbag
      add(new THREE.CylinderGeometry(0.16, 0.15, 0.05, 18), M('#7a1f3d', 0.8), L + 0.04, 1.7, hz - 1.0).rotation.z = Math.PI / 2;   // the beret on its hook
      for (const k of [0, 1]) add(RB(0.13, 0.22, 0.3, 0.04), M('#2a1f17', 0.5), L + 1.3 + k * 0.18, 0.11, hz + 1.5);
      add(new THREE.PlaneGeometry(1.2, 0.8), M('#7a1f3d'), hx, 1.9, back + 0.03); sign('גבעתי', 0.22, hx, 1.9, back + 0.04, 0, { bg: '#7a1f3d', fg: '#fff', fs: 60 });
      add(RB(1.4, 0.8, 0.5, 0.02), M('#8a6440'), hx + 2.6, 0.4, back + 0.3); colAt(hx + 2.6, back + 0.3, 0.75, 0.3); add(new THREE.PlaneGeometry(0.9, 1.0), M('#cfe3ea', 0.05, { metalness: 0.7 }), hx + 2.6, 1.45, back + 0.03);
      for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 12), M(['#2fd6ff', '#7dff2f', '#ff4fd8'][k % 3], 0.2), hx + 2.15 + k * 0.22, 0.84, back + 0.35);
      sign('ספייקים זה לא תספורת. זה אופי.', 0.14, hx + 2.6, 2.1, back + 0.04, 0, { bg: '#111', fg: '#ffd23f', fs: 40 });
      table(hx - 0.5, hz + 0.9, 1.1, 0.7, 0.75, M('#6b4a2b')); chair(hx - 0.5, hz + 1.5, Math.PI, M('#333')); tv(Rx - 0.5, hz + 0.3, -Math.PI / 2); frame(Rx - 0.02, 1.7, hz - 1.6, -Math.PI / 2, 0.45);
      act = { x: hx + 2.6, z: back + 1.3 };
    },
    pesach() {   // Arie's home gym: a squat rack, a bench, dumbbells, protein tubs and the leg-day posters
      const iron = M('#2a2c30', 0.35, { metalness: 0.7 });
      for (const sx of [-0.7, 0.7]) add(new THREE.BoxGeometry(0.08, 2.2, 0.08), iron, hx + sx, 1.1, back + 1.0); for (const sx of [-0.7, 0.7]) add(new THREE.BoxGeometry(0.08, 2.2, 0.08), iron, hx + sx, 1.1, back + 0.3); add(new THREE.BoxGeometry(1.5, 0.08, 0.8), iron, hx, 2.2, back + 0.65);
      { const bar = add(new THREE.CylinderGeometry(0.02, 0.02, 2.0, 8), M('#c8ccd0', 0.2, { metalness: 0.95 }), hx, 1.45, back + 1.0); bar.rotation.z = Math.PI / 2; for (const s of [-1, 1]) for (const k of [0, 1, 2]) { const p = add(new THREE.CylinderGeometry(0.22 - k * 0.03, 0.22 - k * 0.03, 0.05, 20), iron, hx + s * (0.8 + k * 0.06), 1.45, back + 1.0); p.rotation.z = Math.PI / 2; } }
      colAt(hx, back + 0.65, 0.85, 0.5);
      W.triggers.push({ id: 'gym', x: hx, z: back + 1.75, r: 0.9, label: '💪 להתאמן בסקוואט ראק', face: Math.PI });
      add(RB(0.36, 0.1, 1.3, 0.03), M('#c1121f', 0.6), hx - 2.4, 0.45, hz - 0.4); add(new THREE.BoxGeometry(0.08, 0.42, 0.08), iron, hx - 2.4, 0.21, hz - 0.9); add(new THREE.BoxGeometry(0.08, 0.42, 0.08), iron, hx - 2.4, 0.21, hz + 0.1); colAt(hx - 2.4, hz - 0.4, 0.25, 0.7);
      add(RB(1.8, 0.05, 0.4, 0.01), iron, Rx - 0.3, 0.45, hz, Math.PI / 2); for (let k = 0; k < 6; k++) { const z = hz - 0.75 + k * 0.3; const db = add(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6), iron, Rx - 0.3, 0.55, z); db.rotation.z = Math.PI / 2; for (const s of [-1, 1]) { const q = add(new THREE.CylinderGeometry(0.05 + k * 0.008, 0.05 + k * 0.008, 0.06, 10), iron, Rx - 0.3 + s * 0.12, 0.55, z); q.rotation.z = Math.PI / 2; } } colAt(Rx - 0.3, hz, 0.3, 0.95);
      for (let k = 0; k < 3; k++) { add(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 16), M(['#1a1a1a', '#e8e2d6', '#c1121f'][k], 0.4), L + 0.3 + k * 0.3, 0.95, back + 0.3); }
      add(RB(1.2, 0.8, 0.45, 0.02), M('#5a5a62'), L + 0.6, 0.4, back + 0.3); colAt(L + 0.6, back + 0.3, 0.65, 0.28);
      add(new THREE.PlaneGeometry(1.8, 1.8), M('#cfe3ea', 0.05, { metalness: 0.7 }), L + 0.03, 1.3, hz + 0.6, Math.PI / 2);
      poster('יום רגליים', hx - 2.2, 2.1, back + 0.04, 0, '#c1121f', '#fff', 0.34); poster('לא מדלגים על רגליים', Rx - 0.04, 2.1, hz + 1.6, -Math.PI / 2, '#111', '#ffd23f', 0.22);
      { const m = add(new THREE.BoxGeometry(2.0, 0.03, 1.2), M('#1a1a1e', 0.9), hx, 0.015, hz + 1.2); m.castShadow = false; }
      sofa(hx + 1.6, front - 0.9, Math.PI, '#3a3d42', 1.6); frame(Rx - 0.02, 1.7, hz - 1.6, -Math.PI / 2, 0.45);
      act = { x: hx, z: back + 2.0 };
    },
    omer() {   // Omer's living room in Amishav: a little dance floor, speakers, the narghile corner and the photo with Yaron
      for (const s of [-1, 1]) { add(RB(0.5, 1.1, 0.42, 0.02), M('#151517'), hx + s * 2.6, 0.55, back + 0.3); colAt(hx + s * 2.6, back + 0.3, 0.28, 0.24); }
      const ball = add(new THREE.IcosahedronGeometry(0.22, 1), new THREE.MeshStandardMaterial({ color: '#e8e8ef', metalness: 1, roughness: 0.15, flatShading: true }), hx, 2.35, hz - 0.3); ball.castShadow = false;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const t = add(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshStandardMaterial({ color: '#111', emissive: ['#ff2fd0', '#2fd6ff', '#7dff2f'][(i + j + 3) % 3], emissiveIntensity: 0.5 }), hx + i, 0.035, hz - 0.3 + j); t.rotation.x = -Math.PI / 2; t.castShadow = false; }
      sofa(L + 0.6, hz + 0.4, Math.PI / 2, '#d0402a', 2.0);
      { const nx = L + 1.5, nz = hz + 1.9; add(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#2a6f5a', roughness: 0.1, transmission: 0.4, transparent: true, opacity: 0.8 }), nx, 0.17, nz); add(new THREE.CylinderGeometry(0.025, 0.035, 0.55, 8), M('#c9a24a', 0.3, { metalness: 0.9 }), nx, 0.58, nz); add(new THREE.CylinderGeometry(0.07, 0.04, 0.07, 12), M('#6b3a1e'), nx, 0.89, nz); add(new THREE.SphereGeometry(0.03, 6, 4), new THREE.MeshStandardMaterial({ color: '#ff5a1f', emissive: '#ff3a0f', emissiveIntensity: 2 }), nx, 0.94, nz); colAt(nx, nz, 0.18, 0.18); }
      poster('רק אני, אתה וירון', hx, 2.05, back + 0.04, 0, '#2a1a3a', '#ff9ff3', 0.36); frame(hx - 1.0, 1.55, back + 0.02, 0, 0.45); frame(hx + 1.0, 1.55, back + 0.02, 0, 0.45);
      sign('עמישב ביבי', 0.2, Rx - 0.04, 1.9, hz - 1.2, -Math.PI / 2, { bg: '#111', fg: '#4dd0e1', fs: 48 });
      table(Rx - 1.2, hz + 1.4, 1.0, 0.7, 0.45, M('#2a2a2c')); window_(L + 0.03, hz - 1.6, Math.PI / 2);
      act = { x: hx, z: hz + 1.0 };
    },
    sapo() {   // Sapo's unit in the yard: one room with a bed, a kitchenette with the shakshuka pan on the fire, and his capoeira corner
      add(RB(1.0, 0.4, 2.0, 0.05), M('#e8e2d6', 0.9), L + 0.65, 0.2, back + 1.2); add(RB(1.02, 0.08, 1.4, 0.02), new THREE.MeshStandardMaterial({ map: fabricTex('#2f7d3b', 'stripes'), roughness: 1 }), L + 0.65, 0.42, back + 1.4); colAt(L + 0.65, back + 1.2, 0.55, 1.05); W.triggers.push({ id: 'bed', x: L + 1.5, z: back + 1.4, r: 1.0, label: 'לנוח על המיטה', seat: { x: L + 0.75, z: back + 1.4, ry: Math.PI / 2 } });
      add(RB(2.6, 0.9, 0.6, 0.02), M('#d8cdb4', 0.5), hx + 1.8, 0.45, back + 0.32); add(RB(2.65, 0.04, 0.64, 0.01), M('#efe8d8', 0.3), hx + 1.8, 0.92, back + 0.32); col(hx + 0.45, back, hx + 3.15, back + 0.65);
      add(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 16), M('#222'), hx + 1.4, 0.95, back + 0.3); add(new THREE.CylinderGeometry(0.16, 0.14, 0.05, 20), M('#2a2a2a', 0.4, { metalness: 0.5 }), hx + 1.4, 0.99, back + 0.3);
      add(new THREE.CylinderGeometry(0.14, 0.14, 0.01, 20), M('#c1121f', 0.6), hx + 1.4, 1.02, back + 0.3); for (let k = 0; k < 3; k++) add(new THREE.SphereGeometry(0.035, 10, 8), M('#ffd23f', 0.4), hx + 1.33 + k * 0.07, 1.03, back + 0.26 + (k % 2) * 0.07);
      add(new THREE.SphereGeometry(0.02, 6, 4), new THREE.MeshStandardMaterial({ color: '#3a7aff', emissive: '#3a7aff', emissiveIntensity: 2 }), hx + 1.4, 0.955, back + 0.3);
      add(RB(0.6, 1.4, 0.55, 0.03), M('#eeeeea', 0.3), Rx - 0.35, 0.7, back + 0.32); colAt(Rx - 0.35, back + 0.32, 0.32, 0.3); W.triggers.push({ id: 'fridge', x: Rx - 0.4, z: back + 1.2, r: 0.9, label: 'לפתוח את המקרר', who });
      for (let k = 0; k < 6; k++) add(new THREE.CylinderGeometry(0.07, 0.06, 0.18, 10), M(['#e8c23a', '#c1121f', '#3a7ad9'][k % 3]), hx + 0.7 + k * 0.18, 1.2, back + 0.15);
      sign('שקשוקה?!', 0.2, hx + 1.8, 1.7, back + 0.04, 0, { bg: '#c1121f', fg: '#fff', fs: 60 });
      for (let k = 0; k < 2; k++) { const b = add(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 6), M('#8a5a2a'), L + 0.2, 0.8, hz + 0.6 + k * 0.5); b.rotation.x = 0.12; add(new THREE.SphereGeometry(0.1, 12, 8), M('#c9a060'), L + 0.22, 0.3, hz + 0.55 + k * 0.5); }
      add(new THREE.TorusGeometry(0.16, 0.03, 8, 20), M('#c9a060'), L + 0.04, 1.6, hz + 1.8, Math.PI / 2); W.triggers.push({ id: 'berimbau', x: L + 0.9, z: hz + 0.8, r: 0.9, label: 'לנגן בברימבאו' });
      poster('קפוארה · אשה!', L + 0.04, 2.05, hz + 1.2, Math.PI / 2, '#2f7d3b', '#ffd23f', 0.24);
      tv(hx - 1.0, front - 0.9, Math.PI); add(new THREE.CylinderGeometry(0.45, 0.45, 0.32, 16), M('#2f7d3b', 0.95), hx - 1.0, 0.16, hz + 0.3); frame(Rx - 0.02, 1.6, hz + 0.6, -Math.PI / 2, 0.45);
      const r = add(new THREE.RingGeometry(0.9, 1.0, 40), M('#ffd23f', 0.9), hx + 0.8, 0.035, hz + 0.9); r.rotation.x = -Math.PI / 2; r.castShadow = false;
      act = { x: hx + 0.8, z: hz + 0.9 };
    },
  };
  (build[who] || build.gili)();
  homeExtras(scene, W, who, hx, hz, w, d, sign, name);
  const WR = { cogumelo: [Rx - 0.35, front - 0.9, -Math.PI / 2], shimesh: [Rx - 0.35, hz + 0.6, -Math.PI / 2], gili: [L + 0.35, hz - 0.6, Math.PI / 2], shlompi: [L + 0.35, hz + 1.6, Math.PI / 2], rico: [L + 0.35, hz + 2.3, Math.PI / 2], idan: [L + 0.35, hz + 1.6, Math.PI / 2], atias: [Rx - 0.35, hz - 1.6, -Math.PI / 2], sagy: [L + 0.35, hz + 2.0, Math.PI / 2], pesach: [hx + 2.6, back + 0.35, 0], omer: [Rx - 0.35, hz + 0.4, -Math.PI / 2], sapo: [Rx - 0.35, hz - 0.8, -Math.PI / 2] }[who];
  if (WR) wardrobe(scene, W, WR[0], WR[1], WR[2], who, name);
  const TH = HOME_THEME[who] || HOME_THEME.gili;
  W.triggers.push({ id: 'hm_' + who, x: act.x, z: act.z, r: 1.7, label: TH.label, game: TH.game });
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
  for (const k of [-1.1, 1.1]) seatTrig(W, sx + k, sz + 0.05, 0);
  col(sx - 1.95, sz - 0.55, sx + 1.95, sz + 0.5);
  // --- rug + coffee table with sunflower seeds, a cola bottle and backgammon ---
  add(new THREE.PlaneGeometry(3.2, 2.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: fabricTex('#8e3b2a', 'rug'), roughness: 1 }), sx, 0.03, zz - 1.4, 0, false);
  const woodM = new THREE.MeshStandardMaterial({ map: woodTex('#6b4526'), roughness: 0.55 });
  add(RB(1.4, 0.06, 0.7, 0.02), woodM, sx, 0.44, zz - 1.55); for (const a of [-1, 1]) for (const b of [-1, 1]) add(new THREE.CylinderGeometry(0.03, 0.025, 0.42, 8), woodM, sx + a * 0.62, 0.21, zz - 1.55 + b * 0.28);
  col(sx - 0.72, zz - 1.92, sx + 0.72, zz - 1.18);
  const bowl = add(new THREE.SphereGeometry(0.16, 16, 8, 0, 7, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d9d4c8', roughness: 0.3, side: THREE.DoubleSide }), sx - 0.3, 0.63, zz - 1.55);   // a bowl (the lower half of a sphere, open side up)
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
  const scr = add(scrG, new THREE.MeshStandardMaterial({ color: '#0d1a24', emissive: '#7fb6ff', emissiveIntensity: 0.9, roughness: 0.05 }), tvx - 0.15, 0.95, tvz - 0.23, Math.PI, false); W.tvScreen = { material: { color: scr.material.emissive } }; W.triggers.push({ id: 'tv', x: tvx - 0.15, z: tvz - 1.5, r: 1.0, label: 'לראות טלוויזיה', screen: scr, face: 0 });
  const tvGlow = new THREE.PointLight('#8fb8ff', 2.5, 4, 1.5); tvGlow.position.set(tvx - 0.15, 1.0, tvz - 0.5); scene.add(tvGlow); W.tvGlow = tvGlow;
  // --- the game console on the VCR, two pads on the rug, snacks on the table and the narghile by the sofa ---
  { const grey = new THREE.MeshStandardMaterial({ color: '#b9b8bd', roughness: 0.45 }), dark = new THREE.MeshStandardMaterial({ color: '#55555c', roughness: 0.5 });
    add(RB(0.32, 0.07, 0.26, 0.012), grey, tvx + 0.35, 0.73, tvz - 0.05); add(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 20), dark, tvx + 0.3, 0.772, tvz - 0.03);   // the lid
    for (const [k, b] of [[0, '#c33'], [1, '#2a5']]) add(new THREE.BoxGeometry(0.02, 0.012, 0.02), new THREE.MeshStandardMaterial({ color: b, emissive: b, emissiveIntensity: k ? 0.8 : 0 }), tvx + 0.45 + k * 0.03, 0.77, tvz - 0.17);
    const pad = (x, z, ry) => { const g = new THREE.Group(); g.position.set(x, 0.045, z); g.rotation.y = ry; scene.add(g);
      const body = new THREE.Mesh(RB(0.15, 0.03, 0.07, 0.012), grey); g.add(body); for (const sx of [-1, 1]) { const h = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.05, 4, 8), grey); h.rotation.x = Math.PI / 2; h.position.set(sx * 0.055, -0.005, -0.04); g.add(h); }
      for (const [bx, bz, c] of [[0.04, 0, '#2a8'], [0.055, 0.012, '#c44'], [0.025, 0.012, '#c4a'], [0.04, 0.024, '#48c']]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 8), new THREE.MeshStandardMaterial({ color: c })); b.position.set(bx, 0.017, bz - 0.012); g.add(b); }
      const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0.04), new THREE.Vector3(0.1, -0.02, 0.4), new THREE.Vector3(-0.1, -0.02, 0.8), new THREE.Vector3(0.05, 0.5, 1.1)]), 16, 0.004, 4), dark); g.add(cable); };
    pad(tvx - 0.35, tvz - 1.25, 0.25); pad(tvx + 0.35, tvz - 1.3, -0.3);
    W.triggers.push({ id: 'do', x: tvx + 0.85, z: tvz - 1.35, r: 0.8, face: -0.35, label: '🎮 לשחק בפלייסטיישן', act: { emote: 'pad', dur: 5, toast: ['🎮 פיפא 2000: ניצחת את אטיאס 3:1. הוא טוען שהשלט דפוק.', '🎮 טקן: ברק לחץ על כל הכפתורים ביחד וניצח. שוב.', '🎮 קראש: הגעת לשלב 5. שימש מצלם את המסך.', '🎮 ווינינג אילבן: הפסדת לעידן. "סטטיסטית זה היה צפוי".', '🎮 מוטו רייסר: קידר לקח את השלט. לפי סעיף 3.'] } });
    // the snacks on the coffee table: a bag of seeds, peanut puffs, crisps, a bowl of crisps and a bottle of cola
    const bag = (x, z, ry, bg, fg, text, w = 0.18, h = 0.24) => { const c = document.createElement('canvas'); c.width = 128; c.height = 170; const q = c.getContext('2d'); q.fillStyle = bg; q.fillRect(0, 0, 128, 170); q.fillStyle = fg; q.font = 'bold 34px Rubik, Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.direction = 'rtl'; q.fillText(text, 64, 70); q.fillStyle = 'rgba(255,255,255,.35)'; q.fillRect(0, 120, 128, 12);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.2 }); const o = add(RB(w, h, 0.05, 0.02), m, x, 0.47 + 0.02, z, ry); o.rotation.x = -Math.PI / 2 + 0.15; return o; };
    bag(sx - 0.55, zz - 1.4, 0.3, '#ffcf1a', '#7a3a00', 'גרעינים'); bag(sx + 0.05, zz - 1.36, -0.2, '#ffde00', '#c8102e', 'במבה'); bag(sx + 0.55, zz - 1.62, 0.5, '#e4002b', '#ffe600', 'ביסלי', 0.16, 0.22);
    const cb = add(new THREE.SphereGeometry(0.11, 14, 8, 0, 7, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f2efe8', roughness: 0.3, side: THREE.DoubleSide }), sx + 0.3, 0.58, zz - 1.72);
    for (let k = 0; k < 9; k++) add(new THREE.SphereGeometry(0.025, 6, 4).scale(1.4, 0.35, 1), new THREE.MeshStandardMaterial({ color: '#e8b84a', roughness: 0.6 }), sx + 0.3 + Math.cos(k * 2.3) * 0.05, 0.585 + (k % 3) * 0.008, zz - 1.72 + Math.sin(k * 2.3) * 0.05);
    for (let k = 0; k < 14; k++) add(new THREE.SphereGeometry(0.008, 4, 3).scale(1.6, 0.6, 1), new THREE.MeshStandardMaterial({ color: '#3a3226' }), sx - 0.1 + Math.cos(k * 1.7) * 0.25, 0.475, zz - 1.5 + Math.sin(k * 2.9) * 0.15, false);   // seed shells
    W.triggers.push({ id: 'do', x: sx + 0.95, z: zz - 1.15, r: 0.75, face: -2.2, label: '🍿 לנשנש מהשולחן', act: { emote: 'reach', dur: 1.6, power: 12, toast: ['🌻 פיצחת חצי שקית גרעינים. הקליפות על הרצפה של ורדה.', '🥜 במבה. קלאסיקה.', '🍟 ביסלי גריל. אטיאס כבר מסתכל עליך.'] } });
    // the narghile at the end of the sofa
    const nx = sx + 2.35, nz = sz + 0.35, glassM = new THREE.MeshPhysicalMaterial({ color: '#3a7ad0', roughness: 0.08, transmission: 0.45, transparent: true, opacity: 0.8 }), brass = new THREE.MeshStandardMaterial({ color: '#c9a24a', roughness: 0.3, metalness: 0.85 });
    add(new THREE.SphereGeometry(0.17, 18, 12), glassM, nx, 0.17, nz); add(new THREE.CylinderGeometry(0.025, 0.04, 0.55, 10), brass, nx, 0.58, nz); add(new THREE.CylinderGeometry(0.11, 0.11, 0.015, 14), brass, nx, 0.72, nz);
    add(new THREE.CylinderGeometry(0.06, 0.04, 0.08, 12), new THREE.MeshStandardMaterial({ color: '#7a3b22', roughness: 0.8 }), nx, 0.92, nz); const coal = add(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshStandardMaterial({ color: '#ff5a1a', emissive: '#ff4a0a', emissiveIntensity: 1.6 }), nx, 0.98, nz);
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(nx + 0.05, 0.5, nz), new THREE.Vector3(nx + 0.35, 0.15, nz + 0.2), new THREE.Vector3(nx - 0.2, 0.04, nz + 0.55), new THREE.Vector3(nx - 0.5, 0.45, nz + 0.25)]), 24, 0.012, 6), new THREE.MeshStandardMaterial({ color: '#2a5a3a', roughness: 0.6 }), 0, 0, 0);
    W.colliders.push({ x0: nx - 0.2, z0: nz - 0.2, x1: nx + 0.2, z1: nz + 0.2, tag: 'lm' }); W.zulaCoal = coal;
    W.triggers.push({ id: 'do', x: nx - 0.1, z: nz + 0.85, r: 0.75, face: Math.PI, label: '💨 נרגילה בזולה', act: { emote: 'bong', dur: 3.6, puff: 1, haze: 8, toast: ['💨 תפוח כפול. ברק: "תנשוף לכיוון החלון, אמא שלי!"', '💨 ענבים ונענע. הזולה מתמלאת ענן.'] } }); }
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
  add(RB(2.0, 0.22, 1.4, 0.08), new THREE.MeshStandardMaterial({ color: '#ece6d6', roughness: 0.95 }), zx + 3.6, 0.11, zz + 1.6); W.triggers.push({ id: 'bed', x: zx + 3.6, z: zz + 2.6, r: 1.0, label: 'לשכב על המזרן', seat: { x: zx + 3.6, z: zz + 1.6, ry: Math.PI }, low: true });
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
  wardrobe(scene, W, zx + 4.62, zz + 3.0, -Math.PI / 2, 'barak', 'ברק');
}

// every home has its music coming out of a real stereo: a small hi-fi tower by a wall, in a free spot (placed after all the
// furniture, so it never ends up inside a cupboard). Walk up to it to change the disc or switch it off.
export function placeStereos(scene, W) {
  const M = (c, r = 0.5, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o });
  W.stereos = {};
  for (const H of W.homeRects || []) {
    const { k, hx, hz, w, d } = H; const L = hx - w / 2, Rx = hx + w / 2, back = hz - d / 2, front = hz + d / 2;
    if (k === 'h_rico') { W.stereos[k] = { x: hx, z: back + 0.3 }; continue; }   // Rico has his big stereo already
    const free = (x, z, r) => !W.colliders.some(b => b.tag !== 'in' && x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) && !W.triggers.some(t => Math.hypot(t.x - x, t.z - z) < 1.1);
    const C = [];
    for (let f = 0.25; f <= 0.75; f += 0.125) { C.push([L + 0.3, back + d * f, Math.PI / 2]); C.push([Rx - 0.3, back + d * f, -Math.PI / 2]); C.push([L + w * f, back + 0.3, 0]); }
    C.sort((a, b) => Math.abs(a[1] - hz) - Math.abs(b[1] - hz));
    const spot = C.find(([x, z, r]) => free(x, z, 0.62) && free(x + Math.sin(r) * 0.85, z + Math.cos(r) * 0.85, 0.35)); if (!spot) continue;
    const [x, z, ry] = spot; const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const p = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    p(new THREE.BoxGeometry(0.46, 0.5, 0.36), M('#4a3524', 0.7), 0, 0.25, 0);                     // the little cabinet
    for (const [y, c] of [[0.58, '#1c1c1e'], [0.7, '#242427'], [0.82, '#1c1c1e']]) p(new THREE.BoxGeometry(0.42, 0.11, 0.3), M(c, 0.35, { metalness: 0.4 }), 0, y, 0);   // tuner, tape deck, CD
    p(new THREE.PlaneGeometry(0.16, 0.04), new THREE.MeshStandardMaterial({ color: '#103010', emissive: '#39ff8a', emissiveIntensity: 1.2 }), 0.08, 0.6, 0.151);   // the display
    for (const s of [-1, 1]) { p(new THREE.BoxGeometry(0.24, 0.42, 0.22), M('#151517', 0.6), s * 0.42, 0.21, 0.02); p(new THREE.CylinderGeometry(0.07, 0.07, 0.01, 18).rotateX(Math.PI / 2), M('#333', 0.8), s * 0.42, 0.25, 0.135); }
    { const side = Math.abs(Math.sin(ry)) > 0.5, a = side ? 0.3 : 0.6, b = side ? 0.6 : 0.3; W.colliders.push({ x0: x - a, z0: z - b, x1: x + a, z1: z + b, tag: 'lm' }); }
    W.stereos[k] = { x, z };
    W.triggers.push({ id: 'hifi', home: k, x: x + Math.sin(ry) * 0.85, z: z + Math.cos(ry) * 0.85, r: 0.9, label: '📻 סטריאו: להחליף דיסק / לכבות' });
  }
  for (const H of W.homeRects || []) {
    if (W.triggers.some(t => (t.id === 'fridge' || t.id === 'minifridge') && Math.abs(t.x - H.hx) < H.w / 2 && Math.abs(t.z - H.hz) < H.d / 2)) continue;
    const { hx, hz, w, d } = H; const L = hx - w / 2, Rx = hx + w / 2, back = hz - d / 2;
    const free = (x, z, r) => !W.colliders.some(b => b.tag !== 'in' && x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) && !W.triggers.some(t => Math.hypot(t.x - x, t.z - z) < 1.0);
    const C = []; for (let f = 0.2; f <= 0.8; f += 0.1) { C.push([L + 0.3, back + d * f, Math.PI / 2]); C.push([Rx - 0.3, back + d * f, -Math.PI / 2]); C.push([L + w * f, back + 0.3, 0]); }
    const spot = C.find(([x, z, r]) => free(x, z, 0.4) && free(x + Math.sin(r) * 0.8, z + Math.cos(r) * 0.8, 0.3)); if (spot) miniFridge(scene, W, spot[0], spot[1], spot[2], H.who);
  }
}

// a mini fridge (beers, XL energy drinks): a small white box with a chrome handle and stickers
export function miniFridge(scene, W, x, z, ry, who) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, ...o });
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.82, 0.5, 3, 0.04), m('#f0f0ec')); body.position.y = 0.41; body.castShadow = body.receiveShadow = true; g.add(body);
  const h = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.03), m('#c8ccd0', { metalness: 0.9, roughness: 0.2 })); h.position.set(0.19, 0.5, 0.26); g.add(h);
  for (const [c, y, xx] of [['#1f6b2f', 0.62, -0.08], ['#e8c21a', 0.42, 0.02], ['#c1121f', 0.25, -0.1]]) { const st = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.08), m(c)); st.position.set(xx, y, 0.252); g.add(st); }
  const side = Math.abs(Math.sin(ry)) > 0.5; W.colliders.push({ x0: x - (side ? 0.27 : 0.3), z0: z - (side ? 0.3 : 0.27), x1: x + (side ? 0.27 : 0.3), z1: z + (side ? 0.3 : 0.27), tag: 'lm' });
  W.triggers.push({ id: 'minifridge', who, x: x + Math.sin(ry) * 0.8, z: z + Math.cos(ry) * 0.8, r: 0.8, label: '🍺 מיני מקרר: בירה או XL' });
}

// ---------- more life in every friend's flat: a few more things of his to use, and a TV where there was none ----------
// Each piece finds a free spot by a wall (after all the furniture is in), so nothing ends up inside a cupboard.
export function homeExtras2(scene, W) {
  const M = (c, r = 0.6, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o });
  const RB = (a, b, c, r = 0.03) => new RoundedBoxGeometry(a, b, c, 3, r);
  for (const H of W.homeRects || []) {
    const { hx, hz, w, d, who } = H; const L = hx - w / 2, Rx = hx + w / 2, back = hz - d / 2;
    const free = (x, z, r) => !W.colliders.some(b => b.tag !== 'in' && x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) && !W.triggers.some(t => Math.hypot(t.x - x, t.z - z) < 1.0);
    const spotFor = (r = 0.4) => { const C = []; for (let f = 0.15; f <= 0.85; f += 0.07) { C.push([L + 0.35, back + d * f, Math.PI / 2]); C.push([Rx - 0.35, back + d * f, -Math.PI / 2]); C.push([L + w * f, back + 0.35, 0]); }
      return C.find(([x, z, ry]) => free(x, z, r) && free(x + Math.sin(ry) * 0.85, z + Math.cos(ry) * 0.85, 0.3)); };
    // put a thing by a wall: build(g) draws it in its own frame (facing +z, into the room), act = what using it does
    const place = (r, build, label, act) => { const s = spotFor(r); if (!s) return null; const [x, z, ry] = s; const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
      const add = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); return o; }; const out = build(add, g) || {};
      W.colliders.push({ x0: x - r, z0: z - r, x1: x + r, z1: z + r, tag: 'lm' });
      if (label) W.triggers.push({ id: act.tv ? 'tv' : 'do', x: x + Math.sin(ry) * (act.tv ? 1.5 : 0.85), z: z + Math.cos(ry) * (act.tv ? 1.5 : 0.85), r: 0.9, label, act, face: ry + Math.PI, screen: out.screen, home: H.k });
      return g; };
    const tvSet = () => place(0.45, (add) => { add(RB(1.0, 0.5, 0.42), M('#3b2a1c', 0.7), 0, 0.25, 0); add(RB(0.72, 0.56, 0.5, 0.05), M('#232325', 0.5), 0, 0.79, -0.02);
      return { screen: add(new THREE.PlaneGeometry(0.58, 0.44), M('#203040', 0.3, { emissive: '#4a78a8', emissiveIntensity: 0.6 }), 0, 0.81, 0.235) }; }, 'לראות טלוויזיה', { tv: 1 });
    const E = {
      cogumelo: () => {
        place(0.35, add => { add(new THREE.CylinderGeometry(0.2, 0.15, 0.95, 16), M('#8a5a2a', 0.5), 0, 0.48, 0); add(new THREE.CylinderGeometry(0.205, 0.205, 0.02, 16), M('#f2e6c8', 0.8), 0, 0.96, 0); for (const y of [0.2, 0.6]) add(new THREE.TorusGeometry(0.18, 0.012, 6, 20).rotateX(Math.PI / 2), M('#2a1a10'), 0, y, 0); }, '🥁 לתופף באטבקה', { emote: 'drum', dur: 4, beat: 1, toast: ['🥁 טום־טום־טקה… הרודה מתחממת', '🥁 לביא: "אשה! עוד!"'] });
        place(0.4, add => { add(new THREE.BoxGeometry(0.7, 0.4, 0.4), new THREE.MeshPhysicalMaterial({ color: '#cfe8e0', transmission: 0.6, transparent: true, opacity: 0.35, roughness: 0.05 }), 0, 0.85, 0); add(RB(0.75, 0.65, 0.45), M('#4a3220', 0.6), 0, 0.33, 0); add(new THREE.TorusGeometry(0.1, 0.02, 8, 20, 5).rotateX(Math.PI / 2), M('#3f7a3a', 0.5), 0, 0.7, 0); }, '🐍 להאכיל את הנחשים', { emote: 'reach', dur: 1.3, toast: ['🐍 "נחשים נחשות…" הנחש בלע ג׳וק', '🐍 הנחש מסתכל עליך. לביא: "הוא אוהב אותך"'] });
        tvSet(); },
      atias: () => {
        place(0.35, add => { add(RB(0.6, 0.9, 0.55), M('#e8e2d6', 0.4), 0, 0.45, 0); for (const k of [0, 1]) add(new THREE.CylinderGeometry(0.1, 0.1, 0.02, 14), M('#222'), -0.14 + k * 0.28, 0.91, 0.05); add(new THREE.CylinderGeometry(0.13, 0.12, 0.05, 16), M('#2a2a2a', 0.4, { metalness: 0.5 }), -0.14, 0.95, 0.05); }, '🍳 לטגן פתות לחבר׳ה', { emote: 'reach', dur: 2, power: 20, toast: ['🍳 פתות ביצים! אטיאס: "תביא, תביא!" (+כוח)', '🍳 עוד מחבת. הזולה מריחה כמו בית'] }); },
      rico: () => {
        place(0.3, add => { add(new THREE.BoxGeometry(0.06, 0.9, 0.05), M('#222'), 0, 0.45, 0); const body = add(new THREE.SphereGeometry(0.2, 16, 10), M('#c1121f', 0.3), 0, 0.5, 0.05); body.scale.set(1, 1.3, 0.35); add(new THREE.BoxGeometry(0.05, 0.6, 0.03), M('#3a2a1a'), 0, 0.95, 0.06); }, '🎸 לנגן בגיטרה של ריקו', { emote: 'strum', dur: 4, chords: 1, toast: ['🎸 "אתניקס" באקוסטי. ריקו מהנהן', '🎸 ריקו: "לא רע. עכשיו תלמד אקורד שלישי"'] });
        place(0.3, add => { add(RB(0.45, 0.5, 0.4), M('#d6d0c0'), 0, 0.25, 0); add(new THREE.BoxGeometry(0.3, 0.02, 0.05), M('#111'), 0, 0.42, 0.205); add(new THREE.SphereGeometry(0.012, 6, 4), new THREE.MeshBasicMaterial({ color: '#39ff14' }), 0.15, 0.3, 0.205); }, '💿 לצרוב דיסק (₪10)', { emote: 'reach', dur: 1.3, money: 10, toast: ['💿 צריבה! "הלהיטים של 2000" · +₪10', '💿 עוד דיסק לשוק. ריקו לוקח עמלה של 0 ₪'] }); },
      idan: () => {
        place(0.35, add => { add(RB(0.6, 0.05, 0.6), M('#e8e0d0'), 0, 0.72, 0); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(new THREE.BoxGeometry(0.04, 0.72, 0.04), M('#5a3d24'), a * 0.26, 0.36, b * 0.26); for (let k = 0; k < 8; k++) add(new THREE.CylinderGeometry(0.02, 0.025, 0.05, 8), M(k % 2 ? '#111' : '#f2efe6'), -0.2 + (k % 4) * 0.13, 0.77, k < 4 ? -0.2 : 0.2); }, '♟️ שחמט עם עידן', { emote: 'reach', dur: 1.2, toast: ['♟️ מט בשלושה מסעים. עידן: "סטטיסטית זה היה צפוי"', '♟️ תיקו! עידן מחשב מחדש את ההסתברויות', '♟️ ניצחת! עידן: "טעות סטטיסטית"'] });
        tvSet(); },
      shimesh: () => {
        place(0.3, add => { for (const a of [0, 2.1, 4.2]) { const l = add(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 6), M('#222'), Math.sin(a) * 0.2, 0.62, Math.cos(a) * 0.2); l.rotation.set(Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15); } add(RB(0.3, 0.18, 0.15), M('#1a1a1a'), 0, 1.32, 0); add(new THREE.SphereGeometry(0.015, 6, 6), new THREE.MeshBasicMaterial({ color: '#ff2d2d' }), 0.1, 1.4, 0.07); }, '🎥 לצלם עם ההיי־8', { emote: 'reach', dur: 1.5, power: 25, toast: ['🎥 REC ● שימש: "זה נכנס לפרק הבא"', '🎥 צילום מושלם. כל הנקודות כפולות לחצי דקה'] }); },
      shlompi: () => {
        place(0.35, add => { add(new THREE.CylinderGeometry(0.38, 0.42, 0.14, 18), M('#b05a8a', 0.95), 0, 0.07, 0.1); add(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 6), M('#5a3a2a'), 0.35, 0.2, -0.1); }, '🧘 מדיטציה על הכרית', { sit: 7, haze: 6, toast: ['🧘 אוֹם… שלומפי: "תנשום את הקארמה"', '🧘 שקט. רק המאוורר ותשובות שלא נשמעו מעולם'] });
        tvSet(); },
      gili: () => {
        place(0.35, add => { add(RB(0.5, 0.6, 0.45), M('#3a3d42', 0.3, { metalness: 0.6 }), 0, 0.3, 0); add(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16).rotateX(Math.PI / 2), M('#c8ccd0', 0.2, { metalness: 0.9 }), 0.08, 0.35, 0.235); }, '💰 לספור את הכסף בכספת', { emote: 'reach', dur: 1.4, toast: ['💰 1,240 ₪ בדיוק. כולל ריבית של ברק', '💰 גילי: "תספור שוב. בקול."'] });
        tvSet(); },
      sagy: () => {
        place(0.3, add => { add(RB(0.6, 0.06, 1.2, 0.02), M('#4a4f30', 0.9), 0, 0.03, 0); }, '🪖 אימון גבעתי (סקוואטים)', { emote: 'squat', dur: 5, power: 20, toast: ['🪖 עשרים סקוואטים. שגיא: "גבעתי לא עוצרים!"', '🪖 עוד סט. הספייקים לא זזו'] }); },
      pesach: () => {
        place(0.3, add => { add(RB(0.5, 0.75, 0.4), M('#5a5a62'), 0, 0.375, 0); for (let k = 0; k < 3; k++) add(new THREE.CylinderGeometry(0.08, 0.08, 0.22, 14), M(['#1a1a1a', '#e8e2d6', '#c1121f'][k], 0.4), -0.14 + k * 0.14, 0.86, 0); }, '🥤 שייק חלבון', { emote: 'reach', dur: 1.3, power: 30, toast: ['🥤 שייק חלבון בטעם וניל. אריה: "יום רגליים!" (+כוח)', '🥤 עוד שייק. השרירים מודים לך'] });
        tvSet(); },
      omer: () => {
        place(0.3, add => { add(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#2a6f5a', roughness: 0.1, transmission: 0.4, transparent: true, opacity: 0.8 }), 0, 0.16, 0); add(new THREE.CylinderGeometry(0.03, 0.05, 0.5, 8), M('#c9a24a', 0.3, { metalness: 0.8 }), 0, 0.5, 0); add(new THREE.CylinderGeometry(0.07, 0.05, 0.07, 10), M('#b5653a'), 0, 0.78, 0); }, '💨 נרגילה עם עומר', { emote: 'bong', dur: 3.6, puff: 1, toast: ['💨 נענע ולימון. עומר: "רק אני אתה וירון…"', '💨 עוד שאכטה. עמישב בלילה'] });
        tvSet(); },
      sapo: () => { place(0.3, add => { add(RB(0.55, 0.85, 0.5), M('#d8cdb4', 0.5), 0, 0.42, 0); add(new THREE.CylinderGeometry(0.16, 0.14, 0.05, 20), M('#2a2a2a', 0.4, { metalness: 0.5 }), 0, 0.88, 0.05); add(new THREE.CylinderGeometry(0.14, 0.14, 0.01, 20), M('#c1121f', 0.6), 0, 0.91, 0.05); }, '🍳 להכין שקשוקה', { emote: 'reach', dur: 2, power: 20, toast: ['🍳 שקשוקה?! סאפו: "וואו. זה הדבר הכי טוב שאכלתי היום"', '🍳 עוד ביצה לשקשוקה. הדלת פתוחה לחבר׳ה'] }); },
    };
    if (E[who]) E[who]();
  }
}
