// Car bodies built like real ones: a lofted lower body with true wheel-arch openings, a greenhouse with pillars and
// see-through glass, clear-coated paint, black bumpers, lights, mirrors, Israeli yellow plates and proper wheels.
// Proportions follow the real cars of the late 90s (Fiat Uno, Subaru Legacy, Rover 200, Skoda Octavia, Jeep Wrangler YJ, Ford Transit).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// z runs from the rear (0) to the front (1). body: [z, bottom y, belt y, half-width factor, top roundness]
// glass: roofline [z, top y]; windows: u-ranges (0..1 along the greenhouse) of side windows; wheel z (0..1)
export const SPECS = {
  uno: { L: 3.65, W: 1.56, R: 0.3, wheels: [0.17, 0.82], belt: 0.86,
    body: [[0, .34, .78, .9], [.02, .27, .86, .97], [.5, .27, .88, 1], [.8, .27, .84, .99], [.93, .3, .78, .96], [1, .36, .70, .88]],
    glass: [[.03, .88], [.06, 1.36], [.55, 1.43], [.64, 1.40], [.79, .88]], win: [[.06, .3], [.33, .6]], pillarA: .64 },
  subaru: { L: 4.5, W: 1.69, R: 0.33, wheels: [0.2, 0.8], belt: 0.86,
    body: [[0, .36, .82, .9], [.03, .3, .9, .97], [.2, .29, .92, .99], [.6, .29, .9, 1], [.85, .3, .84, .98], [1, .36, .72, .88]],
    glass: [[.2, .92], [.31, 1.33], [.62, 1.38], [.76, .88]], win: [[.33, .47], [.49, .63]], pillarA: .63 },
  skoda: { L: 4.5, W: 1.73, R: 0.33, wheels: [0.19, 0.8], belt: 0.88,
    body: [[0, .36, .84, .9], [.03, .3, .92, .97], [.18, .29, .95, .99], [.6, .29, .92, 1], [.85, .3, .85, .98], [1, .36, .73, .88]],
    glass: [[.16, .95], [.33, 1.38], [.62, 1.42], [.77, .9]], win: [[.3, .46], [.48, .63]], pillarA: .63 },
  rover: { L: 4.3, W: 1.68, R: 0.32, wheels: [0.19, 0.8], belt: 0.86,
    body: [[0, .36, .8, .9], [.03, .29, .88, .97], [.5, .29, .9, 1], [.85, .3, .83, .98], [1, .36, .71, .88]],
    glass: [[.06, .9], [.22, 1.33], [.6, 1.4], [.76, .88]], win: [[.22, .42], [.44, .62]], pillarA: .62 },
  jeep: { L: 3.9, W: 1.68, R: 0.37, wheels: [0.2, 0.79], belt: 1.15, boxy: true, lift: 0.18,
    body: [[0, .55, 1.12, .96], [.02, .5, 1.15, 1], [.7, .5, 1.15, 1], [.72, .5, 1.12, .9], [.98, .52, 1.06, .88], [1, .55, 1.0, .85]],
    glass: [[.04, 1.15], [.05, 1.78], [.64, 1.8], [.66, 1.18]], win: [[.08, .3], [.33, .6]], pillarA: .66, softTop: true },
  van: { L: 4.8, W: 1.94, R: 0.33, wheels: [0.17, 0.78], belt: 1.08,
    body: [[0, .38, 1.1, .97], [.02, .33, 1.12, 1], [.75, .33, 1.12, 1], [.9, .35, 1.0, .97], [1, .4, .84, .9]],
    glass: [[.01, 1.12], [.02, 2.05], [.72, 2.07], [.86, 1.12]], win: [[.62, .74]], pillarA: .74, van: true },
};

