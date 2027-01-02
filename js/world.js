// Chunk streaming, block edits, ray casts and voxel collision.
import * as THREE from '../lib/three.module.min.js';
import { B, BLOCKS, CH, WH, SOLID, SHP, BOXES, PICKBOX, NB, OPAQUE } from './blocks.js';
import { Gen } from './worldgen.js';
import { clamp } from './noise.js';
import { EDGE, dimOf } from './biomes.js';

export const ckey = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
const quadIndex = (() => {
  const n = 60000, a = new Uint32Array(n * 6);
  for (let i = 0, j = 0, v = 0; i < n; i++, v += 4) { a[j++] = v; a[j++] = v + 1; a[j++] = v + 2; a[j++] = v; a[j++] = v + 2; a[j++] = v + 3; }
  return new THREE.BufferAttribute(a, 1);
})();

export class World {
  constructor(scene, mats, seed) {
    this.scene = scene; this.mats = mats; this.seed = seed >>> 0; this.gen = new Gen(this.seed);
    this.chunks = new Map(); this.edits = new Map(); this.rd = 7; this.ready = 0; this.dead = false;
    const n = clamp((navigator.hardwareConcurrency || 4) - 1, 2, 6);
    this.workers = Array.from({ length: n }, (_, i) => {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.busy = 0; w.postMessage({ t: 'init', seed: this.seed }); w.onmessage = (e) => this.onWorker(w, e.data); return w;
    });
    this.offs = []; for (let z = -16; z <= 16; z++) for (let x = -16; x <= 16; x++) this.offs.push([x, z, Math.hypot(x, z)]);
    this.offs.sort((a, b) => a[2] - b[2]);
  }
  dispose() { this.dead = true; this.workers.forEach((w) => w.terminate()); for (const c of this.chunks.values()) this.freeMeshes(c); this.chunks.clear(); }

