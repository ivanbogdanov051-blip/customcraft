// Procedural PBR block textures: albedo + (normal.xy, roughness, emissive), painted once at boot.
import * as THREE from '../lib/three.module.min.js';
import { TEX, BLOCKS, SHAPE } from './blocks.js';
import { mulberry, clamp, lerp, smooth } from './noise.js';

let S = 128;
const cache = new Map();
const memo = (k, f) => { let v = cache.get(k); if (!v) cache.set(k, (v = f())); return v; };

// tileable value noise, 0..1
function vn(freq, seed) {
  return memo(`v${freq},${seed}`, () => {
    const r = mulberry(seed * 7919 + freq), g = Float32Array.from({ length: freq * freq }, r), o = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x / S) * freq, v = (y / S) * freq, i = u | 0, j = v | 0;
      let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const i1 = (i + 1) % freq, j1 = (j + 1) % freq;
      o[y * S + x] = lerp(lerp(g[j * freq + i], g[j * freq + i1], a), lerp(g[j1 * freq + i], g[j1 * freq + i1], a), b);
    }
    return o;
  });
}
function fb(freq, oct, seed) {
  return memo(`f${freq},${oct},${seed}`, () => {
    const o = new Float32Array(S * S); let a = 1, n = 0;
    for (let k = 0; k < oct; k++) { const f = Math.min(freq << k, S), l = vn(f, seed + k * 13); for (let i = 0; i < o.length; i++) o[i] += l[i] * a; n += a; a *= 0.55; }
    for (let i = 0; i < o.length; i++) o[i] /= n;
    return o;
  });
}
// tileable cells: d1 nearest, e edge distance, id random per cell
function wo(freq, seed, jit = 0.85) {
  return memo(`w${freq},${seed},${jit}`, () => {
    const r = mulberry(seed * 104729 + freq), px = [], py = [], pid = [];
    for (let i = 0; i < freq * freq; i++) { px.push(0.5 + (r() - 0.5) * jit); py.push(0.5 + (r() - 0.5) * jit); pid.push(r()); }
    const d1 = new Float32Array(S * S), e = new Float32Array(S * S), id = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x / S) * freq, v = (y / S) * freq, i = u | 0, j = v | 0; let a = 9, b = 9, c = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const k = ((j + dj + freq) % freq) * freq + ((i + di + freq) % freq);
        const d = Math.hypot(i + di + px[k] - u, j + dj + py[k] - v);
        if (d < a) { b = a; a = d; c = pid[k]; } else if (d < b) b = d;
      }
      const q = y * S + x; d1[q] = a; e[q] = b - a; id[q] = c;
    }
    return { d1, e, id };
  });
}

const o = { r: 0, g: 0, b: 0, a: 1, h: 0.5, ro: 0.9, em: 0 };
const set = (c, m = 1) => { o.r = c[0] * m; o.g = c[1] * m; o.b = c[2] * m; };
const mix = (c, t) => { o.r = lerp(o.r, c[0], t); o.g = lerp(o.g, c[1], t); o.b = lerp(o.b, c[2], t); };
const mul = (m) => { o.r *= m; o.g *= m; o.b *= m; };
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

// Each painter returns a per-pixel function (x, y in 0..1, i = pixel index) writing into `o`.
const P = {};
const rock = (lo, hi, seed, crack = 0.3, fr = 5) => () => {
  const n = fb(4, 6, seed), w = wo(fr, seed), m = vn(64, seed);
  return (x, y, i) => {
    const c = smooth(0, 0.09, w.e[i]), v = clamp((n[i] - 0.5) * 2 + 0.5 + (w.id[i] - 0.5) * 0.25, 0, 1);
    set(lo); mix(hi, v); mul((1 - crack + crack * c) * (0.94 + m[i] * 0.12));
    o.h = v * 0.55 + c * 0.35 + m[i] * 0.08; o.ro = 0.82 + m[i] * 0.15;
  };
};
P.stone = rock([92, 94, 100], [146, 147, 150], 1);
P.deepstone = rock([48, 50, 60], [88, 90, 102], 2, 0.45, 6);
P.basalt = rock([38, 37, 42], [74, 72, 76], 3, 0.5, 4);
P.bedrock = rock([18, 18, 20], [92, 92, 96], 4, 0.7, 6);
const pebbled = (base, peb, seed, freq = 9, amt = 0.35) => () => {
  const n = fb(8, 5, seed), w = wo(freq, seed), m = vn(64, seed + 1);
  return (x, y, i) => {
    set(base, 0.72 + n[i] * 0.55); mul(0.92 + m[i] * 0.16); o.h = n[i] * 0.5 + m[i] * 0.15;
    if (w.id[i] < amt && w.d1[i] < 0.34) { const k = 1 - w.d1[i] / 0.34; set(peb, 0.75 + w.id[i] + k * 0.2); o.h = 0.55 + k * 0.35; o.ro = 0.75; }
  };
};
P.dirt = pebbled([126, 90, 61], [142, 122, 102], 11);
P.mud = () => { const f = P.dirt(); return (x, y, i) => { f(x, y, i); mul(0.52); o.ro = 0.35 + o.h * 0.4; }; };
P.ash = pebbled([70, 66, 68], [48, 45, 48], 13, 12, 0.3);
P.grass_top = () => {
  const n = fb(6, 4, 21), a = vn(64, 22), b = vn(128, 23), w = wo(18, 24);
  return (x, y, i) => { const v = clamp(a[i] * 0.45 + b[i] * 0.45 + (1 - w.d1[i]) * 0.35 - 0.1, 0, 1); set([235, 240, 215], 0.42 + v * 0.62 + (n[i] - 0.5) * 0.35); o.h = v; o.ro = 0.88; };
};
const overhang = (top, tint) => () => {
  const d = P.dirt(), f = P[top](), e = fb(10, 3, 31), q = vn(32, 32);
  return (x, y, i) => {
    const edge = 0.15 + e[(i % S)] * 0.2 + q[(i % S) + S * 3] * 0.12;
    d(x, y, i); o.a = 0;
    if (y < edge) { const k = o.h; f(x, y, i); mul(0.8 + 0.3 * (1 - y / edge)); o.h = 0.7 + o.h * 0.3; o.a = tint ? 1 : 0; } else if (y < edge + 0.06) mul(0.62);
  };
};
P.snow = () => { const n = fb(4, 5, 41), m = vn(128, 42); return (x, y, i) => { set([214, 223, 236], 0.9 + n[i] * 0.12); o.h = n[i] * 0.8 + m[i] * 0.1; o.ro = 0.55 + m[i] * 0.3; }; };
P.grass_side = overhang('grass_top', true); P.snow_side = overhang('snow', false);
const sandy = (c, seed) => () => {
  const n = fb(4, 5, seed), m = vn(128, seed + 1), w = fb(3, 2, seed + 2);
  return (x, y, i) => { const rp = Math.sin((y * 9 + w[i] * 2.5) * 6.283) * 0.5 + 0.5; set(c, 0.84 + n[i] * 0.16 + m[i] * 0.1 + rp * 0.04); o.h = rp * 0.4 + m[i] * 0.3 + n[i] * 0.3; o.ro = 0.95; };
};
P.sand = sandy([226, 205, 156], 51); P.redsand = sandy([198, 108, 56], 53);
const stones = (lo, hi, seed, freq, gap, mortar) => () => {
  const w = wo(freq, seed, 0.75), n = fb(8, 5, seed + 1);
  return (x, y, i) => { const e = smooth(gap * 0.3, gap, w.e[i]); set(mortar, 0.7 + n[i] * 0.5); const k = clamp(w.id[i] * 0.7 + n[i] * 0.4, 0, 1); if (e > 0) { const q = [lerp(lo[0], hi[0], k), lerp(lo[1], hi[1], k), lerp(lo[2], hi[2], k)]; mix([q[0] * (0.85 + n[i] * 0.3), q[1] * (0.85 + n[i] * 0.3), q[2] * (0.85 + n[i] * 0.3)], e); } o.h = e * (0.6 + Math.min(w.e[i], 0.5) * 0.6) + n[i] * 0.12; o.ro = 0.85; };
};
P.gravel = stones([92, 88, 88], [160, 152, 148], 61, 10, 0.16, [70, 66, 66]);
P.cobble = stones([98, 99, 104], [158, 158, 162], 63, 5, 0.16, [62, 62, 66]);
P.sandstone = () => { const s = P.sand(), n = fb(4, 4, 55); return (x, y, i) => { s(x, y, i); const k = (y * 5 + n[i] * 0.5) % 1, l = smooth(0, 0.08, k) * smooth(1, 0.94, k); mul(0.78 + l * 0.18 + ((y * 5) | 0) % 2 * 0.05); o.h = l * 0.7 + n[i] * 0.3; }; };
P.sandstone_top = () => { const s = P.sand(); return (x, y, i) => { s(x, y, i); mul(0.94); }; };
P.ice = () => { const n = fb(3, 4, 71), w = wo(4, 72); return (x, y, i) => { const c = smooth(0.05, 0, w.e[i]); set([150, 196, 236], 0.85 + n[i] * 0.25); mix([235, 248, 255], c * 0.6); o.h = 0.5 + n[i] * 0.1 - c * 0.1; o.ro = 0.08 + c * 0.3 + n[i] * 0.1; }; };
P.obsidian = () => { const n = fb(4, 5, 75), w = wo(5, 76); return (x, y, i) => { set([22, 16, 36], 0.7 + n[i] * 0.9); mix([96, 60, 150], smooth(0.62, 0.85, n[i]) * 0.5); o.h = w.id[i] * 0.6 + n[i] * 0.2; o.ro = 0.12 + n[i] * 0.2; }; };
P.magma = () => { const b = P.basalt(), w = wo(5, 79), n = fb(4, 3, 80); return (x, y, i) => { b(x, y, i); const c = smooth(0.13, 0.01, w.e[i]) * (0.4 + n[i]); mix([255, 112, 20], clamp(c * 1.4, 0, 1)); o.em = clamp(c * 0.95, 0, 1); o.h -= c * 0.4; }; };
P.lava = () => { const n = fb(3, 5, 81), w = wo(4, 82); return (x, y, i) => { const v = clamp(n[i] * 1.2 - 0.1 + w.d1[i] * 0.35 - 0.1, 0, 1); set([186, 34, 6]); mix([255, 130, 18], smooth(0.3, 0.6, v)); mix([255, 226, 110], smooth(0.6, 0.9, v)); o.em = 0.65 + v * 0.35; o.h = v; o.ro = 0.6; }; };
P.water = () => (x, y, i) => set([40, 90, 150]);
P.moss = () => { const a = vn(64, 85), n = fb(5, 4, 86), w = wo(14, 87); return (x, y, i) => { set([92, 128, 44], 0.55 + a[i] * 0.3 + n[i] * 0.35); o.h = a[i] * 0.4 + (1 - w.d1[i]) * 0.6; }; };
P.mycelium_top = () => { const a = vn(64, 88), n = fb(5, 4, 89), w = wo(7, 90); return (x, y, i) => { set([58, 122, 124], 0.55 + a[i] * 0.35 + n[i] * 0.3); const g = w.id[i] < 0.35 ? smooth(0.2, 0.05, w.d1[i]) : 0; mix([120, 255, 230], g); o.em = g * 0.9; o.h = a[i] * 0.6 + g * 0.4; }; };
P.mycelium_side = overhang('mycelium_top', false);
const terra = (c, seed) => () => { const n = fb(4, 5, seed), m = vn(128, seed); return (x, y, i) => { set(c, 0.88 + n[i] * 0.16 + Math.sin(y * 25 + n[i] * 5) * 0.03 + m[i] * 0.05); o.h = n[i] * 0.4 + m[i] * 0.15 + Math.sin(y * 25 + n[i] * 5) * 0.1; }; };
P.terra_orange = terra([178, 98, 52], 91); P.terra_red = terra([152, 66, 46], 92); P.terra_yellow = terra([198, 146, 66], 93); P.terra_white = terra([214, 182, 162], 94);

