// Vehicles: drivable cars, Kaplinsky's white Skoda (AI chaser), street traffic.
import * as THREE from 'three';
import { mat } from './chars.js';
import { ROADS_H, ROADS_V, EXT, signMesh } from './world.js';

const wheelG = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14).rotateZ(Math.PI / 2);
const tireM = mat('#151515'), rimM = mat('#c9c9c9', { metalness: 0.7, roughness: 0.3 }), glassM = mat('#223040', { metalness: 0.4, roughness: 0.15 });
const lightM = new THREE.MeshStandardMaterial({ color: '#fff7dd', emissive: '#fff2c0', emissiveIntensity: 0.4 });
const tailM = new THREE.MeshStandardMaterial({ color: '#a00', emissive: '#ff2020', emissiveIntensity: 0.4 });

export const CAR_TYPES = {
  subaru: { name: 'סובארו', col: '#b3121b', L: 4.3, W: 1.75, H: 0.75, cab: [2.1, 0.62, -0.1], acc: 13, max: 30, grip: 2.4 },
  rover:  { name: 'רובר', col: '#1f5a3a', L: 4.4, W: 1.75, H: 0.78, cab: [2.2, 0.6, -0.15], acc: 11, max: 27, grip: 2.2 },
  jeep:   { name: 'הג\'יפ של רונן', col: '#f2f2ee', L: 4.1, W: 1.85, H: 1.0, cab: [2.0, 0.85, -0.35], acc: 10, max: 24, grip: 2.0, jeep: true },
  skoda:  { name: 'סקודה לבנה', col: '#f4f4f2', L: 4.4, W: 1.72, H: 0.75, cab: [2.2, 0.62, -0.1], acc: 14, max: 31, grip: 2.4 },
  uno:    { name: 'פיאט אונו', col: '#e8c13a', L: 3.7, W: 1.6, H: 0.78, cab: [2.0, 0.66, -0.3], acc: 9, max: 24, grip: 2.2 },
  van:    { name: 'טרנזיט', col: '#d9dde2', L: 4.8, W: 1.9, H: 1.6, cab: [1.4, 0.4, 1.3], acc: 8, max: 22, grip: 1.8 },
};

export function makeCarMesh(type, colOverride) {
  const T = CAR_TYPES[type]; const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(T.W, T.H, T.L), mat(colOverride || T.col, { roughness: 0.35, metalness: 0.35 }));
  body.position.y = 0.42 + T.H / 2; body.castShadow = true; body.receiveShadow = true; g.add(body);
  const [cl, ch, cz] = T.cab;
  const cab = new THREE.Mesh(new THREE.BoxGeometry(T.W * 0.92, ch, cl), glassM); cab.position.set(0, 0.42 + T.H + ch / 2, cz); cab.castShadow = true; g.add(cab);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(T.W * 0.94, 0.07, cl * 0.96), mat(colOverride || T.col, { roughness: 0.35, metalness: 0.35 })); roof.position.set(0, 0.42 + T.H + ch, cz); g.add(roof);
  if (T.jeep) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.25, 14), tireM); sp.rotation.x = Math.PI / 2; sp.position.set(0, 0.95, -T.L / 2 - 0.12); g.add(sp); const bar = new THREE.Mesh(new THREE.BoxGeometry(T.W, 0.08, 0.08), mat('#333')); bar.position.set(0, 0.42 + T.H + ch + 0.1, cz); g.add(bar); }
  const wheels = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(sx * (T.W / 2 - 0.05), 0.36, sz * (T.L / 2 - 0.8)); g.add(w);
    const t = new THREE.Mesh(wheelG, tireM); t.castShadow = true; w.add(t); const r = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.27, 10).rotateZ(Math.PI / 2), rimM); w.add(r);
    wheels.push({ g: w, front: sz > 0 });
  }
  for (const sx of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.05), lightM); hl.position.set(sx * (T.W / 2 - 0.3), 0.42 + T.H * 0.62, T.L / 2 + 0.01); g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.05), tailM); tl.position.set(sx * (T.W / 2 - 0.3), 0.42 + T.H * 0.62, -T.L / 2 - 0.01); g.add(tl);
  }
  const plate = signMesh('12-345-67', 0.13, { bg: '#ffd200', fg: '#111', fs: 40, pad: 8 }); plate.position.set(0, 0.55, -T.L / 2 - 0.03); plate.rotation.y = Math.PI; g.add(plate);
  return { g, wheels, T };
}

