// Public transport of Petah Tikva around 2000: Dan buses (blue and white), Egged buses (the new green, and the old
// livery still on the road), "special" taxis with the yellow sign on the roof, and the yellow shared taxis (מונית שירות).
import * as THREE from 'three';

const LIVERY = {
  dan:      { name: 'אוטובוס דן', body: '#f4f5f2', band: '#1f4fa8', band2: '#6fa8e8', logo: 'דן', logoCol: '#1f4fa8', line: ['51', 'תל אביב'] },
  egged:    { name: 'אוטובוס אגד', body: '#f2f3ee', band: '#13804a', band2: '#13804a', low: '#13804a', logo: 'אגד', logoCol: '#13804a', line: ['66', 'בני ברק'] },
  eggedOld: { name: 'אוטובוס אגד', body: '#efe9d8', band: '#2c55a0', band2: '#c8321e', logo: 'אגד', logoCol: '#2c55a0', line: ['90', 'תחנה מרכזית'] },
};
export const BUS_L = 11.6, BUS_W = 2.5;
const texCache = {};
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// one side of the bus, drawn front-to-back from left to right (mirror for the other side)
function sideTex(k, mirror) {
  const key = k + (mirror ? 'm' : ''); if (texCache[key]) return texCache[key];
  const L = LIVERY[k];
  const t = canvasTex(1024, 232, (x, w, h) => {
    if (mirror) { x.translate(w, 0); x.scale(-1, 1); }
    x.fillStyle = L.body; x.fillRect(0, 0, w, h);
    if (L.low) { x.fillStyle = L.low; x.fillRect(0, h * 0.6, w, h * 0.4); }
    x.fillStyle = L.band; x.fillRect(0, h * 0.66, w, h * 0.09); x.fillStyle = L.band2; x.fillRect(0, h * 0.77, w, h * 0.04);
    // windows (the driver's at the front, then the passengers'), doors at the front and in the middle
    x.fillStyle = '#1d2630'; x.fillRect(w * 0.015, h * 0.1, w * 0.1, h * 0.46);
    for (let i = 0; i < 6; i++) x.fillRect(w * (0.2 + i * 0.135), h * 0.12, w * 0.125, h * 0.4);
    x.fillStyle = '#26303a'; x.fillRect(w * 0.125, h * 0.08, w * 0.065, h * 0.88); x.fillRect(w * 0.47, h * 0.08, w * 0.065, h * 0.88);
    x.strokeStyle = '#9aa3ab'; x.lineWidth = 3; x.strokeRect(w * 0.125, h * 0.08, w * 0.065, h * 0.88); x.strokeRect(w * 0.47, h * 0.08, w * 0.065, h * 0.88);
    x.fillStyle = '#2a2a2a'; for (const wx of [0.24, 0.8]) { x.beginPath(); x.arc(w * wx, h, h * 0.22, Math.PI, 0); x.fill(); }
    // the company name, written the right way round on both sides
    if (mirror) { x.setTransform(1, 0, 0, 1, 0, 0); }
    x.font = 'bold 74px Rubik, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl';
    const lx = mirror ? w * (1 - 0.66) : w * 0.66; x.fillStyle = L.body; x.fillRect(lx - 70, h * 0.58, 140, h * 0.2); x.fillStyle = L.logoCol; x.fillText(L.logo, lx, h * 0.69);
  });
  return (texCache[key] = t);
}
function endTex(k, front) {
  const key = k + (front ? 'F' : 'B'); if (texCache[key]) return texCache[key];
  const L = LIVERY[k];
  const t = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = L.low && !front ? L.low : L.body; x.fillRect(0, 0, w, h); if (L.low) { x.fillStyle = L.low; x.fillRect(0, h * 0.62, w, h * 0.38); }
    x.fillStyle = L.band; x.fillRect(0, h * 0.68, w, h * 0.06);
    if (front) {
      x.fillStyle = '#111'; x.fillRect(w * 0.06, h * 0.03, w * 0.88, h * 0.11);   // the orange destination sign
      x.fillStyle = '#ffa31a'; x.font = 'bold 26px Rubik, Arial'; x.textBaseline = 'middle'; x.textAlign = 'left'; x.fillText(L.line[0], w * 0.09, h * 0.088);
      x.textAlign = 'right'; x.direction = 'rtl'; x.fillText(L.line[1], w * 0.91, h * 0.088); x.direction = 'ltr';
      x.fillStyle = '#1d2630'; x.fillRect(w * 0.05, h * 0.16, w * 0.9, h * 0.42);   // the windscreen
      x.fillStyle = '#fff6c8'; for (const sx of [0.08, 0.78]) x.fillRect(w * sx, h * 0.8, w * 0.14, h * 0.07);
      x.fillStyle = '#ffd23f'; x.fillRect(w * 0.4, h * 0.86, w * 0.2, h * 0.06);
    } else {
      x.fillStyle = '#1d2630'; x.fillRect(w * 0.12, h * 0.12, w * 0.76, h * 0.3);
      x.fillStyle = '#b3121b'; for (const sx of [0.06, 0.82]) x.fillRect(w * sx, h * 0.76, w * 0.12, h * 0.12);
      x.fillStyle = L.logoCol; x.font = 'bold 40px Rubik, Arial'; x.textAlign = 'center'; x.direction = 'rtl'; x.fillText(L.logo, w / 2, h * 0.56);
    }
  });
  return (texCache[key] = t);
}
const tireG = new THREE.CylinderGeometry(0.5, 0.5, 0.32, 16).rotateZ(Math.PI / 2), rimG = new THREE.CylinderGeometry(0.3, 0.3, 0.34, 12).rotateZ(Math.PI / 2);
const tireM = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.9 }), rimM = new THREE.MeshStandardMaterial({ color: '#b9bdc2', metalness: 0.6, roughness: 0.35 });
const roofM = new THREE.MeshStandardMaterial({ color: '#e4e6e2', roughness: 0.7 });
export function busLivery(k) { return LIVERY[k]; }
export function makeBusModel(k) {
  const g = new THREE.Group(), H = 2.7, y0 = 0.42;
  const mats = [sideTex(k, true), sideTex(k, false), null, null, endTex(k, true), endTex(k, false)].map((t, i) => i === 2 ? roofM : i === 3 ? tireM : new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, metalness: 0.05 }));
  const body = new THREE.Mesh(new THREE.BoxGeometry(BUS_W, H, BUS_L), mats); body.position.y = y0 + H / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
  const ac = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.28, 2.6), roofM); ac.position.set(0, y0 + H + 0.14, -1.8); ac.castShadow = true; g.add(ac);   // the air-conditioning unit on the roof
  for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.18), tireM); m.position.set(sx * (BUS_W / 2 + 0.12), y0 + H - 0.6, BUS_L / 2 - 0.15); g.add(m); }   // mirrors
  const wheels = [];
  for (const sx of [-1, 1]) for (const wz of [BUS_L / 2 - 2.4, -BUS_L / 2 + 3.0]) {
    const w = new THREE.Group(); w.position.set(sx * (BUS_W / 2 - 0.2), 0.5, wz); g.add(w); const t = new THREE.Mesh(tireG, tireM); t.castShadow = true; w.add(t, new THREE.Mesh(rimG, rimM)); wheels.push({ g: w, front: wz > 0 });
  }
  return { g, wheels };
}
// a sign on the roof of a taxi
function roofSign(text, bg, fg) {
  const t = canvasTex(256, 80, (x, w, h) => { x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = 'bold 46px Rubik, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.fillText(text, w / 2, h / 2 + 2); });
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.25, roughness: 0.5 });
  return new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 0.3), [m, m, new THREE.MeshStandardMaterial({ color: bg }), m, m, m]);
}
export function addTaxiSign(mesh, shared, line) {
  const box = new THREE.Box3().setFromObject(mesh); const top = box.max.y - mesh.position.y;
  const s = roofSign(shared ? 'שירות' : 'מונית', '#ffd23f', '#111'); s.rotation.y = Math.PI / 2; s.position.set(0, top + 0.12, shared ? 0.6 : -0.2); mesh.add(s);
  if (shared) {   // the line number in the windscreen
    const t = canvasTex(128, 96, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#c00'; x.font = 'bold 72px Rubik, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(line || '4', w / 2, h / 2 + 4); });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.27), new THREE.MeshBasicMaterial({ map: t })); p.position.set(0.45, top - 0.55, box.max.z - mesh.position.z - 0.55); mesh.add(p);
  }
}
