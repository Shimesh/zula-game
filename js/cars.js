// Vehicles: drivable cars, Kaplinsky's white Skoda (AI chaser), street traffic.
import * as THREE from 'three';
import { buildCarModel, SPECS, seatPos } from './carmodels.js';
export { seatPos };
import { mat } from './chars.js';
import { signMesh } from './world.js';
import { makeBusModel, busLivery, addTaxiSign, BUS_L, BUS_W } from './buses.js';
import { circleHit, streetSpot, pointAt, nextEdge, deadEnd } from './city.js';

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
for (const k in CAR_TYPES) if (SPECS[k]) { CAR_TYPES[k].L = SPECS[k].L; CAR_TYPES[k].W = SPECS[k].W; CAR_TYPES[k].R = SPECS[k].R; }

export function makeCarMesh(type, colOverride) {
  const T = CAR_TYPES[type]; const m = buildCarModel(type, colOverride || T.col);
  return { g: m.g, wheels: m.wheels, T };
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
  const list = colliders.near ? colliders.near(x - T.L, z - T.L, x + T.L, z + T.L) : colliders;
  for (const s of [-1, -0.5, 0, 0.5, 1]) {   // five circles along the body: a thin trunk or post can't slip in between them
    const cx = x + fx * off * s, cz = z + fz * off * s;
    for (const b of list) { if (b.tag === 'bin') continue; const h = circleHit(b, cx, cz, b.tag === 'tree' || b.tag === 'pole' ? r * 0.92 : r); if (h) return h; } }   // bins don't stop a car; trees and posts do
  return null;
}
export function stepCar(car, dt, inp, colliders) {
  const T = car.T;
  const thr = inp.throttle || 0, st = inp.steer || 0, hb = inp.brake;
  // the wheel follows the input quicker at low speed and more gently at speed (no twitchy lane changes on a phone),
  // and it returns to the centre a bit faster than it turns away from it
  { const v0 = Math.abs(car.speed), back = Math.abs(st) < Math.abs(car.steer); car.steer += (st - car.steer) * Math.min(1, dt * (back ? 9 : 7.5 - Math.min(4, v0 * 0.18))); }
  if (thr > 0) car.speed += (car.speed < 0 ? T.acc * 2.2 : T.acc) * thr * dt;
  else if (thr < 0) car.speed += (car.speed > 0 ? T.acc * 2.4 : T.acc * 0.6) * thr * dt;
  else car.speed *= Math.pow(0.78, dt);   // coasting rolls on instead of stopping dead
  if (hb) car.speed *= Math.pow(Math.abs(car.speed) > 8 ? 0.35 : 0.05, dt);
  car.speed = Math.max(-9, Math.min(T.max * (inp.boost ? 1.25 : 1), car.speed));
  // steering: sharp at low speed (parking, U-turns), calmer at speed, and the handbrake swings the tail round
  const v = Math.abs(car.speed);
  const turn = car.steer * Math.min(1, v / 2.2) * T.grip * 1.2 / (1 + v * 0.05) * (hb && v > 8 ? 1.8 : 1);
  car.yaw += turn * dt * Math.sign(car.speed || 1);
  const nx = car.x + Math.sin(car.yaw) * car.speed * dt, nz = car.z + Math.cos(car.yaw) * car.speed * dt;
  const h = hitWorld(colliders, nx, nz, car.yaw, T);
  let crash = 0;
  if (h) {
    crash = Math.abs(car.speed);
    car.x = nx + h.nx * (h.pen + 0.02); car.z = nz + h.nz * (h.pen + 0.02);
    const vx = Math.sin(car.yaw), vz = Math.cos(car.yaw); const dot = vx * h.nx + vz * h.nz;
    car.speed *= h.soft ? 0.6 : dot < -0.6 ? -0.25 : 0.82;
    car.yaw += (dot < -0.6 ? 0 : (h.nx * vz - h.nz * vx) * 0.04);
  } else { car.x = nx; car.z = nz; }
  car.mesh.position.set(car.x, 0, car.z); car.mesh.rotation.y = car.yaw;
  car.mesh.rotation.z = -car.steer * Math.min(1, Math.abs(car.speed) / 20) * 0.05;
  const spin = car.speed * dt / (car.T.R || 0.3);
  for (const w of car.wheels) { w.g.children[0].rotation.x += spin; w.g.children[1].rotation.x += spin; if (w.front) w.g.rotation.y = car.steer * 0.5; }
  return crash;
}

