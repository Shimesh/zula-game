// The real Petah Tikva (Merkaz HaSheket and around), built from OpenStreetMap data (js/citydata.js).
// Road graph + queries (traffic, pedestrians, routes) and the 3D city itself (roads, sidewalks, curbs,
// crossings, street signs, extruded buildings with balconies / solar heaters / AC units, shops, trees, parks, lamps).
import * as THREE from 'three';
import CD from './citydata.js';
import { surface, surfaceMat, worldUV } from './textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const B = { x0: CD.bounds[0], z0: CD.bounds[1], x1: CD.bounds[2], z1: CD.bounds[3] };
export const ANCHORS = CD.anchors;
const pairs = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
let seed = 987654; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------------- road network ----------------
export const ROADS = CD.roads.map(r => ({ ...r, P: pairs(r.p) }));
export const NODES = pairs(CD.nodes);
export const BLDS = CD.blds.map(([lv, kind, flat]) => pairs(flat));
export const BLDK = CD.blds.map(([lv, kind]) => ({ lv, kind }));
function cumLen(P) { const c = [0]; for (let i = 1; i < P.length; i++) c.push(c[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return c; }
export const EDGES = CD.edges.map(([a, b, r, L, ow, p], i) => { const P = pairs(p); const C = cumLen(P); return { i, a, b, road: ROADS[r], ow, P, C, L: C[C.length - 1] }; });
export const NODE_EDGES = NODES.map(() => []);
for (const e of EDGES) { NODE_EDGES[e.a].push(e); if (e.b !== e.a) NODE_EDGES[e.b].push(e); }
const nodeW = NODES.map((_, n) => Math.max(0, ...NODE_EDGES[n].map(e => e.road.w)));
const nodeDeg = NODES.map((_, n) => NODE_EDGES[n].length);
// clear zone around a junction (where curbs, lines and trees stop)
const clearAt = n => nodeDeg[n] >= 3 ? nodeW[n] / 2 + 3.4 : nodeDeg[n] === 2 ? 0 : 1;

export function pointAt(e, s) {
  const C = e.C, P = e.P; s = Math.max(0, Math.min(e.L, s));
  let i = 1; while (i < C.length - 1 && C[i] < s) i++;
  const a = P[i - 1], b = P[i], L = (C[i] - C[i - 1]) || 1e-6, t = (s - C[i - 1]) / L;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / L, dz: (b[1] - a[1]) / L };
}

// spatial grid of drivable road segments
const CELL = 24, segGrid = new Map();
const gk = (cx, cz) => cx * 73856093 ^ cz * 19349663;
ROADS.forEach((r, ri) => { for (let i = 0; i < r.P.length - 1; i++) {
  const [ax, az] = r.P[i], [bx, bz] = r.P[i + 1], pad = r.w / 2 + 4;
  for (let cx = Math.floor((Math.min(ax, bx) - pad) / CELL); cx <= Math.floor((Math.max(ax, bx) + pad) / CELL); cx++)
    for (let cz = Math.floor((Math.min(az, bz) - pad) / CELL); cz <= Math.floor((Math.max(az, bz) + pad) / CELL); cz++) {
      const k = gk(cx, cz); if (!segGrid.has(k)) segGrid.set(k, []); segGrid.get(k).push([ri, i]);
    }
} });
// nearest road to a point: distance, width, name, direction, closest point
export function roadAt(x, z, svc = true) {
  const L = segGrid.get(gk(Math.floor(x / CELL), Math.floor(z / CELL))); let best = null;
  if (!L) return null;
  for (const [ri, i] of L) {
    const r = ROADS[ri]; if (!svc && r.svc) continue; const [ax, az] = r.P[i], [bx, bz] = r.P[i + 1];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-6; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (!best || d - r.w / 2 < best.d - best.w / 2) { const l = Math.sqrt(L2); best = { d, w: r.w, n: r.n, c: r.c, px, pz, dx: dx / l, dz: dz / l, road: r }; }
  }
  return best;
}
export const onRoad = (x, z) => { const r = roadAt(x, z); return !!r && r.d < r.w / 2; };
export function streetName(x, z) { const r = roadAt(x, z, false); return r && r.d < r.w / 2 + 6 ? r.n : ''; }

// nearest graph point (for spawning things on a road)
export function nearestEdge(x, z) {
  let best = null;
  for (const e of EDGES) {
    if (e.road.svc) continue;
    for (let i = 0; i < e.P.length - 1; i++) {
      const [ax, az] = e.P[i], [bx, bz] = e.P[i + 1]; const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-6;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (!best || d < best.d) best = { d, e, s: e.C[i] + Math.sqrt(L2) * t };
    }
  }
  return best;
}
// shortest path between two points along the streets (Dijkstra on the junction graph) -> list of [x,z]
export function route(x0, z0, x1, z1) {
  const A = nearestEdge(x0, z0), Z = nearestEdge(x1, z1); if (!A || !Z) return [[x0, z0], [x1, z1]];
  const N = NODES.length, dist = new Float64Array(N).fill(Infinity), prev = new Array(N).fill(null), done = new Uint8Array(N);
  dist[A.e.a] = A.s; dist[A.e.b] = A.e.L - A.s;
  for (;;) {
    let u = -1, du = Infinity; for (let i = 0; i < N; i++) if (!done[i] && dist[i] < du) { du = dist[i]; u = i; }
    if (u < 0) break; done[u] = 1;
    for (const e of NODE_EDGES[u]) { const v = e.a === u ? e.b : e.a; const nd = du + e.L; if (nd < dist[v]) { dist[v] = nd; prev[v] = { u, e }; } }
  }
  const endA = dist[Z.e.a] + Z.s, endB = dist[Z.e.b] + Z.e.L - Z.s; let n = endA < endB ? Z.e.a : Z.e.b;
  const chain = []; while (prev[n]) { chain.unshift(prev[n]); n = prev[n].u; }
  const out = [[x0, z0]];
  const startN = n; const sp = pointAt(A.e, A.s); out.push([sp.x, sp.z]);
  const P0 = startN === A.e.a ? A.e.P.slice(0).reverse() : A.e.P; // walk from A.s to the start node
  if (startN === A.e.a) { for (let i = A.e.P.length - 1; i >= 0; i--) if (A.e.C[i] < A.s) out.push(A.e.P[i]); }
  else { for (let i = 0; i < A.e.P.length; i++) if (A.e.C[i] > A.s) out.push(A.e.P[i]); }
  for (const { u, e } of chain) { const pts = e.a === u ? e.P : e.P.slice().reverse(); out.push(...pts.slice(1)); }
  const endN = endA < endB ? Z.e.a : Z.e.b;
  if (endN === Z.e.a) { for (let i = 0; i < Z.e.P.length; i++) if (Z.e.C[i] < Z.s) out.push(Z.e.P[i]); }
  else { for (let i = Z.e.P.length - 1; i >= 0; i--) if (Z.e.C[i] > Z.s) out.push(Z.e.P[i]); }
  const ep = pointAt(Z.e, Z.s); out.push([ep.x, ep.z], [x1, z1]);
  // drop near-duplicates
  return out.filter((p, i) => i === 0 || Math.hypot(p[0] - out[i - 1][0], p[1] - out[i - 1][1]) > 0.8);
}
// pick the next edge at a junction (no U-turns unless it is a dead end, respect one-way streets)
export const deadEnd = (e, dir) => nodeDeg[dir > 0 ? e.b : e.a] < 2;
export function nextEdge(e, dir, forCar = true) {
  const n = dir > 0 ? e.b : e.a; const opts = [];
  for (const f of NODE_EDGES[n]) {
    if (f === e && NODE_EDGES[n].length > 1) continue;
    const fdir = f.a === n ? 1 : -1;
    if (forCar && ((f.ow === 1 && fdir < 0) || (f.ow === -1 && fdir > 0))) continue;
    if (forCar && f.road.svc) continue;
    opts.push({ e: f, dir: fdir, dead: nodeDeg[fdir > 0 ? f.b : f.a] < 2 });
  }
  // cars don't turn into streets that end (the edge of the map): only when there is no other way
  if (forCar && opts.some(o => !o.dead)) { const live = opts.filter(o => !o.dead); return live[Math.floor(Math.random() * live.length)]; }
  if (!opts.length) return { e, dir: -dir, uturn: true };
  return opts[Math.floor(Math.random() * opts.length)];
}
// like nextEdge, but weighted: pref(edge, dir) says how much this way is wanted (buses keep to the main streets)
export function nextEdgePref(e, dir, pref) {
  const n = dir > 0 ? e.b : e.a; const opts = [];
  for (const f of NODE_EDGES[n]) {
    if (f === e && NODE_EDGES[n].length > 1) continue; const fdir = f.a === n ? 1 : -1;
    if ((f.ow === 1 && fdir < 0) || (f.ow === -1 && fdir > 0) || f.road.svc) continue;
    opts.push({ e: f, dir: fdir, w: Math.max(0.01, pref(f, fdir)) * (nodeDeg[fdir > 0 ? f.b : f.a] < 2 ? 0.001 : 1) });
  }
  if (!opts.length) return { e, dir: -dir, uturn: true };
  let r = Math.random() * opts.reduce((a, o) => a + o.w, 0); for (const o of opts) if ((r -= o.w) <= 0) return o; return opts[0];
}
// the way for a car from where it is (edge e0, going dir0, s0 along it) to the spot Z = { e, s } on a street:
// the edges to take at each junction, and how far along the last one to stop (one-way streets kept if possible)
export function edgePath(e0, dir0, s0, Z) {
  const tz = { a: Z.s, b: Z.e.L - Z.s };
  if (e0 === Z.e) { const t = dir0 > 0 ? tz.a : tz.b; if (t > s0 + 6) return { steps: [], last: { e: Z.e, dir: dir0 }, tp: t }; }
  for (const strict of [true, false]) {
    const N = NODES.length, dist = new Float64Array(N).fill(Infinity), prev = new Array(N).fill(null), done = new Uint8Array(N);
    const n0 = dir0 > 0 ? e0.b : e0.a; dist[n0] = 0;
    for (;;) {
      let u = -1, du = Infinity; for (let i = 0; i < N; i++) if (!done[i] && dist[i] < du) { du = dist[i]; u = i; }
      if (u < 0) break; done[u] = 1;
      for (const f of NODE_EDGES[u]) {
        if (f.road.svc) continue; const fdir = f.a === u ? 1 : -1; if (strict && ((f.ow === 1 && fdir < 0) || (f.ow === -1 && fdir > 0))) continue;
        const v = fdir > 0 ? f.b : f.a, nd = du + f.L; if (nd < dist[v]) { dist[v] = nd; prev[v] = { u, f, fdir }; }
      }
    }
    const okA = !(strict && Z.e.ow === -1), okB = !(strict && Z.e.ow === 1);
    const cA = okA ? dist[Z.e.a] + tz.a : Infinity, cB = okB ? dist[Z.e.b] + tz.b : Infinity;
    if (!isFinite(Math.min(cA, cB))) continue;
    const fromA = cA <= cB; let n = fromA ? Z.e.a : Z.e.b; const steps = [];
    while (prev[n] && n !== n0) { steps.unshift({ e: prev[n].f, dir: prev[n].fdir }); n = prev[n].u; }
    return { steps, last: { e: Z.e, dir: fromA ? 1 : -1 }, tp: fromA ? tz.a : tz.b };
  }
  return null;
}
// random spot along a street near (px,pz): for traffic and pedestrians
export function streetSpot(px, pz, minD, maxD, forCar) {
  for (let k = 0; k < 40; k++) {
    const e = EDGES[Math.floor(Math.random() * EDGES.length)]; if (e.road.svc) continue;
    const s = Math.random() * e.L; const p = pointAt(e, s); const d = Math.hypot(p.x - px, p.z - pz);
    if (d < minD || d > maxD) continue;
    let dir = Math.random() < 0.5 ? 1 : -1; if (forCar && e.ow) dir = e.ow;
    return { e, s, dir, p };
  }
  return null;
}

// ---------------- collision helpers (boxes and building polygons) ----------------
export function circleHit(b, x, z, r) {
  if (x + r < b.x0 || x - r > b.x1 || z + r < b.z0 || z - r > b.z1) return null;
  if (!b.poly) {
    const nx = Math.max(b.x0, Math.min(x, b.x1)), nz = Math.max(b.z0, Math.min(z, b.z1)); let dx = x - nx, dz = z - nz; const d2 = dx * dx + dz * dz;
    if (d2 > r * r) return null;
    if (d2 < 1e-8) { const o = [[b.x0 - r - x, 0], [b.x1 + r - x, 0], [0, b.z0 - r - z], [0, b.z1 + r - z]].sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]))[0]; const l = Math.hypot(o[0], o[1]) || 1; return { nx: o[0] / l, nz: o[1] / l, pen: l }; }
    const d = Math.sqrt(d2); return { nx: dx / d, nz: dz / d, pen: r - d };
  }
  const P = b.poly, n = P.length / 2; let inside = false, bd = Infinity, bx = 0, bz = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = P[i * 2], zi = P[i * 2 + 1], xj = P[j * 2], zj = P[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
    const dx = xi - xj, dz = zi - zj, L2 = dx * dx + dz * dz || 1e-9; const t = Math.max(0, Math.min(1, ((x - xj) * dx + (z - zj) * dz) / L2));
    const px = xj + dx * t, pz = zj + dz * t, d = (x - px) ** 2 + (z - pz) ** 2; if (d < bd) { bd = d; bx = px; bz = pz; }
  }
  const d = Math.sqrt(bd);
  if (inside) { const l = d || 1e-6; return { nx: (bx - x) / l, nz: (bz - z) / l, pen: d + r }; }
  if (d >= r) return null;
  return { nx: (x - bx) / (d || 1e-6), nz: (z - bz) / (d || 1e-6), pen: r - d };
}
export function pointIn(b, x, z) {
  if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return false; if (!b.poly) return true;
  const P = b.poly, n = P.length / 2; let ins = false;
  for (let i = 0, j = n - 1; i < n; j = i++) { const xi = P[i * 2], zi = P[i * 2 + 1], xj = P[j * 2], zj = P[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins; }
  return ins;
}
export function rayHit(b, ox, oz, dx, dz, maxT) {
  if (!b.poly) {
    let t0 = 0, t1 = maxT;
    for (const [o, d, lo, hi] of [[ox, dx, b.x0, b.x1], [oz, dz, b.z0, b.z1]]) {
      if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) return Infinity; continue; }
      let a = (lo - o) / d, c = (hi - o) / d; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return Infinity;
    }
    return t0;
  }
  const P = b.poly, n = P.length / 2; let best = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = P[j * 2], az = P[j * 2 + 1], ex = P[i * 2] - ax, ez = P[i * 2 + 1] - az; const den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - ox) * ez - (az - oz) * ex) / den, u = ((ax - ox) * dz - (az - oz) * dx) / den;
    if (t > 0 && u >= 0 && u <= 1 && t < best) best = t;
  }
  return best;
}
// nearest-edge outward normal of a polygon at a point (egg splats)
export function polyNormal(b, x, z) {
  if (!b.poly) { const dx0 = x - b.x0, dx1 = b.x1 - x, dz0 = z - b.z0, dz1 = b.z1 - z; const m = Math.min(dx0, dx1, dz0, dz1); return [m === dx0 ? -1 : m === dx1 ? 1 : 0, m === dz0 ? -1 : m === dz1 ? 1 : 0]; }
  const h = circleHit(b, x, z, 0.01); return h ? [-h.nx, -h.nz] : [0, 0];
}

