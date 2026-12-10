// Characters: a rigged human body (Mixamo X Bot, with idle / walk / run animation) dressed per friend,
// the friend's personal 3D head on the head bone, accessories on the bones, and procedural poses on top
// (driving, sitting on the sofa, throwing eggs, "ג'ייק", dancing, capoeira ginga).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { makePortraitHead, makeVectorHead, hasPortrait, hasBaked, makeBakedHead, skinOf } from './heads.js';
import { CAST, NPC } from './data.js';

const MAT = new Map();
export function mat(color, o = {}) {
  const k = color + JSON.stringify(o); if (MAT.has(k)) return MAT.get(k);
  const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.82, metalness: 0 }, o)); MAT.set(k, m); return m;
}
function mesh(g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; }

// ---------------- body model ----------------
let BODY = null, BODY_SURF = null;
const REGION = { HIDE: 0, SKIN: 1, TORSO: 2, UPPER: 3, FORE: 4, PANTS: 5, SHOES: 6 };
function regionOf(name) {
  const n = name.replace('mixamorig', '').replace(/_\d+$/, '');
  if (/^(Head|HeadTop_End|LeftEye|RightEye)$/.test(n)) return REGION.HIDE;
  if (/Neck/.test(n) || /Hand/.test(n)) return REGION.SKIN;
  if (/ForeArm/.test(n)) return REGION.FORE;
  if (/Arm$/.test(n)) return REGION.UPPER;
  if (/Foot|Toe/.test(n)) return REGION.SHOES;
  if (/UpLeg|Leg$|Hips/.test(n)) return REGION.PANTS;
  return REGION.TORSO; // spine, shoulders
}
export async function loadBodies() {
  if (BODY) return BODY;
  const g = await new GLTFLoader().loadAsync('models/body.glb');
  g.scene.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const geo = o.geometry, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, P = geo.attributes.position;
    const bones = o.skeleton.bones, reg = new Float32Array(si.count);
    for (let i = 0; i < si.count; i++) {
      let best = 0, bw = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
      reg[i] = regionOf(bones[best].name);
    }
    // which part of the mannequin: 1 = the outer plates, 0 = the continuous body underneath.
    // Clothes are made from the continuous body (smoothed); the plates are only kept for hands and neck.
    for (let i = 0; i < si.count; i++) if (reg[i] >= 2) reg[i] = -1; // under the clothes: hidden (the cloth body covers it)
    geo.setAttribute('region', new THREE.BufferAttribute(reg, 1));
    if (/Surface/.test(o.name)) BODY_SURF = o;
    P.needsUpdate = true; geo.computeVertexNormals();
  });
  // the body: MakeHuman (CC0) posed onto the same skeleton offline (mhbody.bin, build_mhbody.py):
  // base shape + body-shape deltas (fat / thin / muscle / soft / belly) mixed per friend at runtime
  const buf = await fetch('models/mhbody.bin').then(r => r.arrayBuffer()); const [nv, nf, nd, nb] = new Uint32Array(buf, 0, 4);
  let o = 16; const base = new Float32Array(buf, o, nv * 3); o += nv * 12;
  const deltas = {}; for (const k of ['fat', 'thin', 'musc', 'soft', 'belly'].slice(0, nd)) { deltas[k] = new Int16Array(buf, o, nv * 3); o += nv * 6; }
  o += (4 - (nv * 6 * nd) % 4) % 4;
  const sIdx = new Uint8Array(buf, o, nv * 4); o += nv * 4; const sW = new Uint8Array(buf, o, nv * 4); o += nv * 4; o += (4 - (nv * 8) % 4) % 4;
  const tri = new Uint16Array(buf, o, nf * 3); o += nf * 6; o += (4 - (nf * 6) % 4) % 4;
  const loc = new Float32Array(buf, o, nb * 3); o += nb * 12;
  const limb = new Float32Array(new Uint8Array(buf, o, nv)); o += nv + (4 - nv % 4) % 4;
  const loose8 = new Int8Array(buf, o, nv * 3); const loose = new Float32Array(nv * 3); for (let i = 0; i < nv * 3; i++) loose[i] = loose8[i] / 10;
  const names = BODY_SURF.skeleton.bones.map(b => b.name.replace(/_\d+$/, '')).map(n => n);
  const reg = new Float32Array(nv);
  const order = ['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','LeftHandMiddle1','LeftHandMiddle2','LeftHandMiddle3','LeftHandThumb1','LeftHandThumb2','LeftHandThumb3','LeftHandIndex1','LeftHandIndex2','LeftHandIndex3','LeftHandRing1','LeftHandRing2','LeftHandRing3','LeftHandPinky1','LeftHandPinky2','LeftHandPinky3','RightShoulder','RightArm','RightForeArm','RightHand','RightHandMiddle1','RightHandMiddle2','RightHandMiddle3','RightHandThumb1','RightHandThumb2','RightHandThumb3','RightHandIndex1','RightHandIndex2','RightHandIndex3','RightHandRing1','RightHandRing2','RightHandRing3','RightHandPinky1','RightHandPinky2','RightHandPinky3','RightUpLeg','RightLeg','RightFoot','RightToeBase','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase'];
  for (let i = 0; i < nv; i++) { let best = 0, bw = -1; for (let k = 0; k < 4; k++) if (sW[i * 4 + k] > bw) { bw = sW[i * 4 + k]; best = sIdx[i * 4 + k]; } reg[i] = regionOf('mixamorig' + order[best]); }
  const mh = { nv, base, deltas, sIdx: new Uint16Array(sIdx), sW, tri, loc, order, reg, limb, loose };
  BODY = { scene: g.scene, clips: Object.fromEntries(g.animations.map(a => [a.name, a])), mh };
  return BODY;
}

