// Weapons, abilities, projectiles and explosions. Mixed into Game.
import * as THREE from '../lib/three.module.min.js';
import { B, BLOCKS, CRATE } from './blocks.js';
import { ITEMS, RAR, rgb, stat, ench, abilityOf } from './items.js';
import { clamp } from './noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const sph = new THREE.IcosahedronGeometry(1, 1), box = new THREE.BoxGeometry(1, 1, 1), mats = new Map();
const mat = (r, g, b) => { const k = `${r},${g},${b}`; if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) })); return mats.get(k); };
// g gravity, s size, c colour, trail, r hit radius
const KIND = {
  arrow: { g: 16, geo: box, s: [0.035, 0.035, 0.75], c: [0.55, 0.42, 0.28], r: 0.2, snd: 'bow', life: 6 }, pellet: { g: 5, geo: box, s: [0.03, 0.03, 0.5], c: [4, 2.6, 1], r: 0.15, snd: 'gun', life: 0.45 }, rocket: { g: 1, geo: box, s: [0.16, 0.16, 0.55], c: [0.5, 0.65, 0.35], r: 0.3, tr: [1, 0.5, 0.15], snd: 'rocket', life: 5 },
  fire: { g: 3, geo: sph, s: [0.2, 0.2, 0.2], c: [6, 2, 0.4], r: 0.35, tr: [1, 0.38, 0.06], snd: 'fire', life: 3, lt: [5, 2, 0.4] }, ice: { g: 2, geo: box, s: [0.1, 0.1, 0.5], c: [1, 2.6, 4], r: 0.28, tr: [0.3, 0.7, 1], snd: 'ice', life: 3, lt: [0.6, 1.6, 3] }, flop: { g: 7, geo: sph, s: [0.25, 0.25, 0.25], c: [4, 0.8, 2.6], r: 0.45, tr: [1, 0.3, 0.7], snd: 'flop', life: 4, lt: [3, 0.6, 2] },
  grenade: { g: 20, geo: sph, s: [0.14, 0.14, 0.14], c: [0.08, 0.14, 0.05], r: 0.25, fuse: 1.7, bounce: 0.45, tr: [0.5, 0.45, 0.4], life: 9 }, pearl: { g: 18, geo: sph, s: [0.14, 0.14, 0.14], c: [0.3, 2, 1.5], r: 0.2, tr: [0.15, 0.9, 0.6], life: 6 }, spear: { g: 9, geo: box, s: [0.06, 0.06, 1.7], c: [1.2, 1.6, 2.6], r: 0.35, tr: [0.5, 0.7, 1], snd: 'swing', life: 5, lt: [0.8, 1.2, 2.6] },
  block: { g: 18, geo: box, s: [0.8, 0.8, 0.8], c: [1, 1, 1], r: 0.6, snd: 'heavy', life: 6 }, tnt: { g: 20, geo: box, s: [0.9, 0.9, 0.9], c: [0.7, 0.08, 0.05], r: 0.4, fuse: 2.6, bounce: 0.25, tr: [1, 0.7, 0.3], life: 9 },
};

// Attack moves. d damage, kb knockback, arc extra width, up launch speed, side shove, lunge step forward, t wind-up, r recovery, fin = finisher
const MOVE = {
  slash: { kb: 0.55, side: -1, lunge: 2.5 }, slash2: { kb: 0.55, side: 1, lunge: 2.5 }, left: { kb: 0.55, side: 1, lunge: 2.5 }, stab: { kb: 0.55, lunge: 2.5 }, smash: { lunge: 1.5 }, mine: {}, punch: { kb: 0.7, lunge: 1.5 }, jab: { kb: 0.7, side: 1, lunge: 1.5 },
  sweep: { d: 1.3, kb: 1.7, arc: 1.15, lunge: 3.5, t: 0.13, r: 1.4, fin: 1 }, thrust: { d: 1.25, kb: 1.8, reach: 0.7, lunge: 7, t: 0.1, r: 1.45, fin: 1 }, over: { d: 1.1, kb: 1, lunge: 1, t: 0.11, r: 1.3, fin: 1 }, rise: { d: 1.1, kb: 0.7, up: 8.5, t: 0.1, r: 1.4, fin: 1 },
};
const COMBO = { slash: ['slash', 'slash2', 'sweep'], left: ['slash', 'left', 'sweep'], stab: ['stab', 'slash2', 'thrust'], smash: ['smash', 'sweep', 'rise'], mine: ['mine', 'slash2', 'over'], punch: ['punch', 'jab', 'rise'] };

