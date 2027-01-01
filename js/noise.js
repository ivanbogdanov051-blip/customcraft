// Seeded random + simplex noise. Shared by the main thread and the workers.

export function mulberry(a) {
  a >>>= 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash3(seed, x, y, z) {
  let h = seed | 0;
  h = Math.imul(h ^ x, 0x27d4eb2d); h ^= h >>> 15;
  h = Math.imul(h ^ y, 0x85ebca6b); h ^= h >>> 13;
  h = Math.imul(h ^ z, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
export const rand3 = (seed, x, y, z) => hash3(seed, x, y, z) / 4294967296;

export function strSeed(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const G3 = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1];
const F2 = 0.5 * (Math.sqrt(3) - 1), C2 = (3 - Math.sqrt(3)) / 6;

export class Simplex {
  constructor(seed) {
    const r = mulberry(seed), p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0, t = p[i]; p[i] = p[j]; p[j] = t; }
    this.p = new Uint8Array(512); this.m = new Uint8Array(512);
    for (let i = 0; i < 512; i++) { this.p[i] = p[i & 255]; this.m[i] = (this.p[i] % 12) * 3; }
  }
  n2(x, y) {
    const { p, m } = this, s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * C2;
    const x0 = x - i + t, y0 = y - j + t, a = x0 > y0 ? 1 : 0, b = 1 - a;
    const x1 = x0 - a + C2, y1 = y0 - b + C2, x2 = x0 - 1 + 2 * C2, y2 = y0 - 1 + 2 * C2, ii = i & 255, jj = j & 255;
    let n = 0, q = 0.5 - x0 * x0 - y0 * y0;
    if (q > 0) { const g = m[ii + p[jj]]; q *= q; n += q * q * (G3[g] * x0 + G3[g + 1] * y0); }
    q = 0.5 - x1 * x1 - y1 * y1;
    if (q > 0) { const g = m[ii + a + p[jj + b]]; q *= q; n += q * q * (G3[g] * x1 + G3[g + 1] * y1); }
    q = 0.5 - x2 * x2 - y2 * y2;
    if (q > 0) { const g = m[ii + 1 + p[jj + 1]]; q *= q; n += q * q * (G3[g] * x2 + G3[g + 1] * y2); }
    return 70 * n;
  }
  n3(x, y, z) {
    const { p, m } = this, s = (x + y + z) / 3, i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s), t = (i + j + k) / 6;
    const x0 = x - i + t, y0 = y - j + t, z0 = z - k + t;
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
      else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
    } else if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
    else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
    else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    const ii = i & 255, jj = j & 255, kk = k & 255;
    const c = (dx, dy, dz, g) => {
      let q = 0.6 - dx * dx - dy * dy - dz * dz;
      if (q <= 0) return 0;
      q *= q;
      return q * q * (G3[g] * dx + G3[g + 1] * dy + G3[g + 2] * dz);
    };
    return 32 * (c(x0, y0, z0, m[ii + p[jj + p[kk]]]) +
      c(x0 - i1 + 1 / 6, y0 - j1 + 1 / 6, z0 - k1 + 1 / 6, m[ii + i1 + p[jj + j1 + p[kk + k1]]]) +
      c(x0 - i2 + 1 / 3, y0 - j2 + 1 / 3, z0 - k2 + 1 / 3, m[ii + i2 + p[jj + j2 + p[kk + k2]]]) +
      c(x0 - 0.5, y0 - 0.5, z0 - 0.5, m[ii + 1 + p[jj + 1 + p[kk + 1]]]));
  }
  fbm(x, y, oct) {
    let a = 1, f = 1, s = 0, n = 0;
    for (let i = 0; i < oct; i++) { s += a * this.n2(x * f + i * 17.3, y * f - i * 9.1); n += a; a *= 0.5; f *= 2.03; }
    return s / n;
  }
}