// The base body is a mannequin with armour-like plates. Under the clothes we smooth the surface (Taubin smoothing:
// shrink + inflate steps, so the volume stays) until it reads as fabric over a body, not plates.
function smoothClothes(geo, reg) {
  const P = geo.attributes.position, n = P.count, idx = geo.index ? geo.index.array : null; if (!idx) return;
  const key = new Map(), wid = new Int32Array(n); let nw = 0;
  for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 20) + ',' + Math.round(P.getY(i) * 20) + ',' + Math.round(P.getZ(i) * 20); let w = key.get(k); if (w === undefined) { w = nw++; key.set(k, w); } wid[i] = w; }
  const pos = new Float32Array(nw * 3), regW = new Float32Array(nw).fill(-1), nbr = Array.from({ length: nw }, () => new Set());
  for (let i = 0; i < n; i++) { const w = wid[i]; pos[w * 3] = P.getX(i); pos[w * 3 + 1] = P.getY(i); pos[w * 3 + 2] = P.getZ(i); if (regW[w] < 0 || reg[i] < 2) regW[w] = reg[i]; }
  for (let t = 0; t < idx.length; t += 3) for (let a = 0; a < 3; a++) { const u = wid[idx[t + a]], v = wid[idx[t + (a + 1) % 3]]; if (u !== v) { nbr[u].add(v); nbr[v].add(u); } }
  const nb = nbr.map(s2 => [...s2]);
  const free = new Uint8Array(nw); for (let w = 0; w < nw; w++) free[w] = regW[w] >= 2 && nb[w].every(v => regW[v] >= 2) ? 1 : 0;
  const tmp = new Float32Array(nw * 3);
  for (let it = 0; it < 40; it++) for (const lam of [0.55, -0.58]) {
    for (let w = 0; w < nw; w++) { tmp[w * 3] = pos[w * 3]; tmp[w * 3 + 1] = pos[w * 3 + 1]; tmp[w * 3 + 2] = pos[w * 3 + 2]; if (!free[w] || !nb[w].length) continue;
      let sx = 0, sy = 0, sz = 0; for (const v of nb[w]) { sx += pos[v * 3]; sy += pos[v * 3 + 1]; sz += pos[v * 3 + 2]; } const k = nb[w].length;
      tmp[w * 3] += lam * (sx / k - pos[w * 3]); tmp[w * 3 + 1] += lam * (sy / k - pos[w * 3 + 1]); tmp[w * 3 + 2] += lam * (sz / k - pos[w * 3 + 2]); }
    pos.set(tmp);
  }
  for (let i = 0; i < n; i++) { const w = wid[i]; P.setXYZ(i, pos[w * 3], pos[w * 3 + 1], pos[w * 3 + 2]); }
}