const bark = (lo, hi, seed, birch) => () => {
  const n = fb(4, 4, seed), v = vn(16, seed + 1), q = vn(64, seed + 2);
  return (x, y, i) => {
    const c = (v[(i % S) + ((y * S * 0.12) | 0) * S] + n[i] * 0.5 + q[(i % S) + ((y * S * 0.3) | 0) * S] * 0.4) / 1.9;
    if (birch) { set([222, 220, 210], 0.86 + n[i] * 0.2); const b = smooth(0.66, 0.74, v[((i % S) * 0.3 | 0) + ((y * S) | 0) * S]) * smooth(0.45, 0.6, n[i]); mix([44, 40, 38], b); o.h = 0.6 - b * 0.4 + q[i] * 0.1; }
    else { const k = smooth(0.3, 0.7, c); set(lo); mix(hi, k); mul(0.85 + q[i] * 0.25); o.h = k; }
  };
};
P.oak_log = bark([62, 44, 28], [128, 98, 64], 101); P.birch_log = bark(0, 0, 103, true); P.pine_log = bark([44, 30, 22], [96, 68, 46], 105); P.cherry_log = bark([52, 28, 34], [104, 62, 68], 107);
const rings = (c, edge, seed) => () => { const n = fb(4, 4, seed); return (x, y, i) => { const d = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) * 0.5 + Math.hypot(x - 0.5, y - 0.5) * 0.5 + (n[i] - 0.5) * 0.06, r = Math.sin(d * 85) * 0.5 + 0.5; set(c, 0.8 + r * 0.2 + n[i] * 0.1); o.h = r * 0.4 + 0.2; if (d > 0.44) { set(edge, 0.7 + n[i] * 0.5); o.h = 0.8; } }; };
P.oak_logtop = rings([188, 148, 94], [96, 72, 46], 111); P.birch_logtop = rings([214, 194, 150], [216, 212, 202], 112); P.pine_logtop = rings([150, 112, 72], [70, 50, 34], 113); P.cherry_logtop = rings([226, 168, 160], [80, 46, 52], 114);
const planks = (c, seed) => () => {
  const n = fb(4, 5, seed), q = vn(64, seed + 1);
  return (x, y, i) => {
    const b = (y * 4) | 0, fy = (y * 4) % 1, off = b % 2 ? 0.5 : 0, gx = Math.abs(((x + off) % 1) - 0.25), row = ((y * S) | 0) * S;
    const gr = q[row + (((x * S * 0.1) | 0) + b * 17) % S] * 0.55 + n[row + (((x * S * 0.3) | 0) + b * 41) % S] * 0.45;
    const gap = smooth(0.0, 0.06, fy) * smooth(1, 0.94, fy) * smooth(0, 0.012, gx);
    set(c, (0.72 + gr * 0.42 + (b * 37 % 5) * 0.025) * (0.5 + gap * 0.5)); o.h = gap * 0.75 + gr * 0.25; o.ro = 0.72 + gr * 0.2;
    const nx = Math.abs(((x + off) % 1) - 0.29); if (nx < 0.012 && Math.abs(fy - 0.5) < 0.05) { mul(0.45); o.ro = 0.4; }
  };
};
P.oak_planks = planks([190, 148, 92], 121); P.birch_planks = planks([224, 204, 156], 122); P.pine_planks = planks([128, 90, 56], 123); P.cherry_planks = planks([232, 170, 160], 124);
const leaves = (lo, hi, seed, extra) => () => {
  const w = wo(15, seed, 1), w2 = wo(22, seed + 1, 1), n = fb(4, 3, seed);
  return (x, y, i) => {
    const a = w.d1[i] < 0.5 && w.id[i] > 0.16, b = w2.d1[i] < 0.47 && w2.id[i] > 0.3;
    o.a = a || b ? 1 : 0; const u = a ? w : w2, k = clamp(u.id[i] * 0.7 + (0.5 - u.d1[i]) * 0.7 + (n[i] - 0.5) * 0.5, 0, 1);
    set(lo); mix(hi, k); if (!a) mul(0.72); if (extra && u.id[i] > 0.82) mix(extra, 0.75);
    o.h = a ? 0.9 - u.d1[i] : 0.4 - u.d1[i] * 0.5; o.ro = 0.7;
  };
};
P.oak_leaves = leaves([140, 150, 120], [255, 255, 235], 131); P.birch_leaves = leaves([92, 124, 40], [186, 200, 84], 132, [226, 190, 70]);
P.pine_leaves = leaves([26, 56, 42], [74, 114, 82], 133, [205, 222, 232]); P.cherry_leaves = leaves([214, 112, 152], [255, 196, 218], 134, [255, 236, 244]);
P.cactus = () => { const n = fb(4, 4, 141); return (x, y, i) => { const r = Math.abs(Math.sin(x * Math.PI * 5)); set([62, 122, 50], 0.55 + r * 0.5 + n[i] * 0.15); o.h = r; const sy = (y * 8) % 1, sx = (x * 5) % 1; if (Math.hypot(sx - 0.5, (sy - 0.5) * 0.7) < 0.1) { set([236, 232, 196]); o.h = 1; } }; };
P.cactus_top = () => { const n = fb(4, 4, 142); return (x, y, i) => { const d = Math.hypot(x - 0.5, y - 0.5), r = Math.abs(Math.sin(Math.atan2(y - 0.5, x - 0.5) * 5)); set([90, 150, 66], 0.6 + r * 0.3 * smooth(0, 0.3, d) + n[i] * 0.2); o.h = 0.5 + r * 0.4; }; };
P.shroom_stem = () => { const n = fb(3, 4, 143), q = vn(32, 144); return (x, y, i) => { const g = q[(i % S) + ((y * S * 0.08) | 0) * S]; set([204, 214, 226], 0.7 + g * 0.25 + n[i] * 0.1); o.em = 0.08 + smooth(0.6, 0.9, g) * 0.2; o.h = g; }; };
P.shroom_cap = () => { const n = fb(4, 4, 145), w = wo(4, 146); return (x, y, i) => { set([36, 92, 190], 0.7 + n[i] * 0.5); const s = w.id[i] < 0.6 ? smooth(0.3, 0.22, w.d1[i]) : 0; mix([140, 250, 255], s); o.em = 0.1 + s * 0.9; o.h = 0.4 + s * 0.4 + n[i] * 0.1; o.ro = 0.35; }; };