// a bus is a long box: a car that runs into it is pushed back out along the shortest way
function pushOffBus(bus, c) {
  const fx = Math.sin(bus.yaw), fz = Math.cos(bus.yaw), dx = c.x - bus.x, dz = c.z - bus.z;
  const lz = dx * fx + dz * fz, lx = dx * fz - dz * fx, ex = BUS_W / 2 + 0.85, ez = BUS_L / 2 + 1.3;
  if (Math.abs(lx) >= ex || Math.abs(lz) >= ez) return;
  const px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
  if (px < pz) { const k = Math.sign(lx) * px; c.x += fz * k; c.z -= fx * k; } else { const k = Math.sign(lz) * pz; c.x += fx * k; c.z += fz * k; }
  c.speed *= 0.5; c.mesh.position.set(c.x, 0, c.z);
}
// cars pushing each other apart
export function separateCars(cars) {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j]; if (a.type === 'bus' || b.type === 'bus') { if (a.type !== 'bus' || b.type !== 'bus') pushOffBus(a.type === 'bus' ? a : b, a.type === 'bus' ? b : a); continue; } const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz, R = 2.6;
    if (d2 < R * R && d2 > 0.0001) { const d = Math.sqrt(d2), p = (R - d) / 2; a.x -= dx / d * p; a.z -= dz / d * p; b.x += dx / d * p; b.z += dz / d * p; a.speed *= 0.7; b.speed *= 0.7; a.mesh.position.set(a.x, 0, a.z); b.mesh.position.set(b.x, 0, b.z); }
  }
}