  onWorker(w, m) {
    if (this.dead) return;
    w.busy--;
    const c = this.chunks.get(ckey(m.cx, m.cz));
    if (!c) return;
    if (m.t === 'gen') {
      c.data = m.data; c.tint = m.tint; c.bio = m.bio;
      const e = this.edits.get(ckey(m.cx, m.cz)); if (e) for (const [i, id] of e) c.data[i] = id;
      c.dirty = true;
    } else {
      c.meshing = false; c.light = m.light;
      if (!c.meshed) { c.meshed = true; this.ready++; }
      this.freeMeshes(c);
      for (const k in m.res) { const r = m.res[k]; if (r) c.meshes[k] = this.buildMesh(c, k, r); }
    }
  }
  buildMesh(c, k, r) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(r.p, 3)); g.setAttribute('aData', new THREE.BufferAttribute(r.d, 4)); g.setAttribute('aTex', new THREE.BufferAttribute(r.t, 4)); g.setAttribute('aCol', new THREE.BufferAttribute(r.c, 4, true));
    const q = Math.min(r.n / 4, 60000); g.setIndex(quadIndex); g.setDrawRange(0, q * 6);
    const h = (r.hi - r.lo) / 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(8, r.lo + h, 8), Math.hypot(12, h + 1));
    const m = new THREE.Mesh(g, this.mats[k === 'deep' ? 'solid' : k]);
    m.position.set(c.cx * 16, 0, c.cz * 16); m.updateMatrix(); m.updateMatrixWorld(); m.matrixAutoUpdate = false;
    m.castShadow = k === 'solid' || k === 'cut'; m.receiveShadow = k !== 'water'; if (k === 'cut') m.customDepthMaterial = this.mats.cutDepth;
    if (k === 'water' || k === 'trans') { m.layers.set(1); m.renderOrder = k === 'water' ? 1 : 3; }
    this.scene.add(m); return m;
  }
  freeMeshes(c) { for (const k in c.meshes) { const m = c.meshes[k]; this.scene.remove(m); m.geometry.index = null; m.geometry.dispose(); } c.meshes = {}; }

  /** Stream chunks around `p`; `anchors` are extra positions that need block data only (remote players on the host). */
  update(p, anchors = [], under = false) {
    const pcx = Math.floor(p.x / 16), pcz = Math.floor(p.z / 16), cap = this.workers.length * 2;
    let load = this.workers.reduce((a, w) => a + w.busy, 0);
    const post = (m, tr) => { const w = this.workers.reduce((a, b) => (b.busy < a.busy ? b : a)); w.busy++; load++; w.postMessage(m, tr); };
    const need = (cx, cz) => { const k = ckey(cx, cz); if (!this.chunks.has(k)) { if (load >= cap) return false; this.chunks.set(k, { cx, cz, data: null, meshes: {}, dirty: false, meshing: false, ver: 0 }); post({ t: 'gen', cx, cz }); } return true; };
    // urgent: re-mesh edited chunks first
    if (this.urgent?.size) for (const k of this.urgent) { const c = this.chunks.get(k); if (!c || this.tryMesh(c, post)) this.urgent.delete(k); }
    for (const [x, z, d] of this.offs) { if (d > this.rd + 1.5) break; if (load >= cap) break; need(pcx + x, pcz + z); const c = this.chunks.get(ckey(pcx + x, pcz + z)); if (d <= this.rd && c?.dirty && !c.meshing) this.tryMesh(c, post); }
    for (const a of anchors) { const ax = Math.floor(a.x / 16), az = Math.floor(a.z / 16); for (const [x, z, d] of this.offs) { if (d > 2.9) break; need(ax + x, az + z); } }
    if ((this.tick = (this.tick ?? 0) + 1) % 20 === 0) for (const [k, c] of this.chunks) {
      const d = Math.hypot(c.cx - pcx, c.cz - pcz);
      if (d > this.rd + 3 && !anchors.some((a) => Math.hypot(c.cx - a.x / 16, c.cz - a.z / 16) < 5)) { this.freeMeshes(c); this.chunks.delete(k); if (c.meshed) this.ready--; } else if (d > this.rd + 1.5 && c.meshed) { this.freeMeshes(c); c.meshed = false; c.dirty = true; this.ready--; }
      if (c.meshes.deep) c.meshes.deep.visible = d <= (under === 2 ? 99 : under ? 6 : 2.9);
    }
  }
  tryMesh(c, post) {
    if (c.meshing || !c.data) return false;
    const bs = [];
    for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) { const n = this.chunks.get(ckey(c.cx + x, c.cz + z)); if (!n?.data) return false; bs.push(n.data); }
    c.dirty = false; c.meshing = true; post({ t: 'mesh', cx: c.cx, cz: c.cz, blocks: bs, tint: c.tint }); return true;
  }

  chunkAt(x, z) { return this.chunks.get(ckey(x >> 4, z >> 4)); }
  loaded(x, z) { return !!this.chunkAt(Math.floor(x), Math.floor(z))?.data; }
  get(x, y, z) { if (y < 0) return x >= EDGE ? 0 : B.bedrock; if (y >= WH) return 0; const c = this.chunkAt(x, z); return c?.data ? c.data[(y << 8) | ((z & 15) << 4) | (x & 15)] : 0; }
  solid(x, y, z) { return SOLID[this.get(x, y, z)]; }
  light(x, y, z) { x = Math.floor(x); y = Math.floor(y); z = Math.floor(z); if (y >= WH) return [1, 0]; const c = this.chunkAt(x, z); if (!c?.light || y < 0) { const d = dimOf(x); return [d > 0 ? 1 : d < 0 ? 0 : y > 45 ? 1 : 0.1, 0]; } const v = c.light[(y << 8) | ((z & 15) << 4) | (x & 15)]; return [(v >> 4) / 15, (v & 15) / 15]; }
  biome(x, z) { const c = this.chunkAt(Math.floor(x), Math.floor(z)); return c?.bio ? c.bio[((Math.floor(z) & 15) << 4) | (Math.floor(x) & 15)] : this.gen.column(Math.floor(x), Math.floor(z)).b; }
  top(x, z) { x = Math.floor(x); z = Math.floor(z); if (!this.loaded(x, z)) return this.gen.column(x, z).h; for (let y = WH - 1; y > 0; y--) if (SOLID[this.get(x, y, z)]) return y; return 0; }

  /** Apply one edit. Returns the previous id, or -1 if the edit is invalid. */
  set(x, y, z, id) {
    if (y < 1 || y >= WH || id < 0 || id >= NB) return -1;
    const cx = x >> 4, cz = z >> 4, k = ckey(cx, cz), i = (y << 8) | ((z & 15) << 4) | (x & 15), c = this.chunks.get(k);
    let e = this.edits.get(k); if (!e) this.edits.set(k, (e = new Map())); e.set(i, id);
    if (!c?.data) return 0;
    const old = c.data[i]; if (old === id) return old;
    c.data[i] = id;
    this.urgent ??= new Set();
    const lx = x & 15, lz = z & 15, R = BLOCKS[id].light || BLOCKS[old].light ? 13 : OPAQUE[old] !== OPAQUE[id] ? 7 : 1;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ddx = dx < 0 ? lx + 1 : dx > 0 ? 16 - lx : 0, ddz = dz < 0 ? lz + 1 : dz > 0 ? 16 - lz : 0;
      if (ddx + ddz > R) continue;
      const q = ckey(cx + dx, cz + dz), n = this.chunks.get(q); if (!n) continue;
      n.dirty = true; if (ddx + ddz <= 1) this.urgent.add(q);
    }
    return old;
  }

  /** Water pours into freshly opened cells. */
  flood(cells) {
    const out = [], q = [...cells], seen = new Set();
    while (q.length && out.length < 90) {
      const [x, y, z] = q.shift(), k = x + ',' + y + ',' + z; if (seen.has(k)) continue; seen.add(k);
      if (this.get(x, y, z) !== 0) continue;
      const wet = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]].some(([a, b, c]) => this.get(x + a, y + b, z + c) === B.water);
      if (!wet) continue;
      this.set(x, y, z, B.water); out.push([x, y, z, B.water]);
      q.push([x, y - 1, z]); if (SOLID[this.get(x, y - 1, z)] || this.get(x, y - 1, z) === B.water) q.push([x + 1, y, z], [x - 1, y, z], [x, y, z + 1], [x, y, z - 1]);
    }
    return out;
  }

  raycast(o, d, max, fluid = false) {
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z), t = 0, n = [0, 0, 0];
    const sx = Math.sign(d.x), sy = Math.sign(d.y), sz = Math.sign(d.z), ix = Math.abs(1 / d.x), iy = Math.abs(1 / d.y), iz = Math.abs(1 / d.z);
    let tx = sx > 0 ? (x + 1 - o.x) * ix : sx < 0 ? (o.x - x) * ix : Infinity, ty = sy > 0 ? (y + 1 - o.y) * iy : sy < 0 ? (o.y - y) * iy : Infinity, tz = sz > 0 ? (z + 1 - o.z) * iz : sz < 0 ? (o.z - z) * iz : Infinity;
    for (let i = 0; i < 400 && t <= max; i++) {
      const id = this.get(x, y, z);
      if (id && (id !== B.water && id !== B.lava)) {
        const s = SHP[id];
        if (s === 0 && t > 0) return this.hit(o, d, x, y, z, id, n, t);
        let best = null;
        for (const b of PICKBOX[s]) {
          let t0 = 0, t1 = max, nn = [0, 0, 0], ok = true;
          for (let a = 0; a < 3; a++) {
            const oo = a === 0 ? o.x - x : a === 1 ? o.y - y : o.z - z, dd = a === 0 ? d.x : a === 1 ? d.y : d.z;
            if (Math.abs(dd) < 1e-9) { if (oo < b[a] || oo > b[a + 3]) ok = false; continue; }
            let p = (b[a] - oo) / dd, q = (b[a + 3] - oo) / dd, sg = -1; if (p > q) { [p, q] = [q, p]; sg = 1; }
            if (p > t0) { t0 = p; nn = [0, 0, 0]; nn[a] = sg; } t1 = Math.min(t1, q);
          }
          if (ok && t0 <= t1 && t0 <= max && (!best || t0 < best[0])) best = [t0, nn];
        }
        if (best) return this.hit(o, d, x, y, z, id, best[1], best[0]);
      } else if (fluid && id) return this.hit(o, d, x, y, z, id, n, t);
      if (tx < ty && tx < tz) { x += sx; t = tx; tx += ix; n = [-sx, 0, 0]; } else if (ty < tz) { y += sy; t = ty; ty += iy; n = [0, -sy, 0]; } else { z += sz; t = tz; tz += iz; n = [0, 0, -sz]; }
    }
    return null;
  }
  hit(o, d, x, y, z, id, n, t) { return { x, y, z, id, nx: n[0], ny: n[1], nz: n[2], t, px: o.x + d.x * t, py: o.y + d.y * t, pz: o.z + d.z * t }; }

  /** Collect world-space collision boxes overlapping the given AABB. */
  boxes(x0, y0, z0, x1, y1, z1, out) {
    out.length = 0;
    for (let y = Math.floor(y0 - 0.001); y <= Math.floor(y1); y++) for (let z = Math.floor(z0); z <= Math.floor(z1); z++) for (let x = Math.floor(x0); x <= Math.floor(x1); x++) {
      const id = this.get(x, y, z); if (!SOLID[id]) continue;
      for (const b of BOXES[SHP[id]]) out.push(x + b[0], y + b[1], z + b[2], x + b[3], y + b[4], z + b[5]);
    }
    return out;
  }
  free(x, y, z, r = 0.3, h = 1.8) {
    const o = this.boxes(x - r, y, z - r, x + r, y + h, z + r, []);
    for (let i = 0; i < o.length; i += 6) if (x + r > o[i] && x - r < o[i + 3] && y + h > o[i + 1] + 1e-4 && y < o[i + 4] - 1e-4 && z + r > o[i + 2] && z - r < o[i + 5]) return false;
    return true;
  }
  pointSolid(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), id = this.get(X, Y, Z); if (!SOLID[id]) return false;
    const s = SHP[id]; if (s === 0) return true;
    return BOXES[s].some((b) => x - X >= b[0] && x - X <= b[3] && y - Y >= b[1] && y - Y <= b[4] && z - Z >= b[2] && z - Z <= b[5]);
  }

  packEdits() { const o = []; for (const [k, m] of this.edits) { const a = []; for (const [i, id] of m) a.push(i * 256 + id); o.push([k, a]); } return o; }
  loadEdits(list) {
    for (const [k, a] of list) {
      if (!Number.isFinite(k) || !Array.isArray(a)) continue;
      const m = new Map(); for (const v of a) { const id = v & 255, i = v >>> 8; if (id < NB && i < 256 * WH) m.set(i, id); } this.edits.set(k, m);
      const c = this.chunks.get(k); if (c?.data) { for (const [i, id] of m) c.data[i] = id; c.dirty = true; }
    }
  }
}