const oreTex = (base, c, c2, seed, ro = 0.15, em = 0) => () => {
  const b = P[base](), w = wo(6, seed, 0.9), w2 = wo(14, seed + 1), n = vn(3, seed + 2);
  return (x, y, i) => {
    b(x, y, i);
    if (w.id[i] < 0.42 && w.d1[i] < 0.42 - n[i] * 0.1) {
      const f = w2.id[i], k = 1 - w.d1[i] / 0.42; set(c2); mix(c, clamp(f * 1.1 + k * 0.3, 0, 1)); mul(0.8 + f * 0.45);
      if (w2.e[i] < 0.06) mul(0.7); o.h = 0.75 + f * 0.3; o.ro = ro; o.em = em * (0.5 + f * 0.5);
    } else if (w.id[i] < 0.42 && w.d1[i] < 0.5) { mul(0.62); o.h -= 0.2; }
  };
};
P.coal_ore = oreTex('stone', [58, 60, 68], [14, 14, 18], 151, 0.4); P.iron_ore = oreTex('stone', [232, 186, 150], [150, 98, 70], 153, 0.35);
P.gold_ore = oreTex('deepstone', [255, 226, 90], [206, 140, 22], 155, 0.2, 0.06); P.emerald_ore = oreTex('stone', [90, 255, 150], [8, 130, 62], 157, 0.08, 0.1);
P.diamond_ore = oreTex('deepstone', [180, 255, 255], [40, 180, 210], 159, 0.05, 0.14); P.crystal_ore = oreTex('deepstone', [236, 150, 255], [122, 32, 200], 161, 0.06, 0.6);

