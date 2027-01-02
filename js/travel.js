// Getting between the normal world, Space and the Underworld, and the Scrap Teleporter. Mixed into Game.
import * as THREE from '../lib/three.module.min.js';
import { B, BLOCKS, SOLID } from './blocks.js';
import { BIOMES, BORDER, DIM, DIMS, LAVA_Y, dimOf, toDim } from './biomes.js';
import { ITEMS } from './items.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const SPACE_Y = 126.5, WARM = 1;
const HELLO = { 1: 'Space. Gravity is weak and the aliens are not friendly. Jump off an island to fall back home', 0: 'Back in the normal world', [-1]: 'The Underworld. Find or build a Rift Stone to get home, or press H' };

export const travel = {
  /** Every frame for the local player, standing or flying through the air. */
  travelTick(a, dt) {
    if (a.dead || !this.world.loaded(a.pos.x, a.pos.z)) return; const p = a.pos, d = dimOf(p.x);
    if (a.settle) this.settle(a, d); if (d !== this.dim) { if (this.dim !== undefined) { this.ui.toast(HELLO[d]); this.audio.play('warp'); } this.dim = d; }
    if (d === 0 && p.y > 104 && !this.skyHint) { this.skyHint = 1; this.ui.toast('The sky is getting thin up here. Keep climbing to reach Space'); } if (d === 1 && p.y > 190) a.vel.y = Math.min(a.vel.y, -4); if (d === 0 && p.y > SPACE_Y) return this.goDim(a, 1); if (d === 1 && p.y < -6) return this.goDim(a, 0);
    const c = d * DIM, ox = p.x - c, lim = d ? DIM - 8192 - 60 : BORDER; if (Math.abs(ox) > lim || Math.abs(p.z) > BORDER) { p.x = c + Math.max(-lim, Math.min(lim, ox)); p.z = Math.max(-BORDER, Math.min(BORDER, p.z)); a.vel.x *= -0.5; a.vel.z *= -0.5; if (!(this.edgeT > this.now)) { this.edgeT = this.now + 4; this.ui.toast('This is the edge of the world'); } }
    // gates: the Underworld Gate pulls you in at once, a Rift Stone needs a moment
    const x = Math.floor(p.x), z = Math.floor(p.z), un = this.world.get(x, Math.floor(p.y - 0.2), z), at = this.world.get(x, Math.floor(p.y + 0.1), z); if (un === B.hellgate || at === B.hellgate) return this.goDim(a, -1);
    if (un !== B.riftstone || a.ch.rag) { this.riftT = 0; this.riftUsed = false; return; } if (this.riftUsed) return; const was = this.riftT; this.riftT = (was ?? 0) + dt; if (!was) this.audio.play('vortex', p); const g = this.riftT * 7; for (let i = 0; i < 2; i++) this.fx.glow(p.x + Math.cos(g + i * 3.14) * 0.9, p.y + this.riftT, p.z + Math.sin(g + i * 3.14) * 0.9, 0, 1, 0, [1, 0.25, 0.55], 0.3, 0.6);
    if (this.riftT > 1.6) { this.riftT = 0; this.riftUsed = true; this.goDim(a, d ? 0 : -1); }
  },
  /** Move to another realm, close to the same spot. */
  goDim(a, d) {
    const from = dimOf(a.pos.x), q = this.world.gen.spot(a.pos.x, a.pos.z, d), p = V(...q); if (from === 1 && d === 0) { p.set(toDim(a.pos.x, 0), SPACE_Y - 6, a.pos.z); } this.jump(a, p, d !== 0 || from !== 1); if (from === 1 && d === 0) a.vel.y = -12; this.riftUsed = true;
  },
  /** Jump to a place that may not be loaded yet. soft: look for safe ground there. */
  jump(a, p, soft) {
    this.release(); this.rope = null; this.homeT = 0; this.fxAll({ k: 'warp', p: a.pos.toArray() }); if (a.ch.rag) { a.ch.endRagdoll(); a.ragT = 0; } a.pos.copy(p); a.vel.set(0, 0, 0); a.noFall = 25; a.fallSafe = true; a.settle = soft ? 1 : 2; a.slamming = false; a.protect = Math.max(a.protect, 2.5); a.burn = 0; this.R.fx.flash = 0.8; this.stepY = 0; this.fxAll({ k: 'warp', p: p.toArray() });
  },
  /** First frame on loaded ground: stand on something solid that is not lava. */
  settle(a, d) {
    const w = this.world, p = a.pos, m = a.settle; a.settle = 0; if (d === 1 && m === 1) return; const ok = (x, y, z) => { const u = w.get(x, y - 1, z); return SOLID[u] && !BLOCKS[u].hurt && w.free(x + 0.5, y + 0.02, z + 0.5) && w.get(x, y, z) !== B.lava && w.get(x, y + 1, z) !== B.lava; };
    if (m === 2) { for (let i = 0; i < 40 && !w.free(p.x, p.y, p.z); i++) p.y += 0.25; return; } if (d === 0 && p.y > 130) return;
    for (let R = 0; R < 14; R++) for (let k = 0; k < Math.max(1, R * 6); k++) { const t = (k / Math.max(1, R * 6)) * 6.283, x = Math.floor(p.x + Math.cos(t) * R), z = Math.floor(p.z + Math.sin(t) * R), y0 = d < 0 ? LAVA_Y + 1 : w.top(x, z) + 1; for (let y = y0; y < (d < 0 ? 90 : y0 + 2); y++) if (ok(x, y, z)) { p.set(x + 0.5, y + 0.05, z + 0.5); return; } }
  },
  placeName(p) { return BIOMES[this.world.gen.column(Math.floor(p[0]), Math.floor(p[2])).b]; },

  // ---- Scrap Teleporter ----
  /** Three saved places. They belong to you, not to the item, so they also survive death. */
  saveSpot(k) { const a = this.me; if (a.dead) return; const p = a.pos.toArray().map((v) => +v.toFixed(2)); (this.spots ??= [null, null, null])[k] = { p, n: this.placeName(p), d: dimOf(p[0]) }; this.audio.play('ench'); this.ui.toast(`Place ${k + 1} saved`); this.fxAll({ k: 'ring', p: [p[0], p[1] + 0.1, p[2]], s: 2.4, c: [1, 0.6, 0.2] }); this.ui.dirty(); },
  clearSpot(k) { if (this.spots) this.spots[k] = null; this.ui.dirty(); },
  hasTele() { return this.creative || this.inv.some((i) => i && ITEMS[i.id].tele); },
  goSpot(k) {
    const s = this.spots?.[k], a = this.me; if (!s || a.dead) return false; if (!this.hasTele()) { this.ui.toast('You need your Scrap Teleporter for that'); return false; } if (this.teleCd > this.now) { this.ui.toast(`The teleporter is cooling down: ${Math.ceil(this.teleCd - this.now)}s`); this.audio.play('deny'); return false; }
    this.teleCd = this.now + WARM + Math.max(1, 6 - (this.inv.find((i) => i && ITEMS[i.id].tele)?.r ?? 0)); this.audio.play('vortex', a.pos); for (let i = 0; i < 5; i++) this.after(i * WARM / 5, () => { if (!a.dead) this.fxAll({ k: 'ring', p: [a.pos.x, a.pos.y + i * 0.4, a.pos.z], s: 1.7 - i * 0.2, c: [1, 0.55, 0.2] }); });
    this.after(WARM, () => { if (a.dead) return; this.jump(a, V(...s.p), false); this.ui.toast(`Teleported to place ${k + 1}: ${s.n}`); }); return true;
  },
  /** Pocket Rocket: straight up, all the way. */
  rocketUp(a) {
    if (dimOf(a.pos.x) !== 0) { this.ui.toast(dimOf(a.pos.x) > 0 ? 'You are already in space' : 'There is a roof above you. Use it outside'); this.audio.play('deny'); return false; } const t = this.world.top(a.pos.x, a.pos.z); if (t > a.pos.y + 1) { this.ui.toast('Something is above you. Go outside first'); this.audio.play('deny'); return false; }
    a.rocketT = this.now + 9; a.noFall = 12; this.audio.play('rocket', a.pos); this.fxAll({ k: 'flare', p: a.pos.toArray() }); this.fx.shake = 0.8; return true;
  },
  rocketTick(a, dt) { if (!(a.rocketT > this.now)) return; if (dimOf(a.pos.x) !== 0 || a.ch.rag || a.dead || a.sneak) { a.rocketT = 0; return; } a.vel.y += (30 - a.vel.y) * Math.min(1, dt * 2.5); a.ground = false; a.noFall = 12; const p = a.pos; for (let i = 0; i < 3; i++) this.fx.glow(p.x + (Math.random() - 0.5) * 0.4, p.y, p.z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 2, -9, (Math.random() - 0.5) * 2, [1, 0.5, 0.1], 0.4, 0.5); if (Math.random() < dt * 6) this.audio.play('fire', p, 0.5); },
};
