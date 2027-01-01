// Skinned character: geometry, procedural animation, emotes and ragdoll blending.
import * as THREE from '../lib/three.module.min.js';
import { FACES } from './mesher.js';
import { REG } from './skins.js';
import { PX, Ragdoll } from './ragdoll.js';
import { patch, entUniforms } from './render.js';
import { clamp, lerp, smooth } from './noise.js';

// part: [name, base region, overlay region, x0,y0,z0, w,h,d, first skin row]
const PARTS = [
  ['pelvis', 'body', 'jacket', -4, 0, -2, 8, 4, 4, 8], ['chest', 'body', 'jacket', -4, 0, -2, 8, 8, 4, 0], ['head', 'head', 'hat', -4, 0, -4, 8, 8, 8, 0],
  ['uArmR', 'armR', 'sleeveR', -2, -4, -2, 4, 6, 4, 0], ['lArmR', 'armR', 'sleeveR', -2, -6, -2, 4, 6, 4, 6], ['uArmL', 'armL', 'sleeveL', -2, -4, -2, 4, 6, 4, 0], ['lArmL', 'armL', 'sleeveL', -2, -6, -2, 4, 6, 4, 6],
  ['uLegR', 'legR', 'pantR', -2, -6, -2, 4, 6, 4, 0], ['lLegR', 'legR', 'pantR', -2, -6, -2, 4, 6, 4, 6], ['uLegL', 'legL', 'pantL', -2, -6, -2, 4, 6, 4, 0], ['lLegL', 'legL', 'pantL', -2, -6, -2, 4, 6, 4, 6],
];
const LOWER = new Set([4, 6, 8, 10]);