const bricks = (rows, cols, c, mortar, seed, gap, va, rough = 0.85) => () => {
  const n = fb(6, 5, seed), r = mulberry(seed), ids = Array.from({ length: 64 }, r);
  return (x, y, i) => {
    const ry = y * rows, b = ry | 0, rx = (x + (b % 2 ? 0.5 / cols : 0)) * cols, a = (rx | 0) % cols, fx = rx % 1, fy = ry % 1, gx = (gap * cols) / rows;
    const e = smooth(0, gap, fy) * smooth(1, 1 - gap, fy) * smooth(0, gx, fx) * smooth(1, 1 - gx, fx), id = ids[(b * cols + a) % 64];
    set(mortar, 0.8 + n[i] * 0.4); mix([c[0] * (1 - va / 2 + id * va) * (0.8 + n[i] * 0.4), c[1] * (1 - va / 2 + id * va) * (0.8 + n[i] * 0.4), c[2] * (1 - va / 2 + id * va) * (0.8 + n[i] * 0.4)], smooth(0.25, 0.6, e));
    o.h = e * 0.8 + n[i] * 0.2; o.ro = rough;
  };
};
P.brick = bricks(4, 2, [168, 82, 62], [176, 166, 152], 171, 0.12, 0.35); P.stonebrick = bricks(2, 1, [136, 138, 142], [74, 76, 80], 172, 0.07, 0.12);
P.mossbrick = () => { const b = P.stonebrick(), m = P.moss(), n = fb(4, 4, 173); return (x, y, i) => { b(x, y, i); const k = smooth(0.5, 0.6, n[i] + (o.h < 0.4 ? 0.1 : 0)); if (k > 0) { const a = [o.r, o.g, o.b], h = o.h; m(x, y, i); const c = [o.r, o.g, o.b]; o.r = lerp(a[0], c[0], k); o.g = lerp(a[1], c[1], k); o.b = lerp(a[2], c[2], k); o.h = lerp(h, o.h * 0.4 + 0.6, k); } }; };
P.marble = () => { const n = fb(3, 5, 175), m = fb(5, 4, 176); return (x, y, i) => { const v = Math.abs(n[i] - 0.5) * 2; set([218, 216, 212], 0.94 + m[i] * 0.08); mix([150, 152, 166], smooth(0.09, 0, v) * 0.65); o.h = 0.5; o.ro = 0.16 + m[i] * 0.12; }; };
P.marble_tile = () => { const m = P.marble(); return (x, y, i) => { m(x, y, i); const fx = (x * 2) % 1, fy = (y * 2) % 1, e = smooth(0, 0.05, Math.min(fx, 1 - fx, fy, 1 - fy)); if (((x * 2) | 0) === ((y * 2) | 0)) mul(0.86); mul(0.55 + e * 0.45); o.h = e * 0.6; }; };
P.rooftile = () => { const n = fb(6, 4, 177); return (x, y, i) => { const ry = y * 4, b = ry | 0, fy = ry % 1, fx = ((x + (b % 2) * 0.125) * 4) % 1, cv = Math.sqrt(Math.max(0, 1 - ((fx - 0.5) * 2) ** 2)); const edge = fy > 0.72 + cv * 0.25 ? 0.4 : 1; set([92, 84, 128], (0.6 + cv * 0.35 + n[i] * 0.2) * edge * (0.75 + fy * 0.3)); o.h = (fy * 0.6 + cv * 0.4) * edge; o.ro = 0.6; }; };
P.plate = () => { const n = fb(4, 5, 178), q = vn(64, 179); return (x, y, i) => { const e = Math.min(x, 1 - x, y, 1 - y), k = smooth(0.01, 0.04, e), br = q[((y * S) | 0) * S + ((x * S * 0.05) | 0)]; set([146, 154, 166], (0.8 + br * 0.15 + n[i] * 0.1) * (0.5 + k * 0.5)); o.h = k * 0.5; o.ro = 0.28 + br * 0.15; for (const cx of [0.1, 0.9]) for (const cy of [0.1, 0.9]) { const d = Math.hypot(x - cx, y - cy); if (d < 0.035) { mul(1.15); o.h = 0.9 - d * 8; } } }; };
const gemBlock = (c, seed) => () => { const n = fb(3, 4, seed); return (x, y, i) => { const e = Math.min(x, 1 - x, y, 1 - y), k = smooth(0, 0.07, e), d = ((x + y) * 3) % 1; set(c, (0.72 + k * 0.25 + (d < 0.18 ? 0.12 : 0) + n[i] * 0.1)); o.h = k * 0.7; o.ro = 0.12; o.em = 0.03; }; };
P.goldblock = gemBlock([255, 206, 62], 181); P.diamondblock = gemBlock([110, 236, 240], 182);
P.bookshelf = () => { const p = P.oak_planks(), r = mulberry(5), cs = Array.from({ length: 32 }, () => hex([0x8c2f39, 0x2f5d8c, 0x3c7a46, 0xb98a2f, 0x5d3a78, 0x9a5a34, 0x2c3440][(r() * 7) | 0])), hs = Array.from({ length: 32 }, r); return (x, y, i) => { p(x, y, i); const sh = (y * 2) | 0, fy = (y * 2) % 1; if (fy > 0.12 && fy < 0.92 && x > 0.05 && x < 0.95) { const u = (x - 0.05) / 0.9 * 10, b = (u | 0) + sh * 10, fx = u % 1; if (fy < 0.18 + hs[b] * 0.16) { set([26, 18, 12]); o.h = 0; } else { set(cs[b], 0.6 + Math.sin(fx * 3.14) * 0.5); if (fy > 0.7 && fy < 0.75) mix([236, 204, 120], 0.8); o.h = Math.sin(fx * 3.14) * 0.6; } } }; };
P.hay = () => { const q = vn(64, 185), n = vn(16, 186); return (x, y, i) => { const g = q[(i % S) + ((y * S * 0.1) | 0) * S]; set([216, 178, 62], 0.6 + g * 0.4 + n[i] * 0.15); o.h = g; if (Math.abs(y - 0.25) < 0.035 || Math.abs(y - 0.75) < 0.035) { set([150, 62, 40]); o.h = 0.95; } }; };
const conc = (c) => () => { const m = vn(128, 191), n = fb(4, 3, 192); return (x, y, i) => { set(c, 0.95 + m[i] * 0.06 + (n[i] - 0.5) * 0.06); o.h = m[i] * 0.12; o.ro = 0.72; }; };
for (const [k, h] of Object.entries({ white: 0xe6e9ec, gray: 0x6a7077, black: 0x1d1f26, red: 0xb5302c, orange: 0xe8721a, yellow: 0xf2b91f, green: 0x4f8f2f, cyan: 0x1b93a0, blue: 0x2f4fb0, purple: 0x7333a8, pink: 0xee86ac, brown: 0x6f4526 })) P['con_' + k] = conc(hex(h));
const glass = (c, a) => () => (x, y) => { const e = Math.min(x, 1 - x, y, 1 - y); set(c); o.a = a; o.ro = 0.05; if (e < 0.045) { o.a = 0.85; mul(0.9); o.h = 0.7; } else if (Math.abs(x + y - 0.62) < 0.03 || Math.abs(x + y - 0.72) < 0.012) { set([255, 255, 255]); o.a = a + 0.18; } };
P.glass = glass([214, 234, 242], 0.1); P.glass_red = glass([220, 50, 44], 0.45); P.glass_blue = glass([52, 92, 230], 0.45); P.glass_green = glass([50, 180, 76], 0.45); P.glass_purple = glass([150, 64, 220], 0.45);
const neon = (h) => () => { const c = hex(h); return (x, y) => { const e = Math.min(x, 1 - x, y, 1 - y), b = e < 0.06; set(c); o.em = 1; if (b) { set([30, 32, 40]); o.em = 0; o.h = 0.9; o.ro = 0.4; } else mix([255, 255, 255], smooth(0.2, 0.5, e) * 0.35); }; };
P.neon_cyan = neon(0x18e0ff); P.neon_magenta = neon(0xff2fc0); P.neon_amber = neon(0xff9a1c); P.neon_lime = neon(0x8dff2a);
P.lamp = () => { const w = wo(5, 195), n = fb(4, 3, 196); return (x, y, i) => { set([255, 214, 136]); mix([255, 250, 224], smooth(0.4, 0, w.d1[i])); mul(0.85 + n[i] * 0.2); o.em = 0.75 + smooth(0.4, 0, w.d1[i]) * 0.25; if (w.e[i] < 0.06) { mul(0.62); o.em = 0.35; } }; };
P.geode = () => { const w = wo(6, 197), n = fb(4, 3, 198); return (x, y, i) => { set([118, 62, 190]); mix([214, 158, 255], w.id[i]); mul(0.65 + n[i] * 0.35 + w.e[i] * 0.4); o.h = w.id[i] * 0.7 + w.e[i] * 0.3; o.ro = 0.1; o.em = w.id[i] > 0.75 ? 0.45 : 0.06; }; };

