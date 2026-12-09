// 3D heads: a real scanned human head (Lee Perry-Smith, Infinite Realities, CC BY 3.0) reshaped for each friend.
// The series portrait is projected onto the face; the profile and back continue it: skin, ears, beard that wraps the jaw,
// and a separate hair volume (sides, crown and back) in each friend's hair colour. Mouth and eyes animate on the portrait.
import * as THREE from 'three';

// model landmarks (model units): eye line, mouth, chin, top, face centre
const M = { eyeY: 1.65, mouthY: 0.45, chinY: -0.7, topY: 3.95, cx: -0.09, ipd: 1.22, cutY: -1.55 };
export const HEAD_K = 0.094;          // metres per model unit (≈0.44 m head: caricature-big like the series)
let DATA = null, BASE = null;
const IMG = {};

export async function loadHeads(base = 'heads/') {
  if (DATA) return DATA;
  DATA = await fetch(base + 'heads.json').then(r => r.json());
  await loadBaked((typeof window !== 'undefined' && window.HEADS3D_DIR) || 'heads3d/');
  await Promise.all(Object.keys(DATA).map(id => new Promise(res => {
    const im = new Image(); im.onload = () => { IMG[id] = im; res(); }; im.onerror = () => res(); im.src = base + id + '.webp';
  })));
  return DATA;
}
export const hasPortrait = id => !!(DATA && DATA[id] && IMG[id]);

