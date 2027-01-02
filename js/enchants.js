// What the more unusual enchantments do. Mixed into Game.
import * as THREE from '../lib/three.module.min.js';
import { ITEMS, RAR, ENCH, rgb, mk, stat, ench } from './items.js';
import { Character } from './character.js';
import { clamp } from './noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1) => (Math.random() - 0.5) * 2 * a, UP = V(0, 1, 0);
const flat = (d) => V(d.x, 0, d.z).normalize();

export const enchants = {
  /** Something just triggered: light it up on screen for the local player. */
  proc(a, k) { if (a === this.me) (this.procs ??= {})[k] = this.now; },

  // ---- every weapon ----
  /** Just before a hit lands. Changes the effects in q and returns the damage. */
  preHit(a, b, it, d, q) {
    const E = (k) => ench(it, k), now = this.now, c = b.center; let l;
    if ((l = E('combo'))) { a.comboN = now - (a.comboHitT ?? -9) < 4 ? Math.min(11, (a.comboN ?? 0) + 1) : 1; a.comboHitT = now; d *= 1 + (a.comboN - 1) * (0.04 + l * 0.04); if (a === this.me && a.comboN > 1) this.ui.combo(a.comboN - 1); }
    if ((l = E('mark'))) { const m = (a.marks ??= new Map()), n = (m.get(b.id) ?? 0) + 1; m.set(b.id, n % 3); if (m.size > 40) m.clear(); if (n === 3) { d *= 1.8 + l * 0.6; this.fxAll({ k: 'ring', p: c.toArray(), s: 3, c: [0.75, 0.1, 1], a: 'boom' }); this.fxAll({ k: 'ring', p: [c.x, c.y + 0.6, c.z], s: 1.8, c: [1, 0.2, 0.4] }); } else this.fxAll({ k: 'ring', p: [c.x, c.y + 1.1, c.z], s: 0.4 + n * 0.3, c: [0.75, 0.1, 1] }); }
    if ((l = E('dizzy')) && Math.random() < 1 / (6 - l)) { q.dizzy = 1 + l; this.fxAll({ k: 'ring', p: [c.x, c.y + 1.1, c.z], s: 1, c: [1, 0.9, 0.2], a: 'flop' }); }
    if ((l = E('disarm')) && (a.disN = (a.disN ?? 0) + 1) >= [0, 12, 8][l]) { a.disN = 0; q.disarm = 1; }
    if ((l = E('curse'))) q.curse = 0.1 + l * 0.1; if ((l = E('greed'))) { const n = a === this.me ? this.count('coin') : a.ai?.bag?.find((i) => i.id === 'coin')?.n ?? 0; d *= 1 + Math.min(l * 0.35, n / (15 - l * 5) / 100); } if ((l = E('giant')) && b.hp > a.hp) d *= 1 + l * 0.4 * clamp((b.hp - a.hp) / 150, 0.15, 1);
    if ((l = E('charge'))) { if (now - (a.chT ?? -9) >= 3) { d *= l + 1.5; q.stun = Math.max(q.stun ?? 0, 0.5 + l * 0.4); this.fxAll({ k: 'bolt', p: [c.x, c.y + 12, c.z], q: c.toArray(), l: 0.3, a: 'thunder' }); } a.chT = now; }
    if (q.proj && (l = E('balloon'))) { q.float = 0.8 + l * 0.7; q.rag = 0; } return d;
  },
  /** Just after a hit landed. */
  postHit(a, b, it, d, k, q, spot) {
    const E = (n) => ench(it, n), now = this.now, w = it.id, soft = { w, proj: 1 }; let l;
    if ((l = E('chain'))) { const m = (a.links ??= new Map()); for (const [c, t] of m) { if (t < now || c.dead || !this.actors.has(c.id)) { m.delete(c); continue; } if (c === b) continue; this.fxAll({ k: 'bolt', p: spot.toArray(), q: c.center.toArray(), c: 1, l: 0.25 }); this.hit(a, c, d * (0.25 + l * 0.2), V(0, 1, 0), { ...soft }); } m.set(b, now + 6); }
    if ((l = E('well')) && !(a.wellT > now)) { a.wellT = now + 0.5; const r = 3 + l * 2; this.fxAll({ k: 'ring', p: spot.toArray(), s: r, c: [0.5, 0.2, 1], a: 'vortex' }); for (const [c] of this.actorsNear(spot, r, a)) if (c !== b) { const v = spot.clone().sub(c.center).multiplyScalar(2.6); v.y = 3.5; this.hit(a, c, 1.5, v, { ...soft }); } }
    if ((l = E('bowl')) && (q.rag || k.length() > 9)) { const seen = new Set([a, b]); for (let i = 1; i < 14; i++) this.after(i * 0.07, () => { for (const [c] of this.actorsNear(b.center, 1.6, a)) if (!seen.has(c)) { seen.add(c); const v = c.center.sub(b.center).setY(0).normalize().multiplyScalar(10); v.y = 6; this.hit(a, c, 6 + l * 6, v, { ...soft, rag: 1 }); this.audio.play('heavy', c.center); } }); }
    if ((l = E('plague')) && !(a.plagueT > now)) { a.plagueT = now + 0.9; const p = V(spot.x, spot.y - 0.5, spot.z), f = this.floor(p); if (f !== null) p.y = f; this.zone('venom', p, 1 + l * 0.7, 3, a, it); }
    if ((l = E('timebomb'))) this.timeBomb(a, b, it, l); if (q.crit && (l = E('falling'))) this.fallingStar(a, b, it, l);
    if ((l = E('pinata')) && Math.random() < 1 / (7 - l * 2)) for (let i = 0; i < 2; i++) this.dropItem(mk('coin', 1 + ((Math.random() * 2) | 0)), V(spot.x, spot.y + 0.6, spot.z), V(rnd(3), 5, rnd(3)));
    if ((l = E('spirit')) && (a.spiritN = (a.spiritN ?? 0) + 1) >= [0, 5, 3][l]) { a.spiritN = 0; if (!(a.spiritT > now)) { a.spiritT = now + 3; this.zone('orbit', a.center, 2.3, 3, a, it, { id: a.id, dmg: stat(it).dmg * 0.35 }); } }
    if (q.proj && (l = E('reel')) && ITEMS[w].proj && !(b.reelT > now)) { b.reelT = now + 0.4; const v = a.center.sub(spot), n = v.length(); v.normalize().multiplyScalar(Math.min(34, 4 + n * (l > 1 ? 1.7 : 0.9))); v.y = Math.max(v.y, 0) + 5; this.fxAll({ k: 'bolt', p: a.center.toArray(), q: spot.toArray(), l: 0.2 }); this.hit(a, b, 0.5, v, { ...soft, rag: 0.6 }); this.audio.play('hook'); }
  },
  /** What a hit with these extras does to the one who is hit. */
  suffer(a, k, o) {
    const now = this.now; if (o.curse > 0) { if (!(a.curseT > now)) this.fxAll({ k: 'ring', p: a.center.toArray(), s: 1.2, c: [0.6, 0.05, 0.5] }); a.curseT = now + 5; a.curseK = Math.min(0.5, o.curse); } if (o.dizzy > 0) { a.dizzyT = now + Math.min(4, o.dizzy); if (a.ai) { a.ai.lapse = Math.min(4, o.dizzy); a.ai.drift = Math.random() * 6.28; } } if (o.float > 0) a.floatT = now + Math.min(4, o.float);
    if (o.disarm && !a.mob) { const v = V(k.x * 0.4 + rnd(2), 5, k.z * 0.4 + rnd(2)), q = a.ai; let it = null; if (a === this.me) { it = this.cur; if (!it || ITEMS[it.id].max > 1 || this.creative) return; this.inv[this.sel] = null; this.select(this.sel); this.ui.toast('Your weapon was knocked away!'); } else if (q && a.held) { it = a.held; const n = q.bag.indexOf(it); if (n >= 0) q.bag.splice(n, 1); this.botEquip(a); } if (it) { this.dropItem(it, a.center, v); this.audio.play('forge', a.center); } }
  },
  /** Dodge: leap back out of trouble. */
  leapBack(a, l) {
    const now = this.now; if (a.leapCd > now || a.ch.rag || a.stun > 0 || a.swim) return false; const b = flat(a.dir).negate(), c = a.center; a.leapCd = now + 2.2 - l * 0.5; a.leapT = now + 0.35; a.vel.x = b.x * (16 + l * 2); a.vel.z = b.z * (16 + l * 2); a.vel.y = Math.max(a.vel.y, a.ground ? 5 : 3); a.ground = false; a.kbT = 0.3; a.noFall = Math.max(a.noFall ?? 0, 0.8);
    this.fxAll({ k: 'dash', p: c.toArray(), q: c.clone().addScaledVector(b, 5).toArray(), r: a.held?.r ?? 0 }); this.proc(a, 'leapback'); return true;
  },
  /** Shatter: the weapon is gone, and so is everyone nearby. */
  shatter(a, it) {
    const l = ench(it, 'shatter'), s = stat(it), r = 5 + l * 2, col = rgb(RAR[it.r].c).map((v) => v * v); if (!l) return false;
    if (a === this.me) { const n = this.inv.indexOf(it); if (n < 0) return false; this.inv[n] = null; } else if (a.ai) { const n = a.ai.bag.indexOf(it); if (n >= 0) a.ai.bag.splice(n, 1); }
    this.swing(a, 'spin', 0.5, false); a.noFall = 6; this.fxAll({ k: 'ring', p: a.center.toArray(), s: r * 0.5, c: col, a: 'vortex' }); if (a === this.me) { this.vmGo('sweep'); this.hitStop = 0; }
    this.after(0.3, () => {
      if (a === this.me) this.select(this.sel); else if (a.ai) this.botEquip(a); if (a.dead) return; const c = a.center; for (let i = 0; i < 3; i++) this.fxAll({ k: 'ring', p: [c.x, c.y - 0.6 + i * 0.6, c.z], s: r * (1 + i * 0.3), c: i ? col : [1, 0.8, 0.4], a: i ? '' : 'thunder' });
      for (const [b, q] of this.actorsNear(c, r + 1.5, a)) { const v = flat(b.center.sub(c)).multiplyScalar(46 + l * 8); v.y = 20 + l * 4; this.hit(a, b, Math.min(160, (s.dmg * (3.5 + l) + 20) * clamp(1.35 - q / (r + 3), 0.4, 1)), v, { rag: 3.5, w: it.id, proj: 1, crit: 1, blast: 1 }); }
      this.explode(c, r, 30, a, { self: false, w: it.id }); a.vel.y = Math.max(a.vel.y, 8); for (let i = 0; i < 50; i++) this.fx.glow(c.x, c.y, c.z, rnd(16), Math.random() * 14, rnd(16), col, 0.3, 1.2, -12); if (a === this.me) { this.fx.shake = 1.6; this.R.fx.flash = 0.7; this.ui.toast(`${ITEMS[it.id].n} shattered`); }
    }); return true;
  },

  // ---- melee ----
  /** Called for every swing. Returns a cooldown if the swing was replaced by something else. */
  swingProcs(a, it, s) {
    const E = (k) => ench(it, k), now = this.now, c = RAR[it.r].c; let l; a.swingT = now;
    if ((l = E('hurl')) && a.sneak && !(a.hurlT > now)) { a.hurlT = now + 1.1; const d = a.dir; this.fire(a, 'rang', a.eye.addScaledVector(d, 0.8), d.multiplyScalar(30), { it, dmg: s.dmg * (0.5 + l * 0.3), kb: s.kb * 0.6, np: 1, c }); this.swing(a, 'slash', 0.3, false); return Math.max(s.rate, 0.5); }
    if ((l = E('quake')) && !a.ground && !a.swim && a.vel.y < 0 && !(a.quakeT > now)) { const p = a.pos.clone(), f = this.floor(p), r = 2 + l; if (f !== null && p.y - f < 3) { a.quakeT = now + 1; p.y = f; this.after(0.12, () => { this.fxAll({ k: 'ring', p: [p.x, p.y + 0.1, p.z], s: r, c: [1, 0.65, 0.25], a: 'boom' }); for (const [b] of this.actorsNear(V(p.x, p.y + 0.8, p.z), r + 0.6, a)) this.strike(a, b, it, s.dmg * 0.7, 6, { up: 11, rag: 1, proj: 1, np: 1 }); if (a === this.me) this.fx.shake = 0.6; }); } }
    if ((l = E('twister')) && (a.twistN = (a.twistN ?? 0) + 1) >= [0, 6, 4][l]) { a.twistN = 0; const d = flat(a.dir); this.zone('wind', a.pos.clone().addScaledVector(d, 2.5), 2.5, 3, a, it, { v: [d.x * 8, d.z * 8], dmg: s.dmg * 0.8 }); } return 0;
  },

  // ---- orbital strike cannon ----
  /** One beam onto whatever you aim at. */
  orbital(a, it, s, dir) { const h = this.world.raycast(a.eye, dir, 90), t = this.cone(a, h ? Math.min(90, h.t + 1) : 90, 0.05)[0]; let p; if (t) p = t[0].pos.clone().add(V(0, 0.3, 0)); else if (h) p = V(h.px + h.nx * 0.2, h.py + h.ny * 0.2, h.pz + h.nz * 0.2); else { p = a.eye.addScaledVector(dir, 50); p.y = this.world.top(p.x, p.z) + 1.1; } this.skyBeam(a, it, p, { r: s.aoe * (1 + it.r * 0.06), dmg: s.dmg, d: 0.35 }); if (a === this.me) this.fx.shake = Math.max(this.fx.shake, 0.3); },
  skyBeam(a, it, p, o) {
    this.fxAll({ k: 'orb', p: p.toArray().map((v) => +v.toFixed(2)), s: +o.r.toFixed(1), d: +o.d.toFixed(2) });
    this.after(o.d, () => { for (const [b] of this.actorsNear(p.clone().add(V(0, 0.8, 0)), 2.2, a)) this.strike(a, b, it, o.dmg * 0.6, 8, { proj: 1, up: 13, rag: 1.6 }); this.explode(p.clone(), o.r, o.dmg, a, { w: it.id, mine: 1 }); });
  },
  /** NUKE: beams spread out like sunflower seeds so that they cover the whole circle. */
  nuke(a, it, s, p, R, pw) { const n = 14 + R * 2, w = 13 + R; this.fxAll({ k: 'ring', p: [p.x, p.y + 0.3, p.z], s: w, c: [1, 0.15, 0.1], a: 'horn' }); for (let i = 0; i < n; i++) { const g = i * 2.4, d = w * Math.sqrt((i + 0.3) / n), q = V(p.x + Math.cos(g) * d, p.y + 2.5, p.z + Math.sin(g) * d), f = this.floor(q); q.y = (f ?? p.y) + 0.2; this.skyBeam(a, it, q, { r: 5.4 + R * 0.25, dmg: s.dmg * 1.5 * pw, d: 1.9 + i * 0.035 }); } },
  addOrb(p, r, d) { const C = [0.25, 0.85, 1.2], m = [this.fx.beam(p.x, p.y + 170, p.z, C, 170, r * 0.42, 1.5), this.fx.beam(p.x, p.y + 170, p.z, [1.6, 1.8, 2], 170, r * 0.2, 2), this.fx.beam(p.x, p.y, p.z, [2, 0.22, 0.12], 70, 0.1, 1.4)]; // the last one is the red aiming laser
    (this.orbs ??= []).push({ p, r, d, t: 0, m, n: 0 }); this.fx.ring(p.x, p.y + 0.15, p.z, r, [1, 0.25, 0.15], Math.min(0.9, d + 0.2)); if (d < 1 || this.orbs.length < 4) this.audio.play('beam', p); },
  updateOrbs(dt) {
    if (!this.orbs?.length) return; for (const o of this.orbs) { o.t += dt; const f = Math.min(1, o.t / o.d), y = o.p.y + 170 * (1 - f * f), k = clamp(1 - (o.t - o.d) / 0.55, 0, 1); for (const [i, m] of o.m.entries()) { if (i === 2) { m.visible = o.t < o.d; m.scale.x = m.scale.z = 0.07 + 0.1 * f * (1 + Math.sin(o.t * 40)); continue; } m.position.y = y; m.scale.x = m.scale.z = o.r * (i ? 0.2 : 0.42) * (o.t > o.d ? k * (1 + 0.15 * Math.sin(o.t * 60)) : 0.75); } if (o.t < o.d && (o.n -= dt) < 0) { o.n = 0.4; this.fx.ring(o.p.x, o.p.y + 0.15, o.p.z, o.r, [1, 0.25, 0.15], 0.4); } if (o.t >= o.d && !o.hit) { o.hit = 1; this.fx.light(o.p.x, o.p.y + 2, o.p.z, [4, 10, 14], 26, 0.7); this.R.fx.flash = Math.max(this.R.fx.flash, 0.25 / (1 + o.p.distanceTo(this.me.pos) * 0.04)); } if (o.t > o.d + 0.55) { o.end = 1; this.freeOrb(o); } }
    this.orbs = this.orbs.filter((o) => !o.end);
  },
  freeOrb(o) { for (const m of o.m) { this.scene.remove(m); m.material.dispose(); } },

  // ---- ranged ----
  /** Extra things a shot can do the moment it is fired. */
  shotExtras(a, it, s, dir) {
    const E = (k) => ench(it, k), now = this.now, c = RAR[it.r].c; let l;
    if ((l = E('ride')) && a.sneak && !(a.rideT > now)) { a.rideT = now + 1.2; a.vel.copy(dir).multiplyScalar(15 + l * 9); a.vel.y += 5; a.ground = false; a.kbT = 0.6; a.noFall = 4; const p = a.center; this.fxAll({ k: 'dash', p: p.toArray(), q: p.clone().addScaledVector(dir, 4).toArray(), r: it.r }); }
    if ((l = E('jackpot')) && Math.random() < clamp(s.rate / 0.4, 0.15, 1) / (14 - l * 4)) {
      const q = (Math.random() * 4) | 0, d = Math.max(s.dmg * (s.count ?? 1), 12 * RAR[it.r].m), p = a.eye.addScaledVector(dir, 0.9); if (a === this.me) { this.ui.toast(['Jackpot: a meteor!', 'Jackpot: a black hole!', 'Jackpot: lightning!', 'Jackpot: a giant fish!'][q]); this.audio.play('loot', null, 1); }
      if (q === 0) this.fire(a, 'comet', p, dir.clone().multiplyScalar(42), { it, dmg: d * 2, kb: 16, aoe: 4, c, np: 1 }); else if (q === 3) this.fire(a, 'fish', p, dir.clone().multiplyScalar(34), { it, dmg: d * 2, kb: 34, rag: 2, c, np: 1, big: 3 });
      else { const h = this.world.raycast(a.eye, dir, 30), t = this.cone(a, 30, 0.15)[0], e = t ? t[0].center : a.eye.addScaledVector(dir, h ? Math.max(1, h.t - 1) : 20); if (q === 1) { this.addVortex(e, a, it); this.tell({ t: 'fx', k: 'vortex', p: e.toArray() }); } else for (let i = 0; i < 3; i++) this.after(0.1 + i * 0.2, () => this.skyStrike(a, it, e.clone().add(V(rnd(2), 0, rnd(2))), 3)); }
    }
  },
  /** A shot that hit a block: sentries and mines stay there. */
  device(q, h) {
    const { o, a } = q, p = V(h.px + h.nx * 0.3, h.py + h.ny * 0.3, h.pz + h.nz * 0.3), mine = (k) => (this.zones ?? []).filter((z) => z.k === k && z.by === a).length;
    if (o.sentry && mine('sentry') < 3) { this.zone('sentry', p, 0.5, 9, a, o.it, { left: 3 + o.sentry * 2, dmg: Math.max(3, o.dmg * 0.4) }); return true; } if (o.mines && mine('mine') < 6) { this.zone('mine', p, 0.5, 4 + o.mines * 6, a, o.it, { dmg: Math.max(14, o.dmg) }); return true; } return false;
  },
  /** One frame of a sentry or mine. Everyone sees it, only its owner makes it work. */
  runDevice(z, dt) {
    const { p, by } = z, m = z.k === 'mine', c = m ? [1, 0.15, 0.1] : [0.3, 0.85, 1], on = m ? Math.sin(z.t * 9) > 0.2 : true; if (on) this.fx.glow(p.x, p.y, p.z, 0, 0, 0, c, m ? 0.28 : 0.42, 0.07); if (!m && Math.random() < dt * 20) this.fx.glow(p.x + rnd(0.3), p.y + rnd(0.3), p.z + rnd(0.3), 0, 0.6, 0, c, 0.1, 0.4);
    if (!by || (z.n -= dt) > 0) return; const end = () => { z.t = z.dur; this.tell({ t: 'fx', k: 'zend', p: p.toArray().map((v) => +v.toFixed(2)) }); };
    if (m) { z.n = 0.12; if (z.t > 0.5 && this.actorsNear(p, 2.3, by).length) { end(); this.explode(p.clone().add(V(0, 0.3, 0)), 2.8, z.dmg, by, { w: z.it.id, soft: 1, self: false }); } }
    else { z.n = 0.2; const t = this.actorsNear(p, 17, by).find(([b]) => this.clear(p, b.center)); if (!t) return; z.n = z.fast ?? 0.5; const d = t[0].center.add(V(0, 0.15, 0)).sub(p).normalize(); this.fire(by, 'ice', p.clone().addScaledVector(d, 0.4), d.multiplyScalar(48), { it: z.it, dmg: z.dmg, kb: 1.5, c: RAR[z.it.r].c, np: 1 }); if (--z.left <= 0) end(); }
  },

  // ---- armour ----
  /** A dummy that looks like the actor falls over, then blows up. */
  decoy(a, l) { const p = a.pos.clone(); a.buffs.ghost = Math.max(a.buffs.ghost ?? 0, 3); this.fxAll({ k: 'decoy', p: p.toArray(), id: a.id }); this.proc(a, 'decoy'); this.after(1.5, () => this.explode(p.clone().add(V(0, 0.8, 0)), 2.6 + l * 0.4, 14 + l * 10, a, { self: false, soft: 1, w: 'boom' })); },
  decoyFx(id) { const a = this.actors.get(id); if (!a || a.ch.rag) return; const c = new Character(this.scene, a.skin, '', { scale: a.size }); c.setArmour(JSON.parse(a.ch.armKey || '[null,null,null,null]')); c.bodyYaw = a.ch.bodyYaw; c.update(0.016, a, this.world); c.startRagdoll(a.vel, V(-a.dir.x * 4, 3, -a.dir.z * 4), 0.8); this.corpses.push({ ch: c, t: 1.5 }); this.fx.sparks(a.pos.x, a.pos.y + 1, a.pos.z, [0.7, 0.7, 0.8], 24, 4, 0.2); this.audio.play('warp', a.pos); },
  /** Twice a second: the spirit that shoots for you. */
  wisp(a) {
    const l = a.sumE('wisp'), now = this.now; if (!l || a.wispT > now || a.inv) return; const t = this.actorsNear(a.center, 15, a).find(([b]) => !(b.protect > 0) && !b.inv && this.sees(a, b)); if (!t) return; a.wispT = now + Math.max(1, 3.4 - l * 0.8); const p = a.eye.add(V(0, 0.5, 0)), d = t[0].center.sub(p).normalize();
    this.fire(a, 'petal', p.addScaledVector(d, 0.5), d.multiplyScalar(26), { it: null, dmg: 5 + l * 3, kb: 2, home: 3, c: '#ffffff', np: 1 }); this.proc(a, 'wisp');
  },
  /** Landing on heads. */
  stomp(a, l) {
    if (a.stompT > this.now) return; for (const b of this.actors.values()) { if (b === a || b.dead || b.ch.rag || b.protect > 0) continue; const y = a.pos.y - b.pos.y - b.h; if (y > 0.35 || y < -0.8 || Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) > 0.5 + b.r) continue; a.stompT = this.now + 0.3; a.vel.y = 13; a.jumps = 0; a.noFall = 2; this.hit(a, b, 8 + l * 8, V(rnd(3), 1, rnd(3)), { rag: 0.9, w: a.held?.id ?? '', proj: 1, at: 1 }); this.fxAll({ k: 'ring', p: a.pos.toArray(), s: 1.6, c: [1, 0.8, 0.3], a: 'flop' }); this.proc(a, 'stomp'); return; }
  },
  /** Every enchantment that works for the local player right now, for the strip on screen. p is how ready it is, on whether it is doing something. */
  worn() {
    const a = this.me, n = this.now, o = [], W = ITEMS[this.cur?.id], lb = W && ench(this.cur, 'leapback'), cd = (t, len) => clamp(1 - ((t ?? 0) - n) / len, 0, 1);
    if (lb) o.push({ k: 'leapback', l: lb, p: cd(a.leapCd, 2.2 - lb * 0.5) }); { const l = W && ench(this.cur, 'charge'); if (l) o.push({ k: 'charge', l, p: clamp((n - (a.chT ?? -9)) / 3, 0, 1) }); }
    for (const k in a.E) { if (!ENCH[k]?.on || ENCH[k].on === 'own') continue; const l = a.sumE(k), p = { ward: () => cd(a.wardT, Math.max(4, 15 - l * 3)), life: () => cd(a.lifeT, Math.max(30, 110 - l * 25)), mirror: () => cd(a.mirrorT, Math.max(2, 10 - l * 3)), decoy: () => cd(a.decoyT, Math.max(12, 40 - l * 10)), wisp: () => cd(a.wispT, Math.max(1, 3.4 - l * 0.8)), jet: () => clamp((a.fuel ?? 9) / this.fuelMax(a), 0, 1) }[k]?.() ?? null; o.push({ k, l, p, on: !!{ shade: () => a.inv, statue: () => a.sneak && a.ground, adrenal: () => a.hp < a.maxHp * 0.4, surf: () => a.surfing, spider: () => a.climb, jet: () => a.jetting, regen: () => a.hp < a.maxHp, trail: () => a.ground && Math.hypot(a.vel.x, a.vel.z) > 5.6 }[k]?.() }); } return o;
  },
};