class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.si = []; this.c = []; this.g = []; this.ix = []; }
  box(part, x0, y0, z0, w, h, d, uv, col, glow = 0) {
    const faces = ['right', 'left', 'top', 'bottom', 'back', 'front'];
    FACES.forEach((f, fi) => {
      const b = this.p.length / 3; const r = uv ? uv(faces[fi]) : null;
      f.c.forEach((c, k) => {
        this.p.push((x0 + c[0] * w) * PX, (y0 + c[1] * h) * PX, (z0 + c[2] * d) * PX); this.n.push(...f.n); this.si.push(part, 0, 0, 0);
        if (r) { const a = fi === 2 || fi === 3 ? 1 - c[0] : k === 1 || k === 2 ? 1 : 0, e = fi === 2 || fi === 3 ? 1 - c[2] : 1 - c[1]; this.u.push((r[0] + lerp(0.02, 0.98, a) * r[2]) / 64, (r[1] + lerp(0.02, 0.98, e) * r[3]) / 64); } else this.u.push(0, 0);
        this.c.push(...(col ?? [1, 1, 1])); this.g.push(glow);
      });
      this.ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
  }
  build() {
    const g = new THREE.BufferGeometry(), a = (n, d, s, T = Float32Array) => g.setAttribute(n, new THREE.BufferAttribute(new T(d), s));
    a('position', this.p, 3); a('normal', this.n, 3); a('uv', this.u, 2); a('color', this.c, 3); a('aGlow', this.g, 1); a('skinIndex', this.si, 4, Uint16Array);
    a('skinWeight', this.si.map((_, i) => (i % 4 ? 0 : 1)), 4); g.setIndex(this.ix); return g;
  }
}
let bodyGeo = null;
function bodyGeometry() {
  if (bodyGeo) return bodyGeo;
  const G = new Geo();
  for (const over of [0, 1]) PARTS.forEach(([, base, ov, x, y, z, w, h, d, row], i) => {
    const [u, v, W, H, D] = REG[over ? ov : base], e = over ? (i === 2 ? 0.5 : 0.28) : LOWER.has(i) ? -0.06 : 0, ext = LOWER.has(i) ? 1.1 : 0;
    const uv = (f) => f === 'top' ? [u + D, v, W, D] : f === 'bottom' ? [u + D + W, v, W, D] : [f === 'right' ? u : f === 'front' ? u + D : f === 'left' ? u + D + W : u + 2 * D + W, v + D + row, f === 'right' || f === 'left' ? D : W, h];
    G.box(i, x - e, y - e, z - e, w + e * 2, h + ext + e * 2, d + e * 2, uv);
  });
  return (bodyGeo = G.build());
}
/** armour: [helmet, chest, legs, boots] each null or {color:[r,g,b], glow} */
function armourGeometry(ar) {
  const G = new Geo(), dk = (c, k) => c.map((v) => v * k);
  const [H, C, L, F] = ar;
  if (H) { const c = H.color, e = 0.75; G.box(2, -4 - e, 4.2, -4 - e, 8 + 2 * e, 4.6 + e - 0.6, 8 + 2 * e, 0, c); G.box(2, -4 - e, 1, 0, 8 + 2 * e, 3.4, 4 + e, 0, dk(c, 0.85)); G.box(2, -0.7, 2, -4 - e - 0.2, 1.4, 6.6, 0.6, 0, dk(c, 1.2)); G.box(2, -0.6, 8.2, -3.5, 1.2, 1.6, 8, 0, H.accent, H.glow); }
  if (C) { const c = C.color, e = 0.62; G.box(1, -4 - e, 0.4, -2 - e, 8 + 2 * e, 7.8, 4 + 2 * e, 0, c); G.box(1, -3, 3, -2 - e - 0.35, 6, 3.6, 0.5, 0, dk(c, 1.18)); G.box(1, -0.8, 3.8, -2 - e - 0.6, 1.6, 1.6, 0.5, 0, C.accent, C.glow); for (const [p, s] of [[3, 1], [5, -1]]) { G.box(p, -2.6 + s * 0.2, 0.2, -2.7, 5.2, 2.6, 5.4, 0, dk(c, 1.08)); G.box(p + 1, -2.45, -4.2, -2.45, 4.9, 3, 4.9, 0, dk(c, 0.9)); } }
  if (L) { const c = L.color; G.box(0, -4.5, -0.3, -2.5, 9, 2.6, 5, 0, dk(c, 0.8)); G.box(0, -1, 0.3, -2.9, 2, 1.6, 0.6, 0, L.accent, L.glow); for (const p of [7, 9]) G.box(p, -2.4, -5.2, -2.4, 4.8, 5, 4.8, 0, c); for (const p of [8, 10]) G.box(p, -1.7, -1.3, -2.9, 3.4, 2.4, 1, 0, dk(c, 1.15)); }
  if (F) { const c = F.color; for (const p of [8, 10]) { G.box(p, -2.5, -6.2, -3.2, 5, 1.8, 5.7, 0, dk(c, 0.85)); G.box(p, -2.5, -4.6, -2.5, 5, 2.2, 5, 0, c); G.box(p, -2.6, -3, -2.6, 5.2, 0.6, 5.2, 0, F.accent, F.glow); } }
  return G.ix.length ? G.build() : null;
}

// joint order in the pose arrays
const J = { hip: 0, chest: 1, head: 2, aR: 3, eR: 4, aL: 5, eL: 6, lR: 7, kR: 8, lL: 9, kL: 10 }, NJ = 11;
const REST = [[0, 12, 0, -1], [0, 4, 0, 0], [0, 8, 0, 1], [6, 6, 0, 1], [0, -4, 0, 3], [-6, 6, 0, 1], [0, -4, 0, 5], [2, 0, 0, 0], [0, -6, 0, 7], [-2, 0, 0, 0], [0, -6, 0, 9]];

const s = Math.sin, c = Math.cos, ab = Math.abs, PI = Math.PI;
/** Emotes: (t seconds, set(joint, x, y, z), body offsets) */
export const EMOTES = {
  Wave: { d: 2.6, f: (t, j) => { j('aR', 0.2, 0, 2.5 + s(t * 11) * 0.3); j('eR', 0.35, 0, 0.3 + s(t * 11 + 0.6) * 0.35); j('head', 0, 0, s(t * 4) * 0.08); } },
  Dance: { d: 99, f: (t, j, o) => { const b = t * 7.6; o.y = -ab(s(b)) * 1.3; j('hip', 0, s(b / 2) * 0.35, s(b) * 0.12); j('chest', -0.05, -s(b / 2) * 0.5, -s(b) * 0.16); j('head', s(b * 2) * 0.12, 0, s(b) * 0.1); j('aR', 1 + s(b) * 0.7, 0, 0.35 + ab(s(b / 2)) * 0.5); j('eR', 1.5 + s(b + 1) * 0.4, 0, 0); j('aL', 1 - s(b) * 0.7, 0, -0.35 - ab(c(b / 2)) * 0.5); j('eL', 1.5 - s(b + 1) * 0.4, 0, 0); j('lR', 0.3 + s(b) * 0.3, 0, 0.1); j('kR', -0.5 - s(b) * 0.3, 0, 0); j('lL', 0.3 - s(b) * 0.3, 0, -0.1); j('kL', -0.5 + s(b) * 0.3, 0, 0); } },
  Floss: { d: 99, f: (t, j, o) => { const b = t * 9, k = s(b), a = s(b * 0.5) > 0 ? 1 : -1; j('hip', 0, 0, -k * 0.25); j('chest', 0, 0, k * 0.3); o.x = k * 1.2; j('aR', a * 0.45 * ab(k), 0, k * 0.85); j('aL', -a * 0.45 * ab(k), 0, k * 0.85); j('lR', 0, 0, k * 0.22 + 0.06); j('lL', 0, 0, k * 0.22 - 0.06); } },
  Dab: { d: 2.2, f: (t, j) => { const k = smooth(0, 0.18, t) * smooth(2.2, 1.9, t); j('aR', 1.7 * k, 0.9 * k, 0.2 * k); j('eR', 1.9 * k, 0, 0); j('aL', 0.3 * k, 0, -2.25 * k); j('eL', 0, 0, 0); j('head', -0.5 * k, -0.65 * k, 0.25 * k); j('chest', -0.16 * k, -0.25 * k, 0.15 * k); } },
  Headspin: { d: 99, f: (t, j, o) => { o.flip = PI; o.y = 4 + s(t * 9) * 0.3; o.spin = t * 9; const k = 0.9 + s(t * 3) * 0.4; j('aR', 2.5, 0, 0.9); j('eR', 0.6, 0, 0); j('aL', 2.5, 0, -0.9); j('eL', 0.6, 0, 0); j('lR', 0.3, 0, k); j('kR', -0.9, 0, 0); j('lL', 0.3, 0, -k); j('kL', -0.9, 0, 0); } },
  Backflip: { d: 1.1, f: (t, j, o) => { const k = clamp((t - 0.18) / 0.72, 0, 1), air = s(k * PI); o.y = t < 0.18 ? -s((t / 0.18) * PI) * 4 : air * 22; o.flip = -k * 2 * PI * -1; const u = air; j('lR', 1.5 * u + 0.3, 0, 0); j('lL', 1.5 * u + 0.3, 0, 0); j('kR', -1.9 * u - 0.5, 0, 0); j('kL', -1.9 * u - 0.5, 0, 0); j('aR', t < 0.3 ? 2.8 : 1.2 * u, 0, 0.3); j('aL', t < 0.3 ? 2.8 : 1.2 * u, 0, -0.3); } },
  Sit: { d: 99, f: (t, j, o) => { o.y = -9.6; j('lR', 1.48, 0, 0.16); j('lL', 1.48, 0, -0.16); j('kR', -0.35, 0, 0); j('kL', -0.5, 0, 0); j('aR', -0.55, 0, 0.3); j('aL', -0.55, 0, -0.3); j('chest', 0.12 + s(t * 1.6) * 0.02, 0, 0); } },
  Cheer: { d: 3, f: (t, j, o) => { const b = ab(s(t * 7)); o.y = b * 5; j('aR', 2.9 + s(t * 14) * 0.15, 0, 0.3); j('aL', 2.9 - s(t * 14) * 0.15, 0, -0.3); j('eR', 0.3, 0, 0); j('eL', 0.3, 0, 0); j('kR', -b * 0.9, 0, 0); j('kL', -b * 0.9, 0, 0); j('lR', b * 0.4, 0, 0); j('lL', b * 0.4, 0, 0); j('head', 0.3, 0, 0); } },
  Salute: { d: 2.4, f: (t, j) => { const k = smooth(0, 0.2, t) * smooth(2.4, 2.1, t); j('aR', 1.35 * k, 0, 1.05 * k); j('eR', 2.1 * k, 0, 0); j('chest', 0.06 * k, 0, 0); } },
  Laugh: { d: 3.2, f: (t, j, o) => { const b = s(t * 22) * 0.06; j('chest', -0.45 + b, 0, 0); j('head', 0.35 + b * 3, 0, 0); j('aR', 0.75, 0, -0.35); j('eR', 1.35, 0, 0); j('aL', 0.75, 0, 0.35); j('eL', 1.35, 0, 0); j('lR', 0.3, 0, 0); j('lL', 0.3, 0, 0); j('kR', -0.5, 0, 0); j('kL', -0.5, 0, 0); o.y = -0.8 + b * 4; } },
  Robot: { d: 99, f: (t, j, o) => { const q = Math.floor(t * 2.5), k = smooth(0, 0.35, (t * 2.5) % 1), r = (n) => { const h = s(n * 127.1) * 43758.5; return h - Math.floor(h); }, m = (i, a) => lerp(r(q + i * 7), r(q + 1 + i * 7), k) * a; j('head', 0, m(1, 1.6) - 0.8, 0); j('aR', m(2, 1.8), 0, 0.1 + m(3, 0.9)); j('eR', 1.57 * Math.round(m(4, 1)), 0, 0); j('aL', m(5, 1.8), 0, -0.1 - m(6, 0.9)); j('eL', 1.57 * Math.round(m(7, 1)), 0, 0); j('chest', 0, m(8, 1) - 0.5, 0); } },
  'T-Pose': { d: 99, f: (t, j, o) => { j('aR', 0, 0, PI / 2); j('aL', 0, 0, -PI / 2); o.y = 1 + s(t * 2); } },
  Flop: { d: 0.1, ragdoll: true, f: () => {} },
};
export const EMOTE_NAMES = Object.keys(EMOTES);

const q1 = new THREE.Quaternion(), e1 = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1), v1 = new THREE.Vector3(), m1 = new THREE.Matrix4();