let NEXT = 1;
export function makeCar(type, x, z, yaw, o = {}) {
  const m = makeCarMesh(type, o.col);
  const car = { id: o.id || ('car' + NEXT++), type, mesh: m.g, wheels: m.wheels, T: m.T, x, z, yaw, speed: 0, steer: 0, driver: null, ai: o.ai || null, eggs: 0, splats: [], drivable: o.drivable !== false, hp: 100, siren: false };
  m.g.position.set(x, 0, z); m.g.rotation.y = yaw;
  return car;
}

// car-vs-world collision with two circles along the car
function hitWorld(colliders, x, z, yaw, T) {
  const r = T.W * 0.55, off = T.L / 2 - r * 0.8; const fx = Math.sin(yaw), fz = Math.cos(yaw);
  for (const s of [-1, 0, 1]) {
    const cx = x + fx * off * s, cz = z + fz * off * s;
    for (const b of colliders) {
      if (cx + r < b.x0 || cx - r > b.x1 || cz + r < b.z0 || cz - r > b.z1) continue;
      const nx = Math.max(b.x0, Math.min(cx, b.x1)), nz = Math.max(b.z0, Math.min(cz, b.z1));
      const dx = cx - nx, dz = cz - nz; const d2 = dx * dx + dz * dz;
      if (d2 < r * r) { const d = Math.sqrt(d2) || 0.001; return { nx: dx / d, nz: dz / d, pen: r - d }; }
    }
  }
  return null;
}

export function stepCar(car, dt, inp, colliders) {
  const T = car.T;
  const thr = inp.throttle || 0, st = inp.steer || 0, hb = inp.brake;
  car.steer += (st - car.steer) * Math.min(1, dt * 8);
  if (thr > 0) car.speed += (car.speed < 0 ? T.acc * 2.2 : T.acc) * thr * dt;
  else if (thr < 0) car.speed += (car.speed > 0 ? T.acc * 2.4 : T.acc * 0.6) * thr * dt;
  else car.speed *= Math.pow(0.55, dt);
  if (hb) car.speed *= Math.pow(0.05, dt);
  car.speed = Math.max(-9, Math.min(T.max * (inp.boost ? 1.25 : 1), car.speed));
  const turn = car.steer * Math.min(1, Math.abs(car.speed) / 4) * T.grip / (1 + Math.abs(car.speed) * 0.035);
  car.yaw += turn * dt * Math.sign(car.speed || 1);
  const nx = car.x + Math.sin(car.yaw) * car.speed * dt, nz = car.z + Math.cos(car.yaw) * car.speed * dt;
  const h = hitWorld(colliders, nx, nz, car.yaw, T);
  let crash = 0;
  if (h) {
    crash = Math.abs(car.speed);
    car.x = nx + h.nx * (h.pen + 0.02); car.z = nz + h.nz * (h.pen + 0.02);
    const vx = Math.sin(car.yaw), vz = Math.cos(car.yaw); const dot = vx * h.nx + vz * h.nz;
    car.speed *= dot < -0.6 ? -0.25 : 0.7;
    car.yaw += (dot < -0.6 ? 0 : (h.nx * vz - h.nz * vx) * 0.04);
  } else { car.x = nx; car.z = nz; }
  car.mesh.position.set(car.x, 0, car.z); car.mesh.rotation.y = car.yaw;
  car.mesh.rotation.z = -car.steer * Math.min(1, Math.abs(car.speed) / 20) * 0.05;
  const spin = car.speed * dt / 0.36;
  for (const w of car.wheels) { w.g.children[0].rotation.x += spin; w.g.children[1].rotation.x += spin; if (w.front) w.g.rotation.y = car.steer * 0.5; }
  return crash;
}

