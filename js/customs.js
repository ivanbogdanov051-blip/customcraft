// Custom weapons designed by players: the NUKE and the Gravity Gun. Mixed into Game.
import * as THREE from '../lib/three.module.min.js';
import { B, BLOCKS, NB, CRATE, SOLID, SEA, WH } from './blocks.js';
import { ITEMS, RAR, itemMesh, mk, stat } from './items.js';
import { MOBS } from './monsters.js';
import { dimOf } from './biomes.js';
import { patch, entUniforms } from './render.js';
import { clamp } from './noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a = 1) => (Math.random() - 0.5) * 2 * a, arr = (v) => v.toArray().map((q) => +q.toFixed(2)), ease = (t) => 1 - Math.exp(-t), num = (v, a, b, d) => (Number.isFinite(v) ? clamp(v, a, b) : d);
const DIG = { id: 'pick_diamond', n: 1, r: 0, e: null, rub: 0.1 }, M4 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), P = V(), S3 = V(), COL = new THREE.Color(), puff = new THREE.IcosahedronGeometry(1, 2);
export const NUKE_T = 7, CLOUD_T = 17; // seconds from the throw to the bang, and how long the mushroom cloud stays
const LINE = [0.35, 0.75, 1], LINE2 = [1, 0.45, 0.12];

