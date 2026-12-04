// 3D heads built from the series portraits.
// Each head is a lathe fitted row-by-row to the portrait's silhouette (so hair volume, ears, beard and jaw follow the drawing),
// sculpted with nose / brow / eye sockets / lips / chin, and the portrait is projected onto the face from the front.
// Sides and back take the colours the portrait has near its edge at the same height (hair, skin, beard).
import * as THREE from 'three';

export const HEAD_U = 0.118;           // metres per "eye distance" unit
let DATA = null;
const IMG = {};

export async function loadHeads(base = 'heads/') {
  if (DATA) return DATA;
  DATA = await (await fetch(base + 'heads.json')).json();
  await Promise.all(Object.keys(DATA).map(id => new Promise(res => {
    const im = new Image(); im.onload = () => { IMG[id] = im; res(); }; im.onerror = () => res(); im.src = base + id + '.webp';
  })));
  // Ronen's portrait has a light kippah on top: give him dark hair at the back
  if (DATA.ronen) DATA.ronen.hairOverride = [42, 30, 22];
  return DATA;
}
export const hasPortrait = id => !!(DATA && DATA[id] && IMG[id]);

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lin = c => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);

function headMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.72, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fw; varying float vFw;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFw = fw;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFw;')
      .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 tx = texture2D(map, vMapUv);
  diffuseColor.rgb = mix(vColor, tx.rgb, clamp(vFw * tx.a, 0.0, 1.0));
#endif`).replace('#include <color_fragment>', '');
  };
  return m;
}