export const combat = {
  /** Anything in a forward cone, sorted by distance. */
  cone(a, reach, ang) { const e = a.eye, d = a.dir, o = []; for (const b of this.actors.values()) { if (b === a || b.dead) continue; const c = b.center, hi = V(c.x, c.y + (b.ch.rag ? 0 : 0.5), c.z); let best = null; for (const p of [c, hi]) { const v = p.clone().sub(e), l = v.length(); if (l - 0.35 > reach) continue; const an = Math.acos(clamp(v.dot(d) / l, -1, 1)); if (an < ang + 0.4 / Math.max(l, 0.4) && (!best || l < best[1])) best = [b, l]; } if (best && this.sees(a, b)) o.push(best); } return o.sort((x, y) => x[1] - y[1]); },
  /** Apply a hit with the item's enchantments. */
  strike(a, b, it, dmg, kb, o = {}) {
    const s = stat(it), dir = b.center.sub(a.center); dir.y = 0; dir.normalize(); const crit = o.crit ?? (Math.random() < s.crit || (!a.ground && a.vel.y < -2 && !o.proj)); let d = dmg * (crit ? 1.6 : 1);
    if (s.back && !o.proj) { const f = b.dir; f.y = 0; if (f.normalize().dot(dir) > 0.45) d *= s.back; } const k = dir.multiplyScalar(kb * (o.up ? 0.5 : 1)); k.y = o.up ?? Math.min(7, 2.6 + kb * 0.22); if (o.side) { k.x += Math.cos(a.yaw) * o.side * kb * 0.5; k.z -= Math.sin(a.yaw) * o.side * kb * 0.5; }
    const q = { w: it?.id ?? '' }; if (crit) q.crit = 1; if (o.proj) q.proj = 1; const fl = ench(it, 'flame') + (o.fire ?? 0), fr = ench(it, 'frost') + (o.frost ?? 0); if (fl) q.fire = 1 + fl * 1.2; if (fr) q.frost = 0.8 + fr * 0.7; if (o.stun) q.stun = o.stun; if (o.rag) q.rag = o.rag; else if (s.stagger && (crit || kb > 15)) q.rag = 1.3; q.at = o.at ?? 0.7; this.hit(a, b, d, k, q);
    const st = ench(it, 'storm'); if (st && Math.random() < st * 0.17) { const n = this.actorsNear(b.center, 7, a).filter(([c]) => c !== b).slice(0, st); let p = b.center; this.fxAll({ k: 'bolt', p: p.clone().add(V(0, 9, 0)).toArray(), q: p.toArray() }); for (const [c] of n) { this.fxAll({ k: 'bolt', p: p.toArray(), q: c.center.toArray() }); this.hit(a, c, d * 0.45, V(0, 2, 0), { w: it.id, proj: 1 }); p = c.center; } }
  },
  /** Choose the next attack from the weapon's combo and from how the attacker is moving. */
  pickMove(a, it, s) {
    const now = this.now ?? 0, base = !it ? 'punch' : s.dual && s.swing === 'slash' ? 'left' : s.swing ?? 'slash', chain = COMBO[base] ?? COMBO.slash; if (now - (a.comboT ?? 0) > s.rate + (a.bot ? 1.3 : 0.55)) a.combo = 0;
    const f = V(-Math.sin(a.yaw), 0, -Math.cos(a.yaw)), r = V(-f.z, 0, f.x), fw = a.vel.dot(f), sd = a.vel.dot(r); let k = null;
    if (!a.ground && !a.swim && !a.fly && a.vel.y < 2) k = 'over'; else if (a.ground && fw > 5.6 && now > (a.lungeT ?? 0)) { k = base === 'smash' ? 'over' : 'thrust'; a.lungeT = now + 1.6; } else if (a.ground && fw < -2.5 && now > (a.riseT ?? 0)) { k = 'rise'; a.riseT = now + 2.2; }
    if (!k) { const n = (a.combo ?? 0) % 3; k = chain[n]; if (n < 2 && base === 'slash' && Math.abs(sd) > 2.5) k = sd > 0 ? 'slash2' : 'slash'; a.combo = n + 1; } else a.combo = 0;
    a.comboT = now; return k;
  },
  /** Melee swing, shared by players and bots. Returns the cooldown. */
  melee(a, it) {
    const s = stat(it), k = this.pickMove(a, it, s), M = MOVE[k] ?? MOVE.slash, mine = a === this.me, dur = clamp(s.rate * 1.05 * (M.r ? 1.2 : 1), 0.2, 0.75); this.swing(a, k, dur); if (mine) { this.mv = k; this.tilt = (M.side ?? 0) * 0.02; }
    if (M.lunge && !a.sneak && (a.ground || k === 'over')) { const f = a.dir; if (k === 'over' && !a.ground) a.vel.y -= 5; else { a.vel.x += f.x * M.lunge; a.vel.z += f.z * M.lunge; if (M.lunge > 5) a.kbT = 0.14; } }
    this.after(M.t ?? (k === 'smash' ? dur * 0.38 : 0.07), () => {
      if (a.dead || a.ch.rag) return; const arc = M.arc || (s.arc ? 1.1 : k.startsWith('slash') || k === 'left' ? 0.55 : 0.26), hits = this.cone(a, s.reach + (M.reach ?? 0), arc).slice(0, s.arc || M.arc ? 8 : k === 'smash' ? 4 : 3);
      hits.forEach(([b], i) => this.strike(a, b, it, s.dmg * (M.d ?? 1) * (i ? 0.7 : 1), s.kb * (M.kb ?? 1), { up: M.up, side: M.side, rag: M.fin && Math.random() < (a.bot ? 0.08 : 0.35) ? 0.9 : 0, at: k === 'rise' ? 0.95 : k === 'over' || k === 'smash' ? 1 : 0.7 })); this.whack(a, s);
      const p = a.eye.addScaledVector(a.dir, 2.2), c = it ? rgb(RAR[it.r].c).map((v) => v * v) : [0.7, 0.7, 0.7];
      if ((k === 'smash' && s.stagger) || (k === 'over' && a.ground)) { this.fx.ring(p.x, a.pos.y + 0.1, p.z, 2.4, [0.9, 0.8, 0.6], 0.35); this.audio.play('thud', p); if (mine) this.fx.shake = Math.max(this.fx.shake, 0.3); }
      if (!hits.length) return; if (M.fin) { const h = hits[0][0].center; this.fx.sparks(h.x, h.y + 0.3, h.z, c, 16, 6, 0.13); this.audio.play('heavy', h, 0.8); } if (mine) { this.hitStop = M.fin ? 0.09 : 0.035; this.tilt = (M.side || (Math.random() < 0.5 ? 1 : -1)) * (M.fin ? 0.06 : 0.03); this.punch = M.up ? 0.05 : M.fin ? -0.045 : -0.018; if (M.fin) this.fx.shake = Math.max(this.fx.shake, 0.35); }
    });
    return s.rate * (M.r ?? 1);
  },
  whack(a, s) { const e = a.eye.add(a.dir.multiplyScalar(1.6)); for (const c of this.corpses) c.ch.rag?.blast(e.x, e.y - 0.8, e.z, 1.7, s.kb * 1.1); for (const b of this.actors.values()) if (b.dead) b.ch.rag?.blast(e.x, e.y - 0.8, e.z, 1.7, s.kb * 1.1); },

  /** Fire a ranged weapon. */
  shoot(a, it, charge = 1, dir = a.dir) {
    const s = stat(it), e = a.eye, c = RAR[it.r].c, n = (s.count ?? 1) + ench(it, 'multi') * (s.count ? 2 : 1), m = e.clone().add(dir.clone().multiplyScalar(0.5)).add(V(Math.cos(a.yaw) * 0.22, -0.18, -Math.sin(a.yaw) * 0.22)); this.swing(a, s.cast ? 'cast' : 'recoil', s.cast ? 0.34 : 0.22, false);
    if (s.beam) return this.lightning(a, it, s, dir), s.rate;
    for (let i = 0; i < n; i++) { const d = dir.clone(); const sp = s.spread ?? (n > 1 ? 0.05 : 0); if (i || s.spread) d.add(V(rnd(sp), rnd(sp), rnd(sp))).normalize(); this.fire(a, s.proj, m.clone(), d.multiplyScalar(s.speed * (s.draw ? 0.35 + charge * 0.65 : 1)).addScaledVector(a.vel, 0.25), { it, dmg: s.dmg * (s.draw ? 0.25 + charge * 0.75 : 1) * (n > 1 && !s.count ? 0.75 : 1), kb: s.kb, aoe: (s.aoe ?? 0) * (1 + it.r * 0.06) || ench(it, 'boom') * 0.9, rag: s.rag ? 1.4 + it.r * 0.25 : 0, home: ench(it, 'home'), c, quiet: i > 0 }); }
    if (s.proj === 'pellet') { this.fx.sparks(m.x, m.y, m.z, [1, 0.6, 0.2], 14, 5, 0.16); this.fx.light(m.x, m.y, m.z, [7, 4, 1.4], 9, 0.1); } if (s.recoil) { a.vel.addScaledVector(dir, -s.recoil * 0.5); a.kbT = 0.15; if (a === this.me) { this.kick = 0.06; this.fx.shake = Math.max(this.fx.shake, 0.25); } } return s.rate;
  },
  lightning(a, it, s, dir) {
    const save = a.dir, e = a.eye, h = this.world.raycast(e, dir, s.reach + it.r * 3), t = this.cone(a, s.reach + it.r * 3, 0.16)[0]; let p = e.clone().add(V(Math.cos(a.yaw) * 0.25, -0.25, -Math.sin(a.yaw) * 0.25)).addScaledVector(save, 0.6); if (!t) { const q = h ? V(h.px, h.py, h.pz) : e.clone().addScaledVector(dir, s.reach); this.fxAll({ k: 'bolt', p: p.toArray(), q: q.toArray(), l: 0.14 }); return; }
    const seen = new Set([a, t[0]]); let b = t[0], d = s.dmg; for (let i = 0; i < 2 + it.r; i++) { this.fxAll({ k: 'bolt', p: p.toArray(), q: b.center.toArray(), l: 0.2 }); this.strike(a, b, it, d, s.kb, { proj: 1, stun: 0.25 }); p = b.center; d *= 0.72; const n = this.actorsNear(p, 8, a).find(([c]) => !seen.has(c)); if (!n) break; b = n[0]; seen.add(b); }
  },
  fire(a, k, p, v, o) { if (o.quiet) o.q = 1; this.addProj(k, a, p, v, o, true); this.tell({ t: 'proj', by: a.id, k, p: p.toArray().map((q) => +q.toFixed(2)), v: v.toArray().map((q) => +q.toFixed(2)), c: o.c, b: o.block ?? 0, o: o.aoe ?? 0 }); },
  addProj(k, a, p, v, o, auth) {
    const K = Object.hasOwn(KIND, k) ? KIND[k] : null; if (!K || this.proj.length > 220) return; const c = k === 'block' ? this.fx.color(o.block || 1) : K.c, m = new THREE.Mesh(K.geo, mat(...c.map((q) => +q.toFixed(2)))); m.scale.set(...K.s); m.castShadow = true; m.position.copy(p); this.scene.add(m); const tc = k === 'arrow' && typeof o.c === 'string' && /^#[0-9a-f]{6}$/i.test(o.c) && o.c !== RAR[0].c ? rgb(o.c).map((q) => q * q) : K.tr;
    this.proj.push({ k, K, a, p: p.clone(), v: v.clone(), o, auth, m, t: 0, tr: tc, hit: new Set() }); if (K.snd && !o.quiet) this.audio.play(K.snd, p);
  },
  updateProj(dt) {
    this.fx.extra = []; for (const q of this.proj) {
      const { K } = q; q.t += dt; if (q.stuck) { if (q.t > q.stuck) q.end = true; continue; } q.v.y -= K.g * dt;
      if (q.o.home && q.auth) { const t = this.actorsNear(q.p, 12, q.a)[0]; if (t) { const s = q.v.length(), d = t[0].center.sub(q.p).normalize(); q.v.normalize().lerp(d, Math.min(1, dt * 3.5 * q.o.home)).normalize().multiplyScalar(s); } }
      const d = q.v.clone().multiplyScalar(dt), l = d.length(), n = d.clone().divideScalar(l || 1); const h = this.world.raycast(q.p, n, l + 0.05); let to = q.p.clone().add(d), T = h ? h.t : l, struck = null;
      if (q.auth && !(K.fuse && k0(q))) for (const b of this.actors.values()) { if (b === q.a && q.t < 0.35) continue; if (b.dead || q.hit.has(b) || (b === q.a && !K.fuse)) continue; const t = segHit(q.p, n, T, b, K.r); if (t !== null && t < T) { T = t; struck = b; } }
      if (struck && !K.fuse) { const pt = q.p.clone().addScaledVector(n, T); q.p.copy(pt); this.projHit(q, struck, pt); if (!q.end) { q.hit.add(struck); q.p.addScaledVector(n, 0.1); } }
      else if (h) { if (K.bounce) { const N = V(h.nx, h.ny, h.nz); q.p.set(h.px, h.py, h.pz).addScaledVector(N, 0.05); q.v.reflect(N).multiplyScalar(K.bounce); if (q.v.length() > 2) this.audio.play('stick', q.p, 0.5); } else { q.p.set(h.px, h.py, h.pz); this.projLand(q, h); } } else q.p.copy(to);
      if (K.fuse && q.t > K.fuse) { q.end = true; if (q.auth) this.explode(q.p.clone(), q.o.aoe || 4.5, q.o.dmg || 30, q.a, { w: q.k }); } if (q.t > K.life) q.end = true;
      q.m.position.copy(q.p); if (K.fuse) { q.m.rotation.x += dt * q.v.length(); q.m.scale.setScalar(K.s[0] * (1 + (q.t > K.fuse - 0.5 ? Math.sin(q.t * 40) * 0.12 : 0))); } else if (q.k === 'block') { q.m.rotation.x += dt * 7; q.m.rotation.y += dt * 5; } else if (q.v.lengthSq() > 0.01) q.m.lookAt(q.p.clone().add(q.v));
      if (q.tr) { const N = Math.min(4, Math.ceil(l / 0.5)); for (let i = 0; i < N; i++) this.fx.glow(q.p.x - d.x * (i / N), q.p.y - d.y * (i / N), q.p.z - d.z * (i / N), rnd(0.4), rnd(0.4), rnd(0.4), q.tr, K.lt ? 0.32 : 0.16, 0.35); } if (K.lt) this.fx.extra.push({ x: q.p.x, y: q.p.y, z: q.p.z, c: K.lt, r: 9 });
    }
    this.proj = this.proj.filter((q) => { if (q.end) this.scene.remove(q.m); return !q.end; });
  },
  projHit(q, b, p) {
    const { o, a, k } = q; const head = !b.ch.rag && p.y > b.pos.y + 1.42; q.end = true; if (k === 'pearl') return this.warp(a, p); if (k === 'rocket' || (o.aoe && k !== 'fire' && k !== 'grenade')) { this.strike(a, b, o.it, o.dmg * 0.5, o.kb, { proj: 1 }); return this.explode(p, o.aoe, o.dmg * 0.8, a, { w: o.it?.id, skip: null }); }
    if (k === 'block') return this.hit(a, b, o.dmg, q.v.clone().multiplyScalar(0.7).add(V(0, 4, 0)), { rag: 1.6, w: 'gauntlet' }), this.fx.blockBreak(p.x - 0.5, p.y - 0.5, p.z - 0.5, o.block, 20);
    this.strike(a, b, o.it, o.dmg * (head ? 1.6 : 1), o.kb, { proj: 1, crit: head || undefined, fire: k === 'fire' ? 2 : 0, frost: k === 'ice' ? 2 : 0, rag: o.rag || 0, up: o.rag ? 9 : undefined, at: head ? 1 : 0.6 }); if (k === 'fire') this.explode(p, o.aoe, o.dmg * 0.35, a, { w: o.it?.id, soft: 1, skip: b }); if (k === 'spear') this.skyStrike(a, o.it, p, 3);
  },
  projLand(q, h) {
    const { k, o, a, auth } = q, p = q.p; if (k === 'arrow') { q.stuck = q.t + 6; this.audio.play('stick', p); this.fx.chip(h, h.id); if (auth && o.aoe) { q.end = true; this.explode(p.clone(), o.aoe, o.dmg * 0.6, a, { w: o.it.id }); } return; }
    q.end = true; if (k === 'pellet') { this.fx.chip(h, h.id); this.fx.sparks(p.x, p.y, p.z, [1, 0.7, 0.3], 2, 2, 0.06); } if (k === 'ice') { this.fx.sparks(p.x, p.y, p.z, [0.4, 0.8, 1], 14, 4, 0.12); this.audio.play('ice', p, 0.7); } if (!auth) return; const out = p.clone().add(V(h.nx, h.ny, h.nz).multiplyScalar(0.4));
    if (k === 'rocket') this.explode(out, o.aoe, o.dmg, a, { w: o.it?.id, cluster: o.cluster }); else if (k === 'fire') { this.explode(out, o.aoe, o.dmg * 0.5, a, { w: o.it?.id, soft: 1 }); } else if (k === 'pearl') this.warp(a, out.add(V(h.nx * 0.3, h.ny > 0 ? -0.3 : 0, h.nz * 0.3))); else if (k === 'flop') { for (const [b] of this.actorsNear(out, 3, null)) { const d = b.center.sub(out).normalize().multiplyScalar(b === a ? 11 : 9); d.y = b === a ? 11 : 8; b === a ? this.impulse(a, d) : this.hit(a, b, o.dmg * 0.5, d, { rag: o.rag, w: o.it.id, proj: 1 }); } this.fxAll({ k: 'ring', p: out.toArray(), s: 3.2, c: [1, 0.3, 0.7], a: 'flop' }); if (a.mine) a.noFall = 2; } else if (k === 'spear') this.skyStrike(a, o.it, out, 3.4); else if (k === 'block') { const x = Math.floor(out.x), y = Math.floor(out.y), z = Math.floor(out.z); if (!this.world.get(x, y, z)) this.edit([x, y, z, o.block]); }
    if (o.aoe && k === 'pellet') this.explode(out, o.aoe * 0.7, o.dmg, a, { w: o.it.id, soft: 1 });
  },
  warp(a, p) { if (a.dead) return; const q = V(p.x, p.y, p.z); for (let i = 0; i < 20 && !this.world.free(q.x, q.y, q.z); i++) q.y += 0.15; this.fxAll({ k: 'warp', p: a.pos.toArray() }); if (a.ch.rag) { a.ch.endRagdoll(); a.ragT = 0; } a.pos.copy(q); a.vel.set(0, 0, 0); a.noFall = 1; this.fxAll({ k: 'warp', p: q.toArray() }); },

  /** Authoritative explosion: damage + crater. */
  explode(p, r, dmg, by, o = {}) {
    for (const [b, d] of this.actorsNear(p, r + 1, null)) { if (b === o.skip) continue; const f = clamp(1.15 - d / (r + 1), 0, 1), k = b.center.sub(p).normalize().multiplyScalar(f * (o.soft ? 9 : 9 + r * 4)); k.y = Math.abs(k.y) * 0.6 + f * (o.soft ? 4 : 6 + r); if (b === by) { this.hurt(b, null, dmg * f * 0.35, V(), { w: 'boom' }); if (!b.dead) { this.impulse(b, k.multiplyScalar(0.8)); b.noFall = 3; } } else this.hit(by, b, dmg * f, k, { w: o.w ?? '', fire: o.soft ? 2 : 0, rag: !o.soft && f > 0.3 ? 1.2 + f : 0, proj: 1, at: 0.3 }); }
    const l = [], R = r * 0.72, n = Math.ceil(R); if (!o.soft) for (let y = -n; y <= n; y++) for (let z = -n; z <= n; z++) for (let x = -n; x <= n; x++) { if (Math.hypot(x, y, z) > R - Math.random() * 0.8) continue; const X = Math.floor(p.x) + x, Y = Math.floor(p.y) + y, Z = Math.floor(p.z) + z, id = this.world.get(X, Y, Z); if (!id || BLOCKS[id].hard > 3.4 || CRATE[id] >= 0) continue; if (id === B.tnt) this.after(0.15 + Math.random() * 0.25, () => this.fire(by, 'tnt', V(X + 0.5, Y + 0.5, Z + 0.5), V(rnd(5), 7, rnd(5)), { aoe: 5, dmg: 36 })); l.push(X, Y, Z, 0); if (Math.random() < 0.14) this.fx.cube(X, Y, Z, (X + 0.5 - p.x) * 5, 6 + Math.random() * 6, (Z + 0.5 - p.z) * 5, this.fx.color(id), 0.25 + Math.random() * 0.25, 2.5); }
    if (l.length) this.edit(l, true); this.tell({ t: 'boom', p: p.toArray().map((q) => +q.toFixed(1)), r, c: o.soft ? 1 : 0 }); this.boomFx(p, r); if (o.cluster) for (let i = 0; i < 6; i++) this.fire(by, 'grenade', p.clone().add(V(0, 0.5, 0)), V(rnd(7), 7 + Math.random() * 4, rnd(7)), { aoe: 3.4, dmg: dmg * 0.6, quiet: 1 });
  },
  boomFx(p, r) { this.fx.explosion(p.x, p.y, p.z, r); this.audio.play(r > 2.4 ? 'boom' : 'fire', p); for (const c of this.corpses) c.ch.rag?.blast(p.x, p.y - 0.5, p.z, r * 1.7, 17); for (const a of this.actors.values()) if (a.dead) a.ch.rag?.blast(p.x, p.y - 0.5, p.z, r * 1.7, 17); },
  skyStrike(a, it, p, r) { this.fxAll({ k: 'bolt', p: [p.x + rnd(3), p.y + 30, p.z + rnd(3)], q: p.toArray(), l: 0.35, a: 'thunder' }); for (const [b] of this.actorsNear(p, r, a)) this.strike(a, b, it, stat(it).dmg * 1.1, 6, { proj: 1, stun: 0.5, up: 7 }); },
  addVortex(p, by, it) { (this.vort ??= []).push({ p, by, it, t: 0, auth: !!by }); this.audio.play('vortex', p); },
  updateVortex(dt) {
    if (!this.vort?.length) return; for (const q of this.vort) { q.t += dt; const { p } = q; for (let i = 0; i < 4; i++) { const a = Math.random() * 6.28, r = 2 + Math.random() * 4; this.fx.glow(p.x + Math.cos(a) * r, p.y + rnd(1.2), p.z + Math.sin(a) * r, -Math.cos(a) * r * 2 - Math.sin(a) * 5, 0, -Math.sin(a) * r * 2 + Math.cos(a) * 5, [0.65, 0.2, 1], 0.28, 0.45); } this.fx.extra?.push({ x: p.x, y: p.y, z: p.z, c: [3, 0.8, 5], r: 13 });
      for (const c of this.corpses) { const h = c.ch.rag?.hips; if (h && h.distanceTo(p) < 9) c.ch.rag.push((p.x - h.x) * dt * 9, (p.y - h.y) * dt * 9 + 12 * dt, (p.z - h.z) * dt * 9); } if (q.auth && (q.n = (q.n ?? 0) - dt) < 0) { q.n = 0.15; for (const [b] of this.actorsNear(p, 9, q.by)) { if (q.by.bot && this.inSpawn(b)) continue; const v = p.clone().sub(b.center).multiplyScalar(1.3); v.y += 3.5; if (!b.ch.rag) this.hit(q.by, b, 1, v, { rag: 1.2, w: q.it.id, proj: 1 }); else if (b.mine) this.impulse(b, v, 1); else this.tell({ t: 'imp', id: b.id, k: v.toArray(), s: 1 }); } } if (q.t > 2.4) { q.end = true; if (q.auth) this.explode(p, 4.5, stat(q.it).dmg * 4, q.by, { w: q.it.id }); } }
    this.vort = this.vort.filter((q) => !q.end);
  },

  /** Right-click ability. Returns true if it fired. */
  ability(a, it, aim = a.dir) {
    const A = abilityOf(it); if (!A || a.cds[A.id] > 0 || a.dead || a.ch.rag || a.stun > 0) return false; const s = stat(it), c = a.center, pw = 1 + it.r * 0.12, W = this.world, R = it.r; let ok = true; const ring = (sz, col, snd, p = a.pos) => this.fxAll({ k: 'ring', p: [p.x, p.y + 0.15, p.z], s: sz, c: col ?? rgb(RAR[R].c).map((v) => v * v), a: snd });
    const around = (r, d, kb, o) => { for (const [b] of this.actorsNear(c, r, a)) if (this.sees(a, b)) this.strike(a, b, it, d, kb, o); };
    switch (A.id) {
      case 'whirl': this.swing(a, 'spin', 0.6, false); for (let i = 0; i < 3; i++) this.after(i * 0.18, () => { if (a.dead) return; for (const [b] of this.actorsNear(a.center, 4.2 + R * 0.25, a)) this.strike(a, b, it, s.dmg * 0.6 * pw, 6); ring(4.2 + R * 0.25, null, 'swing'); }); break;
      case 'drill': { const o = a.eye, l = []; for (let t = 1; t < 10 + R * 2; t += 0.5) { const p = o.clone().addScaledVector(aim, t); for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) { const X = Math.floor(p.x) + x, Y = Math.floor(p.y) + y, Z = Math.floor(p.z) + z, id = W.get(X, Y, Z); if (id && BLOCKS[id].hard < 15 && CRATE[id] < 0) l.push([X, Y, Z]); } } this.digCells?.(a, l, it); for (const [b] of this.cone(a, 11, 0.25)) this.strike(a, b, it, s.dmg * 1.4, 18, { rag: 1.2 }); this.fx.shake = 0.6; this.fxAll({ k: 'dash', p: o.toArray(), q: o.clone().addScaledVector(aim, 10).toArray(), r: R }); break; }
      case 'slam': case 'leapchop': { a.vel.set(aim.x * 9, A.id === 'slam' ? 13 : 10, aim.z * 9); a.ground = false; a.slamming = true; a.noFall = 4; this.audio.play('heavy', c); let n = 0; const f = () => { if (a.dead || a.ch.rag) { a.slamming = false; return; } if (++n > 10) a.vel.y -= 2.6; if (a.ground || n > 90 || a.swim) { a.slamming = false; const big = A.id === 'slam', rr = (big ? 5 : 3.2) + R * 0.3; this.swing(a, 'smash', 0.4, false); for (const [b, d] of this.actorsNear(a.pos, rr + 1, a)) this.strike(a, b, it, s.dmg * pw * (1.3 - d / (rr + 2)), big ? 13 : 8, { up: big ? 13 : 7, rag: big ? 1.6 : 0 }); ring(rr, [1, 0.7, 0.3], 'boom'); if (big) this.crater(a, rr * 0.5); if (a === this.me) this.fx.shake = 1; return; } this.after(0.016, f); }; this.after(0.1, f); break; }
      case 'launch': this.swing(a, 'slash', 0.35); for (const [b] of this.cone(a, 5, 0.7)) this.strike(a, b, it, s.dmg * pw, 5, { up: 15 + R, rag: 1.5 }); ring(4, [0.7, 0.5, 0.3], 'thud'); break;
      case 'dash': { const d = V(aim.x, clamp(aim.y, -0.3, 0.35), aim.z).normalize(), p0 = c.clone(); a.vel.copy(d).multiplyScalar(27 + R * 1.5); a.kbT = 0.22; a.noFall = 1; this.swing(a, 'slash', 0.3); const hit = new Set(); for (let i = 0; i < 6; i++) this.after(i * 0.04, () => { if (a.dead) return; for (const [b] of this.actorsNear(a.center, 2.5, a)) if (!hit.has(b)) { hit.add(b); this.strike(a, b, it, s.dmg * 1.35 * pw, 5); } if (i === 5) { a.vel.multiplyScalar(0.35); this.fxAll({ k: 'dash', p: p0.toArray(), q: a.center.toArray(), r: R }); } }); break; }
      case 'reap': this.swing(a, 'spin', 0.5, false); for (const [b] of this.actorsNear(c, 8 + R * 0.5, a)) { if (!this.sees(a, b)) continue; const v = c.clone().sub(b.center); v.y = 0; const l = v.length(); v.normalize(); this.hit(a, b, s.dmg * 0.9 * pw, v.multiplyScalar(-0 + Math.min(17, l * 2.4)).add(V(0, 4, 0)), { w: it.id, frost: 1 }); this.heal(a, 8 + R * 2); this.fxAll({ k: 'bolt', p: b.center.toArray(), q: c.toArray(), c: 1, l: 0.3 }); } ring(8, [0.6, 0.15, 1], 'vortex'); break;
      case 'throw': this.swing(a, 'stab', 0.3, false); this.fire(a, 'spear', a.eye.addScaledVector(aim, 0.6), aim.clone().multiplyScalar(44), { it, dmg: s.dmg * 1.8 * pw, kb: 9, c: RAR[R].c }); break;
      case 'blink': { const t = this.cone(a, 15 + R, 0.35)[0]; let q; if (t) { const b = t[0], f = b.dir; f.y = 0; f.normalize(); q = b.pos.clone().addScaledVector(f, -1.2); q.y += 0.05; if (!W.free(q.x, q.y, q.z)) q = b.pos.clone().add(V(0, 0.1, 0)); a.yaw = Math.atan2(-(b.pos.x - q.x), -(b.pos.z - q.z)); } else { const h = W.raycast(a.eye, aim, 9), d = h ? Math.max(0, h.t - 0.6) : 9; q = a.eye.addScaledVector(aim, d); q.y -= 1; } this.warp(a, q); if (a === this.me) a.pitch = 0; break; }
      case 'volley': { const n = 5 + R * 2; for (let i = 0; i < n; i++) { const d = aim.clone().applyAxisAngle(V(0, 1, 0), (i / (n - 1) - 0.5) * 0.65); this.fire(a, 'arrow', a.eye.addScaledVector(d, 0.6), d.multiplyScalar(46), { it, dmg: s.dmg * 0.6 * pw, kb: 5, aoe: ench(it, 'boom') * 0.9, home: ench(it, 'home'), c: RAR[R].c, quiet: i > 0 }); } this.swing(a, 'recoil', 0.25, false); break; }
      case 'rocketjump': a.vel.addScaledVector(aim, -19 - R); a.vel.y = Math.max(a.vel.y, 9); a.kbT = 0.35; a.noFall = 3; for (const [b] of this.cone(a, 5, 0.6)) this.strike(a, b, it, s.dmg * 5, 16, { rag: 1.2 }); this.fxAll({ k: 'ring', p: c.toArray(), s: 2.5, c: [1, 0.6, 0.2], a: 'gun' }); break;
      case 'cluster': this.fire(a, 'rocket', a.eye.addScaledVector(aim, 0.7), aim.clone().multiplyScalar(28), { it, dmg: s.dmg * pw, kb: 14, aoe: 4, cluster: 1, c: RAR[R].c }); this.swing(a, 'recoil', 0.3, false); break;
      case 'firering': around(6 + R * 0.4, s.dmg * 1.6 * pw, 11, { fire: 3, proj: 1 }); this.fxAll({ k: 'flare', p: a.pos.toArray() }); this.swing(a, 'cast', 0.4, false); break;
      case 'icewall': { const f = V(aim.x, 0, aim.z).normalize(), sd = V(-f.z, 0, f.x), l = [], cx = a.pos.x + f.x * 3, cz = a.pos.z + f.z * 3; for (let i = -3; i <= 3; i++) for (let y = 0; y < 4 - (Math.abs(i) === 3 ? 1 : 0); y++) { const X = Math.floor(cx + sd.x * i), Y = Math.floor(a.pos.y + 0.1) + y, Z = Math.floor(cz + sd.z * i); if (!W.get(X, Y, Z) && !l.some((q) => q[0] === X && q[1] === Y && q[2] === Z)) l.push([X, Y, Z]); } this.edit(l.flatMap((q) => [...q, B.ice])); this.after(14, () => this.edit(l.filter((q) => W.get(...q) === B.ice).flatMap((q) => [...q, 0]))); around(7, s.dmg * 0.8, 3, { frost: 3, proj: 1 }); ring(7, [0.3, 0.75, 1], 'ice'); this.swing(a, 'cast', 0.4, false); break; }
      case 'thunder': { const h = W.raycast(a.eye, aim, 48), p = h ? V(h.px, h.py, h.pz) : a.eye.addScaledVector(aim, 24); for (let i = 0; i < 4 + R; i++) this.after(0.25 + i * 0.16, () => { const t = this.actorsNear(p, 7, a)[i % 3]; const q = t && i % 2 ? t[0].center : p.clone().add(V(rnd(4.5), 0, rnd(4.5))); this.skyStrike(a, it, q, 2.6); }); ring(4, [1, 0.9, 0.3], 'zap', p); this.swing(a, 'cast', 0.4, false); break; }
      case 'vortex': { const h = W.raycast(a.eye, aim, 18), p = a.eye.addScaledVector(aim, h ? Math.max(1, h.t - 1) : 18); this.addVortex(p, a, it); this.tell({ t: 'fx', k: 'vortex', p: p.toArray() }); this.swing(a, 'recoil', 0.3, false); break; }
      case 'pulse': for (const [b] of this.cone(a, 9 + R * 0.5, 0.75)) this.hit(a, b, s.dmg * 1.5 * pw, aim.clone().multiplyScalar(24 + R * 2).add(V(0, 9, 0)), { rag: 1.8, w: it.id, proj: 1 }); this.fxAll({ k: 'ring', p: a.eye.addScaledVector(aim, 2).toArray(), s: 6, c: [0.6, 0.3, 1], a: 'flop' }); this.swing(a, 'cast', 0.35, false); for (const q of this.corpses) q.ch.rag?.blast(c.x, c.y, c.z, 9, 20); break;
      default: ok = false;
    }
    if (ok) a.cds[A.id] = A.cd; return ok;
  },
  crater(a, r) { const l = [], p = a.pos, n = Math.ceil(r); for (let y = -2; y <= 0; y++) for (let z = -n; z <= n; z++) for (let x = -n; x <= n; x++) { if (Math.hypot(x, y * 1.4, z) > r - Math.random() * 0.7) continue; const X = Math.floor(p.x) + x, Y = Math.floor(p.y - 0.2) + y, Z = Math.floor(p.z) + z, id = this.world.get(X, Y, Z); if (id && BLOCKS[id].hard <= 2.3 && !BLOCKS[id].use) { l.push(X, Y, Z, 0); if (Math.random() < 0.5) this.fx.cube(X + 0.5, Y + 1, Z + 0.5, x * 2, 6 + Math.random() * 5, z * 2, this.fx.color(id), 0.3, 2); } } this.edit(l, true); },
};
const k0 = (q) => q.t < 0.2;
function segHit(p, n, l, b, pad) { // ray vs. the actor's box
  const c = b.center, rg = !!b.ch.rag, lo = rg ? [c.x - 0.5, c.y - 0.45, c.z - 0.5] : [b.pos.x - 0.32, b.pos.y, b.pos.z - 0.32], hi = rg ? [c.x + 0.5, c.y + 0.5, c.z + 0.5] : [b.pos.x + 0.32, b.pos.y + b.h + 0.05, b.pos.z + 0.32]; let t0 = 0, t1 = l; const o = [p.x, p.y, p.z], d = [n.x, n.y, n.z];
  for (let i = 0; i < 3; i++) { const a = lo[i] - pad, e = hi[i] + pad; if (Math.abs(d[i]) < 1e-9) { if (o[i] < a || o[i] > e) return null; continue; } let u = (a - o[i]) / d[i], v = (e - o[i]) / d[i]; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return null; } return t0;
}