// ---------- baked personal heads (built offline from the drawings with MediaPipe face landmarks) ----------
let BK = null;
async function loadBaked(dir) {
  const [meta, base] = await Promise.all([fetch(dir + 'heads3d.json').then(r => r.json()), fetch(dir + 'base.bin').then(r => r.arrayBuffer())]);
  const hv = new Uint32Array(base, 0, 2); const n = hv[0], m = hv[1];
  const uv = new Float32Array(base, 8, n * 2), index = new Uint32Array(base, 8 + n * 8, m * 3);
  BK = { meta, n, uv, index, per: {} };
  // shared skin detail from the scan: relief (pores, lids, lips) and shine (wet eyes and lips, oily nose)
  const ld = src => new Promise(res => { const im = new Image(); im.onload = () => { const t = new THREE.Texture(im); t.needsUpdate = true; t.anisotropy = 8; res(t); }; im.onerror = () => res(null); im.src = dir + src; });
  [BK.skinN, BK.skinR] = await Promise.all([ld('skin_n.jpg'), ld('skin_r.jpg')]);
  const ids = Object.keys(meta); let got = 0; const tick = () => { got++; if (typeof window !== 'undefined' && window.__ldHead) window.__ldHead(got, ids.length); };
  // one friend's head failing to download must not stop the game from loading (he gets the simple head instead)
  await Promise.all(ids.map(async id => { try {
    const [buf, img] = await Promise.all([fetch(dir + id + '.bin').then(r => r.arrayBuffer()), new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = dir + id + '.jpg'; })]);
    let himg = null; if (meta[id].v2) himg = await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = dir + id + '_h.jpg'; });
    let fimg = null; if (meta[id].decals) fimg = await new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = dir + id + '_f.png'; });
    BK.per[id] = { pos: new Float32Array(buf, 0, n * 3), thick: new Float32Array(buf, n * 12, n), long: new Float32Array(buf, n * 16, n), img, himg, fimg };
  } catch (e) { } tick(); }));
}
export const hasBaked = id => !!(BK && BK.per[id]);
// per-friend hair tweaks on top of the baked data: Rico's middle parting (his long hair frames the face instead of
// covering it), Arie's short hair combed back off a higher forehead, Sapo's curls a little lower
const TWEAK = { rico: { part: true, lift: 0.05 }, pesach: { back: true, lift: 0.12 }, sapo: { lift: 0.18 } };
export const skinOf = id => BK && BK.meta[id] ? BK.meta[id].skin : null;
export function makeBakedHead(id, opt = {}) {
  const B = BK, P = B.per[id], mt = Object.assign({}, B.meta[id], TWEAK[id] || {}), n = B.n;
  const cv = document.createElement('canvas'); cv.width = P.img.width; cv.height = P.img.height; const cx = cv.getContext('2d'); cx.drawImage(P.img, 0, 0);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.pos), 3)); g.setAttribute('uv', new THREE.BufferAttribute(B.uv, 2));
  if (opt.neckCut != null) { // on a full body: the head ends just under the jaw, the body's own neck continues it
    const I = B.index, pos = P.pos, cut = mt.chinY - opt.neckCut, out = [];
    for (let t = 0; t < I.length; t += 3) { let lo = Infinity; for (let k = 0; k < 3; k++) lo = Math.min(lo, pos[I[t + k] * 3 + 1]); if (lo > cut) out.push(I[t], I[t + 1], I[t + 2]); }
    if (mt.fill) out.push(...mt.fill);
    g.setIndex(new THREE.BufferAttribute(new (I.constructor)(out), 1));
  } else if (mt.fill) { const I = B.index, out = new (I.constructor)(I.length + mt.fill.length); out.set(I); out.set(mt.fill, I.length); g.setIndex(new THREE.BufferAttribute(out, 1)); }
  else g.setIndex(new THREE.BufferAttribute(B.index, 1));
  g.computeVertexNormals();   // (eye/mouth hole fills, when a head has them, close the scan's openings)
  // skin: scan relief + shine maps, and a soft reddish sheen at grazing angles (light scattering under the skin)
  const mat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 1, roughnessMap: B.skinR, normalMap: B.skinN, normalScale: new THREE.Vector2(0.55, 0.55), metalness: 0,
    sheen: 0.35, sheenColor: new THREE.Color('#ff9a7a'), sheenColorMap: tex, sheenRoughness: 0.55, specularIntensity: 0.55 });   // the sheen follows the skin's own colour: no orange glow on painted hair or brows
  skinScatter(mat);
  if (mt.photo) {   // photo heads: the photo already carries its own light and shade, so the scene light shouldn't double it
    const qp = new URLSearchParams(location.search);
    const em = +(qp.get('em') ?? 0.28), ns = +(qp.get('ns') ?? 0.2);
    mat.emissiveMap = tex; mat.emissive = new THREE.Color(em, em, em); mat.color = new THREE.Color(1 - em * 0.9, 1 - em * 0.9, 1 - em * 0.9);
    mat.normalScale.set(ns, ns);
    if (mt.mouthfix || qp.has('norough')) { mat.roughnessMap = null; mat.roughness = 0.62; mat.specularIntensity = 0.35; if (mat.isMeshPhysicalMaterial) mat.sheen = 0.15; if (!qp.has('keepnm')) mat.normalMap = null; }   // the scan's wet eyes/lips shine sat on the photo as white blobs   // no wet-lip glare over the photo's smile
  }
  const head = new THREE.Mesh(g, mat); head.castShadow = true;
  // ---- a small face rig: the jaw really opens when talking, brows lift on emphasis ----
  const rig = (() => {
    const U = B.uv, pos = P.pos; let best = 1e9, mi = 0, bi = 0, bb = 1e9;
    const brw = mt.eyes ? [(mt.eyes[0].u[0] + mt.eyes[1].u[0]) / 2, (mt.eyes[0].u[1] + mt.eyes[1].u[1]) / 2] : null;
    for (let i = 0; i < n; i++) { const du = U[i * 2] - mt.mouth.c[0], dv = U[i * 2 + 1] - mt.mouth.c[1], d = du * du + dv * dv; if (d < best) { best = d; mi = i; } if (brw) { const e = (U[i * 2] - brw[0]) ** 2 + (U[i * 2 + 1] - brw[1]) ** 2; if (e < bb) { bb = e; bi = i; } } }
    const my = pos[mi * 3 + 1], mz = pos[mi * 3 + 2], cx = mt.cx, ey = pos[bi * 3 + 1];
    const py = my + 0.35, pz = mz - 2.1;           // jaw hinge, in front of the ears
    const jw = new Float32Array(n), bw = new Float32Array(n);
    const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3] - cx, y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      jw[i] = sst(my + 0.06, my - 0.22, y) * sst(pz - 0.2, pz + 1.0, z) * sst(1.9, 1.2, Math.abs(x)) * sst(mt.chinY - 1.1, mt.chinY - 0.4, y);
      bw[i] = sst(ey + 0.05, ey + 0.35, y) * sst(ey + 1.0, ey + 0.5, y) * sst(mz - 1.0, mz - 0.4, z) * sst(1.5, 0.7, Math.abs(x));
    }
    const base = new Float32Array(pos), arr = g.attributes.position.array;
    let lastJ = -1, lastB = -1;
    return (jaw, brow) => {
      if (Math.abs(jaw - lastJ) < 0.003 && Math.abs(brow - lastB) < 0.003) return; lastJ = jaw; lastB = brow;
      const a = jaw * 0.2, ca = Math.cos(a), sa = Math.sin(a);
      for (let i = 0; i < n; i++) {
        let y = base[i * 3 + 1], z = base[i * 3 + 2];
        if (jw[i] > 0) { const dy = y - py, dz = z - pz, ry = dy * ca - dz * sa, rz = dy * sa + dz * ca; y += (py + ry - y) * jw[i]; z += (pz + rz - z) * jw[i]; }
        if (bw[i] > 0) y += brow * 0.09 * bw[i];
        arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
      }
      g.attributes.position.needsUpdate = true; g.computeVertexNormals();
    };
  })();
  const inner = new THREE.Group(); inner.add(head);
  // hair volume: push the hair area of the surface outwards (and down at the back for long hair)
  if (!mt.bald) {
    // normals averaged across UV seams, so the hair shell doesn't split open along the back of the head
    const N = weldedNormals(g.attributes.normal.array, P.pos, n), hp = new Float32Array(n * 3), on = new Uint8Array(n), aT = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = mt.v2 ? P.thick[i] : (P.thick[i] > 0.005 ? 0.07 + P.thick[i] * 1.1 : 0), L = P.long[i]; aT[i] = t + L * 0.3;
      on[i] = t > (mt.v2 ? 0.004 : 0) || L > 0.05 ? 1 : 0;
      hp[i * 3] = P.pos[i * 3] + N[i * 3] * (t + L * 0.25); hp[i * 3 + 1] = P.pos[i * 3 + 1] + N[i * 3 + 1] * t - L * 1.4; hp[i * 3 + 2] = P.pos[i * 3 + 2] + N[i * 3 + 2] * (t + L * 0.25) - L * 0.2;
    }
    const I = B.index, idx = []; for (let k = 0; k < I.length; k += 3) if (on[I[k]] && on[I[k + 1]] && on[I[k + 2]]) idx.push(I[k], I[k + 1], I[k + 2]);
    if (idx.length) {
      const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3)); hg.setAttribute('uv', new THREE.BufferAttribute(B.uv, 2)); hg.setIndex(idx); hg.computeVertexNormals();
      if (mt.v2) { const hn = weldedNormals(hg.attributes.normal.array, hp, n); hg.attributes.normal.array.set(hn); }
      let htex = tex; if (P.himg) { htex = new THREE.Texture(P.himg); htex.colorSpace = THREE.SRGBColorSpace; htex.anisotropy = 8; htex.needsUpdate = true; }
      if (!mt.v2) {
        const hair = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ map: htex, roughness: 0.72, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })); hair.castShadow = true; inner.add(hair);
      } else {
        // real-looking hair: strands flowing from the crown, a wispy (not cut) hairline, a moving sheen along the strands,
        // and two thin outer shells of loose strands for volume — all in the shader, nothing extra to download
        hg.setAttribute('aT', new THREE.BufferAttribute(aT, 1));
        hg.computeBoundingBox(); const bb = hg.boundingBox;
        const crown = new THREE.Vector3(mt.cx ?? (bb.min.x + bb.max.x) / 2, bb.max.y + 0.2, bb.min.z + (bb.max.z - bb.min.z) * 0.38);
        const ctrH = new THREE.Vector3(crown.x, bb.min.y + (bb.max.y - bb.min.y) * 0.45, crown.z);
        const layers = new URLSearchParams(location.search).has('hair1') ? [0] : [0, 1, 2];
        const qh = new URLSearchParams(location.search);
        const cards = mt.photo && !qh.has('nocards');
        for (const k of (cards ? [0] : layers)) {
          const m = hairMaterial(htex, k, crown, ctrH);
          if (cards) m.color.setScalar(0.72);   // the shell is just the dark base under the strands
          const h = new THREE.Mesh(hg, m); h.castShadow = k === 0; if (k) h.renderOrder = k; inner.add(h);
        }
        if (cards) inner.add(makeHairCards(P.pos, N, aT, idx, mt, crown, htex));
      }
    }
  }
  // eyes and smile at full resolution: small decals that hug the face (photo heads that have them)
  let mouthDecal = null;
  if (mt.decals && P.fimg && !new URLSearchParams(location.search).has('nodecal')) {
    const ft = new THREE.Texture(P.fimg); ft.colorSpace = THREE.SRGBColorSpace; ft.anisotropy = 8; ft.needsUpdate = true;
    const dm = new THREE.MeshStandardMaterial({ map: ft, transparent: true, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    mt.decals.forEach((d, k) => {
      const nv = (d.gw + 1) * (d.gh + 1), pos = new Float32Array(d.p), uv = new Float32Array(nv * 2), idx = [];
      const T = mt.decals.length;
      for (let j = 0; j <= d.gh; j++) for (let i = 0; i <= d.gw; i++) { const q = j * (d.gw + 1) + i; uv[q * 2] = i / d.gw; uv[q * 2 + 1] = 1 - (k + j / d.gh) / T; }
      for (let j = 0; j < d.gh; j++) for (let i = 0; i < d.gw; i++) { const a = j * (d.gw + 1) + i, b = a + 1, c = a + d.gw + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); dg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); dg.setIndex(idx); dg.computeVertexNormals();
      const dmesh = new THREE.Mesh(dg, dm); dmesh.renderOrder = 2; inner.add(dmesh); if (k === 2) mouthDecal = dmesh;
    });
  }
  if (mt.v2 && mt.long) inner.add(makeCurtain(P.pos, n, mt, P.himg));
  if (mt.beardLong && mt.mouth3d) inner.add(makeBeard(P.pos, n, mt));
  const grp = new THREE.Group(); grp.add(inner);
  inner.scale.setScalar(HEAD_K); inner.position.set(-mt.cx * HEAD_K, -mt.chinY * HEAD_K, 0.02);
  // talking mouth + blinking, drawn on the baked texture at the landmark positions
  const W = cv.width, H = cv.height, P2 = a => [a[0] * W, (1 - a[1]) * H];
  // a landmark that landed on a texture seam (far from its feature) would draw a huge dark blob: put it back next to the centre
  const fix = (f, w, h) => { const c = f.c, g = (a, dx, dy, lim) => (a && Math.abs(a[0] - c[0]) < lim && Math.abs(a[1] - c[1]) < lim) ? a : [c[0] + dx, c[1] + dy];
    return { c, l: g(f.l, -w, 0, w * 1.8), r: g(f.r, w, 0, w * 1.8), u: g(f.u, 0, -h, w * 1.2), d: g(f.d, 0, h, w * 1.2) }; };
  const mo = fix(mt.mouth, 0.058, 0.012);
  const mc = P2(mo.c), ml = P2(mo.l), mr = P2(mo.r), mu = P2(mo.u), md = P2(mo.d);
  const mw = Math.hypot(mr[0] - ml[0], mr[1] - ml[1]), mh = Math.hypot(md[0] - mu[0], md[1] - mu[1]), mang = Math.atan2(mr[1] - ml[1], mr[0] - ml[0]);
  const eyes = mt.eyes.map(e0 => { const e = fix(e0, 0.024, 0.006), c = P2(e.c), l = P2(e.l), r = P2(e.r), u = P2(e.u), d = P2(e.d); return { c, w: Math.hypot(r[0] - l[0], r[1] - l[1]), h: Math.hypot(d[0] - u[0], d[1] - u[1]), a: Math.atan2(r[1] - l[1], r[0] - l[0]) }; });
  const base = document.createElement('canvas'); base.width = W; base.height = H; base.getContext('2d').drawImage(P.img, 0, 0);
  let browS = 0, talk = 0, shown = 0, blinkT = 2 + Math.random() * 3, blink = 0; const lid = mt.lid, mcol = mt.mouthColor;
  const redraw = () => {
    cx.drawImage(base, 0, 0);
    if (shown > 0.04) {
      cx.save(); cx.translate(mc[0], mc[1]); cx.rotate(mang);
      cx.fillStyle = `rgb(${mcol[0] * 0.3 | 0},${mcol[1] * 0.2 | 0},${mcol[2] * 0.2 | 0})`;
      cx.beginPath(); cx.ellipse(0, 0, mw * 0.42, Math.max(1, mh * (0.12 + 0.45 * shown)), 0, 0, Math.PI * 2); cx.fill(); cx.restore();
    }
    if (blink > 0 && !mt.noBlink) {
      cx.fillStyle = `rgb(${lid[0]},${lid[1]},${lid[2]})`;
      for (const e of eyes) { cx.save(); cx.translate(e.c[0], e.c[1]); cx.rotate(e.a); cx.beginPath(); cx.ellipse(0, 0, e.w * 0.6, Math.max(2, e.h * 0.9), 0, 0, Math.PI * 2); cx.fill(); cx.strokeStyle = 'rgba(40,25,15,.75)'; cx.lineWidth = Math.max(1.5, e.w * 0.06); cx.beginPath(); cx.moveTo(-e.w * 0.5, 0); cx.lineTo(e.w * 0.5, 0); cx.stroke(); cx.restore(); }
    }
    tex.needsUpdate = true;
  };
  return {
    group: grp, height: (mt.topY - mt.chinY) * HEAD_K, look: mt,
    setTalk(v) { talk = v; },
    update(dt) {
      const target = talk > 0.05 ? (0.35 + 0.65 * Math.abs(Math.sin(performance.now() / 70))) * Math.min(1, talk * 1.6) : 0;
      const prev = shown; shown += (target - shown) * Math.min(1, dt * 18);
      blinkT -= dt; let ch = Math.abs(prev - shown) > 0.03 || (shown < 0.04 && prev >= 0.04);
      if (blinkT < 0) { blink = 0.13; blinkT = 2.5 + Math.random() * 4; ch = true; }
      if (blink > 0) { blink -= dt; if (blink <= 0) ch = true; }
      if (ch) redraw();
      if (mouthDecal) mouthDecal.visible = shown < 0.04;
      // jaw follows the voice; brows lift on loud syllables and when the voice starts
      const jawT = shown * (0.6 + 0.4 * Math.sin(performance.now() / 95));
      browS += ((talk > 0.5 ? 0.8 : talk > 0.1 ? 0.25 : 0) - browS) * Math.min(1, dt * 4);
      rig(Math.max(0, jawT), browS);
    }
  };
}