// profile rows: [y (down, eye units, 0 = eye line), L, R, colL, colR, colC]
function buildGeometry(prof, d, opt = {}) {
  const N = prof.length, M = 44;
  const pos = [], uv = [], col = [], fw = [], idx = [];
  const emu = d.mouthY;                       // eye->mouth distance in eye units (positive, downward)
  const maxR = opt.maxR || 1.75;
  const hair = d.hairOverride || d.hair;
  const rowsXY = prof.map(r => {
    const Y = -r[0]; let L = r[1], R = r[2]; let xc = (L + R) / 2, rx = (R - L) / 2;
    if (rx > maxR) { rx = maxR; }
    xc = THREE.MathUtils.clamp(xc, -0.25, 0.25);
    return { Y, xc, rx, cl: r[3], cr: r[4], cc: r[5] };
  });
  // smooth radii a little (drawn outlines are wobbly)
  for (let k = 0; k < 2; k++) for (let i = 1; i < N - 1; i++) rowsXY[i].rx = (rowsXY[i - 1].rx + 2 * rowsXY[i].rx + rowsXY[i + 1].rx) / 4;
  // ears: the silhouette is wider where the ears stick out. Keep the skull smooth and add ears as their own shapes.
  const rxAt = Y => { let best = rowsXY[0]; for (const r of rowsXY) if (Math.abs(r.Y - Y) < Math.abs(best.Y - Y)) best = r; return best.rx; };
  const yF = 0.55, yJ = -emu * 1.05, rF = rxAt(yF), rJ = rxAt(yJ);
  const ear = { y0: 9, y1: -9, w: 0 };
  for (const r of rowsXY) {
    if (r.Y < yF && r.Y > yJ) {
      const k = (yF - r.Y) / (yF - yJ); const base = (rF * (1 - k) + rJ * k) * (1 + 0.06 * Math.sin(k * Math.PI));
      if (r.rx > base * 1.05) { const extra = r.rx - base; if (extra > 0.08) { ear.y0 = Math.min(ear.y0, r.Y); ear.y1 = Math.max(ear.y1, r.Y); ear.w = Math.max(ear.w, extra); ear.base = base; } r.rx = base * 1.05; }
    }
  }
  // smooth the side colours vertically (the drawings have strokes that would read as stripes)
  const blur = key => {
    const src = rowsXY.map(r => r[key]);
    for (let i = 0; i < N; i++) {
      let s = [0, 0, 0], n = 0;
      for (let k = -4; k <= 4; k++) { const c = src[Math.min(N - 1, Math.max(0, i + k))]; const w = 5 - Math.abs(k); s[0] += c[0] * w; s[1] += c[1] * w; s[2] += c[2] * w; n += w; }
      rowsXY[i][key] = s.map(v => v / n);
    }
  };
  blur('cl'); blur('cr'); blur('cc');
  const topY = rowsXY[0].Y, botY = rowsXY[N - 1].Y, H = topY - botY;
  const u0 = x => (d.ecx + x * d.ipd) * d.scale / d.w;
  const v0 = Y => 1 - ((d.ey - Y * d.ipd - d.oy) * d.scale) / d.h;
  for (let i = 0; i < N; i++) {
    const r = rowsXY[i]; const t = (r.Y - botY) / H;              // 0 bottom .. 1 top
    const rz = r.rx * 1.06, z0 = -r.rx * 0.2;
    const isHairRow = r.Y > 0.55;                                 // above the brows
    for (let j = 0; j <= M; j++) {
      const ph = (j / M) * Math.PI * 2;                           // 0 = front
      const s = Math.sin(ph), c = Math.cos(ph);
      let x = r.xc + r.rx * s;
      let z = z0 + rz * (c > 0 ? Math.pow(c, 0.62) : c);         // fuller, flatter face
      const front = Math.max(0, c);
      // ---- sculpt (only on the face) ----
      const X = x;
      const Y = r.Y;
      // nose: ridge from bridge to tip, tip at ~0.62 of eye->mouth
      const nY0 = -0.05 * emu, nY1 = -0.66 * emu;
      if (Y < nY0 && Y > nY1 - 0.15) {
        const along = (nY0 - Y) / (nY0 - nY1);                    // 0 bridge .. 1 tip
        const ramp = along < 1 ? 0.08 + 0.26 * along * along : 0.34 * Math.max(0, 1 - (along - 1) * 6);
        const w = 0.17 + 0.12 * Math.min(1, along);
        z += ramp * Math.exp(-(X * X) / (w * w)) * front;
      }
      // nostrils / wings
      z += 0.07 * Math.exp(-(((Math.abs(X) - 0.18) ** 2) / 0.012 + ((Y - nY1) ** 2) / 0.02)) * front;
      // eye sockets
      z -= 0.085 * Math.exp(-(((Math.abs(X) - 0.5) ** 2) / 0.05 + (Y ** 2) / 0.035)) * front;
      // brow ridge
      z += 0.05 * Math.exp(-((Y - 0.3) ** 2) / 0.02) * sm(1.0, 0.4, Math.abs(X)) * front;
      // cheekbones
      z += 0.04 * Math.exp(-(((Math.abs(X) - 0.62) ** 2) / 0.05 + ((Y + 0.45 * emu) ** 2) / 0.05)) * front;
      // lips
      z += 0.06 * Math.exp(-((X * X) / 0.09 + ((Y + emu) ** 2) / 0.02)) * front;
      // chin
      z += 0.06 * Math.exp(-((X * X) / 0.12 + ((Y + 1.45 * emu) ** 2) / 0.05)) * front;
      // flatten temples a bit at eye level so ears read
      pos.push(x * HEAD_U, Y * HEAD_U, z * HEAD_U);
      uv.push(u0(x), v0(Y));
      const f = sm(0.36, 0.72, c);
      fw.push(f);
      // side / back colour: edge colour at this height
      const kk = (s + 1) / 2;
      let cc = [r.cl[0] * (1 - kk) + r.cr[0] * kk, r.cl[1] * (1 - kk) + r.cr[1] * kk, r.cl[2] * (1 - kk) + r.cr[2] * kk];
      if (c < -0.2 && isHairRow && !opt.bald) cc = [cc[0] * 0.5 + hair[0] * 0.5, cc[1] * 0.5 + hair[1] * 0.5, cc[2] * 0.5 + hair[2] * 0.5];
      if (t > 0.9) { const k2 = sm(0.9, 1, t); cc = [cc[0] * (1 - k2) + hair[0] * k2, cc[1] * (1 - k2) + hair[1] * k2, cc[2] * (1 - k2) + hair[2] * k2]; }
      const C = lin(cc); col.push(C.r, C.g, C.b);
    }
  }
  // top cap + bottom cap
  const capTop = pos.length / 3; { const r = rowsXY[0]; pos.push(r.xc * HEAD_U, (r.Y + 0.12) * HEAD_U, -r.rx * 0.15 * HEAD_U); uv.push(u0(r.xc), v0(r.Y + 0.12)); fw.push(0); const C = lin(d.hairOverride || r.cc); col.push(C.r, C.g, C.b); }
  const capBot = pos.length / 3; { const r = rowsXY[N - 1]; pos.push(r.xc * HEAD_U, (r.Y - 0.05) * HEAD_U, -r.rx * 0.2 * HEAD_U); uv.push(u0(r.xc), v0(r.Y)); fw.push(0); const C = lin(r.cc); col.push(C.r, C.g, C.b); }
  const W = M + 1;
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < M; j++) {
    const a = i * W + j, b = a + 1, c2 = a + W, e = c2 + 1;
    idx.push(a, c2, b, b, c2, e);
  }
  for (let j = 0; j < M; j++) { idx.push(capTop, j, j + 1); const a = (N - 1) * W + j; idx.push(capBot, a + 1, a); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('fw', new THREE.Float32BufferAttribute(fw, 1));
  g.setIndex(idx); g.computeVertexNormals();
  return { geo: g, topY: (topY + 0.12) * HEAD_U, botY: botY * HEAD_U, neckR: rowsXY[N - 1].rx * HEAD_U * 0.7, rows: rowsXY, ear: ear.w > 0.08 && ear.y1 - ear.y0 > 0.2 ? ear : null };
}
function addEars(g, built, skinRGB, yOff) {
  const e = built.ear; if (!e) return;
  const mat = new THREE.MeshStandardMaterial({ color: lin(skinRGB), roughness: 0.7 });
  const h = Math.min(0.95, e.y1 - e.y0), cy = (e.y0 + e.y1) / 2;
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), mat);
    m.scale.set(Math.min(0.2, e.w) * HEAD_U, h * 0.55 * HEAD_U, 0.3 * HEAD_U);
    m.position.set(s * (e.base * 1.0) * HEAD_U, cy * HEAD_U + yOff, -0.12 * HEAD_U); m.rotation.y = s * 0.35; m.castShadow = true;
    g.add(m);
  }
}

