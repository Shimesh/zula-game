// the Israel Police around 2000: white patrol cars with the blue band and the light bar, and the police helicopter
// that circles over Petah Tikva (and comes to hover over you, with its searchlight, when Kaplinsky is really after you)
import * as THREE from 'three';
import { makeCar } from './cars.js';

function textTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const bandTex = () => textTex(512, 72, (x, w, h) => { x.fillStyle = '#1d3f9a'; x.fillRect(0, 0, w, h); x.fillStyle = '#e3262e'; x.fillRect(0, h - 8, w, 8); x.fillStyle = '#fff'; x.font = 'bold 46px Rubik, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.fillText('משטרה', w / 2, h / 2 - 2); });
let BAND = null;

export function makePolice() {
  const c = makeCar('subaru', 0, 0, 0, { col: '#f3f5f7', drivable: true, ai: { kind: 'traffic', v: 9.5 + Math.random() * 3 } });
  c.T = { ...c.T, name: 'ניידת משטרה' }; c.pub = 'police';
  c.mesh.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(c.mesh); const top = box.max.y, L = box.max.z - box.min.z, Wd = c.T.W || (box.max.x - box.min.x);
  BAND = BAND || bandTex(); const bm = new THREE.MeshStandardMaterial({ map: BAND, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.62, 0.17), bm); p.rotation.y = s * Math.PI / 2; p.position.set(s * (Wd / 2 + 0.012), top * 0.47, -L * 0.04); c.mesh.add(p); }
  // the light bar: red on one side, blue on the other, flashing in turn
  const bar = new THREE.Group(); bar.position.set(0, top + 0.05, -L * 0.06); c.mesh.add(bar);
  bar.add(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.24), new THREE.MeshStandardMaterial({ color: '#202226', roughness: 0.5 })));
  const red = new THREE.MeshStandardMaterial({ color: '#ff2a2a', emissive: '#ff1a1a', emissiveIntensity: 0.15, roughness: 0.2, transparent: true, opacity: 0.9 });
  const blue = new THREE.MeshStandardMaterial({ color: '#2a6bff', emissive: '#1a5aff', emissiveIntensity: 0.15, roughness: 0.2, transparent: true, opacity: 0.9 });
  for (const [m, x] of [[red, 0.25], [blue, -0.25]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.2), m); l.position.set(x, 0.07, 0); bar.add(l); }
  c.lights = { red, blue }; c.mesh.userData.police = true;
  return c;
}
// lights on (flashing) or off
export function stepPolice(c, t, on) {
  const k = Math.sin(t * 15) > 0, k2 = Math.sin(t * 30) > 0;
  c.lights.red.emissiveIntensity = on ? (k ? (k2 ? 4 : 2.5) : 0.1) : 0.12;
  c.lights.blue.emissiveIntensity = on ? (!k ? (k2 ? 4 : 2.5) : 0.1) : 0.12;
}