// long hair: a curtain that falls from the crown around the back and sides, open at the face
function makeCurtain(pos, n, mt, himg) {
  const cx = -0.09, cz = 0.3, A = 40, Y = 26, y0 = -0.75, y1 = 2.5;
  // head radius per (angle, height) bin
  const R = new Float32Array(A * Y);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3] - cx, y = pos[i * 3 + 1], z = pos[i * 3 + 2] - cz; if (y < y0 || y > y1 + 0.5) continue;
    const a = ((Math.atan2(x, z) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2), b = Math.min(Y - 1, Math.max(0, Math.round((y - y0) / (y1 - y0) * (Y - 1))));
    const k = Math.round(a * A) % A * Y + b; R[k] = Math.max(R[k], Math.hypot(x, z));
  }
  for (let it = 0; it < 6; it++) for (let a = 0; a < A; a++) for (let b = 0; b < Y; b++) { const k = a * Y + b; if (!R[k]) { const nb = [((a + 1) % A) * Y + b, ((a + A - 1) % A) * Y + b, a * Y + Math.min(Y - 1, b + 1), a * Y + Math.max(0, b - 1)].map(j => R[j]).filter(v => v); if (nb.length) R[k] = Math.max(...nb); } }
  const rad = (a, y) => { const b = Math.min(Y - 1, Math.max(0, Math.round((Math.max(y, y0) - y0) / (y1 - y0) * (Y - 1)))); let r = 0; for (let bb = b; bb < Y; bb++) r = Math.max(r, R[(Math.round(a * A) % A) * Y + bb] * (bb === b ? 1 : 0.985)); return r; };
  // long hair as layered locks: strips of strands falling from under the crown, around the back and sides, open at the face
  const pts = [], uvs = [], idx = []; const open = 0.3, rows = 12;
  const lock = (ac, w, layer, len, seed) => {
    const base = pts.length / 3;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, y = 3.05 - v * (3.05 - (-0.55 - len)); const flare = 0.02 + layer * 0.09 + v * (0.22 + 0.06 * Math.sin(seed * 7));
      for (let i = 0; i <= 2; i++) {
        const a = ac + (i / 2 - 0.5) * w + Math.sin(v * 3 + seed) * 0.006, ang = a * Math.PI * 2;
        const r = rad(((a % 1) + 1) % 1, y) + flare + (y > 0.3 && y < 2.0 ? 0.16 : 0.04) * Math.min(1, v * 5);
        pts.push(cx + Math.sin(ang) * r, y, cz + Math.cos(ang) * r); uvs.push(i / 2, 1 - v);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < 2; i++) { const p0 = base + j * 3 + i, p1 = p0 + 1, p2 = p0 + 3, p3 = p2 + 1; idx.push(p0, p2, p1, p1, p2, p3); }
  };
  let sd = 1; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (const layer of [0, 1]) { const N = layer ? 22 : 26; for (let k = 0; k < N; k++) { const ac = open / 2 + (k + 0.5 + (rnd() - 0.5) * 0.4) / N * (1 - open); lock(ac, (1 - open) / N * 1.7, layer, rnd() * 0.45, k * 1.3 + layer); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  // strand texture for one lock: soft sides, ragged tips, grey strands (salt and pepper)
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'); const h = mt.hair;
  x.fillStyle = `rgb(${h[0] * 0.8 | 0},${h[1] * 0.8 | 0},${h[2] * 0.8 | 0})`; x.fillRect(14, 0, 100, 200);
  for (let i = 0; i < 260; i++) {
    const sx = 10 + Math.random() * 108, l = 0.72 + Math.random() * 0.28, k = 0.55 + Math.random() * 0.8, gr = Math.random() < 0.08;
    x.strokeStyle = gr ? `rgba(${150 + Math.random() * 40 | 0},${147 + Math.random() * 40 | 0},${142 + Math.random() * 40 | 0},.7)` : `rgba(${Math.min(255, h[0] * k) | 0},${Math.min(255, h[1] * k) | 0},${Math.min(255, h[2] * k) | 0},.9)`;
    x.lineWidth = 0.8 + Math.random() * 1.6; x.beginPath(); x.moveTo(sx, 0); x.bezierCurveTo(sx + 8, 80, sx - 10, 160, sx + (Math.random() - 0.5) * 20, 256 * l); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.62, side: THREE.DoubleSide, alphaTest: 0.35 })); m.castShadow = true;
  return m;
}
// a full long beard: locks of strands growing from the jaw, cheeks and chin, falling onto the chest
function makeBeard(pos, n, mt) {
  const [mx, my, mz] = mt.mouth3d, cx = mt.cx, cz = 0.3, A = 48, Y = 30, y0 = my - 2.6, y1 = my + 0.6;
  const R = new Float32Array(A * Y);
  for (let i = 0; i < n; i++) { const x = pos[i * 3] - cx, y = pos[i * 3 + 1], z = pos[i * 3 + 2] - cz; if (y < y0 || y > y1) continue; const a = ((Math.atan2(x, z) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2), b = Math.round((y - y0) / (y1 - y0) * (Y - 1)); const k = Math.round(a * A) % A * Y + b; R[k] = Math.max(R[k], Math.hypot(x, z)); }
  const rad = (a, y) => { const aa = ((a % 1) + 1) % 1; const b = Math.min(Y - 1, Math.max(0, Math.round((y - y0) / (y1 - y0) * (Y - 1)))); let r = 0; for (let bb = Math.max(0, b - 3); bb <= Math.min(Y - 1, b + 3); bb++) r = Math.max(r, R[Math.round(aa * A) % A * Y + bb]); return r; };
  const top = my - 0.15, chinR = rad(0, my - 0.9);
  const pts = [], uvs = [], idx = []; const rows = 10;
  let sd = 7; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const lock = (ac, w, layer, len) => {
    const base = pts.length / 3; const side = Math.min(1, Math.abs(ac) / 0.2);   // locks at the sides start higher (sideburns) and are shorter
    const yt = top + side * 1.0, yb = my - 1.4 - len * (1 - side * 0.6);
    for (let j = 0; j <= rows; j++) {
      const v = j / rows, y = yt + (yb - yt) * v;
      for (let i = 0; i <= 2; i++) {
        const a = (ac + (i / 2 - 0.5) * w) * (1 - 0.35 * v * v), ang = a * Math.PI * 2; let r = Math.max(rad(a, Math.max(y, mt.chinY - 0.2)), chinR * 0.6) + 0.06 + layer * 0.1 + v * 0.18;
        if (y < mt.chinY) r = Math.max(r, chinR * 0.55 + (mt.chinY - y) * 0.25) ;  // below the chin the beard keeps its volume and leans forward
        pts.push(cx + Math.sin(ang) * r, y, cz + Math.cos(ang) * r); uvs.push(i / 2, 1 - v);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < 2; i++) { const p0 = base + j * 3 + i, p1 = p0 + 1, p2 = p0 + 3, p3 = p2 + 1; idx.push(p0, p2, p1, p1, p2, p3); }
  };
  for (const layer of [0, 1]) { const N = layer ? 14 : 18; for (let k = 0; k < N; k++) { const ac = -0.2 + (k + 0.5 + (rnd() - 0.5) * 0.4) / N * 0.4; lock(ac, 0.4 / N * 1.8, layer, rnd() * 0.5); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d'); const h = mt.beardLong;
  { const gr = x.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, 'rgba(52,44,38,.95)'); gr.addColorStop(0.35, `rgba(${h[0] * 0.62 | 0},${h[1] * 0.62 | 0},${h[2] * 0.62 | 0},.9)`); gr.addColorStop(1, `rgba(${h[0] * 0.8 | 0},${h[1] * 0.8 | 0},${h[2] * 0.8 | 0},.0)`);
    x.fillStyle = gr; x.beginPath(); x.moveTo(20, 0); x.lineTo(108, 0); x.quadraticCurveTo(118, 120, 64, 200); x.quadraticCurveTo(10, 120, 20, 0); x.fill(); }
  for (let i = 0; i < 700; i++) { const sx = 10 + Math.random() * 108, l = 0.45 + Math.random() * 0.5, k = 0.6 + Math.random() * 0.5, dark = Math.random() < 0.28 + 0.4 * (1 - l);
    const g1 = x.createLinearGradient(0, 0, 0, 256 * l); const c1 = dark ? '58,50,44' : `${Math.min(255, h[0] * k) | 0},${Math.min(255, h[1] * k) | 0},${Math.min(255, h[2] * k) | 0}`;
    g1.addColorStop(0, `rgba(58,50,44,.9)`); g1.addColorStop(0.3, `rgba(${c1},.9)`); g1.addColorStop(1, `rgba(${c1},0)`); x.strokeStyle = g1; x.lineWidth = 0.6 + Math.random() * 1.1;
    const tip = 64 + (sx - 64) * 0.55; x.beginPath(); x.moveTo(sx, 0); x.bezierCurveTo(sx + (Math.random() - 0.5) * 16, 80, tip + (Math.random() - 0.5) * 20, 160, tip + (Math.random() - 0.5) * 14, 256 * l); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, side: THREE.DoubleSide, alphaTest: 0.22 })); m.castShadow = true; return m;
}
// hair cards: ~1800 thin strips of strands growing out of the scalp, combed away from the crown, each lifting off the
// head by the hair's thickness there. Their colour comes from the baked hair texture under each root, so the photo's
// colour and highlights carry through. One merged mesh, one draw call, a 256px generated strand texture.
let STRAND_TEX = null;
function strandTex() {
  if (STRAND_TEX) return STRAND_TEX;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) {
    const x0 = 6 + rnd() * 116, len = 0.55 + rnd() * 0.45, w = 1 + rnd() * 1.6, v = 150 + rnd() * 105;
    x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = w; x.beginPath(); x.moveTo(x0, 256);
    x.bezierCurveTo(x0 + (rnd() - 0.5) * 10, 256 - 256 * len * 0.4, x0 + (rnd() - 0.5) * 16, 256 - 256 * len * 0.7, x0 + (rnd() - 0.5) * 18, 256 - 256 * len); x.stroke();
  }
  // fade towards the tips and the card's long edges
  const d = x.getImageData(0, 0, 128, 256), a = d.data;
  for (let y = 0; y < 256; y++) for (let xx = 0; xx < 128; xx++) {
    const k = (y * 128 + xx) * 4, L = a[k]; const edge = Math.min(1, Math.min(xx, 127 - xx) / 14);
    a[k + 3] = L > 10 ? Math.min(255, L * 1.6 * edge) : 0; a[k] = a[k + 1] = a[k + 2] = Math.min(255, 90 + L * 0.8);
  }
  x.putImageData(d, 0, 0);
  STRAND_TEX = new THREE.CanvasTexture(c); STRAND_TEX.colorSpace = THREE.SRGBColorSpace; STRAND_TEX.anisotropy = 4;
  return STRAND_TEX;
}
function makeHairCards(pos, N, aT, idx, mt, crown, htex) {
  const img = htex.image; let pxl = null, iw = 0, ih = 0;
  try { const c = document.createElement('canvas'); iw = c.width = 128; ih = c.height = 128; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 128, 128); pxl = x.getImageData(0, 0, 128, 128).data; } catch (e) { }
  const UVA = BK.uv;
  // area-weighted triangle picks among hair triangles
  const tri = [], acc = []; let tot = 0;
  const v3 = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  for (let k = 0; k < idx.length; k += 3) {
    const a = idx[k], b = idx[k + 1], c = idx[k + 2]; const t = (aT[a] + aT[b] + aT[c]) / 3; if (t < (mt.frontCards ? 0.012 : 0.03)) continue;
    const A = v3(a), B = v3(b), C = v3(c); const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2];
    const ar = 0.5 * Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx); tot += ar; tri.push(k); acc.push(tot);
  }
  if (!tri.length) return new THREE.Group();
  const NC = Math.round(Math.min(3200, 1300 + tot * 130) * (mt.spiky ? 0.7 : 1)), SEG = 4;
  const P = new Float32Array(NC * (SEG + 1) * 2 * 3), UV = new Float32Array(NC * (SEG + 1) * 2 * 2), COL = new Float32Array(NC * (SEG + 1) * 2 * 3), I = [];
  let sd = 1234; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const hc = mt.hair || [40, 34, 30];
  let vi = 0;
  for (let c = 0; c < NC; c++) {
    const r = rnd() * tot; let lo = 0, hi = acc.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (acc[m] < r) lo = m + 1; else hi = m; }
    const k = tri[lo], ia = idx[k], ib = idx[k + 1], ic = idx[k + 2];
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
    const p0 = [0, 1, 2].map(j => pos[ia * 3 + j] * w + pos[ib * 3 + j] * u + pos[ic * 3 + j] * v);
    const n0 = nrm([0, 1, 2].map(j => N[ia * 3 + j] * w + N[ib * 3 + j] * u + N[ic * 3 + j] * v));
    const t0 = aT[ia] * w + aT[ib] * u + aT[ic] * v;
    const tu = UVA[ia * 2] * w + UVA[ib * 2] * u + UVA[ic * 2] * v, tv = UVA[ia * 2 + 1] * w + UVA[ib * 2 + 1] * u + UVA[ic * 2 + 1] * v;
    // flow: away from the crown along the scalp, with a little random swirl
    let d = [p0[0] - crown.x, p0[1] - crown.y, p0[2] - crown.z]; const dn = d[0] * n0[0] + d[1] * n0[1] + d[2] * n0[2];
    d = [d[0] - dn * n0[0], d[1] - dn * n0[1], d[2] - dn * n0[2]];
    if (Math.hypot(d[0], d[1], d[2]) < 0.35) d = [d[0] * 0.3, d[1] * 0.3 - 0.1, d[2] * 0.3 - 0.35];   // at the whorl: comb backwards
    d = nrm([d[0] + (rnd() - 0.5) * 0.35, d[1] + (rnd() - 0.5) * 0.2, d[2] + (rnd() - 0.5) * 0.35]);
    { const dn2 = d[0] * n0[0] + d[1] * n0[1] + d[2] * n0[2]; d = nrm([d[0] - dn2 * n0[0], d[1] - dn2 * n0[1], d[2] - dn2 * n0[2]]); }
    if (mt.hairUp && p0[2] > crown.z + 0.3) {   // swept up and back off the forehead
      const k = Math.min(1, (p0[2] - crown.z - 0.3) / 0.8); d = nrm([d[0] * (1 - 0.7 * k), d[1] * (1 - k) + 0.75 * k, d[2] * (1 - k) - 0.45 * k]);
      { const q = d[0] * n0[0] + d[1] * n0[1] + d[2] * n0[2]; d = nrm([d[0] - q * n0[0], d[1] - q * n0[1], d[2] - q * n0[2]]); }
    }
    else if (mt.sweep !== false && p0[2] > crown.z + 0.6 && p0[1] > 2.4) d = nrm([d[0] * 0.6, d[1] * 0.4 + 0.25, d[2] * 0.6 + 0.35]);   // the front sweeps up and forward a little
    if (mt.part) {   // middle parting: strands fall to their own side and down, never across the face
      const sx = Math.sign(p0[0] - (mt.cx ?? 0)) || 1, front = p0[2] > crown.z - 0.1;
      if (front && Math.abs(p0[0] - (mt.cx ?? 0)) < 0.95 && p0[1] < 2.75 && p0[2] > 0.55) continue;
      if (front) { d = nrm([sx * 0.85, -0.55, -0.35]); const q = d[0] * n0[0] + d[1] * n0[1] + d[2] * n0[2]; d = nrm([d[0] - q * n0[0], d[1] - q * n0[1], d[2] - q * n0[2]]); }
    }
    if (mt.back && p0[2] > crown.z - 0.2) {   // short hair combed straight back off the forehead
      d = nrm([d[0] * 0.25, d[1] * 0.3 + 0.15, -0.95]); const q = d[0] * n0[0] + d[1] * n0[1] + d[2] * n0[2]; d = nrm([d[0] - q * n0[0], d[1] - q * n0[1], d[2] - q * n0[2]]);
    }
    let earK = 1;
    if (mt.earFix && Math.abs(p0[0] - (mt.cx ?? 0)) > 1.05 && p0[1] < 2.55 && p0[2] > -1.1 && p0[2] < 0.9) {   // above the ear: comb back, keep it short
      d = nrm([d[0] * 0.5, Math.min(d[1], 0) * 0.3, -0.9]); { const q = d[0] * n0[0] + d[1] * n0[1] + d[2] * n0[2]; d = nrm([d[0] - q * n0[0], d[1] - q * n0[1], d[2] - q * n0[2]]); } earK = 0.55;
    }
    const spk = mt.spiky ? 1 + 0.9 * Math.max(0, n0[1] - 0.35) * (0.6 + rnd() * 0.8) : 1;   // messy top: strands stand up off the crown
    const side = nrm(crs(d, n0)), roll = (rnd() - 0.5) * (mt.messy ? 1.0 : 0.35);
    const bx = [side[0] * Math.cos(roll) + n0[0] * Math.sin(roll), side[1] * Math.cos(roll) + n0[1] * Math.sin(roll), side[2] * Math.cos(roll) + n0[2] * Math.sin(roll)];
    const L = (0.2 + t0 * 1.9) * (0.7 + rnd() * 0.6) * earK * (mt.spiky ? 0.55 + 0.6 * Math.max(0, Math.min(1, n0[1] / 0.7)) : 1), Wd = 0.045 + rnd() * 0.035;
    let col = hc; if (pxl) { const x = Math.min(iw - 1, Math.max(0, tu * iw | 0)), y = Math.min(ih - 1, Math.max(0, (1 - tv) * ih | 0)), q = (y * iw + x) * 4; col = [pxl[q], pxl[q + 1], pxl[q + 2]]; }
    const jit = 0.85 + rnd() * 0.3; const cl = new THREE.Color().setRGB(col[0] / 255 * jit, col[1] / 255 * jit, col[2] / 255 * jit, THREE.SRGBColorSpace);
    const base = vi;
    for (let sg = 0; sg <= SEG; sg++) {
      const s_ = sg / SEG, lift = t0 * (0.45 + (mt.lift ?? (mt.messy ? 0.65 : 0.3)) * spk * Math.sin(s_ * Math.PI * 0.5)) - 0.02 * s_ * s_;
      const cx = p0[0] + d[0] * L * s_ + n0[0] * lift, cy = p0[1] + d[1] * L * s_ + n0[1] * lift - 0.03 * s_ * s_, cz = p0[2] + d[2] * L * s_ + n0[2] * lift;
      const wd = Wd * (1 - 0.35 * s_);
      for (const sgn of [-1, 1]) {
        P[vi * 3] = cx + bx[0] * wd * sgn; P[vi * 3 + 1] = cy + bx[1] * wd * sgn; P[vi * 3 + 2] = cz + bx[2] * wd * sgn;
        UV[vi * 2] = sgn < 0 ? 0 : 1; UV[vi * 2 + 1] = s_;
        const dk = 0.7 + 0.3 * s_; COL[vi * 3] = cl.r * dk; COL[vi * 3 + 1] = cl.g * dk; COL[vi * 3 + 2] = cl.b * dk; vi++;
      }
      if (sg) { const a0 = base + (sg - 1) * 2; I.push(a0, a0 + 1, a0 + 2, a0 + 1, a0 + 3, a0 + 2); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.BufferAttribute(COL, 3)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ map: strandTex(), vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, alphaTest: 0.32, transparent: false });
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    diffuseColor.rgb *= 1.25;`); };
  const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; return mesh;
}
function hairMaterial(htex, layer, crown, ctrH) {
  const m = new THREE.MeshStandardMaterial({ map: htex, roughness: 0.8, side: layer ? THREE.FrontSide : THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 - layer });
  m.onBeforeCompile = sh => {
    sh.uniforms.uCrown = { value: crown }; sh.uniforms.uCtr = { value: ctrH };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float aT; uniform vec3 uCrown; uniform vec3 uCtr; varying float vT; varying vec3 vObj; varying vec3 vTan;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vT = aT; vObj = position;
      transformed += normal * ${(layer * 0.022).toFixed(3)} * smoothstep(0.02, 0.08, aT);
      { vec3 d = normalize(position - uCrown); vec3 tn = normalize(d - dot(d, normal) * normal); vTan = normalize((modelViewMatrix * vec4(tn, 0.0)).xyz); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uCtr; varying float vT; varying vec3 vObj; varying vec3 vTan;
      float hh(float x) { return fract(sin(x * 127.1) * 43758.5453); }
      float vn(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hh(i), hh(i + 1.0), f); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 q = vObj - uCtr; float az = atan(q.x, q.z), po = acos(clamp(q.y / max(length(q), 1e-4), -1.0, 1.0));
      float wv = vn(po * 9.0 + az * 3.0) * 1.6 + vn(po * 23.0) * 0.5;                 // strands wave a little as they run down
      float sx = az * 150.0 + wv * 6.0;
      float str = vn(sx) * 0.55 + vn(sx * 2.3 + 17.0) * 0.3 + vn(sx * 5.1 + 3.0) * 0.15;
      float clump = vn(az * 22.0 + wv * 1.5);
      float lenN = vn(sx * 0.7 + 40.0);                                               // strand ends at different lengths
      float edge = vT / 0.07;
      if (edge < 0.15 + lenN * 0.85 * (1.0 - smoothstep(0.0, 1.0, edge))) { if (edge < 1.0) discard; }
      ${layer ? `if (str * 0.7 + clump * 0.5 < ${layer === 1 ? '0.62' : '0.74'} || vT < 0.05) discard;` : ''}
      diffuseColor.rgb *= 0.62 + 0.55 * str * (0.75 + 0.35 * clump) + ${layer ? '0.08' : '0.0'};`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 V = normalize(vViewPosition); vec3 H = normalize(V + vec3(0.0, 0.55, 0.0));
        float th = dot(normalize(vTan + normal * (str - 0.5) * 0.25), H);
        float kk = pow(sqrt(max(0.0, 1.0 - th * th)), 70.0) * (0.4 + 0.6 * str);
        float kk2 = pow(sqrt(max(0.0, 1.0 - pow(dot(vTan, H) + 0.18, 2.0))), 40.0);
        float amb = dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.333)) / max(dot(diffuseColor.rgb, vec3(0.333)), 0.02);
        reflectedLight.directSpecular += (vec3(0.07) * kk + diffuseColor.rgb * 0.22 * kk2) * clamp(amb, 0.2, 1.2); }`);
  };
  m.customProgramCacheKey = () => 'hair' + layer;
  return m;
}
// wrap lighting: light bleeds a little past the terminator and shadows turn warm, like real skin (cheap subsurface)
function skinScatter(m) {
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { float lum = dot(reflectedLight.directDiffuse, vec3(0.333)); vec3 warm = vec3(1.0, 0.55, 0.42);
        reflectedLight.directDiffuse += diffuseColor.rgb * warm * 0.06 * (1.0 - smoothstep(0.0, 0.6, lum));
        reflectedLight.indirectDiffuse *= vec3(1.06, 0.98, 0.95); }`);
  };
}
function weldedNormals(N, pos, n) {
  const key = i => Math.round(pos[i * 3] * 1e3) + ',' + Math.round(pos[i * 3 + 1] * 1e3) + ',' + Math.round(pos[i * 3 + 2] * 1e3);
  const acc = new Map(); const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = key(i); let a = acc.get(k); if (!a) acc.set(k, a = [0, 0, 0]); a[0] += N[i * 3]; a[1] += N[i * 3 + 1]; a[2] += N[i * 3 + 2]; }
  for (let i = 0; i < n; i++) { const a = acc.get(key(i)); const l = Math.hypot(a[0], a[1], a[2]) || 1; out[i * 3] = a[0] / l; out[i * 3 + 1] = a[1] / l; out[i * 3 + 2] = a[2] / l; }
  return out;
}
// keep head + neck, drop the shoulders
function prepBase(g) {
  g = g.index ? g : g.toNonIndexed();
  const P = g.attributes.position.array, I = g.index.array, keep = [];
  for (let t = 0; t < I.length; t += 3) {
    let ok = true;
    for (let k = 0; k < 3; k++) { const i = I[t + k] * 3, x = P[i], y = P[i + 1]; if (y < M.cutY || (y < -0.9 && Math.abs(x + 0.09) > 1.3)) { ok = false; break; } }
    if (ok) keep.push(I[t], I[t + 1], I[t + 2]);
  }
  g.computeVertexNormals();
  return { P: Float32Array.from(P), N: Float32Array.from(g.attributes.normal.array), I: Uint32Array.from(keep), n: P.length / 3 };
}

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const linC = c => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function headMaterial(tex, rough = 0.62) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: rough, metalness: 0 });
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

