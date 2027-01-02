// Second weapon batch: new abilities, bombs, and fire or poison fields. Mixed into Game.
import * as THREE from '../lib/three.module.min.js';
import { B, SOLID } from './blocks.js';
import { ITEMS, RAR, mk, stat, ench, rgb } from './items.js';
import { clamp } from './noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1) => (Math.random() - 0.5) * 2 * a, UP = V(0, 1, 0);
const ZONE = { fire: [1, 0.42, 0.08], venom: [0.35, 1, 0.12], wind: [0.75, 0.85, 0.95], orbit: [0.5, 0.8, 1], sentry: [0.3, 0.85, 1], mine: [1, 0.15, 0.1] };

export const arsenal = {
  // ---- fields that stay on the ground ----
  /** x: {v: [x, z] drift speed, id: actor it follows, dmg}. */
  zone(k, p, r, dur, by, it, x = {}) { this.addZone(k, p, r, dur, by, it, x); this.tell({ t: 'fx', k: 'zone', z: k, p: p.toArray().map((v) => +v.toFixed(2)), s: r, d: dur, v: x.v, id: x.id }); },
  addZone(k, p, r, dur, by = null, it = null, x = {}) { if (!Object.hasOwn(ZONE, k)) return; this.zones ??= []; if (this.zones.length > 24) this.zones.shift(); this.zones.push({ k, p: p.clone(), r, dur, by, it, ...x, t: 0, n: 0 }); if (!x.hush) this.audio.play({ fire: 'fire', venom: 'splash', wind: 'vortex', orbit: 'swing', sentry: 'forge', mine: 'stick' }[k], p); },
  /** Nothing solid between two points. */
  clear(p, q) { const d = q.clone().sub(p), l = d.length(); return !this.world.raycast(p, d.divideScalar(l || 1), l - 0.3); },
  updateZones(dt) {
    if (!this.zones?.length) return; for (const z of this.zones) {
      z.t += dt; if (z.k === 'wind' || z.k === 'orbit') { this.swirl(z, dt); continue; } if (z.k === 'sentry' || z.k === 'mine') { this.runDevice(z, dt); continue; }
      const { p, r } = z, c = ZONE[z.k], n = dt * 26 * r * 0.5 * this.fx.scale; for (let i = 0; i < n || (i < n + 1 && Math.random() < n % 1); i++) { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r; this.fx.glow(p.x + Math.cos(a) * d, p.y + 0.1 + Math.random() * 0.3, p.z + Math.sin(a) * d, rnd(0.4), z.k === 'fire' ? 1.5 + Math.random() * 2 : 0.3 + Math.random() * 0.6, rnd(0.4), c, z.k === 'fire' ? 0.4 : 0.55, z.k === 'fire' ? 0.5 : 1); } this.fx.extra?.push({ x: p.x, y: p.y + 0.8, z: p.z, c: c.map((v) => v * 3), r: r * 2.2 });
      if (z.by && (z.n -= dt) <= 0) { z.n = 0.5; for (const [b] of this.actorsNear(V(p.x, p.y + 0.9, p.z), r + 0.6, z.by)) this.hit(z.by, b, z.k === 'fire' ? 3 : 2, V(), { w: z.it?.id ?? '', proj: 1, ...(z.k === 'fire' ? { fire: 1.6 } : { venom: 2.5, frost: 0.6 }) }); }
    } this.zones = this.zones.filter((z) => z.t < z.dur);
  },
  /** Tornadoes and orbiting blades. */
  swirl(z, dt) {
    const { p, r, by } = z, c = ZONE[z.k], R = () => Math.random(); if (z.k === 'wind') {
      if (z.v) { p.x += z.v[0] * dt; p.z += z.v[1] * dt; } const f = this.floor(p); if (f !== null) p.y += (f - p.y) * Math.min(1, dt * 8); for (let i = 0; i < 9; i++) { const h = R() * 6, g = z.t * 9 + h * 1.3 + i * 2.1, w = 0.5 + h * 0.34; this.fx.glow(p.x + Math.cos(g) * w, p.y + h, p.z + Math.sin(g) * w, -Math.sin(g) * 8, 1.5, Math.cos(g) * 8, c, 0.34, 0.32); } for (const k of this.corpses) { const h = k.ch.rag?.hips; if (h && h.distanceTo(p) < 5) k.ch.rag.push((p.x - h.x) * dt * 14, 40 * dt, (p.z - h.z) * dt * 14); }
      if (by && (z.n -= dt) <= 0) { z.n = 0.25; for (const [b] of this.actorsNear(V(p.x, p.y + 2, p.z), r + 1, by)) { const q = b.center, v = V((p.x - q.x) * 2 - (q.z - p.z) * 1.5, q.y - p.y < 5 ? 5 : -1, (p.z - q.z) * 2 + (q.x - p.x) * 1.5); if (b.ch.rag && !by.bot) { if (b.mine) this.impulse(b, v, 1); else this.tell({ t: 'imp', id: b.id, k: v.toArray(), s: 1 }); this.hit(by, b, z.dmg * 0.25, V(), { w: z.it.id, proj: 1 }); } else this.hit(by, b, z.dmg * 0.3, v, { rag: 1, w: z.it.id, proj: 1 }); } }
    } else {
      const a = this.actors.get(z.id); if (!a || a.dead) { z.t = z.dur; return; } p.copy(a.center); for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) { const g = z.t * 6 - k * 0.1 + i * 2.094; this.fx.glow(p.x + Math.cos(g) * r, p.y + 0.15 + Math.sin(g * 2) * 0.15, p.z + Math.sin(g) * r, 0, 0, 0, c, 0.5 - k * 0.12, 0.09); } this.fx.extra?.push({ x: p.x, y: p.y, z: p.z, c: c.map((v) => v * 2), r: 6 });
      if (by && (z.n -= dt) <= 0) { z.n = 0.35; for (const [b] of this.actorsNear(p, r + 0.9, by)) { const v = b.center.sub(p).setY(0).normalize().multiplyScalar(5); v.y = 2.5; this.hit(by, b, z.dmg, v, { w: z.it.id, proj: 1 }); } }
    }
  },
  /** Ground height under a point, for effects that hug the floor. */
  floor(p) { let y = Math.floor(p.y + 1.5); for (let i = 0; i < 7; i++, y--) if (SOLID[this.world.get(Math.floor(p.x), y, Math.floor(p.z))]) return y + 1; return null; },

  // ---- throwables that go off on impact ----
  bomb(k, p, a) {
    const it = mk(k), d = ITEMS[k], ring = (s, c, snd) => this.fxAll({ k: 'ring', p: p.toArray(), s, c, a: snd }); switch (k) {
      case 'snowball': this.fxAll({ k: 'ring', p: p.toArray(), s: 0.9, c: [0.8, 0.9, 1], a: 'stick' }); break;
      case 'frostbomb': ring(d.aoe, [0.3, 0.75, 1], 'ice'); for (const [b] of this.actorsNear(p, d.aoe, a)) this.hit(a, b, d.dmg, V(0, 2, 0), { frost: 5, stun: 1.3, w: k, proj: 1 }); break;
      case 'firebomb': this.explode(p, 2.4, d.dmg, a, { w: k, soft: 1 }); this.zone('fire', p, 3.2, 5.5, a, it); break;
      case 'voidbomb': this.addVortex(p.clone().add(V(0, 1, 0)), a, it); this.tell({ t: 'fx', k: 'vortex', p: [p.x, p.y + 1, p.z] }); break;
      case 'stormbottle': for (let i = 0; i < 5; i++) this.after(0.1 + i * 0.2, () => { const n = this.actorsNear(p, 6, a)[i]; this.skyStrike(a, it, n ? n[0].center : p.clone().add(V(rnd(3.5), 0, rnd(3.5))), 2.8); }); ring(4, [1, 0.9, 0.3], 'zap'); break;
      case 'boingbomb': for (const [b, q] of this.actorsNear(p, d.aoe, null)) { const f = 1 - (q / d.aoe) * 0.45, o = b.center.sub(p).setY(0).normalize().multiplyScalar(5 * f); o.y = 20 * f; if (b === a) { this.impulse(a, o); a.noFall = 5; } else this.hit(a, b, d.dmg, o, { rag: 1.5, w: k, proj: 1 }); } ring(d.aoe, [1, 0.35, 0.7], 'flop'); this.fxAll({ k: 'ring', p: [p.x, p.y + 0.6, p.z], s: d.aoe * 0.6, c: [1, 0.9, 0.4], a: 'pad' }); break;
    }
  },

  // ---- abilities ----
  /** Called by ability() for the ids it does not know. */
  ability2(a, it, aim, id, s, pw, R, ring) {
    const W = this.world, from = (d, k = 0.7) => a.eye.addScaledVector(d, k), flat = V(aim.x, 0, aim.z).normalize(), at = (far) => { const t = this.cone(a, far, 0.1)[0]; if (t) return t[0].center; const h = W.raycast(a.eye, aim, far); return h ? V(h.px + h.nx * 0.2, h.py + h.ny * 0.1, h.pz + h.nz * 0.2) : a.eye.addScaledVector(aim, far); }, fan = (i, n, w) => aim.clone().applyAxisAngle(UP, (i / (n - 1) - 0.5) * w), c = RAR[R].c;
    switch (id) {
      case 'flurry': for (let i = 0; i < 8; i++) this.after(i * 0.085, () => { if (a.dead || a.ch.rag) return; this.swing(a, i % 2 ? 'stab' : 'thrust', 0.16); if (a === this.me) this.vmGo('thrust'); for (const [b] of this.cone(a, s.reach + 0.7, 0.35).slice(0, 2)) this.strike(a, b, it, s.dmg * 0.55 * pw, i === 7 ? 13 : 1.5, i === 7 ? { rag: 1 } : {}); }); break;
      case 'fissure': { this.swing(a, 'smash', 0.4, false); const o = a.pos.clone(), seen = new Set(); let y = o.y; for (let i = 1; i < 11 + R; i++) this.after(0.12 + i * 0.045, () => { const p = V(o.x + flat.x * i * 1.25, y, o.z + flat.z * i * 1.25), f = this.floor(p); if (f === null) return; p.y = y = f; this.fxAll({ k: 'ring', p: [p.x, p.y + 0.1, p.z], s: 1.7, c: [1, 0.55, 0.2], a: i % 2 ? 'thud' : '' }); const g = W.get(Math.floor(p.x), Math.floor(p.y - 0.5), Math.floor(p.z)); if (g) for (let k = 0; k < 4; k++) this.fx.cube(p.x + rnd(0.7), p.y + 0.2, p.z + rnd(0.7), rnd(2), 5 + Math.random() * 4, rnd(2), this.fx.color(g), 0.22, 1.2); for (const [b] of this.actorsNear(V(p.x, p.y + 0.9, p.z), 2, a)) if (!seen.has(b)) { seen.add(b); this.strike(a, b, it, s.dmg * 1.2 * pw, 5, { up: 11, rag: 1.3, proj: 1 }); } }); if (a === this.me) this.fx.shake = 0.7; break; }
      case 'breath': this.swing(a, 'sweep', 0.45); for (const [b] of this.cone(a, 8 + R * 0.4, 0.5)) this.strike(a, b, it, s.dmg * 1.1 * pw, 9, { fire: 4, proj: 1 }); this.fxAll({ k: 'breath', p: from(aim).toArray(), v: aim.toArray() }); for (const k of [3, 6]) { const p = a.pos.clone().addScaledVector(flat, k), f = this.floor(p); if (f !== null) { p.y = f; this.zone('fire', p, 1.9, 3.5, a, it); } } break;
      case 'yank': { const t = this.cone(a, 14 + R, 0.3)[0]; this.swing(a, 'slash', 0.3); if (!t) return false; const b = t[0], v = a.center.sub(b.center), l = v.length(); v.normalize().multiplyScalar(Math.min(25, 7 + l * 1.4)); v.y = 5; this.fxAll({ k: 'bolt', p: from(aim, 0.3).toArray(), q: b.center.toArray(), l: 0.25 }); this.strike(a, b, it, s.dmg * pw, 0, { proj: 1 }); this.hit(a, b, 1, v, { rag: 0.8, w: it.id, proj: 1 }); this.audio.play('hook'); break; }
      case 'bonk': { const t = this.cone(a, s.reach + 1.2, 0.4)[0]; this.swing(a, 'smash', 0.35); if (!t) { this.audio.play('heavy', a.center); break; } this.strike(a, t[0], it, s.dmg * 2.2 * pw, 20, { stun: 2.2, rag: 1.8, crit: true, at: 1 }); const q = t[0].center; this.fxAll({ k: 'ring', p: [q.x, q.y + 0.9, q.z], s: 2.4, c: [1, 0.85, 0.3], a: 'forge' }); break; }
      case 'fishstorm': { const n = 7 + R; for (let i = 0; i < n; i++) this.after(i * 0.05, () => { const d = fan(i, n, 0.8).add(V(0, 0.12 + Math.random() * 0.12, 0)).normalize(); this.fire(a, 'fish', from(d), d.multiplyScalar(25), { it, dmg: s.dmg * 1.4 * pw, kb: 15, c, rag: 0.8, quiet: i % 3 }); }); this.swing(a, 'slash', 0.35); break; }
      case 'bash': { const seen = new Set(); a.vel.x = flat.x * (17 + R); a.vel.z = flat.z * (17 + R); a.kbT = 0.3; this.swing(a, 'thrust', 0.4); for (let i = 0; i < 7; i++) this.after(i * 0.045, () => { if (a.dead) return; for (const [b] of this.actorsNear(a.center, 2.4, a)) if (!seen.has(b)) { seen.add(b); this.strike(a, b, it, s.dmg * 1.8 * pw, 17, { rag: 1.5 }); this.audio.play('forge', b.center); } }); break; }
      case 'snipe': this.fire(a, 'quarrel', from(aim), aim.clone().multiplyScalar(115), { it, dmg: s.dmg * 2.1 * pw, kb: 16, c, pierce: 9 }); a.vel.addScaledVector(aim, -5); this.swing(a, 'recoil', 0.35, false); if (a === this.me) { this.kick = 0.08; this.fx.shake = 0.45; } break;
      case 'overdrive': for (let i = 0; i < 26 + R * 3; i++) this.after(i * 0.042, () => { if (a.dead || a.ch.rag || a.held?.id !== it.id) return; const d = a.dir.add(V(rnd(0.06), rnd(0.06), rnd(0.06))).normalize(); this.fire(a, 'pellet', from(d, 0.6), d.multiplyScalar(78), { it, dmg: s.dmg * 1.15 * pw, kb: 1.2, c, quiet: i % 2 }); if (i % 3 === 0) this.swing(a, 'recoil', 0.12, false); if (a === this.me) this.vmKick = 0.7; }); break;
      case 'trirang': for (let i = 0; i < 3; i++) { const d = fan(i, 3, 0.55); this.fire(a, 'rang', from(d), d.multiplyScalar(29), { it, dmg: s.dmg * pw, kb: s.kb, c, quiet: i }); } this.swing(a, 'slash', 0.3, false); break;
      case 'firebird': { const n = 3 + Math.ceil(R / 2); for (let i = 0; i < n; i++) this.after(i * 0.09, () => { const d = fan(i, n, 0.9).add(V(0, 0.15, 0)).normalize(); this.fire(a, 'fire', from(d), d.multiplyScalar(26), { it, dmg: s.dmg * 0.7 * pw, kb: 5, aoe: 2, home: 1.6, c }); }); this.swing(a, 'recoil', 0.3, false); break; }
      case 'cloud': { const p = at(26), f = this.floor(p); if (f !== null) p.y = f; this.zone('venom', p, 4 + R * 0.25, 5.5, a, it); this.swing(a, 'cast', 0.4, false); break; }
      case 'bloom': this.heal(a, 30 + R * 8); a.buffs.regen = Math.max(a.buffs.regen ?? 0, 5); a.burn = a.venom = a.slow = 0; for (const [b] of this.actorsNear(a.center, 5.5, a)) this.strike(a, b, it, s.dmg * 0.8 * pw, 13, { proj: 1 }); ring(5.5, [1, 0.45, 0.75], 'ench'); this.fxAll({ k: 'petals', p: a.pos.toArray() }); this.swing(a, 'cast', 0.4, false); break;
      case 'meteor': { const p = at(50); ring(4.5, [1, 0.5, 0.15], 'horn', p); for (let i = 0; i < 4 + R; i++) this.after(0.35 + i * 0.22, () => { const t = this.actorsNear(p, 7, a)[0], q = i % 2 && t ? t[0].center : p.clone().add(V(rnd(4), 0, rnd(4))), s0 = V(q.x + 7, q.y + this.roof(q, 30), q.z + rnd(5)); this.fire(a, 'comet', s0, q.sub(s0).normalize().multiplyScalar(44), { it, dmg: s.dmg * 1.5 * pw, kb: 14, aoe: 3.4, c, quiet: i % 2 }); }); this.swing(a, 'cast', 0.45, false); break; }
      case 'nuke': this.nuke(a, it, s, at(90), R, pw); this.swing(a, 'recoil', 0.5, false); break;
      case 'orbit': this.zone('orbit', a.center, 2.5, 5, a, it, { id: a.id, dmg: s.dmg * 0.45 * pw }); break;
      case 'tornado': { this.swing(a, 'cast', 0.4, false); this.zone('wind', a.pos.clone().addScaledVector(flat, 2.5), 3, 4, a, it, { v: [flat.x * 7, flat.z * 7], dmg: s.dmg * 1.3 * pw }); break; }
      case 'timestop': this.swing(a, 'cast', 0.4, false); for (const [b] of this.actorsNear(a.center, 8 + R * 0.5, a)) this.hit(a, b, s.dmg * 0.4, V(), { stun: 2 + R * 0.1, frost: 2.4, w: it.id, proj: 1 }); for (const q of [3, 6, 9]) ring(q, [0.7, 0.8, 1], q === 3 ? 'warp' : ''); if (a === this.me) this.R.fx.flash = 0.4; break;
      case 'overload': for (const k of ['power', 'speed']) a.buffs[k] = Math.max(a.buffs[k] ?? 0, 7); ring(3, [1, 0.3, 0.2], 'horn'); this.fxAll({ k: 'flare', p: a.pos.toArray() }); break;
      case 'bubble': a.protect = Math.max(a.protect, 2.5 + R * 0.15); ring(2.2, [0.4, 0.9, 1], 'pad'); ring(1.4, [0.4, 0.9, 1]); break;
      case 'rewind': { const h = a.hist?.[0]; if (!h) return false; const hp = Math.max(a.hp, Math.min(a.maxHp, h.hp)); this.warp(a, h.p); a.hp = hp; a.burn = a.venom = a.slow = 0; a.hist = []; ring(2.5, [0.7, 0.5, 1], 'ench'); break; }
      default: return this.ability3(a, it, aim, id, s, pw, R, ring);
    } return true;
  },

  // ---- enchantments on armour ----
  /** Before damage lands. Returns true if the hit is cancelled. */
  armourSaves(a, by, d, o) {
    const E = (k) => a.sumE(k), now = this.now ?? 0, c = a.center, foe = by && by !== a && !o.true; if (d < 2 || o.w === 'void') return false; if (foe && a.leapT > now) return true;
    const pr = foe && !o.thorn && ench(a.held, 'parry'); if (pr && now - (a.swingT ?? -9) < 0.35 && !(a.parryT > now)) { a.parryT = now + 2.5; const p = c.clone().addScaledVector(a.dir, 0.7); this.fxAll({ k: 'ring', p: p.toArray(), s: 1.5, c: [1, 1, 1], a: 'forge' }); const v = by.center.sub(c).setY(0).normalize().multiplyScalar(7); v.y = 3; this.hit(a, by, 2, v, { stun: 0.5 + pr * 0.6, thorn: 1, proj: 1 }); if (a === this.me) { this.ui.toast('Parried!'); this.hitStop = 0.1; } return true; }
    const w = E('ward'); if (w && d >= 4 && o.w !== 'fire' && o.w !== 'venom' && !(a.wardT > now)) { a.wardT = now + Math.max(4, 15 - w * 3); this.proc(a, 'ward'); this.fxAll({ k: 'ring', p: [c.x, c.y, c.z], s: 1.8, c: [0.3, 0.65, 1], a: 'pad' }); this.fxAll({ k: 'ring', p: [c.x, c.y + 0.7, c.z], s: 1.2, c: [0.3, 0.65, 1] }); return true; }
    if (!foe) return false; const vo = a.armour.reduce((n, i) => n + (ITEMS[i?.id]?.mat === 'voidite'), 0); if (vo && !o.thorn && Math.random() < vo * 0.07) { this.fxAll({ k: 'ring', p: c.toArray(), s: 1.6, c: [0.6, 0.2, 1], a: 'warp' }); return true; } const dg = E('dodge'); if (dg && !o.thorn && Math.random() < Math.min(0.5, dg * 0.12)) { this.proc(a, 'dodge'); for (let i = 0; i < 10; i++) { const g = Math.random() * 6.28, r = 1.5 + Math.random() * 3.5, x = a.pos.x + Math.cos(g) * r, z = a.pos.z + Math.sin(g) * r, f = this.floor(V(x, a.pos.y + 0.5, z)); if (f !== null && this.world.free(x, f + 0.02, z)) { this.warp(a, V(x, f + 0.05, z)); break; } } return true; }
    const mi = E('mirror'); if (mi && o.proj && !o.thorn && !o.blast && !(a.mirrorT > now)) { a.mirrorT = now + Math.max(2, 10 - mi * 3); this.proc(a, 'mirror'); this.fxAll({ k: 'ring', p: c.toArray(), s: 1.5, c: [0.9, 0.95, 1], a: 'ice' }); const v = by.center.sub(a.eye).normalize(); this.fire(a, 'quarrel', a.eye.addScaledVector(v, 0.8), v.multiplyScalar(70), { it: a.held, dmg: d * 1.2, kb: 6, c: '#ffffff', np: 1 }); return true; }
    const cl = E('cloak'); if (cl && !o.thorn && !(a.cloakT > now)) { a.cloakT = now + 1.5; this.proc(a, 'cloak'); const p = by.center; this.fxAll({ k: 'bolt', p: [p.x, p.y + 20, p.z], q: p.toArray(), l: 0.3, a: 'thunder' }); this.hit(a, by, 8 + cl * 6, V(0, 4, 0), { thorn: 1, proj: 1, stun: 0.35 }); }
    if (!o.proj && a.armour.some((i) => ITEMS[i?.id]?.mat === 'sapphire')) this.hit(a, by, 0.5, V(), { thorn: 1, proj: 1, frost: 1.6 }); if (!o.proj) { const n = a.armour.reduce((n, i) => n + (ITEMS[i?.id]?.mat === 'scrap'), 0); if (n && !o.thorn) this.hit(a, by, n, V(), { thorn: 1, proj: 1 }); } const th = E('thorn'); if (th && !o.thorn) { this.proc(a, 'thorn'); this.hit(a, by, d * 0.3 * th, V(), { thorn: 1, proj: 1 }); } return false;
  },
  /** Second Life. Returns true if the actor was saved. */
  cheatDeath(a, w) {
    const l = a.sumE('life'), now = this.now ?? 0; if (!l || (a.lifeT ?? 0) > now || w === 'void') return false; a.lifeT = now + Math.max(30, 110 - l * 25); this.proc(a, 'life'); a.hp = a.maxHp * 0.4; a.protect = 1.5; a.burn = a.venom = 0; const c = a.center; this.fxAll({ k: 'ring', p: c.toArray(), s: 6, c: [1, 0.8, 0.25], a: 'level' }); this.fxAll({ k: 'flare', p: a.pos.toArray() });
    for (const [b] of this.actorsNear(c, 5.5, a)) { const v = b.center.sub(c).setY(0).normalize().multiplyScalar(18); v.y = 9; this.hit(a, b, 10, v, { rag: 1.4, thorn: 1, proj: 1 }); } if (a === this.me) this.ui.toast('Second Life saved you!'); return true;
  },
  /** Twice a second for everyone this computer controls. */
  armourTick(a) {
    this.wisp(a);
    const au = a.sumE('aura'); if (au) { for (const [b] of this.actorsNear(a.center, 3 + au * 0.8, a)) this.hit(a, b, 2.5, V(), { fire: 1.5, proj: 1, thorn: 1 }); if (this.actorsNear(a.center, 9, a).length) for (let i = 0; i < 10; i++) { const g = Math.random() * 6.28, r = 2.6 + au * 0.8; this.fx.glow(a.pos.x + Math.cos(g) * r, a.pos.y + 0.2, a.pos.z + Math.sin(g) * r, 0, 2, 0, [1, 0.42, 0.08], 0.3, 0.5); } }
    if (a.sumE('trail') && a.ground && !a.sneak && Math.hypot(a.vel.x, a.vel.z) > 5.6) this.zone('fire', a.pos.clone(), 0.8, 1.8, a, null, { hush: 1 }); (a.hist ??= []).push({ p: a.pos.clone(), hp: a.hp }); if (a.hist.length > 8) a.hist.shift();
  },
  fuelMax: (a) => 2 + a.sumE('jet') * 1.5,
  /** Jetpack: is it on this frame? Sneaking switches it on, except on the ground while looking down. */
  jetOn(a, i, wet, dt) {
    if (!a.E.jet) return false; const mx = this.fuelMax(a); a.fuel ??= mx; if (a.ground) a.fuel = Math.min(mx, a.fuel + dt * mx * 0.7); const on = i.sneak && !wet && !a.fly && !a.climb && a.stun <= 0 && !(a.ground && a.pitch < -0.4) && a.fuel > (a.jetting ? 0 : 0.35); if (a.jetting && !on) a.noFall = 4; return on;
  },
  /** Fly where you look, with momentum. Jump is the boost. */
  jet(a, i, dt) {
    if (!a.jetting) return; const d = a.dir, bo = i.jump, sp = (14 + a.sumE('jet') * 1.5) * (bo ? 1.6 : 1), k = 1 - Math.exp(-dt * (bo ? 3.4 : 2.4)), l = Math.hypot(i.x, i.z) || 1, v = a.vel; if (a.ground) { v.y = Math.max(v.y, 6); a.ground = false; } v.y += 27 * (a.G ?? 1) * dt; v.x += (d.x * sp + (i.x / l) * 4 - v.x) * k; v.y += (d.y * sp + 1.5 - v.y) * k; v.z += (d.z * sp + (i.z / l) * 4 - v.z) * k; a.fuel -= dt * (bo ? 1.7 : 1); a.noFall = Math.max(a.noFall ?? 0, 1); a.jumps = 9;
  },

  /** Does a raised shield face the attacker? */
  guarded(a, by) { const g = ITEMS[a.held?.id]?.guard; if (!g || !by || a.ch.rag || a.stun > 0) return 0; const d = by.center.sub(a.center).setY(0).normalize(), f = a.dir.setY(0).normalize(); return f.dot(d) > 0.25 ? Math.min(0.85, g + a.held.r * 0.05) : 0; },
  /** Gliders turn a fall into forward flight. */
  glide(a, i, dt) {
    const d = ITEMS[a.held?.id]; if (!d?.glide || a.ground || a.fly || a.climb || a.swim || a.slamming || i.sneak || a.vel.y > -1) return a.gliding = false; const r = a.held.r, f = a.dir.setY(0).normalize(), sp = 9 + r * 1.3, k = 1 - Math.exp(-dt * 2.2); a.vel.y = Math.max(a.vel.y, -2.6 + r * 0.25); a.vel.x += (f.x * sp - a.vel.x) * k; a.vel.z += (f.z * sp - a.vel.z) * k; a.kbT = Math.max(a.kbT ?? 0, 0.05); if (Math.random() < dt * 14) this.fx.glow(a.pos.x + rnd(1.2), a.pos.y + 1.9, a.pos.z + rnd(1.2), -f.x * 2, 0, -f.z * 2, [0.7, 0.85, 1], 0.1, 0.5); return a.gliding = true;
  },
};
export const radarRange = (i) => (ITEMS[i.id].radar ? 24 + i.r * 7 : 14 + ench(i, 'sense') * 12);