// ---------- the helicopter ----------
export function makeHeli() {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: '#eef1f4', roughness: 0.35, metalness: 0.2 }), navy = new THREE.MeshStandardMaterial({ color: '#16264f', roughness: 0.4, metalness: 0.2 });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#1d2a38', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.85 }), dark = new THREE.MeshStandardMaterial({ color: '#202226', roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), white); body.scale.set(1.15, 1.05, 1.9); g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), navy); belly.scale.set(1.17, 1.07, 1.92); g.add(belly);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), glass); nose.rotation.x = Math.PI / 2 + 0.25; nose.scale.set(1.05, 1.1, 0.95); nose.position.set(0, 0.15, 1.05); g.add(nose);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 4.2, 10), white); boom.rotation.x = Math.PI / 2; boom.position.set(0, 0.25, -3.6); g.add(boom);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.7), navy); fin.position.set(0, 0.75, -5.5); fin.rotation.x = -0.35; g.add(fin);
  const tailR = new THREE.Group(); tailR.position.set(0.14, 0.8, -5.6); g.add(tailR); for (const a of [0, Math.PI / 2]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.0, 0.08), dark); b.rotation.x = a; tailR.add(b); }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.45, 10), dark); mast.position.y = 1.15; g.add(mast);
  const rotor = new THREE.Group(); rotor.position.y = 1.42; g.add(rotor); for (let k = 0; k < 2; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 9.5), dark); b.rotation.y = k * Math.PI / 2; rotor.add(b); }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(4.8, 32), new THREE.MeshBasicMaterial({ color: '#202226', transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide })); disc.rotation.x = -Math.PI / 2; disc.position.y = 1.43; g.add(disc);
  for (const s of [-1, 1]) { const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 8), dark); sk.rotation.x = Math.PI / 2; sk.position.set(s * 0.85, -1.35, 0); g.add(sk);
    for (const z of [-0.7, 0.7]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 6), dark); st.position.set(s * 0.75, -1.08, z); st.rotation.z = s * 0.3; g.add(st); } }
  // 'משטרה' on both sides
  const tt = textTex(512, 128, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#16264f'; x.font = 'bold 84px Rubik, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.fillText('משטרה', w / 2, h / 2); });
  const tm = new THREE.MeshBasicMaterial({ map: tt, transparent: true, depthWrite: false });
  for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), tm); p.rotation.y = s * Math.PI / 2; p.position.set(s * 1.17, 0.15, -0.3); g.add(p); }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: '#ff2a2a' })); beacon.position.set(0, -1.08, -0.6); g.add(beacon);
  // the searchlight: a soft cone down to the street and a bright spot on the ground
  const cone = new THREE.Mesh(new THREE.ConeGeometry(4.2, 1, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#fff4c8', transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  cone.geometry.translate(0, -0.5, 0); cone.visible = false;
  const spot = new THREE.Mesh(new THREE.CircleGeometry(4.4, 28), new THREE.MeshBasicMaterial({ color: '#fff2b0', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending })); spot.rotation.x = -Math.PI / 2; spot.visible = false;
  g.traverse(o => { if (o.isMesh && o !== cone && o !== disc) o.castShadow = true; });
  return { g, rotor, tailR, beacon, cone, spot, x: 0, z: 0, y: 55, yaw: 0, a: Math.random() * 6, t: 0 };
}
// circle over the town; with alert, come and hover over the target with the searchlight on (at night it shows)
export function stepHeli(h, dt, cx, cz, target, alert, night) {
  h.t += dt; h.rotor.rotation.y += dt * 28; h.tailR.rotation.x += dt * 40; h.beacon.visible = Math.sin(h.t * 6) > 0.6;
  let tx, tz, ty;
  if (alert && target) { h.a += dt * 0.35; tx = target.x + Math.cos(h.a) * 14; tz = target.z + Math.sin(h.a) * 14; ty = 30; }
  else { h.a += dt * 0.045; tx = cx + Math.cos(h.a) * 230; tz = cz + Math.sin(h.a) * 230; ty = 62; }
  const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz), sp = Math.min(d, (alert ? 26 : 18) * dt);
  if (d > 0.01) { h.x += dx / d * sp; h.z += dz / d * sp; const want = Math.atan2(dx, dz); let dy = want - h.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; h.yaw += dy * Math.min(1, dt * 1.5); }
  h.y += (ty - h.y) * Math.min(1, dt * 0.6);
  const lean = Math.min(0.22, d / 120); h.g.position.set(h.x, h.y + Math.sin(h.t * 1.3) * 0.3, h.z); h.g.rotation.set(lean, h.yaw, Math.sin(h.t * 0.7) * 0.05, 'YXZ');
  const on = alert && target && night; h.cone.visible = h.spot.visible = !!on;
  if (on) { h.cone.position.set(h.x, h.y - 1.2, h.z); const sx = target.x - h.x, sz = target.z - h.z, sy = -(h.y - 1.2); const len = Math.hypot(sx, sy, sz);
    h.cone.scale.set(1, len, 1); h.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(sx / len, sy / len, sz / len)); h.spot.position.set(target.x, 0.06, target.z); }
  return Math.hypot(h.x - (target ? target.x : cx), h.z - (target ? target.z : cz));
}