// ---------- look analysis from the portrait pixels ----------
function analyse(d, cx) {
  const S = d.scale, oy = d.oy, W = d.w, H = d.h;
  const px = cx.getImageData(0, 0, W, H).data;
  const at = (x, y, r = 4) => { // portrait coords (original image px) -> average colour of opaque pixels
    const X = Math.round(x * S), Y = Math.round((y - oy) * S); let s = [0, 0, 0], n = 0;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const xx = X + i, yy = Y + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const o = (yy * W + xx) * 4; if (px[o + 3] < 200) continue; s[0] += px[o]; s[1] += px[o + 1]; s[2] += px[o + 2]; n++; }
    return n ? s.map(v => v / n) : null;
  };
  const [mx, my] = d.mouth, em = my - d.ey, ipd = d.ipd;
  const sk = [at(d.ecx + ipd * 0.62, d.ey + em * 0.45, 5), at(d.ecx - ipd * 0.62, d.ey + em * 0.45, 5), at(d.ecx, d.ey - em * 0.5, 5), at(d.ecx + ipd * 0.5, d.ey + em * 0.2, 4)].filter(Boolean);
  const skin = sk.length ? sk.reduce((a, c) => [a[0] + c[0] / sk.length, a[1] + c[1] / sk.length, a[2] + c[2] / sk.length], [0, 0, 0]) : d.skin || [220, 160, 120];
  const fore = at(d.ecx, d.ey - em * 0.55, 5) || skin;                                           // forehead
  const top = at(d.ecx, d.top + (d.ey - d.top) * 0.12, 6) || d.hair;                             // crown
  const temple = at(d.ecx - ipd * 1.05, d.ey - em * 0.4, 5) || top;                              // side above the ear
  const chin = at(mx, my + em * 0.55, 5) || skin, jawL = at(mx - ipd * 0.75, my + em * 0.15, 5) || skin, jawR = at(mx + ipd * 0.75, my + em * 0.15, 5) || skin;
  const hairC = d.hairOverride || (lum(top) < lum(skin) * 0.75 ? top : lum(temple) < lum(skin) * 0.75 ? temple : top);
  const bald = dist(top, skin) < 55 && lum(top) > lum(skin) * 0.8;
  const sideHair = lum(temple) < lum(skin) * 0.72;
  const beardC = [chin, jawL, jawR].filter(c => lum(c) < lum(skin) * 0.72 || dist(c, skin) > 95);
  const beard = beardC.length >= 2 ? beardC.reduce((a, c) => mix(a, c, 0.5)) : null;
  // how much wider than a real face the drawing is (cartoon cheeks) and how tall the hair rises above the head
  const row = y => { let best = d.prof[0]; for (const r of d.prof) if (Math.abs(r[0] - y) < Math.abs(best[0] - y)) best = r; return best; };
  const mrow = row(em / ipd * 0.9); const halfW = (mrow[2] - mrow[1]) / 2;
  const widen = Math.min(1.35, Math.max(1.0, halfW / 1.2));
  const hairUp = Math.max(0, ((d.ey - d.top) / em) - 1.9); // drawing's hair height above a normal skull
  return { skin, fore, hairC, bald, sideHair, beard, widen, hairUp };
}