// ---------- portrait heads ----------
export function makePortraitHead(id, opt = {}) {
  const d0 = DATA[id], im = IMG[id];
  const cv = document.createElement('canvas'); cv.width = d0.w; cv.height = d0.h;
  const cx = cv.getContext('2d'); cx.drawImage(im, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const d = Object.assign({}, d0, { mouthY: (d0.mouth[1] - d0.ey) / d0.ipd });
  const built = buildGeometry(d0.prof, d, opt);
  const mesh = new THREE.Mesh(built.geo, headMaterial(tex)); mesh.castShadow = true;
  const g = new THREE.Group(); g.add(mesh);
  // the head origin is at the eye line; move so the bottom of the head sits at y=0
  mesh.position.y = -built.botY;
  addEars(g, built, d0.skin || [220, 160, 120], -built.botY);
  // animated face (mouth + blink) drawn on the canvas
  const S = d0.scale, oy = d0.oy;
  const mx = d0.mouth[0] * S, my = (d0.mouth[1] - oy) * S, mw = d0.mouth[2] * S;
  const eyes = d0.eyes.map(([x, y]) => [x * S, (y - oy) * S]), er = d0.er * S;
  const mc = d0.mouthColor, lid = d0.lid || d0.skin || [220, 160, 120];
  let talk = 0, shown = 0, blinkT = 2 + Math.random() * 3, blink = 0;
  const redraw = () => {
    cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(im, 0, 0);
    if (shown > 0.04) {
      const h = mw * (0.08 + 0.32 * shown);
      cx.fillStyle = `rgb(${mc[0] * 0.35 | 0},${mc[1] * 0.25 | 0},${mc[2] * 0.25 | 0})`;
      cx.beginPath(); cx.ellipse(mx, my + h * 0.15, mw * 0.42, h * 0.5, 0, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = 'rgba(245,240,230,.9)'; cx.fillRect(mx - mw * 0.3, my + h * 0.15 - h * 0.5, mw * 0.6, h * 0.16);
    }
    if (blink > 0 && !d0.noBlink) {
      cx.fillStyle = `rgb(${lid[0]},${lid[1]},${lid[2]})`;
      for (const [ex, ey] of eyes) { cx.beginPath(); cx.ellipse(ex, ey, er * 1.25, er * 0.95, 0, 0, Math.PI * 2); cx.fill(); cx.strokeStyle = 'rgba(40,25,15,.8)'; cx.lineWidth = Math.max(1.5, er * 0.15); cx.beginPath(); cx.moveTo(ex - er * 1.1, ey + er * 0.2); cx.quadraticCurveTo(ex, ey + er * 0.6, ex + er * 1.1, ey + er * 0.2); cx.stroke(); }
    }
    tex.needsUpdate = true;
  };
  return {
    group: g, height: built.topY - built.botY, neckR: built.neckR, mesh,
    setTalk(v) { talk = v; },
    update(dt) {
      const target = talk > 0.05 ? (0.35 + 0.65 * Math.abs(Math.sin(performance.now() / 70))) * Math.min(1, talk * 1.6) : 0;
      const prev = shown; shown += (target - shown) * Math.min(1, dt * 18);
      blinkT -= dt; let changed = Math.abs(prev - shown) > 0.03 || (shown < 0.04 && prev >= 0.04);
      if (blinkT < 0) { blink = 0.13; blinkT = 2.5 + Math.random() * 4; changed = true; }
      if (blink > 0) { blink -= dt; if (blink <= 0) changed = true; }
      if (changed) redraw();
    }
  };
}

// ---------- drawn heads for characters without a portrait (Varda, Kaplinsky, Omer, Izzy...) ----------
export function makeVectorHead(o) {
  const W = 256, Hh = 320;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = Hh; const c = cv.getContext('2d');
  const skin = o.skin || '#d9a27a', hair = o.hair || '#1e1510';
  const ecx = W / 2, ey = 140, ipd = 62;
  const drawFace = (talk, blink) => {
    c.clearRect(0, 0, W, Hh);
    // skin oval
    c.fillStyle = skin; c.beginPath(); c.ellipse(ecx, 160, 92, 128, 0, 0, Math.PI * 2); c.fill();
    // shading
    const g = c.createRadialGradient(ecx - 20, 120, 10, ecx, 160, 140); g.addColorStop(0, 'rgba(255,240,220,.25)'); g.addColorStop(1, 'rgba(80,40,20,.35)'); c.fillStyle = g; c.fill();
    if (!o.bald) { c.fillStyle = hair; c.beginPath(); c.ellipse(ecx, 70, 96, o.bowl ? 80 : 58, 0, Math.PI, 0); c.fill(); if (o.bowl) c.fillRect(ecx - 96, 66, 192, 30); }
    if (o.stubble) { c.fillStyle = 'rgba(40,30,25,.28)'; c.beginPath(); c.ellipse(ecx, 225, 70, 55, 0, 0, Math.PI); c.fill(); }
    // brows
    c.strokeStyle = o.bald && !o.brows ? '#3a2a20' : hair === '#f2f1ec' ? '#ddd' : '#2a1c14'; c.lineWidth = 7; c.lineCap = 'round';
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(ecx + s * 14, ey - 26 + (o.hawk ? 4 : 0)); c.lineTo(ecx + s * 48, ey - 30 - (o.hawk ? -6 : 0)); c.stroke(); }
    // eyes
    for (const s of [-1, 1]) {
      const x = ecx + s * ipd / 2;
      if (blink) { c.strokeStyle = '#2a1c14'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 13, ey); c.lineTo(x + 13, ey); c.stroke(); continue; }
      c.fillStyle = '#fbf8f0'; c.beginPath(); c.ellipse(x, ey, 15, o.hawk ? 7 : 10, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3b2a1e'; c.beginPath(); c.arc(x, ey, 6.5, 0, Math.PI * 2); c.fill();
    }
    if (o.shades) { c.fillStyle = '#111'; c.beginPath(); c.roundRect(ecx - 70, ey - 16, 60, 30, 8); c.roundRect(ecx + 10, ey - 16, 60, 30, 8); c.fill(); c.fillRect(ecx - 12, ey - 8, 24, 5); }
    if (o.glasses) { c.strokeStyle = o.glasses; c.lineWidth = 4; c.beginPath(); c.roundRect(ecx - 68, ey - 18, 54, 36, 10); c.roundRect(ecx + 14, ey - 18, 54, 36, 10); c.stroke(); c.beginPath(); c.moveTo(ecx - 14, ey - 4); c.lineTo(ecx + 14, ey - 4); c.stroke(); }
    // nose
    c.strokeStyle = 'rgba(90,50,30,.6)'; c.lineWidth = 4; c.beginPath(); c.moveTo(ecx + 4, ey + 10); c.quadraticCurveTo(ecx + 14, ey + 52, ecx - 6, ey + 56); c.stroke();
    // moustache
    if (o.stache) { c.fillStyle = hair === '#f2f1ec' ? '#ddd' : '#22170f'; c.beginPath(); c.ellipse(ecx - 20, ey + 72, 26, 10, -0.2, 0, Math.PI * 2); c.ellipse(ecx + 20, ey + 72, 26, 10, 0.2, 0, Math.PI * 2); c.fill(); }
    // mouth
    const my = ey + 92;
    if (talk > 0.05) { c.fillStyle = '#4a1a14'; c.beginPath(); c.ellipse(ecx, my, 22, 6 + 16 * talk, 0, 0, Math.PI * 2); c.fill(); }
    else { c.strokeStyle = '#7a3324'; c.lineWidth = 5; c.beginPath(); c.moveTo(ecx - 22, my); c.quadraticCurveTo(ecx, my + (o.smile ? 12 : 3), ecx + 22, my); c.stroke(); }
    if (o.lips) { c.fillStyle = o.lips; c.globalAlpha = 0.6; c.beginPath(); c.ellipse(ecx, my, 22, 6, 0, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; }
    // ears
    c.fillStyle = skin; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(ecx + s * 94, ey + 18, 12, 24, 0, 0, Math.PI * 2); c.fill(); }
  };
  drawFace(0, false);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  // synthetic profile (an egg)
  const hexA = h => { const C = new THREE.Color(h); C.convertLinearToSRGB(); return [C.r * 255, C.g * 255, C.b * 255]; };
  const sk = hexA(skin), hr = hexA(hair);
  const prof = [];
  const top = 160 - 128, bot = 160 + 128, N = 30;
  for (let i = 0; i <= N; i++) {
    const y = top + 4 + (bot - top - 8) * i / N; const k = (y - 160) / 128; const hw = 92 * Math.sqrt(Math.max(0.02, 1 - k * k)) * (y > 160 ? 1 - 0.18 * k : 1);
    const isHair = !o.bald && (y < 96 || (o.bowl && y < 120));
    const cc = isHair ? hr : sk; prof.push([(y - ey) / ipd, -hw / ipd, hw / ipd, cc, cc, cc]);
  }
  const d = { w: W, h: Hh, scale: 1, oy: 0, ecx, ey, ipd, hair: o.bald ? sk : hr, mouthY: 92 / ipd };
  const built = buildGeometry(prof, d, { bald: o.bald });
  const mesh = new THREE.Mesh(built.geo, headMaterial(tex)); mesh.castShadow = true; mesh.position.y = -built.botY;
  const g = new THREE.Group(); g.add(mesh);
  let talk = 0, shown = 0, blinkT = 3, blink = 0;
  return {
    group: g, height: built.topY - built.botY, neckR: built.neckR, mesh,
    setTalk(v) { talk = v; },
    update(dt) {
      const target = talk > 0.05 ? 0.3 + 0.7 * Math.abs(Math.sin(performance.now() / 75)) : 0;
      const prev = shown; shown += (target - shown) * Math.min(1, dt * 16); blinkT -= dt;
      let ch = Math.abs(prev - shown) > 0.05 || (shown < 0.05 && prev >= 0.05);
      if (blinkT < 0) { blink = 0.12; blinkT = 3 + Math.random() * 3; ch = true; }
      if (blink > 0) { blink -= dt; if (blink <= 0) ch = true; }
      if (ch) { drawFace(shown, blink > 0); tex.needsUpdate = true; }
    }
  };
}
