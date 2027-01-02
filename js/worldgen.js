// Deterministic terrain: same seed -> same world on every client.
import { Simplex, mulberry, hash3, rand3, clamp, lerp, smooth } from './noise.js';
import { B, CH, WH, SEA, OPAQUE, CRATES } from './blocks.js';
import { BIOMES, BI, LAVA_Y, dimOf } from './biomes.js';
import { realms } from './realms.js';
import { ruins } from './ruins.js';

export { BIOMES, BI };
const { OCEAN, BEACH, PLAINS, FOREST, CHERRY, BIRCH, TUNDRA, TAIGA, DESERT, BADLANDS, JUNGLE, SAVANNA, SWAMP, VOLCANO, GLADE, MOUNTAIN, PEAKS, ARENA, MEADOW, AUTUMN, LAVENDER, CRYSTAL, SALT, HAUNTED, REDWOOD, WASTE, VOID, ALIEN, SHATTER, CRIMSON, BONE } = BI;

const ARENA_H = 48, ARENA_R = 19, REGION = 88, REGION2 = 112;
/** Chance of each crate rarity, Common to Mythic, by where it stands. */
const ODDS = { plain: [0.64, 0.25, 0.085, 0.02, 0.004, 0.001], good: [0, 0.52, 0.33, 0.11, 0.033, 0.007], cave: [0.22, 0.28, 0.28, 0.14, 0.06, 0.02], deep: [0, 0.16, 0.37, 0.27, 0.13, 0.07], vault: [0, 0, 0.38, 0.32, 0.19, 0.11] };
export const idx = (x, y, z) => (y << 8) | (z << 4) | x;

export class Gen {
  constructor(seed) {
    this.seed = seed >>> 0;
    const s = (n) => new Simplex(hash3(this.seed, n, 7, 3));
    this.cont = s(1); this.temp = s(2); this.hum = s(3); this.weird = s(4); this.hill = s(5); this.mnt = s(6);
    this.cavA = s(7); this.cavB = s(8); this.cavC = s(9); this.det = s(10); this.river = s(11); this.area = s(12); this.sky = s(13); this.regs = new Map();
    const q = rand3(this.seed, 4, 71, 9) * 6.283; this.home = [Math.round(Math.cos(q) * 145), Math.round(Math.sin(q) * 145)]; // one meadow is always close to the start
    this.cache = new Map();
  }

  column(x, z) {
    const key = x * 67108864 + z;
    let c = this.cache.get(key);
    if (c) return c;
    if (this.cache.size > 60000) this.cache.clear();
    const dim = dimOf(x); if (dim) { c = dim > 0 ? this.spaceCol(x, z) : this.hellCol(x, z); this.cache.set(key, c); return c; }
    const d = Math.hypot(x, z);
    const wx = x + this.det.n2(x / 60, z / 60) * 10, wz = z + this.det.n2(z / 60 + 50, x / 60) * 10;
    const cont = this.cont.fbm(x / 560, z / 560, 4) * 1.5 + Math.exp(-((d / 190) ** 2)) * 0.55;
    const temp = this.temp.fbm(wx / 430, wz / 430, 2) * 1.35;
    const hum = this.hum.fbm(wx / 360, wz / 360, 2) * 1.35;
    const weird = this.weird.fbm(wx / 330, wz / 330, 2) * 1.35;
    const land = smooth(-0.55, -0.26, cont);
    const near = smooth(30, 130, d);
    let h = lerp(20, 47, land) + clamp(cont, -0.2, 1) * 9 + this.hill.fbm(x / 95, z / 95, 4) * 7 * (0.3 + land);
    const mf = smooth(0.12, 0.6, this.mnt.n2(x / 400, z / 400)) * land * near;
    const ridge = 1 - Math.abs(this.mnt.fbm(x / 170 + 90, z / 170, 4) * 1.7);
    const mh = mf * Math.max(0, ridge) ** 2 * 52;
    h += mh;
    // badlands mesas: terraced height
    const bad = smooth(0.2, 0.34, temp) * smooth(-0.1, -0.24, weird) * land * near;
    if (bad > 0) {
      const t = h + this.hill.fbm(x / 60 + 300, z / 60, 3) * 26 + 6, st = 9, f = t / st, k = Math.floor(f);
      h = lerp(h, (k + smooth(0.55, 0.95, f - k)) * st, bad);
    }
    // volcano cones
    const vw = smooth(0.42, 0.8, weird) * smooth(-0.25, 0, temp) * land * near;
    const vol = smooth(0.38, 0.48, weird) * (temp > -0.15 ? 1 : 0) * land * near;
    let crater = 0;
    if (vw > 0) {
      h += vw * 46 * (0.85 + 0.15 * this.hill.n2(x / 18, z / 18));
      if (vw > 0.86) { crater = 1; h = lerp(h, 74, smooth(0.86, 0.96, vw)); }
    }
    // swamp flatten
    const swampy = smooth(0.2, 0.35, hum) * smooth(0.3, 0.1, Math.abs(temp)) * smooth(0.1, -0.1, weird) * (1 - mf);
    h = lerp(h, SEA + 0.4 + this.det.n2(x / 14, z / 14) * 1.5, swampy * land * near * 0.9);
    // rivers
    const rv = Math.abs(this.river.fbm(x / 380, z / 380, 3));
    const rw = smooth(0.045, 0.012, rv) * near * land * (1 - vol) * (1 - smooth(20, 40, mh));
    if (rw > 0) h = lerp(h, Math.min(h, SEA - 4), rw);
    // calm, completely flat land for houses and fights
    const fl = Math.max(smooth(0.2, 0.36, this.cont.n2(x / 330 + 700, z / 330 + 40)) * smooth(0.5, 1, land) * smooth(70, 130, d), smooth(92, 58, Math.hypot(x - this.home[0], z - this.home[1]) + this.det.n2(x / 40, z / 40) * 7));
    h = lerp(h, 46, smooth(0, 0.9, fl)); if (fl > 0.3) crater = 0;
    // arena plateau in the middle of the map
    const ar = smooth(ARENA_R + 26, ARENA_R + 3, d);
    h = lerp(h, ARENA_H, ar);
    h = clamp(Math.round(h), 6, WH - 14);

    let b;
    if (d < ARENA_R) b = ARENA;
    else if (fl > 0.86) b = MEADOW;
    else if (h < SEA - 1 && rw < 0.5) b = OCEAN;
    else if (vol > 0.5) b = VOLCANO;
    else if (mh > 20 || h > 80) b = h > 76 || temp < -0.15 ? PEAKS : MOUNTAIN;
    else if (h <= SEA + 1 && swampy < 0.5) b = BEACH;
    else if (temp < -0.27) b = hum > 0 ? TAIGA : TUNDRA;
    else if (temp > 0.22) b = bad > 0.4 ? BADLANDS : hum > 0.14 ? JUNGLE : hum < -0.05 ? DESERT : SAVANNA;
    else if (swampy > 0.5) b = SWAMP;
    else if (weird < -0.27) b = CHERRY;
    else if (weird > 0.2 && hum > -0.1) b = GLADE;
    else if (hum > -0.1) b = weird > 0.06 ? BIRCH : FOREST;
    else b = PLAINS;
    if (d > 70) { // second map: some areas turn into a rarer biome
      const v = this.area.fbm(x / 300, z / 300, 2) * 1.3;
      if (b === FOREST) b = v > 0.18 ? AUTUMN : v < -0.28 ? HAUNTED : b; else if (b === BIRCH) b = v > 0.22 ? AUTUMN : v < -0.3 ? REDWOOD : b; else if (b === PLAINS) b = v > 0.16 ? LAVENDER : v < -0.24 ? WASTE : b;
      else if (b === TAIGA) b = v > 0.05 ? REDWOOD : b; else if (b === DESERT) b = v > 0.12 ? SALT : v < -0.24 ? WASTE : b; else if (b === SAVANNA) b = v < -0.2 ? WASTE : v > 0.3 ? LAVENDER : b;
      else if (b === CHERRY || b === GLADE) b = v > 0.2 ? CRYSTAL : v < -0.32 && b === GLADE ? HAUNTED : b; else if (b === TUNDRA) b = v > 0.2 ? CRYSTAL : b; else if (b === SWAMP) b = v < -0.05 ? HAUNTED : b;
    }
    c = { h, b, temp, hum, weird, crater, mh: fl > 0.86 ? 0 : mh, rw: fl > 0.86 ? 0 : rw };
    this.cache.set(key, c);
    return c;
  }