const cache = {};
// tinted car glass: dark, glossy, reflects the sky and the street
const GLASS = new THREE.MeshPhysicalMaterial({ color: '#0c141b', roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.86, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2 });
const paintCache = {};
const T_ = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.6, metalness: 0 }, o));
const M = {
  plastic: T_('#17181a', { roughness: 0.75 }),
  chrome: T_('#d8dadc', { metalness: 1, roughness: 0.18 }),
  tire: T_('#151515', { roughness: 0.92 }),
  rim: T_('#c3c7cc', { metalness: 1, roughness: 0.22 }),
  disc: T_('#3d3f42', { metalness: 0.9, roughness: 0.45 }),
  dark: T_('#0b0b0c', { roughness: 0.9 }),
  seat: T_('#2a2a2e', { roughness: 0.95 }),
  head: new THREE.MeshPhysicalMaterial({ color: '#d8e2ea', emissive: '#fff3c4', emissiveIntensity: 0.3, roughness: 0.02, metalness: 0.6, clearcoat: 1, envMapIntensity: 2 }),
  tail: new THREE.MeshPhysicalMaterial({ color: '#8a0a12', emissive: '#ff1a1a', emissiveIntensity: 0.25, roughness: 0.05, clearcoat: 1 }),
  amber: new THREE.MeshStandardMaterial({ color: '#ff9a1a', emissive: '#ff8a00', emissiveIntensity: 0.15, roughness: 0.2 }),
};
export const CAR_LIGHT_MATS = [M.head, M.tail];

function paintMat(col, tex, glassTex) {
  const k = col + (glassTex ? 'g' : '');
  if (!paintCache[k]) paintCache[k] = glassTex
    ? new THREE.MeshPhysicalMaterial({ color: col, map: glassTex, alphaTest: 0.6, roughness: 0.3, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.06 })
    : new THREE.MeshPhysicalMaterial({ color: col, map: tex, roughness: 0.28, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4 });
  return paintCache[k];
}

// superellipse ring in x/y around (0, cy): returns [x, y, v]
function ring(hw, y0, y1, p, n, flatBottom) {
  const out = [], cy = (y0 + y1) / 2, hh = (y1 - y0) / 2;
  for (let i = 0; i <= n; i++) {
    const t = i / n * Math.PI * 2 - Math.PI / 2; // start at the bottom centre
    const c = Math.cos(t), s = Math.sin(t);
    let x = hw * Math.sign(c) * Math.pow(Math.abs(c), 2 / p), y = cy + hh * Math.sign(s) * Math.pow(Math.abs(s), 2 / (flatBottom && s < 0 ? 12 : p));
    out.push([x, y, i / n]);
  }
  return out;
}
const lerpTab = (tab, z, k) => { for (let i = 1; i < tab.length; i++) if (z <= tab[i][0]) { const a = tab[i - 1], b = tab[i], t = (z - a[0]) / (b[0] - a[0] || 1); return a[k] + (b[k] - a[k]) * t; } return tab[tab.length - 1][k]; };