// ---------- traffic: cars driving along the real streets (road graph, right-hand lanes, one-way streets) ----------
const TYPES = ['uno', 'van', 'subaru', 'rover', 'uno', 'van'], COLS = ['#e8c13a', '#d9dde2', '#2a4d8f', '#8a8f96', '#c94b2b', '#f0f0f0', '#3d6b3d'];
export function placeTraffic(car, px, pz, minD, maxD) {
  const sp = streetSpot(px, pz, minD, maxD, true); if (!sp) return false; if (deadEnd(sp.e, sp.dir) && !sp.e.ow) sp.dir = -sp.dir;   // start driving away from a street's dead end
  Object.assign(car.ai, { e: sp.e, dir: sp.dir, s: sp.dir > 0 ? sp.s : sp.e.L - sp.s, turnT: 0, ghost: 0, blockT: 0 });
  const q = trafficPose(car.ai); car.x = q.x; car.z = q.z; car.yaw = q.yaw; car.speed = car.ai.v * 0.6; car.mesh.position.set(car.x, 0, car.z); car.mesh.rotation.y = car.yaw; return true;
}
export function placeOnEdge(car, e, dir, s) { Object.assign(car.ai, { e, dir, s: Math.max(0, Math.min(e.L, s)) }); const q = trafficPose(car.ai); car.x = q.x; car.z = q.z; car.yaw = q.yaw; car.speed = 0; car.mesh.position.set(car.x, 0, car.z); car.mesh.rotation.y = car.yaw; }
export function trafficPose(a) {
  const e = a.e, s = a.dir > 0 ? a.s : e.L - a.s; const p = pointAt(e, s); let fx = p.dx * a.dir, fz = p.dz * a.dir;
  const lane = e.ow ? 0 : e.road.w / 4; return { x: p.x - fz * lane, z: p.z + fx * lane, yaw: Math.atan2(fx, fz) };
}
export function makeTraffic(scene, n = 10, px = 0, pz = 0) {
  const list = [];
  for (let k = 0; k < n; k++) {
    const c = makeCar(TYPES[k % TYPES.length], 0, 0, 0, { col: COLS[k % COLS.length], drivable: true, ai: { kind: 'traffic', v: 8 + Math.random() * 5 } });
    if (!placeTraffic(c, px, pz, 20, 160)) continue; scene.add(c.mesh); list.push(c);
  }
  // public transport of 2000: Dan and Egged buses, special taxis and the yellow shared taxis
  const pub = ['dan', 'egged', 'dan', 'eggedOld', 'taxi', 'taxi', 'sherut', 'dan', 'taxi'].slice(0, Math.max(5, Math.round(n * 0.4)));
  for (const k of pub) { const c = makePublic(k); let ok = false; for (let t = 0; t < 8 && !ok; t++) ok = placeTraffic(c, px, pz, 25, 170) && (!c.ai.bus || c.ai.e.road.w >= 7); if (!ok) continue; scene.add(c.mesh); list.push(c); }
  return list;
}
export function makePublic(k) {
  if (k === 'taxi' || k === 'sherut') {
    const sh = k === 'sherut'; const c = makeCar(sh ? 'van' : 'rover', 0, 0, 0, { col: sh ? '#f2c230' : '#f1f1ec', drivable: true, ai: { kind: 'traffic', v: sh ? 10 + Math.random() * 3 : 11 + Math.random() * 4 } });
    c.T = { ...c.T, name: sh ? 'מונית שירות' : 'מונית' }; addTaxiSign(c.mesh, sh, ['4', '66', '51'][Math.floor(Math.random() * 3)]); c.pub = k; return c;
  }
  const m = makeBusModel(k); m.g.position.set(0, 0, 0);
  const T = { name: busLivery(k).name, col: '#fff', L: BUS_L, W: BUS_W, R: 0.5, H: 2.7, acc: 4, max: 16, grip: 1.2 };
  return { id: 'bus' + (NEXT++), type: 'bus', pub: k, mesh: m.g, wheels: m.wheels, T, x: 0, z: 0, yaw: 0, speed: 0, steer: 0, driver: null, ai: { kind: 'traffic', v: 7 + Math.random() * 2, bus: true }, eggs: 0, splats: [], drivable: false, hp: 100, siren: false };
}
export function stepTraffic(car, dt, blockers, player) {
  const a = car.ai; let v = a.v;
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  // cars keep their distance from the one in front of them going the same way, and never drive into anyone right ahead;
  // cross traffic in a junction only stops you when it is really in your way (so junctions don't lock up)
  if (a.ghost > 0) a.ghost -= dt;
  { const v0 = v; for (const b of blockers) { if (b === car) continue; const dx = b.x - car.x, dz = b.z - car.z; const ahead = dx * fx + dz * fz; if (ahead <= 0 || ahead > 18) continue;
      const side = Math.abs(dx * fz - dz * fx); const gap = ((b.T ? b.T.L : 1) + car.T.L) / 2 + 0.4; const by = b.yaw ?? 0; const same = Math.sin(by) * fx + Math.cos(by) * fz;
      if (side < 2.2 && (same > 0.4 || !b.T) && ahead < gap + 9) v = Math.min(v, Math.max(0, (ahead - gap) * 1.5));   // following
      else if (side < 1.9 && ahead < gap + 2.5 && !(a.ghost > 0)) v = Math.min(v, Math.max(0, (ahead - gap) * 1.2)); }   // crossing right in front: wait
    if (v < 0.3 && v0 > 1 && !(a.hold > 0)) { a.blockT = (a.blockT || 0) + dt; if (a.blockT > 12) { a.ghost = 3; a.blockT = 0; } } else a.blockT = 0; }
  // slow down before junctions and in curves
  if (a.e.L - a.s < 12) v = Math.min(v, 6);
  // a bus or a taxi with a rider: wait (hold), and pull up at a stop (stopAt: this street, this way, this far along)
  if (a.hold > 0) { a.hold -= dt; v = 0; }
  let hard = false; const S = a.stopAt; if (S && !S.skip && a.e === S.e && a.dir === S.dir) { const d = S.tp - a.s; if (d > -9) { hard = d < 25; if (d < 0.8 || S.reached) { v = 0; if (!S.reached && car.speed < 0.5) { S.reached = true; S.t = 0; } } else v = Math.min(v, 0.8 + d * 0.5); } }
  car.speed += (v - car.speed) * Math.min(1, dt * (hard && v < car.speed ? 4 : 2));
  a.s += car.speed * dt;
  // a street that ends (the edge of the map): slow down to turn round there, or (out of sight) the car is simply taken off the road
  if (deadEnd(a.e, a.dir) && a.e.L - a.s < 25 && !(a.pick)) v = Math.min(v, 3);
  if (a.turnT > 0) { a.turnT -= dt; v = Math.min(v, 3.5); }
  while (a.s > a.e.L) { const left = a.s - a.e.L; const nx = (a.pick && a.pick(a)) || nextEdge(a.e, a.dir, true);
    if (nx.uturn && !a.keep && player && Math.hypot(car.x - player.x, car.z - player.z) > 45) { placeTraffic(car, player.x, player.z, 90, 180); return; }
    if (nx.uturn || nx.e === a.e) a.turnT = 2.5; a.e = nx.e; a.dir = nx.dir; a.s = left; }
  const q = trafficPose(a);
  // ease into the new pose (lane changes at junctions, corners)
  const k = Math.min(1, dt * (a.turnT > 0 ? 1.6 : 7)); car.x += (q.x - car.x) * k; car.z += (q.z - car.z) * k;
  let dy = q.yaw - car.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; car.yaw += dy * Math.min(1, dt * (a.turnT > 0 ? 1.8 : 5));
  car.mesh.position.set(car.x, 0, car.z); car.mesh.rotation.y = car.yaw;
  const spin = car.speed * dt / (car.T.R || 0.3); for (const w of car.wheels) { w.g.children[0].rotation.x += spin; w.g.children[1].rotation.x += spin; }
  // far away from the player: respawn somewhere around him
  if (player && !a.keep && Math.hypot(car.x - player.x, car.z - player.z) > 220) placeTraffic(car, player.x, player.z, 90, 180);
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