// ---------------- geometry helpers ----------------
function ribbon(P, w, y, o = {}) {   // polyline -> flat strip (mitred), uv: u across, v along (metres)
  const n = P.length; if (n < 2) return null; const pos = [], uv = [], idx = []; let s = 0;
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[Math.min(n - 1, i + 1)];
    let d1x = b[0] - a[0], d1z = b[1] - a[1], d2x = c[0] - b[0], d2z = c[1] - b[1];
    const l1 = Math.hypot(d1x, d1z) || 1, l2 = Math.hypot(d2x, d2z) || 1; d1x /= l1; d1z /= l1; d2x /= l2; d2z /= l2;
    if (i === 0) { d1x = d2x; d1z = d2z; } if (i === n - 1) { d2x = d1x; d2z = d1z; }
    let tx = d1x + d2x, tz = d1z + d2z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz, nz = tx; const m = Math.min(2.5, 1 / Math.max(0.3, nx * -d1z + nz * d1x));
    if (i > 0) s += Math.hypot(b[0] - a[0], b[1] - a[1]);
    const off = o.off || 0, hw = w / 2;
    pos.push(b[0] + nx * (off - hw) * m, y, b[1] + nz * (off - hw) * m, b[0] + nx * (off + hw) * m, y, b[1] + nz * (off + hw) * m);
    uv.push(0, s, 1, s);
    if (i > 0) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  // make faces point up
  g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i + 1]; I[i + 1] = I[i + 2]; I[i + 2] = t; } g.computeVertexNormals(); }
  return g;
}
// vertical street-facing face of a curb along a polyline at a lateral offset
function curbFace(P, off, side) {
  const pos = [], uv = [], idx = []; let s = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[Math.min(P.length - 1, i + 1)]; let tx = c[0] - a[0], tz = c[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    const nx = -tz, nz = tx; if (i > 0) s += Math.hypot(b[0] - a[0], b[1] - a[1]);
    pos.push(b[0] + nx * off, 0, b[1] + nz * off, b[0] + nx * off, 0.15, b[1] + nz * off); uv.push(s / 2, 0, s / 2, 1);
    if (i > 0) { const k = i * 2; if (side > 0) idx.push(k - 2, k - 1, k, k - 1, k + 1, k); else idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function disk(x, z, r, y, seg = 20) { const g = new THREE.CircleGeometry(r, seg); g.rotateX(-Math.PI / 2); g.translate(x, y, z); return g; }
function subPath(e, s0, s1) { if (s1 - s0 < 0.5) return null; const pts = [pointAt(e, s0)]; for (let i = 1; i < e.P.length - 1; i++) if (e.C[i] > s0 && e.C[i] < s1) pts.push({ x: e.P[i][0], z: e.P[i][1] }); pts.push(pointAt(e, s1)); return pts.map(p => [p.x, p.z]); }
function canvasTex(w, h, draw, repeat) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
// chunked merging so the camera frustum (and the haze) can skip whole districts
const CH = 128; const chunkKey = (x, z) => Math.floor(x / CH) + ',' + Math.floor(z / CH);
function chunked() { const m = new Map(); return { add(x, z, g) { const k = chunkKey(x, z); if (!m.has(k)) m.set(k, []); m.get(k).push(g); }, each(f) { for (const [k, list] of m) f(k, list); } }; }
function areaOf(P) { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
// do two polygons overlap at all (a vertex inside the other, or two edges crossing)? Two crossing rectangles have no vertex
// inside each other, so the edges have to be checked too
export function polysOverlap(A, Bp) {
  if (A.some(p => inPoly(Bp, p[0], p[1])) || Bp.some(p => inPoly(A, p[0], p[1]))) return true;
  const cr = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
  for (let i = 0; i < A.length; i++) for (let j = 0; j < Bp.length; j++) if (cr(A[i], A[(i + 1) % A.length], Bp[j], Bp[(j + 1) % Bp.length])) return true;
  return false;
}
export function inPoly(P, x, z) { let ins = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins; } return ins; }

// era-appropriate shop signs (the real 2020s shop names would be wrong for 2000)
const SHOP = {
  convenience: ['מכולת', 'מינימרקט', 'צרכנייה'], greengrocer: ['ירקות ופירות', 'הירקן'], bakery: ['מאפייה', 'לחם ומאפה'], deli: ['מעדנייה', 'נקניקים'],
  clothes: ['בגדים', 'אופנה', 'בוטיק', 'ג׳ינס'], shoes: ['נעליים', 'הסנדלר'], hairdresser: ['מספרה', 'סלון יופי'], beauty: ['קוסמטיקה'], butcher: ['אטליז'],
  kiosk: ['קיוסק', 'פיצוצייה'], supermarket: ['סופרמרקט', 'שופרסל'], lottery: ['לוטו'], books: ['ספרים', 'סטימצקי'], florist: ['פרחים'],
  electronics: ['חשמל', 'וידאו'], mobile_phone: ['פלאפון', 'סלולר'], jewelry: ['תכשיטים', 'שעונים'], optician: ['אופטיקה'], houseware: ['כלי בית'],
  variety_store: ['הכל בשקל', 'כלבו'], tailor: ['תופרת', 'תיקוני בגדים'], doityourself: ['כלי עבודה', 'צבעים'], toys: ['צעצועים'], alcohol: ['משקאות'],
  furniture: ['רהיטים'], computer: ['מחשבים', 'משחקי מחשב'], pharmacy: ['בית מרקחת'], fast_food: ['פלאפל', 'שווארמה', 'פיצה', 'פלאפל אחים'],
  restaurant: ['מסעדה', 'חומוס', 'סטייקיה'], cafe: ['קפה', 'בית קפה'], bank: ['בנק הפועלים', 'בנק לאומי', 'בנק דיסקונט'], bar: ['פאב'], pub: ['פאב'],
  post_office: ['דואר ישראל'], clinic: ['קופת חולים'], ice_cream: ['גלידה'],
};
const SIGN_COL = [['#c1121f', '#fff'], ['#1f4f9f', '#fff'], ['#ffd23f', '#1b1b1b'], ['#0b6b3a', '#fff'], ['#f4efe6', '#9b1c1c'], ['#1b1b1b', '#ffcf3f'], ['#ff7a1a', '#fff']];

// ---------------- build ----------------
export function buildCity(scene, W, T) {
  const DOORS = T.doorPts || []; const nearDoor = (x, z, r) => DOORS.some(([dx_, dz_]) => Math.hypot(dx_ - x, dz_ - z) < r);
  const { facade, box, nightMats, plain } = T;
  const add = (g, m, { shadow = false, recv = true, order } = {}) => { if (!g) return null; const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = recv; if (order != null) o.renderOrder = order; scene.add(o); return o; };
  const mergeAdd = (list, m, opt) => { const L = list.filter(Boolean); if (!L.length) return; const mg = mergeGeometries(L.map(g => g.index ? g.toNonIndexed() : g)); if (!mg) console.log('MERGEFAIL', L.length, L.map(g => Object.keys(g.attributes).join('+')).filter((v, i, a) => a.indexOf(v) === i).join(' | ')); add(mg, m, opt); };
  const mergeChunks = (ck, m, opt) => ck.each((k, list) => mergeAdd(list, m, opt));

  // ground: dusty earth with lawn patches everywhere between the buildings
  const ext = 300; const gw = B.x1 - B.x0 + ext * 2, gd = B.z1 - B.z0 + ext * 2;
  const ground = worldUV(new THREE.PlaneGeometry(gw, gd).rotateX(-Math.PI / 2).translate((B.x0 + B.x1) / 2, 0, (B.z0 + B.z1) / 2), 6);
  add(ground, surfaceMat('dirt', { color: '#c4bd9c' }));

  // materials
  const roadMat = surfaceMat('asphalt'); roadMat.polygonOffset = true; roadMat.polygonOffsetFactor = -2; roadMat.polygonOffsetUnits = -2; W.roadMat = roadMat;
  const walkMat = surfaceMat('pavers'); walkMat.polygonOffset = true; walkMat.polygonOffsetFactor = -1; walkMat.polygonOffsetUnits = -1;
  const lineMat = new THREE.MeshStandardMaterial({ color: '#f2f0e8', roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const grassMat = surfaceMat('grass'); grassMat.polygonOffset = true; grassMat.polygonOffsetFactor = -1; grassMat.polygonOffsetUnits = -1;
  const curbTex = canvasTex(64, 8, (x, w, h) => { for (let i = 0; i < 2; i++) { x.fillStyle = i ? '#f2f2ec' : '#c8231e'; x.fillRect(i * w / 2, 0, w / 2, h); } }, true);
  const curbRW = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.7, side: THREE.DoubleSide }), curbGrey = surfaceMat('concrete', { color: '#c9c4ba' }); curbGrey.side = THREE.DoubleSide;

  // ---- roads, sidewalks, junction plates ----
  const rd = chunked(), sw = chunked(), ln = chunked(), cbR = chunked(), cbG = chunked(), wk = chunked();
  for (const r of ROADS) {
    const y = r.svc ? 0.022 : 0.03; const g = ribbon(r.P, r.w, y); if (!g) continue; const m = r.P[Math.floor(r.P.length / 2)];
    rd.add(m[0], m[1], worldUV(g, 6));
    if (!r.svc && !r.c.endsWith('_link')) sw.add(m[0], m[1], worldUV(ribbon(r.P, r.w + 6, 0.014), 1.2));
  }
  NODES.forEach(([x, z], n) => { if (!nodeDeg[n]) return; rd.add(x, z, worldUV(disk(x, z, nodeW[n] / 2 * 1.05, 0.031, 24), 6)); if (nodeDeg[n] >= 2) sw.add(x, z, worldUV(disk(x, z, nodeW[n] / 2 + 3, 0.015, 24), 1.2)); });
  for (const w of CD.walks) { const P = pairs(w.p); const g = ribbon(P, w.w, 0.012); if (g) wk.add(P[0][0], P[0][1], worldUV(g, 1.2)); }
  // the rest of the outer city (low detail, no sidewalks)
  for (const [w, p] of CD.froads) { const P = pairs(p); const g = ribbon(P, w, 0.008); if (g) rd.add(P[0][0], P[0][1], worldUV(g, 6)); }
  mergeChunks(rd, roadMat); mergeChunks(sw, walkMat); mergeChunks(wk, walkMat);

  // ---- curbs, centre lines and zebra crossings along every street ----
  const crossing = [];
  for (const e of EDGES) {
    const r = e.road; if (r.svc) continue;
    const ca = clearAt(e.a), cb = clearAt(e.b), s0 = ca, s1 = e.L - cb; const mid = pointAt(e, e.L / 2);
    if (s1 - s0 > 1) {
      const P = subPath(e, s0, s1);
      if (P) for (const side of [-1, 1]) {
        // a curb = top + street-facing side of a 15 cm high, 20 cm wide strip
        const top = ribbon(P, 0.22, 0.15, { off: side * (r.w / 2 + 0.11) });
        const fr = curbFace(P, side * r.w / 2, side);
        if (top) { const red = r.c.startsWith('tertiary') || r.c.startsWith('secondary') || r.c.startsWith('primary'); const uv = top.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) / 2, uv.getX(i)); (red ? cbR : cbG).add(mid.x, mid.z, top); if (fr) (red ? cbR : cbG).add(mid.x, mid.z, fr); }
      }
      // dashed centre line on two-way streets
      if (!e.ow && r.w >= 6.5) for (let s = s0 + 2; s < s1 - 3; s += 7) { const P2 = subPath(e, s, s + 3); const g = P2 && ribbon(P2, 0.14, 0.034); if (g) ln.add(mid.x, mid.z, g); }
    }
    // zebra crossings just before each real junction
    for (const [n, sAt, sgn] of [[e.a, ca, 1], [e.b, e.L - cb, -1]]) {
      if (nodeDeg[n] < 3 || r.w < 5) continue; const p = pointAt(e, sAt - sgn * 1.2); const nx = -p.dz, nz = p.dx;
      for (let k = -r.w / 2 + 0.6; k < r.w / 2 - 0.3; k += 1.0) {
        const g = new THREE.PlaneGeometry(0.55, 3).rotateX(-Math.PI / 2).rotateY(Math.atan2(p.dx, p.dz)).translate(p.x + nx * k, 0.035, p.z + nz * k); crossing.push(g);
      }
    }
  }
  mergeChunks(ln, lineMat); mergeAdd(crossing, lineMat); mergeChunks(cbR, curbRW); mergeChunks(cbG, curbGrey);

  // ---- street name plates at the junctions (one texture atlas, one draw call) ----
  const names = [...new Set(ROADS.map(r => r.n).filter(Boolean))];
  const AT = { w: 512, h: 64 }; const atlas = document.createElement('canvas'); atlas.width = AT.w; atlas.height = AT.h * names.length; const ax = atlas.getContext('2d');
  names.forEach((n, i) => {
    const y = i * AT.h; ax.fillStyle = '#1f4f9f'; ax.fillRect(0, y, AT.w, AT.h); ax.strokeStyle = '#fff'; ax.lineWidth = 5; ax.strokeRect(6, y + 6, AT.w - 12, AT.h - 12);
    ax.fillStyle = '#fff'; ax.font = '700 38px Rubik, Arial'; ax.textAlign = 'center'; ax.textBaseline = 'middle'; ax.direction = 'rtl'; ax.fillText(n, AT.w / 2, y + AT.h / 2 + 2);
  });
  const atlasTex = new THREE.CanvasTexture(atlas); atlasTex.colorSpace = THREE.SRGBColorSpace; atlasTex.anisotropy = 4;
  const plateMat = new THREE.MeshStandardMaterial({ map: atlasTex, roughness: 0.5, emissive: '#ffffff', emissiveMap: atlasTex, emissiveIntensity: 0.05 }); nightMats.push({ m: plateMat, k: 0.55, base: 0.05 });
  const plates = [], poles = [];
  NODES.forEach(([x, z], n) => {
    if (nodeDeg[n] < 3) return; const es = NODE_EDGES[n].filter(e => e.road.n && !e.road.svc); const byName = new Map(); for (const e of es) if (!byName.has(e.road.n)) byName.set(e.road.n, e);
    const two = [...byName.values()].slice(0, 2); if (!two.length) return;
    const dirs = two.map(e => { const p = pointAt(e, e.a === n ? 4 : e.L - 4); return [p.x - x, p.z - z]; }).map(([a, b]) => { const l = Math.hypot(a, b) || 1; return [a / l, b / l]; });
    let bx = dirs[0][0] + (dirs[1] ? dirs[1][0] : -dirs[0][1]), bz = dirs[0][1] + (dirs[1] ? dirs[1][1] : dirs[0][0]); const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
    const R = nodeW[n] / 2 + 2.4; const px = x + bx * R * 1.25, pz = z + bz * R * 1.25;
    poles.push(new THREE.CylinderGeometry(0.05, 0.06, 3.25, 6).translate(px, 1.62, pz)); box(px - 0.08, pz - 0.08, px + 0.08, pz + 0.08, 'pole');
    // a blade for each street, sticking out from the pole along its own street, readable from both sides, one above the other
    two.forEach((e, i) => {
      const k = names.indexOf(e.road.n);
      for (const back of [0, 1]) {
        const g = new THREE.PlaneGeometry(2.1, 0.27); const uv = g.attributes.uv;
        for (let j = 0; j < uv.count; j++) uv.setY(j, 1 - (k + 1 - uv.getY(j)) / names.length);
        const dx = dirs[i][0], dz = dirs[i][1];
        g.translate(0, 0, back ? -0.012 : 0.012); if (back) g.rotateY(Math.PI);
        g.rotateY(Math.atan2(dx, dz) + Math.PI / 2).translate(px + dx * 1.12, 3.0 - i * 0.42, pz + dz * 1.12); plates.push(g);
      }
    });
  });
  mergeAdd(plates, plateMat); mergeAdd(poles, plain('#6d7277', { metalness: 0.6, roughness: 0.4 }));

  // ---- buildings ----
  const bG = chunked(), rG = chunked(), tileG = chunked(), farG = chunked(), apron = chunked();
  const PAL = ['#f3efe6', '#ede4d2', '#e7ddcb', '#f5f1e9', '#ddd7cd', '#efe3c8', '#e9e9e4', '#e8d9c2', '#f0e6dc', '#d9d2c3'];
  const HOUSE = ['#f1e3c6', '#ecd9b8', '#e9e1d6', '#f4e8d0', '#e6cfa8'];
  const roofProps = { tank: [], panel: [], frame: [], ant: [], stair: [] }, wallProps = { ac: [], balc: [], enc: [] };
  const blds = [];
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const pushM = (arr, x, y, z, ry, sx = 1, sy = 1, sz = 1) => { tmpQ.setFromAxisAngle(Y, ry); tmpS.set(sx, sy, sz); tmpP.set(x, y, z); arr.push(new THREE.Matrix4().compose(tmpP.clone(), tmpQ.clone(), tmpS.clone())); };
  function walls(P, H0, H1, col, uOff, g = []) {
    const pos = [], uv = [], nor = [], cols = []; let s = uOff; const c = new THREE.Color(col);
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length]; const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.05) continue;
      const nx = dz / L, nz = -dx / L; // outward for a polygon with positive (x,z) shoelace area
      const u0 = s / 12, u1 = (s + L) / 12, v0 = H0 / 12, v1 = H1 / 12; s += L;
      pos.push(a[0], H0, a[1], b[0], H0, b[1], b[0], H1, b[1], a[0], H0, a[1], b[0], H1, b[1], a[0], H1, a[1]);
      uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
      for (let k = 0; k < 6; k++) { nor.push(nx, 0, nz); cols.push(c.r, c.g, c.b); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    // fix the winding against the outward normal
    const p = geo.attributes.position, A = new THREE.Vector3(), Bv = new THREE.Vector3(), Cv = new THREE.Vector3();
    if (p.count >= 3) { A.fromBufferAttribute(p, 0); Bv.fromBufferAttribute(p, 1); Cv.fromBufferAttribute(p, 2); const n = Bv.sub(A).cross(Cv.sub(A)); if (n.x * geo.attributes.normal.getX(0) + n.z * geo.attributes.normal.getZ(0) < 0) { for (let i = 0; i < p.count; i += 3) { const t = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]; p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, ...t); const tu = [geo.attributes.uv.getX(i + 1), geo.attributes.uv.getY(i + 1)]; geo.attributes.uv.setXY(i + 1, geo.attributes.uv.getX(i + 2), geo.attributes.uv.getY(i + 2)); geo.attributes.uv.setXY(i + 2, ...tu); } } }
    return geo;
  }
  function cap(P, y, uvScale = 4, col) {
    const tris = THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []); const pos = [], uv = [];
    for (const t of tris) for (const k of [t[0], t[2], t[1]]) { pos.push(P[k][0], y, P[k][1]); uv.push(P[k][0] / uvScale, P[k][1] / uvScale); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) { const t = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]; p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, ...t); } g.computeVertexNormals(); }
    if (col) { const c = new THREE.Color(col), a = []; for (let i = 0; i < g.attributes.position.count; i++) a.push(c.r, c.g, c.b); g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); }
    return g;
  }
  const reserved = T.reserved || []; // landmark plots: real buildings there are replaced by the game's places
  const blocked = (P) => reserved.some(R => polysOverlap(R, P));
  const allB = [...CD.blds.map(([lv, kind, flat]) => [lv, kind, pairs(flat), false, false]), ...(T.extra || []).map(e => [e.lv, 'apt', e.poly.map(p => [p[0], p[1]]), true, !!e.pilotis])];
  const pillarG = [], pilPolys = [], ceilG = [], tubeG = [], houseG = []; W.ceils = W.ceils || [];
  const avoid = T.pilotisAvoid || [];
  for (const [lv, kind, P0, extra, pil0] of allB) {
    let P = P0.slice(); if (areaOf(P) < 0) P.reverse(); if (!extra && blocked(P)) continue;
    const cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length; const h = hash(cx, cz), A = Math.abs(areaOf(P));
    // most of Petah Tikva's apartment blocks stand on pillars (קומת עמודים)
    // (and the friends' apartment buildings always do: their entrance is a closed lobby between the pillars)
    const pil = pil0 || (kind === 'apt' && lv >= 2 && (T.forcePilotis || []).some(q => inPoly(P, q[0], q[1]))) || (kind === 'apt' && lv >= 3 && A > 110 && A < 2500 && hash(cz * 1.3, cx * 0.7) < 0.78);
    const H = kind === 'roof' ? 2.6 : lv * 3 + (kind === 'house' ? 0.4 : 0.2);
    const col = kind === 'house' ? HOUSE[Math.floor(h * HOUSE.length)] : kind === 'school' ? '#efe0b8' : kind === 'syn' ? '#e9e2d0' : PAL[Math.floor(h * PAL.length)];
    const tile = kind === 'house' && P.length === 4 && h < 0.65;
    const G0 = pil ? 3.0 : 0;   // a building on pillars (קומת עמודים): the walls start one storey up
    bG.add(cx, cz, walls(P, G0, H + (tile ? 0 : 0.55), col, Math.floor(h * 4) * 3));
    if (pil) {
      // the slab's underside and its edge, and square pillars round the edge and through the middle
      const under = cap(P, G0, 4); const up = under.attributes.position; for (let i = 0; i < up.count; i += 3) { const t = [up.getX(i + 1), up.getY(i + 1), up.getZ(i + 1)]; up.setXYZ(i + 1, up.getX(i + 2), up.getY(i + 2), up.getZ(i + 2)); up.setXYZ(i + 2, ...t); } under.computeVertexNormals(); ceilG.push(under, cap(P, G0 - 0.02, 4));
      // fluorescent tubes under the slab, like the parking under every block
      { const xs = P.map(p => p[0]), zs = P.map(p => p[1]), ux = Math.min(...xs), uz = Math.min(...zs), vx = Math.max(...xs), vz = Math.max(...zs);
        for (let tx = ux + 2.5; tx < vx - 1.5; tx += 5) for (let tz = uz + 2.5; tz < vz - 1.5; tz += 5) if (inPoly(P, tx, tz) && inPoly(P, tx - 1, tz) && inPoly(P, tx + 1, tz)) {
          tubeG.push(new THREE.BoxGeometry(1.25, 0.05, 0.09).translate(tx, G0 - 0.1, tz)); houseG.push(new THREE.BoxGeometry(1.35, 0.06, 0.2).translate(tx, G0 - 0.05, tz)); } }   // both faces: the slab is solid whichever way the outline winds
      bG.add(cx, cz, walls(P, G0 - 0.35, G0, '#cfc8bb', 0));
      // paved floor under the building (no lawn growing under it) and a ceiling the camera stays below
      const fl = cap(P, 0.05, 4); apron.add(cx, cz, worldUV(fl, 1.5)); pilPolys.push(P);
      { const xs = P.map(p => p[0]), zs = P.map(p => p[1]); W.ceils.push({ x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs), poly: P.flat(), h: G0 }); }
      const pxs = P.map(p => p[0]), pzs = P.map(p => p[1]), X0 = Math.min(...pxs), X1 = Math.max(...pxs), Z0 = Math.min(...pzs), Z1 = Math.max(...pzs);
      for (let i = 0; i < P.length; i++) {
        const a = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(L / 4.6));
        for (let k = 0; k < n; k++) {
          const t = k / n; const ix = a[0] + (c[0] - a[0]) * t, iz = a[1] + (c[1] - a[1]) * t;
          const qx = ix + (cx - ix) * (0.35 / Math.max(1, Math.hypot(cx - ix, cz - iz))), qz = iz + (cz - iz) * (0.35 / Math.max(1, Math.hypot(cx - ix, cz - iz)));
          if (avoid.some(R => inPoly(R, qx, qz))) continue;   // keep the lobby's entrance clear
          pillarG.push(new THREE.BoxGeometry(0.45, G0, 0.45).translate(qx, G0 / 2, qz));
          W.colliders.push({ x0: qx - 0.25, z0: qz - 0.25, x1: qx + 0.25, z1: qz + 0.25, tag: 'bld', h: G0 });
        }
      }
      const tags = T.pilotisInner?.(P) || []; for (const q of tags) { if (avoid.some(R => inPoly(R, q[0], q[1]))) continue; pillarG.push(new THREE.BoxGeometry(0.45, G0, 0.45).translate(q[0], G0 / 2, q[1])); W.colliders.push({ x0: q[0] - 0.25, z0: q[1] - 0.25, x1: q[0] + 0.25, z1: q[1] + 0.25, tag: 'bld', h: G0 }); }
    }
    if (tile) { // hipped red-tile roof (old Petah Tikva houses)
      const pos = []; for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; pos.push(a[0], H, a[1], b[0], H, b[1], cx, H + 2.2, cz); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push((pos[i] + pos[i + 2]) / 2.5, pos[i + 1] / 1.2); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
      if (g.attributes.normal.getY(0) < 0) { const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) { const t = [p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1)]; p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, ...t); } g.computeVertexNormals(); }
      tileG.add(cx, cz, g);
    } else rG.add(cx, cz, cap(P, H + 0.05, 4));
    // concrete apron around apartment buildings
    if (kind === 'apt' || kind === 'school') { const ring = ribbon([...P, P[0]], 2.4, 0.01); if (ring) apron.add(cx, cz, worldUV(ring, 1.5)); }
    // collider
    const xs = P.map(p => p[0]), zs = P.map(p => p[1]);
    if (!pil) W.colliders.push({ x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs), tag: 'bld', poly: P.flat(), h: H });
    blds.push({ P, H, kind, cx, cz, A, lv, h, pil });
  }
  // roof and wall props
  for (const b of blds) {
    if (b.kind === 'roof') continue; const { P, H } = b; seed = Math.floor(b.h * 1e6) + 7;
    const xs = P.map(p => p[0]), zs = P.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    const tileRoof = b.kind === 'house' && P.length === 4 && b.h < 0.65;
    const inner = (x, z, m) => inPoly(P, x, z) && [[m, 0], [-m, 0], [0, m], [0, -m]].every(([a, c]) => inPoly(P, x + a, z + c));
    if (!tileRoof) {
      const nHeat = b.kind === 'apt' ? Math.max(1, Math.min(12, Math.round(b.A / 38))) : b.kind === 'house' ? 1 : 2;
      for (let k = 0, tries = 0; k < nHeat && tries < nHeat * 6; tries++) {
        const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0); if (!inner(x, z, 1.6)) continue; k++;
        pushM(roofProps.tank, x, H + 1.55, z - 0.55, Math.PI / 2); for (const px of [-0.5, 0.5]) pushM(roofProps.panel, x + px, H + 0.95, z + 0.35, 0);
        pushM(roofProps.frame, x, H + 0.6, z, 0);
      }
      if (b.kind === 'apt') {
        for (let k = 0, t = 0; k < 1 + Math.floor(rand() * 3) && t < 10; t++) { const x = x0 + rand() * (x1 - x0), z = z0 + rand() * (z1 - z0); if (!inner(x, z, 1)) continue; k++; pushM(roofProps.ant, x, H, z, rand() * 3, 1, 0.8 + rand() * 0.8, 1); }
        if (b.A > 150) { const x = (x0 + x1) / 2, z = (z0 + z1) / 2; if (inPoly(P, x, z)) pushM(roofProps.stair, x, H + 1.3, z, Math.atan2(P[1][0] - P[0][0], P[1][1] - P[0][1])); }
      }
    }
    // balconies on the street-facing long walls, AC units everywhere
    if (b.kind === 'apt' && b.lv >= 2) for (let i = 0; i < P.length; i++) {
      const a = P[i], c = P[(i + 1) % P.length]; const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz); if (L < 7) continue;
      const nx = dz / L, nz = -dx / L, mx = (a[0] + c[0]) / 2 + nx * 8, mz = (a[1] + c[1]) / 2 + nz * 8; const rr = roadAt(mx, mz); const street = rr && rr.d < rr.w / 2 + 14;
      const ry = Math.atan2(nx, nz); const nb = Math.floor((L - 2) / 6.2);
      if (street || b.h > 0.6) for (let k = 0; k < nb; k++) {
        const t = (1 + 3.1 + k * 6.2) / L; if (t > 0.95) break; const bx = a[0] + dx * t, bz = a[1] + dz * t; if (nearDoor(bx, bz, 3.4)) continue;
        for (let f = (b.h > 0.5 || b.pil ? 1 : 0); f < b.lv; f++) { const y = f * 3 + (f === 0 ? 0.6 : 0.2); (rand() < 0.42 ? wallProps.enc : wallProps.balc).push(new THREE.Matrix4().compose(new THREE.Vector3(bx + nx * 0.62, y, bz + nz * 0.62), new THREE.Quaternion().setFromAxisAngle(Y, ry), new THREE.Vector3(1, 1, 1))); }
      }
      for (let f = b.pil ? 1 : 0; f < b.lv; f++) for (let k = 0; k < Math.floor(L / 3.2); k++) {
        if (rand() > 0.16) continue; const t = (k * 3.2 + 1.6) / L; const x = a[0] + dx * t + nx * 0.18, z = a[1] + dz * t + nz * 0.18; if (f <= 1 && nearDoor(x, z, 3.2)) continue;
        pushM(wallProps.ac, x, f * 3 + 1.0 + (f === 0 ? 0.4 : 0), z, ry);
      }
    }
  }
  if (pillarG.length) mergeAdd(pillarG, surfaceMat('concrete', { color: '#d9d3c7' }));
  if (ceilG.length) mergeAdd(ceilG.map(g => worldUV(g, 1.5)), surfaceMat('concrete', { color: '#ece7dc', emissive: '#d8d2c4', emissiveIntensity: 0.42 }));
  if (tubeG.length) mergeAdd(tubeG, new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#eef6ff', emissiveIntensity: 1.6 }));
  if (houseG.length) mergeAdd(houseG, new THREE.MeshStandardMaterial({ color: '#cfd2d4', roughness: 0.5, metalness: 0.3 }));
  const bMat = facade.mat; bMat.vertexColors = true;
  mergeChunks(bG, bMat, { shadow: true });
  const roofMat = surfaceMat('concrete', { color: '#c9c2b4' }); mergeChunks(rG, roofMat, { shadow: true });
  const tileTex = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#a8432c'; x.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { x.fillStyle = `hsl(${10 + Math.random() * 8},${50 + Math.random() * 15}%,${30 + Math.random() * 12}%)`; x.beginPath(); x.ellipse(c * 16 + (r % 2) * 8 + 8, r * 16 + 10, 8, 9, 0, 0, Math.PI); x.fill(); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(c * 16 + (r % 2) * 8, r * 16 + 15, 16, 1); } }, true);
  mergeChunks(tileG, new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.75 }), { shadow: true });
  mergeChunks(apron, surfaceMat('concrete', { color: '#d6d0c4' }));
  // the outer city: plain extrusions in the haze
  const farMat = new THREE.MeshStandardMaterial({ color: '#e4ddd0', roughness: 0.95, vertexColors: true });
  for (const [lv, flat] of CD.far) { let P = pairs(flat); if (areaOf(P) < 0) P.reverse(); const cx = P[0][0], cz = P[0][1]; const H = lv * 3; const h = hash(cx, cz); farG.add(cx, cz, walls(P, 0, H, PAL[Math.floor(h * PAL.length)], 0)); const c = cap(P, H, 4, '#c9c2b4'); farG.add(cx, cz, c); }
  mergeChunks(farG, farMat);
  // instanced props
  const inst = (geo, m, list, shadow = true) => { if (!list.length) return; const by = new Map(); for (const M of list) { const k = Math.floor(M.elements[12] / 200) + ',' + Math.floor(M.elements[14] / 200); if (!by.has(k)) by.set(k, []); by.get(k).push(M); } for (const L of by.values()) { const im = new THREE.InstancedMesh(geo, m, L.length); L.forEach((M, i) => im.setMatrixAt(i, M)); im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); } };
  const tankMat = new THREE.MeshStandardMaterial({ color: '#e8e6df', roughness: 0.35, metalness: 0.5 });
  inst(new THREE.CylinderGeometry(0.3, 0.3, 1.5, 8).rotateZ(Math.PI / 2), tankMat, roofProps.tank, false);
  inst(new THREE.BoxGeometry(0.95, 0.05, 1.9).rotateX(-0.55), new THREE.MeshStandardMaterial({ map: facade.panel, roughness: 0.12, metalness: 0.3, envMapIntensity: 1.6 }), roofProps.panel, false);
  const frameG = mergeGeometries([new THREE.BoxGeometry(1.9, 0.05, 0.05).translate(0, 0, 1.2), new THREE.BoxGeometry(0.05, 1.1, 0.05).translate(-0.9, 0.2, -0.5), new THREE.BoxGeometry(0.05, 1.1, 0.05).translate(0.9, 0.2, -0.5)]);
  const metalMat = new THREE.MeshStandardMaterial({ color: '#8d9296', roughness: 0.45, metalness: 0.8 });
  inst(frameG, metalMat, roofProps.frame, false);
  const antG = mergeGeometries([new THREE.CylinderGeometry(0.03, 0.03, 3.4, 4).translate(0, 1.7, 0), ...[0, 1, 2, 3, 4].map(j => new THREE.BoxGeometry(1.4 - j * 0.18, 0.02, 0.02).translate(0, 3.3 - j * 0.14, 0))]);
  inst(antG, metalMat, roofProps.ant, false);
  inst(worldUV(new THREE.BoxGeometry(3, 2.6, 3), 3, 'auto'), roofMat, roofProps.stair, false);
  inst(new THREE.BoxGeometry(0.82, 0.55, 0.32), new THREE.MeshStandardMaterial({ map: facade.ac, roughness: 0.55 }), wallProps.ac, false);

  // ---- shops: storefront + sign on the nearest wall ----
  const shopSigns = []; const fronts = []; const shopSpots = [];
  const SA = document.createElement('canvas'); const SAW = 512, SAH = 96, NS = Math.min(CD.pois.length, 160); SA.width = SAW; SA.height = SAH * NS; const sx = SA.getContext('2d');
  let si = 0;
  for (const [x, z, k] of CD.pois) {
    if (si >= NS) break; let best = null;
    for (const b of blds) { if (Math.abs(b.cx - x) > 40 || Math.abs(b.cz - z) > 40) continue; for (let i = 0; i < b.P.length; i++) { const a = b.P[i], c = b.P[(i + 1) % b.P.length]; const dx = c[0] - a[0], dz = c[1] - a[1], L = Math.hypot(dx, dz); if (L < 4) continue; const t = Math.max(0.15, Math.min(0.85, ((x - a[0]) * dx + (z - a[1]) * dz) / (L * L))); const px = a[0] + dx * t, pz = a[1] + dz * t; const d = Math.hypot(px - x, pz - z); if (!best || d < best.d) best = { d, px, pz, dx: dx / L, dz: dz / L, L, b }; } }
    if (!best || best.d > 14) continue;
    const nx = best.dz, nz = -best.dx; const ry = Math.atan2(nx, nz); const names = SHOP[k] || ['חנות']; const text = names[Math.floor(hash(x, z) * names.length)]; const [bg, fg] = SIGN_COL[Math.floor(hash(z, x) * SIGN_COL.length)];
    const y = si * SAH; sx.fillStyle = bg; sx.fillRect(0, y, SAW, SAH); sx.fillStyle = fg; sx.font = '800 58px Rubik, Arial'; sx.textAlign = 'center'; sx.textBaseline = 'middle'; sx.direction = 'rtl'; sx.fillText(text, SAW / 2, y + SAH / 2 + 3);
    const wdt = Math.min(5.5, best.L * 0.8); const g = new THREE.PlaneGeometry(wdt, Math.min(0.95, wdt * SAH / SAW * 1.4)); const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setY(j, 1 - (si + 1 - uv.getY(j)) / NS);
    g.rotateY(ry).translate(best.px + nx * 0.3, 3.15, best.pz + nz * 0.3); shopSigns.push(g); shopSpots.push([best.px, best.pz, wdt]);
    fronts.push(new THREE.PlaneGeometry(wdt, 2.6).rotateY(ry).translate(best.px + nx * 0.06, 1.3, best.pz + nz * 0.06));
    si++;
  }
  // no balcony in front of a shop sign: drop the low balconies on the stretch of wall that carries a sign
  { const dropNear = L => L.filter(M => { const x = M.elements[12], y = M.elements[13], z = M.elements[14]; return !(y < 4.5 && shopSpots.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2] / 2 + 2)); });
    wallProps.balc = dropNear(wallProps.balc); wallProps.enc = dropNear(wallProps.enc); }
  const balcMat = surfaceMat('plaster', { color: '#efe8da' });
  const balcG = mergeGeometries([new THREE.BoxGeometry(3.3, 0.18, 1.3).translate(0, 0, 0), new THREE.BoxGeometry(3.3, 1.0, 0.12).translate(0, 0.59, 0.59), new THREE.BoxGeometry(0.12, 1.0, 1.2).translate(-1.59, 0.59, 0), new THREE.BoxGeometry(0.12, 1.0, 1.2).translate(1.59, 0.59, 0)].map(g => worldUV(g, 2, 'auto')));
  inst(balcG, balcMat, wallProps.balc, false);
  const encG = mergeGeometries([balcG, new THREE.BoxGeometry(3.25, 1.75, 1.2).translate(0, 1.97, 0)].map(g => g.index ? g.toNonIndexed() : g), true);
  const encMat = new THREE.MeshStandardMaterial({ map: facade.enc, roughnessMap: facade.encRough, roughness: 1, metalness: 0.1, envMapIntensity: 1.4 });
  inst(encG, [balcMat, encMat], wallProps.enc, false);
  const SATex = new THREE.CanvasTexture(SA); SATex.colorSpace = THREE.SRGBColorSpace; SATex.anisotropy = 4;
  const signMat = new THREE.MeshStandardMaterial({ map: SATex, emissive: '#ffffff', emissiveMap: SATex, emissiveIntensity: 0.05, roughness: 0.5 });
  mergeAdd(shopSigns, signMat); nightMats.push({ m: signMat, k: 0.9, base: 0.05 });
  const frontTex = canvasTex(256, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a4652'); g.addColorStop(1, '#1b2128'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(255,240,200,.18)'; for (let i = 0; i < 6; i++) x.fillRect(10 + i * 42, 30 + (i % 2) * 20, 26, 60); x.strokeStyle = '#9aa1a8'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6); x.beginPath(); x.moveTo(w * 0.62, 0); x.lineTo(w * 0.62, h); x.stroke(); });
  const frontMat = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.15, metalness: 0.4, emissive: '#ffd9a0', emissiveIntensity: 0, emissiveMap: frontTex });
  mergeAdd(fronts, frontMat); nightMats.push({ m: frontMat, k: 0.8, base: 0 });

  // ---- parks and green areas ----
  const parkG = [];
  for (const [k, n, flat] of CD.greens) { let P = pairs(flat); if (areaOf(P) < 0) P.reverse(); const g = cap(P, 0.016, 5); parkG.push(g); }
  mergeAdd(parkG, grassMat);
  // lawn patches between the buildings (yards)
  const lawnG = [];
  for (let k = 0; k < 2600; k++) {
    const x = B.x0 + rand() * (B.x1 - B.x0), z = B.z0 + rand() * (B.z1 - B.z0); const rr = roadAt(x, z); if (rr && rr.d < rr.w / 2 + 4) continue;
    if (reserved.some(R => inPoly(R, x, z))) continue;   // the game's own places have their own lawns
    if (pilPolys.some(P => inPoly(P, x, z) || inPoly(P, x + 3, z) || inPoly(P, x - 3, z) || inPoly(P, x, z + 3) || inPoly(P, x, z - 3))) continue;
    if (W.colliders.some(b => b.tag === 'bld' && Math.abs(b.x0 + b.x1 - 2 * x) < b.x1 - b.x0 + 4 && Math.abs(b.z0 + b.z1 - 2 * z) < b.z1 - b.z0 + 4 && pointIn(b, x, z))) continue;
    const r = 2 + rand() * 4; const g = new THREE.CircleGeometry(r, 14); const p = g.attributes.position; for (let i = 1; i < p.count; i++) { const f = 0.7 + rand() * 0.45; p.setXY(i, p.getX(i) * f * 1.3, p.getY(i) * f); }
    g.rotateX(-Math.PI / 2); g.rotateY(rand() * 3); g.translate(x, 0.006 + (k % 11) * 0.0016, z); lawnG.push(worldUV(g, 5));   // patches at slightly different heights: where two overlap they don't flicker
  }
  mergeAdd(lawnG, grassMat);

  const stopSpots = [];
  // bus stops on the main streets: one on each side (the far one a little further on), riders get on and off there
  W.busStops = [];
  for (const e of EDGES) { const r = e.road; if (!/tertiary|secondary|primary/.test(r.c) || e.L < 85 || nodeDeg[e.a] < 2 || nodeDeg[e.b] < 2) continue;
    const sides = e.ow === -1 ? [-1] : e.ow === 1 ? [1] : [1, -1];
    for (const side of sides) { const s = side > 0 ? e.L / 2 : Math.min(e.L - 12, e.L / 2 + 18); const p = pointAt(e, s); const nx = -p.dz * side, nz = p.dx * side;
      const x = p.x + nx * (r.w / 2 + 1.6), z = p.z + nz * (r.w / 2 + 1.6); stopSpots.push([x, z, Math.atan2(-nx, -nz)]);   // the open side (with the bench) faces the road
      W.busStops.push({ x, z, e, dir: side, tp: side > 0 ? s : e.L - s, name: r.n || 'תחנה' }); } }
  // ---- trees: ficus/carob street trees, palms on the Salant boulevard, trees in the parks ----
  const treeSpots = [], palmSpots = [];
  const freeSpot = (x, z, r = 1.2) => { const rr = roadAt(x, z); if (rr && rr.d < rr.w / 2 + 0.5) return false; for (const b of W.colliders) { if (b.tag !== 'bld' || x < b.x0 - r || x > b.x1 + r || z < b.z0 - r || z > b.z1 + r) continue; if (circleHit(b, x, z, r)) return false; } return true; };
  for (const e of EDGES) {
    const r = e.road; if (r.svc) continue; const s0 = clearAt(e.a) + 2, s1 = e.L - clearAt(e.b) - 2; const boulevard = r.n === 'סלנט' && e.ow;
    for (let s = s0 + rand() * 6; s < s1; s += 12 + rand() * 6) {
      const p = pointAt(e, s); const nx = -p.dz, nz = p.dx;
      for (const side of e.ow ? [1, -1] : [1, -1]) {
        const medSide = e.ow > 0 ? -1 : 1; const isMedian = boulevard && side === medSide;
        const off = isMedian ? medSide * (r.w / 2 + 1.0) : side * (r.w / 2 + 1.5); const x = p.x + nx * off, z = p.z + nz * off;
        if (!isMedian && rand() < 0.3) continue;
        if (isMedian) { if (rand() < 0.7) palmSpots.push([x, z]); continue; }
        if (freeSpot(x, z) && !(T.clear || []).some(([cx_, cz_]) => Math.hypot(cx_ - x, cz_ - z) < 4.5)) treeSpots.push([x, z, 0.85 + rand() * 0.4]);
      }
    }
  }
  for (const [k, n, flat] of CD.greens) { if (!['park', 'garden', 'playground', 'dog_park'].includes(k)) continue; const P = pairs(flat); const xs = P.map(p => p[0]), zs = P.map(p => p[1]); const A = Math.abs(areaOf(P)); for (let i = 0; i < A / 90; i++) { const x = Math.min(...xs) + rand() * (Math.max(...xs) - Math.min(...xs)), z = Math.min(...zs) + rand() * (Math.max(...zs) - Math.min(...zs)); if (inPoly(P, x, z) && freeSpot(x, z)) treeSpots.push([x, z, 1 + rand() * 0.4]); } }
  for (let i = 0; i < CD.trees.length; i += 2) { const x = CD.trees[i], z = CD.trees[i + 1]; if (!W.busStops.some(t => Math.hypot(t.x - x, t.z - z) < 3.6) && !(T.clear || []).some(([cx_, cz_]) => Math.hypot(cx_ - x, cz_ - z) < 4) && !nearDoor(x, z, 4)) treeSpots.push([x, z, 1.1]); }
  for (let i = 0; i < CD.far.length; i++) {} // (outer city: no trees)
  { const nearStop = (x, z) => W.busStops.some(t => Math.hypot(t.x - x, t.z - z) < 3.6); for (let i = treeSpots.length - 1; i >= 0; i--) if (nearStop(treeSpots[i][0], treeSpots[i][1])) treeSpots.splice(i, 1); }
  T.trees(treeSpots, palmSpots);
  for (const [x, z] of [...treeSpots, ...palmSpots]) box(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 'tree');

  // ---- street lamps ----
  const lampSpots = [];
  for (const e of EDGES) { const r = e.road; if (r.svc) continue; for (let s = clearAt(e.a) + 4; s < e.L - 3; s += 34) { const p = pointAt(e, s); const nx = -p.dz, nz = p.dx; const side = (e.i % 2) ? 1 : -1; { const lx = p.x + nx * side * (r.w / 2 + 0.5), lz = p.z + nz * side * (r.w / 2 + 0.5); if (!(T.clear || []).some(([cx_, cz_]) => Math.hypot(cx_ - lx, cz_ - lz) < 6)) lampSpots.push({ x: lx, z: lz, ry: Math.atan2(-nx * side, -nz * side) }); } } }
  const poleList = [], headList = [];
  for (const L of lampSpots) { pushM(poleList, L.x, 0, L.z, L.ry); pushM(headList, L.x + Math.sin(L.ry) * 1.5, 6.3, L.z + Math.cos(L.ry) * 1.5, L.ry); W.lamps.push(new THREE.Vector3(L.x + Math.sin(L.ry) * 1.5, 6.2, L.z + Math.cos(L.ry) * 1.5)); box(L.x - 0.12, L.z - 0.12, L.x + 0.12, L.z + 0.12, 'pole'); }
  const lampPoleG = mergeGeometries([new THREE.CylinderGeometry(0.08, 0.11, 6.5, 6).translate(0, 3.25, 0), new THREE.BoxGeometry(0.1, 0.1, 1.6).translate(0, 6.4, 0.8)]);
  inst(lampPoleG, plain('#5b5f63', { metalness: 0.5 }), poleList, true);
  const lampMat = new THREE.MeshStandardMaterial({ color: '#fff4d6', emissive: '#ffcf7a', emissiveIntensity: 0.2 });
  inst(new THREE.BoxGeometry(0.35, 0.15, 0.5), lampMat, headList, false); nightMats.push({ m: lampMat, k: 3, base: 0.2 });
  // a soft pool of light on the ground under every lamp (fades in at night)
  { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,214,150,0.95)'); g.addColorStop(0.45, 'rgba(255,196,120,0.45)'); g.addColorStop(1, 'rgba(255,190,110,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    const pg = new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2); const pools = new THREE.InstancedMesh(pg, pm, W.lamps.length); const mm = new THREE.Matrix4();
    W.lamps.forEach((v, i) => { mm.makeTranslation(v.x, 0.08, v.z); pools.setMatrixAt(i, mm); }); pools.frustumCulled = false; pools.renderOrder = 2; scene.add(pools); W.poolMat = pm; }

  // ---- green municipal bins at some corners, bus stops on the main streets ----
  const binSpots = [];
  NODES.forEach(([x, z], n) => { if (nodeDeg[n] >= 3 && hash(x, z) < 0.35) { const e = NODE_EDGES[n][0]; const p = pointAt(e, e.a === n ? clearAt(n) + 3 : e.L - clearAt(n) - 3); const nx = -p.dz, nz = p.dx; binSpots.push([p.x + nx * (e.road.w / 2 + 2), p.z + nz * (e.road.w / 2 + 2), Math.atan2(p.dx, p.dz)]); } });

  T.bins(binSpots); T.busStops(stopSpots);

  // ---- street life: cars parked half up on the pavement, and the low stone walls / hedges in front of the yards ----
  // landmark plots and a 5 m margin around them: no yard walls or hedges between them and the street
  const resBig = reserved.map(R => { const cx = R.reduce((a, p) => a + p[0], 0) / R.length, cz = R.reduce((a, p) => a + p[1], 0) / R.length; return R.map(([x, z]) => { const dx = x - cx, dz = z - cz, l = Math.hypot(dx, dz) || 1; return [x + dx / l * 7, z + dz / l * 7]; }); });
  const inBld = (x, z) => { for (const bb of blds) if (x > bb.P.reduce((m, p) => Math.min(m, p[0]), 1e9) - 0.5 && inPoly(bb.P, x, z)) return true; return false; };
  const otherRoad = (x, z, r0, pad) => { const r = roadAt(x, z); return r && r.road !== r0 && r.d < r.w / 2 + pad; };
  const parked = [], fences = [], hedges = [], gates = []; const CLEAR = T.clear || [];
  const PCOL = ['#e8e6df', '#c9ccd1', '#1f3d6b', '#8a1c1c', '#2d2f33', '#d8c79a', '#3d6b3a', '#6b7a86', '#f2f2ee', '#9c9fa3', '#5a2a1f', '#c48a2a'];
  for (const e of EDGES) {
    const r = e.road; if (r.svc || r.c.endsWith('_link') || e.L < 30) continue;
    const resid = r.c === 'residential' || r.c === 'tertiary';
    for (const side of [-1, 1]) {
      // parked cars (mostly residential streets)
      if (resid && r.w >= 6) {
        for (let s0 = 13; s0 < e.L - 13; s0 += 5.6) {
          if (hash(e.i * 7.1 + side, s0) > 0.62) continue;
          const p = pointAt(e, s0); const nx = -p.dz * side, nz = p.dx * side; const off = r.w / 2 + 0.55;
          const x = p.x + nx * off, z = p.z + nz * off; if (otherRoad(x, z, r, 2) || inBld(x + nx * 1, z + nz * 1)) continue;
          if (treeSpots.some(t => Math.abs(t[0] - x) < 3 && Math.abs(t[1] - z) < 3 && Math.hypot(t[0] - x, t[1] - z) < 2.9) || lampSpots.some(l => Math.hypot(l.x - x, l.z - z) < 2.8) || palmSpots.some(t => Math.hypot(t[0] - x, t[1] - z) < 2.4)) continue;
          parked.push({ x, z, yaw: Math.atan2(p.dx, p.dz) + (hash(s0, e.i) < 0.5 ? 0 : Math.PI), col: PCOL[Math.floor(hash(e.i, s0 * 3.3) * PCOL.length)] });
        }
      }
      // yard walls along the back edge of the pavement, with gaps for the paths into each building
      let s0 = 9 + hash(e.i, side) * 4;
      while (s0 < e.L - 9) {
        const len = 7 + hash(s0, e.i * 1.7) * 12, s1 = Math.min(e.L - 9, s0 + len); const kind = hash(e.i * 3.1, s0 + side) < 0.55 ? 'wall' : 'hedge';
        const pa = pointAt(e, s0), pb = pointAt(e, s1); const off = r.w / 2 + 3.25;
        const ax = pa.x - pa.dz * side * off, az = pa.z + pa.dx * side * off, bx = pb.x - pb.dz * side * off, bz = pb.z + pb.dx * side * off;
        const mx = (ax + bx) / 2, mz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az);
        const nearClear = (x, z) => CLEAR.some(([cx_, cz_]) => Math.hypot(cx_ - x, cz_ - z) < 7);   // never a wall or hedge in front of a friend's door
        const ok = L > 3 && ![[ax, az], [mx, mz], [bx, bz]].some(([x, z]) => inBld(x, z) || otherRoad(x, z, r, 3.6) || resBig.some(R => inPoly(R, x, z)) || nearClear(x, z)) && Math.abs(s1 - s0 - L) < 1.5;
        if (ok) {
          const yaw = Math.atan2(bx - ax, bz - az);
          (kind === 'wall' ? fences : hedges).push({ x: mx, z: mz, L, yaw });
          if (kind === 'wall' && L > 6) gates.push({ x: bx, z: bz, yaw });
          const hw = kind === 'wall' ? 0.18 : 0.4, c = Math.cos(yaw), sn = Math.sin(yaw);
          const P = [[-hw, -L / 2], [hw, -L / 2], [hw, L / 2], [-hw, L / 2]].map(([u, v]) => [mx + u * c + v * sn, mz - u * sn + v * c]);
          W.colliders.push({ x0: Math.min(...P.map(q => q[0])), z0: Math.min(...P.map(q => q[1])), x1: Math.max(...P.map(q => q[0])), z1: Math.max(...P.map(q => q[1])), tag: 'fence', poly: P.flat(), h: kind === 'wall' ? 0.6 : 1.0 });
        }
        s0 = s1 + 2.2 + hash(s1, e.i) * 2;
      }
    }
  }
  const M4 = (x, y, z, yaw, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz));
  const wallMat = surfaceMat('concrete', { color: '#d9ccae' }), capMat = surfaceMat('concrete', { color: '#cfc6b4' }), hedgeMat = new THREE.MeshStandardMaterial({ color: '#3f6a2c', roughness: 0.95 });
  inst(new THREE.BoxGeometry(0.32, 0.55, 1).translate(0, 0.275, 0), wallMat, fences.map(f => M4(f.x, 0, f.z, f.yaw, 1, 1, f.L)));
  inst(new THREE.BoxGeometry(0.4, 0.06, 1).translate(0, 0.58, 0), capMat, fences.map(f => M4(f.x, 0, f.z, f.yaw, 1, 1, f.L)), false);
  inst(new THREE.BoxGeometry(0.8, 0.95, 1, 1, 2, 1).translate(0, 0.475, 0), hedgeMat, hedges.map(f => M4(f.x, 0, f.z, f.yaw, 1, 0.9 + hash(f.x, f.z) * 0.3, f.L)));
  inst(new THREE.BoxGeometry(0.36, 0.9, 0.36).translate(0, 0.45, 0), capMat, gates.map(g => M4(g.x, 0, g.z, g.yaw)));
  // parked cars: one simple instanced model (body, cabin, wheels), each with its own paint
  {
    const body = new RoundedBoxGeometry(1.7, 0.62, 4.1, 3, 0.2).translate(0, 0.62, 0);
    const cab = new RoundedBoxGeometry(1.48, 0.56, 2.2, 3, 0.16).translate(0, 1.16, -0.2); { const q = cab.attributes.position; for (let i = 0; i < q.count; i++) if (q.getY(i) > 1.2) { q.setX(i, q.getX(i) * 0.9); q.setZ(i, (q.getZ(i) + 0.2) * 0.8 - 0.2); } cab.computeVertexNormals(); }   // sloped screens
    const wheel = new THREE.CylinderGeometry(0.31, 0.31, 0.2, 12).rotateZ(Math.PI / 2);
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.45 }), glassMat = new THREE.MeshStandardMaterial({ color: '#1d242c', roughness: 0.1, metalness: 0.6 }), tyreMat = new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.9 });
    const by = new Map(); for (const c of parked) { const k = Math.floor(c.x / 96) + ',' + Math.floor(c.z / 96); if (!by.has(k)) by.set(k, []); by.get(k).push(c); }
    const col = new THREE.Color();
    for (const L of by.values()) {
      const ib = new THREE.InstancedMesh(body, bodyMat, L.length), ic = new THREE.InstancedMesh(cab, glassMat, L.length), iw = new THREE.InstancedMesh(wheel, tyreMat, L.length * 4);
      L.forEach((c, i) => {
        const M = M4(c.x, 0, c.z, c.yaw); ib.setMatrixAt(i, M); ic.setMatrixAt(i, M); ib.setColorAt(i, col.set(c.col));
        [[-0.82, 1.3], [0.82, 1.3], [-0.82, -1.3], [0.82, -1.3]].forEach(([u, v], k) => { const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); iw.setMatrixAt(i * 4 + k, M4(c.x + u * cs + v * sn, 0.31, c.z - u * sn + v * cs, c.yaw)); });
        const hw = 0.9, hl = 2.1, cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
        const P = [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].map(([u, v]) => [c.x + u * cs + v * sn, c.z - u * sn + v * cs]);
        const cl = { x0: Math.min(...P.map(q => q[0])), z0: Math.min(...P.map(q => q[1])), x1: Math.max(...P.map(q => q[0])), z1: Math.max(...P.map(q => q[1])), tag: 'pcar', poly: P.flat(), h: 1.45 };
        W.colliders.push(cl); c.inst = { ib, ic, iw, i, cl };
      });
      for (const im of [ib, ic, iw]) { im.castShadow = true; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); }
    }
    W.parkedCars = parked;
    // a parked car the player gets into: hide its instance and its collider (main.js puts a real, drivable car there)
    const Z = new THREE.Matrix4().makeScale(0, 0, 0);
    W.takeParked = c => { if (c.taken) return; c.taken = true; const { ib, ic, iw, i, cl } = c.inst; ib.setMatrixAt(i, Z); ic.setMatrixAt(i, Z); for (let k = 0; k < 4; k++) iw.setMatrixAt(i * 4 + k, Z);
      for (const im of [ib, ic, iw]) im.instanceMatrix.needsUpdate = true; cl.poly = [1e6, 1e6, 1e6 + 0.01, 1e6, 1e6, 1e6 + 0.01]; cl.x0 = cl.x1 = cl.z0 = cl.z1 = 1e6; cl.tag = 'gone'; };
  }
  return { lampSpots };
}