export class Character {
  constructor(scene, skinCanvas, name = '', opts = {}) {
    this.scene = scene; this.T = new Float32Array(NJ * 3); this.C = new Float32Array(NJ * 3); this.off = { x: 0, y: 0, flip: 0, spin: 0 }; this.cy = 0; this.cx = 0;
    this.scale = opts.scale ?? 1; this.S = new THREE.Vector3(1, 1, 1).multiplyScalar(this.scale);
    this.root = new THREE.Object3D(); this.root.scale.copy(this.S); this.mid = new THREE.Object3D(); this.root.add(this.mid); this.j = REST.map(() => new THREE.Object3D()); this.j.forEach((o, i) => { const [x, y, z, p] = REST[i]; o.position.set(x * PX, y * PX, z * PX); (p < 0 ? this.mid : this.j[p]).add(o); });
    this.bones = PARTS.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
    this.skel = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4()));
    this.u = entUniforms(); this.tex = new THREE.CanvasTexture(skinCanvas); Object.assign(this.tex, { flipY: false, magFilter: THREE.NearestFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, colorSpace: THREE.SRGBColorSpace });
    this.mat = patch(new THREE.MeshStandardMaterial({ map: this.tex, alphaTest: 0.5, roughness: 0.82, side: THREE.DoubleSide }), 'entity', this.u);
    this.mesh = this.skinned(bodyGeometry(), this.mat); this.armMesh = null; this.armKey = '';
    this.item = null; this.itemL = null; this.P = PARTS.map(() => new THREE.Vector3()); this.Q = PARTS.map(() => new THREE.Quaternion()); this.sP = PARTS.map(() => new THREE.Vector3()); this.sQ = PARTS.map(() => new THREE.Quaternion());
    this.rag = null; this.blend = 0; this.bodyYaw = 0; this.phase = 0; this.sp = { x: 0, z: 0, vx: 0, vz: 0, y: 0, vy: 0 }; this.swing = -1; this.swingKind = 'slash'; this.visible = true; this.emote = null; this.et = 0; this.tint = [0, 0, 0, 0]; this.time = Math.random() * 9;
    if (name && !opts.noTag) { this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(document.createElement('canvas')), depthWrite: false, transparent: true })); this.tag.layers.set(1); this.tag.renderOrder = 9; scene.add(this.tag); this.name = name; this.setTag(1); }
  }
  skinned(geo, mat) { const m = new THREE.SkinnedMesh(geo, mat); m.bindMode = 'detached'; m.bind(this.skel, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.scene.add(m); return m; }
  setSkin(cv) { this.tex.image = cv; this.tex.needsUpdate = true; }
  setTag(hp, shield = 0) {
    if (!this.tag) return; const k = `${Math.round(hp * 40)}|${this.name}`; if (k === this.tagKey) return; this.tagKey = k;
    const cv = this.tag.material.map.image; cv.width = 320; cv.height = 72; const g = cv.getContext('2d'); g.font = '700 34px "Barlow Semi Condensed",sans-serif'; g.textAlign = 'center'; g.lineWidth = 7; g.strokeStyle = 'rgba(12,14,20,.85)'; g.lineJoin = 'round'; g.strokeText(this.name, 160, 36, 300); g.fillStyle = '#fff'; g.fillText(this.name, 160, 36, 300);
    g.fillStyle = 'rgba(12,14,20,.8)'; g.fillRect(70, 50, 180, 14); g.fillStyle = hp > 0.5 ? '#63d868' : hp > 0.25 ? '#ffb52e' : '#ff4a4a'; g.fillRect(73, 53, 174 * clamp(hp, 0, 1), 8); this.tag.material.map.needsUpdate = true; this.tag.scale.set(1.5, 0.34, 1);
  }
  setArmour(ar) { // array of 4 {color, accent, glow}|null
    const k = JSON.stringify(ar); if (k === this.armKey) return; this.armKey = k;
    if (this.armMesh) { this.scene.remove(this.armMesh); this.armMesh.geometry.dispose(); this.armMesh = null; }
    const g = armourGeometry(ar); if (!g) return;
    this.armMat ??= patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.25 }), 'entity', { uEnt: this.u.uEnt, uTintC: this.u.uTintC, uGlowC: { value: new THREE.Vector3() } });
    this.armMesh = this.skinned(g, this.armMat);
  }
  setItem(mesh, left = null) { for (const k of ['item', 'itemL']) { if (this[k]) this.scene.remove(this[k]); } this.item = mesh; this.itemL = left; for (const m of [mesh, left]) if (m) { m.matrixAutoUpdate = false; m.castShadow = true; this.scene.add(m); } }
  doSwing(kind, dur = 0.32) { this.swing = 0; this.swingKind = kind; this.swingDur = dur; }
  flinch(x, z, k) { const a = -this.bodyYaw, lx = x * c(a) + z * s(a), lz = -x * s(a) + z * c(a); this.sp.vx += lz * k; this.sp.vz -= lx * k; }
  land(v) { this.sp.vy -= Math.min(v, 16) * 0.9; }
  playEmote(n) { this.emote = EMOTES[n] ? n : null; this.et = 0; }
  mats() { return this.bones.map((b) => b.matrixWorld); }
  startRagdoll(vel, imp, at) { if (!this.rag) this.rag = new Ragdoll(this.mats(), vel, imp, at, this.scale); this.emote = null; return this.rag; }
  endRagdoll() { if (!this.rag) return; this.P.forEach((p, i) => { this.sP[i].copy(p); this.sQ[i].copy(this.Q[i]); }); const z = v1.set(0, 0, -1).applyQuaternion(this.Q[0]); if (Math.hypot(z.x, z.z) > 0.3) this.bodyYaw = Math.atan2(-z.x, -z.z); this.rag = null; this.blend = 1; }

  /** a: {pos, vel, yaw, pitch, ground, sneak, swim, climb, draw, hold, mining, stun} */
  update(dt, a, world, lod = false) {
    this.time += dt; const t = this.time;
    if (this.rag) { this.rag.parts(this.P, this.Q); this.P.forEach((p, i) => this.bones[i].matrixWorld.compose(p, this.Q[i], this.S)); }
    else {
      this.animate(dt, a, t); this.root.position.copy(a.pos); this.root.updateMatrixWorld(true);
      if (this.blend > 0) this.blend = Math.max(0, this.blend - dt * 1.9);
      const w = this.blend * this.blend * (3 - 2 * this.blend);
      for (let i = 0; i < 11; i++) { const m = this.j[i].matrixWorld; m.decompose(this.P[i], this.Q[i], v1); if (w > 0) { this.P[i].lerp(this.sP[i], w); this.Q[i].slerp(this.sQ[i], w); this.bones[i].matrixWorld.compose(this.P[i], this.Q[i], this.S); } else this.bones[i].matrixWorld.copy(m); }
    }
    for (const [m, b] of [[this.item, 4], [this.itemL, 6]]) if (m) { m.matrix.multiplyMatrices(this.bones[b].matrixWorld, m.userData.grip ?? m1.identity()); m.matrixWorldNeedsUpdate = true; m.visible = this.visible; }
    this.mesh.visible = this.visible; if (this.armMesh) this.armMesh.visible = this.visible;
    const h = this.P[2], l = world.light(h.x, h.y, h.z), e = this.u.uEnt.value; e.x += (l[0] - e.x) * Math.min(1, dt * 8); e.y += (l[1] - e.y) * Math.min(1, dt * 8);
    const k = Math.min(1, dt * 9), tc = this.u.uTintC.value; tc.w += (this.tint[3] - tc.w) * k; if (this.tint[3] > 0) tc.set(this.tint[0], this.tint[1], this.tint[2], tc.w);
    if (this.tag) { this.tag.visible = this.visible && !a.sneak && !this.hideTag; this.tag.position.set(h.x, h.y + 0.85 * this.scale, h.z); }
  }
  flash(r, g, b, k = 0.75) { this.u.uTintC.value.set(r, g, b, k); }

  animate(dt, a, t) {
    const { T, C } = this, o = { x: 0, y: 0, flip: 0, spin: 0 }; T.fill(0);
    const j = (n, x, y, z) => { const i = J[n] * 3; T[i] = x; T[i + 1] = y; T[i + 2] = z; };
    const vx = a.vel.x, vz = a.vel.z, sp = Math.hypot(vx, vz), run = clamp(sp / 5.6, 0, 1.5);
    // body faces the movement direction, limited relative to the look direction
    const wrap = (v) => { v = (v + PI) % (2 * PI); return (v < 0 ? v + 2 * PI : v) - PI; };
    let back = 1, want = this.bodyYaw;
    if (sp > 0.6) { let d = wrap(Math.atan2(-vx, -vz) - a.yaw); if (ab(d) > 1.9) { d = wrap(d + PI); back = -1; } want = a.yaw + clamp(d, -0.95, 0.95); } else if (this.swing >= 0 || a.draw > 0 || a.hold === 'gun') want = a.yaw - (a.draw > 0 ? 0.45 : 0);
    let dy = wrap(want - this.bodyYaw); this.bodyYaw = wrap(this.bodyYaw + dy * Math.min(1, dt * 11)); dy = wrap(a.yaw - this.bodyYaw); if (ab(dy) > 1.05) { this.bodyYaw = wrap(a.yaw - Math.sign(dy) * 1.05); dy = Math.sign(dy) * 1.05; }
    this.phase += dt * (3.4 + sp * 1.62) * back * (sp > 0.3 ? 1 : 0); const p = this.phase, br = s(t * 1.9) * 0.025;
    j('head', clamp(a.pitch, -1.3, 1.3) * 0.75, dy * 0.8, 0); j('chest', clamp(a.pitch, -1, 1) * 0.14 + br * 0.4, dy * 0.2, 0);
    let fast = 14;
    if (a.swim) { const k = s(t * 5); j('hip', -1.15, 0, 0); o.y = -3; j('head', 0.95, dy * 0.5, 0); j('aR', 2.4 + k * 0.8, 0, 0.5 + c(t * 5) * 0.4); j('aL', 2.4 - k * 0.8, 0, -0.5 - c(t * 5) * 0.4); j('lR', s(t * 9) * 0.45, 0, 0.06); j('lL', -s(t * 9) * 0.45, 0, -0.06); j('kR', -0.3 - c(t * 9) * 0.25, 0, 0); j('kL', -0.3 + c(t * 9) * 0.25, 0, 0); }
    else if (a.jetting) { const k = s(t * 11) * 0.06; j('hip', -1.5 + clamp(a.pitch, -1.2, 1.45), 0, 0); o.y = -1; j('chest', 0.1, 0, 0); j('head', 1.15, 0, 0); j('aR', 2.95 + k, 0, 0.12); j('eR', 0.08, 0, 0); j('aL', -0.25, 0, -0.3 - k); j('eL', 0.2, 0, 0); j('lR', -0.12 + k, 0, 0.05); j('lL', 0.1 - k, 0, -0.05); j('kR', -0.25, 0, 0); j('kL', -0.5, 0, 0); }
    else if (a.climb) { const k = s(t * 7) * clamp(ab(a.vel.y) * 0.5, 0, 1); j('aR', 2.2 + k * 0.5, 0, 0.1); j('aL', 2.2 - k * 0.5, 0, -0.1); j('eR', 0.6, 0, 0); j('eL', 0.6, 0, 0); j('lR', 0.7 - k * 0.5, 0, 0.1); j('lL', 0.7 + k * 0.5, 0, -0.1); j('kR', -1 + k * 0.4, 0, 0); j('kL', -1 - k * 0.4, 0, 0); }
    else if (!a.ground && !a.fly) { const up = clamp(a.vel.y / 8, -1, 1), fl = up < -0.5 ? s(t * 17) * 0.25 * -up : 0; j('lR', 0.75 + up * 0.35, 0, 0.08); j('kR', -1.05 - up * 0.3, 0, 0); j('lL', -0.1 - up * 0.25, 0, -0.08); j('kL', -0.6, 0, 0); j('aR', 0.5 - up * 0.3 + fl, 0, 0.55 - up * 0.8 + fl); j('aL', 0.5 - up * 0.3 - fl, 0, -0.55 + up * 0.8 + fl); j('eR', 0.5, 0, 0); j('eL', 0.5, 0, 0); T[3] -= 0.1; }
    else {
      const k = s(p), q = c(p), A = 0.95 * Math.min(run, 1.1), lean = -0.16 * Math.min(run, 1.3) * back;
      j('lR', k * A + 0.06 * run, 0, 0.03); j('lL', -k * A + 0.06 * run, 0, -0.03); j('kR', -(0.1 + Math.max(0, -q) * 1.35) * Math.min(run, 1.15) - 0.03, 0, 0); j('kL', -(0.1 + Math.max(0, q) * 1.35) * Math.min(run, 1.15) - 0.03, 0, 0);
      j('aR', -k * A * 0.85 + br, 0, 0.07 + br); j('aL', k * A * 0.85 - br, 0, -0.07 - br); j('eR', 0.15 + run * (0.55 + k * -0.25), 0, 0); j('eL', 0.15 + run * (0.55 + k * 0.25), 0, 0);
      T[3] += lean; T[4] += k * 0.14 * run; T[5] += q * 0.035 * run; j('hip', lean * 0.3, -k * 0.12 * run, -q * 0.05 * run); o.y = (ab(q) - 0.6) * 1.15 * run - 0.25 * run; T[6] -= lean;
      if (a.fly) { j('lR', -0.15, 0, 0.05); j('lL', -0.3, 0, -0.05); j('kR', -0.4, 0, 0); j('kL', -0.25, 0, 0); o.y = s(t * 2) * 0.6; }
    }
    if (a.sneak && a.ground) { o.y -= 3.1; T[0] -= 0.25; T[3] -= 0.28; T[J.lR * 3] += 0.85; T[J.lL * 3] += 0.85; T[J.kR * 3] -= 1.05; T[J.kL * 3] -= 1.05; T[6] += 0.45; }
    // holding
    const aim = clamp(a.pitch, -1.35, 1.35) - T[3] - T[0];
    if (a.hold === 'item' && !a.swim) { T[J.aR * 3] = T[J.aR * 3] * 0.5 + 0.32; T[J.eR * 3] = Math.max(T[J.eR * 3], 0.55); }
    if (a.hold === 'gun') { j('aR', 1.38 + aim, 0, 0.0); j('eR', 0.12, 0, 0); j('aL', 1.25 + aim, 0.5, 0.12); j('eL', 0.3, 0, 0); fast = 22; }
    if (a.draw > 0) { j('aR', 1.5 + aim, 0.3, 0); j('eR', 0.05, 0, 0); j('aL', 1.45 + aim, 0.85, 0); j('eL', 0.5 + a.draw * 1.5, 0, 0); T[4] += 0.3; fast = 22; }
    if (a.stun) { j('head', -0.35, s(t * 3) * 0.4, s(t * 5) * 0.2); j('aR', 0.1, 0, 0.1); j('aL', 0.1, 0, -0.1); }
    if (this.emote) { const E = EMOTES[this.emote]; this.et += dt; if (this.et > E.d || sp > 1.5 || this.swing >= 0) this.emote = null; else { E.f(this.et, j, o); fast = 20; } }
    if (this.fl >= 0) { this.fl += dt / 0.46; if (this.fl >= 1 || a.ground || a.swim) this.fl = -1; else { const q = smooth(0, 1, this.fl), u = s(q * PI); o.flip = -q * 2 * PI; for (const n of ['lR', 'lL']) T[J[n] * 3] = lerp(T[J[n] * 3], 1.7, u); for (const n of ['kR', 'kL']) T[J[n] * 3] = lerp(T[J[n] * 3], -2, u); fast = 24; } } // somersault on a double jump
    const k = 1 - Math.exp(-dt * fast); for (let i = 0; i < C.length; i++) C[i] += wrapA(T[i] - C[i]) * k;
    this.cy += (o.y - this.cy) * (1 - Math.exp(-dt * 20)); this.cx += (o.x - this.cx) * k;
    // spring layer: hit reactions and landing squash
    const S = this.sp; for (const [q, v, K] of [['x', 'vx', 170], ['z', 'vz', 170], ['y', 'vy', 210]]) { S[v] += (-K * S[q] - 13 * S[v]) * dt; S[q] = clamp(S[q] + S[v] * dt, -1.1, 1.1); }
    const R = (i, x, y, z) => this.j[i].quaternion.setFromEuler(e1.set(x, y, z, 'YXZ'));
    for (let i = 0; i < NJ; i++) R(i, C[i * 3], C[i * 3 + 1], C[i * 3 + 2]);
    this.addR(1, S.x * 0.8, 0, S.z * 0.8); this.addR(2, S.x * 0.9, 0, S.z * 0.9); this.addR(3, -S.x * 0.7, 0, S.z); this.addR(5, -S.x * 0.7, 0, S.z);
    const sq = clamp(-S.y, 0, 0.6); if (sq > 0.01 && !this.emote) { this.addR(7, sq * 1.5, 0, 0); this.addR(9, sq * 1.5, 0, 0); this.addR(8, -sq * 2.7, 0, 0); this.addR(10, -sq * 2.7, 0, 0); this.addR(1, -sq * 0.7, 0, 0); }
    if (this.swing >= 0) { this.swing += dt / this.swingDur; if (this.swing >= 1) this.swing = -1; else this.applySwing(this.swing, aim); }
    this.mid.position.set(this.cx * PX, 0, 0); this.mid.rotation.set(0, o.spin || 0, 0);
    const H = this.j[0]; H.position.set(0, (12 + this.cy - sq * 9) * PX, 0);
    if (o.flip) { this.mid.position.y = (o.y + 14) * PX; H.position.y = -2 * PX; this.mid.rotation.set(o.flip, o.spin || 0, 0, 'YXZ'); }
    this.root.rotation.y = this.bodyYaw;
  }
  addR(i, x, y, z) { this.j[i].quaternion.multiply(q1.setFromEuler(e1.set(x, y, z, 'XYZ'))); }
  applySwing(w, aim) {
    const k = this.swingKind, R = (i, x, y, z) => this.j[i].quaternion.slerp(q1.setFromEuler(e1.set(x, y, z, 'YXZ')), smooth(0, 0.16, w) * smooth(1, 0.72, w)), e = smooth(0.16, 0.55, w);
    if (k === 'slash') { R(1, -0.1, lerp(-0.6, 0.7, e), 0); R(3, lerp(2.3, 0.5, e) + aim * 0.5, lerp(-0.7, 0.9, e), lerp(0.7, -0.3, e)); R(4, lerp(0.9, 0.1, e), 0, 0); R(5, -0.3, 0, -0.5); }
    else if (k === 'slash2') { R(1, -0.1, lerp(0.7, -0.6, e), 0); R(3, lerp(1.0, 1.7, e) + aim * 0.5, lerp(1.2, -0.9, e), lerp(-0.4, 0.5, e)); R(4, lerp(0.8, 0.1, e), 0, 0); }
    else if (k === 'smash') { R(1, lerp(0.35, -0.65, e), 0, 0); R(3, lerp(3, 0.45, e) + aim * 0.3, -0.25, 0); R(5, lerp(3, 0.45, e) + aim * 0.3, 0.25, 0); R(4, lerp(0.8, 0.05, e), 0, 0); R(6, lerp(0.8, 0.05, e), 0, 0); }
    else if (k === 'stab') { R(1, 0, lerp(-0.6, 0.5, e), 0); R(3, lerp(0.4, 1.55, e) + aim, 0, 0); R(4, lerp(2, 0, e), 0, 0); }
    else if (k === 'left') { R(1, -0.1, lerp(0.6, -0.7, e), 0); R(5, lerp(2.2, 0.5, e) + aim * 0.5, lerp(0.7, -0.9, e), lerp(-0.7, 0.3, e)); R(6, lerp(0.9, 0.1, e), 0, 0); }
    else if (k === 'sweep') { R(1, -0.2, lerp(-1.15, 1.2, e), 0.1); R(3, 1.3 + aim * 0.5, lerp(-1.1, 1.1, e), lerp(0.9, -0.5, e)); R(4, lerp(0.7, 0, e), 0, 0); R(5, 0.5, 0, lerp(-0.4, -1.1, e)); this.addR(7, 0.35 * e, 0, 0); this.addR(9, -0.35 * e, 0, 0); }
    else if (k === 'thrust') { R(1, lerp(0.1, -0.4, e), lerp(-0.8, 0.6, e), 0); R(3, lerp(0.2, 1.6, e) + aim, 0, 0); R(4, lerp(2.2, 0, e), 0, 0); R(5, -0.7, 0, -0.5); this.addR(7, -0.4 * e, 0, 0); this.addR(9, 0.7 * e, 0, 0); this.addR(10, -0.5 * e, 0, 0); }
    else if (k === 'over') { R(1, lerp(0.4, -0.6, e), lerp(-0.2, 0.2, e), 0); R(3, lerp(3.2, 0.3, e) + aim * 0.4, 0, 0.1); R(4, lerp(1, 0, e), 0, 0); R(5, lerp(1.4, -0.4, e), 0, -0.3); }
    else if (k === 'rise') { R(1, lerp(-0.5, 0.25, e), lerp(-0.5, 0.4, e), 0); R(3, lerp(-0.5, 2.8, e), 0, lerp(0.5, -0.1, e)); R(4, lerp(0.6, 0, e), 0, 0); R(5, 0.3, 0, -0.4); }
    else if (k === 'jab') { R(1, 0, lerp(0.35, -0.5, e), 0); R(5, lerp(0.9, 1.55, e) + aim * 0.8, 0, 0); R(6, lerp(1.8, 0.05, e), 0, 0); }
    else if (k === 'spin') { R(3, 1.4, 0, 1.2); R(5, 1.4, 0, -1.2); this.bodyYaw += 0.42; }
    else if (k === 'cast') { R(3, lerp(2.6, 1.5, e) + aim, 0, 0); R(4, lerp(0.9, 0, e), 0, 0); R(5, 0.9, 0, -0.5); }
    else if (k === 'recoil') { this.addR(3, (1 - w) * 0.5, 0, 0); this.addR(1, (1 - w) * 0.12, 0, 0); }
    else { const b = s(w * PI); R(1, 0, -0.25 * b, 0); R(3, lerp(2.1, 0.7, e) + aim * 0.8, 0, 0.1); R(4, 0.5, 0, 0); } // mine / punch
  }
  dispose() { for (const m of [this.mesh, this.armMesh, this.item, this.itemL, this.tag]) if (m) this.scene.remove(m); this.armMesh?.geometry.dispose(); this.tex.dispose(); this.mat.dispose(); this.armMat?.dispose(); this.tag?.material.map.dispose(); this.skel.dispose(); }
}
const wrapA = (v) => (v > PI ? v - 2 * PI : v < -PI ? v + 2 * PI : v);

/** One straight arm for the first-person view, origin at the hand. */
export function armGeometry() {
  const G = new Geo(), [u, v, W, H, D] = REG.armR;
  G.box(0, -2, -1, -2, 4, 12, 4, (f) => f === 'top' ? [u + D, v, W, D] : f === 'bottom' ? [u + D + W, v, W, D] : [f === 'right' ? u : f === 'front' ? u + D : f === 'left' ? u + D + W : u + 2 * D + W, v + D, f === 'right' || f === 'left' ? D : W, H]);
  const g = G.build(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.deleteAttribute('color'); return g;
}