function loft(rings, zs) {
  const pos = [], uv = [], idx = []; const n = rings[0].length;
  rings.forEach((r, j) => r.forEach(([x, y, v]) => { pos.push(x, y, zs[j]); uv.push(j / (rings.length - 1), v); }));
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
function cap(r, z, flip) { // fan cap for a ring at z
  const pos = [0, r.reduce((s, p) => s + p[1], 0) / r.length, z], uv = [0.5, 0.5], idx = [];
  r.forEach(([x, y]) => { pos.push(x, y, z); uv.push(0.5, 0.5); });
  for (let i = 1; i < r.length; i++) flip ? idx.push(0, i + 1, i) : idx.push(0, i, i + 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx.filter((_, k) => true));
  return g;
}
const rbox = (w, h, d, r = 0.04) => { const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { /* soften: pull corners in */ const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = (Math.abs(x) > w / 2 - 1e-4) + (Math.abs(y) > h / 2 - 1e-4) + (Math.abs(z) > d / 2 - 1e-4); if (k >= 2) { p.setXYZ(i, x - Math.sign(x) * r * 0.4, y - Math.sign(y) * r * 0.4, z - Math.sign(z) * r * 0.4); } } g.computeVertexNormals(); return g; };

// body detail texture: door shut-lines, rubbing strip, sill shadow (multiplied with the paint colour)
function bodyTexture(S) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 256);
  const side = (v0, v1, fn) => { for (const [a, b] of [[v0, v1], [1 - v1, 1 - v0]]) fn(a * 256, b * 256); };
  // v: 0 bottom centre → .25 right side → .5 top → .75 left side → 1 bottom
  const doors = S.win.length > 1 ? [S.glassU(S.win[0][0]) - 0.01, S.glassU(S.win[1][0]) - 0.012, S.glassU(S.win[1][1]) + 0.02] : [S.glassU(S.win[0][0]) - 0.01, S.glassU(S.win[0][1]) + 0.02];
  x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 2;
  side(0.17, 0.33, (a, b) => { for (const u of doors) { x.beginPath(); x.moveTo(u * 512, a); x.lineTo(u * 512, b); x.stroke(); } });
  side(0.2, 0.215, (a, b) => { x.fillStyle = S.boxy ? 'rgba(0,0,0,0)' : 'rgba(20,20,22,.85)'; x.fillRect(0.12 * 512, a, 0.76 * 512, b - a); });
  side(0.12, 0.17, (a, b) => { const g = x.createLinearGradient(0, a, 0, b); g.addColorStop(0, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, a, 512, b - a); });
  // door handles
  side(0.29, 0.3, (a, b) => { x.fillStyle = 'rgba(30,30,30,.9)'; for (const u of doors.slice(0, -1)) x.fillRect((u + 0.07) * 512, a, 14, 4); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// greenhouse texture: white = painted pillars/roof, dark translucent = glass
function glassTexture(S) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.clearRect(0, 0, 512, 256);
  x.fillStyle = S.softTop ? '#2a2a2a' : '#fff';
  // roof panel (top of the section) between the screens
  const ua = S.glassU2(S.pillarA), ur = S.roofStartU;
  x.fillRect(ur * 512, 0.33 * 256, (ua - ur) * 512, 0.34 * 256);
  // pillars on both sides: everything that's not a side window
  const sideBands = [[0, 0.33], [0.67, 1]];
  for (const [v0, v1] of sideBands) {
    x.fillStyle = S.softTop ? '#2a2a2a' : '#fff';
    let last = 0; for (const [a, b] of S.win) { x.fillRect(last * 512, v0 * 256, (a - last) * 512, (v1 - v0) * 256); last = b; }
    x.fillRect(last * 512, v0 * 256, (ua - last) * 512, (v1 - v0) * 256);
    // rubber seals around the windows
    x.strokeStyle = 'rgba(15,15,15,1)'; x.lineWidth = 3; for (const [a, b] of S.win) x.strokeRect(a * 512, v0 * 256 + (v0 ? 6 : 4), (b - a) * 512, (v1 - v0) * 256 - 10);
  }
  // black frame around windscreen and rear screen
  x.strokeStyle = 'rgba(10,10,10,1)'; x.lineWidth = 6; x.strokeRect(ua * 512, 0.33 * 256, (1 - ua) * 512, 0.34 * 256); x.strokeRect(0, 0.33 * 256, ur * 512, 0.34 * 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function wheelGeo(R, w) {
  const pts = []; const r0 = R * 0.68;
  for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i / 10 * Math.PI; pts.push(new THREE.Vector2(R - 0.035 + Math.cos(a) * 0.035, Math.sin(a) * w / 2)); }
  pts.unshift(new THREE.Vector2(r0, -w / 2)); pts.push(new THREE.Vector2(r0, w / 2));
  const tire = new THREE.LatheGeometry(pts, 28).rotateZ(Math.PI / 2);
  const lip = new THREE.CylinderGeometry(r0, r0, w * 0.86, 28, 1, true).rotateZ(Math.PI / 2);
  const lipFace = new THREE.RingGeometry(r0 * 0.88, r0, 28).rotateY(Math.PI / 2).translate(w * 0.43, 0, 0);
  const spokes = [0, 1, 2, 3, 4].map(k => { const g = new THREE.BoxGeometry(0.03, r0 * 0.82, 0.075); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, p.getZ(i) * (1.25 - 0.6 * (y / (r0 * 0.82) + 0.5))); p.setX(i, p.getX(i) - (y / (r0 * 0.82) + 0.5) * 0.015); } g.computeVertexNormals(); return g.translate(w * 0.4, r0 * 0.44, 0).rotateX(k / 5 * Math.PI * 2); });
  const hub = new THREE.CylinderGeometry(0.055, 0.07, 0.05, 14).rotateZ(Math.PI / 2).translate(w * 0.4, 0, 0);
  const rim = mergeGeometries([lip, lipFace, ...spokes, hub].map(g => g.index ? g.toNonIndexed() : g));
  const disc = mergeGeometries([new THREE.CylinderGeometry(r0 * 0.78, r0 * 0.78, 0.025, 24).rotateZ(Math.PI / 2).translate(w * 0.1, 0, 0), new THREE.BoxGeometry(0.06, 0.12, 0.2).translate(w * 0.2, r0 * 0.5, -r0 * 0.25)].map(g => g.index ? g.toNonIndexed() : g));
  return { tire, rim, disc };
}