// functional blocks
const framed = (base, c, w = 0.09) => () => { const b = P[base](); return (x, y, i) => { b(x, y, i); const e = Math.min(x, 1 - x, y, 1 - y); if (e < w) { set(c, 0.75 + o.h * 0.4); o.h = 0.95; } else if (e < w + 0.03) mul(0.5); }; };
P.workbench_top = () => { const b = framed('oak_planks', [104, 70, 42])(); return (x, y, i) => { b(x, y, i); if (Math.abs(x - 0.5) < 0.008 || Math.abs(y - 0.5) < 0.008 || Math.abs(x - 0.3) < 0.006 || Math.abs(y - 0.3) < 0.006) mul(0.5); }; };
P.workbench_side = () => { const b = framed('oak_planks', [104, 70, 42])(); return (x, y, i) => { b(x, y, i); if (x > 0.25 && x < 0.32 && y > 0.25 && y < 0.8) { set([120, 82, 50]); o.h = 1; } if (x > 0.18 && x < 0.39 && y > 0.22 && y < 0.34) { set([170, 176, 184]); o.h = 1; o.ro = 0.3; } if (x > 0.58 && x < 0.8 && y > 0.3 && y < 0.3 + (x - 0.58) * 2.2) { set([176, 182, 190]); o.h = 1; o.ro = 0.3; } }; };
P.enchanter_top = () => { const b = P.obsidian(); return (x, y, i) => { b(x, y, i); const d = Math.hypot(x - 0.5, y - 0.5), a = Math.atan2(y - 0.5, x - 0.5); let g = smooth(0.02, 0, Math.abs(d - 0.38)) + smooth(0.015, 0, Math.abs(d - 0.28)); if (d < 0.28) g += smooth(0.03, 0, Math.abs(d * Math.cos(((a + 9.42) % 1.2566) - 0.628) - 0.13)); if (d > 0.29 && d < 0.37 && Math.sin(a * 16) > 0.5) g += 0.6; g = clamp(g, 0, 1); mix([214, 120, 255], g); o.em = g; }; };
P.enchanter_side = () => { const b = P.obsidian(); return (x, y, i) => { b(x, y, i); if (y < 0.14) { set([150, 40, 70], 0.8 + o.h * 0.5); o.ro = 0.8; } const g = smooth(0.03, 0.01, Math.abs(Math.abs(x - 0.5) + Math.abs(y - 0.58) - 0.2)); mix([214, 120, 255], g); o.em = g; }; };
P.forge_top = () => { const b = P.basalt(), l = P.lava(); return (x, y, i) => { const e = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)); if (e < 0.3) l(x, y, i); else { b(x, y, i); mul(1.5); if (e < 0.35) { mix([255, 120, 30], 0.5); o.em = 0.3; } } }; };
P.forge_side = () => { const b = P.stonebrick(), l = P.lava(); return (x, y, i) => { b(x, y, i); mul(0.5); const d = y > 0.5 ? Math.abs(x - 0.5) : Math.hypot(x - 0.5, y - 0.5); if (d < 0.24 && y < 0.82) { l(x, y, i); if (((x * 12) | 0) % 2 === 0 && y > 0.5) { set([30, 30, 34]); o.em = 0; } } else if (d < 0.3 && y < 0.86) { set([96, 98, 106]); o.h = 1; o.ro = 0.35; } }; };
const crate = (base, band, glow) => () => { const b = P[base](); return (x, y, i) => { b(x, y, i); const e = Math.min(x, 1 - x, y, 1 - y); if (e < 0.1 || Math.abs(y - 0.5) < 0.05) { set(band, 0.8 + o.h * 0.3); o.h = 1; o.ro = 0.35; if (e < 0.012) mul(0.5); } const d = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)); if (d < 0.11) { set(glow); o.h = 1; o.ro = 0.2; o.em = 0.75; if (d > 0.085) { mul(0.3); o.em = 0; } } }; };
P.crate_side = crate('oak_planks', [112, 120, 134], [205, 210, 220]); P.crate_top = P.crate_side;
P.goldcrate_side = crate('cherry_planks', [255, 200, 64], [255, 236, 150]); P.goldcrate_top = P.goldcrate_side;
P.crate_uncommon = crate('birch_planks', [58, 140, 66], [110, 255, 120]); P.crate_rare = crate('pine_planks', [44, 104, 190], [90, 190, 255]);
P.crate_epic = crate('cherry_planks', [124, 58, 190], [214, 130, 255]); P.crate_mythic = crate('obsidian', [214, 40, 84], [255, 110, 140]);
P.tnt_side = () => { const n = fb(4, 4, 201); return (x, y, i) => { const r = Math.abs(Math.sin(x * Math.PI * 4)); set([206, 46, 36], 0.55 + r * 0.45 + n[i] * 0.1); o.h = r; if (y > 0.34 && y < 0.66) { set([236, 230, 214], 0.95); o.h = 0.9; const u = (x - 0.14) / 0.72 * 3, k = u | 0, f = u - k, v = (y - 0.4) / 0.2; if (u > 0 && u < 3 && v > 0 && v < 1) { const T = v < 0.25 || (f > 0.36 && f < 0.6), N = f < 0.24 || (f > 0.58 && f < 0.82) || Math.abs(f / 0.82 - v) < 0.14; if (f < 0.84 && f > 0.06 && (k === 1 ? N : T)) set([28, 26, 30]); } } }; };
P.tnt_top = () => (x, y) => { const d = Math.hypot(((x * 4) % 1) - 0.5, ((y * 4) % 1) - 0.5); set([206, 46, 36], d < 0.46 ? 1 : 0.4); o.h = d < 0.46 ? 1 - d : 0; if (Math.hypot(x - 0.5, y - 0.5) < 0.07) set([34, 30, 30]); };
P.jumppad_top = () => { const b = P.plate(); return (x, y, i) => { b(x, y, i); const e = Math.abs(x - 0.5) + 0.0, k = (y + e * 0.9) * 2.5 % 1; if (Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) < 0.4 && k < 0.34) { set([80, 255, 170]); o.em = 0.9; } else mul(0.5); }; };
P.scaffold = () => { const b = P.oak_planks(); return (x, y, i) => { const e = Math.min(x, 1 - x, y, 1 - y), d = Math.min(Math.abs(x - y), Math.abs(1 - x - y)); b(x, y, i); o.a = e < 0.09 || d < 0.05 ? 1 : 0; if (e >= 0.09) mul(0.75); }; };
P.torch = () => (x, y) => { set([126, 90, 52], 0.8 + Math.sin(x * 40) * 0.15); if (y < 0.55) { set([255, 220, 120]); o.em = 1; } else if (y < 0.62) { set([60, 40, 30]); } };

