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
let BODY = null;
const REGION = { HIDE: 0, SKIN: 1, TORSO: 2, UPPER: 3, FORE: 4, PANTS: 5, SHOES: 6 };
function regionOf(name) {
  const n = name.replace('mixamorig', '');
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
    geo.setAttribute('region', new THREE.BufferAttribute(reg, 1)); P.needsUpdate = true; geo.computeVertexNormals();
  });
  BODY = { scene: g.scene, clips: Object.fromEntries(g.animations.map(a => [a.name, a])) };
  return BODY;
}

function clothesMaterial(cols, flags) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0 });
  m.userData.cols = cols;
  m.onBeforeCompile = sh => {
    for (const k of Object.keys(cols)) sh.uniforms['c_' + k] = { value: cols[k] };
    sh.uniforms.f_jacket = { value: flags.jacket ? 1 : 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float region; varying float vReg; varying vec3 vBind;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vReg = region; vBind = position;
// clothes: inflate each body part a little so the mannequin's joints disappear under fabric
float infl = region > 1.5 && region < 2.5 ? 2.2 : region > 2.5 && region < 3.5 ? 1.6 : region > 3.5 && region < 4.5 ? 1.1 : region > 4.5 && region < 5.5 ? 1.8 : region > 5.5 ? 0.8 : 0.0;
transformed += normalize(objectNormal) * infl;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying float vReg; varying vec3 vBind; uniform vec3 c_skin, c_torso, c_upper, c_fore, c_pants, c_shoes, c_strip; uniform float f_jacket;`)
      .replace('#include <color_fragment>', `
  if (vReg < 0.5) discard;
  vec3 cc = c_skin;
  if (vReg > 1.5 && vReg < 2.5) { cc = c_torso; if (f_jacket > 0.5 && abs(vBind.x) < 7.0 && vBind.z > 2.0 && vBind.y > 108.0) cc = c_strip; }
  else if (vReg > 2.5 && vReg < 3.5) cc = c_upper;
  else if (vReg > 3.5 && vReg < 4.5) cc = c_fore;
  else if (vReg > 4.5 && vReg < 5.5) { cc = c_pants; if (vBind.y > 99.0 && vBind.y < 103.0) cc *= 0.45; }
  else if (vReg > 5.5) cc = c_shoes;
  diffuseColor.rgb *= cc;`);
  };
  return m;
}

const SKIN_FALLBACK = '#d9a27a';
const toLin = c => Array.isArray(c) ? new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace) : new THREE.Color(c);
const HEAD_SCALE = 0.95; // the personal heads are a little bigger than life, like the series

export function makeCharacter(id) {
  const c = CAST[id] || NPC[id] || {};
  const root = new THREE.Group(); root.name = id;
  const body = SkeletonUtils.clone(BODY.scene); root.add(body);
  const S = (c.s || 1) * 0.97; body.scale.setScalar(S);
  const skin = toLin(skinOf(id) || (c.vector && c.vector.skin) || SKIN_FALLBACK);
  const shirt = toLin(c.shirt || '#888'), jacket = c.jacket ? toLin(c.jacket) : null;
  const cols = {
    skin, torso: jacket || shirt, strip: shirt,
    upper: c.tank ? skin : c.sleeveL ? toLin(c.sleeveL) : (jacket || shirt),
    fore: c.tank || (!jacket && !c.sleeveL) ? skin : jacket || toLin(c.sleeveL),
    pants: toLin(c.robe || c.pants || '#333'), shoes: toLin(c.shoes || '#ecebe6'),
  };
  const m = clothesMaterial(cols, { jacket: !!jacket });
  body.traverse(o => { if (o.isSkinnedMesh) { o.material = m; o.castShadow = true; o.frustumCulled = false; } });
  const B = n => body.getObjectByName('mixamorig' + n);
  const bones = { hips: B('Hips'), spine: B('Spine'), spine1: B('Spine1'), spine2: B('Spine2'), neck: B('Neck'), head: B('Head'),
    lArm: B('LeftArm'), rArm: B('RightArm'), lFore: B('LeftForeArm'), rFore: B('RightForeArm'), lHand: B('LeftHand'), rHand: B('RightHand'),
    lUp: B('LeftUpLeg'), rUp: B('RightUpLeg'), lLeg: B('LeftLeg'), rLeg: B('RightLeg') };
  if (c.paunch) bones.spine.scale.set(1.12, 1, 1.18);
  if (c.muscle) { for (const b of [bones.lArm, bones.rArm]) b.scale.set(1.15, 1.1, 1.15); bones.spine2.scale.set(1.08, 1, 1.05); }
  if (c.thin) bones.spine.scale.set(0.92, 1, 0.92);
  // ---- head on the head bone ----
  let head;
  if (hasBaked(id)) head = makeBakedHead(id);
  else if (c.vector) head = makeVectorHead(Object.assign({}, c.vector));
  else if (hasPortrait(id)) head = makePortraitHead(id);
  else head = makeVectorHead({ skin: '#d9a27a', hair: '#2a1d14' });
  const holder = new THREE.Group(); bones.head.add(holder);
  body.updateMatrixWorld(true); const ws = new THREE.Vector3(); bones.head.getWorldScale(ws);
  const inv = 1 / ws.x; holder.scale.setScalar(inv * S * HEAD_SCALE / S); // bone units -> metres (the head follows the body scale)
  holder.position.set(0, -7.5 / (S), 2.2 / S); // chin a little under and in front of the head joint (bone units = cm)
  holder.add(head.group);
  const headTop = head.height;
  // ---- accessories ----
  const gold = mat('#e2b13c', { metalness: 0.8, roughness: 0.3 });
  const onBone = (bone, obj, x, y, z) => { const g = new THREE.Group(); g.scale.setScalar(100); g.position.set(x, y, z); g.add(obj); bone.add(g); return g; };
  if (c.chain || c.goldchain) { const t = mesh(new THREE.TorusGeometry(0.085, 0.009, 6, 22), gold); t.rotation.x = 1.35; onBone(bones.spine2, t, 0, 16, 7); }
  if (c.scarf) { const t = mesh(new THREE.TorusGeometry(0.075, 0.03, 8, 18), mat('#e94f9b')); t.rotation.x = Math.PI / 2; onBone(bones.neck, t, 0, 2, 0); }
  if (c.cord) { const t = mesh(new THREE.TorusGeometry(0.17, 0.014, 6, 22), mat('#e8e0c8')); t.rotation.x = Math.PI / 2; onBone(bones.hips, t, 0, 6, 0); }
  if (c.tzitzit) { const g = new THREE.Group(); for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) g.add(mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.3, 3), mat('#f5f5f0'), sx * (0.16 + k * 0.012), -0.12, 0.02)); onBone(bones.hips, g, 0, 0, 0); }
  if (c.robe) { const r = mesh(new THREE.CylinderGeometry(0.19, 0.32, 0.85, 16, 1, true), mat(c.robe, { side: THREE.DoubleSide })); onBone(bones.hips, r, 0, -38, 0); }
  if (c.kippah) head.group.add(mesh(new THREE.SphereGeometry(0.065, 16, 6, 0, Math.PI * 2, 0, 0.9), mat('#1d1d22'), 0, headTop - 0.035, -0.03));
  if (c.kippahS) head.group.add(mesh(new THREE.SphereGeometry(0.07, 16, 6, 0, Math.PI * 2, 0, 0.9), mat('#e9e4d4'), 0, headTop - 0.035, -0.03));
  if (c.beret) { const b = mesh(new THREE.CylinderGeometry(0.135, 0.125, 0.045, 18), mat(c.beret), 0.03, headTop - 0.01, -0.01); b.rotation.z = -0.25; head.group.add(b); }
  if (c.vector && c.vector.rollers) for (let k = 0; k < 5; k++) { const r = mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.085, 8), mat(['#7fd3ff', '#ffd36e', '#ff8fb1'][k % 3]), (k - 2) * 0.045, headTop - 0.005, -0.03 - Math.abs(k - 2) * 0.01); r.rotation.z = Math.PI / 2; head.group.add(r); }
  if (id === 'shimesh') { // the REC sunglasses, in 3D
    const sg = new THREE.Group(); const fr = mat('#151618', { roughness: 0.35 }), lens = new THREE.MeshStandardMaterial({ color: '#1e5c8f', metalness: 0.6, roughness: 0.15, emissive: '#0a2236', emissiveIntensity: 0.6 });
    const ey = head.look ? (1.62 - head.look.chinY) * 0.094 * 0.0 : 0;
    for (const sx of [-1, 1]) { const l = mesh(new THREE.BoxGeometry(0.075, 0.042, 0.012), lens, sx * 0.043, 0, 0); sg.add(l); const f = mesh(new THREE.BoxGeometry(0.083, 0.05, 0.008), fr, sx * 0.043, 0, -0.006); sg.add(f); const arm = mesh(new THREE.BoxGeometry(0.006, 0.01, 0.12), fr, sx * 0.085, 0.008, -0.06); sg.add(arm); }
    sg.add(mesh(new THREE.BoxGeometry(0.02, 0.008, 0.008), fr, 0, 0.012, 0));
    sg.add(mesh(new THREE.SphereGeometry(0.004, 6, 4), new THREE.MeshBasicMaterial({ color: '#ff2a2a' }), 0.02, 0.012, 0.008));
    sg.position.set(0, 0.2, 0.105); head.group.add(sg); head.glasses = sg;
  }
  let prop = null;
  if (c.cam) { prop = new THREE.Group(); prop.add(mesh(new THREE.BoxGeometry(0.08, 0.09, 0.16), mat('#2b2b2e'))); const l = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12), mat('#111'), 0, 0, 0.1); l.rotation.x = Math.PI / 2; prop.add(l); prop.add(mesh(new THREE.SphereGeometry(0.008, 6, 4), new THREE.MeshBasicMaterial({ color: '#ff2020' }), 0.03, 0.05, 0.05)); onBone(bones.rHand, prop, 0, 8, 4); }
  const egg = mesh(new THREE.SphereGeometry(0.035, 10, 8), mat('#fff8ea')); egg.scale.y = 1.3; egg.visible = false; onBone(bones.lHand, egg, 0, 8, 2);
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
      if (this.emote > 0) {
        this.emote -= dt; const e = this.emoteKind, t = this.t;
        if (e === 'jake') { b.lArm.rotateZ(0.55); b.rArm.rotateZ(-0.55); b.lArm.rotateY(-0.35); b.rArm.rotateY(0.35); b.lFore.rotateY(-1.5); b.rFore.rotateY(1.5); b.head.rotateZ(Math.sin(t * 3) * 0.12); }
        else if (e === 'dance' && !act.dance) { const q = Math.sin(t * 9); b.hips.position.y += Math.abs(q) * 5; }
        else if (e === 'wave') { b.rArm.rotateZ(-2.3); b.rFore.rotateZ(Math.sin(t * 12) * 0.45); }
        else if (e === 'hands') { b.lArm.rotateZ(2.4); b.rArm.rotateZ(-2.4); }
        else if (e === 'ginga') { const q = Math.sin(t * 6); b.hips.position.x = q * 10; b.lUp.rotateX(q * 0.5); b.rUp.rotateX(-q * 0.5); b.lArm.rotateY(-0.8 + q); b.rArm.rotateY(0.8 + q); b.spine.rotateX(0.25); }
        if (this.emote <= 0) b.hips.position.x = 0;
      }
      if (c.cam && !this.emote && s < 0.5) { b.rArm.rotateY(0.7); b.rFore.rotateY(1.3); }
      head.setTalk(Math.max(this.talkLevel, this.micLevel || 0)); head.update(dt);
    },
    doEmote(kind, dur = 2) { this.emote = dur; this.emoteKind = kind; if (kind === 'jake' && act.headShake) { act.headShake.reset().setEffectiveWeight(0.6).play(); } },
    throwAnim() { this.throwT = 0.45; },
    dispose() { }
  };
  return ch;
}