// ---------- build one head ----------
function buildHead(d, cv, look, opt = {}) {
  const B = BASE, n = B.n;
  const P = new Float32Array(B.P), N = B.N;
  const em = d.mouth[1] - d.ey;
  // portrait projection: model (x,y) -> portrait pixel
  const sx = d.ipd / M.ipd, sy = em / (M.eyeY - M.mouthY);
  const U = (x, y) => [((d.ecx + (x - M.cx) * sx) * d.scale) / d.w, 1 - ((d.ey + (M.eyeY - y) * sy - d.oy) * d.scale) / d.h];
  // reshape: wider cheeks/jaw for cartoon faces; a little extra crown for big hair
  for (let i = 0; i < n; i++) {
    const x = P[i * 3] - M.cx, y = P[i * 3 + 1], z = P[i * 3 + 2];
    const k = sm(0.45, 1.25, Math.abs(x)) * sm(2.6, 1.6, y) * sm(-1.0, -0.4, y);
    P[i * 3] = M.cx + x * (1 + (look.widen - 1) * k);
    if (z > 0.6) P[i * 3 + 2] = z + (look.widen - 1) * 0.15 * sm(0.6, 2, z);
  }
  const uv = new Float32Array(n * 2), fw = new Float32Array(n), col = new Float32Array(n * 3);
  // side colours per height: what the drawing shows just inside its outline, softened vertically
  const SC = (d.prof && d.prof.length > 3) ? d.prof.map((r, i, a) => { const avg = k => { let s = [0, 0, 0], n = 0; for (let j = -3; j <= 3; j++) { const q = a[Math.min(a.length - 1, Math.max(0, i + j))]; const w = 4 - Math.abs(j); s[0] += q[k][0] * w; s[1] += q[k][1] * w; s[2] += q[k][2] * w; n += w; } return s.map(v => v / n); }; return [avg(3), avg(4)]; }) : null;
  const rowIdx = y => { let bi = 0; for (let i = 0; i < d.prof.length; i++) if (Math.abs(d.prof[i][0] - y) < Math.abs(d.prof[bi][0] - y)) bi = i; return bi; };
  const rowAt = y => { if (!d.prof || d.prof.length < 3) return null; let best = d.prof[0]; for (const r of d.prof) if (Math.abs(r[0] - y) < Math.abs(best[0] - y)) best = r; return y < d.prof[0][0] - 0.3 ? null : best; };
  const skinL = linC(look.skin), beardL = look.beard ? linC(look.beard) : null, hairL = linC(look.hairC);
  const hairRegion = (x, y, z) => {
    const ax = Math.abs(x - M.cx);
    const ear = ax > 1.35 && y > 0.55 && y < 2.0 && z < 0.6 && z > -0.9;
    if (ear) return 0;
    const line = 2.75 - 2.35 * sm(0.5, -1.6, z) - (look.sideHair ? 0.55 * sm(1.0, 1.5, ax) * sm(0.8, -0.2, z) : 0);
    return sm(line - 0.12, line + 0.12, y);
  };
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nz = N[i * 3 + 2];
    const [u, v] = U(x, y); uv[i * 2] = u; uv[i * 2 + 1] = v;
    // face: portrait where the normal looks forward, down to just under the chin
    // stay inside the drawing's outline (its dark contour must not smear onto the cheeks)
    const ex = (x - M.cx) * sx / d.ipd, ey2 = (M.eyeY - y) * sy / d.ipd; const r = rowAt(ey2);
    const inside = r ? sm(0.0, 0.45, Math.min(ex - r[1], r[2] - ex)) : 1;
    const ny = N[i * 3 + 1];
    fw[i] = sm(0.38, 0.75, nz) * sm(M.chinY - 0.05, M.chinY + 0.3, y) * sm(-0.5, -0.12, ny) * (z > 0.2 ? 1 : 0) * inside;
    let c = skinL.clone();
    if (SC && y > M.chinY - 0.2 && y < M.mouthY + 0.2 && z > -0.5) { const sc = SC[rowIdx(ey2)][x < M.cx ? 0 : 1]; if (lum(sc) > 25 && dist(sc, look.skin) < 120) c = linC(mix(look.skin, sc, 0.6)); }
    if (beardL) { const b = sm(0.85, 0.55, y) * sm(M.chinY - 0.55, M.chinY - 0.1, y) * sm(-0.35, 0.25, z) * (Math.abs(x - M.cx) < 1.3 ? 1 : 0); c.lerp(beardL, b * 0.92); }
    if (!look.bald) c.lerp(hairL, hairRegion(x, y, z));
    else if (look.sideHair) c.lerp(hairL, 0.85 * sm(1.0, 1.45, Math.abs(x - M.cx)) * sm(0.6, 1.0, y) * sm(2.3, 1.8, y) * sm(0.4, -0.3, z));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('fw', new THREE.BufferAttribute(fw, 1));
  g.setIndex(new THREE.BufferAttribute(B.I, 1)); g.computeVertexNormals();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const head = new THREE.Mesh(g, headMaterial(tex)); head.castShadow = true;
  // ---- hair volume: a shell over the hair region, thicker on the crown, long at the back when the drawing has long hair ----
  let hair = null;
  if (!look.bald) {
    const NN = g.attributes.normal.array; const hp = new Float32Array(n * 3), hc = new Float32Array(n * 3), hf = new Float32Array(n), hw = new Float32Array(n);
    const vol = Math.min(0.45, 0.14 + look.hairUp * 0.35) * (opt.hairVol || 1), longH = opt.longHair || 0;
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; const w = hairRegion(x, y, z); hw[i] = w;
      const crown = sm(1.6, 3.6, y);
      let t = (0.05 + vol * (0.35 + 0.65 * crown)) * w;
      let dy = 0; if (longH && z < 0.4 && y < 2.2) { dy = -longH * sm(2.2, 0.4, y) * sm(0.4, -0.8, z); t += longH * 0.15 * sm(2.0, 0.6, y); }
      hp[i * 3] = x + NN[i * 3] * t; hp[i * 3 + 1] = y + NN[i * 3 + 1] * t + dy * w; hp[i * 3 + 2] = z + NN[i * 3 + 2] * t;
      const jit = 0.82 + Math.random() * 0.3; const C = hairL.clone().multiplyScalar(jit); hc[i * 3] = C.r; hc[i * 3 + 1] = C.g; hc[i * 3 + 2] = C.b;
      hf[i] = sm(0.35, 0.75, NN[i * 3 + 2]) * sm(2.2, 2.9, y) * 0.9; // the drawing's fringe shows on the front of the hair
    }
    const idx = []; const I = B.I;
    for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; if (hw[a] > 0.5 && hw[b] > 0.5 && hw[c] > 0.5) idx.push(a, b, c); }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.BufferAttribute(hp, 3)); hg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    hg.setAttribute('color', new THREE.BufferAttribute(hc, 3)); hg.setAttribute('fw', new THREE.BufferAttribute(hf, 1));
    hg.setIndex(idx); hg.computeVertexNormals();
    hair = new THREE.Mesh(hg, headMaterial(tex, 0.85)); hair.castShadow = true;
  }
  const grp = new THREE.Group(); const inner = new THREE.Group(); grp.add(inner);
  inner.add(head); if (hair) inner.add(hair);
  inner.scale.setScalar(HEAD_K); inner.position.set(-M.cx * HEAD_K, -M.chinY * HEAD_K, 0.02);
  return { group: grp, height: (M.topY - M.chinY) * HEAD_K, tex, inner };
}