// space, the Underworld, ruins and newer biomes
const veined = (base, c, seed, freq = 4, w = 0.07, em = 0.9) => () => { const b = P[base](), v = wo(freq, seed), n = fb(4, 3, seed); return (x, y, i) => { b(x, y, i); const k = smooth(w, w * 0.2, v.e[i]) * smooth(0.42, 0.56, n[i]); mix(c, k); o.em = Math.max(o.em, k * em); }; };
P.moondust = () => { const n = fb(5, 5, 301), w = wo(4, 302), m = vn(128, 303); return (x, y, i) => { set([176, 178, 188], 0.82 + n[i] * 0.3 + m[i] * 0.06); o.h = n[i] * 0.6 + m[i] * 0.1; if (w.id[i] < 0.4) { const d = w.d1[i] / 0.34; if (d < 1) { mul(0.78 + d * 0.1); o.h -= 0.3 * (1 - d); } else if (d < 1.25) { mul(1.12); o.h += 0.25; } } o.ro = 0.95; }; };
P.moonrock = rock([92, 95, 108], [158, 160, 172], 304, 0.35, 4); P.moonbrick = bricks(4, 2, [168, 172, 186], [92, 96, 112], 305, 0.09, 0.14, 0.6);
P.star_ore = oreTex('moonrock', [255, 250, 190], [226, 170, 40], 306, 0.1, 0.8); P.titan_ore = oreTex('deepstone', [226, 244, 255], [112, 156, 190], 307, 0.12, 0.05);
P.hellstone = rock([82, 26, 26], [150, 58, 46], 308, 0.45, 5); P.hell_ore = oreTex('hellstone', [255, 170, 70], [170, 40, 16], 309, 0.15, 0.6); P.void_ore = oreTex('obsidian', [214, 130, 255], [84, 20, 160], 310, 0.05, 0.7);
P.alienturf_top = () => { const a = vn(64, 311), n = fb(5, 4, 312), w = wo(8, 313); return (x, y, i) => { set([118, 62, 168], 0.55 + a[i] * 0.35 + n[i] * 0.4); const g = w.id[i] < 0.3 ? smooth(0.16, 0.04, w.d1[i]) : 0; mix([120, 255, 170], g); o.em = g * 0.9; o.h = a[i] * 0.6 + g * 0.4; }; };
P.alienturf_side = () => { const d = P.moonrock(), f = P.alienturf_top(), e = fb(10, 3, 314); return (x, y, i) => { d(x, y, i); const k = 0.14 + e[i % S] * 0.26; if (y < k) f(x, y, i); else if (y < k + 0.05) mul(0.6); o.a = 0; }; };
P.alien_stem = bark([30, 78, 92], [78, 168, 160], 315); P.alien_leaves = leaves([26, 128, 120], [120, 255, 196], 316, [255, 130, 230]);
P.alienplate = () => { const b = P.plate(), w = wo(3, 317, 0.4); return (x, y, i) => { b(x, y, i); const g = (o.r + o.g + o.b) / 460; set([46, 84, 92], g); const k = smooth(0.05, 0.015, w.e[i]); mix([90, 255, 190], k); o.em = k * 0.85; }; };
P.alienlight = () => { const n = fb(4, 3, 318); return (x, y, i) => { const d = Math.hypot(x - 0.5, y - 0.5), e = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)); set([90, 255, 150]); mix([230, 255, 230], smooth(0.42, 0.05, d)); mul(0.85 + n[i] * 0.2); o.em = 1; if (e > 0.43) { set([34, 60, 66]); o.em = 0; o.h = 0.9; } }; };
P.hive = () => { const w = wo(5, 319), n = fb(4, 4, 320); return (x, y, i) => { set([92, 52, 84], 0.7 + n[i] * 0.5); const k = smooth(0.34, 0.1, w.d1[i]); mix([170, 84, 120], k * 0.7); const g = w.id[i] < 0.3 ? smooth(0.2, 0.05, w.d1[i]) : 0; mix([180, 255, 90], g); o.em = g * 0.8; o.h = k * 0.8; o.ro = 0.3; if (w.e[i] < 0.07) mul(0.55); }; };
P.hull = () => { const n = fb(4, 4, 321); return (x, y, i) => { const e = Math.min(x, 1 - x, y, 1 - y), m = Math.min(Math.abs(x - 0.5), Math.abs(y - 0.33)); set([212, 218, 228], 0.9 + n[i] * 0.14); o.ro = 0.35; o.h = 0.7; if (e < 0.025 || m < 0.01) { mul(0.55); o.h = 0.2; } if (y > 0.78 && y < 0.86 && x < 0.5) { set([232, 120, 40], 0.9); } }; };
P.solar = () => (x, y) => { const fx = (x * 4) % 1, fy = (y * 4) % 1, e = Math.min(fx, 1 - fx, fy, 1 - fy); set([24, 50, 120], 0.8 + ((fx + fy) % 0.5) * 0.7); o.ro = 0.08; o.h = 0.5; if (e < 0.05) { set([176, 190, 210]); o.h = 0.8; } };
P.soulsand = () => { const b = pebbled([92, 70, 56], [60, 44, 36], 322, 6, 0.4)(), w = wo(3, 323, 0.5); return (x, y, i) => { b(x, y, i); const d = w.d1[i]; if (w.id[i] < 0.6 && d < 0.3) { mul(0.6 + d); o.h -= 0.3; if (d < 0.08) { mix([90, 230, 255], 0.55); o.em = 0.35; } } }; };
P.crimson_top = () => { const a = vn(64, 324), n = fb(5, 4, 325); return (x, y, i) => { set([170, 28, 40], 0.5 + a[i] * 0.45 + n[i] * 0.35); if (a[i] > 0.8) mix([255, 120, 90], 0.5); o.h = a[i]; }; };
P.crimson_side = () => { const d = P.hellstone(), f = P.crimson_top(), e = fb(10, 3, 326); return (x, y, i) => { d(x, y, i); const k = 0.14 + e[i % S] * 0.26; if (y < k) f(x, y, i); else if (y < k + 0.05) mul(0.6); }; };
P.crimson_stem = () => { const b = bark([84, 20, 34], [158, 48, 66], 327)(), q = vn(32, 328); return (x, y, i) => { b(x, y, i); const g = smooth(0.8, 0.92, q[(i % S) + ((y * S * 0.1) | 0) * S]); mix([255, 140, 60], g); o.em = g * 0.7; }; };
P.crimson_cap = () => { const n = fb(4, 4, 329), w = wo(5, 330); return (x, y, i) => { set([140, 16, 30], 0.7 + n[i] * 0.55); const s = w.id[i] < 0.5 ? smooth(0.24, 0.16, w.d1[i]) : 0; mix([255, 190, 90], s); o.em = s * 0.8; o.h = 0.4 + s * 0.4; }; }; P.crimson_planks = planks([150, 52, 66], 331);
P.hellbrick = bricks(4, 2, [96, 30, 38], [34, 10, 14], 332, 0.11, 0.3, 0.7); P.bonebrick = () => { const n = fb(5, 4, 333), q = vn(32, 334); return (x, y, i) => { const g = q[(i % S) + ((y * S * 0.12) | 0) * S], e = Math.min(y % 0.5, 0.5 - (y % 0.5)); set([226, 216, 190], 0.78 + g * 0.18 + n[i] * 0.12); o.h = g * 0.4 + 0.4; if (e < 0.03) { mul(0.62); o.h = 0.1; } }; };
P.riftstone = () => { const b = P.obsidian(), n = fb(3, 4, 335); return (x, y, i) => { b(x, y, i); const d = Math.hypot(x - 0.5, y - 0.5), a = Math.atan2(y - 0.5, x - 0.5), k = smooth(0.25, 0.9, Math.sin(a * 3 + d * 26 + n[i] * 3) * 0.5 + 0.5) * smooth(0.46, 0.34, d); set([30, 14, 48]); mix([255, 80, 160], k); mix([255, 220, 160], smooth(0.12, 0, d)); o.em = Math.max(k, smooth(0.16, 0, d)); if (d > 0.44) { set([52, 44, 66]); o.h = 0.9; } }; };
P.hellgate = () => { const n = fb(3, 5, 336), w = wo(4, 337); return (x, y, i) => { const v = clamp(n[i] * 1.3 - 0.15 + w.d1[i] * 0.3, 0, 1); set([90, 6, 60]); mix([255, 50, 110], smooth(0.3, 0.65, v)); mix([255, 210, 180], smooth(0.68, 0.95, v)); o.em = 0.5 + v * 0.5; }; }; P.crumble = veined('bedrock', [255, 80, 60], 338, 4, 0.12, 0.9);
P.rustplate = () => { const b = P.plate(), n = fb(4, 5, 340); return (x, y, i) => { b(x, y, i); const k = smooth(0.4, 0.6, n[i]); mul(0.8); mix([140, 72, 34], k * 0.85); o.ro = 0.3 + k * 0.6; }; };
P.scrapheap = () => { const w = wo(5, 341, 1), n = fb(6, 4, 342); const cs = [[150, 84, 44], [120, 128, 140], [84, 90, 100], [168, 120, 60], [70, 104, 122]]; return (x, y, i) => { const id = w.id[i]; set(cs[(id * 5) | 0], 0.55 + n[i] * 0.6 + ((id * 50) % 1) * 0.25); o.h = ((id * 31) % 1) * 0.8 + w.e[i] * 0.2; o.ro = 0.45; if (w.e[i] < 0.07) { mul(0.3); o.h = 0; } else if (((x * 40 + y * 17 * id) | 0) % 5 === 0) mul(0.85); }; };
P.asphalt = pebbled([58, 60, 64], [86, 88, 92], 343, 16, 0.45); P.crackcon = () => { const b = conc([148, 148, 146])(), w = wo(3, 344), n = fb(5, 4, 345); return (x, y, i) => { b(x, y, i); mul(0.8 + n[i] * 0.3); const c = smooth(0.05, 0.01, w.e[i]) * smooth(0.35, 0.5, n[i]); mul(1 - c * 0.7); o.h -= c * 0.5; if (n[i] > 0.66) mix([86, 104, 60], 0.35); }; };
P.barrel = () => { const n = fb(4, 4, 346); return (x, y, i) => { const r = Math.sin(x * Math.PI); set([92, 110, 40], 0.5 + r * 0.55 + n[i] * 0.12); o.h = r; o.ro = 0.4; if (Math.abs(y - 0.06) < 0.04 || Math.abs(y - 0.94) < 0.04 || Math.abs(y - 0.5) < 0.02) { mul(0.6); o.h = 1; } const d = Math.hypot(x - 0.5, y - 0.28), a = Math.atan2(y - 0.28, x - 0.5); if (d < 0.16) { set([240, 210, 40]); if (d < 0.03 || (d > 0.05 && Math.sin(a * 3) > 0)) set([24, 24, 20]); } if (y > 0.62 && y < 0.62 + n[i] * 0.3 && x > 0.2 && x < 0.8) { set([140, 255, 60]); o.em = 0.8; } }; };
P.barrel_top = () => (x, y) => { const d = Math.hypot(x - 0.5, y - 0.5); set([92, 110, 40], d > 0.44 ? 0.5 : 0.9); if (d < 0.36) { set([140, 255, 60], 0.8 + Math.sin(d * 50) * 0.15); o.em = 0.8; } };
P.maple_leaves = leaves([150, 44, 18], [255, 150, 44], 347, [255, 214, 70]); P.redwood_log = bark([84, 36, 24], [158, 82, 54], 348); P.redwood_logtop = rings([196, 112, 78], [96, 46, 32], 349); P.redwood_planks = planks([166, 82, 56], 350);
P.deadlog = bark([66, 62, 62], [128, 122, 116], 351); P.duskgrass_top = () => { const f = P.grass_top(); return (x, y, i) => { f(x, y, i); const v = o.r / 235; set([92, 88, 108], v); }; };
P.duskgrass_side = () => { const d = P.dirt(), f = P.duskgrass_top(), e = fb(10, 3, 352); return (x, y, i) => { d(x, y, i); mul(0.75); const k = 0.14 + e[i % S] * 0.24; if (y < k) f(x, y, i); else if (y < k + 0.05) mul(0.6); }; };
P.salt = () => { const n = fb(4, 4, 353), w = wo(4, 354, 0.9); return (x, y, i) => { set([238, 232, 226], 0.88 + n[i] * 0.14); const c = smooth(0.1, 0.02, w.e[i]); mix([255, 255, 255], c); o.h = n[i] * 0.3 + c * 0.6; o.ro = 0.6; }; };
P.wasteland = () => { const w = wo(4, 355, 0.95), n = fb(5, 5, 356); return (x, y, i) => { set([150, 126, 92], 0.7 + n[i] * 0.4 + w.id[i] * 0.12); const c = smooth(0.09, 0.02, w.e[i]); mul(1 - c * 0.6); o.h = 0.7 - c * 0.7 + n[i] * 0.2; o.ro = 0.95; }; };
P.prism = () => { const w = wo(4, 357), n = fb(4, 3, 358); return (x, y, i) => { set([70, 170, 232]); mix([224, 250, 255], w.id[i]); mul(0.65 + n[i] * 0.35 + w.e[i] * 0.45); o.h = w.id[i] * 0.7 + w.e[i] * 0.3; o.ro = 0.05; o.em = w.id[i] > 0.6 ? 0.5 : 0.14; }; };