function build(type) {
  const S = SPECS[type]; const L = S.L, W = S.W, hw = W / 2;
  const Z = u => (u - 0.5) * L;
  const g0 = S.glass[0][0], g1 = S.glass[S.glass.length - 1][0];
  S.glassU = z => g0 + z * (g1 - g0); S.glassU2 = z => (z - g0) / (g1 - g0); // window ranges are along the greenhouse
  { // side windows: from just ahead of the rear screen to the windscreen, split by a B pillar
    const a = S.glassU2(S.glass[1][0]) + (S.van ? 0.5 : 0.05), ua = S.glassU2(S.pillarA), b = ua + 0.55 * (1 - ua);
    S.win = S.van ? [[ua - 0.02, b]] : S.boxy ? [[a, a + (b - a) * 0.45], [a + (b - a) * 0.5, b]] : [[a, a + (b - a) * 0.47], [a + (b - a) * 0.52, b]];
  }
  S.roofStartU = S.glassU2(S.glass[1][0]);
  S.pillarA = S.pillarA;
  // ---- lower body: stations every 3 cm, with the bottom raised into wheel arches ----
  const zs = [], rings = []; const N = 40, P = S.boxy ? 14 : 5.5;
  for (let k = 0; k <= 120; k++) {
    const u = k / 120; const z = Z(u);
    let bot = lerpTab(S.body, u, 1), belt = lerpTab(S.body, u, 2), wf = lerpTab(S.body, u, 3);
    const edge = Math.min(1, Math.min(u, 1 - u) / 0.07), ro = Math.sqrt(1 - (1 - edge) * (1 - edge));
    wf *= 0.78 + 0.22 * ro; belt -= (S.boxy ? 0.03 : 0.09) * (1 - ro); bot += 0.06 * (1 - ro);
    for (const wz of S.wheels) { const dz = (u - wz) * L, ar = S.R + 0.07; if (Math.abs(dz) < ar) bot = Math.max(bot, S.R + (S.lift || 0) + Math.sqrt(ar * ar - dz * dz) * 0.92); }
    zs.push(z); rings.push(ring(hw * wf, bot, belt, P, N, true));
  }
  const bodyG = mergeGeometries([loft(rings, zs), cap(rings[0], zs[0], true), cap(rings[rings.length - 1], zs[zs.length - 1], false)]); bodyG.computeVertexNormals();
  // ---- greenhouse ----
  const gz = [], gr = []; const gN = 24;
  for (let k = 0; k <= 60; k++) {
    const u = g0 + (g1 - g0) * k / 60; const z = Z(u);
    const top = lerpTab(S.glass, u, 1), belt = lerpTab(S.body, u, 2) - 0.02, wf = lerpTab(S.body, u, 3);
    const h = Math.max(0.001, top - belt); const r = [];
    const bw = hw * wf * 0.97, tw = hw * wf * (S.boxy || S.van ? 0.93 : 0.8);
    for (let i = 0; i <= gN; i++) {
      // section: left belt → up the left side → over the roof → down the right side → right belt (v 0..1)
      const v = i / gN; let x, y;
      if (v < 0.33) { const t = v / 0.33; x = -(bw + (tw - bw) * t); y = belt + h * t * 0.94; }
      else if (v > 0.67) { const t = (1 - v) / 0.33; x = bw + (tw - bw) * t; y = belt + h * t * 0.94; }
      else { const t = (v - 0.33) / 0.34; x = -tw + 2 * tw * t; y = belt + h * (0.94 + 0.06 * Math.sin(t * Math.PI)); }
      r.push([-x, y, v]);
    }
    gz.push(z); gr.push(r);
  }
  const ghG = loft(gr, gz); ghG.computeVertexNormals();
  // ---- parts ----
  const parts = { plastic: [], chrome: [], dark: [], head: [], tail: [], amber: [], seat: [] };
  const front = Z(1), rear = Z(0), lift = S.lift || 0;
  const fb = lerpTab(S.body, 0.995, 1), fbelt = lerpTab(S.body, 0.995, 2), rbelt = lerpTab(S.body, 0.005, 2);
  // bumpers
  parts.plastic.push(rbox(W * 0.8, 0.07, 0.12, 0.03).translate(0, fb + 0.02, front - 0.06), rbox(W * 0.8, 0.07, 0.12, 0.03).translate(0, lerpTab(S.body, 0, 1) + 0.02, rear + 0.06));
  // headlights + grille + indicators
  const hy = (fb + fbelt) / 2 + (S.boxy ? 0.06 : -0.01);
  for (const s of [-1, 1]) {
    if (S.boxy) parts.head.push(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 16).rotateX(Math.PI / 2).translate(s * hw * 0.62, hy, front + 0.005));
    else parts.head.push(rbox(W * 0.2, 0.1, 0.1, 0.03).rotateY(-s * 0.3).translate(s * hw * 0.5, hy, front - 0.03));
    parts.amber.push(rbox(0.1, 0.04, 0.06).rotateY(-s * 0.5).translate(s * hw * 0.68, hy - 0.06, front - 0.09));
    parts.tail.push(rbox(W * 0.2, 0.11, 0.1, 0.03).rotateY(s * 0.3).translate(s * hw * 0.52, rbelt - (S.boxy ? 0.12 : 0.17), rear + 0.03));
    // mirrors
    const mz = Z(g1) - 0.12, my = lerpTab(S.body, g1, 2) + 0.07;
    parts.plastic.push(rbox(0.1, 0.1, 0.07).translate(s * (hw + 0.07), my, mz), new THREE.BoxGeometry(0.08, 0.03, 0.04).translate(s * (hw + 0.02), my, mz));
  }
  parts.dark.push(rbox(W * 0.38, S.boxy ? 0.22 : 0.07, S.boxy ? 0.04 : 0.1).translate(0, S.boxy ? hy : hy - 0.1, S.boxy ? front - 0.005 : front - 0.07));
  if (S.boxy) for (let i = -3; i <= 3; i++) parts.plastic.push(new THREE.BoxGeometry(0.025, 0.2, 0.05).translate(i * 0.07, hy, front));
  // underbody (dark) so the arches look deep, and a simple interior: seats + dashboard
  parts.dark.push(new THREE.BoxGeometry(W * 0.9, 0.06, L * 0.86).translate(0, 0.27 + lift, 0));
  for (const wz of S.wheels) parts.dark.push(new THREE.BoxGeometry(W * 0.88, 0.5, S.R * 2.3).translate(0, S.R + lift + 0.12, Z(wz)));
  const seatZ = Z(g1) - 1.0, beltY = S.belt;
  for (const s of [-1, 1]) parts.seat.push(rbox(0.5, 0.12, 0.5).translate(s * 0.38, beltY - 0.35, seatZ), rbox(0.48, 0.62, 0.12).translate(s * 0.38, beltY, seatZ - 0.3));
  if (!S.van) parts.seat.push(rbox(W * 0.85, 0.12, 0.55).translate(0, beltY - 0.33, seatZ - 0.95), rbox(W * 0.85, 0.55, 0.12).translate(0, beltY - 0.02, seatZ - 1.22));
  parts.dark.push(rbox(W * 0.86, 0.2, 0.4).translate(0, beltY - 0.06, Z(g1) - 0.3));
  // jeep: spare wheel on the tailgate, black fender flares, roll bar
  const wg = wheelGeo(S.R, S.boxy ? 0.27 : 0.21);
  if (S.boxy) {
    for (const wz of S.wheels) for (const s of [-1, 1]) parts.plastic.push(new THREE.CylinderGeometry(S.R + 0.12, S.R + 0.12, 0.26, 16, 1, true, -Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).translate(s * (hw - 0.02), S.R + lift, Z(wz)));
  }
  const geo = { body: bodyG, glass: ghG };
  for (const k in parts) geo[k] = parts[k].length ? mergeGeometries(parts[k].map(g => g.index ? g.toNonIndexed() : g)) : null;
  // plates (yellow Israeli plates)
  const pc = document.createElement('canvas'); pc.width = 256; pc.height = 56; const px = pc.getContext('2d');
  px.fillStyle = '#ffcc00'; px.fillRect(0, 0, 256, 56); px.fillStyle = '#1a3fb0'; px.fillRect(0, 0, 30, 56); px.fillStyle = '#fff'; px.font = 'bold 14px Arial'; px.fillText('IL', 7, 34);
  px.strokeStyle = '#111'; px.lineWidth = 3; px.strokeRect(2, 2, 252, 52); px.fillStyle = '#111'; px.font = 'bold 36px Arial'; px.textAlign = 'center'; px.fillText(Math.floor(10 + Math.random() * 89) + '-' + Math.floor(100 + Math.random() * 899) + '-' + Math.floor(10 + Math.random() * 89), 142, 41);
  const plateT = new THREE.CanvasTexture(pc); plateT.colorSpace = THREE.SRGBColorSpace;
  cache[type] = { S, geo, wg, bodyT: bodyTexture(S), glassT: glassTexture(S), plate: new THREE.MeshStandardMaterial({ map: plateT, roughness: 0.4 }), hy, front, rear, rbelt, lift };
  return cache[type];
}

