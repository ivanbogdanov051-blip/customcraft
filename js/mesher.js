// Flood-fill lighting + chunk meshing. Runs inside the workers.
import { BLOCKS, B, OPAQUE, LIGHT, SHP, SHAPE, ATTEN, BOXES, WH } from './blocks.js';

const W = 48, WW = W * W;
const N = [1, -1, WW, -WW, W, -W]; // +X -X +Y -Y +Z -Z in padded index space
export const FACES = [
  { n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];
// Precomputed neighbour offsets for AO / smooth light at every face corner.
const AO = FACES.map((f, fi) => f.c.map((c) => {
  const ax = f.n.findIndex((v) => v !== 0), [u, v] = [0, 1, 2].filter((i) => i !== ax);
  const st = [1, WW, W], o = N[fi], a = (c[u] ? 1 : -1) * st[u], b = (c[v] ? 1 : -1) * st[v];
  return [o + a, o + b, o + a + b];
}));
const boxUV = (f, x, y, z) => f === 0 ? [1 - z, 1 - y] : f === 1 ? [z, 1 - y] : f === 2 ? [x, z] : f === 3 ? [x, 1 - z] : f === 4 ? [x, 1 - y] : [1 - x, 1 - y];

class Buf {
  constructor() { this.n = 0; this.lo = 999; this.hi = -1; this.cap = 4096; this.p = new Float32Array(this.cap * 3); this.d = new Uint8Array(this.cap * 4); this.t = new Uint8Array(this.cap * 4); this.c = new Uint8Array(this.cap * 4); }
  need(k) {
    if (this.n + k <= this.cap) return;
    this.cap *= 2;
    for (const f of ['p', 'd', 't', 'c']) { const o = this[f]; this[f] = new o.constructor(o.length * 2); this[f].set(o); }
  }
  v(x, y, z, sky, blk, ao, nrm, tex, u, v, fl, r, g, b) {
    const i = this.n++, j = i * 4;
    if (y < this.lo) this.lo = y; if (y > this.hi) this.hi = y;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    const { d, t, c } = this;
    d[j] = sky * 17; d[j + 1] = blk * 17; d[j + 2] = ao * 85; d[j + 3] = nrm;
    t[j] = tex; t[j + 1] = u * 16; t[j + 2] = v * 16; t[j + 3] = fl;
    c[j] = r; c[j + 1] = g; c[j + 2] = b; c[j + 3] = 255;
  }
  out() { return this.n ? { n: this.n, lo: this.lo, hi: this.hi, p: this.p.slice(0, this.n * 3), d: this.d.slice(0, this.n * 4), t: this.t.slice(0, this.n * 4), c: this.c.slice(0, this.n * 4) } : null; }
}

const V = new Uint8Array(WW * (WH + 1)), S = new Uint8Array(WW * (WH + 1)), L = new Uint8Array(WW * (WH + 1));
const QM = (1 << 20) - 1, Q = new Int32Array(1 << 20);

function flood(F, qt) {
  let qh = 0;
  while (qh !== qt) {
    const i = Q[qh]; qh = (qh + 1) & QM;
    const l = F[i];
    if (l < 2) continue;
    const x = i % W, z = ((i / W) | 0) % W;
    for (let k = 0; k < 6; k++) {
      if ((k === 0 && x === W - 1) || (k === 1 && x === 0) || (k === 4 && z === W - 1) || (k === 5 && z === 0)) continue;
      const j = i + N[k];
      if (j < 0 || j >= WW * WH) continue;
      const at = ATTEN[V[j]];
      if (at >= 15) continue;
      const nl = l - at;
      if (nl > F[j]) { F[j] = nl; Q[qt] = j; qt = (qt + 1) & QM; }
    }
  }
}

export function meshChunk(blocks, tint) {
  let top = 0;
  for (let c = 0; c < 9; c++) {
    const src = blocks[c], ox = (c % 3) * 16, oz = ((c / 3) | 0) * 16;
    for (let y = 0; y < WH; y++) for (let z = 0; z < 16; z++) {
      const s = (y << 8) | (z << 4);
      V.set(src.subarray(s, s + 16), y * WW + (oz + z) * W + ox);
    }
    for (let i = src.length - 1; i > top * 256; i--) if (src[i]) { top = Math.max(top, i >> 8); break; }
  }
  top = Math.min(WH - 1, top + 1);
  S.fill(0); L.fill(0);
  S.fill(15, (top + 1) * WW);
  // sunlight columns
  for (let c = 0; c < WW; c++) {
    let l = 15;
    for (let y = top; y >= 0; y--) {
      const i = y * WW + c, a = ATTEN[V[i]];
      if (a >= 15) break;
      if (a > 1) l -= a;
      if (l <= 0) break;
      S[i] = l;
    }
  }
  let q = 0;
  for (let y = top; y >= 0; y--) for (let z = 1; z < W - 1; z++) for (let x = 1; x < W - 1; x++) {
    const i = y * WW + z * W + x, l = S[i];
    if (l < 2) continue;
    if (S[i + 1] < l - 1 || S[i - 1] < l - 1 || S[i + W] < l - 1 || S[i - W] < l - 1 || (y > 0 && S[i - WW] < l - 1)) { Q[q] = i; q = (q + 1) & QM; }
  }
  flood(S, q);
  q = 0;
  for (let i = 0, e = (top + 1) * WW; i < e; i++) { const l = LIGHT[V[i]]; if (l) { L[i] = l; Q[q] = i; q = (q + 1) & QM; } }
  flood(L, q);

  const out = { solid: new Buf(), deep: new Buf(), cut: new Buf(), trans: new Buf(), water: new Buf() };
  const light = new Uint8Array(256 * WH);
  for (let y = 0; y < WH; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const pi = y * WW + (z + 16) * W + x + 16;
    light[(y << 8) | (z << 4) | x] = (S[pi] << 4) | L[pi];
  }
  const sk = [0, 0, 0, 0], bl = [0, 0, 0, 0], ao = [0, 0, 0, 0];

  for (let y = 0; y <= top; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const i = y * WW + (z + 16) * W + x + 16, id = V[i];
    if (!id) continue;
    const b = BLOCKS[id], shape = SHP[id];
    let r = 255, g = 255, bb = 255;
    if (b.tint) { const t = (z * 16 + x) * 3; r = tint[t]; g = tint[t + 1]; bb = tint[t + 2]; if (b.tint === 'leaf') { r *= 0.78; g *= 0.86; bb *= 0.7; } }

    if (shape === SHAPE.CUBE || shape === SHAPE.FRAME) {
      let seen = false;
      for (let f = 0; f < 6; f++) {
        if (y === 0 && f === 3) continue;
        const j = i + N[f], nb = V[j];
        if (OPAQUE[nb] || (nb === id && b.pass !== 'solid')) continue;
        seen = true;
        let dark = true;
        for (let k = 0; k < 4; k++) {
          const [o1, o2, o3] = AO[f][k], a = V[i + o1], c = V[i + o2], e = V[i + o3];
          const A = OPAQUE[a], C = OPAQUE[c], E = OPAQUE[e];
          ao[k] = A && C ? 0 : 3 - A - C - E;
          let n = 1, ss = S[j], ll = L[j];
          if (!A) { ss += S[i + o1]; ll += L[i + o1]; n++; }
          if (!C) { ss += S[i + o2]; ll += L[i + o2]; n++; }
          if (!E && !(A && C)) { ss += S[i + o3]; ll += L[i + o3]; n++; }
          sk[k] = ss / n; bl[k] = ll / n;
          if (ss > 0) dark = false;
        }
        const buf = b.pass === 'cut' ? out.cut : b.pass === 'trans' ? out.trans : dark ? out.deep : out.solid;
        buf.need(4);
        const fl = b.pass === 'cut' ? (b.sway ? 1 : 0) : 0, C = FACES[f].c;
        const flip = ao[0] + ao[2] + (bl[0] + bl[2]) * 0.1 < ao[1] + ao[3] + (bl[1] + bl[3]) * 0.1 ? 1 : 0; // avoids AO diagonal seams
        for (let q2 = 0; q2 < 4; q2++) {
          const k = (q2 + flip) & 3, c = C[k];
          buf.v(x + c[0], y + c[1], z + c[2], sk[k], bl[k], ao[k], f, b.tex[f], k === 1 || k === 2 ? 1 : 0, k < 2 ? 1 : 0, fl, r, g, bb);
        }
      }
      if (seen && b.sway === 1) { // leafy tufts sticking out of the canopy
        const buf = out.cut, s = Math.max(S[i], S[i + WW] || 0, S[i + 1], S[i - 1], S[i + W], S[i - W]), l = L[i];
        buf.need(8);
        const h = ((x * 7 + y * 13 + z * 29) % 10) / 20 - 0.25, e = 0.28;
        for (const [x0, z0, x1, z1] of [[-e, -e + h, 1 + e, 1 + e - h], [1 + e, -e - h, -e, 1 + e + h]]) {
          buf.v(x + x0, y - e, z + z0, s, l, 2, 6, b.tex[0], 0, 1, 1, r, g, bb); buf.v(x + x1, y - e, z + z1, s, l, 2, 6, b.tex[0], 1, 1, 1, r, g, bb);
          buf.v(x + x1, y + 1 + e, z + z1, s, l, 3, 6, b.tex[0], 1, 0, 1, r, g, bb); buf.v(x + x0, y + 1 + e, z + z0, s, l, 3, 6, b.tex[0], 0, 0, 1, r, g, bb);
        }
      }
    } else if (shape === SHAPE.CROSS) {
      const buf = out.cut, s = S[i], l = L[i], ws = b.sway ? 2 : 0;
      const q2 = (x * 31 + z * 17 + y * 7) & 15, jx = (q2 & 3) * 0.08 - 0.12, jz = (q2 >> 2) * 0.08 - 0.12;
      buf.need(8);
      for (const [x0, z0, x1, z1] of [[0.1, 0.1, 0.9, 0.9], [0.9, 0.1, 0.1, 0.9]]) {
        buf.v(x + x0 + jx, y, z + z0 + jz, s, l, 1.6, 6, b.tex[0], 0, 1, 0, r, g, bb); buf.v(x + x1 + jx, y, z + z1 + jz, s, l, 1.6, 6, b.tex[0], 1, 1, 0, r, g, bb);
        buf.v(x + x1 + jx, y + 1, z + z1 + jz, s, l, 3, 6, b.tex[0], 1, 0, ws, r, g, bb); buf.v(x + x0 + jx, y + 1, z + z0 + jz, s, l, 3, 6, b.tex[0], 0, 0, ws, r, g, bb);
      }
    } else if (shape === SHAPE.LIQ) {
      const lava = id === B.lava, h = V[i + WW] === id ? 1 : 0.88;
      for (let f = 0; f < 6; f++) {
        const nb = V[i + N[f]];
        if (nb === id || (OPAQUE[nb] && f !== 2) || (f === 2 && h === 1)) continue;
        if (f === 3 && y === 0) continue;
        const s = Math.max(S[i + N[f]], S[i]), l = Math.max(L[i + N[f]], L[i]);
        const buf = lava ? (s === 0 ? out.deep : out.solid) : out.water;
        buf.need(4);
        FACES[f].c.forEach((c, k) => buf.v(x + c[0], y + c[1] * h, z + c[2], s, l, 3, f, b.tex[f], k === 1 || k === 2 ? 1 : 0, k < 2 ? 1 : 0, lava ? 4 : 0, 255, 255, 255));
      }
    } else { // slabs, stairs, torches
      const bx = shape === SHAPE.TORCH ? [[0.43, 0, 0.43, 0.57, 0.62, 0.57]] : BOXES[shape];
      let s = S[i], l = L[i];
      for (let f = 0; f < 6; f++) { const j = i + N[f]; if (j >= 0) { s = Math.max(s, S[j] - 1); l = Math.max(l, L[j] - 1); } }
      const buf = shape === SHAPE.TORCH ? out.cut : s === 0 ? out.deep : out.solid;
      for (const q2 of bx) for (let f = 0; f < 6; f++) {
        const ax = f >> 1, edge = f & 1 ? q2[[0, 1, 2][ax]] === 0 : q2[3 + ax] === 1;
        if (edge && OPAQUE[V[i + N[f]]]) continue;
        buf.need(4);
        for (const c of FACES[f].c) {
          const px = c[0] ? q2[3] : q2[0], py = c[1] ? q2[4] : q2[1], pz = c[2] ? q2[5] : q2[2], uv = boxUV(f, px, py, pz);
          const A = c[1] || q2[1] > 0 || !OPAQUE[V[i - WW]] ? 3 : 2;
          buf.v(x + px, y + py, z + pz, s, l, A, f, b.tex[f], uv[0], shape === SHAPE.TORCH && f === 2 ? uv[1] * 0.4 + 0.2 : uv[1], 0, 255, 255, 255);
        }
      }
    }
  }
  const res = {}, tr = [light.buffer];
  for (const k in out) { const o = out[k].out(); res[k] = o; if (o) tr.push(o.p.buffer, o.d.buffer, o.t.buffer, o.c.buffer); }
  return { res, light, tr };
}