// ---------- animated face on the portrait canvas ----------
function faceAnimator(cv, cx, im, d, lid) {
  const S = d.scale, oy = d.oy;
  const mx = d.mouth[0] * S, my = (d.mouth[1] - oy) * S, mw = d.mouth[2] * S;
  const eyes = (d.eyes || []).map(([x, y]) => [x * S, (y - oy) * S]), er = (d.er || 10) * S;
  const mc = d.mouthColor;
  let browS = 0, talk = 0, shown = 0, blinkT = 2 + Math.random() * 3, blink = 0, tex = null;
  const redraw = () => {
    cx.clearRect(0, 0, cv.width, cv.height); if (im) cx.drawImage(im, 0, 0); else d.draw(cx, shown, blink > 0);
    if (im && shown > 0.04) {
      const h = mw * (0.08 + 0.32 * shown);
      cx.fillStyle = `rgb(${mc[0] * 0.35 | 0},${mc[1] * 0.25 | 0},${mc[2] * 0.25 | 0})`;
      cx.beginPath(); cx.ellipse(mx, my + h * 0.15, mw * 0.42, h * 0.5, 0, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = 'rgba(245,240,230,.9)'; cx.fillRect(mx - mw * 0.3, my + h * 0.15 - h * 0.5, mw * 0.6, h * 0.16);
    }
    if (im && blink > 0 && !d.noBlink) {
      cx.fillStyle = `rgb(${lid[0]},${lid[1]},${lid[2]})`;
      for (const [ex, ey] of eyes) { cx.beginPath(); cx.ellipse(ex, ey, er * 1.25, er * 0.95, 0, 0, Math.PI * 2); cx.fill(); cx.strokeStyle = 'rgba(40,25,15,.8)'; cx.lineWidth = Math.max(1.5, er * 0.15); cx.beginPath(); cx.moveTo(ex - er * 1.1, ey + er * 0.2); cx.quadraticCurveTo(ex, ey + er * 0.6, ex + er * 1.1, ey + er * 0.2); cx.stroke(); }
    }
    if (tex) tex.needsUpdate = true;
  };
  return {
    bind(t) { tex = t; },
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

export function makePortraitHead(id, opt = {}) {
  if (hasBaked(id)) return makeBakedHead(id);
  if (!BASE) return makeVectorHead({});
  const d0 = Object.assign({}, DATA[id]); const im = IMG[id];
  if (id === 'ronen') d0.hairOverride = [42, 30, 22];
  const cv = document.createElement('canvas'); cv.width = d0.w; cv.height = d0.h;
  const cx = cv.getContext('2d', { willReadFrequently: false }); cx.drawImage(im, 0, 0);
  const look = analyse(d0, cx);
  const OV = { barak: { bald: true, sideHair: true, hairC: [40, 30, 22] }, cogumelo: { bald: true, sideHair: false } }[id]; if (OV) Object.assign(look, OV);
  const extra = { rico: { longHair: 0.9, hairVol: 1.25 }, sapo: { hairVol: 1.5 }, sagy: { hairVol: 1.1 }, shimesh: { hairVol: 1.0 }, keydar: { hairVol: 1.15 } }[id] || {};
  const built = buildHead(d0, cv, look, Object.assign(extra, opt));
  const anim = faceAnimator(cv, cx, im, d0, d0.lid || look.skin.map(v => v | 0)); anim.bind(built.tex);
  return { group: built.group, height: built.height, setTalk: anim.setTalk, update: anim.update, look };
}

// characters without a portrait (Varda, Kaplinsky, Omer, Izzy...): a drawn face on the same real head
export function makeVectorHead(o) {
  if (!BASE) { // everyone in the game has a baked head; this is only a safety net
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 16), new THREE.MeshStandardMaterial({ color: o.skin || '#d9a27a' })); m.position.y = 0.2; const g = new THREE.Group(); g.add(m);
    return { group: g, height: 0.4, setTalk() { }, update() { } };
  }
  const W = 256, H = 320, ecx = 128, ey = 140, ipd = 62, mouthY = ey + 74;
  const skin = o.skin || '#d9a27a', hair = o.hair || '#1e1510';
  const hx = h => { const c = new THREE.Color(h); c.convertLinearToSRGB(); return [c.r * 255, c.g * 255, c.b * 255]; };
  const draw = (c, talk, blink) => {
    c.clearRect(0, 0, W, H);
    c.fillStyle = skin; c.fillRect(0, 0, W, H);
    const g = c.createRadialGradient(ecx, 150, 20, ecx, 160, 150); g.addColorStop(0, 'rgba(255,240,220,.12)'); g.addColorStop(1, 'rgba(90,50,30,.25)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (!o.bald) { c.fillStyle = hair; c.beginPath(); c.ellipse(ecx, 62, 120, o.bowl ? 70 : 42, 0, Math.PI, 0); c.fill(); if (o.bowl) c.fillRect(0, 58, W, 32); }
    if (o.stubble) { c.fillStyle = 'rgba(40,30,25,.25)'; c.beginPath(); c.ellipse(ecx, mouthY + 20, 70, 50, 0, 0, Math.PI); c.fill(); }
    c.strokeStyle = hair === '#f2f1ec' ? '#ccc' : '#2a1c14'; c.lineWidth = 7; c.lineCap = 'round';
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(ecx + s * 12, ey - 22 + (o.hawk ? 4 : 0)); c.lineTo(ecx + s * 46, ey - 26 + (o.hawk ? -4 : 0)); c.stroke(); }
    for (const s of [-1, 1]) {
      const x = ecx + s * ipd / 2;
      if (blink) { c.strokeStyle = '#2a1c14'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 12, ey); c.lineTo(x + 12, ey); c.stroke(); continue; }
      c.fillStyle = '#fbf8f0'; c.beginPath(); c.ellipse(x, ey, 13, o.hawk ? 6 : 8, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#3b2a1e'; c.beginPath(); c.arc(x, ey, 5.5, 0, Math.PI * 2); c.fill();
    }
    if (o.shades) { c.fillStyle = '#111'; c.beginPath(); c.roundRect(ecx - 62, ey - 14, 52, 26, 8); c.roundRect(ecx + 10, ey - 14, 52, 26, 8); c.fill(); c.fillRect(ecx - 12, ey - 7, 24, 5); }
    if (o.glasses) { c.strokeStyle = o.glasses; c.lineWidth = 4; c.beginPath(); c.roundRect(ecx - 60, ey - 16, 46, 32, 9); c.roundRect(ecx + 14, ey - 16, 46, 32, 9); c.stroke(); c.beginPath(); c.moveTo(ecx - 14, ey - 4); c.lineTo(ecx + 14, ey - 4); c.stroke(); }
    if (o.stache) { c.fillStyle = hair === '#f2f1ec' ? '#ddd' : '#22170f'; c.beginPath(); c.ellipse(ecx - 16, mouthY - 12, 22, 8, -0.2, 0, Math.PI * 2); c.ellipse(ecx + 16, mouthY - 12, 22, 8, 0.2, 0, Math.PI * 2); c.fill(); }
    if (talk > 0.05) { c.fillStyle = '#4a1a14'; c.beginPath(); c.ellipse(ecx, mouthY, 18, 5 + 13 * talk, 0, 0, Math.PI * 2); c.fill(); }
    else { c.strokeStyle = o.lips || '#8a3a2a'; c.lineWidth = 5; c.beginPath(); c.moveTo(ecx - 18, mouthY); c.quadraticCurveTo(ecx, mouthY + (o.smile ? 10 : 3), ecx + 18, mouthY); c.stroke(); }
  };
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const cx = cv.getContext('2d'); draw(cx, 0, false);
  const d = { w: W, h: H, scale: 1, oy: 0, ecx, ey, ipd, mouth: [ecx, mouthY, 40], top: 20, prof: [[1, -1.4, 1.4]], draw };
  const sk = hx(skin), hr = hx(hair);
  const look = { skin: sk, fore: sk, hairC: hr, bald: !!o.bald, sideHair: !!o.bald && !!o.sideHair, beard: o.stubble ? mix(sk, [60, 45, 35], 0.25) : null, widen: 1.05, hairUp: o.bowl ? 0.3 : o.rollers ? 0.25 : 0.05 };
  const built = buildHead(d, cv, look, { hairVol: o.bowl ? 1.2 : 1 });
  const anim = faceAnimator(cv, cx, null, d, sk); anim.bind(built.tex);
  return { group: built.group, height: built.height, setTalk: anim.setTalk, update: anim.update, look };
}