// where the driver sits (left-hand drive: the driver is on the car's left = +x when facing +z)
export function seatPos(type) { const S = SPECS[type] || SPECS.subaru; const g1 = S.glass[S.glass.length - 1][0]; return [0.36, 0.1 + (S.lift || 0) + (S.van ? 0.2 : 0), (g1 - 0.5) * S.L - 0.95]; }
export function buildCarModel(type, col) {
  const C = cache[type] || build(type); const S = C.S;
  const g = new THREE.Group();
  const body = new THREE.Mesh(C.geo.body, paintMat(col, C.bodyT)); body.castShadow = true; body.receiveShadow = true; body.position.y = C.lift; g.add(body);
  const frame = new THREE.Mesh(C.geo.glass, paintMat(col, null, C.glassT)); frame.castShadow = true; frame.position.y = C.lift; g.add(frame);
  const glass = new THREE.Mesh(C.geo.glass, GLASS); glass.position.y = C.lift; glass.scale.set(0.985, 0.995, 0.995); glass.renderOrder = 2; g.add(glass);
  for (const [k, m] of [['plastic', M.plastic], ['chrome', M.chrome], ['dark', M.dark], ['head', M.head], ['tail', M.tail], ['amber', M.amber], ['seat', M.seat]]) if (C.geo[k]) { const me = new THREE.Mesh(C.geo[k], m); me.position.y = k === 'dark' || k === 'seat' ? 0 : C.lift; me.castShadow = k === 'plastic'; g.add(me); }
  for (const [z, ry] of [[C.front + 0.1, 0], [C.rear - 0.1, Math.PI]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.11), C.plate); p.position.set(0, (z > 0 ? C.hy - 0.17 : C.rbelt - 0.3) + C.lift, z); p.rotation.y = ry; g.add(p); }
  if (S.boxy) { const sp = new THREE.Group(); sp.add(new THREE.Mesh(C.wg.tire, M.tire), new THREE.Mesh(C.wg.rim, M.rim)); sp.rotation.y = Math.PI / 2; sp.position.set(0, 0.95, C.rear - 0.2); g.add(sp); }
  const wheels = [];
  for (const sx of [-1, 1]) for (const wz of S.wheels) {
    const w = new THREE.Group(); w.position.set(sx * (S.W / 2 - (S.boxy ? 0.1 : 0.115)), S.R, (wz - 0.5) * S.L); g.add(w);
    const t = new THREE.Mesh(C.wg.tire, M.tire); t.castShadow = true; const r = new THREE.Mesh(C.wg.rim, M.rim); const dsk = new THREE.Mesh(C.wg.disc, M.disc); if (sx < 0) { t.scale.x = -1; r.scale.x = -1; dsk.scale.x = -1; }
    w.add(t, r, dsk); wheels.push({ g: w, front: wz > 0.5 });
  }
  // level of detail: parts you only notice up close (chrome, the seats inside, plates, rims, the spare wheel, indicators)
  // are dropped beyond ~35 m, a car then costs about 10 draws instead of ~25 (with dozens of cars on screen this matters most)
  const keep = new Set([body, frame, glass]); const near = [];
  g.traverse(o => { if (!o.isMesh || keep.has(o)) return; const m = o.material; if (m === M.tire || m === M.head || m === M.tail || m === M.plastic) return; near.push(o); });
  g.userData.lodNear = near; g.userData.lod = 0;
  return { g, wheels };
}
// show or hide the close-up parts of a car (called a few times a second with the camera distance)
export function carLod(g, d) { const L = d > 35 ? 1 : 0; if (g.userData.lod === L || !g.userData.lodNear) return; g.userData.lod = L; for (const o of g.userData.lodNear) o.visible = !L; }