// cars pushing each other apart
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j]; const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz, R = 2.6;
    if (d2 < R * R && d2 > 0.0001) { const d = Math.sqrt(d2), p = (R - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; a.speed *= 0.7; b.speed *= 0.7; a.mesh.position.set(a.x, 0, a.z); b.mesh.position.set(b.x, 0, b.z); }
  }
}

// ---------- traffic: cars driving along the lanes ----------
export function makeTraffic(scene, n = 10) {
  const list = []; const types = ['uno', 'van', 'subaru', 'rover', 'uno', 'van'];
  const cols = ['#e8c13a', '#d9dde2', '#2a4d8f', '#8a8f96', '#c94b2b', '#f0f0f0', '#3d6b3d'];
  for (let k = 0; k < n; k++) {
    const horiz = k % 2 === 0; const road = horiz ? ROADS_H[k % ROADS_H.length] : ROADS_V[k % ROADS_V.length];
    const dir = (k >> 1) % 2 ? 1 : -1; const lane = (road.w / 4) * dir; const t = -EXT + Math.random() * EXT * 2;
    const x = horiz ? t : road.x - lane, z = horiz ? road.z + lane : t, yaw = horiz ? (dir > 0 ? Math.PI / 2 : -Math.PI / 2) : (dir > 0 ? Math.PI : 0);
    const c = makeCar(types[k % types.length], x, z, yaw, { col: cols[k % cols.length], drivable: true, ai: { kind: 'traffic', horiz, road, dir, lane, v: 9 + Math.random() * 5 } });
    scene.add(c.mesh); list.push(c);
  }
  return list;
}
export function stepTraffic(car, dt, blockers) {
  const a = car.ai; let v = a.v;
  // brake for anything ahead in our lane (player, other cars)
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  for (const b of blockers) { if (b === car) continue; const dx = b.x - car.x, dz = b.z - car.z; const ahead = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (ahead > 0 && ahead < 11 && side < 2.2) v = Math.min(v, Math.max(0, (ahead - 4.5) * 1.6)); }
  car.speed += (v - car.speed) * Math.min(1, dt * 2);
  if (a.horiz) { car.x += a.dir * car.speed * dt; car.z = a.road.z + a.lane; if (car.x > EXT) car.x = -EXT; if (car.x < -EXT) car.x = EXT; }
  else { car.z -= a.dir * car.speed * dt; car.x = a.road.x - a.lane; if (car.z > EXT) car.z = -EXT; if (car.z < -EXT) car.z = EXT; }
  car.mesh.position.set(car.x, 0, car.z); car.mesh.rotation.y = car.yaw;
  const spin = car.speed * dt / 0.36; for (const w of car.wheels) { w.g.children[0].rotation.x += spin; w.g.children[1].rotation.x += spin; }
}

// ---------- Kaplinsky: pursuit AI ----------
export function stepChaser(car, dt, target, colliders) {
  const dx = target.x - car.x, dz = target.z - car.z; const dist = Math.hypot(dx, dz);
  const want = Math.atan2(dx, dz); let dy = want - car.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
  car.ai.stuck = (car.ai.stuck || 0);
  let thr = dist > 7 ? 1 : dist > 3.5 ? 0.3 : -0.6, steer = Math.max(-1, Math.min(1, dy * 2.2));
  if (car.ai.rev > 0) { car.ai.rev -= dt; thr = -1; steer = -steer; }
  const crash = stepCar(car, dt, { throttle: thr, steer }, colliders);
  if (Math.abs(car.speed) < 1.2 && thr > 0.5) { car.ai.stuck += dt; if (car.ai.stuck > 1.2) { car.ai.rev = 1.1; car.ai.stuck = 0; } } else car.ai.stuck = 0;
  return { dist, crash };
}
