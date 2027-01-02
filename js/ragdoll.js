// Verlet ragdoll: 14 points, stick constraints, joint limits, voxel collision.
import * as THREE from '../lib/three.module.min.js';
import { B } from './blocks.js';
export const PX = 1.8 / 32;
const [HEAD, NECK, SHR, SHL, ELR, ELL, HAR, HAL, HIR, HIL, KNR, KNL, FTR, FTL] = Array.from({ length: 14 }, (_, i) => i);
const N = 14, RAD = [0.2, 0.15, 0.13, 0.13, 0.1, 0.1, 0.1, 0.1, 0.14, 0.14, 0.11, 0.11, 0.1, 0.1], MASS = [1.1, 1, 1, 1, 0.55, 0.55, 0.4, 0.4, 1.3, 1.3, 0.8, 0.8, 0.5, 0.5];
const S = (a, b, l, k = 1) => [a, b, l * PX, k], D = Math.hypot;
const STICKS = [
  S(SHR, SHL, 12), S(HIR, HIL, 4), S(SHR, HIR, D(4, 10)), S(SHL, HIL, D(4, 10)), S(SHR, HIL, D(8, 10)), S(SHL, HIR, D(8, 10)), S(NECK, SHR, D(6, 2)), S(NECK, SHL, D(6, 2)), S(NECK, HIR, D(2, 12)), S(NECK, HIL, D(2, 12)),
  S(NECK, HEAD, 8), S(SHR, ELR, 6), S(ELR, HAR, 6), S(SHL, ELL, 6), S(ELL, HAL, 6), S(HIR, KNR, 6), S(KNR, FTR, 6), S(HIL, KNL, 6), S(KNL, FTL, 6),
];
// keep these pairs at least this far apart (stops heads folding into chests, limbs collapsing)
const MIN = [S(HEAD, SHR, 8.2), S(HEAD, SHL, 8.2), S(HEAD, HIR, 17), S(HEAD, HIL, 17), S(HIR, FTR, 4.5), S(HIL, FTL, 4.5), S(SHR, HAR, 4), S(SHL, HAL, 4), S(KNR, KNL, 3.4), S(FTR, FTL, 3.4), S(ELR, HIR, 4), S(ELL, HIL, 4), S(KNR, SHR, 7), S(KNL, SHL, 7), S(HAR, HAL, 3)];
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), TZ = new THREE.Vector3(), TY = new THREE.Vector3(), M = new THREE.Matrix4();

export class Ragdoll {
  /** mats: world matrices of the 11 body parts; vel: body velocity; imp: extra impulse; at: 0..1 hit height */
  constructor(mats, vel, imp = null, at = 0.7, k = 1) {
    this.k = k;
    this.p = new Float32Array(N * 3); this.q = new Float32Array(N * 3); this.s = new Float32Array(N * 3); this.age = 0; this.still = 0; this.sleep = false; this.acc = 0; this.stiff = 0;
    const pt = (i, m, x, y, z) => { v1.set(x * PX, y * PX, z * PX).applyMatrix4(mats[m]); this.p.set([v1.x, v1.y, v1.z], i * 3); };
    pt(HEAD, 2, 0, 8, 0); pt(NECK, 2, 0, 0, 0); pt(SHR, 3, 0, 0, 0); pt(SHL, 5, 0, 0, 0); pt(ELR, 4, 0, 0, 0); pt(ELL, 6, 0, 0, 0); pt(HAR, 4, 0, -6, 0); pt(HAL, 6, 0, -6, 0);
    pt(HIR, 7, 0, 0, 0); pt(HIL, 9, 0, 0, 0); pt(KNR, 8, 0, 0, 0); pt(KNL, 10, 0, 0, 0); pt(FTR, 8, 0, -6, 0); pt(FTL, 10, 0, -6, 0);
    this.s.set(this.p); this.q.set(this.p);
    const y0 = Math.min(this.p[FTR * 3 + 1], this.p[FTL * 3 + 1]);
    for (let i = 0; i < N; i++) {
      const h = (this.p[i * 3 + 1] - y0) / (1.8 * k), w = imp ? 0.35 + 1.1 * Math.max(0, 1 - Math.abs(h - at) * 1.6) : 0, j = () => (Math.random() - 0.5) * 1.6;
      this.add(i, vel.x + (imp ? imp.x * w : 0) + j(), vel.y + (imp ? imp.y * (0.6 + w * 0.4) : 0) + j(), vel.z + (imp ? imp.z * w : 0) + j());
    }
  }
  static H = 1 / 120;
  add(i, x, y, z) { const h = Ragdoll.H; this.q[i * 3] -= x * h; this.q[i * 3 + 1] -= y * h; this.q[i * 3 + 2] -= z * h; }
  /** Push from a point (explosions, weapon hits). */
  blast(x, y, z, r, f) { this.sleep = false; this.still = 0; for (let i = 0; i < N; i++) { const a = this.p[i * 3] - x, b = this.p[i * 3 + 1] - y + 0.4, c = this.p[i * 3 + 2] - z, d = Math.hypot(a, b, c); if (d < r) { const k = (f * (1 - d / r)) / Math.max(d, 0.2); this.add(i, a * k, b * k + f * 0.15 * (1 - d / r), c * k); } } }
  push(x, y, z) { this.sleep = false; this.still = 0; for (let i = 0; i < N; i++) { const k = 0.7 + Math.random() * 0.6; this.add(i, x * k, y * k, z * k); } }
  get hips() { const p = this.p, a = HIR * 3, b = HIL * 3; return v3.set((p[a] + p[b]) / 2, (p[a + 1] + p[b + 1]) / 2, (p[a + 2] + p[b + 2]) / 2); }
  velocity(out) { const p = this.p, q = this.q; let x = 0, y = 0, z = 0; for (const i of [HIR, HIL, NECK]) { x += p[i * 3] - q[i * 3]; y += p[i * 3 + 1] - q[i * 3 + 1]; z += p[i * 3 + 2] - q[i * 3 + 2]; } return out.set(x, y, z).multiplyScalar(1 / (3 * Ragdoll.H)); }
  /** Nudge towards a network position. */
  pull(t, k) { const h = this.hips, x = (t.x - h.x), y = (t.y - h.y), z = (t.z - h.z), d = Math.hypot(x, y, z); if (d < 0.25) return; const m = d > 6 ? 1 : k; for (let i = 0; i < N; i++) { const j = i * 3; for (const a of d > 6 ? [this.p, this.q, this.s] : [this.p, this.q]) { a[j] += x * m; a[j + 1] += y * m; a[j + 2] += z * m; } } }

