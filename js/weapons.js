// Third weapon batch: weapons that attack in their own way, and their abilities. Mixed into Game.
import * as THREE from '../lib/three.module.min.js';
import { B } from './blocks.js';
import { RAR, ABIL, rgb } from './items.js';
import { clamp } from './noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1) => (Math.random() - 0.5) * 2 * a, UP = V(0, 1, 0), PUSH = 0.01; // PUSH: no lift, for hits that land many times a second
const arr = (v) => v.toArray().map((q) => +q.toFixed(2)), muzzle = (a, d) => a.eye.addScaledVector(d, 0.8).add(V(Math.cos(a.yaw) * 0.25, -0.22, -Math.sin(a.yaw) * 0.25));
const WILD = ['meteor', 'cloud', 'firebird', 'tornado', 'timestop', 'orbit', 'starstorm', 'firewall', 'bigbubble', 'lockon', 'deathray', 'fissure'], NOTE = [[1, 0.25, 0.5], [0.3, 0.8, 1], [1, 0.85, 0.2], [0.6, 0.35, 1]];

export const weapons = {
  // ---- melee ----
  /** Extra damage and lift that depend on the weapon: {d, up, rag}. */
  hitMod(a, b, s, first) {
    const o = { d: 1 }, now = this.now; if (s.momentum) o.d *= 1 + clamp(((a.mom ?? 0) - 4) / 6, 0, 1);
    if (s.wet && [a, b].some((q) => this.world.get(Math.floor(q.pos.x), Math.floor(q.pos.y + 0.4), Math.floor(q.pos.z)) === B.water)) o.d *= 2;
    if (s.frenzy && first) { a.frenN = Math.min(6, now - (a.frenT ?? -9) < 1.6 ? (a.frenN ?? 0) + 1 : 1); a.frenT = now; }
    if (s.rift && first && (a.riftN = (a.riftN ?? 0) + 1) >= 4) { a.riftN = 0; o.d *= 2; const c = b.center; this.fxAll({ k: 'ring', p: arr(c), s: 3.5, c: [0.7, 0.25, 1], a: 'warp' }); for (const [q] of this.actorsNear(c, 5, a)) if (q !== b) { const v = c.clone().sub(q.center).multiplyScalar(2.4); v.y = 3; this.hit(a, q, 3, v, { w: 'voidblade', proj: 1 }); } }
    if (s.boxer && first) { a.boxN = now - (a.boxT ?? -9) < 3 ? (a.boxN ?? 0) + 1 : 1; a.boxT = now; if (a.boxN >= 4) { a.boxN = 0; Object.assign(o, { d: 2, up: 15, rag: 1.3 }); this.fxAll({ k: 'ring', p: arr(b.center), s: 2, c: [1, 0.5, 0.2], a: 'heavy' }); } } return o;
  },
  /** How much faster the claws are after a few hits in a row. */
  frenzy(a, s) { return s.frenzy && this.now - (a.frenT ?? -9) < 1.6 ? 1 + a.frenN * 0.125 : 1; },
  /** One tick of a chainsaw. */
  saw(a, it, s) {
    a.sawN = (a.sawN ?? 0) + 1; if (a.sawN % 2) this.audio.play('saw', a.center, 0.7); if (a.sawN % 3 === 0) this.swing(a, 'stab', 0.3, false); for (const [b] of this.cone(a, s.reach, 0.35).slice(0, 3)) { this.strike(a, b, it, s.dmg, s.kb, { up: PUSH }); const c = b.center; this.fx.sparks(c.x, c.y + 0.2, c.z, [1, 0.7, 0.3], 5, 5, 0.09); if (a === this.me) this.fx.shake = Math.max(this.fx.shake, 0.18); } return s.rate;
  },

  // ---- ranged weapons without a normal projectile ----
  special(a, it, s, dir, charge) {
    const R = it.r, e = a.eye, m = muzzle(a, dir), c = RAR[R].c, now = this.now; switch (s.sp) {
      case 'rail': this.rail(a, it, dir, 60 + R * 5, s.dmg * (0.25 + charge * 0.75), s.kb, charge > 0.9 ? 1 : 0); if (a === this.me) { this.kick = 0.05 * charge; this.fx.shake = Math.max(this.fx.shake, 0.4 * charge); } a.vel.addScaledVector(dir, -2.5 * charge); break;
      case 'laser': {
        const far = s.reach + R * 2, t = this.cone(a, far, 0.08)[0], h = this.world.raycast(e, dir, far), id = t?.[0].id; a.focN = id && id === a.focId && now - (a.focT ?? -9) < 0.45 ? Math.min(1, a.focN + s.rate / 2) : 0; a.focId = id; a.focT = now; const n = a.focN, q = t ? t[0].center : h ? V(h.px, h.py, h.pz) : e.clone().addScaledVector(dir, far);
        a.lasN = (a.lasN ?? 0) + 1; this.fxAll({ k: 'ray', p: arr(m), q: arr(q), s: 1 + n, l: 0.13, c: [0.3 + n * 1.2, 1 - n * 0.6, 0.8 - n * 0.6], a: a.lasN % 3 ? '' : 'laser' }); if (t) this.strike(a, t[0], it, s.dmg * (1 + n * 1.6), s.kb, { proj: 1, up: PUSH, fire: n > 0.95 ? 1 : 0 }); break;
      }
      case 'flame': a.flaN = (a.flaN ?? 0) + 1; if (a.flaN % 2) this.fxAll({ k: 'flame', p: arr(m), v: arr(dir), a: a.flaN % 4 === 1 ? 1 : 0 }); for (const [b] of this.cone(a, s.reach + R * 0.3, 0.28)) this.strike(a, b, it, s.dmg, s.kb, { proj: 1, up: PUSH, fire: 0.6 }); break;
      case 'tome': {
        const k = ['fire', 'ice', 'venom', 'petal', 'star', 'zap'][(Math.random() * 6) | 0]; if (k === 'zap') { this.lightning(a, it, { ...s, reach: 24 }, dir); break; }
        this.fire(a, k, m, dir.clone().multiplyScalar({ fire: 32, star: 46 }[k] ?? 40), { it, dmg: s.dmg, kb: s.kb, aoe: k === 'fire' ? 1.9 : 0, home: k === 'petal' ? 2.5 : 0.6, bounce: k === 'star' ? 2 : 0, c }); break;
      }
      case 'riff': {
        a.riffN = ((a.riffN ?? 0) + 1) % 3; const pw = a.riffN === 0, w = NOTE[(Math.random() * 4) | 0]; for (let i = 1; i <= 3; i++) this.after(i * 0.05, () => { const p = e.clone().addScaledVector(dir, i * 2.3); this.fxAll({ k: 'ring', p: [p.x, p.y - 0.5, p.z], s: (pw ? 1.5 : 0.9) + i * 0.8, c: w, a: i > 1 ? '' : pw ? 'chord' : 'riff' }); });
        for (const [b] of this.cone(a, s.reach + R * 0.3, 0.6)) this.strike(a, b, it, s.dmg * (pw ? 1.7 : 1), s.kb, { proj: 1, ...(pw ? { up: 9, rag: 1 } : {}) }); break;
      }
      default: this.special2(a, it, s, dir, charge);
    }
  },
  /** A shot straight through everyone and every wall. Walls take the edge off it. */
  rail(a, it, dir, far, dmg, kb, rag) {
    const e = a.eye, seen = []; for (const b of this.actors.values()) { if (b === a || b.dead) continue; const w = b.center.sub(e), t = w.dot(dir); if (t < 0 || t > far || w.addScaledVector(dir, -t).length() > 0.8 * b.size) continue; seen.push([b, t]); }
    for (const [b] of seen.sort((x, y) => x[1] - y[1])) this.strike(a, b, it, dmg * (this.sees(a, b) ? 1 : 0.6), kb, { proj: 1, rag }); this.fxAll({ k: 'ray', p: arr(muzzle(a, dir)), q: arr(e.addScaledVector(dir, far)), s: 2.4, l: 0.45, c: [0.35, 0.8, 1.3], a: 'rail' });
  },
  /** Miniguns start slow and speed up while you keep firing. Returns the time to the next shot. */
  spinUp(a, s) { const now = this.now; a.spinN = now - (a.spinT ?? -9) < 0.45 ? Math.min(1, (a.spinN ?? 0) + 0.07) : 0; a.spinT = now; return s.rate * (1 + 3.2 * (1 - a.spinN)); },
  /** Bots fire weapons that are meant to be held down in bursts. */
  burst(a, it, s, dir) { const n = Math.min(14, Math.ceil(1.1 / s.rate)), off = dir.clone().sub(a.dir); for (let i = 0; i < n; i++) this.after(i * s.rate, () => { if (!a.dead && !a.ch.rag && a.held === it && !this.inSpawn(a)) this.shoot(a, it, 1, a.dir.add(off).normalize()); }); return n * s.rate; },
  /** A yo-yo hangs where its owner looks until it is called back. */
  steerYo(q, dt) { const a = q.a, e = a.eye, d = a.dir.applyAxisAngle(UP, q.o.off ?? 0), h = this.world.raycast(e, d, 10), T = e.addScaledVector(d, h ? Math.max(0.6, h.t - 0.5) : 10), w = q.t * 22; T.x += Math.cos(w) * 0.25; T.y += Math.sin(w * 1.3) * 0.2; T.z += Math.sin(w) * 0.25; q.v.copy(T.sub(q.p).multiplyScalar(11)).clampLength(0.5, 38); if ((q.yn = (q.yn ?? 0.3) - dt) < 0) { q.yn = 0.3; q.hit.clear(); } },

  // ---- abilities ----
  ability3(a, it, aim, id, s, pw, R, ring) {
    const W = this.world, c = RAR[R].c, flat = V(aim.x, 0, aim.z).normalize(), ok = () => !a.dead && !a.ch.rag, me = a === this.me, from = (d, k = 0.8) => a.eye.addScaledVector(d, k); switch (id) {
      case 'skycleave': { this.swing(a, 'over', 0.45); const r = V(-flat.z, 0, flat.x); for (let i = -2; i <= 2; i++) this.fire(a, 'blade', from(aim, 1).addScaledVector(r, i * 1.3), aim.clone().multiplyScalar(30), { it, dmg: s.dmg * 1.5 * pw, kb: 14, pierce: 9, ghost: 1, c, big: 1.5, quiet: i + 2, rag: 1 }); if (me) this.fx.shake = 0.5; break; }
      case 'pounce': {
        const t = this.cone(a, 15 + R, 0.35)[0]; if (!t) return false; const b = t[0], d = b.center.sub(a.center), l = d.length(); d.divideScalar(l || 1); a.vel.copy(d.multiplyScalar(26)); a.vel.y += 4; a.ground = false; a.kbT = 0.8; a.noFall = 2; this.swing(a, 'over', 0.4); this.audio.play('heavy', a.center); let n = 0;
        const f = () => { if (!ok() || b.dead || ++n > 22) return; if (a.center.distanceTo(b.center) > 2.5) return this.after(0.035, f); a.vel.multiplyScalar(0.15); for (let i = 0; i < 5; i++) this.after(i * 0.09, () => { if (!ok() || b.dead) return; this.swing(a, i % 2 ? 'left' : 'slash', 0.2); if (me) this.vmGo(i % 2 ? 'slash2' : 'slash'); this.strike(a, b, it, s.dmg * 0.7 * pw, i === 4 ? 12 : 0.5, i === 4 ? { rag: 1.2 } : { up: PUSH }); }); }; this.after(0.05, f); break;
      }
      case 'sawrush': for (let i = 0; i < 16; i++) this.after(i * 0.09, () => { if (!ok()) return; const d = a.dir.setY(0).normalize(); a.vel.x = d.x * (9 + R * 0.5); a.vel.z = d.z * (9 + R * 0.5); a.kbT = 0.12; if (i % 2 === 0) this.fxAll({ k: 'ring', p: arr(a.center.addScaledVector(d, 1.3)), s: 1, c: [1, 0.6, 0.2], a: 'saw' }); if (i % 4 === 0) this.swing(a, 'stab', 0.36, false); for (const [b] of this.actorsNear(a.center.addScaledVector(d, 0.8), 2.2, a)) this.strike(a, b, it, s.dmg * 0.3 * pw, i === 15 ? 16 : 1, i === 15 ? { rag: 1.2 } : { up: PUSH }); }); break;
      case 'wreckball': this.swing(a, 'over', 0.4); this.fire(a, 'ball', from(aim), aim.clone().multiplyScalar(27), { it, dmg: s.dmg * 1.5 * pw, kb: 24, rag: 1.7, c }); break;
      case 'haymaker': {
        a.vel.x = flat.x * (21 + R); a.vel.z = flat.z * (21 + R); a.kbT = 0.35; this.swing(a, 'thrust', 0.45); if (me) this.vmGo('thrust'); let done = 0; this.fxAll({ k: 'dash', p: arr(a.center), q: arr(a.center.addScaledVector(flat, 6)), r: R });
        for (let i = 0; i < 9; i++) this.after(i * 0.04, () => { if (done || !ok()) return; const b = this.actorsNear(a.center, 2.3, a)[0]?.[0]; if (!b) return; done = 1; a.vel.multiplyScalar(0.15); this.strike(a, b, it, s.dmg * 2.3 * pw, 58, { up: 10, rag: 2.4, crit: true, at: 1 }); this.fxAll({ k: 'ring', p: arr(b.center), s: 3, c: [1, 0.6, 0.2], a: 'boom' }); if (me) { this.fx.shake = 0.8; this.hitStop = 0.12; }
          const hit = new Set([a, b]); for (let j = 1; j < 14; j++) this.after(j * 0.07, () => { for (const [q] of this.actorsNear(b.center, 1.7, a)) if (!hit.has(q)) { hit.add(q); this.strike(a, q, it, s.dmg * pw, 12, { rag: 1.2, proj: 1, np: 1 }); } }); }); break;
      }
      case 'riptide': { a.vel.copy(aim).multiplyScalar(22 + R * 1.6); a.vel.y += 4; a.ground = false; a.kbT = 0.5; a.noFall = 5; this.swing(a, 'spin', 0.7, false); const hit = new Set(); for (let i = 0; i < 14; i++) this.after(i * 0.05, () => { if (!ok()) return; if (i % 3 === 0) this.fxAll({ k: 'ring', p: arr(a.center), s: 1.8, c: [0.2, 0.7, 1], a: i ? '' : 'splash' }); for (const [b] of this.actorsNear(a.center, 2.4, a)) if (!hit.has(b)) { hit.add(b); this.strike(a, b, it, s.dmg * 1.5 * pw, 12, { rag: 1.1, up: 8 }); } }); break; }
      case 'starstorm': this.swing(a, 'spin', 0.5, false); for (let w = 0; w < 2; w++) this.after(w * 0.22, () => { if (!ok()) return; const n = 10 + R; for (let i = 0; i < n; i++) { const g = ((i + w * 0.5) / n) * 6.283, d = V(Math.cos(g), 0.04 + w * 0.08, Math.sin(g)); this.fire(a, 'star', a.center.addScaledVector(d, 0.6), d.multiplyScalar(38), { it, dmg: s.dmg * 0.55 * pw, kb: 3, bounce: 3, c, quiet: i, np: 1 }); } }); break;
      case 'turret': { const p = a.pos.clone().addScaledVector(flat, 1.6), f = this.floor(p); p.y = (f ?? p.y) + 1.1; this.zone('sentry', p, 0.5, 11, a, it, { left: 30 + R * 4, dmg: Math.max(4, s.dmg * 0.4 * pw), fast: 0.24 }); ring(1.6, [0.3, 0.85, 1], 'forge', p); this.swing(a, 'cast', 0.3, false); break; }
      case 'lockon': { const l = this.actorsNear(a.center, 42, a).filter(([b]) => !b.inv && !(b.protect > 0) && b.center.sub(a.eye).normalize().dot(aim) > 0.3).slice(0, 3 + Math.ceil(R / 2)); if (!l.length) return false; l.forEach(([b], i) => { this.fxAll({ k: 'ring', p: arr(b.center), s: 1.5, c: [1, 0.2, 0.2], a: i ? '' : 'pad' }); this.after(0.55 + i * 0.13, () => { if (!ok() || b.dead) return; const q = b.center; this.swing(a, 'recoil', 0.2, false); if (me) this.vmKick = 1; this.fxAll({ k: 'ray', p: arr(muzzle(a, a.dir)), q: arr(q), s: 2, l: 0.35, c: [1.3, 0.35, 0.3], a: 'rail' }); this.strike(a, b, it, s.dmg * 1.2 * pw, 9, { proj: 1, rag: 0.8 }); }); }); break; }
      case 'firewall': { const r = V(-flat.z, 0, flat.x); for (let i = -3; i <= 3; i++) { const p = a.pos.clone().addScaledVector(flat, 3.6).addScaledVector(r, i * 1.5), f = this.floor(p); if (f === null) continue; p.y = f; this.zone('fire', p, 1.1, 5, a, it, { hush: i }); } this.fxAll({ k: 'breath', p: arr(from(aim)), v: arr(aim) }); this.swing(a, 'cast', 0.4, false); break; }
      case 'deathray': for (let i = 0; i < 16; i++) this.after(i * 0.09, () => { if (!ok() || a.held?.id !== it.id) return; const d = a.dir, far = 32, h = W.raycast(a.eye, d, far), L = h ? h.t : far, q = a.eye.addScaledVector(d, L); this.fxAll({ k: 'ray', p: arr(muzzle(a, d)), q: arr(q), s: 4, l: 0.16, c: [1.4, 0.45, 0.25], a: i % 2 ? '' : 'laser' }); for (const [b] of this.cone(a, L + 1, 0.12)) this.strike(a, b, it, s.dmg * 0.38 * pw, 1.5, { proj: 1, up: PUSH, fire: 1 }); if (me) { this.fx.shake = Math.max(this.fx.shake, 0.25); this.vmKick = 0.5; } }); this.swing(a, 'cast', 0.5, false); break;
      case 'bigbubble': {
        const t = this.cone(a, 24, 0.12)[0], h = W.raycast(a.eye, aim, 24), p = t ? t[0].center : h ? V(h.px, h.py + 0.6, h.pz) : a.eye.addScaledVector(aim, 24), l = this.actorsNear(p, 4.5 + R * 0.3, a); this.fxAll({ k: 'pop', p: arr(p), s: 4.5 }); this.swing(a, 'cast', 0.35, false);
        for (const [b] of l) { this.hit(a, b, s.dmg * 0.5 * pw, V(0, 3, 0), { float: 2.4, stun: 1.6, w: it.id, proj: 1 }); this.after(2.4, () => { if (b.dead || a.dead) return; this.fxAll({ k: 'pop', p: arr(b.center), s: 1.6 }); this.hit(a, b, s.dmg * 1.1 * pw, V(0, -16, 0), { rag: 1, w: it.id, proj: 1 }); }); } break;
      }
      case 'wildmagic': { const k = WILD[(Math.random() * WILD.length) | 0]; if (!this.ability2(a, it, aim, k, s, pw * 1.15, R, ring)) this.ability2(a, it, aim, 'meteor', s, pw, R, ring); else if (me) { this.ui.toast(`Wild Magic: ${ABIL[k].n}!`); return true; } if (me) this.ui.toast('Wild Magic: Meteor Shower!'); break; }
      case 'triyo': for (const off of [-0.55, 0, 0.55]) { const d = aim.clone().applyAxisAngle(UP, off); this.fire(a, 'yo', from(d, 0.5), d.multiplyScalar(26), { it, dmg: s.dmg * pw, kb: s.kb, c, off, quiet: off }); } this.swing(a, 'slash', 0.3, false); break;
      case 'solo': for (let i = 0; i < 7; i++) this.after(i * 0.28, () => { if (!ok()) return; this.swing(a, i % 2 ? 'cast' : 'sweep', 0.3, false); this.heal(a, 4 + R); const p = a.center; this.fxAll({ k: 'ring', p: [p.x, p.y - 0.5, p.z], s: 4 + (i % 3) * 1.5, c: NOTE[i % 4], a: i === 6 ? 'chord' : 'riff' }); for (const [b] of this.actorsNear(p, 6.5 + R * 0.2, a)) this.strike(a, b, it, s.dmg * 0.55 * pw, i === 6 ? 16 : 7, { proj: 1, rag: i === 6 ? 1.3 : 0 }); }); break;
      default: return this.ability4(a, it, aim, id, s, pw, R, ring);
    } return true;
  },
};
/** Colours of bubbles and rays drawn on every screen. */
export const rayFx = (g, p, q, m, num) => {
  const w = num(m.s, 0.5, 5, 1), L = num(m.l, 0.05, 1, 0.2), c = Array.isArray(m.c) ? m.c.slice(0, 3).map((v) => num(v, 0, 3)) : [0.5, 1, 1], len = p.distanceTo(q), n = Math.min(56, Math.ceil(len * 1.6)); for (let k = 0; k < 2 + w; k++) { const o = () => rnd(0.018 * w); g.fx.segs.push({ a: [p.x + o(), p.y + o(), p.z + o()], b: [q.x + o(), q.y + o(), q.z + o()], c, life: L, max: L }); }
  for (let i = 0; i < n; i++) { const t = i / n; g.fx.glow(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t, p.z + (q.z - p.z) * t, 0, 0, 0, c, 0.09 * w, L * 1.1); } g.fx.light(q.x, q.y, q.z, c.map((v) => v * 3), 7, L); if (w < 4) g.fx.sparks(q.x, q.y, q.z, c, 2, 3, 0.1);
};