export const customs = {
  // ---- NUKE: the bomb itself ----
  /** The bomb as an object, nose down, about one block long. */
  bombMesh() { const g = new THREE.Group(), o = new THREE.Group(), m = itemMesh(mk('nuke', 1)); m.position.set(-0.47, -0.47, 0); o.rotation.z = -Math.PI * 0.75; o.add(m); g.add(o); g.traverse((q) => { q.frustumCulled = false; }); return g; },
  /** Attack: turn around once with the bomb. It hits everyone near and takes the blocks away. */
  nukeSpin(a, it, s) {
    const T = 0.62, n = 6, r = s.reach, a0 = a.yaw, seen = new Set(), p0 = a.center; this.swing(a, 'spin', T, false); this.addSup('swirl', p0, null, null, { r, who: a }); this.tell({ t: 'fx', k: 'sup', z: 'swirl', p: arr(p0), s: r, id: a.id }); this.audio.play('heavy', p0); if (a === this.me) this.fx.shake = Math.max(this.fx.shake, 0.45);
    for (let k = 0; k < n; k++) this.after(0.05 + (k * T) / n, () => {
      if (a.dead || a.ch.rag) return; const at = (x, z) => { const q = (((Math.atan2(-x, -z) - a0) % 6.2832) + 6.2832) % 6.2832; return ((q / 6.2832) * n) | 0; }, c = a.pos; if (k % 2 === 0) this.audio.play('swing', c);
      for (const [b] of this.actorsNear(a.center, r + 0.8, a)) { const x = b.pos.x - c.x, z = b.pos.z - c.z; if (seen.has(b) || (at(x, z) !== k && Math.hypot(x, z) > 1.2) || Math.abs(b.center.y - a.center.y) > 5) continue; seen.add(b); this.strike(a, b, it, s.dmg, s.kb, { up: 11, rag: 1.6, proj: 1 }); if (a === this.me) this.hitStop = 0.05; }
      if (a.bot) return; const l = [], R = Math.ceil(r), y0 = Math.floor(c.y + 0.1); for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) { const d = Math.hypot(x, z); if (d > r - Math.random() * 0.6 || at(x, z) !== k) continue; for (let y = 0; y < 5; y++) { const X = Math.floor(c.x) + x, Y = y0 + y, Z = Math.floor(c.z) + z, id = this.world.get(X, Y, Z); if (!id || BLOCKS[id].hard > 16) continue; l.push([X, Y, Z]); if (Math.random() < 0.12) this.fx.cube(X + 0.5, Y + 0.5, Z + 0.5, x * 1.6, 4 + Math.random() * 6, z * 1.6, this.fx.color(id), 0.2 + Math.random() * 0.3, 1.6); } } if (l.length) { this.digCells(a, l, DIG); this.audio.play('thud', c); if (a === this.me) this.fx.shake = Math.max(this.fx.shake, 0.4); }
    }); return s.rate;
  },
  /** Special: throw it up, run, and it comes back as big as a house. */
  doomsday(a, it, s, R) { const p = a.pos.clone(), f = this.floor(p); if (f !== null) p.y = f; this.swing(a, 'rise', 0.5, false); a.buffs.rush = NUKE_T + 1.5; a.noFall = NUKE_T + 2; this.sup('doom', p, a, it, { r: 22 + R * 2, dmg: s.dmg }); if (a === this.me) this.vmGo('over'); return true; },
  initDoom(s) { s.bm = this.bombMesh(); s.g.add(s.bm); s.n = 0; this.audio.play('rocket', s.p); if (dimOf(s.p.x) === dimOf(this.me.pos.x)) { this.ui.toast(s.by === this.me ? 'NUKE launched! You are 5 times faster. RUN!' : 'NUKE incoming! Get away from the red circle!'); this.audio.play('siren'); } },
  /** Flying up, hidden, then falling back down. */
  doomTick(s, dt) {
    const { t, p0, g, bm: m } = s, up = 1.7, T0 = 3, here = dimOf(p0.x) === dimOf(this.me.pos.x), f = clamp((t - T0) / (NUKE_T - T0), 0, 1); g.visible = t < up || t > T0;
    if (t < up) { const h = 2 + 130 * (t / up) ** 2; g.position.set(p0.x, p0.y + h, p0.z); m.rotation.set(Math.PI, t * 6, 0); m.scale.setScalar(2); for (let i = 0; i < 8 * this.fx.scale; i++) this.fx.glow(p0.x + rnd(0.5), p0.y + h - 1.5 - Math.random() * 3, p0.z + rnd(0.5), rnd(2), -10, rnd(2), [1, 0.5, 0.12], 0.7, 0.7); }
    else if (t > T0) { const k = 13 * (0.45 + 0.55 * f), h = k * 0.6 + 165 * (1 - f ** 1.7); g.position.set(p0.x, p0.y + h, p0.z); m.rotation.set(0, t * 0.9, 0); m.scale.setScalar(k); for (let i = 0; i < 12 * this.fx.scale; i++) { const a = Math.random() * 6.28, q = k * 0.26; this.fx.glow(p0.x + Math.cos(a) * q, p0.y + h + k * (0.2 + Math.random() * 0.8), p0.z + Math.sin(a) * q, rnd(3), 14, rnd(3), i % 3 ? [1, 0.45, 0.1] : [1, 0.85, 0.4], 1.5, 0.8); } this.fx.extra?.push({ x: p0.x, y: p0.y + Math.max(4, h - k), z: p0.z, c: [9 * f, 3 * f, 0.7 * f], r: 40 }); if (here) this.fx.shake = Math.max(this.fx.shake, 0.5 * f * f); }
    if ((s.n -= dt) <= 0) { s.n = 0.5; this.fx.ring(p0.x, p0.y + 0.3, p0.z, s.r * 1.6, [1.6, 0.12, 0.06], 0.55); if (here && Math.floor(t * 2) % 3 === 2) this.audio.play('siren'); } for (let i = 0; i < 3; i++) this.fx.glow(p0.x + rnd(0.2), p0.y + Math.random() * 40, p0.z + rnd(0.2), 0, 3, 0, [1, 0.1, 0.05], 0.25, 0.5);
    if (t >= NUKE_T) { this.addSup('mush', p0, null, null, { r: s.r }); if (s.by) this.nukeBlast(p0.clone(), s.r, s.dmg, s.by, s.it); }
  },
  /** The big one: everyone in reach, a crater, fire, and a push that runs on over the land. */
  nukeBlast(p, r, dmg, by, it) {
    const o = V(p.x, p.y + 1.5, p.z), id = it?.id ?? 'nuke', hurtR = r * 1.6;
    for (const [b, d] of this.actorsNear(o, r * 4, null)) {
      const v = b.center.sub(o).setY(0).normalize(); if (d > hurtR) { this.after((d - hurtR) / 60, () => { if (!b.dead) { const k = v.multiplyScalar(15); k.y = 8; if (b === by) this.impulse(b, k); else this.hit(by, b, 3, k, { rag: 1.4, w: id, proj: 1, blast: 1 }); } }); continue; }
      const f = clamp(1.3 - d / hurtR, 0, 1), D = (120 + dmg * 2.5) * f; v.multiplyScalar(20 + 45 * f); v.y = 14 + 26 * f; if (b === by) { this.hurt(b, null, D, v, { w: 'nuke', rag: 2, blast: 1 }); continue; } this.hit(by, b, D, v.clone(), { w: id, rag: 2.5, fire: 4, proj: 1, blast: 1, at: 0.4, far: 1 }); if (!b.mine && D > 160) this.after(0.15, () => this.hit(by, b, D - 160, V(), { w: id, proj: 1, blast: 1 }));
    }
    const W = this.world, R = Math.ceil(r), X0 = Math.floor(p.x), Y0 = Math.floor(p.y), Z0 = Math.floor(p.z), cells = [], crates = [], home = dimOf(p.x) === 0;
    const scan = (x0, x1) => { for (let x = x0; x < x1; x++) for (let z = -R; z <= R; z++) {
      const q = Math.hypot(x, z) / r; if (q > 1 - Math.random() * 0.03) continue; const X = X0 + x, Z = Z0 + z; if (home && Math.hypot(X, Z) < 25) continue; // the spawn arena stays
      const k = Math.sqrt(1 - q * q), lo = Math.max(1, Math.round(Y0 - r * 0.5 * k - Math.random())), hi = Math.min(WH - 1, Math.round(Y0 + r * 1.3 * k)), sea = W.get(X, SEA, Z) === B.water || W.get(X, SEA - 1, Z) === B.water;
      for (let y = hi; y >= lo; y--) { const u = W.get(X, y, Z); if (!u || u === B.water || BLOCKS[u].hard === Infinity) continue; if (CRATE[u] >= 0) { crates.push([X, y, Z]); continue; } cells.push([X, y, Z, sea && y <= SEA ? B.water : 0, Math.hypot(x, (y - Y0) * 1.3, z) + Math.random() * 2]); }
      if (!sea) { const u = W.get(X, lo - 1, Z), e = Math.random(); if (SOLID[u] && BLOCKS[u].hard < 15 && !BLOCKS[u].use && lo > 1 && e < 0.72) cells.push([X, lo - 1, Z, e < 0.1 ? B.magma : e < 0.45 ? B.basalt : B.ash, r]); }
    } };
    const dig = () => { cells.sort((a, b) => a[4] - b[4]); const N = 1400; for (let i = 0, k = 0; i < cells.length; i += N, k++) { const l = cells.slice(i, i + N).flatMap((c) => [c[0], c[1], c[2], c[3]]); this.after(0.05 + k * 0.06, () => this.edit(l, true)); } if (by === this.me) for (const c of crates.slice(0, 12)) this.openCrate(...c); };
    let x = -R; const step = () => { const e = Math.min(R + 1, x + 9); scan(x, e); x = e; this.after(0, x > R ? dig : step); }; step(); // a slice of the crater per frame, so that nothing freezes
    this.after(2.4, () => { for (let i = 0; i < 7; i++) { const a = i * 0.9, q = V(p.x + Math.cos(a) * r * 0.55, p.y, p.z + Math.sin(a) * r * 0.55), f = this.floor(q); if (f !== null) { q.y = f; this.zone('fire', q, 3.5, 8, by, it, { hush: i }); } } });
  },
  /** The mushroom cloud, and the shaking that everybody on the map feels. */
  initMush(s) {
    const n = (s.N = 226), mt = (this.cloudM ??= patch(new THREE.MeshStandardMaterial({ roughness: 1 }), 'entity', entUniforms())), m = (s.im = new THREE.InstancedMesh(puff, mt, n)); m.frustumCulled = false; m.receiveShadow = this.fx.cm.receiveShadow; for (let i = 0; i < n; i++) { m.setMatrixAt(i, M4.makeScale(0, 0, 0)); m.setColorAt(i, COL.setRGB(1, 1, 1)); } s.g.add(m); s.R = Array.from({ length: n }, () => Math.random());
    const d = s.p.distanceTo(this.me.pos), here = dimOf(s.p.x) === dimOf(this.me.pos.x); this.quake = Math.max(this.quake ?? 0, 7); this.audio.play('nuke'); if (here) this.R.fx.flash = Math.max(this.R.fx.flash, d < 160 ? 1.6 : 0.7); this.boomFx(V(s.p.x, s.p.y + 1, s.p.z), 11); for (const c of this.corpses) c.ch.rag?.blast(s.p.x, s.p.y, s.p.z, s.r * 2, 30);
    for (let i = 0; i < 3; i++) this.after(i * 0.16, () => this.fx.ring(s.p.x, s.p.y + 0.5 + i, s.p.z, s.r * (4 - i * 0.7), [2.2, 1.3, 0.7], 2.2));
  },
  mushTick(s, dt) {
    const { t, p, im, N, r } = s, u = r / 26, gr = ease(t * 0.5), H = 58 * u * gr, C = (7 + 21 * gr) * u, out = clamp((CLOUD_T - t) / 5, 0, 1), heat = Math.exp(-t * 0.42), put = (i, x, y, z, sc, h, dk) => { const k = Math.max(0, h); im.setMatrixAt(i, M4.compose(P.set(x, y, z), Q0, S3.setScalar(Math.max(0.001, sc * (0.35 + 0.65 * out) * Math.min(1, out * 3))))); im.setColorAt(i, COL.setRGB(0.3 * dk + 7 * k * k, 0.26 * dk + 2.5 * k * k, 0.24 * dk + 0.45 * k * k * k)); }; let i = 0;
    for (let k = 0; k < 100; k++, i++) { const q = s.R[i], a = k * 2.4, th = q * 6.28 + t * (1.3 - t * 0.03), m = C * (0.34 + q * 0.1), d = C * 0.66 + Math.cos(th) * m, low = clamp(-Math.sin(th) * 0.5 + 0.5, 0, 1); put(i, Math.cos(a) * d, H + Math.sin(th) * m * 0.72, Math.sin(a) * d, C * (0.15 + ((q * 7) % 1) * 0.13), heat * (0.55 + low * 0.7), 0.8 + q * 0.5); }
    for (let k = 0; k < 24; k++, i++) { const a = k * 2.4, d = C * 0.72 * Math.sqrt(k / 24); put(i, Math.cos(a) * d, H + C * (0.34 - 0.2 * (k / 24) ** 2), Math.sin(a) * d, C * (0.22 + s.R[i] * 0.08), heat * 0.75, 0.9 + s.R[i] * 0.4); }
    for (let k = 0; k < 42; k++, i++) { const f = (k / 42 + t * 0.06) % 1, a = k * 2.4 + t * 0.5, w = (3.6 + 4.4 * (1 - f) ** 3 + f * f * 3) * u; put(i, Math.cos(a) * w * 0.55, H * f, Math.sin(a) * w * 0.55, w * (0.8 + s.R[i] * 0.3) * Math.min(1, t * 2), heat * (1.1 - f * 0.4), 0.75 + s.R[i] * 0.4); }
    for (let k = 0; k < 60; k++, i++) { const a = k * 0.10472 + s.R[i] * 0.12, d = (6 + (34 + s.R[i] * 8) * ease(t * 0.55)) * u, w = (2.2 + 2.6 * ease(t)) * u * clamp(1 - t / 6, 0, 1); put(i, Math.cos(a) * d, w * 0.15, Math.sin(a) * d, w * (0.8 + s.R[i] * 0.5), heat * 0.35 - 0.1, 1.15); }
    while (i < N) put(i++, 0, 0, 0, 0, 0, 0); im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; if (t < 5) this.fx.extra?.push({ x: p.x, y: p.y + Math.min(H, 22), z: p.z, c: [26 * heat, 11 * heat, 3 * heat], r: 70 });
    for (let k = 0; k < 10 * this.fx.scale * heat; k++) { const a = Math.random() * 6.28, d = Math.random() * r; this.fx.glow(p.x + Math.cos(a) * d, p.y + Math.random() * 6, p.z + Math.sin(a) * d, rnd(3), 6 + Math.random() * 10, rnd(3), [1, 0.4, 0.08], 0.5, 1.4); }
  },
  quakeTick(dt) { this.carryTick(dt); if (!(this.quake > 0)) return; this.quake -= dt; this.fx.shake = Math.max(this.fx.shake, Math.min(1.5, this.quake * 0.3)); },

  // ---- Gravity Gun ----
  /** A tap with the gun. big is the special: anyone, twice the force, and yourself when you look down. */
  gravTap(a, i, big) {
    if (a.dead || a.ch.rag || a.stun > 0) return false; if (this.grabbed) { this.gravThrow(a, i, big); return true; } if (big && a.pitch < -0.95 && !this.gfly) { this.gfly = true; a.vel.y = Math.max(a.vel.y, 9); a.ground = false; this.audio.play('warp', a.pos); this.ui.toast(this.ui.touch ? 'You hold yourself. Push the stick to fly where you look, Jump and Sneak for up and down, Skill to let go' : 'You hold yourself. W flies where you look, Space and Ctrl for up and down, right click to let go'); return true; }
    if (this.atkT > 0) return false; const no = (t) => { if (big && this.gfly) { this.gravStop(a); return true; } this.atkT = 0.2; this.audio.play('deny'); if (t) this.ui.toast(t); return false; }, s = stat(i), far = s.reach * (big ? 1.5 : 1), t = this.cone(a, far, 0.1)[0], b = t?.[0], h = this.world.raycast(a.eye, a.dir, big ? 22 : 14);
    if (b) { const K = MOBS[b.mob], weak = K && !K.boss && !b.heavy && b.maxHp <= 80; if (b.protect > 0 || b.inv) return no('They are protected'); if (!big && !weak) return no(this.ui.touch ? 'Too strong for a tap. Use Skill' : 'Too strong for a left click. Use the special (right click)'); this.grabbed = { gun: 1, a: b, big, t: b.mob ? 30 : 5 + i.r * 0.6, n: 0, keep: 0.5 }; this.hit(a, b, 1, V(0, 5, 0), { rag: 2.2, w: i.id, proj: 1, grav: 1 }); this.audio.play('warp', b.center); this.vmKick = 1; return true; }
    if (!h) return no(); const R = big ? 1 : 0, l = [], k0 = h.id; if (BLOCKS[k0].hard > (big ? 16 : 8) || BLOCKS[k0].use || CRATE[k0] >= 0) return no('This block will not move');
    for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) { const u = this.world.get(h.x + x, h.y + y, h.z + z); if (u && u !== B.water && u !== B.lava && BLOCKS[u].hard <= 16 && !BLOCKS[u].use && !(CRATE[u] >= 0)) { l.push(h.x + x, h.y + y, h.z + z, 0); if (big) this.fx.cube(h.x + x + 0.5, h.y + y + 0.5, h.z + z + 0.5, rnd(2), 3, rnd(2), this.fx.color(u), 0.2, 0.8); } }
    this.edit(l, big); const key = BLOCKS[k0].key, m = itemMesh({ id: ITEMS[key] ? key : 'cobble', n: 1, r: 0, e: null }); m.frustumCulled = false; this.scene.add(m); const p = V(h.x + 0.5, h.y + 0.5, h.z + 0.5); m.position.copy(p); this.grabbed = { gun: 1, b: k0, big, sz: big ? 2.4 : 1, t: 90, n: 0, p, m }; this.audio.play('warp', p); this.vmKick = 1; return true;
  },
  /** Every frame while the gun is in your hands. */
  gravGun(a, i, dt) {
    if (this.btn[0] === 1) { this.btn[0] = 2; if (this.gravTap(a, i, false)) this.vmKick = 1; } const g = this.grabbed, e = a.eye, d = a.dir, mz = e.clone().addScaledVector(d, 0.9).add(V(Math.cos(a.yaw) * 0.3, -0.25, -Math.sin(a.yaw) * 0.3)); if (!g?.gun) return; g.t -= dt;
    const c = g.big ? LINE2 : LINE, size = g.a ? g.a.size : g.sz, h = this.world.raycast(e, d, 4 + size * 1.5), to = e.clone().addScaledVector(d, Math.max(1.6, h ? h.t - 0.5 * size : 3.4 + size * 1.2)); let q;
    if (g.a) {
      const b = g.a; if (b.dead || !this.actors.has(b.id) || b.pos.distanceTo(a.pos) > 75) { this.grabbed = null; return; } q = b.center; to.y -= 0.1; const v = to.sub(q).multiplyScalar(g.big ? 15 : 7), l = v.length(), mx = g.big ? 46 : 24; if (l > mx) v.multiplyScalar(mx / l); b.ragT = Math.max(b.ragT, 0.5);
      if (b.mine) { if (b.ch.rag) { const w = b.ch.rag.velocity(V()); b.ch.rag.push((v.x - w.x) * 0.5, (v.y - w.y) * 0.5 + 25 * (b.G ?? 1) * dt, (v.z - w.z) * 0.5); } } else if ((g.n -= dt) <= 0) { g.n = 0.07; v.y += 2; this.tell({ t: 'imp', id: b.id, k: arr(v), s: 1 }); } if ((g.tl = (g.tl ?? 0) - dt) <= 0) { g.tl = 0.1; this.tell({ t: 'fx', k: 'carry', p: arr(q), v: b.id, c: g.big ? 1 : 0, id: a.id }); } if ((g.keep -= dt) <= 0) { g.keep = 1; this.hit(a, b, 0.01, V(), { rag: 2.2, w: i.id, proj: 1, grav: 1 }); }
    } else { q = g.p; q.lerp(to, 1 - Math.exp(-dt * (g.big ? 20 : 10))); g.m.position.copy(q); g.m.rotation.y += dt * 1.5; g.m.rotation.x += dt * 0.6; g.m.scale.setScalar(g.sz * 0.9 * (1 + Math.sin(this.now * 8) * 0.02)); const L = this.world.light(q.x, q.y, q.z); g.m.userData.u.uEnt.value.set(Math.max(0.15, L[0]), Math.max(L[1], 0.25)); if ((g.n -= dt) <= 0) { g.n = 0.1; this.tell({ t: 'fx', k: 'carry', p: arr(q), b: g.b, s: g.sz, c: g.big ? 1 : 0, id: a.id }); } }
    for (let k = 0; k < 3; k++) { const m = mz.clone().lerp(q, 0.35 + k * 0.15).add(V(rnd(0.12), rnd(0.12), rnd(0.12))); this.fx.line(mz, m, c); this.fx.line(m, q, c); } const w = Math.random() * 6.28; this.fx.glow(q.x + Math.cos(w) * size * 0.7, q.y + rnd(0.5), q.z + Math.sin(w) * size * 0.7, -Math.cos(w), 1, -Math.sin(w), c, 0.3, 0.35); this.fx.extra?.push({ x: q.x, y: q.y, z: q.z, c: c.map((x) => x * 3), r: 8 }); if (g.t <= 0) { if (g.a && !g.a.mob) this.ui.toast(`${g.a.name} broke free`); this.release(); }
  },
  gravThrow(a, i, big) {
    const g = this.grabbed; if (!g) return; big = big || g.big; const d = a.dir, s = stat(i), f = big ? 2 : 1, q = g.a ? g.a.center : g.p; this.freeGrab(); this.atkT = big ? 0.15 : 0.35; this.swing(a, 'recoil', 0.3, false); this.vmKick = 1; if (a === this.me) { this.fx.shake = Math.max(this.fx.shake, 0.3 * f); this.kick = 0.05 * f; } this.fxAll({ k: 'ring', p: arr(q), s: 1.6 * f, c: big ? LINE2 : LINE, a: 'rail' });
    if (g.a) { const v = d.clone().multiplyScalar(big ? 70 : 42); v.y += big ? 9 : 7; this.hit(a, g.a, s.dmg * f, v, { rag: 3, w: i.id, proj: 1, grav: 1, far: f, at: 0.6 }); } else this.fire(a, 'block', q.clone(), d.clone().multiplyScalar(big ? 115 : 62), { it: i, block: g.b, dmg: s.dmg * 1.5 * f, kb: 16 * f, big: g.sz, g: big ? 0.3 : 0.45, aoe: g.sz > 1 ? 3.6 : 0 });
  },
  /** What another player holds: a real block that glides along, or a beam to the one they caught. */
  carrySeen(m, p) {
    const all = (this.carried ??= new Map()), b = num(m.b, 0, NB - 1, 0) | 0; let c = all.get(m.id); if (!this.actors.has(m.id)) return; if (c && c.b !== b) { if (c.m) this.scene.remove(c.m); c = null; } if (!c) { all.set(m.id, (c = { b, q: p.clone() })); if (b) { const key = BLOCKS[b].key; c.m = itemMesh({ id: ITEMS[key] ? key : 'cobble', n: 1, r: 0, e: null }); c.m.frustumCulled = false; this.scene.add(c.m); } }
    c.p = p; c.v = m.v; c.big = m.c; c.s = num(m.s, 0.5, 3, 1); c.t = 0.3;
  },
  carryTick(dt) {
    for (const [id, c] of this.carried ?? []) {
      const a = this.actors.get(id), o = c.v !== undefined ? this.actors.get(c.v) : null; if (!a || a.dead || (c.t -= dt) <= 0) { if (c.m) { this.scene.remove(c.m); c.m.material.dispose(); } this.carried.delete(id); continue; }
      c.q.lerp(o ? o.center : c.p, o ? 1 : 1 - Math.exp(-dt * 14)); const q = c.q, l = c.big ? LINE2 : LINE, z = a.eye.addScaledVector(a.dir, 0.9); z.y -= 0.3;
      if (c.m) { c.m.position.copy(q); c.m.rotation.y += dt * 1.5; c.m.rotation.x += dt * 0.6; c.m.scale.setScalar(c.s * 0.9); const L = this.world.light(q.x, q.y, q.z); c.m.userData.u.uEnt.value.set(Math.max(0.15, L[0]), Math.max(L[1], 0.25)); }
      for (let k = 0; k < 2; k++) { const h = z.clone().lerp(q, 0.35 + k * 0.25).add(V(rnd(0.12), rnd(0.12), rnd(0.12))); this.fx.line(z, h, l); this.fx.line(h, q, l); } const w = Math.random() * 6.28, s = o ? o.size : c.s; this.fx.glow(q.x + Math.cos(w) * s * 0.7, q.y + rnd(0.5), q.z + Math.sin(w) * s * 0.7, 0, 1, 0, l, 0.3, 0.35);
    }
  },
  /** Forget what the gun holds. Returns what it was. */
  freeGrab() { const g = this.grabbed; this.grabbed = null; if (g?.m) this.scene.remove(g.m); return g; },
  gravStop(a) { if (!this.gfly) return; this.gfly = false; a.fly = false; a.noFall = Math.max(a.noFall ?? 0, 4); this.audio.play('flop', a.pos); },
  /** Holding yourself: changes what the keys mean. */
  gravFly(a, f, n) { const i = this.cur; if (!this.gfly) return; if (ITEMS[i?.id]?.grab !== 2 || a.dead || a.ch.rag || a.stun > 0) return this.gravStop(a); a.fly = true; a.noFall = 2; n.sprint = true; if (a.pitch < -0.95) n.jump = true; else if (f > 0.2 && !n.jump && !n.sneak) { if (a.pitch > 0.2) n.jump = true; else if (a.pitch < -0.3) n.sneak = true; } const p = a.pos; for (let k = 0; k < 2; k++) { const w = this.now * 9 + k * 3.14; this.fx.glow(p.x + Math.cos(w) * 0.6, p.y + 0.1, p.z + Math.sin(w) * 0.6, 0, -3, 0, LINE2, 0.28, 0.4); } },
};