  tint(c) { // grass colour
    const t = clamp(c.temp * 0.9 + 0.5, 0, 1), m = clamp(c.hum * 0.9 + 0.5, 0, 1);
    let r = lerp(lerp(118, 176, t), lerp(78, 62, t), m), g = lerp(lerp(150, 168, t), lerp(146, 158, t), m), b = lerp(lerp(96, 78, t), lerp(74, 38, t), m);
    if (c.b === SWAMP) { r = 92; g = 108; b = 52; }
    if (c.b === CHERRY) { r = 132; g = 186; b = 92; }
    if (c.b === GLADE) { r = 66; g = 150; b = 128; }
    if (c.b === SAVANNA) { r = 184; g = 170; b = 82; }
    if (c.b === MEADOW) { r = 128; g = 190; b = 84; }
    if (c.b === AUTUMN) { r = 186; g = 160; b = 64; }
    if (c.b === LAVENDER) { r = 138; g = 180; b = 104; }
    if (c.b === CRYSTAL) { r = 112; g = 184; b = 176; }
    if (c.b === REDWOOD) { r = 104; g = 146; b = 74; }
    return [r, g, b];
  }

  chunk(cx, cz) {
    const dim = dimOf(cx * CH); if (dim) return this.realmChunk(cx, cz, dim);
    const data = new Uint8Array(CH * CH * WH), tint = new Uint8Array(CH * CH * 3), bio = new Uint8Array(CH * CH);
    const ox = cx * CH, oz = cz * CH, seed = this.seed;
    const cols = [];
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const c = this.column(ox + x, oz + z), i = z * 16 + x;
      cols.push(c); bio[i] = c.b;
      const t = this.tint(c); tint[i * 3] = t[0]; tint[i * 3 + 1] = t[1]; tint[i * 3 + 2] = t[2];
      const wx = ox + x, wz = oz + z, r = rand3(seed, wx, 1, wz), h = c.h;
      const ds = 14 + Math.round(this.det.n2(wx / 20, wz / 20) * 3);
      for (let y = 0; y <= h; y++) {
        let b = y === 0 || (y < 3 && rand3(seed, wx, y, wz) < 0.5) ? B.bedrock : y < ds ? B.deepstone : B.stone;
        const dep = h - y;
        if (y > 3) switch (c.b) {
          case OCEAN: if (dep < 3) b = h < SEA - 12 ? B.gravel : B.sand; break;
          case BEACH: if (dep < 4) b = c.temp < -0.3 ? B.gravel : B.sand; break;
          case DESERT: if (dep < 4) b = B.sand; else if (dep < 9) b = B.sandstone; break;
          case BADLANDS: {
            if (dep === 0 && h < 52) { b = B.redsand; break; }
            if (dep < 26) {
              const k = (y * 7 + Math.round(this.det.n2(wx / 90, wz / 90) * 3)) % 23;
              b = k < 9 ? B.terra_orange : k < 14 ? B.terra_red : k < 18 ? B.terra_yellow : k < 20 ? B.terra_white : B.terra_orange;
            } break;
          }
          case VOLCANO: if (dep === 0) b = c.crater ? B.obsidian : r < 0.05 ? B.magma : h < 58 && r < 0.75 ? B.ash : B.basalt; else if (dep < 12) b = r < 0.02 ? B.magma : B.basalt; break;
          case TUNDRA: case TAIGA: if (dep === 0) b = h < SEA ? B.gravel : B.snowgrass; else if (dep < 4) b = B.dirt; break;
          case PEAKS: if (dep < 3 && c.mh < 62 || dep < 1) b = this.det.n2(wx / 9, wz / 9) > 0.55 ? B.ice : B.snow; break;
          case MOUNTAIN: { const n = this.det.n2(wx / 16, wz / 16); if (n > 0.05) { if (dep === 0) b = B.grass; else if (dep < 3) b = B.dirt; } else if (n < -0.6 && dep < 2) b = B.gravel; break; }
          case SWAMP: if (dep === 0) b = h >= SEA ? B.grass : B.mud; else if (dep < 4) b = B.mud; break;
          case SALT: if (dep < 3) b = B.salt; else if (dep < 8) b = B.sandstone; break;
          case WASTE: if (dep < 4) b = r < 0.03 && dep < 1 ? B.gravel : B.wasteland; break;
          case HAUNTED: if (dep === 0) b = h < SEA ? B.mud : B.duskgrass; else if (dep < 4) b = B.dirt; break;
          case GLADE: if (dep === 0) b = B.mycelium; else if (dep < 4) b = B.dirt; break;
          case ARENA: if (dep < 3) b = B.marble; break;
          default: if (dep === 0) b = h < SEA ? B.sand : B.grass; else if (dep < 4) b = B.dirt;
        }
        data[idx(x, y, z)] = b;
      }
      for (let y = h + 1; y <= SEA; y++) data[idx(x, y, z)] = y === SEA && (c.b === TUNDRA || c.b === TAIGA || c.temp < -0.32) ? B.ice : B.water;
      if (c.crater) for (let y = h + 1; y <= 78; y++) data[idx(x, y, z)] = B.lava;
    }
    this.caves(data, cols, ox, oz);
    this.ores(data, cx, cz);
    this.vault(data, cols, cx, cz); this.cracks(data, cx, cz);
    this.islands(data, ox, oz);
    this.structures(data, cx, cz);
    this.trees(data, ox, oz);
    this.plants(data, cols, ox, oz);
    return { data, tint, bio };
  }

  caves(data, cols, ox, oz) {
    // Noise sampled on a 4-block lattice, then interpolated.
    const nx = 5, ny = WH / 4 + 1, L = nx * nx * ny, A = new Float32Array(L), C = new Float32Array(L), D = new Float32Array(L);
    for (let y = 0; y < ny; y++) for (let z = 0; z < nx; z++) for (let x = 0; x < nx; x++) {
      const i = (y * nx + z) * nx + x, wx = ox + x * 4, wy = y * 4, wz = oz + z * 4;
      A[i] = this.cavA.n3(wx / 62, wy / 40, wz / 62); C[i] = this.cavB.n3(wx / 62, wy / 40, wz / 62);
      D[i] = this.cavC.n3(wx / 78, wy / 38, wz / 78) + this.cavC.n3(wx / 26, wy / 20, wz / 26) * 0.28;
    }
    const seed = this.seed;
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const c = cols[z * 16 + x], wx = ox + x, wz = oz + z;
      const wet = c.h < SEA + 2 || c.b === ARENA || c.b === MEADOW || c.crater, top = wet ? c.h - 7 : c.h;
      const lx = x >> 2, lz = z >> 2, fx = (x & 3) / 4, fz = (z & 3) / 4;
      const samp = (F, y) => {
        const ly = y >> 2, fy = (y & 3) / 4, i = (ly * nx + lz) * nx + lx;
        const e = (k) => lerp(lerp(F[k], F[k + 1], fx), lerp(F[k + nx], F[k + nx + 1], fx), fz);
        return lerp(e(i), e(i + nx * nx), fy);
      };
      const rav = Math.abs(this.river.n2(wx / 130 + 500, wz / 130));
      const ravine = !wet && rav < 0.022 && this.cont.n2(wx / 210 + 77, wz / 210) > 0.25;
      for (let y = 4; y <= top; y++) {
        const a = samp(A, y), b = samp(C, y), t = 0.075 + 0.03 * (1 - y / 60);
        const big = samp(D, y), lim = 0.52 + smooth(30, 60, y) * 0.5;
        if ((Math.abs(a) < t && Math.abs(b) < t) || big > lim || (ravine && y > 14 && rav < 0.022 * smooth(10, c.h, y) + 0.004))
          data[idx(x, y, z)] = y <= 9 ? B.lava : 0;
      }
      // decorate cave floors and ceilings by cave biome
      const cb = this.cont.n2(wx / 95 + 999, wz / 95), lush = cb > 0.25, cryst = cb < -0.32;
      for (let y = 6; y < Math.min(top - 5, 74); y++) {
        const i = idx(x, y, z), up = i + 256;
        if (!OPAQUE[data[i]] || data[i] === B.bedrock) continue;
        const r = rand3(seed, wx, y + 900, wz);
        if (data[up] === 0) {
          if (r > 0.99915 && y > 12 && Math.hypot(wx, wz) > 48) { data[up] = this.crateAt(wx, y + 1, wz, y < 34 ? 'deep' : 'cave'); continue; }
          if (lush) { data[i] = r < 0.8 ? B.moss : B.mycelium; if (r < 0.09) data[up] = B.glowshroom; else if (r < 0.2) data[up] = B.fern; }
          else if (cryst) { if (r < 0.35) data[i] = B.geode; if (r < 0.07) data[up] = B.crystal_bud; }
          else if (y < 16 && r < 0.18) data[i] = B.magma;
          else if (r < 0.008) data[up] = B.glowshroom;
        } else if (data[i - 256] === 0 && y > 12) {
          if (cryst && r < 0.3) data[i] = B.geode;
          else if (lush && r < 0.5) { data[i] = B.moss; if (r < 0.03) data[i - 256] = B.shroom_cap; }
        }
      }
    }
  }

  ores(data, cx, cz) {
    const r = mulberry(hash3(this.seed, cx, 55, cz));
    const vein = (n, id, y0, y1, size) => {
      for (let k = 0; k < n; k++) {
        let x = r() * 16, y = y0 + r() * (y1 - y0), z = r() * 16;
        const len = size * (0.6 + r() * 0.8);
        for (let j = 0; j < len; j++) {
          const X = x | 0, Y = y | 0, Z = z | 0;
          if (X >= 0 && X < 16 && Z >= 0 && Z < 16 && Y > 2 && Y < WH) {
            const i = idx(X, Y, Z), c = data[i];
            if (c === B.stone || c === B.deepstone || c === B.basalt || c === B.geode) data[i] = id;
          }
          x += r() * 2 - 1; y += r() * 2 - 1; z += r() * 2 - 1;
        }
      }
    };
    vein(13, B.coal_ore, 12, 90, 9); vein(11, B.iron_ore, 6, 72, 6); vein(5, B.gold_ore, 4, 40, 5);
    vein(4, B.diamond_ore, 3, 22, 4); vein(3, B.crystal_ore, 4, 30, 3); vein(3, B.emerald_ore, 40, 100, 2);
    vein(3, B.gravel, 10, 60, 22); vein(3, B.titan_ore, 3, 18, 4);
  }

  /** Which rarity a placed crate gets, by kind of place (see ODDS). The best ones are underground, and deeper is better. */
  crateAt(x, y, z, kind = 'plain') { let r = rand3(this.seed ^ 0x5bd1e9, x, y, z); const w = ODDS[kind]; for (let i = 0; i < 6; i++) if ((r -= w[i]) < 0) return CRATES[i]; return CRATES[w.findIndex((v) => v > 0)]; }
  /** Small sealed treasure rooms buried deep in the rock. Dig, follow a cave that cuts into one, or use a Crate Radar. */
  vault(data, cols, cx, cz) {
    const r = mulberry(hash3(this.seed, cx, 313, cz)); if (r() > 0.045 || Math.hypot(cx * CH + 8, cz * CH + 8) < 64) return;
    const x = 3 + ((r() * 10) | 0), z = 3 + ((r() * 10) | 0), hi = Math.min(38, cols[z * 16 + x].h - 16); if (hi < 14) return; const y = 13 + ((r() * (hi - 12)) | 0), id = this.crateAt(cx * CH + x, y, cz * CH + z, 'vault');
    for (let b = -1; b <= 3; b++) for (let c = -2; c <= 2; c++) for (let a = -2; a <= 2; a++) { const wall = b < 0 || b > 2 || Math.abs(a) === 2 || Math.abs(c) === 2; data[idx(x + a, y + b, z + c)] = !wall ? 0 : b === -1 && !a && !c ? B.geode : r() < 0.4 ? B.mossbrick : B.stonebrick; }
    for (const [a, c] of [[-1, -1], [1, 1]]) data[idx(x + a, y + 2, z + c)] = B.lamp; data[idx(x, y, z)] = id;
  }
  /** Weak spots at the very bottom of the world: dig through to fall into the Underworld. */
  cracks(data, cx, cz) {
    const r = mulberry(hash3(this.seed, cx, 517, cz)); if (r() > 0.14) return; const x = 3 + ((r() * 10) | 0), z = 3 + ((r() * 10) | 0);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.hypot(a, b) < 2.5) for (let y = 0; y < 4; y++) data[idx(x + a, y, z + b)] = y ? B.crumble : B.hellgate;
  }
  islands(data, ox, oz) {
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const wx = ox + x, wz = oz + z;
      if (Math.hypot(wx, wz) < 60) continue;
      const n = this.weird.n2(wx / 46 + 300, wz / 46) - 0.66 + this.det.n2(wx / 12, wz / 12) * 0.05;
      if (n <= 0 || this.column(wx, wz).h > 72 || this.column(wx, wz).b === MEADOW) continue;
      const base = 96, up = Math.round(Math.min(n * 16, 3)), dn = Math.round(n * 60 + this.det.n2(wx / 5, wz / 5) * 2);
      for (let y = base - dn; y <= base + up; y++) data[idx(x, y, z)] = y === base + up ? B.grass : y > base + up - 3 ? B.dirt : B.stone;
      const r = rand3(this.seed, wx, 77, wz);
      if (n > 0.1 && r < 0.0015) data[idx(x, base + up + 1, z)] = this.crateAt(wx, base + up + 1, wz, 'good');
      else if (r < 0.3) data[idx(x, base + up + 1, z)] = r < 0.03 ? B.flower_blue : B.tallgrass;
    }
  }

  trees(data, ox, oz) {
    const seed = this.seed, M = 5;
    const set = (x, y, z, b, soft) => {
      x -= ox; z -= oz;
      if (x < 0 || x > 15 || z < 0 || z > 15 || y < 1 || y >= WH) return;
      const i = idx(x, y, z), c = data[i];
      if (soft ? c === 0 || BL_PLANT(c) : c === 0 || BL_PLANT(c) || c === b || LEAF.has(c)) data[i] = b;
    };
    const ball = (x, y, z, r, b, k = 1) => {
      const R = Math.ceil(r);
      for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const d = dx * dx + dz * dz + dy * dy * k;
        if (d <= r * r && (d < (r - 0.9) ** 2 || rand3(seed, x + dx, y + dy, z + dz) < 0.72)) set(x + dx, y + dy, z + dz, b, true);
      }
    };
    for (let z = oz - M; z < oz + CH + M; z++) for (let x = ox - M; x < ox + CH + M; x++) {
      const r = rand3(seed, x, 31, z);
      if (r > 0.032) continue;
      const c = this.column(x, z), y = c.h + 1;
      if (c.dim ? c.b === VOID || (c.dim < 0 && c.h <= LAVA_Y) : c.h < SEA || Math.hypot(x, z) < ARENA_R + 6) continue;
      // keep trees apart
      const q = hash3(seed, x, 32, z), v = (q & 255) / 255, v2 = ((q >> 8) & 255) / 255;
      const P = { [MEADOW]: 0.0005, [PLAINS]: 0.0022, [FOREST]: 0.024, [CHERRY]: 0.014, [BIRCH]: 0.02, [TUNDRA]: 0.001, [TAIGA]: 0.02, [JUNGLE]: 0.03, [SAVANNA]: 0.004, [SWAMP]: 0.011, [GLADE]: 0.012, [MOUNTAIN]: 0.005, [DESERT]: 0.006, [BADLANDS]: 0.002, [VOLCANO]: 0.003, [AUTUMN]: 0.021, [LAVENDER]: 0.0014, [CRYSTAL]: 0.009, [HAUNTED]: 0.013, [REDWOOD]: 0.013, [WASTE]: 0.0022, [ALIEN]: 0.013, [SHATTER]: 0.012, [CRIMSON]: 0.013, [BONE]: 0.006 }[c.b] ?? 0;
      if (r > P) continue;
      // caves may have eaten the ground below
      const lx = x - ox, lz = z - oz;
      if (lx >= 0 && lx < 16 && lz >= 0 && lz < 16 && !OPAQUE[data[idx(lx, c.h, lz)]]) continue;
      const big = v2 > 0.86;
      if (this.nearStructure(x, z)) continue;
      switch (c.b) {
        case DESERT: case BADLANDS: {
          const h = 2 + (v * 3 | 0);
          for (let i = 0; i < h; i++) set(x, y + i, z, B.cactus);
          if (v2 > 0.5) { set(x + 1, y + 1, z, B.cactus); set(x + 1, y + 2, z, B.cactus); }
          break;
        }
        case TAIGA: case TUNDRA: case MOUNTAIN: {
          const h = 7 + (v * 6 | 0) + (big ? 4 : 0);
          for (let i = 0; i < h; i++) set(x, y + i, z, B.pine_log);
          for (let i = 2; i <= h + 1; i++) {
            const k = h + 1 - i, rr = Math.min(3.4, k * 0.34 + (k % 2 ? 0.9 : 0));
            for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) if (Math.hypot(dx, dz) <= rr) set(x + dx, y + i, z + dz, B.pine_leaves, true);
          }
          break;
        }
        case CRYSTAL: case SHATTER: case BONE: { // leaning spikes
          const h = 3 + (v * 9 | 0), b = c.b === BONE ? B.bonebrick : v2 > 0.6 && c.b === CRYSTAL ? B.geode : B.prism, sx = v2 - 0.5, sz = ((q >> 16) & 255) / 255 - 0.5;
          for (let i = -1; i < h; i++) { const R = (1 - i / h) * (0.8 + h * 0.13), X = Math.round(x + sx * i * 0.6), Z = Math.round(z + sz * i * 0.6), n = Math.ceil(R); for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) if (Math.hypot(dx, dz) <= R) set(X + dx, y + i, Z + dz, b); }
          break;
        }
        case HAUNTED: case WASTE: { // bare dead trees
          const h = 5 + (v * 5 | 0); for (let i = 0; i < h; i++) set(x, y + i, z, B.deadlog);
          for (let k = 0; k < 4; k++) { const a = k * 1.571 + v2 * 3, L = 2 + ((q >> (k + 8)) & 1); let Y = y + h - 1 - (k >> 1) * 2; for (let i = 1; i <= L; i++) { set(Math.round(x + Math.cos(a) * i), Y, Math.round(z + Math.sin(a) * i), B.deadlog); if (i > 1) set(Math.round(x + Math.cos(a) * i), ++Y, Math.round(z + Math.sin(a) * i), B.deadlog); } if (c.b === HAUNTED && k === 1) set(Math.round(x + Math.cos(a)), Y - 2, Math.round(z + Math.sin(a)), B.cobweb); }
          break;
        }
        case REDWOOD: {
          const h = 20 + (v * 14 | 0); for (let i = 0; i < h; i++) { set(x, y + i, z, B.redwood_log); set(x + 1, y + i, z, B.redwood_log); set(x, y + i, z + 1, B.redwood_log); set(x + 1, y + i, z + 1, B.redwood_log); } for (const [a, b] of [[-1, 0], [2, 1], [0, 2], [1, -1]]) for (let i = 0; i < 2 + (v2 * 3 | 0); i++) set(x + a, y + i, z + b, B.redwood_log);
          for (let i = 9; i <= h + 2; i++) { const k = h + 2 - i, rr = Math.min(4.3, k * 0.3 + (k % 3 === 0 ? 1.1 : 0.2)); for (let dz = -4; dz <= 5; dz++) for (let dx = -4; dx <= 5; dx++) if (Math.hypot(dx - 0.5, dz - 0.5) <= rr) set(x + dx, y + i, z + dz, B.pine_leaves, true); }
          break;
        }
        case AUTUMN: { const h = (big ? 8 : 5) + (v * 3 | 0), log = v2 > 0.5 ? B.birch_log : B.oak_log; for (let i = 0; i < h; i++) set(x, y + i, z, log); ball(x, y + h, z, big ? 3.5 : 2.8, v > 0.25 ? B.maple_leaves : B.birch_leaves, 1.2); if (big) ball(x + 2, y + h - 2, z + 1, 2.2, B.maple_leaves); break; }
        case ALIEN: {
          const h = 6 + (v * 8 | 0), sx = v2 - 0.5, sz = ((q >> 16) & 255) / 255 - 0.5, X = (i) => Math.round(x + sx * i * i * 0.05), Z = (i) => Math.round(z + sz * i * i * 0.05); for (let i = 0; i < h; i++) set(X(i), y + i, Z(i), B.alien_stem);
          const tx = X(h - 1), tz = Z(h - 1); set(tx, y + h, tz, B.alienlight); for (let k = 0; k < 6; k++) { const a = k * 1.047 + v; for (let i = 1; i <= 4; i++) { const px = Math.round(tx + Math.cos(a) * i * 0.75), pz = Math.round(tz + Math.sin(a) * i * 0.75); set(px, y + h + 1 - (i > 2 ? i - 2 : 0), pz, B.alien_leaves, true); } }
          break;
        }
        case CRIMSON: { const h = 5 + (v * 8 | 0), R = 2 + v2 * 2.2; for (let i = 0; i < h; i++) set(x, y + i, z, B.crimson_stem); for (let i = -1; i < 3; i++) { const k = R * (i < 0 ? 1.1 : 1 - i * 0.33); for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) { const d = Math.hypot(dx, dz); if (d <= k && (i >= 0 || d > k - 1.1)) set(x + dx, y + h + i, z + dz, B.crimson_cap, true); } } if (big) for (const a of [-2, 2]) for (let i = 1; i < 4; i++) set(x + a, y + h - 1 - i, z, B.bloodvine); break; }
        case GLADE: {
          const h = 5 + (v * 7 | 0), R = 2 + (v2 * 2.4);
          for (let i = 0; i < h; i++) set(x, y + i, z, B.shroom_stem);
          for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
            const d = Math.hypot(dx, dz);
            if (d <= R) set(x + dx, y + h, z + dz, B.shroom_cap, true);
            if (d > R - 0.6 && d <= R + 0.8) { set(x + dx, y + h - 1, z + dz, B.shroom_cap, true); if (rand3(seed, x + dx, 8, z + dz) < 0.3) set(x + dx, y + h - 2, z + dz, B.shroom_cap, true); }
          }
          break;
        }
        case JUNGLE: {
          const h = 9 + (v * 9 | 0);
          for (let i = 0; i < h; i++) { set(x, y + i, z, B.oak_log); if (big) { set(x + 1, y + i, z, B.oak_log); set(x, y + i, z + 1, B.oak_log); set(x + 1, y + i, z + 1, B.oak_log); } }
          ball(x, y + h, z, big ? 4.6 : 3.4, B.oak_leaves, 2.6);
          ball(x + (v2 > 0.5 ? 2 : -2), y + h - 4, z + (v > 0.5 ? 1 : -2), 2.3, B.oak_leaves, 2);
          break;
        }
        case SAVANNA: {
          const h = 4 + (v * 2 | 0), dx = v > 0.5 ? 1 : -1, dz = v2 > 0.5 ? 1 : -1;
          for (let i = 0; i < h; i++) set(x, y + i, z, B.oak_log);
          for (let i = 0; i < 3; i++) set(x + dx * i, y + h + i - 1, z + dz * i, B.oak_log);
          ball(x + dx * 2, y + h + 2, z + dz * 2, 3.3, B.oak_leaves, 6);
          break;
        }
        case CHERRY: {
          const h = 5 + (v * 3 | 0), dx = v > 0.5 ? 1 : -1, dz = v2 > 0.5 ? 1 : -1;
          for (let i = 0; i < h; i++) set(x, y + i, z, B.cherry_log);
          for (let i = 1; i < 4; i++) { set(x + dx * i, y + h - 2 + i, z + dz * (i >> 1), B.cherry_log); set(x - dx * i, y + h - 2 + i, z - dz * (i >> 1), B.cherry_log); }
          ball(x + dx * 2, y + h + 1, z + dz, 2.9, B.cherry_leaves, 1.7); ball(x - dx * 2, y + h + 1, z - dz, 2.9, B.cherry_leaves, 1.7); ball(x, y + h + 2, z, 2.8, B.cherry_leaves, 1.7);
          break;
        }
        case VOLCANO: { const h = 3 + (v * 4 | 0); for (let i = 0; i < h; i++) set(x, y + i, z, B.basalt); set(x + 1, y + h - 1, z, B.basalt); set(x, y + h, z - 1, B.magma); break; }
        default: {
          const birch = c.b === BIRCH || (c.b === FOREST && v > 0.8), log = birch ? B.birch_log : B.oak_log, lf = birch ? B.birch_leaves : B.oak_leaves;
          const h = (big ? 8 : 5) + (v * 3 | 0);
          for (let i = 0; i < h; i++) set(x, y + i, z, log);
          if (big && !birch) { ball(x, y + h, z, 3.4, lf, 1.3); ball(x + 2, y + h - 2, z + 1, 2.3, lf); ball(x - 2, y + h - 3, z - 1, 2.3, lf); set(x + 1, y + h - 3, z, log); set(x - 1, y + h - 4, z, log); }
          else ball(x, y + h - 0, z, birch ? 2.3 : 2.7, lf, birch ? 0.7 : 1.1);
        }
      }
    }
  }

  nearStructure(x, z) { for (const s of this.sites(x - 3, z - 3, x + 3, z + 3)) if (s.type !== 'dungeon') return true; return false; }

  plants(data, cols, ox, oz) {
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const c = cols[z * 16 + x], i = idx(x, c.h, z), g = data[i], u = i + 256;
      if (data[u] !== 0) { if (data[u] === B.water && c.h === SEA - 1 && (c.b === SWAMP || c.b === BEACH) && rand3(this.seed, ox + x, 41, oz + z) < 0.1) { data[u] = B.reeds; data[u + 256] = B.reeds; } continue; }
      const r = rand3(this.seed, ox + x, 40, oz + z), f = this.det.n2((ox + x) / 22, (oz + z) / 22);
      if (g === B.grass) {
        const dens = c.b === MEADOW ? 0.05 : c.b === JUNGLE ? 0.45 : c.b === PLAINS || c.b === SAVANNA ? 0.3 : 0.2;
        if (f > 0.35 && r < 0.13) data[u] = r < 0.045 ? B.flower_red : r < 0.09 ? B.flower_yellow : B.flower_blue;
        else if (r < 0.006) data[u] = B.berrybush;
        else if (r < dens) data[u] = r < dens * 0.25 ? B.fern : B.tallgrass;
        else if (r > 0.995) data[u] = B.mushroom;
        if (c.b === LAVENDER && r >= 0.13 && r < 0.62 && f > -0.55) data[u] = B.lavender; else if (c.b === AUTUMN && r > 0.985) data[u] = B.mushroom; else if (c.b === CRYSTAL && r > 0.98) data[u] = B.crystal_bud; else if (c.b === REDWOOD && r > 0.3 && r < 0.6) data[u] = B.fern;
      } else if (g === B.duskgrass && r < 0.14) data[u] = r < 0.06 ? B.deadbush : r < 0.07 ? B.cobweb : r < 0.09 ? B.mushroom : B.fern;
      else if (g === B.wasteland && r < 0.022) data[u] = r < 0.016 ? B.deadbush : r < 0.0175 ? B.scrapheap : B.tallgrass;
      else if (g === B.sand && c.b === DESERT && r < 0.012) data[u] = B.deadbush;
      else if (g === B.redsand && r < 0.025) data[u] = B.deadbush;
      else if (g === B.mycelium && r < 0.16) data[u] = r < 0.05 ? B.glowshroom : B.fern;
      else if (g === B.snowgrass && r < 0.015) data[u] = B.fern;
    }
  }

  // One possible landmark per region; each chunk draws only its own slice of it.
  region(rx, rz) {
    const key = rx * 65536 + rz; let s = this.regs.get(key); if (s === undefined) { if (this.regs.size > 4000) this.regs.clear(); this.regs.set(key, (s = this.makeRegion(rx, rz))); } return s;
  }
  makeRegion(rx, rz) {
    const q = mulberry(hash3(this.seed, rx, 99, rz)), dim = dimOf((rx + 0.5) * REGION);
    if (q() > (dim ? 0.95 : 0.82)) return null;
    const x = Math.floor((rx + 0.2 + q() * 0.6) * REGION), z = Math.floor((rz + 0.2 + q() * 0.6) * REGION);
    if (dimOf(x - 33) !== dim || dimOf(x + 33) !== dim || Math.hypot(x, z) < 50) return null;
    const c = this.column(x, z), t = q(); if (c.b === MEADOW) return null;
    if (dim) { const type = this.realmType(c, t); return type && { type, x, y: c.h, z, dim, seed: hash3(this.seed, x, 5, z), r: this.realmSize[type] }; }
    let type;
    if (t < 0.28) type = 'dungeon';
    else if (c.h < SEA + 1) type = c.b === OCEAN ? 'rig' : 'dungeon';
    else if (c.b === DESERT) type = 'pyramid';
    else if (c.b === VOLCANO || c.b === PEAKS || c.b === TUNDRA) type = 'tower';
    else type = t < 0.62 ? 'village' : t < 0.84 ? 'tower' : 'shrine';
    return { type, x, y: c.h, z, dim: 0, seed: hash3(this.seed, x, 5, z), r: type === 'village' ? 30 : type === 'pyramid' ? 15 : 10 };
  }
  /** Second layer of the normal world: ruins and other landmarks, kept clear of the first layer. */
  ruin(rx, rz) {
    const key = 1e12 + rx * 65536 + rz; let s = this.regs.get(key); if (s === undefined) this.regs.set(key, (s = this.makeRuin(rx, rz))); return s;
  }
  makeRuin(rx, rz) {
    if (dimOf(rx * REGION2 - 40) || dimOf((rx + 1) * REGION2 + 40)) return null;
    const q = mulberry(hash3(this.seed, rx, 199, rz)); if (q() > 0.9) return null;
    for (let k = 0; k < 4; k++) { // a few tries to find a fitting place
      const x = Math.floor((rx + 0.15 + q() * 0.7) * REGION2), z = Math.floor((rz + 0.15 + q() * 0.7) * REGION2), t = q(), c = this.column(x, z), type = this.ruinType(c.b, t), r = this.ruinSize[type];
      if (c.b === MEADOW || Math.hypot(x, z) < 44 + r || Math.hypot(x - this.home[0], z - this.home[1]) < 80 || (c.h < SEA + 1 && c.b !== OCEAN && c.b !== BEACH)) continue;
      const hs = [[r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => this.column(x + (a * 0.7 | 0), z + (b * 0.7 | 0)).h); if (!['mine', 'hellmouth', 'shipwreck', 'rig'].includes(type) && Math.max(...hs, c.h) - Math.min(...hs, c.h) > (['ghost', 'treehouse', 'plane'].includes(type) ? 21 : 15)) continue;
      let ok = true; const g = Math.floor(x / REGION), h = Math.floor(z / REGION); for (let a = g - 1; a <= g + 1 && ok; a++) for (let b = h - 1; b <= h + 1; b++) { const s = this.region(a, b); if (s && s.type !== 'dungeon' && Math.abs(s.x - x) < s.r + r + 2 && Math.abs(s.z - z) < s.r + r + 2) { ok = false; break; } } if (!ok) continue;
      return { type, x, y: c.h, z, dim: 0, seed: hash3(this.seed, x, 15, z), r };
    }
    return null;
  }
  /** Every landmark touching this rectangle. */
  *sites(x0, z0, x1, z1) {
    const hit = (s) => s && s.x + s.r >= x0 && s.x - s.r <= x1 && s.z + s.r >= z0 && s.z - s.r <= z1, f = Math.floor;
    for (let a = f((x0 - 32) / REGION); a <= f((x1 + 32) / REGION); a++) for (let b = f((z0 - 32) / REGION); b <= f((z1 + 32) / REGION); b++) { const s = this.region(a, b); if (hit(s)) yield s; }
    if (!dimOf(x0)) for (let a = f((x0 - 32) / REGION2); a <= f((x1 + 32) / REGION2); a++) for (let b = f((z0 - 32) / REGION2); b <= f((z1 + 32) / REGION2); b++) { const s = this.ruin(a, b); if (hit(s)) yield s; }
  }

  structures(data, cx, cz) {
    const ox = cx * CH, oz = cz * CH; let deep = false, far = false;
    const set = (x, y, z, b) => { if (!(b >= 0) || y < 0 || y >= WH) return; const X = x - ox, Z = z - oz; if (X < 0 || X > 15 || Z < 0 || Z > 15) return; if (b === B.crate || b === B.goldcrate) b = this.crateAt(x, y, z, b === B.crate ? (far ? 'cave' : 'plain') : deep ? 'deep' : 'good'); if (y || b === B.hellgate) data[idx(X, y, Z)] = b; };
    const box = (x0, y0, z0, x1, y1, z1, b) => { // b is a block id, or a function that picks one per cell
      const fn = typeof b === 'function';
      for (let y = y0; y <= y1; y++) for (let z = Math.max(z0, oz); z <= Math.min(z1, oz + 15); z++) for (let x = Math.max(x0, ox); x <= Math.min(x1, ox + 15); x++) set(x, y, z, fn ? b(x, y, z) : b);
    };
    if (Math.abs(ox + 8) < 36 && Math.abs(oz + 8) < 36) this.arena(set);
    for (const s of this.sites(ox, oz, ox + 15, oz + 15)) { deep = s.type === 'dungeon' || s.dim !== 0; far = s.dim !== 0; this[s.type](s, set, box, mulberry(s.seed)); }
  }

  arena(set) {
    const H = ARENA_H;
    for (let z = -ARENA_R; z <= ARENA_R; z++) for (let x = -ARENA_R; x <= ARENA_R; x++) {
      const d = Math.hypot(x, z), a = Math.atan2(z, x);
      if (d > ARENA_R) continue;
      const ring = Math.floor(d);
      set(x, H, z, d < 3.5 ? B.marble_tile : ring === 8 || ring === 15 ? B.con_gray : (x + z) & 1 ? B.marble : B.marble_tile);
      if (Math.abs(x) + Math.abs(z) === 8 && Math.abs(Math.abs(x) - Math.abs(z)) === 8) set(x, H, z, B.neon_amber);
      if (d > ARENA_R - 1.2) {
        const gate = Math.min(Math.abs(x), Math.abs(z)) <= 2;
        const seg = Math.floor((a + Math.PI) / (Math.PI / 12));
        if (!gate) for (let y = 1; y <= 3 + (seg % 3 === 0 ? 3 : 0); y++) set(x, H + y, z, y === 4 && seg % 3 === 0 ? B.lamp : hash3(this.seed, x, y, z) % 5 === 0 ? B.mossbrick : B.stonebrick);
      }
    }
    for (const [x, z] of [[9, 9], [-9, 9], [9, -9], [-9, -9]]) {
      for (let y = 1; y < 6; y++) set(x, H + y, z, B.marble);
      set(x, H + 6, z, B.lamp);
    }
    for (const [x, z] of [[13, 0], [-13, 0], [0, 13], [0, -13]]) set(x, H, z, B.jumppad);
    set(-2, H + 1, 0, B.enchanter); set(2, H + 1, 0, B.forge); set(0, H + 1, 2, B.workbench);
  }

  tower(s, set, box, r) {
    const { x, y, z } = s, h = 12 + (r() * 9 | 0), snow = this.column(x, z).b !== VOLCANO;
    for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > 5.2) continue;
      const wall = d > 4.1;
      for (let k = -5; k <= h + 2; k++) {
        const q = rand3(s.seed, dx, k, dz);
        let b = 0;
        if (k <= 0) b = B.stonebrick;
        else if (wall) b = k > h ? ((dx + dz) & 1 ? B.stonebrick : 0) : q < 0.05 + k * 0.006 ? 0 : q < 0.35 ? B.mossbrick : snow ? B.stonebrick : B.basalt;
        else if (k % 6 === 0 && k <= h) b = dx === 2 && dz === 2 ? B.scaffold : B.oak_planks;
        else if (dx === 2 && dz === 2 && k < h) b = B.scaffold;
        set(x + dx, y + k, z + dz, b);
      }
    }
    box(x - 1, y + 1, z - 5, x, y + 3, z - 4, 0);
    for (let k = 6; k < h; k += 6) { set(x + 1, y + k + 1, z - 3, B.torch); }
    set(x - 3, y + 2, z, B.torch); set(x, y + (h - h % 6) + 1, z, B.goldcrate);
  }

  pyramid(s, set, box) {
    const { x, y, z } = s, R = 13;
    for (let k = 0; k <= R; k++) { const q = R - k; box(x - q, y + k, z - q, x + q, y + k, z + q, k % 4 === 3 ? B.terra_orange : B.sandstone); }
    box(x - 4, y + 1, z - 4, x + 4, y + 5, z + 4, 0);
    box(x - 1, y + 1, z - R, x + 1, y + 3, z - 4, 0);
    box(x - 4, y, z - 4, x + 4, y, z + 4, B.terra_red); set(x, y, z, B.neon_amber);
    for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { set(x + a, y + 1, z + b, B.sandstone); set(x + a, y + 2, z + b, B.lamp); }
    set(x, y + 1, z + 2, B.goldcrate);  set(x, y + 1, z - 1, B.enchanter);
  }

  dungeon(s, set, box, r) {
    const { x, z } = s, y = Math.max(14, Math.min(s.y - 18, 20 + (r() * 12 | 0)));
    box(x - 7, y - 1, z - 7, x + 7, y + 6, z + 7, B.mossbrick);
    box(x - 6, y, z - 6, x + 6, y + 5, z + 6, 0);
    for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { box(x + a, y, z + b, x + a, y + 5, z + b, B.stonebrick); set(x + a, y + 3, z + b, B.neon_magenta); }
    for (const [a, b] of [[-7, 0], [7, 0], [0, -7], [0, 7]]) box(x + a, y, z + b, x + a, y + 2, z + b, 0);
    box(x - 1, y - 1, z - 1, x + 1, y - 1, z + 1, B.obsidian);
    set(x, y, z, B.goldcrate);  set(x + 5, y, z - 5, B.forge);
  }

  shrine(s, set, box) {
    const { x, y, z } = s;
    box(x - 4, y - 3, z - 4, x + 4, y, z + 4, B.marble); box(x - 4, y + 1, z - 4, x + 4, y + 7, z + 4, 0);
    box(x - 3, y, z - 3, x + 3, y, z + 3, B.marble_tile);
    for (const [a, b] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) box(x + a, y + 1, z + b, x + a, y + 5, z + b, B.marble);
    box(x - 4, y + 6, z - 4, x + 4, y + 6, z + 4, B.marble); box(x - 2, y + 7, z - 2, x + 2, y + 7, z + 2, B.rooftile); set(x, y + 6, z, B.lamp);
    set(x, y + 1, z, B.enchanter); set(x + 2, y + 1, z + 2, B.crate); set(x - 2, y + 1, z + 2, B.forge);
  }

  rig(s, set, box) {
    const { x, z } = s, y = SEA + 4;
    for (const [a, b] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) box(x + a, s.y - 2, z + b, x + a, y, z + b, B.oak_log);
    box(x - 6, y, z - 6, x + 6, y, z + 6, B.oak_planks); box(x - 2, y + 1, z - 2, x + 2, y + 4, z + 2, B.birch_planks); box(x - 1, y + 1, z - 1, x + 1, y + 3, z + 1, 0);
    box(x, y + 1, z - 2, x, y + 2, z - 2, 0); set(x + 1, y + 1, z + 1, B.goldcrate);
    for (const a of [-6, 6]) { set(x + a, y + 1, z + 6, B.torch); set(x + a, y + 1, z - 6, B.torch); }
    box(x - 7, SEA - 3, z, x - 7, y, z, B.scaffold);
  }

  village(s, set, box, r) {
    const style = this.column(s.x, s.z).b;
    const wall = style === SAVANNA || style === BADLANDS ? B.terra_white : style === CHERRY ? B.cherry_planks : style === BIRCH ? B.birch_planks : style === TAIGA ? B.pine_planks : B.oak_planks;
    const roof = style === CHERRY || style === TAIGA ? 'rooftile' : 'brick';
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 6.28 + r(), d = 12 + r() * 10, hx = Math.round(s.x + Math.cos(a) * d), hz = Math.round(s.z + Math.sin(a) * d);
      const w = 3 + (r() * 2 | 0), l = 3 + (r() * 2 | 0), H = 4 + (r() * 2 | 0), gold = r() < 0.05, c = this.column(hx, hz), y = c.h;
      if (y < SEA + 1 || Math.abs(y - s.y) > 12) continue;
      box(hx - w, y - 4, hz - l, hx + w, y, hz + l, B.cobble);
      box(hx - w - 1, y + 1, hz - l - 1, hx + w + 1, y + H + w + 3, hz + l + 1, 0);
      box(hx - w, y + 1, hz - l, hx + w, y + H, hz + l, wall); box(hx - w + 1, y + 1, hz - l + 1, hx + w - 1, y + H + 1, hz + l - 1, 0);
      for (const a2 of [-w, w]) for (const b2 of [-l, l]) box(hx + a2, y + 1, hz + b2, hx + a2, y + H, hz + b2, B.oak_log);
      for (let q = 0; q <= w + 1; q++) { // gabled roof from stairs
        box(hx - w - 1 + q, y + H + q, hz - l - 1, hx - w - 1 + q, y + H + q, hz + l + 1, B[roof + '_stair1']);
        box(hx + w + 1 - q, y + H + q, hz - l - 1, hx + w + 1 - q, y + H + q, hz + l + 1, q === w + 1 ? B[roof + '_slab'] : B[roof + '_stair3']);
        if (q < w + 1) for (const e of [-l, l]) box(hx - w + q, y + H + q, hz + e, hx + w - q, y + H + q, hz + e, wall);
      }
      box(hx, y + 1, hz - l, hx, y + 2, hz - l, 0);
      for (const e of [-w, w]) box(hx + e, y + 2, hz - 1, hx + e, y + 3, hz + 1, B.glass);
      set(hx + w - 1, y + 1, hz + l - 1, gold ? B.goldcrate : k === 3 ? B.crate : B.bookshelf); set(hx - w + 1, y + 1, hz + l - 1, k === 0 ? B.workbench : k === 1 ? B.enchanter : k === 2 ? B.forge : B.bookshelf);
      set(hx, y + 3, hz + l - 1, B.lamp); set(hx - 1, y + 1, hz - l - 1, B.torch);
    }
    const y = s.y; // well
    box(s.x - 2, y - 3, s.z - 2, s.x + 2, y + 1, s.z + 2, B.cobble); box(s.x - 1, y - 2, s.z - 1, s.x + 1, y, s.z + 1, B.water); box(s.x - 1, y + 1, s.z - 1, s.x + 1, y + 4, s.z + 1, 0);
    for (const a of [-2, 2]) for (const b of [-2, 2]) box(s.x + a, y + 2, s.z + b, s.x + a, y + 3, s.z + b, B.oak_log);
    box(s.x - 2, y + 4, s.z - 2, s.x + 2, y + 4, s.z + 2, B.rooftile_slab);
  }
}

const PLANTS = new Set(['tallgrass', 'fern', 'flower_red', 'flower_yellow', 'flower_blue', 'deadbush', 'mushroom', 'glowshroom', 'berrybush', 'lavender', 'alienbulb', 'bloodvine', 'cobweb'].map((k) => B[k]));
const BL_PLANT = (c) => PLANTS.has(c);
const LEAF = new Set([B.oak_leaves, B.birch_leaves, B.pine_leaves, B.cherry_leaves, B.maple_leaves, B.alien_leaves]);
for (const m of [realms, ruins]) for (const k of Object.keys(m)) Object.defineProperty(Gen.prototype, k, { value: m[k], writable: true, configurable: true });
