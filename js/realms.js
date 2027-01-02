// Space (floating moon islands at x = +DIM) and the Underworld (one huge cavern at x = -DIM).
import { B, CH, WH, OPAQUE } from './blocks.js';
import { BI, DIM, LAVA_Y, dimOf, toDim } from './biomes.js';
import { clamp, hash3, lerp, mulberry, rand3, smooth } from './noise.js';

const ix = (x, y, z) => (y << 8) | (z << 4) | x;
export const realms = {
  /** Smoothly interpolated 3D noise for one chunk: fn(wx, wy, wz) is sampled every 4 blocks. */
  lattice(ox, oz, fn) {
    const nx = 5, ny = WH / 4 + 1, F = new Float32Array(nx * nx * ny); for (let y = 0; y < ny; y++) for (let z = 0; z < nx; z++) for (let x = 0; x < nx; x++) F[(y * nx + z) * nx + x] = fn(ox + x * 4, y * 4, oz + z * 4);
    return (x, y, z) => { const i = ((y >> 2) * nx + (z >> 2)) * nx + (x >> 2), fx = (x & 3) / 4, fy = (y & 3) / 4, fz = (z & 3) / 4, e = (k) => lerp(lerp(F[k], F[k + 1], fx), lerp(F[k + nx], F[k + nx + 1], fx), fz); return lerp(e(i), e(i + nx * nx), fy); };
  },
  /** Bowl-shaped dents with a raised rim, spread over the moon. */
  craters(x, z) {
    const C = 26, cx = Math.floor(x / C), cz = Math.floor(z / C); let s = 0;
    for (let a = cx - 1; a <= cx + 1; a++) for (let b = cz - 1; b <= cz + 1; b++) { const q = hash3(this.seed, a, 611, b); if ((q & 255) > 150) continue; const R = 3 + ((q >> 8) & 255) / 255 * 7, d = Math.hypot(x - (a + ((q >> 16) & 15) / 15) * C, z - (b + ((q >> 20) & 15) / 15) * C) / R; if (d < 1) s -= (1 - d * d) * R * 0.5; else if (d < 1.35) s += (1.35 - d) * 4; }
    return clamp(s, -7, 2);
  },
  spaceCol(x, z) {
    const d = Math.hypot(x - DIM, z), n = Math.max(this.sky.n2(x / 120, z / 120) * 0.72 + this.hill.n2(x / 40, z / 40) * 0.28 - 0.02, smooth(85, 45, d) * 0.5), v = this.temp.n2(x / 170, z / 170); if (n <= 0) return { h: 0, b: BI.VOID, temp: 0, hum: 0, weird: 0, crater: 0, mh: 0, rw: 0, dim: 1 };
    const b = d > 60 && v > 0.16 ? BI.ALIEN : d > 60 && v < -0.34 ? BI.SHATTER : BI.MOON; let s = 60 + this.hill.fbm(x / 110, z / 110, 3) * 11 - smooth(0.14, 0, n) * 5; if (b === BI.SHATTER) s += Math.max(0, this.det.n2(x / 9, z / 9)) * 7; else s += this.craters(x, z); s = Math.round(s);
    return { h: s, lo: Math.round(Math.max(6, s - 3 - Math.min(n * 85, 34) - this.det.n2(x / 6, z / 6) * 2)), b, temp: 0, hum: 0, weird: 0, crater: 0, mh: 0, rw: 0, dim: 1 };
  },
  hellCol(x, z) {
    const t = this.temp.n2(x / 190, z / 190), u = this.hum.n2(x / 190, z / 190), b = t > 0.28 ? BI.CRIMSON : t < -0.3 ? BI.SOUL : u > 0.3 ? BI.SPIRES : u < -0.32 ? BI.BONE : BI.EMBER;
    let f = 23.5 + this.hill.fbm(x / 85, z / 85, 4) * 19; if (b === BI.SOUL) f = lerp(f, 23, 0.6); if (b === BI.SPIRES) { const q = rand3(this.seed, x >> 1, 77, z >> 1); if (this.det.n2(x / 15, z / 15) > 0.1) f += q * 15; }
    return { h: clamp(Math.round(f), 6, 60), lo: Math.round(103 + this.mnt.fbm(x / 70, z / 70, 3) * 13), b, temp: 0, hum: 0, weird: 0, crater: 0, mh: 0, rw: 0, dim: -1 };
  },

  realmChunk(cx, cz, dim) {
    const data = new Uint8Array(CH * CH * WH), tint = new Uint8Array(CH * CH * 3).fill(200), bio = new Uint8Array(CH * CH), ox = cx * CH, oz = cz * CH, cols = [];
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) { const c = this.column(ox + x, oz + z); cols.push(c); bio[z * 16 + x] = c.b; }
    (dim > 0 ? this.moonGround : this.hellGround).call(this, data, cols, ox, oz);
    const list = dim > 0 ? [[3, B.star_ore, 24, 76, 4], [3, B.titan_ore, 20, 70, 5], [0.4, B.void_ore, 10, 50, 3], [2, B.prism, 20, 70, 6], [2, B.iron_ore, 20, 70, 6]] : [[5, B.hell_ore, 5, 118, 4], [4, B.gold_ore, 5, 118, 7], [0.7, B.void_ore, 4, 118, 3], [2, B.crystal_ore, 5, 118, 4], [3, B.magma, 5, 118, 10], [2, B.titan_ore, 5, 40, 4]];
    this.veins(data, mulberry(hash3(this.seed, cx, 55, cz)), list, dim > 0 ? [B.moonrock] : [B.hellstone, B.basalt]);
    if (dim > 0) this.asteroids(data, ox, oz); this.structures(data, cx, cz); this.trees(data, ox, oz); this.realmPlants(data, cols, ox, oz); return { data, tint, bio };
  },
  veins(data, r, list, hosts) {
    for (const [n, id, y0, y1, size] of list) for (let k = n < 1 ? (r() < n ? 0 : 1) : 0; k < n; k++) { let x = r() * 16, y = y0 + r() * (y1 - y0), z = r() * 16; const len = size * (0.6 + r() * 0.8); for (let j = 0; j < len; j++) { const X = x | 0, Y = y | 0, Z = z | 0; if (X >= 0 && X < 16 && Z >= 0 && Z < 16 && Y > 2 && Y < WH) { const i = ix(X, Y, Z); if (hosts.includes(data[i])) data[i] = id; } x += r() * 2 - 1; y += r() * 2 - 1; z += r() * 2 - 1; } }
  },
  moonGround(data, cols, ox, oz) {
    const cave = this.lattice(ox, oz, (x, y, z) => Math.hypot(this.cavA.n3(x / 40, y / 26, z / 40), this.cavB.n3(x / 40, y / 26, z / 40)));
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) { const c = cols[z * 16 + x]; if (c.b === BI.VOID) continue; const r = rand3(this.seed, ox + x, 1, oz + z);
      for (let y = c.lo; y <= c.h; y++) { if (cave(x, y, z) < 0.1 && y < c.h + 1) continue; const d = c.h - y; data[ix(x, y, z)] = c.b === BI.ALIEN ? (d === 0 ? B.alienturf : d < 2 ? B.moondust : B.moonrock) : c.b === BI.SHATTER ? (d < 2 && r < 0.3 ? B.prism : B.moonrock) : d < 2 ? B.moondust : B.moonrock; }
      if (r > 0.9994) data[ix(x, c.h + 1, z)] = this.crateAt(ox + x, c.h + 1, oz + z, 'good');
    }
  },
  /** Loose rocks high above the islands, with the good ores inside. */
  asteroids(data, ox, oz) {
    const C = 34; for (let a = Math.floor((ox - 8) / C); a <= Math.floor((ox + 24) / C); a++) for (let b = Math.floor((oz - 8) / C); b <= Math.floor((oz + 24) / C); b++) {
      const r = mulberry(hash3(this.seed, a, 733, b)); if (r() > 0.55) continue; const X = (a + r()) * C, Z = (b + r()) * C, Y = 86 + r() * 26, R = 2 + r() * 3, core = [B.star_ore, B.star_ore, B.titan_ore, B.prism, B.void_ore][(r() * 5) | 0];
      for (let y = Math.ceil(Y - R); y <= Y + R; y++) for (let z = Math.max(oz, Math.ceil(Z - R)); z <= Math.min(oz + 15, Z + R); z++) for (let x = Math.max(ox, Math.ceil(X - R)); x <= Math.min(ox + 15, X + R); x++) { const d = Math.hypot(x - X, y - Y, z - Z) + rand3(this.seed, x, y, z) * 0.9; if (d < R) data[ix(x - ox, y, z - oz)] = d < R * 0.5 ? core : B.moonrock; }
    }
  },
  hellGround(data, cols, ox, oz) {
    const shelf = this.lattice(ox, oz, (x, y, z) => this.cavC.n3(x / 52, y / 24, z / 52) + this.cavC.n3(x / 18, y / 14, z / 18) * 0.25);
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const c = cols[z * 16 + x], wx = ox + x, wz = oz + z, r = rand3(this.seed, wx, 1, wz), top = c.b === BI.SOUL ? B.soulsand : c.b === BI.CRIMSON ? B.crimson : c.b === BI.SPIRES ? B.basalt : c.b === BI.BONE ? (r < 0.12 ? B.bonebrick : B.ash) : r < 0.04 ? B.magma : B.hellstone, sub = c.b === BI.SOUL || c.b === BI.BONE ? top === B.bonebrick ? B.ash : top : c.b === BI.SPIRES ? B.basalt : B.hellstone;
      for (let y = 0; y < WH; y++) {
        let b = 0; if (y === 0 || y === WH - 1 || (y < 3 && r < 0.5)) b = B.bedrock; else if (y <= c.h) b = y === c.h ? (c.h <= LAVA_Y ? B.hellstone : top) : c.h - y < 4 ? sub : B.hellstone; else if (y <= LAVA_Y) b = B.lava; else if (y >= c.lo) b = y < c.lo + 2 && r < 0.05 ? B.magma : B.hellstone;
        else if (y > c.h + 13 && y < c.lo - 7 && shelf(x, y, z) > 0.5) b = B.hellstone; if (b) data[ix(x, y, z)] = b;
      }
      if (r > 0.99965) for (let y = c.lo - 1; y > c.h && !data[ix(x, y, z)]; y--) data[ix(x, y, z)] = B.lava; // lava falls
      else if (r > 0.992 && data[ix(x, c.lo - 1, z)] === 0) { const n = 1 + ((r * 1e5) % 3 | 0); for (let k = 1; k <= n; k++) data[ix(x, c.lo - k, z)] = B.lamp; }
      for (let y = LAVA_Y + 1; y < 92; y++) { const i = ix(x, y, z); if (data[i] && data[i + 256] === 0 && OPAQUE[data[i]] && y !== c.h) { const q = rand3(this.seed, wx, y + 900, wz); if (c.b === BI.CRIMSON) data[i] = B.crimson; if (q > 0.9984) data[i + 256] = this.crateAt(wx, y + 1, wz, 'deep'); else if (q < 0.012) data[i + 256] = B.fire; } }
      if (c.h > LAVA_Y && r > 0.9985 && r < 0.9989) data[ix(x, c.h + 1, z)] = this.crateAt(wx, c.h + 1, wz, 'deep');
    }
    const q = mulberry(hash3(this.seed, ox, 417, oz)); if (q() < 0.075) { const x = 4 + ((q() * 8) | 0), z = 4 + ((q() * 8) | 0), c = cols[z * 16 + x]; if (c.h > LAVA_Y) this.riftPad(data, x, c.h, z); } // small ways home
  },
  riftPad(data, x, y, z) { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const e = Math.abs(a) === 2 && Math.abs(b) === 2; for (let k = -2; k <= 4; k++) data[ix(x + a, y + k, z + b)] = k > 0 ? (e && k < 3 ? B.obsidian : e && k === 3 ? B.lamp : 0) : a || b ? B.obsidian : k ? B.obsidian : B.riftstone; } },
  realmPlants(data, cols, ox, oz) {
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) { const c = cols[z * 16 + x]; if (c.b === BI.VOID) continue; const i = ix(x, c.h, z), g = data[i], r = rand3(this.seed, ox + x, 40, oz + z); if (data[i + 256] !== 0) continue;
      const b = g === B.alienturf ? (r < 0.035 ? B.alienbulb : 0) : g === B.crimson ? (r < 0.16 ? B.bloodvine : r < 0.165 ? B.fire : 0) : g === B.soulsand ? (r < 0.014 ? B.soulfire : 0) : g === B.hellstone || g === B.magma ? (r < 0.018 ? B.fire : 0) : g === B.ash ? (r < 0.01 ? B.deadbush : 0) : g === B.prism ? (r < 0.08 ? B.crystal_bud : 0) : 0; if (b) data[i + 256] = b; }
  },
  /** Where to appear in realm `dim`, close to the same place: [x, y, z] of the feet. Space drops you in from above. */
  spot(x, z, dim) {
    x = Math.floor(toDim(x, dim)); z = Math.floor(z); const ok = (a, b) => { const c = this.column(a, b); return dim > 0 ? c.b !== BI.VOID : dim < 0 ? c.h > LAVA_Y + 1 && this.column(a + 1, b).h > LAVA_Y && this.column(a - 1, b).h > LAVA_Y : true; };
    for (let R = 0; R < 400; R += 3) { const n = Math.max(1, Math.ceil(R / 1.5)); for (let k = 0; k < n; k++) { const t = (k / n) * 6.283, a = Math.round(x + Math.cos(t) * R), b = Math.round(z + Math.sin(t) * R); if (dimOf(a) === dim && ok(a, b)) return [a + 0.5, dim > 0 ? 122 : this.column(a, b).h + 1, b + 0.5]; } } return [x + 0.5, 122, z + 0.5];
  },

  realmType(c, t) { return c.dim > 0 ? (c.b === BI.VOID ? (t < 0.45 ? 'station' : null) : t < 0.28 ? 'ufo' : t < 0.48 ? 'moonbase' : t < 0.7 ? 'hivedome' : t < 0.85 ? 'monolith' : 'station') : c.h <= LAVA_Y ? 'fortress' : t < 0.2 ? 'fortress' : t < 0.5 ? 'ribs' : t < 0.78 ? 'altar' : 'obelisk'; },
  realmSize: { ufo: 13, moonbase: 17, hivedome: 14, monolith: 7, station: 24, fortress: 28, ribs: 17, altar: 8, obelisk: 7 },

  ufo(s, set, box, r) {
    const { x, z } = s, y = s.y + 2, tx = (r() - 0.5) * 0.5, tz = (r() - 0.5) * 0.5; for (let a = -11; a <= 11; a++) for (let b = -11; b <= 11; b++) { const d = Math.hypot(a, b); if (d > 11.3) continue; const t = Math.sqrt(1 - (d / 11.4) ** 2) * 3.4, o = Math.round(a * tx + b * tz); for (let k = -4; k <= 4; k++) { const e = Math.abs(k) / Math.max(0.6, t); if (e > 1) continue; const skin = Math.abs(k) + 1 > t || d > 9.6; set(x + a, y + k + o, z + b, rand3(s.seed, a, k, b) < 0.05 ? 0 : !skin ? 0 : d > 10.3 && (a + b) % 3 === 0 ? B.alienlight : B.alienplate); } if (d < 4.6) for (let k = 2; k <= 6; k++) { const q = Math.hypot(d, (k - 2) * 1.1); if (q < 4.7) set(x + a, y + k + o, z + b, q > 3.6 ? (rand3(s.seed, a, k, b) < 0.15 ? 0 : B.glass_green) : 0); } if (d < 8) set(x + a, y - 2 + o, z + b, B.alienplate); }
    box(x - 1, y - 1, z - 12, x + 1, y + 1, z - 8, 0); box(x - 1, y - 2, z - 1, x + 1, y - 2, z + 1, B.alienlight); set(x + 3, y - 1 + Math.round(3 * tx + 3 * tz), z + 3, B.goldcrate); set(x - 4, y - 1 + Math.round(-4 * tx), z, B.crate); this.heaps(s, set, r, 7, 11, 11, s.y + 1);
  },
  station(s, set, box, r) {
    const { x, z } = s, y = s.dim > 0 && this.column(x, z).b === BI.VOID ? 62 : s.y + 14, tube = (x0, z0, x1, z1) => { box(x0 - (z0 !== z1 ? 2 : 0), y, z0 - (x0 !== x1 ? 2 : 0), x1 + (z0 !== z1 ? 2 : 0), y + 4, z1 + (x0 !== x1 ? 2 : 0), (X, Y, Z) => { const q = rand3(s.seed, X, Y, Z), e = z0 === z1 ? Math.abs(Z - z0) : Math.abs(X - x0); return Y > y && Y < y + 4 && e < 2 ? 0 : q < 0.05 ? 0 : e === 2 && Y === y + 2 ? B.glass : B.hull; }); };
    const hub = (X, Z, R, H) => { box(X - R, y - 1, Z - R, X + R, y + H, Z + R, (a, b, c) => { const e = Math.abs(a - X) === R || Math.abs(c - Z) === R, q = rand3(s.seed, a, b, c); if (!e && b > y && b < y + H) return b === y + H - 1 && !((a - X) % 3) && !((c - Z) % 3) ? (q < 0.5 ? B.lamp : 0) : 0; return q < 0.06 ? 0 : e && b === y + 2 && ((a + c) & 1) ? B.glass : q > 0.9 ? B.rustplate : B.hull; }); };
    hub(x, z, 5, 7); tube(x + 5, z, x + 15, z); tube(x - 15, z, x - 5, z); tube(x, z + 5, x, z + 13); hub(x + 18, z, 4, 5); hub(x - 18, z, 4, 5); hub(x, z + 17, 4, 5); for (const [a, b, c, d] of [[5, 0, 5, 0], [-5, 0, -5, 0], [0, 5, 0, 5], [14, 0, 14, 0], [-14, 0, -14, 0], [0, 13, 0, 13]]) box(x + a - (a ? 0 : 1), y + 1, z + b - (b ? 0 : 1), x + c + (a ? 0 : 1), y + 3, z + d + (b ? 0 : 1), 0);
    box(x - 1, y + 1, z - 5, x + 1, y + 3, z - 5, 0); box(x - 2, y, z - 12, x + 2, y, z - 5, B.plate); for (const q of [-1, 1]) { box(x, y + 7, z, x, y + 13, z, B.plate); box(x + q * 2, y + 12, z - 3, x + q * 13, y + 12, z + 3, (X, Y, Z) => (rand3(s.seed, X, Y, Z) < 0.1 ? 0 : B.solar)); box(x + Math.min(q * 13, 0), y + 12, z, x + Math.max(q * 13, 0), y + 12, z, B.plate); }
    set(x + 18, y + 1, z + 2, B.goldcrate); set(x - 18, y + 1, z - 2, B.goldcrate); set(x, y + 1, z + 19, B.crate); set(x + 3, y + 1, z + 3, B.workbench); set(x - 3, y + 1, z + 3, B.forge); this.heaps({ ...s, y }, set, r, 5, 3, 3); this.heaps({ ...s, x: x + 18, y }, set, r, 3, 2, 2); this.heaps({ ...s, z: z + 17, y }, set, r, 3, 2, 2);
  },
  moonbase(s, set, box, r) {
    const { x, y, z } = s, dome = (X, Z, R) => { for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) { const f = Math.hypot(a, b); if (f > R + 0.3) continue; for (let k = -5; k <= 0; k++) set(X + a, y + k, Z + b, B.moonbrick); for (let k = 1; k <= R; k++) { const q = Math.hypot(f, k); set(X + a, y + k, Z + b, q > R + 0.3 ? -1 : q > R - 0.8 ? (rand3(s.seed, X + a, k, Z + b) < 0.05 ? 0 : k === 1 ? B.hull : B.glass) : 0); } } };
    dome(x, z, 7); dome(x + 11, z + 4, 5); dome(x - 10, z - 5, 5); box(x - 2, y + 1, z - 8, x + 2, y + 3, z - 6, 0); for (const [a, b] of [[7, 2], [-7, -3]]) box(x + a - 2, y + 1, z + b - 1, x + a + 2, y + 3, z + b + 1, 0);
    box(x - 3, y + 1, z + 3, x + 3, y + 1, z + 4, B.alienturf); for (let k = -3; k <= 3; k += 2) set(x + k, y + 2, z + 3, B.alienbulb); set(x, y + 1, z, B.lamp); set(x + 12, y + 1, z + 6, B.goldcrate); set(x + 10, y + 1, z + 2, B.forge); set(x - 11, y + 1, z - 6, B.crate); set(x - 9, y + 1, z - 3, B.workbench); set(x - 12, y + 1, z - 4, B.scrapheap); set(x - 9, y + 1, z - 8, B.scrapheap); set(x + 13, y + 1, z + 2, B.scrapheap); box(x - 13, y + 1, z + 8, x - 13, y + 3, z + 8, B.plate); box(x - 15, y + 4, z + 6, x - 11, y + 4, z + 10, B.solar);
  },
  hivedome(s, set, box, r) {
    const { x, y, z } = s, R = 12; for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (let k = -4; k <= R; k++) { const d = Math.hypot(a, Math.max(k, 0) * 1.15, b) + this.det.n2((x + a) / 5 + k * 0.3, (z + b) / 5) * 0.8; if (d > R) continue; const q = rand3(s.seed, a, k, b); set(x + a, y + k, z + b, k <= 0 ? (k === 0 && q < 0.04 ? B.alienlight : B.hive) : d > R - 1.8 ? (q < 0.03 ? B.alienlight : B.hive) : 0); }
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) box(x + a * 9 - (a ? 3 : 2), y + 1, z + b * 9 - (b ? 3 : 2), x + a * 9 + (a ? 3 : 2), y + 4, z + b * 9 + (b ? 3 : 2), 0); for (let k = 0; k < 7; k++) { const t = k * 0.9 + r(), d = 5 + r() * 3, X = Math.round(x + Math.cos(t) * d), Z = Math.round(z + Math.sin(t) * d); box(X, y + 1, Z, X, y + 2, Z, B.hive); set(X, y + 3, Z, B.alienlight); }
    box(x - 1, y + 1, z - 1, x + 1, y + 1, z + 1, B.alienplate); set(x, y + 2, z, B.goldcrate); set(x + 2, y + 1, z + 2, B.goldcrate); set(x - 2, y + 1, z + 2, B.scrapheap);
  },
  monolith(s, set, box) {
    const { x, y, z } = s; box(x - 5, y - 4, z - 5, x + 5, y, z + 5, B.moonbrick); box(x - 2, y + 1, z - 1, x + 2, y + 19, z + 1, B.obsidian); for (const a of [-2, 2]) for (const b of [-1, 1]) for (let k = 2; k < 19; k += 2) set(x + a, y + k, z + b, B.neon_cyan); for (let k = 4; k < 17; k += 4) box(x - 1, y + k, z - 1, x + 1, y + k, z - 1, B.neon_cyan);
    for (const [a, b] of [[5, 5], [-5, 5], [5, -5], [-5, -5]]) { box(x + a, y + 1, z + b, x + a, y + 5, z + b, B.obsidian); set(x + a, y + 6, z + b, B.neon_cyan); } set(x, y + 1, z - 3, B.goldcrate); set(x + 3, y + 1, z - 3, B.enchanter);
  },
  fortress(s, set, box, r) {
    const { x, z } = s, y = Math.max(33, Math.min(s.y + 5, 42)), wall = (X, Y, Z) => { const q = rand3(s.seed, X, Y, Z); return q < 0.03 ? B.magma : q < 0.12 ? B.basalt : B.hellbrick; }, leg = (X, Z) => { for (let k = y - 1; k > 2; k--) { box(X, k, Z, X + 1, k, Z + 1, B.hellbrick); if (k < this.column(X, Z).h - 2) break; } };
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X0 = x + Math.min(a * 27, a ? a * 8 : -2), X1 = x + Math.max(a * 27, a ? a * 8 : 2), Z0 = z + Math.min(b * 27, b ? b * 8 : -2), Z1 = z + Math.max(b * 27, b ? b * 8 : 2); box(X0, y, Z0, X1, y, Z1, wall); box(X0, y + 1, Z0, X1, y + 5, Z1, 0); for (const q of [-2, 2]) box(a ? X0 : x + q, y + 1, b ? Z0 : z + q, a ? X1 : x + q, y + 1, b ? Z1 : z + q, wall); for (const k of [13, 20, 26]) { leg(x + a * k - (b ? 2 : 0), z + b * k - (a ? 2 : 0)); leg(x + a * k + (b ? 1 : 0), z + b * k + (a ? 1 : 0)); for (const q of [-2, 2]) { set(x + a * k + b * q, y + 2, z + b * k + a * q, B.hellbrick); set(x + a * k + b * q, y + 3, z + b * k + a * q, B.soulfire); } } }
    box(x - 8, y - 1, z - 8, x + 8, y + 13, z + 8, wall); box(x - 7, y + 1, z - 7, x + 7, y + 6, z + 7, 0); box(x - 7, y + 8, z - 7, x + 7, y + 12, z + 7, 0); for (const [a, b] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) { box(x + a - (b ? 2 : 0), y + 1, z + b - (a ? 2 : 0), x + a + (b ? 2 : 0), y + 4, z + b + (a ? 2 : 0), 0); box(x + a - (b ? 1 : 0), y + 9, z + b - (a ? 1 : 0), x + a + (b ? 1 : 0), y + 11, z + b + (a ? 1 : 0), B.glass_red); }
    for (const a of [-5, 5]) for (const b of [-5, 5]) { box(x + a, y + 1, z + b, x + a, y + 6, z + b, B.obsidian); set(x + a, y + 4, z + b, B.neon_amber); leg(x + a, z + b); } for (let k = -8; k <= 8; k += 2) for (const e of [-8, 8]) { set(x + k, y + 14, z + e, B.hellbrick); set(x + e, y + 14, z + k, B.hellbrick); } box(x + 6, y + 1, z + 6, x + 6, y + 13, z + 6, B.scaffold); box(x - 1, y, z - 1, x + 1, y, z + 1, B.magma);
    set(x - 6, y + 1, z + 6, B.goldcrate); set(x, y + 8, z, B.goldcrate); box(x - 1, y + 7, z - 1, x + 1, y + 7, z + 1, B.goldblock); set(x - 6, y + 8, z - 6, B.crate); set(x + 6, y + 1, z - 6, B.forge); set(x - 6, y + 1, z - 6, B.enchanter); for (const a of [-4, 4]) { set(x + a, y + 8, z + 6, B.fire); set(x + a, y + 8, z - 6, B.fire); }
  },
  ribs(s, set, box, r) {
    const { x, y, z } = s; for (let k = -12; k <= 12; k++) { const lift = Math.round(Math.cos(k / 12 * 1.3) * 3); box(x + k, y + 5 + lift, z, x + k, y + 6 + lift, z, B.bonebrick); if (k % 3 === 0 && Math.abs(k) < 12) for (let t = 0.1; t < 1.9; t += 0.07) for (const q of [-1, 1]) { const R = 6.5; set(x + k, Math.round(y + lift + Math.cos(t) * R), Math.round(z + q * Math.sin(t) * R), B.bonebrick); } }
    box(x + 12, y + 1, z - 3, x + 17, y + 6, z + 3, (X, Y, Z) => (Y === y + 1 && (Z + X) & 1 ? 0 : B.bonebrick)); box(x + 13, y + 3, z - 2, x + 16, y + 5, z + 2, 0); for (const a of [-2, 1]) box(x + 17, y + 4, z + a, x + 17, y + 5, z + a + 1, B.neon_magenta); set(x + 14, y + 2, z, B.bonebrick); set(x + 14, y + 3, z, B.goldcrate); set(x - 4, y + 1, z + 1, B.crate);
  },
  altar(s, set, box) {
    const { x, y, z } = s; box(x - 7, y + 1, z - 7, x + 7, y + 10, z + 7, 0); for (let k = 0; k < 3; k++) box(x - 7 + k * 2, y - 4 + k, z - 7 + k * 2, x + 7 - k * 2, y + k, z + 7 - k * 2, B.hellbrick); set(x, y + 2, z, B.riftstone); for (const [a, b] of [[5, 5], [-5, 5], [5, -5], [-5, -5]]) { box(x + a, y + 1, z + b, x + a, y + 7, z + b, B.obsidian); set(x + a, y + 8, z + b, B.lamp); set(x + a - Math.sign(a), y + 7, z + b, B.hellbrick); }
    box(x - 6, y + 9, z - 5, x + 6, y + 9, z - 5, B.hellbrick); set(x + 2, y + 3, z + 2, B.goldcrate); set(x - 2, y + 3, z + 2, B.soulfire); set(x - 2, y + 3, z - 2, B.soulfire);
  },
  obelisk(s, set, box, r) {
    const { x, y, z } = s, H = 26; for (let k = -4; k <= H; k++) { const R = k < 1 ? 5 : 4 - (k > 18 ? 1 : 0); box(x - R, y + k, z - R, x + R, y + k, z + R, (X, Y, Z) => { const e = Math.max(Math.abs(X - x), Math.abs(Z - z)), q = rand3(s.seed, X, Y, Z); return k < 1 ? B.basalt : e === R ? (q < 0.02 ? B.void_ore : q < 0.06 ? B.magma : B.obsidian) : X === x + 2 && Z === z + 2 ? B.scaffold : k % 7 === 0 ? B.hellbrick : 0; }); }
    box(x - 1, y + 1, z - 4, x + 1, y + 3, z - 4, 0); for (let k = 3; k < H; k += 7) set(x - 2, y + k, z - 2, B.neon_magenta); set(x, y + H - 4, z, B.goldcrate); box(x - 1, y + H - 5, z - 1, x + 1, y + H - 5, z + 1, B.obsidian); set(x - 2, y + 1, z + 2, B.crate); for (const a of [-3, 3]) set(x + a, y + H + 1, z + a, B.fire);
  },
};
