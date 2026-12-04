// Procedural surface textures (colour + normal + roughness), generated at load so nothing needs downloading.
// Each one is tileable and has real surface relief through a normal map made from its height field.
import * as THREE from 'three';

let seed = 99;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// tileable value noise
function noiseField(N, cells, oct = 4) {
  const out = new Float32Array(N * N);
  for (let o = 0; o < oct; o++) {
    const c = cells << o, g = new Float32Array(c * c); for (let i = 0; i < g.length; i++) g[i] = rnd();
    const amp = Math.pow(0.5, o);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / N * c, fy = y / N * c, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = g[(y0 % c) * c + x0 % c], b = g[(y0 % c) * c + (x0 + 1) % c], d = g[((y0 + 1) % c) * c + x0 % c], e = g[((y0 + 1) % c) * c + (x0 + 1) % c];
      out[y * N + x] += amp * (a + (b - a) * sx + (d - a) * sy + (a - b - d + e) * sx * sy);
    }
  }
  let mn = 1e9, mx = -1e9; for (const v of out) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn);
  return out;
}
function toTex(N, fill, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const im = x.createImageData(N, N);
  for (let i = 0; i < N * N; i++) { const p = fill(i); im.data[i * 4] = p[0]; im.data[i * 4 + 1] = p[1]; im.data[i * 4 + 2] = p[2]; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function normalFrom(N, H, strength) {
  return toTex(N, i => {
    const x = i % N, y = (i / N) | 0; const l = H[y * N + (x + N - 1) % N], r = H[y * N + (x + 1) % N], u = H[((y + N - 1) % N) * N + x], d = H[((y + 1) % N) * N + x];
    let nx = (l - r) * strength, ny = (d - u) * strength, nz = 1; const k = 1 / Math.hypot(nx, ny, nz);
    return [(nx * k * 0.5 + 0.5) * 255, (ny * k * 0.5 + 0.5) * 255, (nz * k * 0.5 + 0.5) * 255];
  }, false);
}
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const made = {};
export function surface(kind) {
  if (made[kind]) return made[kind];
  const N = 512; let col, H, rough, nStr = 6;
  if (kind === 'asphalt') {
    const n1 = noiseField(N, 8, 5), grain = new Float32Array(N * N).map(() => rnd()), patch = noiseField(N, 3, 3);
    H = grain.map((g, i) => g * 0.6 + n1[i] * 0.4);
    col = i => { const g = grain[i], p = patch[i] > 0.68 ? 0.82 : 1; const v = (52 + n1[i] * 22 + (g > 0.93 ? 40 : g < 0.08 ? -14 : 0)) * p; return [v, v, v + 3]; };
    rough = i => 220 - grain[i] * 30; nStr = 5;
  } else if (kind === 'pavers') {     // grey concrete "behaton" pavers, running bond 20x10cm (texture = 1.2 m)
    const n1 = noiseField(N, 16, 4), grain = new Float32Array(N * N).map(() => rnd());
    const bw = N / 6, bh = N / 12, tint = {};
    H = new Float32Array(N * N); const shade = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const row = Math.floor(y / bh), off = row % 2 ? bw / 2 : 0, col_ = Math.floor((x + off) / bw);
      const ex = ((x + off) % bw), ey = y % bh; const edge = Math.min(ex, bw - ex, ey, bh - ey);
      const k = row * 100 + col_; if (tint[k] === undefined) tint[k] = rnd();
      H[y * N + x] = Math.min(1, edge / 3) * 0.8 + grain[y * N + x] * 0.2; shade[y * N + x] = tint[k];
    }
    col = i => { const e = H[i]; const base = mixc([150, 148, 142], [178, 174, 166], shade[i]); const d = e < 0.3 ? 0.55 : 0.92 + n1[i] * 0.12 + (grain[i] - 0.5) * 0.08; return base.map(v => v * d); };
    rough = i => 235; nStr = 9;
  } else if (kind === 'plaster') {    // rough sprayed plaster ("shpritz"), off-white
    const grain = new Float32Array(N * N).map(() => rnd()), n1 = noiseField(N, 6, 5), blob = noiseField(N, 32, 2);
    H = blob.map((b, i) => b * 0.7 + grain[i] * 0.3);
    col = i => { const v = 0.88 + n1[i] * 0.1 + (blob[i] - 0.5) * 0.08; return [232 * v, 224 * v, 208 * v]; };
    rough = i => 240; nStr = 7;
  } else if (kind === 'concrete') {
    const grain = new Float32Array(N * N).map(() => rnd()), n1 = noiseField(N, 6, 5), pores = new Float32Array(N * N).map(() => rnd() < 0.01 ? 1 : 0);
    H = grain.map((g, i) => g * 0.3 + n1[i] * 0.5 - pores[i] * 0.6);
    col = i => { const v = 0.8 + n1[i] * 0.2 + (grain[i] - 0.5) * 0.06 - pores[i] * 0.3; return [168 * v, 164 * v, 156 * v]; };
    rough = i => 245; nStr = 5;
  } else if (kind === 'grass') {      // dry Israeli lawn: green with straw and dirt showing through
    const n1 = noiseField(N, 6, 5), blades = new Float32Array(N * N).map(() => rnd()), dirt = noiseField(N, 4, 4);
    H = blades.map((b, i) => b * 0.7 + n1[i] * 0.3);
    col = i => { const d = Math.max(0, (dirt[i] - 0.62) * 3); const g = mixc([78, 104, 46], [134, 140, 70], n1[i]); const b = blades[i]; const c = mixc(g, [150, 128, 92], Math.min(1, d)); return c.map(v => v * (0.75 + b * 0.4)); };
    rough = i => 250; nStr = 4;
  } else if (kind === 'dirt') {       // packed sandy earth of the lots between buildings
    const n1 = noiseField(N, 5, 5), grain = new Float32Array(N * N).map(() => rnd()), stones = new Float32Array(N * N).map(() => rnd() < 0.004 ? 1 : 0), weed = noiseField(N, 7, 3);
    H = grain.map((g, i) => g * 0.4 + n1[i] * 0.5 + stones[i]);
    col = i => { const w = Math.max(0, (weed[i] - 0.7) * 3); let c = mixc([176, 152, 112], [196, 174, 134], n1[i]).map(v => v * (0.88 + grain[i] * 0.2)); c = mixc(c, [110, 118, 62], Math.min(0.8, w)); if (stones[i]) c = [140, 136, 128]; return c; };
    rough = i => 250; nStr = 6;
  }
  const height = H;
  const map = toTex(N, col), normalMap = normalFrom(N, height, nStr), roughnessMap = toTex(N, i => { const r = rough(i); return [r, r, r]; }, false);
  return (made[kind] = { map, normalMap, roughnessMap });
}
// a material using one of the surfaces, repeated every `size` metres (geometry UVs must be in metres)
export function surfaceMat(kind, o = {}) {
  const s = surface(kind);
  return new THREE.MeshStandardMaterial(Object.assign({ map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1, 1) }, o));
}
// planar world-space UVs (metres / size) for a geometry lying on the ground or on walls
export function worldUV(g, size, axis = 'y') {
  const p = g.attributes.position, n = g.attributes.normal; const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    let a = 'y'; if (axis === 'auto' && n) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); a = ay >= ax && ay >= az ? 'y' : ax > az ? 'x' : 'z'; } else a = axis;
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (a === 'y') { uv[i * 2] = x / size; uv[i * 2 + 1] = z / size; } else if (a === 'x') { uv[i * 2] = z / size; uv[i * 2 + 1] = y / size; } else { uv[i * 2] = x / size; uv[i * 2 + 1] = y / size; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