// plants: blades drawn into a mask
const sprite = (fn) => () => { const img = new Float32Array(S * S * 5); const dot = (x, y, r, c, em = 0) => { const X = x * S, Y = y * S, R = r * S; for (let j = Math.max(0, Y - R | 0); j <= Math.min(S - 1, Y + R); j++) for (let i = Math.max(0, X - R | 0); i <= Math.min(S - 1, X + R); i++) if (Math.hypot(i - X, j - Y) <= R) { const k = (j * S + i) * 5; img[k] = c[0]; img[k + 1] = c[1]; img[k + 2] = c[2]; img[k + 3] = 1; img[k + 4] = em; } };
  const blade = (x0, h, bend, w, c0, c1, y0 = 1) => { for (let t = 0; t <= 1; t += 0.5 / S) { const m = (q) => lerp(c0[q], c1[q], t); dot(x0 + bend * t * t, y0 - h * t, w * (1 - t * 0.85), [m(0), m(1), m(2)]); } };
  fn(dot, blade, mulberry(fn.toString().length)); return (x, y, i) => { const k = i * 5; o.r = img[k]; o.g = img[k + 1]; o.b = img[k + 2]; o.a = img[k + 3]; o.em = img[k + 4]; o.ro = 0.8; }; };
P.tallgrass = sprite((d, b, r) => { for (let i = 0; i < 26; i++) b(0.06 + r() * 0.88, 0.4 + r() * 0.52, (r() - 0.5) * 0.4, 0.014 + r() * 0.01, [120, 128, 100], [215 + r() * 40, 235, 190]); });
P.fern = sprite((d, b, r) => { for (let i = 0; i < 7; i++) { const x = 0.5 + (i - 3) * 0.03, bd = (i - 3) * 0.14, h = 0.85 - Math.abs(i - 3) * 0.14; b(x, h, bd, 0.014, [110, 120, 90], [210, 240, 190]); for (let t = 0.2; t < 1; t += 0.07) for (const s of [-1, 1]) b(x + bd * t * t, 0.07 * (1.3 - t), s * 0.09 * (1.2 - t), 0.011, [150, 165, 125], [220, 245, 195], 1 - h * t); } });
const flower = (c, c2, n) => sprite((d, b, r) => { b(0.5, 0.62, 0.02, 0.02, [52, 92, 34], [88, 146, 56]); b(0.5, 0.3, 0.2, 0.03, [52, 92, 34], [98, 158, 66]); b(0.5, 0.26, -0.2, 0.03, [52, 92, 34], [98, 158, 66]); for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; for (let t = 0.03; t < 0.14; t += 0.01) d(0.52 + Math.cos(a) * t, 0.34 + Math.sin(a) * t, 0.04, [c[0] * (0.7 + t * 2.4), c[1] * (0.7 + t * 2.4), c[2] * (0.7 + t * 2.4)]); } d(0.52, 0.34, 0.045, c2); });
P.flower_red = flower([236, 44, 40], [40, 24, 30], 5); P.flower_yellow = flower([255, 206, 40], [126, 72, 24], 9); P.flower_blue = flower([92, 120, 255], [248, 232, 140], 6);
P.deadbush = sprite((d, b, r) => { for (let i = 0; i < 12; i++) { const h = 0.3 + r() * 0.5, bd = (r() - 0.5) * 0.9; b(0.5, h, bd, 0.016, [92, 62, 36], [158, 118, 70]); b(0.5 + bd * 0.36, h * 0.4, (r() - 0.5) * 0.4, 0.01, [110, 76, 44], [168, 128, 80], 1 - h * 0.6); } });
P.reeds = sprite((d, b, r) => { for (let i = 0; i < 9; i++) { const x = 0.12 + i * 0.095; b(x, 1, (r() - 0.5) * 0.06, 0.03, [88, 122, 50], [136, 168, 76]); for (let y = 0.1; y < 1; y += 0.25) d(x, y, 0.022, [180, 196, 110]); } });
const shroom = (cap, spot, em) => sprite((d, b) => { for (const [x, h, s] of [[0.5, 0.42, 1], [0.27, 0.24, 0.62], [0.74, 0.2, 0.55]]) { b(x, h, 0, 0.05 * s, [214, 204, 186], [238, 232, 220]); for (let t = -1; t <= 1; t += 0.02) for (let k = 0; k < Math.sqrt(1 - t * t); k += 0.08) d(x + t * 0.2 * s, 1 - h - k * 0.17 * s, 0.018, [cap[0] * (0.7 + k * 0.4), cap[1] * (0.7 + k * 0.4), cap[2] * (0.7 + k * 0.4)], em * 0.7); for (const [a, c] of [[-0.09, 0.06], [0.07, 0.1], [0, 0.03]]) d(x + a * s, 1 - h - c * s, 0.022 * s, spot, em); } });
P.mushroom = shroom([196, 52, 40], [246, 236, 226], 0); P.glowshroom = shroom([44, 150, 230], [190, 255, 255], 1);
P.crystal_bud = sprite((d, b, r) => { for (let i = 0; i < 9; i++) { const x = 0.2 + r() * 0.6, h = 0.3 + r() * 0.55, bd = (x - 0.5) * 0.7; for (let t = 0; t < 1; t += 0.008) { const w = 0.05 * (t < 0.8 ? 1 : (1 - t) * 5); d(x + bd * t - w * 0.4, 1 - h * t, w * 0.6, [168, 88, 236], 0.45); d(x + bd * t + w * 0.4, 1 - h * t, w * 0.5, [238, 190, 255], 0.85); } } });
P.berrybush = sprite((d, b, r) => { for (let i = 0; i < 150; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.38, g = 0.6 + r() * 0.6; d(0.5 + Math.cos(a) * q, 0.62 + Math.sin(a) * q * 0.9, 0.035, [52 * g, 112 * g, 44 * g]); } for (let i = 0; i < 16; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.33, X = 0.5 + Math.cos(a) * q, Y = 0.62 + Math.sin(a) * q * 0.9; d(X, Y, 0.03, [178, 24, 56]); d(X - 0.008, Y - 0.01, 0.01, [255, 150, 170]); } });

