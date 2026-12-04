// "פתח תקווה סיטי" around the year 2000: streets, shikunim with solar heaters, kiosks, the park, orchards, and the interiors.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat } from './chars.js';

export const ROADS_H = [{ z: 0, w: 14, name: 'ז\'בוטינסקי' }, { z: -100, w: 10, name: 'רוטשילד' }, { z: 100, w: 10, name: 'חובבי ציון' }];
export const ROADS_V = [{ x: -140, w: 10, name: 'ההגנה' }, { x: -50, w: 10, name: 'ברנר' }, { x: 50, w: 10, name: 'הרצל' }, { x: 140, w: 10, name: 'סטמפפר' }];
export const EXT = 235;

// places the missions and the map use
export const PLACES = {
  zula:     { x: 0, z: 21, name: 'הזולה של ברק', icon: 'Z', col: '#ff9f43' },
  after:    { x: 22, z: 19, name: 'האפטר (המקלט)', icon: 'A', col: '#9aa' },
  pitz:     { x: 62, z: -12, name: 'הפיצוצייה', icon: 'P', col: '#ffd23f' },
  ortal:    { x: 152, z: 13, name: 'אורטל אוכל', icon: 'O', col: '#ff6b9a' },
  rico:     { x: -95, z: -30, name: 'החניה של ריקו', icon: 'R', col: '#9fc3d9' },
  keydar:   { x: 95, z: 127, name: 'הבית של קידר', icon: 'K', col: '#ff6b6b' },
  tsuf:     { x: 0, z: -124, name: 'הצוף', icon: 'T', col: '#d99bff' },
  paprika:  { x: -95, z: -108, name: 'פפריקה (הנרגילה)', icon: 'N', col: '#ff8a3d' },
  ronen:    { x: 95, z: 25, name: 'הבית של רונן', icon: 'J', col: '#b39ddb' },
  park:     { x: -95, z: 50, name: 'הפארק – הרודה', icon: 'C', col: '#63d16b' },
  itche:    { x: -185, z: 30, name: 'החצר של איצ\'ה', icon: 'I', col: '#ffb000' },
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

export function buildWorld(scene) {
  const W = { colliders: [], doors: [], npcSpots: {}, lamps: [], nightMats: [], interiors: {}, triggers: [] };
  const box = (x0, z0, x1, z1, tag) => { W.colliders.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), tag }); };

  // ---------- ground, roads, sidewalks ----------
  const grassTex = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#7d8f4e'; x.fillRect(0, 0, w, h); for (let i = 0; i < 2500; i++) { x.fillStyle = `hsl(${70 + rand() * 30},${30 + rand() * 25}%,${28 + rand() * 18}%)`; x.fillRect(rand() * w, rand() * h, 2, 3); } }, true);
  grassTex.repeat.set(120, 120);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  // dusty lots inside blocks
  const sandMat = new THREE.MeshStandardMaterial({ color: '#c9b48a', roughness: 1 });
  const asphaltTex = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#3d3f43'; x.fillRect(0, 0, w, h); for (let i = 0; i < 3000; i++) { const g = 50 + rand() * 30; x.fillStyle = `rgb(${g},${g},${g + 3})`; x.fillRect(rand() * w, rand() * h, 1.5, 1.5); } }, true);
  const roadMat = new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.95 });
  const walkTex = canvasTex(128, 128, (x, w, h) => { for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#b8a99a' : '#a3433d'; x.fillRect(i * 32, j * 32, 31, 31); } }, true);
  const walkMat = new THREE.MeshStandardMaterial({ map: walkTex, roughness: 0.9 });
  const lineMat = new THREE.MeshBasicMaterial({ color: '#e9e4d0' });
  const curbMat = new THREE.MeshStandardMaterial({ color: '#d7d2c6' });
  const curbRY = new THREE.MeshStandardMaterial({ color: '#c33' });
  const rg = [], wg = [], lg = [], cg = [];
  const plane = (w, d, x, y, z) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(x, y, z); return g; };
  for (const r of ROADS_H) {
    rg.push(plane(EXT * 2, r.w, 0, 0.02, r.z));
    wg.push(plane(EXT * 2, 3, 0, 0.05, r.z - r.w / 2 - 1.5), plane(EXT * 2, 3, 0, 0.05, r.z + r.w / 2 + 1.5));
    for (let x = -EXT; x < EXT; x += 8) lg.push(plane(3.5, 0.18, x, 0.035, r.z));
    cg.push(new THREE.BoxGeometry(EXT * 2, 0.14, 0.25).translate(0, 0.07, r.z - r.w / 2), new THREE.BoxGeometry(EXT * 2, 0.14, 0.25).translate(0, 0.07, r.z + r.w / 2));
  }
  for (const r of ROADS_V) {
    rg.push(plane(r.w, EXT * 2, r.x, 0.021, 0));
    wg.push(plane(3, EXT * 2, r.x - r.w / 2 - 1.5, 0.051, 0), plane(3, EXT * 2, r.x + r.w / 2 + 1.5, 0.051, 0));
    for (let z = -EXT; z < EXT; z += 8) lg.push(plane(0.18, 3.5, r.x, 0.036, z));
    cg.push(new THREE.BoxGeometry(0.25, 0.14, EXT * 2).translate(r.x - r.w / 2, 0.07, 0), new THREE.BoxGeometry(0.25, 0.14, EXT * 2).translate(r.x + r.w / 2, 0.07, 0));
  }
  // zebra crossings on the main road
  for (const r of ROADS_V) for (let k = -3; k <= 3; k++) lg.push(plane(0.5, 10, r.x + 9 + k * 1.0, 0.037, 0));
  const addMerged = (geos, m, shadow = false) => { const o = new THREE.Mesh(mergeGeometries(geos), m); o.receiveShadow = true; o.castShadow = shadow; scene.add(o); return o; };
  addMerged(rg, roadMat); W.roadMat = roadMat; addMerged(wg, walkMat); addMerged(lg, lineMat); addMerged(cg, curbMat);

  // ---------- blocks ----------
  const xs = [-EXT, ...ROADS_V.map(r => r.x), EXT], zs = [-EXT, ...ROADS_H.map(r => r.z), EXT];
  const halfW = (arr, v) => (arr.find(r => (r.x ?? r.z) === v)?.w || 0) / 2 + 3;
  const blocks = [];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
    const x0 = xs[i] + (i > 0 ? halfW(ROADS_V, xs[i]) : 0), x1 = xs[i + 1] - (i < xs.length - 2 ? halfW(ROADS_V, xs[i + 1]) : 0);
    const z0 = zs[j] + (j > 0 ? halfW(ROADS_H, zs[j]) : 0), z1 = zs[j + 1] - (j < zs.length - 2 ? halfW(ROADS_H, zs[j + 1]) : 0);
    blocks.push({ x0, x1, z0, z1 });
  }
  const lotG = blocks.map(b => plane(b.x1 - b.x0, b.z1 - b.z0, (b.x0 + b.x1) / 2, 0.01, (b.z0 + b.z1) / 2));
  addMerged(lotG, sandMat);

  // ---------- shikun buildings ----------
  const facade = (lit) => canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = lit ? '#000' : '#e6dccb'; x.fillRect(0, 0, w, h);
    if (!lit) { for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(90,80,60,${rand() * 0.08})`; x.fillRect(rand() * w, rand() * h, 30 + rand() * 60, 4 + rand() * 30); } }
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
      const wx = c * 128 + 28, wy = r * 128 + 34;
      if (lit) { if (rand() < 0.42) { x.fillStyle = rand() < 0.7 ? '#ffd78a' : '#9fc7ff'; x.fillRect(wx, wy, 72, 60); } }
      else {
        x.fillStyle = '#3a4048'; x.fillRect(wx, wy, 72, 60); x.fillStyle = '#c9c2b0'; x.fillRect(wx - 4, wy + 60, 80, 6);
        x.fillStyle = rand() < 0.5 ? '#8a7f6e' : '#b9a98a'; for (let k = 0; k < 9; k++) x.fillRect(wx + k * 8, wy, 4, rand() < 0.5 ? 60 : 30); // trissim
      }
    }
  }, true);
  const fTex = facade(false), fLit = facade(true);
  const bMat = new THREE.MeshStandardMaterial({ map: fTex, emissiveMap: fLit, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.92 });
  W.nightMats.push({ m: bMat, k: 1.4 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#b9b1a2', roughness: 1 });
  const tankMat = new THREE.MeshStandardMaterial({ color: '#e8e6df', roughness: 0.5, metalness: 0.3 });
  const panelMat = new THREE.MeshStandardMaterial({ color: '#253447', roughness: 0.25, metalness: 0.6 });
  const balcMat = new THREE.MeshStandardMaterial({ color: '#d9cfbd', roughness: 0.9 });
  const pilMat = new THREE.MeshStandardMaterial({ color: '#8f877a', roughness: 1 });
  const bG = [], rG = [], tG = [], pG = [], baG = [], piG = [];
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
    for (let i = 0; i < uv.count; i++) { const nx = Math.abs(n.getX(i)), nz = Math.abs(n.getZ(i)); const sx = nx > 0.5 ? d : w; uv.setXY(i, uv.getX(i) * sx / 6, uv.getY(i) * (h - 2.2) / 6); }
    g.translate(0, 2.2 + (h - 2.2) / 2, 0);
    const ry = new THREE.Matrix4().makeRotationY(rotY), tr = new THREE.Matrix4().makeTranslation(cx, 0, cz);
    const place = gg => gg.applyMatrix4(ry).applyMatrix4(tr);
    bG.push(place(g));
    rG.push(place(new THREE.BoxGeometry(w + 0.4, 0.3, d + 0.4).translate(0, h + 0.15, 0)));
    for (let k = 0; k < Math.floor(w / 4); k++) {
      const x = -w / 2 + 2 + k * 4;
      tG.push(place(new THREE.CylinderGeometry(0.35, 0.35, 1.6, 10).rotateZ(Math.PI / 2).translate(x, h + 1.3, -d / 4)));
      pG.push(place(new THREE.BoxGeometry(1.4, 0.06, 1.2).rotateX(-0.5).translate(x, h + 0.75, d / 6)));
    }
    for (let f = 0; f < floors; f++) for (let k = 0; k < Math.floor(w / 6); k++) baG.push(place(new THREE.BoxGeometry(3.2, 1.1, 1.2).translate(-w / 2 + 3 + k * 6, 2.2 + f * 3 + 0.55, d / 2 + 0.6)));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) piG.push(place(new THREE.BoxGeometry(0.6, 2.2, 0.6).translate(sx * (w / 2 - 0.4), 1.1, sz * (d / 2 - 0.4))));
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
  shk(bG, bMat); shk(rG, roofMat); shk(tG, tankMat); shk(pG, panelMat); shk(baG, balcMat); shk(piG, pilMat);

  // ---------- helpers for landmark buildings ----------
  const solid = (w, h, d, x, z, m, y = 0, collide = true) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; scene.add(o); if (collide) box(x - w / 2, z - d / 2, x + w / 2, z + d / 2, 'lm'); return o; };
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
  solid(5, 2.4, 4, 22, 22, mat('#9c9a92'));
  door(22, 19.9, 0, 'ירידה לאפטר', 'after', '#4b5320');
  sign('מקלט', 0.6, 22, 2.75, 19.95, Math.PI, { bg: '#e9e4d0', fg: '#222', fs: 56 });
  // pitzutsia
  solid(9, 3.4, 6, 62, -15, mat('#efe7d4'));
  const awn = new THREE.Mesh(new THREE.BoxGeometry(10, 0.15, 2.4), mat('#d62839')); awn.position.set(62, 3.2, -11.2); awn.rotation.x = 0.18; awn.castShadow = true; scene.add(awn);
  sign('פיצוצייה 24/7', 1.0, 62, 4.1, -11.9, 0, { bg: '#ffd23f', fg: '#c1121f', fs: 70, emissive: 0.8 });
  solid(6, 1.1, 0.8, 62, -11.6, mat('#7a4a2a'), 0, false);
  for (let k = 0; k < 6; k++) { const crate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.35), mat(['#2a7d3b', '#c1121f', '#1f5fbf'][k % 3])); crate.position.set(58 + k * 0.6, 1.3, -11.6); scene.add(crate); }
  W.npcSpots.pitz = { x: 62, z: -13.2, ry: 0 };
  // Ortal food (kiosk with tables)
  solid(8, 3.2, 6, 155, 18, mat('#f4e3c3'));
  sign('אורטל אוכל', 1.0, 155, 3.7, 14.9, Math.PI, { bg: '#ff6b9a', fg: '#fff', fs: 70, emissive: 0.7 });
  for (let k = 0; k < 3; k++) { solid(1.2, 0.75, 1.2, 147 + k * 3.2, 10.2, mat('#e9e4d0'), 0, false); }
  W.npcSpots.ortal = { x: 155, z: 14.5, ry: 0 };
  // Rico's mom's building + parking lot + the concrete wall (firing squad)
  shikunLike(-95, -75, 30, 13);
  solid(34, 2.6, 0.5, -95, -55, mat('#a9a59b'));
  for (let k = 0; k < 6; k++) { const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 5), lineMat); ln.rotation.x = -Math.PI / 2; ln.position.set(-110 + k * 5, 0.03, -44); scene.add(ln); }
  sign('חניה לדיירים בלבד', 0.6, -95, 2.2, -54.7, 0, { bg: '#1f5fbf', fg: '#fff', fs: 48 });
  // Keydar's villa
  solid(16, 6, 12, 95, 140, mat('#f1ece2'));
  const kroof = new THREE.Mesh(new THREE.ConeGeometry(12, 3.4, 4), mat('#b5452f')); kroof.position.set(95, 7.7, 140); kroof.rotation.y = Math.PI / 4; kroof.scale.set(1, 1, 0.75); kroof.castShadow = true; scene.add(kroof);
  door(95, 133.9, 0, 'כניסה לבית של קידר', 'keydar', '#3c2a1c');
  hedge(75, 118, 115, 120);
  // Club Tsuf
  solid(30, 8, 22, 0, -140, mat('#2a2633'));
  sign('הצוף', 2.4, 0, 9.2, -128.8, 0, { bg: '#120f1e', fg: '#ff4fd8', glow: '#ff4fd8', fs: 90, emissive: 1.6 });
  door(0, -128.8, 0, 'כניסה להצוף', 'tsuf', '#111');
  for (let k = 0; k < 5; k++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), mat('#c0a060', { metalness: 0.7 })); p.position.set(-6 + k * 3, 0.5, -126); scene.add(p); }
  // Paprika / "Ha-Nargila" (no hookahs inside)
  solid(14, 4, 10, -95, -114, mat('#f2d7b3'));
  sign('פפריקה', 1.2, -95, 4.9, -108.9, 0, { bg: '#7a1f1f', fg: '#ffd8a8', fs: 72, emissive: 0.8 });
  sign('(הנרגילה)', 0.6, -95, 3.6, -108.9, 0, { bg: '#7a1f1f', fg: '#fff', fs: 44, emissive: 0.6 });
  W.npcSpots.paprika = { x: -95, z: -106, ry: 0 };
  // Ronen's house
  solid(12, 5, 10, 95, 35, mat('#e7e0f0'));
  W.npcSpots.ronen = { x: 92, z: 27, ry: 0 };
  // park with the capoeira roda
  const roda = new THREE.Mesh(new THREE.CircleGeometry(7, 32), mat('#d8c39a')); roda.rotation.x = -Math.PI / 2; roda.position.set(-95, 0.04, 50); roda.receiveShadow = true; scene.add(roda);
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; solid(2.4, 0.5, 0.6, -95 + Math.cos(a) * 9, 50 + Math.sin(a) * 9, mat('#7a5232'), 0, false).rotation.y = -a + Math.PI / 2; }
  // Itche's yard + pergola
  solid(12, 4, 9, -190, 48, mat('#efe2c8'));
  for (const [px, pz] of [[-192, 30], [-178, 30], [-192, 40], [-178, 40]]) solid(0.3, 2.8, 0.3, px, pz, mat('#6b4a2b'), 0, false);
  for (let k = 0; k < 8; k++) { const sl = new THREE.Mesh(new THREE.BoxGeometry(15, 0.12, 0.25), mat('#7a5a3a')); sl.position.set(-185, 2.85, 29.5 + k * 1.5); sl.castShadow = true; scene.add(sl); }
  solid(2, 0.75, 1.2, -185, 35, mat('#e9e4d0'), 0, false);
  W.npcSpots.itche = { x: -185, z: 33.6, ry: 0 };

  function shikunLike(cx, cz, w, d) { const o = solid(w, 13, d, cx, cz, bMat); o.geometry.dispose(); const g = new THREE.BoxGeometry(w, 13, d); const uv = g.attributes.uv, n = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const sx = Math.abs(n.getX(i)) > 0.5 ? d : w; uv.setXY(i, uv.getX(i) * sx / 6, uv.getY(i) * 13 / 6); } o.geometry = g; }
  function hedge(x0, z0, x1, z1) { const o = solid(x1 - x0, 1.2, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2, mat('#3f6b2a'), 0, false); o.position.x -= 6; o.scale.x = 0.6; }

  // ---------- trees, lamps, bins, bus stop ----------
  const trunk = mat('#6b4a2b'), leaf = mat('#3f7a33'), palmLeaf = mat('#4c8a3a'), orange = mat('#ff8c1a');
  const tG2 = [], lG2 = [], pl = [];
  const tree = (x, z, s = 1) => { tG2.push(new THREE.CylinderGeometry(0.22 * s, 0.3 * s, 3 * s, 7).translate(x, 1.5 * s, z)); for (let k = 0; k < 3; k++) lG2.push(new THREE.IcosahedronGeometry((1.6 + rand()) * s, 0).translate(x + (rand() - 0.5) * 1.5, (3.4 + rand()) * s, z + (rand() - 0.5) * 1.5)); box(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 'tree'); };
  const palm = (x, z) => { tG2.push(new THREE.CylinderGeometry(0.18, 0.28, 7, 7).translate(x, 3.5, z)); for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; pl.push(new THREE.BoxGeometry(0.5, 0.05, 3).translate(0, 0, 1.5).rotateX(0.5).rotateY(a).translate(x, 7, z)); } box(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 'tree'); };
  for (const r of ROADS_H) for (let x = -EXT + 10; x < EXT; x += 18) for (const s of [-1, 1]) { const z = r.z + s * (r.w / 2 + 2.3); if (ROADS_V.some(v => Math.abs(v.x - x) < 9)) continue; (r.z === 0 ? palm : tree)(x + rand() * 3, z); }
  for (const r of ROADS_V) for (let z = -EXT + 12; z < EXT; z += 22) for (const s of [-1, 1]) { const x = r.x + s * (r.w / 2 + 2.3); if (ROADS_H.some(h => Math.abs(h.z - z) < 10)) continue; tree(x, z + rand() * 3, 0.9); }
  for (let k = 0; k < 18; k++) { const a = rand() * Math.PI * 2, rr = 12 + rand() * 25; tree(-95 + Math.cos(a) * rr, 50 + Math.sin(a) * rr * 0.9, 1.1); }
  for (let k = 0; k < 6; k++) palm(-125 + k * 12, 88);
  // orchards around the city (pardesim)
  const oG = [];
  for (let x = -330; x <= 330; x += 9) for (let z = -330; z <= 330; z += 9) {
    if (Math.abs(x) < EXT + 12 && Math.abs(z) < EXT + 12) continue; if (rand() < 0.15) continue;
    tG2.push(new THREE.CylinderGeometry(0.15, 0.2, 1.4, 5).translate(x, 0.7, z)); lG2.push(new THREE.IcosahedronGeometry(1.7, 0).translate(x, 2.2, z));
    for (let k = 0; k < 3; k++) oG.push(new THREE.SphereGeometry(0.16, 5, 4).translate(x + (rand() - 0.5) * 2.4, 1.6 + rand() * 1.4, z + (rand() - 0.5) * 2.4));
  }
  shk(tG2, trunk); shk(lG2, leaf); shk(pl, palmLeaf); addMerged(oG, orange);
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
  const binG = []; for (let k = 0; k < 40; k++) { const r = ROADS_H[k % 3]; const x = -EXT + 15 + rand() * (EXT * 2 - 30), z = r.z + (k % 2 ? 1 : -1) * (r.w / 2 + 4.6); binG.push(new THREE.BoxGeometry(1.4, 1.3, 1).translate(x, 0.65, z)); box(x - 0.7, z - 0.5, x + 0.7, z + 0.5, 'bin'); }
  shk(binG, mat('#2f6b3a'));
  // bus stop on the main road
  solid(4, 0.1, 1.6, -20, -9.5, mat('#c0c4c8'), 2.6, false);
  for (const sx of [-1.9, 1.9]) solid(0.1, 2.6, 0.1, -20 + sx, -10.2, mat('#7b8085'), 0, false);
  sign('קו 51 · קו 66', 0.45, -20, 2.25, -9.0, 0, { bg: '#ffffff', fg: '#0b5d1e', fs: 44 });

  // ---------- street signs ----------
  for (const r of ROADS_V) { const s = signMesh(r.name, 0.55, { bg: '#1f5fbf', fg: '#fff', fs: 52 }); s.position.set(r.x + r.w / 2 + 0.4, 2.8, 8.6); s.rotation.y = Math.PI; scene.add(s); solid(0.08, 2.8, 0.08, r.x + r.w / 2 + 0.4, 8.7, mat('#777'), 0, false); }

  buildInteriors(scene, W, solid, sign);
  return W;
}

// ---------- interiors (placed far away; doors teleport) ----------
function buildInteriors(scene, W, solid, sign) {
  const room = (cx, cz, w, d, h, wallCol, floorCol, name, exitTo, opt = {}) => {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(floorCol)); floor.rotation.x = -Math.PI / 2; floor.position.set(cx, 0.02, cz); floor.receiveShadow = true; scene.add(floor);
    const wm = mat(wallCol, { side: THREE.DoubleSide });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(opt.ceil || '#f3efe6', { side: THREE.DoubleSide })); ceil.rotation.x = Math.PI / 2; ceil.position.set(cx, h, cz); scene.add(ceil);
    const wall = (ww, x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(ww, h), wm); m.position.set(x, h / 2, z); m.rotation.y = ry; m.receiveShadow = true; scene.add(m); };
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
  room(zx, zz, 10, 8, 2.7, '#d8cfb8', '#8a6a48', 'zula', 'out_zula', { li: 16 });
  // sofa
  solid(3.6, 0.45, 1.1, zx - 1.5, zz - 3.2, mat('#7a2e2e')); solid(3.6, 0.9, 0.3, zx - 1.5, zz - 3.75, mat('#6a2626'), 0.3, false);
  // CRT TV on a stand
  solid(1.4, 0.6, 0.6, zx - 1.5, zz + 0.2, mat('#4a3626'), 0, true);
  const tv = solid(0.95, 0.75, 0.7, zx - 1.5, zz + 0.2, mat('#2b2b2e'), 0.6, false);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.55), new THREE.MeshBasicMaterial({ color: '#7fb6ff' })); scr.position.set(zx - 1.5, 0.98, zz - 0.16); scr.rotation.y = Math.PI; scene.add(scr); W.tvScreen = scr;
  // PC desk with a CRT monitor + modem
  solid(1.8, 0.75, 0.8, zx + 3.3, zz - 3.3, mat('#c9b48a'));
  solid(0.55, 0.5, 0.5, zx + 3.3, zz - 3.4, mat('#e2dccb'), 0.75, false);
  const mon = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.32), new THREE.MeshBasicMaterial({ color: '#008080' })); mon.position.set(zx + 3.3, 1.02, zz - 3.14); scene.add(mon); W.pcScreen = mon;
  solid(0.3, 0.06, 0.2, zx + 2.75, zz - 3.2, mat('#2d2d2d'), 0.75, false);
  W.triggers.push({ id: 'pc', x: zx + 3.3, z: zz - 2.5, r: 1.3, label: 'מחשב (ICQ)' });
  // mattress, posters, Varda's kitchen corner
  solid(2, 0.25, 1.4, zx + 3.6, zz + 1.6, mat('#e9e2cf'), 0, false);
  sign('TRANCE 2000', 0.7, zx - 4.97, 1.8, zz - 1, Math.PI / 2, { bg: '#1b0f3a', fg: '#39ff14', fs: 60 });
  sign('מכבי פ"ת', 0.6, zx + 4.97, 1.8, zz - 1, -Math.PI / 2, { bg: '#1f5fbf', fg: '#fff', fs: 56 });
  solid(1.4, 0.9, 0.6, zx - 4.2, zz + 2.6, mat('#e8e2d4')); // fridge-ish counter
  solid(0.7, 1.8, 0.7, zx - 4.5, zz + 1.6, mat('#f4f1ea'));
  W.triggers.push({ id: 'fridge', x: zx - 3.6, z: zz + 2.0, r: 1.3, label: 'מקרר (קורנפלקס)' });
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