  update(dt, world, o = {}) {
    this.age += dt; if (this.sleep) return;
    this.acc = Math.min(this.acc + dt, 0.05);
    while (this.acc >= Ragdoll.H) { this.acc -= Ragdoll.H; this.step(world, o); }
  }
  step(w, o) {
    const { p, q, s, k: K } = this, h = Ragdoll.H, g = (o.gravity ?? 25) * h * h; let move = 0;
    const hp = this.hips, hid = w.get(Math.floor(hp.x), Math.floor(hp.y), Math.floor(hp.z)), wet = hid === B.water || hid === B.lava;
    for (let i = 0; i < N; i++) {
      const j = i * 3, dm = wet ? 0.965 : 0.9985; let vx = (p[j] - q[j]) * dm, vy = (p[j + 1] - q[j + 1]) * dm, vz = (p[j + 2] - q[j + 2]) * dm;
      const sp = Math.hypot(vx, vy, vz), mx = o.max || 0.55; if (sp > mx) { const k = mx / sp; vx *= k; vy *= k; vz *= k; }
      move += sp; q[j] = p[j]; q[j + 1] = p[j + 1]; q[j + 2] = p[j + 2];
      p[j] += vx; p[j + 1] += vy - (wet ? -g * 0.12 * (i === NECK || i === HEAD ? 3 : 1) : g); p[j + 2] += vz;
    }
    if (o.flail) { const t = this.age * 13; for (const [i, k] of [[HAR, 0], [HAL, 3.1], [FTR, 1.5], [FTL, 4.6]]) { p[i * 3] += Math.sin(t + k) * 0.0035; p[i * 3 + 1] += Math.cos(t + k) * 0.0045; p[i * 3 + 2] += Math.sin(t * 0.8 + k * 2) * 0.0035; } }
    const it = this.stiff ? 10 : 6;
    for (let n = 0; n < it; n++) {
      for (const [a, b, l] of STICKS) this.stick(a * 3, b * 3, l * K, MASS[a], MASS[b], false);
      if (this.pose) for (const [a, b, l] of this.pose) this.stick(a * 3, b * 3, l * K, 1, 1, false);
      for (const [a, b, l] of MIN) this.stick(a * 3, b * 3, l * K, MASS[a], MASS[b], true);
      if (n % 2 === 0) this.limits();
    }
    this.contact = false;
    for (let i = 0; i < N; i++) {
      const j = i * 3, r = RAD[i] * K; let hitv = 0;
      if (w.pointSolid(s[j], s[j + 1], s[j + 2])) { s[j + 1] += 0.06; q[j + 1] = p[j + 1] = s[j + 1]; continue; }
      const dx = p[j] - s[j], dy = p[j + 1] - s[j + 1], dz = p[j + 2] - s[j + 2];
      if (dy !== 0 && w.pointSolid(s[j], p[j + 1] + Math.sign(dy) * r, s[j + 2])) {
        const v = p[j + 1] - q[j + 1]; hitv = Math.abs(v); p[j + 1] = s[j + 1]; q[j + 1] = p[j + 1] + v * 0.22;
        q[j] += (p[j] - q[j]) * 0.16; q[j + 2] += (p[j + 2] - q[j + 2]) * 0.16; if (dy < 0) this.contact = true;
      }
      if (dx !== 0 && w.pointSolid(p[j] + Math.sign(dx) * r, p[j + 1], s[j + 2])) { const v = p[j] - q[j]; hitv = Math.max(hitv, Math.abs(v)); p[j] = s[j]; q[j] = p[j] + v * 0.25; }
      if (dz !== 0 && w.pointSolid(p[j], p[j + 1], p[j + 2] + Math.sign(dz) * r)) { const v = p[j + 2] - q[j + 2]; hitv = Math.max(hitv, Math.abs(v)); p[j + 2] = s[j + 2]; q[j + 2] = p[j + 2] + v * 0.25; }
      if (w.pointSolid(p[j], p[j + 1], p[j + 2])) { p[j] = s[j]; p[j + 1] = s[j + 1]; p[j + 2] = s[j + 2]; }
      s[j] = p[j]; s[j + 1] = p[j + 1]; s[j + 2] = p[j + 2];
      if (hitv / h > 7 && o.thud) o.thud(p[j], p[j + 1], p[j + 2], hitv / h);
    }
    if (move / N / h < 0.35 && this.contact) { this.still += h; if (o.corpse && this.still > 1.2) this.sleep = true; } else this.still = 0;
  }
  stick(a, b, l, ma, mb, min) {
    const p = this.p, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.hypot(x, y, z) || 1e-5; if (min && d >= l) return;
    const k = (d - l) / d / (ma + mb), ka = k * mb, kb = k * ma;
    p[a] += x * ka; p[a + 1] += y * ka; p[a + 2] += z * ka; p[b] -= x * kb; p[b + 1] -= y * kb; p[b + 2] -= z * kb;
  }
  frame() { // torso axes
    const g = (i, v) => v.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]);
    g(HIR, v1); g(HIL, v2); v1.add(v2).multiplyScalar(0.5); g(NECK, TY).sub(v1).normalize(); g(SHR, X).sub(g(SHL, v2)).normalize(); TZ.crossVectors(X, TY).normalize();
  }
  limits() { // knees bend forwards, elbows backwards
    this.frame(); const p = this.p;
    for (const [a, m, b, s] of [[HIR, KNR, FTR, -1], [HIL, KNL, FTL, -1], [SHR, ELR, HAR, 1], [SHL, ELL, HAL, 1]]) {
      const i = a * 3, j = m * 3, k = b * 3, d = ((p[j] - (p[i] + p[k]) / 2) * TZ.x + (p[j + 1] - (p[i + 1] + p[k + 1]) / 2) * TZ.y + (p[j + 2] - (p[i + 2] + p[k + 2]) / 2) * TZ.z) * s;
      if (d >= 0) continue; const c = -d * s * 0.3; for (const [q, e] of [[j, c], [i, -c / 2], [k, -c / 2]]) { p[q] += TZ.x * e; p[q + 1] += TZ.y * e; p[q + 2] += TZ.z * e; }
    }
  }
  /** Write part positions/orientations. */
  parts(P, Q) {
    const g = (i, v) => v.set(this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]); this.frame(); const tz = Z.copy(TZ).clone(), ty = TY.clone();
    const basis = (q, x) => { x.addScaledVector(Y, -x.dot(Y)).normalize(); Z.crossVectors(x, Y); q.setFromRotationMatrix(M.makeBasis(x, Y, Z)); };
    const hip = g(HIR, v1).clone().add(g(HIL, v2)).multiplyScalar(0.5), nk = g(NECK, v3).clone();
    P[0].copy(hip); Y.copy(ty); basis(Q[0], g(HIR, X).sub(g(HIL, v2)).normalize());
    P[1].copy(hip).lerp(nk, 1 / 3); Y.copy(ty); basis(Q[1], g(SHR, X).sub(g(SHL, v2)));
    P[2].copy(nk); g(HEAD, Y).sub(nk).normalize(); basis(Q[2], g(SHR, X).sub(g(SHL, v2)));
    const limb = (i, a, b) => { g(a, P[i]); Y.copy(P[i]).sub(g(b, v2)).normalize(); const d = Math.abs(Y.dot(tz)); Z.copy(tz); if (d > 0.9) Z.lerp(ty, (d - 0.9) * 10 * Math.sign(-Y.dot(tz)) || 0).normalize(); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z); Q[i].setFromRotationMatrix(M.makeBasis(X, Y, Z)); };
    limb(3, SHR, ELR); limb(4, ELR, HAR); limb(5, SHL, ELL); limb(6, ELL, HAL); limb(7, HIR, KNR); limb(8, KNR, FTR); limb(9, HIL, KNL); limb(10, KNL, FTL);
  }
}