// Clothes are painted on the MakeHuman body by where a point is in the bind pose (T-pose, cm):
// sleeves end at a distance along the arm, the trousers start at the waist, shoes below the ankle, the neckline at the neck.
// Loose clothes: every vertex carries a baked offset (shirt hangs straight from the chest, straight-leg trousers).
function clothesMaterial(cols, flags) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 });
  m.userData.cols = cols;
  m.onBeforeCompile = sh => {
    for (const k of Object.keys(cols)) sh.uniforms['c_' + k] = { value: cols[k] };
    sh.uniforms.f_jacket = { value: flags.jacket ? 1 : 0 }; sh.uniforms.f_sleeve = { value: flags.sleeve }; sh.uniforms.f_tank = { value: flags.tank ? (flags.scoop ? 2 : 1) : 0 };
    sh.uniforms.f_collar = { value: flags.collar ? 1 : 0 }; sh.uniforms.f_shorts = { value: flags.shorts ? 1 : 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float limb; attribute vec3 loose; flat varying float vLimb; varying vec3 vBind; uniform float f_tank;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vLimb = limb; vBind = position;` + (location.search.includes('noloose') ? '\nvBind.x += 0.0;' : '') + `
float armT = (abs(position.x) - 19.9) / 54.9;
// fabric stands off the skin: torso and trousers by the baked offsets, sleeves a little, shoes chunkier
transformed += loose * (limb > 2.5 ? 1.0 : (limb < 0.5 && position.y > 98.0 ? 1.0 - f_tank * 0.6 : 0.0));
if (limb > 0.5 && limb < 2.5 && armT < 0.9) transformed += objectNormal * 0.45;
if (position.y < 9.5) { transformed += objectNormal * 1.7 * smoothstep(9.5, 4.0, position.y); }
if (position.y < 1.2) transformed.y = max(transformed.y, -0.4);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
flat varying float vLimb; varying vec3 vBind; uniform vec3 c_skin, c_torso, c_upper, c_fore, c_pants, c_shoes, c_strip, c_collar; uniform float f_jacket, f_sleeve, f_tank, f_collar, f_shorts;`)
      .replace('#include <color_fragment>', `
  vec3 cc = c_torso; float y = vBind.y; float armT = (abs(vBind.x) - 19.9) / 54.9;
  bool isArm = abs(vBind.x) > 18.5 && y > 127.0 && vLimb < 2.5, isLeg = vLimb > 2.5;
  float neckLine = 152.5 + 3.0 * smoothstep(4.0, 9.0, abs(vBind.x)) + 12.0 * smoothstep(8.0, 11.0, abs(vBind.x)) - 2.5 * smoothstep(5.0, 11.0, vBind.z);
  if (isArm) {
    if (armT > 0.93) cc = c_skin;                       // hands
    else if (f_tank > 0.5 && armT > -0.06) cc = c_skin;  // tank top: bare arms
    else if (armT > f_sleeve) cc = c_skin;               // short sleeves
    else cc = armT < 0.47 ? c_upper : c_fore;
  } else if (y > neckLine) cc = c_skin;                  // neck
  else if (y < 99.5 || isLeg) { cc = c_pants; if (y > 97.0 && y < 99.5) cc *= 0.55; if (f_shorts > 0.5 && y < 50.0) cc = c_skin; }
  else { cc = c_torso; if (f_tank > 0.5 && (abs(vBind.x) > 13.5 && y > 128.0 || f_tank > 1.5 && vBind.z > 2.0 && y > 140.5 + vBind.x * vBind.x * 0.06)) cc = c_skin;
    if (f_jacket > 0.5 && vBind.z > 3.0 && y > 104.0) cc = mix(c_strip, cc, smoothstep(5.5, 7.5, abs(vBind.x)));
    if (f_collar > 0.5 && y > neckLine - 1.6) cc = c_collar; }
  if (y < 8.0) { cc = c_shoes; if (y < 2.0) cc = mix(cc, vec3(0.85), 0.6); }
  // fabric: fine weave + soft folds; denim twill on trousers
  float weave = sin(vBind.x * 9.0) * sin(vBind.y * 9.0) * 0.5 + sin(vBind.z * 9.0 + vBind.y * 3.0) * 0.5;
  float folds = sin(vBind.y * 0.55 + sin(vBind.x * 0.3) * 2.0) * 0.5 + sin(vBind.y * 1.3 + vBind.z * 0.4) * 0.3;
  float twill = sin((vBind.x + vBind.y + vBind.z) * 6.0);
  float k = 1.0; bool cloth = cc != c_skin;
  if (cloth) k = 0.94 + weave * 0.03 + folds * 0.05;
  if (cloth && (y < 99.5 || isLeg) && y > 8.0) k = 0.9 + twill * 0.06 + folds * 0.07;
  diffuseColor.rgb *= cc * k;` + (location.search.includes('dbgy') ? '\n  diffuseColor.rgb = vec3(fract(vBind.y * 0.5), vLimb / 3.0, step(neckLine, y));' : ''));
  };
  return m;
}

const SKIN_FALLBACK = '#d9a27a';
const toLin = c => Array.isArray(c) ? new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace) : new THREE.Color(c);
const HEAD_SCALE = +(new URLSearchParams(location.search).get('hs') || 0.58); // life-size heads on the MakeHuman bodies (the series used ~0.95, caricature-big)

// what each friend is wearing: the main game hands in the outfit he picked from his wardrobe (overrides on top of his usual clothes)
let outfitOf = () => null; export function setOutfitSource(f) { outfitOf = f; }
export function makeCharacter(id, over) {
  const c = Object.assign({}, CAST[id] || NPC[id] || {}, over || outfitOf(id) || {});
  const root = new THREE.Group(); root.name = id;
  const body = SkeletonUtils.clone(BODY.scene); root.add(body);
  const S = (c.s || 1) * 0.945; body.scale.setScalar(S);
  const skin = toLin(skinOf(id) || (c.vector && c.vector.skin) || SKIN_FALLBACK).multiplyScalar(+(new URLSearchParams(location.search).get('sk') || 0.86));
  const shirt = c.shirt === 'skin' ? skin.clone() : toLin(c.shirt || '#888'), jacket = c.jacket ? toLin(c.jacket) : null;
  const cols = {
    skin, torso: jacket || shirt, strip: shirt,
    upper: c.tank ? skin : c.sleeveL ? toLin(c.sleeveL) : (jacket || shirt),
    fore: c.tank || c.shortSleeve || (!jacket && !c.sleeveL) ? skin : jacket || toLin(c.sleeveL),
    pants: toLin(c.robe || c.pants || '#333'), shoes: toLin(c.shoes || '#ecebe6'),
  };
  const m = clothesMaterial({ ...cols, collar: c.collar ? toLin(c.collar) : (jacket || shirt) }, { jacket: !!jacket, sleeve: c.shortSleeve ? 0.3 : (c.tank ? -1 : 0.93), tank: !!c.tank, scoop: !!c.chesthair, collar: !!c.collar });
  let surf = null; body.traverse(o => { if (o.isSkinnedMesh) { o.material = m; o.castShadow = true; o.frustumCulled = false; if (/Surface/.test(o.name)) surf = o; } });
  const B = n => body.getObjectByName('mixamorig' + n);
  // ---- the MakeHuman body with this friend's build ----
  { const M = BODY.mh, bd = c.build || {}; const w = { fat: bd.fat ?? (c.paunch ? 0.45 : 0), thin: bd.thin ?? (c.thin ? 0.6 : 0), musc: bd.musc ?? (c.muscle ? 0.75 : 0), soft: bd.soft ?? 0, belly: bd.belly ?? (c.paunch ? 0.5 : 0) };
    const pos = new Float32Array(M.base); for (const [k, d] of Object.entries(M.deltas)) { const f = w[k] || 0; if (!f) continue; for (let i = 0; i < pos.length; i++) pos[i] += d[i] * 0.01 * f; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(M.tri, 1));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(M.sIdx, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(M.sW, 4, true)); geo.setAttribute('region', new THREE.BufferAttribute(M.reg, 1)); geo.setAttribute('limb', new THREE.BufferAttribute(M.limb, 1)); geo.setAttribute('loose', new THREE.BufferAttribute(M.loose, 3));
    geo.computeVertexNormals();
    const bones = M.order.map(n => B(n));
    bones.forEach((bn, i) => bn.position.set(M.loc[i * 3], M.loc[i * 3 + 1], M.loc[i * 3 + 2]));
    body.traverse(q => { if (q.isSkinnedMesh) q.visible = false; });
    body.updateMatrixWorld(true);
    const sm = new THREE.SkinnedMesh(geo, m); sm.castShadow = true; sm.frustumCulled = false; surf.parent.add(sm); sm.updateMatrixWorld(true); sm.bind(new THREE.Skeleton(bones));
  }
  const bones = { hips: B('Hips'), spine: B('Spine'), spine1: B('Spine1'), spine2: B('Spine2'), neck: B('Neck'), head: B('Head'),
    lArm: B('LeftArm'), rArm: B('RightArm'), lFore: B('LeftForeArm'), rFore: B('RightForeArm'), lHand: B('LeftHand'), rHand: B('RightHand'),
    lUp: B('LeftUpLeg'), rUp: B('RightUpLeg'), lLeg: B('LeftLeg'), rLeg: B('RightLeg') };
  if (c.paunch && !c.build) bones.spine.scale.set(1.12, 1, 1.18);
  if (c.muscle && !c.build) { for (const b of [bones.lArm, bones.rArm]) b.scale.set(1.15, 1.1, 1.15); bones.spine2.scale.set(1.08, 1, 1.05); }
  if (c.thin && !c.build) bones.spine.scale.set(0.92, 1, 0.92);
  // ---- head on the head bone ----
  let head;
  const hid = c.headOf || id;
  if (hasBaked(hid)) head = makeBakedHead(hid, { neckCut: +(new URLSearchParams(location.search).get('nc') || 0.55) });
  else if (c.vector) head = makeVectorHead(Object.assign({}, c.vector));
  else if (hasPortrait(id)) head = makePortraitHead(id);
  else head = makeVectorHead({ skin: '#d9a27a', hair: '#2a1d14' });
  const holder = new THREE.Group(); bones.head.add(holder);
  body.updateMatrixWorld(true); const ws = new THREE.Vector3(); bones.head.getWorldScale(ws);
  const inv = 1 / ws.x; holder.scale.setScalar(inv * S * HEAD_SCALE / S); // bone units -> metres (the head follows the body scale)
  holder.position.set(0, +(new URLSearchParams(location.search).get('hy') || -9.5) / S, +(new URLSearchParams(location.search).get('hz') || 2.5) / S); // chin a little under and in front of the head joint (bone units = cm)
  holder.add(head.group); if (location.search.includes('nohead')) head.group.visible = false;
  const headTop = head.height;
  // where this head's crown and eyes really are (heads differ): found once by casting rays at the head, in the head's own units
  const faceFit = () => { if (faceFit.v !== undefined) return faceFit.v; faceFit.v = null; try {
    root.updateMatrixWorld(true); const ms = []; head.group.traverse(o => { if (o.isMesh) ms.push(o); }); const hp = new THREE.Vector3(); head.group.getWorldPosition(hp); const ws = new THREE.Vector3(); head.group.getWorldScale(ws);
    const rc = new THREE.Raycaster(); rc.set(new THREE.Vector3(hp.x, hp.y + 3, hp.z), new THREE.Vector3(0, -1, 0)); const top = rc.intersectObjects(ms, false)[0]; if (!top) return null;
    const eyeY = top.point.y - 0.142; rc.set(new THREE.Vector3(hp.x, eyeY, hp.z + 3), new THREE.Vector3(0, 0, -1)); const fr = rc.intersectObjects(ms, false)[0]; if (!fr) return null;
    faceFit.v = { k: ws.y, top: head.group.worldToLocal(top.point.clone()), eye: head.group.worldToLocal(new THREE.Vector3(hp.x, eyeY, fr.point.z + 0.012)) };
  } catch (e) { } return faceFit.v; };
  // ---- accessories ----
  const gold = mat('#e2b13c', { metalness: 0.8, roughness: 0.3 });
  const onBone = (bone, obj, x, y, z) => { const g = new THREE.Group(); g.scale.setScalar(100); g.position.set(x, y, z); g.add(obj); bone.add(g); return g; };
  // shirt collar: hides where the head meets the body
  // Cogumelo's show logo on the chest: a yellow sun with a blue figure doing a handstand (his own show)
  if (c.logo === 'cogumelo') {
    const lc = document.createElement('canvas'); lc.width = lc.height = 128; const q = lc.getContext('2d');
    q.fillStyle = '#d4a017'; q.beginPath(); q.arc(64, 64, 60, 0, 7); q.fill(); q.fillStyle = '#f5c518'; q.beginPath(); q.arc(64, 64, 54, 0, 7); q.fill();
    q.strokeStyle = '#1f4fd1'; q.lineWidth = 9; q.lineCap = 'round'; q.beginPath(); q.moveTo(64, 30); q.lineTo(64, 80); q.moveTo(64, 36); q.lineTo(36, 20); q.moveTo(64, 36); q.lineTo(92, 20); q.moveTo(64, 80); q.lineTo(46, 104); q.moveTo(64, 80); q.lineTo(82, 104); q.stroke(); q.fillStyle = '#1f4fd1'; q.beginPath(); q.arc(64, 92, 9, 0, 7); q.fill();
    const lt = new THREE.CanvasTexture(lc); lt.colorSpace = THREE.SRGBColorSpace;
    const lg = mesh(new THREE.CircleGeometry(0.075, 24), new THREE.MeshStandardMaterial({ map: lt, roughness: 0.5, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2 })); onBone(bones.spine2, lg, 0, 8, 15.5);
  }
  if (c.hai) { const k = [[-6.9, 27.6, 1.5], [-6.3, 25.4, 9.6], [-3.8, 21.6, 14.6], [0, 19.7, 16.6], [3.8, 21.6, 14.6], [6.3, 25.4, 9.6], [6.9, 27.6, 1.5], [0, 29, -5]].map(v => new THREE.Vector3(v[0] / 100, v[1] / 100, v[2] / 100));
    const t = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(k, true), 48, 0.0055, 6, true), gold); onBone(bones.spine2, t, 0, 0, 0); }   // a heavy chain lying on the chest down to the pendant
  else if (c.chain || c.goldchain) { const t = mesh(new THREE.TorusGeometry(0.075, 0.005, 6, 26), gold); t.rotation.x = 1.25; onBone(bones.spine2, t, 0, 26, 4.5); }
  // Omer as in the episodes: the gold 'חי' pendant, a gold gourmet bracelet, the BAD tattoo on his left shoulder and chest hair over the tank top
  const decalTex = (w, h, draw) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const P = (c.decalPos || {});
  if (c.hai) { const t = decalTex(64, 80, (q, w, h) => { q.fillStyle = '#e2b13c'; q.fillRect(0, 0, w, h); q.strokeStyle = '#8a6514'; q.lineWidth = 6; q.strokeRect(3, 3, w - 6, h - 6); q.fillStyle = '#6b4a0c'; q.font = '900 40px Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('חי', w / 2, h / 2 + 2); });
    const g = new THREE.Group(); g.add(mesh(new THREE.BoxGeometry(0.03, 0.038, 0.006), gold)); const f = mesh(new THREE.PlaneGeometry(0.03, 0.038), new THREE.MeshStandardMaterial({ map: t, metalness: 0.6, roughness: 0.35 }), 0, 0, 0.0032); g.add(f);
    g.rotation.x = -0.35; onBone(bones.spine2, g, 0, P.haiY ?? 17.4, P.haiZ ?? 17.2); }
  if (c.gourmet) { const t = mesh(new THREE.TorusGeometry(0.036, 0.009, 6, 18), gold); t.rotation.x = Math.PI / 2; onBone(bones.rHand, t, 0, P.braY ?? -1, 0); }
  if (c.tattoo) { const t = decalTex(128, 64, (q, w, h) => { q.clearRect(0, 0, w, h); q.fillStyle = 'rgba(28,38,60,0.85)'; q.font = '900 44px Impact, Arial Black, Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(c.tattoo, w / 2, h / 2 + 2); });
    const cg = new THREE.CylinderGeometry(0.049, 0.049, 0.065, 16, 1, true, Math.PI / 2 - 0.85, 1.7); cg.rotateZ(Math.PI / 2);   // wrapped round the upper arm (the arm bone runs along its x), facing out
    const sh = mesh(cg, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    onBone(bones.lArm, sh, P.tatX ?? 8, 0, 0); }
  if (c.chesthair) { const t = decalTex(128, 64, (q, w, h) => { q.clearRect(0, 0, w, h); q.strokeStyle = '#2a1a10'; q.lineWidth = 2.4; q.lineCap = 'round'; let r = 11; const rnd = () => (r = (r * 9301 + 49297) % 233280) / 233280;
      for (let k = 0; k < 30; k++) { const y = 8 + rnd() * (h - 16), sp = w * 0.36 * (1 - (y / h) * 0.55), x = w / 2 + (rnd() * 2 - 1) * sp; const a = rnd() * 6.3; q.beginPath(); q.arc(x, y, 3 + rnd() * 2, a, a + 3.6); q.stroke(); } });
    const pl = mesh(new THREE.PlaneGeometry(0.11, 0.055), new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })); pl.rotation.x = -0.4; onBone(bones.spine2, pl, 0, P.chY ?? 22.3, P.chZ ?? 15.4); }
  if (c.scarf) { const t = mesh(new THREE.TorusGeometry(0.07, 0.028, 8, 18), mat('#e94f9b')); t.rotation.x = Math.PI / 2 + 0.25; onBone(bones.spine2, t, 0, 31, 1); }
  if (c.cord) { const t = mesh(new THREE.TorusGeometry(0.17, c.cordW || 0.014, 6, 22), mat(typeof c.cord === 'string' ? c.cord : '#e8e0c8')); t.rotation.x = Math.PI / 2; onBone(bones.hips, t, 0, 6, 0); }
  if (c.tzitzit) { const g = new THREE.Group(); for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) g.add(mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.3, 3), mat('#f5f5f0'), sx * (0.16 + k * 0.012), -0.12, 0.02)); onBone(bones.hips, g, 0, 0, 0); }
  if (c.robe) { const r = mesh(new THREE.CylinderGeometry(0.19, 0.32, 0.85, 16, 1, true), mat(c.robe, { side: THREE.DoubleSide })); onBone(bones.hips, r, 0, -38, 0); }
  // a kippah lies on the scalp (a shallow cap curved like the head, on the back of the crown), not a bump on top
  const kip = col => { const k = mesh(new THREE.SphereGeometry(0.108, 20, 6, 0, Math.PI * 2, 0, 0.56), mat(col), 0, 0, 0); const g = new THREE.Group(); g.add(k); k.position.y = -0.104; g.position.set(0, headTop - 0.004, -0.035); g.rotation.x = -0.42; head.group.add(g); };
  if (c.kippah) kip('#1d1d22');
  if (c.kippahS) kip('#e9e4d4');
  if (c.beret) { const b = mesh(new THREE.CylinderGeometry(0.135, 0.125, 0.045, 18), mat(c.beret), 0.03, headTop - 0.01, -0.01); b.rotation.z = -0.25; head.group.add(b); }
  if (c.vector && c.vector.rollers) for (let k = 0; k < 5; k++) { const r = mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.085, 8), mat(['#7fd3ff', '#ffd36e', '#ff8fb1'][k % 3]), (k - 2) * 0.045, headTop - 0.005, -0.03 - Math.abs(k - 2) * 0.01); r.rotation.z = Math.PI / 2; head.group.add(r); }
  // a cap: a dome on the crown and a brim over the eyes
  if (c.cap) { const F = faceFit(), k = F ? F.k : 1, u = 1 / k; const g = new THREE.Group(); const cm = mat(c.cap); const dome = mesh(new THREE.SphereGeometry(0.12 * u, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), cm); dome.scale.set(1, 0.9, 1.08); g.add(dome); const br = mesh(new THREE.CylinderGeometry(0.095 * u, 0.095 * u, 0.008 * u, 20, 1, false, -Math.PI / 2, Math.PI), cm, 0, 0.003 * u, 0.075 * u); g.add(br);
    if (F) g.position.set(F.top.x, F.top.y - 0.068 * u, F.top.z - 0.006 * u); else g.position.set(0, headTop - 0.04, -0.008); g.rotation.x = 0.12; head.group.add(g); }
  if (c.shades ?? id === 'shimesh') { // the REC sunglasses, in 3D
    const sg = new THREE.Group(); const fr = mat('#151618', { roughness: 0.35 }), lens = new THREE.MeshStandardMaterial({ color: '#1e5c8f', metalness: 0.6, roughness: 0.15, emissive: '#0a2236', emissiveIntensity: 0.6 });
    const ey = head.look ? (1.62 - head.look.chinY) * 0.094 * 0.0 : 0;
    for (const sx of [-1, 1]) { const l = mesh(new THREE.BoxGeometry(0.075, 0.042, 0.012), lens, sx * 0.043, 0, 0); sg.add(l); const f = mesh(new THREE.BoxGeometry(0.083, 0.05, 0.008), fr, sx * 0.043, 0, -0.006); sg.add(f); const arm = mesh(new THREE.BoxGeometry(0.006, 0.01, 0.12), fr, sx * 0.085, 0.008, -0.06); sg.add(arm); }
    sg.add(mesh(new THREE.BoxGeometry(0.02, 0.008, 0.008), fr, 0, 0.012, 0));
    sg.add(mesh(new THREE.SphereGeometry(0.004, 6, 4), new THREE.MeshBasicMaterial({ color: '#ff2a2a' }), 0.02, 0.012, 0.008));
    { const F = faceFit(); if (F) { sg.position.copy(F.eye); sg.scale.setScalar(1 / F.k / (1 / 1)); } else sg.position.set(0, 0.2, 0.105); } head.group.add(sg); head.glasses = sg;
  }
  let prop = null;
  if (c.cam) { prop = new THREE.Group(); prop.add(mesh(new THREE.BoxGeometry(0.08, 0.09, 0.16), mat('#2b2b2e'))); const l = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12), mat('#111'), 0, 0, 0.1); l.rotation.x = Math.PI / 2; prop.add(l); prop.add(mesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshBasicMaterial({ color: '#ff2020' }), 0.03, 0.05, 0.05));
    // held in the palm: the hand bone runs along its -x (to the fingers), +z is the back of the hand, -y is towards the thumb side / the body.
    // The camera's lens looks where the fingers point, its top is up from the back of the hand, its side rests in the palm.
    prop.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)));
    const strap = mesh(new THREE.BoxGeometry(0.012, 0.05, 0.11), mat('#151515'), 0.046, 0, -0.01); prop.add(strap);   // the hand strap on its right side
    onBone(bones.rHand, prop, -5, -3.8, 1.5); }
  const egg = mesh(new THREE.SphereGeometry(0.035, 10, 8), mat('#fff8ea')); egg.scale.y = 1.3; egg.visible = false; onBone(bones.lHand, egg, 0, 8, 2);
  // the berimbau (only while he plays it): the tall bow with its wire, the gourd against the belly, the stick and the coin
  const berim = new THREE.Group(); berim.visible = false; root.add(berim);
  { const wood = mat('#8a5a2a');
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 1.5, 6), wood); bow.position.set(0, 1.55, 0); bow.rotation.x = 0.06; berim.add(bow);   // the bow, up past his head
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 1.42, 4), mat('#d8d8d8')); wire.position.set(0, 1.55, 0.05); berim.add(wire);
    const gourd = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.68), mat('#c9a060')); gourd.material.side = THREE.DoubleSide; gourd.rotation.x = -Math.PI / 2; gourd.position.set(0, 1.0, -0.06); berim.add(gourd);   // open side to the belly
    berim.position.set(0.13, -0.02, 0.24); berim.rotation.z = -0.1; berim.userData.stick = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.32, 5), wood); root.add(berim.userData.stick); berim.userData.stick.visible = false; }
  // the bong in his hands (only while he takes a head) and a barbell (only while he lifts)
  const bongP = new THREE.Group(); bongP.visible = false; root.add(bongP);
  { const glass = new THREE.MeshPhysicalMaterial({ color: '#9fe0c8', roughness: 0.05, transmission: 0.5, transparent: true, opacity: 0.6 });
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.36, 12), glass); tube.position.y = 0.2; bongP.add(tube);
    const base = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), glass); base.position.y = 0.0; bongP.add(base);
    const water = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6fbf9f', transparent: true, opacity: 0.7 })); bongP.add(water);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 6), new THREE.MeshStandardMaterial({ color: '#888', metalness: 0.8, roughness: 0.3 })); stem.rotation.x = 0.9; stem.position.set(0, 0.05, 0.08); bongP.add(stem);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.012, 0.03, 10), stem.material); bowl.position.set(0, 0.09, 0.13); bongP.add(bowl);
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff6a1f' })); ember.position.set(0, 0.105, 0.13); bongP.add(ember); bongP.userData.ember = ember; }
  const barP = new THREE.Group(); barP.visible = false; root.add(barP);
  { const iron = new THREE.MeshStandardMaterial({ color: '#2a2c30', metalness: 0.7, roughness: 0.35 }); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 8), new THREE.MeshStandardMaterial({ color: '#c8ccd0', metalness: 0.95, roughness: 0.2 })); b.rotation.z = Math.PI / 2; barP.add(b);
    for (const sx of [-0.62, 0.62]) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 18), iron); pl.rotation.z = Math.PI / 2; pl.position.x = sx; barP.add(pl); } }
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.38, 24), new THREE.MeshBasicMaterial({ color: c.col || '#fff', transparent: true, opacity: 0.0, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; root.add(ring);
  // contact shadow (cheap, helps on phones where real shadows are soft)
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.015; root.add(blob);

  // ---- animation ----
  const mixer = new THREE.AnimationMixer(body);
  const act = {}; for (const n of ['idle', 'walk', 'run']) { act[n] = mixer.clipAction(BODY.clips[n]); act[n].play(); act[n].setEffectiveWeight(n === 'idle' ? 1 : 0); }
  for (const n of ['agree', 'headShake']) if (BODY.clips[n]) { act[n] = mixer.clipAction(BODY.clips[n]); act[n].setLoop(THREE.LoopOnce); act[n].clampWhenFinished = false; }
  if (BODY.clips.dance) { act.dance = mixer.clipAction(BODY.clips.dance); act.dance.play(); act.dance.setEffectiveWeight(0); }
  mixer.update(Math.random() * 3);
  const hipsY0 = bones.hips.position.y;

  const ch = {
    id, root, body, head, egg, ring, name: c.name || id, col: c.col || '#fff', bones, mixer,
    t: Math.random() * 10, emote: 0, emoteKind: '', throwT: 0, talkLevel: 0, sit: false, blendSit: 0, air: 0,
    height: 1.75 * S,
    update(dt, speed = 0, state = {}) {
      this.t += dt;
      const sit = !!state.sit || this.sit, air = !!state.air;
      this.blendSit += ((sit ? 1 : 0) - this.blendSit) * Math.min(1, dt * 10);
      this.air += ((air ? 1 : 0) - this.air) * Math.min(1, dt * 12);
      // locomotion blend
      const sp = sit ? 0 : speed;
      const wRun = THREE.MathUtils.clamp((sp - 3.6) / 2.2, 0, 1), wWalk = THREE.MathUtils.clamp(sp / 1.6, 0, 1) * (1 - wRun);
      const dz = act.dance && this.emote > 0 && this.emoteKind === 'dance' ? 1 : 0; this.danceW = (this.danceW || 0) + (dz - (this.danceW || 0)) * Math.min(1, dt * 6);
      const keep = 1 - this.danceW; if (act.dance) act.dance.setEffectiveWeight(this.danceW);
      act.walk.setEffectiveWeight(wWalk * keep); act.run.setEffectiveWeight(wRun * keep); act.idle.setEffectiveWeight(Math.max(0, 1 - wWalk - wRun) * keep);
      act.walk.timeScale = THREE.MathUtils.clamp(sp / 1.7, 0.6, 2); act.run.timeScale = THREE.MathUtils.clamp(sp / 5.6, 0.7, 1.5);
      mixer.update(dt);
      const b = bones;
      // ---- procedural layers (additive on the animation) ----
      const s = this.blendSit;
      if (s > 0.01) {
        b.hips.position.y = hipsY0 - 42 * s;
        b.lUp.rotateX(-1.5 * s); b.rUp.rotateX(-1.5 * s); b.lLeg.rotateX(1.5 * s); b.rLeg.rotateX(1.5 * s);
        if (state.drive || this.driving) { b.lArm.rotateY(-1.05 * s); b.rArm.rotateY(1.05 * s); b.lFore.rotateY(-0.55 * s); b.rFore.rotateY(0.55 * s); }
        else { b.lArm.rotateY(-0.35 * s); b.rArm.rotateY(0.35 * s); b.lFore.rotateY(-0.9 * s); b.rFore.rotateY(0.9 * s); }
      }
      if (this.air > 0.01 && s < 0.5) { const a = this.air; b.lUp.rotateX(-0.9 * a); b.lLeg.rotateX(1.2 * a); b.rUp.rotateX(-0.3 * a); b.rLeg.rotateX(0.5 * a); b.lArm.rotateZ(0.9 * a); b.rArm.rotateZ(-0.9 * a); }
      if (this.throwT > 0) {
        this.throwT -= dt; const k = 1 - this.throwT / 0.45; const a = k < 0.45 ? k / 0.45 : 1 - (k - 0.45) / 0.55;
        const wind = k < 0.45; b.lArm.rotateZ(2.0 * a); b.lArm.rotateY(wind ? 0.7 * a : -1.5 * (1 - a)); b.lFore.rotateY(-0.9 * a); b.spine2.rotateY(wind ? 0.35 * a : -0.3 * (1 - a));
        egg.visible = k < 0.5;
      } else egg.visible = false;
      { const on = this.emote > 0 && this.emoteKind === 'berimbau'; berim.visible = on; berim.userData.stick.visible = on; bongP.visible = this.emote > 0 && this.emoteKind === 'bong'; barP.visible = this.emote > 0 && this.emoteKind === 'lift'; }
      if (this.emote > 0) {
        this.emote -= dt; const e = this.emoteKind, t = this.t;
        if (e === 'jake') { b.lArm.rotateZ(0.55); b.rArm.rotateZ(-0.55); b.lArm.rotateY(-0.35); b.rArm.rotateY(0.35); b.lFore.rotateY(-1.5); b.rFore.rotateY(1.5); b.head.rotateZ(Math.sin(t * 3) * 0.12); }
        else if (e === 'dance' && !act.dance) { const q = Math.sin(t * 9); b.hips.position.y += Math.abs(q) * 5; }
        else if (e === 'wave') {
          // a natural hello: the arm lifts out to the side, the elbow bends so the hand is up by the head, and the hand
          // sways a little from the elbow (eased in and out, never a snap)
          const P = (typeof window !== 'undefined' && window.WAVE) || [-1.0, 0.0, 0.6, 0.22, 7, 0.0, -1.6];
          const w = Math.min(1, (this.emoteDur - this.emote) / 0.3, this.emote / 0.35); const ww = w * w * (3 - 2 * w);
          b.rArm.rotateZ(P[0] * ww); b.rArm.rotateX(P[1] * ww); b.rFore.rotateY(P[2] * ww); b.rFore.rotateZ((P[6] + Math.sin(t * P[4]) * P[3]) * ww); b.rArm.rotateY(P[5] * ww);
        }
        else if (e === 'hands') { b.lArm.rotateZ(2.4); b.rArm.rotateZ(-2.4); }
        else if (e === 'berimbau') {   // left hand holds the bow up by the gourd, the right strikes the wire with the stick
          const q = Math.sin(t * 13), w = Math.min(1, (this.emoteDur - this.emote) / 0.3, this.emote / 0.3);
          b.lArm.rotateY(-0.45 * w); b.lArm.rotateZ(0.1 * w); b.lFore.rotateY(-1.1 * w);
          b.rArm.rotateY(0.55 * w); b.rFore.rotateY((1.1 + 0.3 * q) * w); b.rHand.rotateZ(0.25 * q * w); b.head.rotateY(0.15 * w); b.hips.position.y += Math.abs(q) * 1.5;
          const st = berim.userData.stick; st.position.set(0.02, 1.22 + 0.03 * q, 0.36); st.rotation.set(0.2, 0, 1.25 + 0.3 * q);
        }
        else if (e === 'bong') {   // takes the bong up to his mouth, pulls (the ember glows), holds it, then breathes the smoke out
          const p = Math.min(1, Math.max(0, 1 - this.emote / this.emoteDur)), sm = x => x * x * (3 - 2 * x);
          const up = sm(Math.min(1, p / 0.18)) * (1 - sm(Math.max(0, (p - 0.72) / 0.12)));          // bong at the mouth
          const pull = p > 0.18 && p < 0.66 ? (p - 0.18) / 0.48 : 0, out = p > 0.76 ? Math.sin((p - 0.76) / 0.24 * Math.PI) : 0;
          b.lArm.rotateY(-0.55 * up - 0.15); b.rArm.rotateY(0.55 * up + 0.15); b.lFore.rotateY(-1.35 * up - 0.3); b.rFore.rotateY(1.35 * up + 0.3);
          b.spine2.rotateX(0.12 * up + 0.06 * pull); b.head.rotateX(0.18 * up - 0.42 * out); b.spine1.rotateX(-0.12 * out);
          bongP.position.set(0, 0.95 + 0.42 * up, 0.24 + 0.04 * up); bongP.rotation.x = -0.15 * up;
          bongP.userData.ember.material.color.setHSL(0.06, 1, 0.45 + 0.35 * (pull > 0 ? Math.abs(Math.sin(t * 9)) : 0));
        }
        else if (e === 'pad') {   // a game pad in both hands, thumbs going, leaning in to the screen
          const w = Math.min(1, (this.emoteDur - this.emote) / 0.3, this.emote / 0.3), q = Math.sin(t * 13);
          b.lArm.rotateY(-0.45 * w); b.rArm.rotateY(0.45 * w); b.lFore.rotateY((-1.5 + 0.06 * q) * w); b.rFore.rotateY((1.5 - 0.06 * q) * w); b.lHand.rotateZ(0.1 * q * w); b.rHand.rotateZ(-0.1 * q * w); b.spine2.rotateX(0.18 * w); b.head.rotateX(0.1 * w); b.hips.rotateY(Math.sin(t * 2.2) * 0.12 * w);
        }
        else if (e === 'drum' || e === 'strum') {   // both hands on the drum skin, alternating / the right hand strumming the guitar
          const w = Math.min(1, (this.emoteDur - this.emote) / 0.3, this.emote / 0.3), q = Math.sin(t * (e === 'drum' ? 11 : 8));
          if (e === 'drum') { b.lArm.rotateY(-0.5 * w); b.rArm.rotateY(0.5 * w); b.lFore.rotateY((-1.1 - 0.35 * Math.max(0, q)) * w); b.rFore.rotateY((1.1 + 0.35 * Math.max(0, -q)) * w); b.spine2.rotateX(0.15 * w); }
          else { b.lArm.rotateY(-0.6 * w); b.lFore.rotateY(-1.3 * w); b.lArm.rotateZ(-0.3 * w); b.rArm.rotateY(0.35 * w); b.rFore.rotateY((1.0 + 0.25 * q) * w); b.head.rotateX(0.15 * w); }
          b.head.rotateZ(Math.sin(t * 4) * 0.08 * w);
        }
        else if (e === 'squat') {   // deep squats, arms straight out in front
          const q = (1 - Math.cos(t * 3)) / 2, w = Math.min(1, (this.emoteDur - this.emote) / 0.4, this.emote / 0.4) * q;
          b.hips.position.y -= 38 * w; b.lUp.rotateX(-1.25 * w); b.rUp.rotateX(-1.25 * w); b.lLeg.rotateX(1.9 * w); b.rLeg.rotateX(1.9 * w); b.spine.rotateX(0.35 * w);
          b.lArm.rotateY(-1.1 * Math.min(1, w * 3)); b.rArm.rotateY(1.1 * Math.min(1, w * 3));
        }
        else if (e === 'lift') {   // pressing the barbell over his head, again and again
          const q = (Math.sin(t * 3.4) + 1) / 2, w = Math.min(1, (this.emoteDur - this.emote) / 0.4, this.emote / 0.4);
          b.lArm.rotateZ((1.25 + 1.05 * q) * w); b.rArm.rotateZ(-(1.25 + 1.05 * q) * w); b.lFore.rotateZ(1.5 * (1 - q) * w); b.rFore.rotateZ(-1.5 * (1 - q) * w); b.spine1.rotateX(-0.06 * w);
          barP.position.set(0, 1.6 + 0.5 * q * w, 0.05); barP.visible = w > 0.3;
        }
        else if (e === 'hit') {   // took an egg: the head snaps back, the chest leans away, the arms come up a little
          const p = 1 - this.emote / this.emoteDur, w = Math.sin(Math.min(1, p * 1.6) * Math.PI);
          b.spine1.rotateX(-0.3 * w); b.head.rotateX(-0.35 * w); b.lArm.rotateZ(0.7 * w); b.rArm.rotateZ(-0.7 * w); b.lFore.rotateY(-0.6 * w); b.rFore.rotateY(0.6 * w);
        }
        else if (e === 'pose' || e === 'reach') {   // pose: hands on the hips, a little weight shift (the fitting room); reach: one hand out to take something
          const w = Math.min(1, (this.emoteDur - this.emote) / 0.3, this.emote / 0.3), ww = w * w * (3 - 2 * w); const P = (typeof window !== 'undefined' && window.POSE) || [0.5, 1.3, 0.2, 1.15, 0.35];
          if (e === 'pose') { b.lArm.rotateZ(P[0] * ww); b.rArm.rotateZ(-P[0] * ww); b.lFore.rotateY(-P[1] * ww); b.rFore.rotateY(P[1] * ww); b.hips.rotateZ(P[2] * 0.3 * ww); b.head.rotateZ(-P[2] * 0.3 * ww); }
          else { b.rArm.rotateY(P[3] * ww); b.rFore.rotateY(P[4] * ww); b.spine2.rotateX(0.15 * ww); }
        }
        else if (e === 'dj') {   // one hand holds the headphones, the other pumps to the beat, the head nods (138 BPM)
          const q = Math.sin(t * 14.45); b.lArm.rotateZ(1.0); b.lFore.rotateZ(1.5); b.lArm.rotateX(-0.3);
          b.rArm.rotateZ(-0.9 - 0.5 * Math.max(0, q)); b.rFore.rotateZ(-0.9 - 0.4 * Math.max(0, q)); b.head.rotateX(0.12 * q); b.hips.position.y += Math.abs(q) * 2;
        }
        else if (e === 'ginga') { const q = Math.sin(t * 6); b.hips.position.x = q * 10; b.lUp.rotateX(q * 0.5); b.rUp.rotateX(-q * 0.5); b.lArm.rotateY(-0.8 + q); b.rArm.rotateY(0.8 + q); b.spine.rotateX(0.25); }
        // capoeira and acrobatics (the roda): p runs 0..1 over the move, q is a smooth 0..1..0 hump
        else if (e === 'au' || e === 'mortal' || e === 'meia' || e === 'armada' || e === 'queda') {
          const p = Math.min(1, Math.max(0, 1 - this.emote / this.emoteDur)), q = Math.sin(p * Math.PI), sp = p * p * (3 - 2 * p);
          if (e === 'au') {   // cartwheel: hands to the floor, the body turns over sideways, legs wide in the air
            b.hips.position.y += q * 38; b.hips.position.x = (sp - 0.5) * 120 * Math.min(1, q * 3); b.hips.rotateZ(sp * Math.PI * 2);   // starts and ends over his feet: no jump back when it ends
            b.lArm.rotateZ(2.7 * q + 0.2); b.rArm.rotateZ(-2.7 * q - 0.2); b.lUp.rotateZ(-0.75 * q); b.rUp.rotateZ(0.75 * q);
          } else if (e === 'mortal') {   // back flip: crouch, jump, tuck, turn over backwards, land
            const up = Math.max(0, Math.sin(Math.min(1, Math.max(0, (p - 0.12) / 0.76)) * Math.PI)); const rot = Math.min(1, Math.max(0, (p - 0.15) / 0.7)); const r2 = rot * rot * (3 - 2 * rot);
            b.hips.position.y += up * 80 - (p < 0.12 ? Math.sin(p / 0.12 * Math.PI) * 18 : 0); b.hips.rotateX(-r2 * Math.PI * 2);
            const tk = Math.sin(rot * Math.PI); b.lUp.rotateX(-1.6 * tk); b.rUp.rotateX(-1.6 * tk); b.lLeg.rotateX(1.9 * tk); b.rLeg.rotateX(1.9 * tk); b.lArm.rotateZ(1.2 + 0.8 * tk); b.rArm.rotateZ(-1.2 - 0.8 * tk);
          } else if (e === 'meia') {   // meia lua de frente: the straight leg sweeps round in front in a half moon
            b.rUp.rotateX(-1.7 * q); b.rUp.rotateZ(Math.sin(p * Math.PI * 2) * 0.9 * q); b.spine.rotateX(-0.15 * q); b.lArm.rotateZ(0.9 * q); b.rArm.rotateZ(-0.6 * q); b.lUp.rotateX(0.2 * q);
          } else if (e === 'armada') {   // armada: a full spin on one foot, the leg swinging round high
            b.hips.rotateY(sp * Math.PI * 2); b.rUp.rotateX(-1.5 * q); b.rUp.rotateZ(0.8 * q); b.spine.rotateX(0.35 * q); b.lArm.rotateZ(1.0 * q); b.rArm.rotateZ(-1.0 * q);
          } else {   // queda de rins: down on one hand, legs up, back to the ginga
            b.hips.position.y -= q * 55; b.hips.rotateZ(1.1 * q); b.lUp.rotateX(-1.2 * q); b.rUp.rotateX(-1.4 * q); b.lLeg.rotateX(1.3 * q); b.rLeg.rotateX(0.9 * q); b.rArm.rotateZ(-2.2 * q); b.rFore.rotateZ(-0.4 * q); b.lArm.rotateZ(1.0 * q);
          }
        }
        if (this.emote <= 0) b.hips.position.x = 0;
      }
      if (c.cam && !this.emote && s < 0.5) { b.rArm.rotateY(0.7); b.rFore.rotateY(1.3); }
      // ---- body physics: lean into turns, lean forward when speeding up or running, knees give on landing,
      // and the head turns towards whoever is near (lookAt) ----
      if (s < 0.5) {
        const yaw = root.rotation.y; if (this.pyaw === undefined) this.pyaw = yaw; let dy = yaw - this.pyaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; this.pyaw = yaw;
        const turn = THREE.MathUtils.clamp(dy / Math.max(dt, 1e-3), -6, 6); this.turnS = (this.turnS || 0) + (turn - (this.turnS || 0)) * Math.min(1, dt * 8);
        const acc = (sp - (this.psp ?? sp)) / Math.max(dt, 1e-3); this.psp = sp; this.accS = (this.accS || 0) + (THREE.MathUtils.clamp(acc, -12, 12) - (this.accS || 0)) * Math.min(1, dt * 6);
        const k = Math.min(1, sp / 5); b.spine.rotateZ(-this.turnS * 0.035 * k); b.hips.rotateZ(-this.turnS * 0.02 * k);
        b.spine.rotateX(0.05 * wRun + this.accS * 0.006);
        if (this.pAir > 0.5 && this.air < 0.5) this.land = 0.28; this.pAir = this.air;
        if (this.land > 0) { this.land -= dt; const q = Math.sin(Math.max(0, this.land) / 0.28 * Math.PI); b.hips.position.y -= 9 * q; b.lUp.rotateX(-0.45 * q); b.rUp.rotateX(-0.45 * q); b.lLeg.rotateX(0.8 * q); b.rLeg.rotateX(0.8 * q); b.spine.rotateX(0.15 * q); }
      }
      // ---- anatomy in motion: breathing at rest, the head keeps the eyes level while walking, and the hands talk ----
      if (s < 0.5) {
        const rest = 1 - Math.min(1, sp / 1.5); b.spine2.rotateX(Math.sin(this.t * 1.7) * 0.014 * rest); b.lArm.rotateZ(Math.sin(this.t * 1.7) * 0.012 * rest); b.rArm.rotateZ(-Math.sin(this.t * 1.7) * 0.012 * rest);
        if (sp > 0.5) b.head.rotateX(-(0.05 * wRun + this.accS * 0.004) * 0.7);   // counter the body's forward lean
        this.talkS = (this.talkS || 0) + (Math.min(1, (this.talkLevel || 0) * 1.6) - (this.talkS || 0)) * Math.min(1, dt * 4);
        const g = this.talkS * rest; if (g > 0.02 && !this.emote && !c.cam && !this.sit) {
          const w1 = Math.sin(this.t * 2.3), w2 = Math.sin(this.t * 1.7 + 1.3);
          b.rArm.rotateY(g * (0.28 + 0.1 * w1)); b.rFore.rotateY(g * (1.0 + 0.35 * w1)); b.lArm.rotateY(-g * (0.16 + 0.08 * w2)); b.lFore.rotateY(-g * (0.6 + 0.3 * w2)); b.rArm.rotateZ(-0.12 * g); b.lArm.rotateZ(0.08 * g); b.head.rotateX(Math.sin(this.t * 6.5) * 0.035 * g); b.head.rotateZ(w2 * 0.03 * g);
        }
      }
      if (this.lookAt && !this.emote) {
        const hp = new THREE.Vector3(); root.getWorldPosition(hp); const want = Math.atan2(this.lookAt.x - hp.x, this.lookAt.z - hp.z);
        let d = want - root.rotation.y; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        const tgt = Math.abs(d) < 1.6 ? THREE.MathUtils.clamp(d, -1.0, 1.0) : 0; this.lookY = (this.lookY || 0) + (tgt - (this.lookY || 0)) * Math.min(1, dt * 5);
      } else this.lookY = (this.lookY || 0) * Math.max(0, 1 - dt * 4);
      if (Math.abs(this.lookY || 0) > 0.002) { b.neck ? (b.neck.rotateY(this.lookY * 0.45), b.head.rotateY(this.lookY * 0.55)) : b.head.rotateY(this.lookY); }
      head.setTalk(Math.max(this.talkLevel, this.micLevel || 0)); head.update(dt);
    },
    doEmote(kind, dur = 2) { this.emote = dur; this.emoteDur = dur; this.emoteKind = kind; if (kind === 'jake' && act.headShake) { act.headShake.reset().setEffectiveWeight(0.6).play(); } },
    throwAnim() { this.throwT = 0.45; },
    dispose() { }
  };
  return ch;
}