const tmp = [];
/** Swept AABB movement with auto step-up. `a`: {pos, vel, r, h, ground}. */
export function moveBody(w, a, dt, step = 0.6) {
  const { pos: p, vel: v, r, h } = a; a.hitWall = false; a.hitY = 0;
  const wasG = a.ground; a.ground = false;
  const dx = v.x * dt, dy = v.y * dt, dz = v.z * dt;
  w.boxes(p.x - r + Math.min(dx, 0), p.y + Math.min(dy, 0) - 0.05, p.z - r + Math.min(dz, 0), p.x + r + Math.max(dx, 0), p.y + h + Math.max(dy, 0) + step, p.z + r + Math.max(dz, 0), tmp);
  const B6 = tmp, n = B6.length, E = 1e-4;
  const sweep = (ax, d) => {
    if (!d) return 0; const q = ax === 0 ? 'x' : ax === 1 ? 'y' : 'z';
    for (let i = 0; i < n; i += 6) {
      if (ax !== 0 && (p.x + r <= B6[i] + E || p.x - r >= B6[i + 3] - E)) continue;
      if (ax !== 1 && (p.y + h <= B6[i + 1] + E || p.y >= B6[i + 4] - E)) continue;
      if (ax !== 2 && (p.z + r <= B6[i + 2] + E || p.z - r >= B6[i + 5] - E)) continue;
      const lo = ax === 1 ? p.y : p[q] - r, hi = ax === 1 ? p.y + h : p[q] + r;
      if (d > 0 && hi <= B6[i + ax] + E) d = Math.min(d, B6[i + ax] - hi); else if (d < 0 && lo >= B6[i + 3 + ax] - E) d = Math.max(d, B6[i + 3 + ax] - lo);
    }
    p[q] += d; return d;
  };
  const my = sweep(1, dy); if (Math.abs(my - dy) > 1e-6) { a.hitY = v.y; if (dy < 0) a.ground = true; v.y = 0; }
  const sx = p.x, sy = p.y, sz = p.z;
  let mx = sweep(0, dx), mz = sweep(2, dz);
  if ((Math.abs(mx - dx) > 1e-6 || Math.abs(mz - dz) > 1e-6) && (wasG || a.ground) && step > 0) {
    const fx = p.x, fy = p.y, fz = p.z; p.x = sx; p.y = sy; p.z = sz;
    const up = sweep(1, step), ux = sweep(0, dx), uz = sweep(2, dz); sweep(1, -up);
    if (Math.hypot(ux, uz) > Math.hypot(mx, mz) + 1e-4) { mx = ux; mz = uz; a.ground = true; a.stepped = p.y - sy; } else { p.x = fx; p.y = fy; p.z = fz; }
  }
  if (Math.abs(mx - dx) > 1e-6) { v.x = 0; a.hitWall = true; } if (Math.abs(mz - dz) > 1e-6) { v.z = 0; a.hitWall = true; }
}
