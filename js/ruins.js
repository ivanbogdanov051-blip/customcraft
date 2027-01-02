// Landmarks of the normal world's second layer: castles, windmills and a lot of abandoned places full of scrap.
import { B, SEA } from './blocks.js';
import { BI } from './biomes.js';
import { rand3 } from './noise.js';

const near = (r, n) => Math.floor(r() * (2 * n + 1)) - n;
export const ruins = {
  /** Which place stands here, by biome. `t` is 0..1. */
  ruinType(b, t) {
    const pick = (l) => l[Math.min(l.length - 1, (t * l.length) | 0)];
    switch (b) {
      case BI.OCEAN: return t < 0.75 ? 'shipwreck' : 'rig';
      case BI.BEACH: return pick(['lighthouse', 'shipwreck', 'plane', 'lighthouse']);
      case BI.DESERT: case BI.SALT: return pick(['plane', 'launch', 'henge', 'mine', 'lab', 'hellmouth']);
      case BI.WASTE: return pick(['factory', 'city', 'plane', 'launch', 'lab', 'city', 'factory', 'hellmouth']);
      case BI.HAUNTED: return t < 0.7 ? 'ghost' : t < 0.85 ? 'hellmouth' : 'castle';
      case BI.JUNGLE: return t < 0.5 ? 'temple' : t < 0.75 ? 'treehouse' : 'plane';
      case BI.REDWOOD: return t < 0.6 ? 'treehouse' : pick(['castle', 'mine', 'henge']);
      case BI.VOLCANO: return t < 0.6 ? 'hellmouth' : 'lab';
      case BI.MOUNTAIN: case BI.PEAKS: case BI.BADLANDS: return pick(['mine', 'castle', 'factory', 'plane', 'lab']);
      default: return pick(['castle', 'city', 'windmill', 'factory', 'mine', 'city', 'lab', 'plane', 'hellmouth', 'factory', 'henge', 'ghost', 'launch', 'castle']);
    }
  },
  ruinSize: { factory: 17, city: 27, lab: 12, plane: 18, mine: 25, ghost: 30, shipwreck: 14, launch: 18, hellmouth: 12, castle: 20, windmill: 9, treehouse: 9, henge: 10, lighthouse: 7, temple: 14, rig: 10 },

  /** Level the ground: foundation below, air above. */
  pad(s, box, w, l, h, b, deep = 12) { box(s.x - w, s.y - deep, s.z - l, s.x + w, s.y, s.z + l, b); box(s.x - w, s.y + 1, s.z - l, s.x + w, s.y + h, s.z + l, 0); },
  /** A block that is sometimes missing or swapped, so walls look worn. Higher up, more is gone. */
  worn(s, a, b, p, h = 99) { return (x, y, z) => { const q = rand3(s.seed, x, y, z), k = p + Math.max(0, y - s.y) / h * 0.5; return q < k ? 0 : q > 0.72 ? b : a; }; },
  heaps(s, set, r, n, w, l, y = s.y + 1) { for (let i = 0; i < n; i++) { const x = s.x + near(r, w), z = s.z + near(r, l), b = r() < 0.75 ? B.scrapheap : B.barrel; set(x, y, z, b); if (r() < 0.35) set(x, y + 1, z, B.scrapheap); if (r() < 0.5) set(x + 1, y, z, B.scrapheap); } },

  factory(s, set, box, r) {
    const { x, y, z } = s, H = 9; this.pad(s, box, 14, 10, 13, B.crackcon); const w = this.worn(s, B.brick, B.rustplate, 0.06, 26);
    for (const a of [-13, 13]) box(x + a, y + 1, z - 9, x + a, y + H, z + 9, w); for (const a of [-9, 9]) box(x - 13, y + 1, z + a, x + 13, y + H, z + a, w);
    for (let k = -10; k <= 10; k += 5) for (const a of [-9, 9]) box(x + k - 1, y + 4, z + a, x + k + 1, y + 6, z + a, (X, Y, Z) => (rand3(s.seed, X, Y, Z) < 0.5 ? B.glass : 0));
    box(x - 13, y + H + 1, z - 9, x + 13, y + H + 1, z + 9, (X, Y, Z) => (this.det.n2(X / 7, Z / 7) > 0.15 ? 0 : X % 4 === 0 ? B.plate : B.rustplate)); box(x - 2, y + 1, z - 9, x + 2, y + 4, z - 9, 0);
    for (let k = 0; k < 20; k++) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const d = Math.hypot(a, b); if (d > 2.4) continue; const X = x + 9 + a, Z = z + 5 + b; set(X, y + 1 + k, Z, d < 1.3 ? (k < 1 ? B.magma : 0) : rand3(s.seed, X, k, Z) < k * 0.012 ? 0 : B.brick); }
    box(x - 11, y + 1, z + 2, x + 4, y + 1, z + 3, B.plate); for (let k = -10; k < 4; k += 4) { box(x + k, y + 2, z + 2, x + k + 1, y + 2, z + 3, B.scrapheap); } box(x - 11, y + 1, z - 6, x - 8, y + 4, z - 3, B.rustplate); set(x - 9, y + 3, z - 2, B.neon_amber);
    for (const a of [-8, 0, 8]) box(x + a, y + 1, z - 1, x + a, y + H, z - 1, B.plate); this.heaps(s, set, r, 12, 11, 7); set(x + 10, y + 1, z - 6, B.goldcrate); set(x - 12, y + 1, z + 7, B.crate); set(x + 2, y + 1, z + 7, B.forge);
  },
  city(s, set, box, r) {
    const { x, y, z } = s; box(x - 26, y - 5, z - 3, x + 26, y, z + 3, B.asphalt); box(x - 3, y - 5, z - 26, x + 3, y, z + 26, B.asphalt); box(x - 26, y + 1, z - 3, x + 26, y + 9, z + 3, 0); box(x - 3, y + 1, z - 26, x + 3, y + 9, z + 26, 0);
    for (let k = -25; k <= 25; k += 4) { box(x + k, y, z, x + k + 1, y, z, B.con_white); box(x, y, z + k, x, y, z + k + 1, B.con_white); }
    for (const [a, b] of [[-14, -14], [14, -14], [-14, 14], [14, 14]]) {
      const w = 7 + ((r() * 3) | 0), H = 9 + ((r() * 20) | 0), X = x + a, Z = z + b, wall = r() < 0.5 ? B.crackcon : B.con_gray, lean = r() * 0.5;
      box(X - w, y - 12, Z - w, X + w, y, Z + w, B.crackcon); box(X - w, y + 1, Z - w, X + w, y + H + 2, Z + w, 0);
      box(X - w, y + 1, Z - w, X + w, y + H, Z + w, (px, py, pz) => {
        const k = py - y, e = Math.abs(px - X) === w || Math.abs(pz - Z) === w, c = Math.abs(px - X) === w && Math.abs(pz - Z) === w, gone = H - (px - X + pz - Z) * lean - 3 + this.det.n2(px / 4, pz / 4) * 4, q = rand3(s.seed, px, py, pz); if (k > gone) return 0;
        if (px === X + 2 && pz === Z + 2) return B.scaffold; if (k % 5 === 0) return q < 0.14 ? 0 : B.crackcon; if (!e) return q < 0.004 && k % 5 === 1 ? B.scrapheap : q > 0.998 ? B.cobweb : 0; if (c) return B.plate;
        const u = ((px + pz) & 3); if (k % 5 > 1 && k % 5 < 5 && u < 2) return q < 0.35 ? B.glass : 0; return q < 0.07 ? 0 : wall;
      });
      box(X - (a > 0 ? w : -w), y + 1, Z - 1, X - (a > 0 ? w : -w), y + 3, Z + 1, 0); set(X - 3, y + 1, Z - 3, r() < 0.5 ? B.goldcrate : B.crate); set(X + 3, y + 6, Z - 3, B.crate); set(X - 4, y + 1, Z + 4, B.scrapheap); set(X - 4, y + 2, Z + 4, B.scrapheap); set(X + 4, y + 1, Z - 4, B.scrapheap);
    }
    for (let k = 0; k < 5; k++) { const c = [B.con_red, B.con_blue, B.con_yellow, B.rustplate, B.con_white][k], X = x - 20 + k * 9, Z = z + (k & 1 ? 1 : -2); box(X, y + 1, Z, X + 3, y + 1, Z + 1, c); box(X + 1, y + 2, Z, X + 2, y + 2, Z + 1, B.glass); } // wrecked cars
    this.heaps(s, set, r, 14, 22, 3); for (const a of [-5, 5]) for (const b of [-9, 9]) { box(x + b, y + 1, z + a, x + b, y + 5, z + a, B.plate); set(x + b, y + 6, z + a, rand3(s.seed, a, 1, b) < 0.5 ? B.lamp : B.glass); }
  },
  lab(s, set, box, r) {
    const { x, y, z } = s; this.pad(s, box, 10, 8, 8, B.hull); const w = this.worn(s, B.hull, B.hull, 0.05, 30);
    for (const a of [-10, 10]) box(x + a, y + 1, z - 8, x + a, y + 5, z + 8, w); for (const a of [-8, 8]) { box(x - 10, y + 1, z + a, x + 10, y + 5, z + a, w); box(x - 7, y + 2, z + a, x + 7, y + 3, z + a, (X, Y, Z) => (rand3(s.seed, X, Y, Z) < 0.6 ? B.glass : 0)); }
    box(x - 10, y + 6, z - 8, x + 10, y + 6, z + 8, w); box(x - 1, y + 1, z - 8, x + 1, y + 3, z - 8, 0); box(x - 9, y + 1, z, x + 9, y + 5, z, w); box(x - 4, y + 1, z, x - 3, y + 3, z, 0); box(x + 4, y + 1, z, x + 5, y + 3, z, 0);
    for (let k = -7; k <= 7; k += 4) { box(x + k, y + 1, z + 6, x + k, y + 1, z + 6, B.plate); box(x + k, y + 2, z + 6, x + k, y + 3, z + 6, r() < 0.6 ? B.glass_green : B.glass); set(x + k, y + 4, z + 6, B.neon_lime); } for (const a of [-6, 6]) { set(x + a, y + 5, z - 4, B.lamp); set(x + a, y + 5, z + 3, B.neon_cyan); }
    box(x - 9, y + 1, z - 7, x - 6, y + 1, z - 7, B.plate); set(x - 9, y + 2, z - 7, B.neon_cyan); this.heaps(s, set, r, 7, 8, 6); set(x + 8, y + 1, z + 5, B.goldcrate); set(x + 8, y + 1, z - 6, B.crate); set(x - 8, y + 1, z + 4, B.enchanter);
  },
  plane(s, set, box, r) {
    const { x, z } = s, y = s.y + 2; box(x - 16, y - 1, z - 4, x + 14, y + 7, z + 4, 0); box(x - 16, y - 4, z - 3, x + 14, y - 2, z + 3, (X, Y, Z) => (rand3(s.seed, X, Y, Z) < 0.5 ? B.ash : B.gravel));
    for (let k = -15; k <= 13; k++) { if (k > -4 && k < 0) continue; const off = k < -3 ? -1 : 0, R = k > 10 ? 3.3 - (k - 10) * 0.8 : k < -12 ? 3.3 - (-12 - k) * 0.5 : 3.3; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const d = Math.hypot(a, b); if (d > R) continue; const q = rand3(s.seed, k, a, b); set(x + k, y + 2 + b + off, z + a, d > R - 1.15 ? (q < 0.07 ? 0 : b === 1 && k % 3 === 0 ? B.glass : b === 0 ? B.con_red : B.hull) : b === -2 ? B.plate : 0); } }
    for (const q of [-1, 1]) for (let k = 3; k <= 14; k++) { if (q > 0 && k > 9) break; box(x + 3 - (k >> 2), y + 1, z + q * k, x + 7 - (k >> 1), y + 1, z + q * k, B.hull); if (k === 7) box(x + 2, y, z + q * k, x + 6, y, z + q * k, B.plate); } box(x + 1, y - 1, z + 13, x + 5, y - 1, z + 15, B.hull);
    for (let k = 0; k < 6; k++) box(x - 15, y + 4 + k, z, x - 11 - (k >> 1), y + 4 + k, z, B.con_red); for (const q of [-1, 1]) box(x - 15, y + 4, z + q * 5, x - 13, y + 4, z + q, B.hull); set(x - 2, y - 1, z, B.fire); set(x - 1, y - 1, z + 2, B.fire);
    for (let k = 2; k <= 9; k += 2) for (const a of [-1, 1]) set(x + k, y + 1, z + a, B.con_blue); set(x + 9, y + 1, z, B.goldcrate); set(x - 9, y, z, B.crate); this.heaps(s, set, r, 9, 15, 9, s.y + 1);
  },
  mine(s, set, box, r) {
    const { x, y, z } = s, Y = Math.max(16, Math.min(y - 20, 30)); this.pad(s, box, 5, 5, 7, B.cobble, 4); const pw = this.worn(s, B.pine_planks, B.oak_planks, 0.12, 30);
    for (const a of [-5, 5]) { box(x + a, y + 1, z - 5, x + a, y + 4, z + 5, pw); box(x - 5, y + 1, z + a, x + 5, y + 4, z + a, pw); } box(x - 5, y + 5, z - 5, x + 5, y + 5, z + 5, pw); box(x - 1, y + 1, z - 5, x + 1, y + 3, z - 5, 0); set(x - 3, y + 4, z - 3, B.lamp); set(x + 3, y + 1, z + 3, B.crate); set(x - 3, y + 1, z + 3, B.workbench);
    box(x - 1, Y, z - 1, x + 1, y + 1, z + 1, 0); box(x, Y, z, x, y + 1, z, B.scaffold);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const L = 15 + ((r() * 9) | 0); for (let k = 2; k <= L; k++) { const X = x + a * k, Z = z + b * k; box(X - Math.abs(b), Y, Z - Math.abs(a), X + Math.abs(b), Y + 2, Z + Math.abs(a), 0); box(X - Math.abs(b), Y - 1, Z - Math.abs(a), X + Math.abs(b), Y - 1, Z + Math.abs(a), B.oak_planks);
      if (k % 5 === 0) { for (const q of [-1, 1]) box(X + b * q, Y, Z + a * q, X + b * q, Y + 2, Z + a * q, B.pine_log); box(X - Math.abs(b), Y + 3, Z - Math.abs(a), X + Math.abs(b), Y + 3, Z + Math.abs(a), B.pine_log); } const q = r(); if (q < 0.1) set(X + b, Y, Z + a, B.scrapheap); else if (q < 0.18) set(X - b, Y + 2, Z - a, B.cobweb); else if (q < 0.26) set(X, Y, Z, B.torch); else if (q < 0.36) set(X + b * 2, Y + 1, Z + a * 2, [B.iron_ore, B.gold_ore, B.diamond_ore, B.titan_ore][(r() * 4) | 0]); }
      set(x + a * L, Y, z + b * L, a > 0 ? B.goldcrate : B.scrapheap); set(x + a * L + b, Y, z + b * L + a, B.scrapheap); }
  },
  ghost(s, set, box, r) {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * 6.283 + r() * 0.5, d = 13 + r() * 9, X = Math.round(s.x + Math.cos(a) * d), Z = Math.round(s.z + Math.sin(a) * d), w = 3 + ((r() * 2) | 0), l = 3 + ((r() * 2) | 0), y = this.column(X, Z).h, q0 = r(); if (y < SEA || Math.abs(y - s.y) > 12) continue;
      const st = { ...s, y }, wall = this.worn(st, B.deadlog, B.pine_planks, 0.12, 16); box(X - w, y - 4, Z - l, X + w, y, Z + l, B.cobble); box(X - w - 1, y + 1, Z - l - 1, X + w + 1, y + 9, Z + l + 1, 0); box(X - w, y + 1, Z - l, X + w, y + 4, Z + l, wall); box(X - w + 1, y + 1, Z - l + 1, X + w - 1, y + 4, Z + l - 1, 0);
      for (let i = 0; i <= w + 1; i++) { const rf = this.worn(st, B.rooftile, B.rooftile, 0.25, 40); box(X - w - 1 + i, y + 4 + i, Z - l - 1, X - w - 1 + i, y + 4 + i, Z + l + 1, rf); box(X + w + 1 - i, y + 4 + i, Z - l - 1, X + w + 1 - i, y + 4 + i, Z + l + 1, rf); }
      box(X, y + 1, Z - l, X, y + 2, Z - l, 0); for (const c of [-1, 1]) { set(X + c * (w - 1), y + 3, Z + l - 1, B.cobweb); } set(X + w - 1, y + 1, Z, B.scrapheap); set(X - w + 1, y + 1, Z + l - 1, q0 < 0.35 ? B.crate : q0 < 0.5 ? B.goldcrate : B.bookshelf); if (q0 > 0.6) set(X - w + 1, y + 1, Z - l + 1, B.scrapheap);
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const X = s.x - 6 + i * 4, Z = s.z - 4 + j * 4, y = this.column(X, Z).h; if (y < SEA) continue; box(X, y, Z, X, y, Z + 1, B.mud); box(X, y + 1, Z - 1, X, y + 2, Z - 1, B.mossbrick); if (i === 1 && j === 1) { box(X, y - 3, Z, X, y - 1, Z + 1, 0); set(X, y - 3, Z, B.goldcrate); } } // graveyard; one grave hides a crate
  },
  shipwreck(s, set, box, r) {
    const { x, z } = s, y = s.y; const w = this.worn(s, B.pine_planks, B.oak_planks, 0.13, 60);
    for (let k = -12; k <= 12; k++) { const u = Math.abs(k) / 12, W = Math.round(4.4 * Math.sqrt(Math.max(0, 1 - u ** 3))), lift = Math.round(u * u * 3 + k * 0.09); for (let h = 0; h <= 5; h++) { const q = Math.round(W * (0.45 + Math.min(1, h / 3) * 0.55)); for (let a = -q; a <= q; a++) { const e = Math.abs(a) === q || h === 0; if (!e && h !== 4) { continue; } const X = x + k, Yy = y + h + lift, Z = z + a, b = w(X, Yy, Z); if (b && !(h === 4 && !e && rand3(s.seed, k, 5, a) < 0.35)) set(X, Yy, Z, b); } } }
    for (const k of [-5, 4]) { const H = k < 0 ? 15 : 9; box(x + k, y + 1, z, x + k, y + H, z, B.oak_log); if (k < 0) { box(x + k, y + 11, z - 4, x + k, y + 11, z + 4, B.oak_log); box(x + k + 1, y + 7, z - 3, x + k + 1, y + 10, z + 3, (X, Y, Z) => (rand3(s.seed, X, Y, Z) < 0.3 ? -1 : B.con_white)); } }
    set(x - 8, y + 2, z, B.goldcrate); set(x + 2, y + 1, z + 1, B.crate); for (const a of [-3, 0, 6, 8]) set(x + a, y + 1, z - 1, B.scrapheap); set(x + 7, y + 6, z, B.lamp);
  },
  launch(s, set, box, r) {
    const { x, y, z } = s; this.pad(s, box, 14, 14, 10, B.asphalt); box(x - 4, y, z - 4, x + 4, y, z + 4, B.crackcon); for (const a of [-5, 5]) { box(x + a, y, z - 5, x + a, y, z + 5, B.con_yellow); box(x - 5, y, z + a, x + 5, y, z + a, B.con_yellow); }
    for (let k = 0; k <= 27; k++) { const R = k > 21 ? 2.6 - (k - 21) * 0.42 : 2.6; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const d = Math.hypot(a, b); if (d > R) continue; const hollow = d < 1.5 && k > 3 && k < 21 && k % 6; set(x + a, y + 3 + k, z + b, hollow ? 0 : k > 21 || k % 9 === 5 ? B.con_red : rand3(s.seed, a, k, b) < 0.06 ? B.rustplate : B.hull); } }
    for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) { box(x + a, y + 1, z + b, x + a, y + 7, z + b, B.con_red); set(x + a + Math.sign(a), y + 1, z + b + Math.sign(b), B.con_red); } box(x - 1, y + 2, z - 1, x + 1, y + 2, z + 1, B.magma); box(x, y + 8, z - 2, x, y + 9, z - 2, 0); set(x, y + 16, z, B.goldcrate);
    for (const a of [0, 3]) for (const b of [0, 3]) box(x + 6 + a, y + 1, z + b - 1, x + 6 + a, y + 30, z + b - 1, this.worn(s, B.rustplate, B.plate, 0.03, 200)); box(x + 7, y + 1, z, x + 7, y + 31, z, B.scaffold); for (const k of [8, 15, 22, 30]) { box(x + 6, y + k, z - 1, x + 9, y + k, z + 2, B.rustplate); set(x + 7, y + k, z, B.scaffold); } box(x + 3, y + 15, z, x + 6, y + 15, z, B.plate); box(x + 2, y + 16, z, x + 2, y + 17, z, 0);
    box(x - 13, y + 1, z + 7, x - 7, y + 4, z + 12, B.crackcon); box(x - 12, y + 1, z + 8, x - 8, y + 3, z + 11, 0); box(x - 7, y + 1, z + 9, x - 7, y + 2, z + 9, 0); set(x - 12, y + 1, z + 8, B.neon_cyan); set(x - 12, y + 1, z + 11, B.crate); set(x + 8, y + 31, z + 1, B.neon_amber); this.heaps(s, set, r, 10, 12, 12);
  },
  hellmouth(s, set, box, r) {
    const { x, y, z } = s, R = 4;
    for (let a = -10; a <= 10; a++) for (let b = -10; b <= 10; b++) { const d = Math.hypot(a, b); if (d > 10) continue; const q = rand3(s.seed, a, 2, b); if (d > R + 1) { const g = this.column(x + a, z + b).h; if (q < 0.9 - d * 0.06) { set(x + a, g, z + b, q < 0.06 ? B.magma : B.hellstone); if (q > 0.5 && q < 0.53) set(x + a, g + 1, z + b, B.fire); } } }
    for (let h = y + 8; h >= 0; h--) for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) { const d = Math.hypot(a, b); if (d <= R + 0.3) set(x + a, h, z + b, h === 0 ? B.hellgate : 0); else if (d <= R + 1.4 && h <= y + 1) { const q = rand3(s.seed, a, h, b); set(x + a, h, z + b, h > y && q < 0.4 ? 0 : q < 0.05 ? B.magma : q < 0.45 ? B.hellbrick : B.hellstone); } }
    for (let h = 1; h <= y; h++) { const t = h * 0.3; for (const q of [2.6, 3.4, 4.1]) for (const o of [0, 0.2]) set(Math.round(x + Math.cos(t + o) * q), h, Math.round(z + Math.sin(t + o) * q), B.hellbrick); if (h % 9 === 0) set(Math.round(x + Math.cos(t + 3.1) * 4), h, Math.round(z + Math.sin(t + 3.1) * 4), B.magma); } // spiral stairs down
    for (const [a, b] of [[7, 7], [-7, 7], [7, -7], [-7, -7]]) for (let k = 0; k < 8; k++) { const i = Math.round(k * k * 0.07), g = this.column(x + a, z + b).h; set(x + a - Math.sign(a) * i, g + k, z + b - Math.sign(b) * i, k > 5 ? B.bonebrick : B.obsidian); } set(x + 6, this.column(x + 6, z).h + 1, z, B.goldcrate);
  },
  castle(s, set, box, r) {
    const { x, y, z } = s, W = 15; box(x - W - 2, y - 12, z - W - 2, x + W + 2, y, z + W + 2, B.cobble); box(x - W - 2, y + 1, z - W - 2, x + W + 2, y + 22, z + W + 2, 0); box(x - W + 1, y, z - W + 1, x + W - 1, y, z + W - 1, B.grass); box(x - 1, y, z - W, x + 1, y, z + 5, B.gravel); const st = (X, Y, Z) => (rand3(s.seed, X, Y, Z) < 0.2 ? B.mossbrick : B.stonebrick);
    for (const a of [-W, W]) { box(x + a, y + 1, z - W, x + a, y + 6, z + W, st); box(x - W, y + 1, z + a, x + W, y + 6, z + a, st); const i = a - Math.sign(a); box(x + i, y + 5, z - W, x + i, y + 5, z + W, B.oak_planks); box(x - W, y + 5, z + i, x + W, y + 5, z + i, B.oak_planks); for (let k = -W; k <= W; k += 2) { set(x + a, y + 7, z + k, B.stonebrick); set(x + k, y + 7, z + a, B.stonebrick); } }
    for (const a of [-W, W]) for (const b of [-W, W]) { for (let h = 1; h <= 12; h++) for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const d = Math.hypot(i, j); if (d < 3.3) set(x + a + i, y + h, z + b + j, d > 2.3 ? (h === 12 && (i + j) & 1 ? 0 : st(i, h, j)) : h === 10 ? B.oak_planks : 0); } box(x + a, y + 1, z + b, x + a, y + 11, z + b, B.scaffold); const q = Math.sign(-a), p = Math.sign(-b); box(x + a + q * 2, y + 1, z + b + p * 2, x + a + q * 3, y + 2, z + b + p * 3, 0); box(x + a + q * 3, y + 6, z + b, x + a + q * 3, y + 7, z + b, 0); }
    box(x - 1, y + 1, z - W, x + 1, y + 4, z - W, 0); for (const a of [-2, 2]) { box(x + a, y + 1, z - W - 1, x + a, y + 7, z - W - 1, B.stonebrick); set(x + a, y + 8, z - W - 1, B.torch); }
    box(x - 6, y + 1, z - 1, x + 6, y + 14, z + 11, st); for (const f of [1, 8]) box(x - 5, y + f, z, x + 5, y + f + 5, z + 10, 0); box(x - 1, y + 1, z - 1, x + 1, y + 3, z - 1, 0); for (let k = -6; k <= 6; k += 2) for (const b of [-1, 11]) { set(x + k, y + 15, z + b, B.stonebrick); set(x + (k > 0 ? 6 : -6), y + 15, z + 5 + k, B.stonebrick); }
    for (const a of [-3, 3]) { box(x + a, y + 5, z - 2, x + a, y + 11, z - 2, r() < 0.5 ? B.con_red : B.con_blue); set(x + a, y + 6, z + 10, B.lamp); set(x + a, y + 13, z + 10, B.lamp); } box(x + 4, y + 1, z + 9, x + 4, y + 14, z + 9, B.scaffold); box(x - 1, y + 1, z + 2, x + 1, y + 1, z + 7, B.oak_planks); box(x, y + 1, z + 9, x, y + 2, z + 9, B.goldblock);
    set(x, y + 8, z + 8, B.goldcrate); set(x - 4, y + 8, z + 1, B.crate); set(x - 4, y + 1, z + 9, B.enchanter); set(x - 4, y + 1, z + 1, B.forge); set(x + 9, y + 1, z + 9, B.workbench); box(x + 9, y + 1, z - 10, x + 11, y + 2, z - 9, B.hay);
  },
  windmill(s, set, box, r) {
    const { x, y, z } = s; box(x - 5, y - 6, z - 5, x + 5, y, z + 5, B.cobble); box(x - 7, y + 1, z - 7, x + 7, y + 22, z + 7, 0);
    for (let h = 1; h <= 15; h++) { const R = 4.6 - h * 0.12; for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) { const d = Math.hypot(a, b); if (d <= R) set(x + a, y + h, z + b, d > R - 1.1 ? (h < 5 ? B.cobble : h % 5 === 2 && (!a || !b) ? B.glass : B.birch_planks) : h % 5 === 0 ? B.oak_planks : 0); } } for (let k = 0; k < 4; k++) box(x - 4 + k, y + 16 + k, z - 4 + k, x + 4 - k, y + 16 + k, z + 4 - k, B.rooftile);
    box(x, y + 1, z + 2, x, y + 14, z + 2, B.scaffold); box(x, y + 1, z - 5, x, y + 2, z - 4, 0); box(x, y + 12, z - 5, x, y + 12, z - 4, B.oak_log);
    for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) for (let k = 1; k <= 7; k++) { set(x + a * k, y + 12 + b * k, z - 6, B.oak_log); if (k > 1) set(x + a * k, y + 12 + b * (k - 1), z - 6, B.con_white); } set(x, y + 12, z - 6, B.oak_log);
    set(x + 2, y + 1, z, B.hay); set(x + 2, y + 2, z, B.hay); set(x - 2, y + 1, z, B.workbench); set(x - 2, y + 11, z, B.crate); set(x + 1, y + 4, z - 1, B.lamp);
  },
  treehouse(s, set, box, r) {
    const { x, y, z } = s, big = this.column(x, z).b === BI.REDWOOD, log = big ? B.redwood_log : B.oak_log, pl = big ? B.redwood_planks : B.oak_planks, H = 12, lf = big ? B.pine_leaves : B.oak_leaves;
    for (let h = H + 4; h <= H + 11; h++) { const R = h < H + 7 ? 6.5 : 6.5 - (h - H - 7) * 1.3; for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) if (Math.hypot(a, b) < R && rand3(s.seed, a, h, b) < 0.75) set(x + a, y + h, z + b, lf); } box(x - 1, y - 3, z - 1, x + 1, y + H + 9, z + 1, log);
    box(x - 6, y + H, z - 6, x + 6, y + H, z + 6, pl); for (const a of [-6, 6]) { box(x + a, y + H + 1, z - 6, x + a, y + H + 1, z + 6, B.scaffold); box(x - 6, y + H + 1, z + a, x + 6, y + H + 1, z + a, B.scaffold); } box(x - 5, y + H + 1, z - 5, x + 5, y + H + 3, z + 5, 0); box(x - 1, y + H + 1, z - 1, x + 1, y + H + 9, z + 1, log);
    box(x + 2, y + H + 1, z + 1, x + 5, y + H + 4, z + 5, pl); box(x + 3, y + H + 1, z + 2, x + 4, y + H + 3, z + 4, 0); box(x + 3, y + H + 1, z + 1, x + 3, y + H + 2, z + 1, 0); set(x + 2, y + H + 2, z + 3, B.glass); set(x + 4, y + H + 1, z + 4, B.goldcrate); set(x + 3, y + H + 3, z + 4, B.lamp); set(x - 4, y + H + 1, z + 4, B.workbench); set(x - 4, y + H + 1, z - 4, B.crate); box(x - 3, y + 1, z, x - 3, y + H, z, B.scaffold); for (const [a, b] of [[6, 6], [-6, 6], [6, -6], [-6, -6]]) set(x + a, y + H + 2, z + b, B.torch);
  },
  henge(s, set, box, r) {
    const { x, y, z } = s, g = (a, b) => this.column(x + a, z + b).h; for (let k = 0; k < 10; k++) { const t = (k / 10) * 6.283, a = Math.round(Math.cos(t) * 8), b = Math.round(Math.sin(t) * 8), h = g(a, b), H = r() < 0.2 ? 2 : 5; box(x + a, h - 2, z + b, x + a + 1, h + H, z + b + (k & 1), B.mossbrick); if (H > 4 && k % 2 === 0) { const t2 = t + 0.628, a2 = Math.round(Math.cos(t2) * 8), b2 = Math.round(Math.sin(t2) * 8); for (let q = 0; q <= 1; q += 0.1) set(Math.round(x + a + (a2 - a) * q), h + H + 1, Math.round(z + b + (b2 - b) * q), B.stonebrick); } }
    box(x - 2, y - 2, z - 2, x + 2, y, z + 2, B.marble_tile); box(x - 1, y + 1, z - 1, x + 1, y + 6, z + 1, 0); set(x, y + 1, z, B.goldcrate); for (const [a, b] of [[2, 2], [-2, 2], [2, -2], [-2, -2]]) { set(x + a, y + 1, z + b, B.geode); set(x + a, y + 2, z + b, B.crystal_bud); }
  },
  lighthouse(s, set, box) {
    const { x, y, z } = s, H = 20; box(x - 5, y - 7, z - 5, x + 5, y, z + 5, B.stonebrick); for (let h = 1; h <= H; h++) { const R = 3.7 - h * 0.05; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const d = Math.hypot(a, b); if (d <= R) set(x + a, y + h, z + b, d > R - 1.1 ? (((h - 1) / 4) & 1 ? B.con_red : B.con_white) : 0); } }
    box(x, y + 1, z + 1, x, y + H + 1, z + 1, B.scaffold); box(x, y + 1, z - 4, x, y + 2, z - 2, 0); box(x - 4, y + H + 1, z - 4, x + 4, y + H + 1, z + 4, B.con_gray); set(x, y + H + 1, z + 1, B.scaffold); for (const a of [-3, 3]) for (const b of [-3, 3]) box(x + a, y + H + 2, z + b, x + a, y + H + 4, z + b, B.plate); box(x - 3, y + H + 5, z - 3, x + 3, y + H + 5, z + 3, B.con_red); box(x - 1, y + H + 6, z - 1, x + 1, y + H + 6, z + 1, B.con_red); box(x - 1, y + H + 3, z - 1, x + 1, y + H + 4, z, B.lamp); set(x + 2, y + H + 2, z + 2, B.goldcrate); set(x - 2, y + 1, z, B.crate);
  },
  temple(s, set, box, r) {
    const { x, y, z } = s, st = (X, Y, Z) => { const q = rand3(s.seed, X, Y, Z); return q < 0.05 ? B.moss : q < 0.5 ? B.mossbrick : B.cobble; }; for (let k = 0; k < 5; k++) box(x - 12 + k * 2, y - 4 + (k ? 4 + k * 2 : 0), z - 12 + k * 2, x + 12 - k * 2, y + 1 + k * 2, z + 12 - k * 2, st); box(x - 4, y + 10, z - 4, x + 4, y + 15, z + 4, st); box(x - 3, y + 10, z - 3, x + 3, y + 14, z + 3, 0);
    for (let k = 0; k <= 9; k++) box(x - 1, y + k + 1, z - 13 + k, x + 1, y + 15, z - 13 + k, 0); for (let k = 0; k <= 9; k++) box(x - 1, y + k, z - 13 + k, x + 1, y + k, z - 13 + k, B.stonebrick); box(x - 1, y + 10, z - 4, x + 1, y + 12, z - 4, 0); for (const a of [-2, 2]) { set(x + a, y + 13, z - 5, B.neon_lime); set(x + a * 1.5, y + 13, z + 3, B.torch); }
    box(x - 6, y + 2, z - 6, x + 6, y + 6, z + 6, 0); for (const a of [-4, 4]) for (const b of [-4, 4]) { box(x + a, y + 2, z + b, x + a, y + 6, z + b, B.mossbrick); set(x + a, y + 4, z + b, B.neon_lime); } box(x + 2, y + 2, z + 2, x + 2, y + 10, z + 2, B.scaffold); set(x, y + 2, z, B.goldcrate); set(x - 3, y + 2, z + 5, B.crate); set(x, y + 10, z + 2, B.enchanter); for (const a of [-5, 5]) set(x + a, y + 6, z + a, B.cobweb);
  },
};