// uniform grid over colliders: list.near(x0, z0, x1, z1) -> colliders whose box overlaps
export function attachGrid(list, cell = 16) {
  const g = new Map(); let stamp = 0; const marks = new WeakMap(); let built = 0;
  const build = () => { g.clear(); for (const b of list) { for (let cx = Math.floor(b.x0 / cell); cx <= Math.floor(b.x1 / cell); cx++) for (let cz = Math.floor(b.z0 / cell); cz <= Math.floor(b.z1 / cell); cz++) { const k = cx * 100003 + cz; if (!g.has(k)) g.set(k, []); g.get(k).push(b); } } built = list.length; };
  list.near = (x0, z0, x1, z1) => {
    if (built !== list.length) build(); stamp++; const out = [];
    for (let cx = Math.floor(x0 / cell); cx <= Math.floor(x1 / cell); cx++) for (let cz = Math.floor(z0 / cell); cz <= Math.floor(z1 / cell); cz++) {
      const L = g.get(cx * 100003 + cz); if (!L) continue; for (const b of L) { if (marks.get(b) === stamp) continue; marks.set(b, stamp); if (b.x1 < x0 || b.x0 > x1 || b.z1 < z0 || b.z0 > z1) continue; out.push(b); }
    }
    return out;
  };
  return list;
}
