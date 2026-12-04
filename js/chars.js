// Bodies, outfits and procedural animation for the cast.
import * as THREE from 'three';
import { makePortraitHead, makeVectorHead, hasPortrait, hasBaked, makeBakedHead } from './heads.js';
import { CAST, NPC } from './data.js';

const MAT = new Map();
export function mat(color, o = {}) {
  const k = color + JSON.stringify(o); if (MAT.has(k)) return MAT.get(k);
  const m = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.82, metalness: 0 }, o)); MAT.set(k, m); return m;
}
const cap = (r, l, seg = 8) => new THREE.CapsuleGeometry(r, l, 4, seg);
function mesh(g, m, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; }

const SKIN_FROM = { barak: '#e0a77f', shimesh: '#e8a983', gili: '#e2a173', cogumelo: '#eba25c', shlompi: '#e48f4a', rico: '#d99a6a', sapo: '#9a5a35', sagy: '#d9946b', keydar: '#c98b63', atias: '#eda465', idan: '#eaa877', pesach: '#f0a560', ronen: '#dc9a6c' };

export function makeCharacter(id) {
  const c = CAST[id] || NPC[id] || {};
  const root = new THREE.Group(); root.name = id;
  const body = new THREE.Group(); root.add(body);
  const S = c.s || 1; body.scale.setScalar(S);
  const skinHex = (c.vector && c.vector.skin) || SKIN_FROM[id] || '#d9a27a';
  const skin = mat(skinHex), shirt = mat(c.shirt || '#888'), pants = mat(c.pants || '#333');
  const jacket = c.jacket ? mat(c.jacket) : null;
  const wide = c.muscle ? 1.22 : c.thin ? 0.86 : 1;
  // hips & legs
  const hips = new THREE.Group(); hips.position.y = 0.9; body.add(hips);
  const legs = [];
  for (const s of [-1, 1]) {
    const L = new THREE.Group(); L.position.set(s * 0.11 * wide, 0, 0); hips.add(L);
    const thigh = mesh(cap(0.085 * (c.muscle ? 1.15 : 1), 0.34), pants, 0, -0.22, 0); L.add(thigh);
    const knee = new THREE.Group(); knee.position.y = -0.44; L.add(knee);
    knee.add(mesh(cap(0.075, 0.34), pants, 0, -0.2, 0));
    const shoe = mesh(new THREE.BoxGeometry(0.13, 0.08, 0.27), mat(c.shoes || '#ece9e2'), 0, -0.42, 0.05); knee.add(shoe);
    legs.push({ L, knee });
  }
  if (c.robe) { const r = mesh(new THREE.CylinderGeometry(0.2, 0.33, 0.8, 14), mat(c.robe), 0, -0.25, 0); hips.add(r); }
  // torso
  const torso = new THREE.Group(); torso.position.y = 0.04; hips.add(torso);
  const tMat = jacket || shirt;
  const chest = mesh(cap(0.2, 0.32, 12), tMat, 0, 0.3, 0); chest.scale.set(1.15 * wide, 1, 0.72); torso.add(chest);
  if (jacket) { const strip = mesh(new THREE.BoxGeometry(0.16, 0.48, 0.05), shirt, 0, 0.32, 0.14); torso.add(strip); }
  if (c.paunch) { torso.add(mesh(new THREE.SphereGeometry(0.17, 14, 10), tMat, 0, 0.2, 0.1)); }
  if (c.tank) { // bare shoulders
    for (const s of [-1, 1]) torso.add(mesh(new THREE.SphereGeometry(0.085 * wide, 10, 8), skin, s * 0.21 * wide, 0.52, 0));
  }
  // neck + head
  const neck = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.14, 10), skin, 0, 0.66, 0); torso.add(neck);
  const headPivot = new THREE.Group(); headPivot.position.y = 0.73; torso.add(headPivot);
  let head;
  if (hasBaked(id)) head = makeBakedHead(id);
  else if (c.vector) head = makeVectorHead(Object.assign({}, c.vector));
  else if (hasPortrait(id)) head = makePortraitHead(id);
  else head = makeVectorHead({ skin: skinHex, hair: '#2a1d14' });
  headPivot.add(head.group); head.group.position.y = -0.02;
  const headTop = head.height - 0.02;
  // arms
  const arms = [];
  for (const s of [-1, 1]) {
    const A = new THREE.Group(); A.position.set(s * 0.25 * wide, 0.52, 0); torso.add(A);
    const sleeveCol = s < 0 ? c.sleeveL : c.sleeveR;
    const upper = mesh(cap(0.065 * (c.muscle ? 1.3 : 1), 0.22), c.tank ? skin : sleeveCol ? mat(sleeveCol) : tMat, 0, -0.16, 0); A.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.31; A.add(elbow);
    elbow.add(mesh(cap(0.058 * (c.muscle ? 1.25 : 1), 0.2), (c.tank || !jacket && !c.longSleeve) ? skin : tMat, 0, -0.13, 0));
    const hand = mesh(new THREE.SphereGeometry(0.06, 10, 8), skin, 0, -0.3, 0); elbow.add(hand);
    arms.push({ A, elbow, hand });
  }
  // ---- accessories ----
  const gold = mat('#e2b13c', { metalness: 0.8, roughness: 0.3 });
  if (c.chain || c.goldchain) { const t = mesh(new THREE.TorusGeometry(0.11, 0.012, 6, 20), gold, 0, 0.58, 0.04); t.rotation.x = 1.25; torso.add(t); }
  if (c.scarf) { const t = mesh(new THREE.TorusGeometry(0.11, 0.04, 8, 18), mat('#e94f9b'), 0, 0.6, 0); t.rotation.x = Math.PI / 2; torso.add(t); torso.add(mesh(new THREE.BoxGeometry(0.08, 0.3, 0.03), mat('#3fb7c9'), 0.06, 0.42, 0.16)); }
  if (c.cord) { const t = mesh(new THREE.TorusGeometry(0.21, 0.02, 6, 20), mat('#e8e0c8'), 0, 0.02, 0); t.rotation.x = Math.PI / 2; torso.add(t); }
  if (c.tzitzit) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) hips.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.32, 3), mat('#f5f5f0'), s * (0.2 + k * 0.015), -0.12, 0.02));
  if (c.kippah) { const k = mesh(new THREE.SphereGeometry(0.07, 14, 6, 0, Math.PI * 2, 0, 1.0), mat('#1d1d22'), 0, headTop - 0.035, -0.04); head.group.add(k); }
  if (c.kippahS) { const k = mesh(new THREE.SphereGeometry(0.075, 14, 6, 0, Math.PI * 2, 0, 1.0), mat('#e9e4d4'), 0, headTop - 0.035, -0.03); head.group.add(k); }
  if (c.beret) { const b = mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.05, 18), mat(c.beret), 0.03, headTop - 0.02, -0.01); b.rotation.z = -0.25; head.group.add(b); }
  if (c.vector && c.vector.rollers) for (let k = 0; k < 5; k++) { const r = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 8), mat(['#7fd3ff', '#ffd36e', '#ff8fb1'][k % 3]), (k - 2) * 0.05, headTop - 0.02, -0.02 - Math.abs(k - 2) * 0.01); r.rotation.z = Math.PI / 2; head.group.add(r); }
  let prop = null;
  if (c.cam) { prop = new THREE.Group(); prop.add(mesh(new THREE.BoxGeometry(0.09, 0.1, 0.18), mat('#2b2b2e'))); const l = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12), mat('#111'), 0, 0, 0.11); l.rotation.x = Math.PI / 2; prop.add(l); const rec = mesh(new THREE.SphereGeometry(0.01, 6, 4), mat('#ff2020', { emissive: '#ff2020' }), 0.03, 0.055, 0.05); prop.add(rec); arms[1].hand.add(prop); prop.position.set(0, -0.02, 0.06); }
  // egg in hand (shown while aiming/throwing)
  const egg = mesh(new THREE.SphereGeometry(0.04, 10, 8), mat('#fff8ea')); egg.scale.y = 1.3; egg.visible = false; arms[0].hand.add(egg); egg.position.y = -0.04;
  // name tag colour ring under feet
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.38, 24), new THREE.MeshBasicMaterial({ color: c.col || '#fff', transparent: true, opacity: 0.0, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; root.add(ring);

  const ch = {
    id, root, body, head, arms, legs, hips, torso, headPivot, egg, ring, name: c.name || id, col: c.col || '#fff',
    t: Math.random() * 10, pose: 'idle', blendSit: 0, emote: 0, emoteKind: '', throwT: 0, talkLevel: 0,
    height: (0.9 + 0.04 + 0.7 + head.height) * S,
    update(dt, speed = 0, state = {}) {
      this.t += dt;
      const air = !!state.air, sit = !!state.sit, run = speed > 4.2;
      this.blendSit += ((sit ? 1 : 0) - this.blendSit) * Math.min(1, dt * 10);
      const ph = this.t * (run ? 11 : 7.5) * Math.min(1, 0.4 + speed / 4);
      const amp = Math.min(1, speed / 3.5) * (run ? 0.95 : 0.65) * (1 - this.blendSit);
      const sw = Math.sin(ph) * amp;
      // legs
      legs[0].L.rotation.x = sw - this.blendSit * 1.45; legs[1].L.rotation.x = -sw - this.blendSit * 1.45;
      legs[0].knee.rotation.x = Math.max(0, -Math.sin(ph + 0.6)) * amp * 1.2 + this.blendSit * 1.5;
      legs[1].knee.rotation.x = Math.max(0, Math.sin(ph + 0.6)) * amp * 1.2 + this.blendSit * 1.5;
      if (air && !sit) { legs[0].L.rotation.x = -0.6; legs[1].L.rotation.x = 0.3; legs[0].knee.rotation.x = 0.9; legs[1].knee.rotation.x = 0.4; }
      hips.position.y = 0.9 + Math.abs(Math.cos(ph)) * 0.05 * amp - this.blendSit * 0.38;
      torso.rotation.x = (run ? 0.18 : 0.05) * amp;
      torso.rotation.y = Math.sin(ph) * 0.12 * amp;
      // arms
      let a0 = -sw * 0.9, a1 = sw * 0.9, z0 = 0.08, z1 = -0.08, e0 = 0.25 + amp * 0.4, e1 = 0.25 + amp * 0.4;
      if (sit) { a0 = a1 = -1.0; e0 = e1 = 0.3; } // hands on the wheel
      if (air) { a0 = -2.4; a1 = -2.2; z0 = 0.4; z1 = -0.4; }
      if (!amp && !sit && !air) { const br = Math.sin(this.t * 1.6) * 0.03; a0 = br; a1 = -br; }
      if (this.throwT > 0) { this.throwT -= dt; const k = 1 - this.throwT / 0.45; a0 = k < 0.45 ? -2.6 * (k / 0.45) : -2.6 + (k - 0.45) / 0.55 * 3.2; e0 = 0.4; }
      if (this.emote > 0) {
        this.emote -= dt; const e = this.emoteKind;
        if (e === 'jake') { a0 = a1 = -0.3; z0 = 0.9; z1 = -0.9; e0 = e1 = 1.6; headPivot.rotation.z = Math.sin(this.t * 3) * 0.12; }
        else if (e === 'dance') { a0 = Math.sin(this.t * 9) * 1.4 - 1.2; a1 = -Math.sin(this.t * 9) * 1.4 - 1.2; hips.position.y += Math.abs(Math.sin(this.t * 9)) * 0.08; torso.rotation.y = Math.sin(this.t * 4.5) * 0.4; }
        else if (e === 'wave') { a1 = -2.8; z1 = -0.3 + Math.sin(this.t * 12) * 0.35; }
        else if (e === 'hands') { a0 = a1 = -2.9; z0 = 0.25; z1 = -0.25; }
        else if (e === 'ginga') { const g = Math.sin(this.t * 6); hips.position.x = g * 0.15; legs[0].L.rotation.x = g * 0.6; legs[1].L.rotation.x = -g * 0.6; a0 = -1.2 + g; a1 = -1.2 - g; }
        if (this.emote <= 0) { headPivot.rotation.z = 0; hips.position.x = 0; }
      }
      arms[0].A.rotation.x = a0; arms[1].A.rotation.x = a1; arms[0].A.rotation.z = -z0 - 0.06; arms[1].A.rotation.z = -z1 + 0.06;
      arms[0].elbow.rotation.x = -e0; arms[1].elbow.rotation.x = -e1;
      if (c.cam && !this.emote) { arms[1].A.rotation.x = -0.9 + (sit ? -0.1 : 0); arms[1].elbow.rotation.x = -1.2; }
      head.setTalk(Math.max(this.talkLevel, this.micLevel || 0)); head.update(dt);
    },
    doEmote(kind, dur = 2) { this.emote = dur; this.emoteKind = kind; },
    throwAnim() { this.throwT = 0.45; },
    dispose() { root.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  };
  return ch;
}