const flame = (c0, c1, c2) => sprite((d, b, r) => { for (let i = 0; i < 15; i++) { const x = 0.08 + i * 0.06, h = 0.45 + r() * 0.5, bd = (r() - 0.5) * 0.2; for (let t = 0; t < 1; t += 0.012) { const c = t < 0.35 ? c0 : t < 0.7 ? c1 : c2; d(x + Math.sin(t * 6 + i) * 0.03 + bd * t, 1 - h * t, 0.055 * (1 - t) + 0.006, c, 1); } } });
P.fire = flame([255, 240, 150], [255, 150, 30], [226, 50, 12]); P.soulfire = flame([220, 255, 255], [70, 210, 255], [20, 90, 220]);
P.bloodvine = sprite((d, b, r) => { for (let i = 0; i < 14; i++) b(0.1 + r() * 0.8, 0.3 + r() * 0.6, (r() - 0.5) * 0.5, 0.02, [90, 10, 24], [222, 52, 60]); });
P.lavender = sprite((d, b, r) => { for (let i = 0; i < 11; i++) { const x = 0.1 + r() * 0.8, h = 0.55 + r() * 0.35, bd = (r() - 0.5) * 0.2; b(x, h, bd, 0.012, [70, 104, 52], [124, 160, 84]); for (let t = 0.55; t < 1; t += 0.05) for (const s of [-1, 1]) d(x + bd * t * t + s * 0.018, 1 - h * t, 0.021, [140 + t * 50, 92 + t * 40, 220]); } });
P.alienbulb = sprite((d, b, r) => { for (const [x, h, s] of [[0.5, 0.6, 1], [0.24, 0.36, 0.7], [0.77, 0.42, 0.75]]) { b(x, h, 0.04, 0.03 * s, [30, 90, 90], [70, 190, 160]); for (let q = 1; q > 0; q -= 0.1) d(x + 0.04, 1 - h - 0.04, 0.12 * s * q, [255 - q * 120, 255 - q * 20, 190 - q * 40], 1 - q * 0.3); } });
P.cobweb = sprite((d) => { for (let a = 0; a < 8; a++) for (let t = 0; t < 0.62; t += 0.006) d(0.5 + Math.cos(a * 0.785) * t, 0.5 + Math.sin(a * 0.785) * t, 0.007, [226, 230, 236]); for (const R of [0.12, 0.24, 0.36, 0.47]) for (let a = 0; a < 6.283; a += 0.012) { const q = Math.abs(((a % 0.785) / 0.785) - 0.5) * 2, k = R * (0.86 + q * 0.14); d(0.5 + Math.cos(a) * k, 0.5 + Math.sin(a) * k, 0.006, [214, 218, 226]); } });

// Which textures keep alpha as transparency (the rest use it as a tint mask).
export function buildTextures(size, aniso) {
  S = size; cache.clear();
  const n = TEX.length, col = new Uint8Array(S * S * 4 * n), nrm = new Uint8Array(S * S * 4 * n), H = new Float32Array(S * S);
  for (let l = 0; l < n; l++) {
    const f = (P[TEX[l]] ?? P.stone)(), off = l * S * S * 4;
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
      o.a = 1; o.h = 0.5; o.ro = 0.9; o.em = 0;
      f((x + 0.5) / S, (y + 0.5) / S, i);
      const j = off + i * 4; H[i] = o.h;
      col[j] = clamp(o.r, 0, 255); col[j + 1] = clamp(o.g, 0, 255); col[j + 2] = clamp(o.b, 0, 255); col[j + 3] = clamp(o.a, 0, 1) * 255;
      nrm[j + 2] = clamp(o.ro, 0.03, 1) * 255; nrm[j + 3] = clamp(o.em, 0, 1) * 255;
    }
    // give fully transparent texels the average colour so mipmaps have no dark fringe
    let ar = 0, ag = 0, ab = 0, an = 0;
    for (let j = off, e = off + S * S * 4; j < e; j += 4) if (col[j + 3] > 128) { ar += col[j]; ag += col[j + 1]; ab += col[j + 2]; an++; }
    if (an) for (let j = off, e = off + S * S * 4; j < e; j += 4) if (col[j + 3] === 0 && col[j] + col[j + 1] + col[j + 2] === 0) { col[j] = ar / an; col[j + 1] = ag / an; col[j + 2] = ab / an; }
    const k = 2.2 * (S / 128), M = S - 1;
    for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
      const dx = (H[y * S + ((x - 1) & M)] - H[y * S + ((x + 1) & M)]) * k, dy = (H[((y - 1) & M) * S + x] - H[((y + 1) & M) * S + x]) * k, q = 1 / Math.hypot(dx, dy, 1), j = off + i * 4;
      nrm[j] = (dx * q * 0.5 + 0.5) * 255; nrm[j + 1] = (dy * q * 0.5 + 0.5) * 255;
    }
  }
  const mk = (d, srgb) => {
    const t = new THREE.DataArrayTexture(d, S, S, n);
    t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  cache.clear();
  return { size: S, color: mk(col, true), normal: mk(nrm, false), pixels: col };
}

// Isometric block icon for the inventory.
const iconCache = new Map();
export function blockIcon(id, tex) {
  if (iconCache.has(id)) return iconCache.get(id);
  const b = BLOCKS[id], s = tex.size, c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), tint = b.tint ? (b.tint === 'leaf' ? [92, 142, 52] : [122, 178, 72]) : null;
  const face = (layer, shade) => {
    const t = document.createElement('canvas'); t.width = t.height = s; const q = t.getContext('2d'), im = q.createImageData(s, s);
    im.data.set(tex.pixels.subarray(layer * s * s * 4, (layer + 1) * s * s * 4));
    const d = im.data, solid = b.pass === 'solid';
    for (let i = 0; i < d.length; i += 4) { if (tint && (!solid || d[i + 3] > 128)) { d[i] *= tint[0] / 255; d[i + 1] *= tint[1] / 255; d[i + 2] *= tint[2] / 255; } d[i] *= shade; d[i + 1] *= shade; d[i + 2] *= shade; if (solid) d[i + 3] = 255; }
    q.putImageData(im, 0, 0); return t;
  };
  if (b.shape === SHAPE.CROSS) g.drawImage(face(b.tex[0], 1), 2, 2, 60, 60);
  else if (b.shape === SHAPE.TORCH) { g.drawImage(face(b.tex[0], 1), 0, 0, s, s, 26, 8, 12, 50); }
  else {
    const u = 27 / s, top = face(b.tex[2], 1.08), l = face(b.tex[4], 0.78), r = face(b.tex[0], 0.58);
    const cube = (x, y, h) => {
      g.setTransform(u, u * 0.5, -u, u * 0.5, x, y); g.drawImage(top, 0, 0);
      g.setTransform(u, u * 0.5, 0, u * 1.1 * h, x - 27, y + 13.5); g.drawImage(l, 0, 0, s, s, 0, 0, s, s);
      g.setTransform(u, -u * 0.5, 0, u * 1.1 * h, x, y + 27); g.drawImage(r, 0, 0, s, s, 0, 0, s, s);
    };
    if (b.shape === SHAPE.SLAB) cube(32, 18, 0.5);
    else if (b.shape >= 4 && b.shape <= 7) { cube(32, 18, 0.5); g.setTransform(u, u * 0.5, -u * 0.5, u * 0.25, 32, 4); g.drawImage(top, 0, 0); g.setTransform(u, u * 0.5, 0, u * 0.55, 18.5, 10.7); g.drawImage(l, 0, 0); g.setTransform(u * 0.5, -u * 0.25, 0, u * 0.55, 45.5, 24.2); g.drawImage(r, 0, 0); }
    else cube(32, 4, 1);
  }
  const url = c.toDataURL(); iconCache.set(id, url); return url;
}
