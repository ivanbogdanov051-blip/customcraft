// Particles, debris, lights, beams, slashes, X-ray and floating numbers.
import * as THREE from '../lib/three.module.min.js';
import { U, NPL, patch, entUniforms } from './render.js';
import { BLOCKS, ISORE, WH, B } from './blocks.js';
import { clamp } from './noise.js';

const NC = 420, NP = 1500, V = () => new THREE.Vector3(), R = (a = 1) => (Math.random() - 0.5) * 2 * a;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(), S = V(), COL = new THREE.Color();

export class FX {
  constructor(scene, cam, tex, layer) {
    this.scene = scene; this.cam = cam; this.tex = tex; this.layer = layer; this.world = null; this.shake = 0; this.nums = []; this.avg = new Map(); this.scale = 1;
    this.cubes = Array.from({ length: NC }, () => ({ life: 0 })); this.ci = 0;
    this.cm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), patch(new THREE.MeshStandardMaterial({ roughness: 0.85 }), 'entity', entUniforms()), NC); this.cm.frustumCulled = false; this.cm.castShadow = true;
    for (let i = 0; i < NC; i++) { this.cm.setMatrixAt(i, M.makeScale(0, 0, 0)); this.cm.setColorAt(i, COL.setRGB(1, 1, 1)); } scene.add(this.cm);
    const g = new THREE.BufferGeometry(); this.pp = new Float32Array(NP * 3); this.pc = new Float32Array(NP * 4); this.pts = Array.from({ length: NP }, () => ({ life: 0 })); this.pi = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aC', new THREE.BufferAttribute(this.pc, 4).setUsage(THREE.DynamicDrawUsage));
    this.pm = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { h: { value: 700 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 aC; varying vec3 c; uniform float h; void main(){ c=aC.rgb; vec4 v=viewMatrix*vec4(position,1.); gl_Position=aC.w>0.?projectionMatrix*v:vec4(9.,9.,9.,1.); gl_PointSize=min(aC.w*h/max(-v.z,.2),160.); }', fragmentShader: 'varying vec3 c; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=max(1.-d,0.); gl_FragColor=vec4(c*(a*a*1.5+step(d,.35)*.8),1.); }' }));
    this.pm.frustumCulled = false; this.pm.layers.set(1); this.pm.renderOrder = 5; scene.add(this.pm);
    this.lights = []; this.held = null;
    const sm = (o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: V() }, k: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', ...o });
    const arc = new THREE.RingGeometry(0.55, 1, 28, 1, 0, 2.5); // slash ribbon
    { const p = arc.attributes.position, u = arc.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, Math.atan2(p.getY(i), p.getX(i)) / 2.5, (Math.hypot(p.getX(i), p.getY(i)) - 0.55) / 0.45); }
    this.arcs = Array.from({ length: 10 }, () => this.fxMesh(arc, sm({ fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float k; void main(){ float h=smoothstep(k*1.5-.5,k*1.5,u.x)*smoothstep(k*1.5+.25,k*1.5,u.x); gl_FragColor=vec4(c*h*pow(u.y,1.6)*2.2,1.); }' })));
    const ring = new THREE.RingGeometry(0.6, 1, 48); { const p = ring.attributes.position, u = ring.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, 0, (Math.hypot(p.getX(i), p.getY(i)) - 0.6) / 0.4); ring.rotateX(-Math.PI / 2); }
    this.rings = Array.from({ length: 10 }, () => this.fxMesh(ring, sm({ fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float k; void main(){ gl_FragColor=vec4(c*pow(u.y,2.)*(1.-k)*1.6,1.); }' })));
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true); cyl.translate(0, 0.5, 0); this.beamGeo = cyl;
    this.beamMat = (c, a = 1) => { const m = sm({ fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float k; void main(){ gl_FragColor=vec4(c*pow(1.-u.y,1.5)*k,1.); }' }); m.uniforms.c.value.set(...c); m.uniforms.k.value = a; return m; };
    const ln = new THREE.BufferGeometry(); this.lp = new Float32Array(600 * 3); this.lc = new Float32Array(600 * 3); ln.setAttribute('position', new THREE.BufferAttribute(this.lp, 3)); ln.setAttribute('color', new THREE.BufferAttribute(this.lc, 3)); this.lines = new THREE.LineSegments(ln, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); this.lines.frustumCulled = false; this.lines.layers.set(1); scene.add(this.lines); this.segs = [];
    // X-ray ore markers
    this.xm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.01, 1.01, 1.01), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, a: { value: 1 } }, vertexShader: 'varying vec3 p,c; varying float d; void main(){ p=position; c=instanceColor; vec4 v=viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); d=-v.z; gl_Position=projectionMatrix*v; }', fragmentShader: 'varying vec3 p,c; varying float d; uniform float uTime,a; void main(){ vec3 q=abs(p)*1.98; float mx=max(q.x,max(q.y,q.z)), mn=min(q.x,min(q.y,q.z)), md=q.x+q.y+q.z-mx-mn; float e=smoothstep(.8,.96,md); gl_FragColor=vec4(c*(e*1.1+.1+.1*sin(uTime*4.-d*.6))*a*smoothstep(34.,6.,d),1.); }' }), 700); this.xm.setColorAt(0, COL); this.xm.frustumCulled = false; this.xm.layers.set(1); this.xm.renderOrder = 8; this.xm.count = 0; scene.add(this.xm); this.xt = 0;
  }
  fxMesh(g, m) { const o = new THREE.Mesh(g, m); o.visible = false; o.frustumCulled = false; o.layers.set(1); o.renderOrder = 6; o.userData.life = 0; this.scene.add(o); return o; }

  /** Average colour of a block, for debris. */
  color(id) { let c = this.avg.get(id); if (!c) { const b = BLOCKS[id], s = this.tex.size, o = b.tex[4] * s * s * 4, p = this.tex.pixels, l = []; for (let i = 0; i < 24; i++) { const k = o + ((Math.random() * s * s) | 0) * 4; if (p[k + 3] > 100 || b.pass === 'solid') l.push([(p[k] / 255) ** 2.2, (p[k + 1] / 255) ** 2.2, (p[k + 2] / 255) ** 2.2]); } if (!l.length) l.push([0.5, 0.5, 0.5]); if (b.tint && b.tint !== 'grass') l.forEach((q) => { q[0] *= 0.25; q[1] *= 0.5; q[2] *= 0.15; }); this.avg.set(id, (c = l)); } return c[(Math.random() * c.length) | 0]; }
  cube(x, y, z, vx, vy, vz, c, size = 0.1, life = 1.4) { const q = this.cubes[this.ci = (this.ci + 1) % NC], l = this.world?.light(x, y, z) ?? [1, 0], k = Math.max(0.12, l[0], l[1]); Object.assign(q, { x, y, z, vx, vy, vz, c: [c[0] * k, c[1] * k, c[2] * k], s: size, life, max: life, r: Math.random() * 6, w: R(9) }); }
  glow(x, y, z, vx, vy, vz, c, size = 0.15, life = 0.8, g = 0, drag = 1) { const q = this.pts[this.pi = (this.pi + 1) % NP]; Object.assign(q, { x, y, z, vx, vy, vz, c, s: size, life, max: life, g, drag }); }
  blockBreak(x, y, z, id, n = 14) { n = Math.ceil(n * this.scale); for (let i = 0; i < n; i++) this.cube(x + Math.random(), y + Math.random(), z + Math.random(), R(2.4), Math.random() * 3.6, R(2.4), this.color(id), 0.05 + Math.random() * 0.1, 0.8 + Math.random()); if (BLOCKS[id].light > 4) this.sparks(x + 0.5, y + 0.5, z + 0.5, this.color(id), 8); }
  chip(h, id) { for (let i = 0; i < 2; i++) this.cube(h.px + h.nx * 0.05, h.py + h.ny * 0.05, h.pz + h.nz * 0.05, h.nx * 2 + R(1.2), h.ny * 2 + Math.random() * 2, h.nz * 2 + R(1.2), this.color(id), 0.04 + Math.random() * 0.05, 0.6); }
  sparks(x, y, z, c, n = 12, sp = 4, size = 0.1) { n = Math.ceil(n * this.scale); for (let i = 0; i < n; i++) this.glow(x, y, z, R(sp), R(sp) + 1, R(sp), c, size * (0.5 + Math.random()), 0.3 + Math.random() * 0.5, -7, 0.97); }
  hit(x, y, z, kx, kz, crit, c) { for (let i = 0; i < (crit ? 16 : 9); i++) this.cube(x, y, z, kx * 0.35 + R(2.4), 1 + Math.random() * 3, kz * 0.35 + R(2.4), c ?? [0.55, 0.03, 0.04], 0.04 + Math.random() * 0.06, 1); this.sparks(x, y, z, crit ? [1, 0.85, 0.3] : [1, 0.75, 0.6], crit ? 18 : 6, crit ? 6 : 3); }
  light(x, y, z, c, r, life) { this.lights.push({ x, y, z, c, r, life, max: life }); }
  ring(x, y, z, r, c, life = 0.5) { const m = this.rings.find((q) => !q.visible) ?? this.rings[0]; m.visible = true; m.position.set(x, y, z); Object.assign(m.userData, { life, max: life, r }); m.material.uniforms.c.value.set(...c); }
  slash(pos, yaw, pitch, c, kind, size = 2.2) { const m = this.arcs.find((q) => !q.visible) ?? this.arcs[0]; m.visible = true; m.position.copy(pos); const tilt = kind === 'slash' ? 0.5 : kind === 'slash2' || kind === 'left' ? Math.PI - 0.4 : kind === 'smash' || kind === 'over' ? Math.PI / 2 : kind === 'rise' ? -Math.PI / 2 : 0.1; if (kind === 'sweep') size *= 1.25; m.quaternion.setFromEuler(E.set(pitch, yaw, 0, 'YXZ')).multiply(Q.setFromEuler(E.set(0, 0, tilt))).multiply(Q.setFromEuler(E.set(-Math.PI / 2 + 0.25, 0, 0))).multiply(Q.setFromEuler(E.set(0, 0, 0.3))); m.scale.setScalar(size); Object.assign(m.userData, { life: 0.24, max: 0.24, r: 0 }); m.material.uniforms.c.value.set(...c); }
  explosion(x, y, z, r, c = [1, 0.5, 0.15]) {
    const k = this.scale; for (let i = 0; i < 46 * k; i++) { const a = R(), b = R(), d = R(), l = Math.hypot(a, b, d) || 1, s = (4 + Math.random() * 9) * r * 0.22; this.glow(x, y, z, (a / l) * s, (b / l) * s + 2, (d / l) * s, i % 3 ? c : [1, 0.85, 0.5], 0.35 + Math.random() * 0.5, 0.35 + Math.random() * 0.5, -3, 0.9); }
    for (let i = 0; i < 12 * k; i++) this.cube(x, y, z, R(8), 4 + Math.random() * 8, R(8), [0.05, 0.05, 0.055], 0.1 + Math.random() * 0.2, 1.6);
    this.light(x, y, z, [c[0] * 9, c[1] * 9, c[2] * 9], r * 4.5, 0.5); this.ring(x, y + 0.2, z, r * 2, c, 0.45); const d = this.cam.position.distanceTo(P.set(x, y, z)); this.shake = Math.max(this.shake, clamp((r * 0.3) / (1 + d * 0.13), 0, 1.3));
  }
  bolt(a, b, c = [0.6, 0.8, 1], life = 0.18, jag = 0.5) { const n = Math.max(3, Math.min(18, a.distanceTo(b) | 0)), p = a.clone(); for (let i = 1; i <= n; i++) { const q = a.clone().lerp(b, i / n); if (i < n) q.add(P.set(R(jag), R(jag), R(jag))); for (let k = 0; k < 2; k++) this.segs.push({ a: [p.x + R(0.03) * k, p.y + R(0.03) * k, p.z], b: [q.x + R(0.03) * k, q.y + R(0.03) * k, q.z], c, life, max: life }); this.glow(q.x, q.y, q.z, R(0.4), R(0.4), R(0.4), c, 0.22, life * 1.6); p.copy(q); } this.light(b.x, b.y, b.z, c.map((v) => v * 4), 9, 0.25); }
  line(a, b, c) { this.segs.push({ a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], c, life: 0.001, max: 0.001 }); }
  number(x, y, z, t, cls) { if (!/me|mine/.test(cls) && this.cam.position.distanceToSquared(P.set(x, y, z)) > 200) return; if (this.nums.length > 24) this.nums.shift().el.remove(); const el = document.createElement('div'); el.className = 'num ' + cls; el.textContent = t; this.layer.append(el); this.nums.push({ x: x + R(0.3), y, z: z + R(0.3), life: 0.9, el }); }
  beam(x, y, z, c, h = 60, r = 0.35, a = 0.8) { const m = new THREE.Mesh(this.beamGeo, this.beamMat(c, a)); m.position.set(x, y, z); m.scale.set(r, h, r); m.layers.set(1); m.renderOrder = 4; this.scene.add(m); return m; }

  xray(pos, r, dt) {
    const a = this.xm.material.uniforms.a; a.value += ((r ? 1 : 0) - a.value) * Math.min(1, dt * 5); this.xm.visible = a.value > 0.02; if (!r) { this.xt = 0; return; }
    if ((this.xt -= dt) > 0) return; this.xt = 0.5; let n = 0; const X = Math.floor(pos.x), Y = Math.floor(pos.y), Z = Math.floor(pos.z), w = this.world;
    for (let y = Math.max(1, Y - r); y <= Math.min(WH - 1, Y + r); y++) for (let z = Z - r; z <= Z + r; z++) for (let x = X - r; x <= X + r; x++) { const id = w.get(x, y, z); if (!ISORE[id] || n >= 700) continue; if ((x - X) ** 2 + (y - Y) ** 2 + (z - Z) ** 2 > r * r) continue; this.xm.setMatrixAt(n, M.makeTranslation(x + 0.5, y + 0.5, z + 0.5)); this.xm.setColorAt(n++, COL.setHex(BLOCKS[id].ore)); }
    this.xm.count = n; this.xm.instanceMatrix.needsUpdate = true; this.xm.instanceColor.needsUpdate = true;
  }

  update(dt, w, h) {
    this.shake = Math.max(0, this.shake - dt * 2.2); this.pm.material.uniforms.h.value = h * 1.2; const W = this.world;
    for (let i = 0; i < NC; i++) { const q = this.cubes[i]; if (q.life <= 0) { if (!q.off) { this.cm.setMatrixAt(i, M.makeScale(0, 0, 0)); q.off = true; } continue; } q.off = false; q.life -= dt; q.vy -= 20 * dt;
      const nx = q.x + q.vx * dt, ny = q.y + q.vy * dt, nz = q.z + q.vz * dt; if (W.pointSolid(nx, q.y, q.z)) q.vx *= -0.4; else q.x = nx; if (W.pointSolid(q.x, q.y, nz)) q.vz *= -0.4; else q.z = nz; if (W.pointSolid(q.x, ny - q.s / 2, q.z)) { q.vy *= -0.35; q.vx *= 0.7; q.vz *= 0.7; q.w *= 0.5; } else q.y = ny;
      q.r += q.w * dt; const s = q.s * Math.min(1, q.life * 3); this.cm.setMatrixAt(i, M.compose(P.set(q.x, q.y, q.z), Q.setFromEuler(E.set(q.r, q.r * 0.7, 0)), S.set(s, s, s))); this.cm.setColorAt(i, COL.setRGB(...q.c)); }
    this.cm.instanceMatrix.needsUpdate = true; this.cm.instanceColor.needsUpdate = true;
    for (let i = 0; i < NP; i++) { const q = this.pts[i]; if (q.life <= 0) { this.pc[i * 4 + 3] = 0; continue; } q.life -= dt; q.vy += q.g * dt; const d = Math.pow(q.drag, dt * 60); q.vx *= d; q.vy *= d; q.vz *= d; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const k = clamp(q.life / q.max, 0, 1); this.pp[i * 3] = q.x; this.pp[i * 3 + 1] = q.y; this.pp[i * 3 + 2] = q.z; this.pc[i * 4] = q.c[0] * k; this.pc[i * 4 + 1] = q.c[1] * k; this.pc[i * 4 + 2] = q.c[2] * k; this.pc[i * 4 + 3] = q.s * (0.4 + 0.6 * k); }
    this.pm.geometry.attributes.position.needsUpdate = true; this.pm.geometry.attributes.aC.needsUpdate = true;
    for (const m of this.arcs) if (m.visible) { m.userData.life -= dt; m.material.uniforms.k.value = 1 - m.userData.life / m.userData.max; if (m.userData.life <= 0) m.visible = false; }
    for (const m of this.rings) if (m.visible) { m.userData.life -= dt; const k = 1 - m.userData.life / m.userData.max; m.material.uniforms.k.value = k; m.scale.setScalar(m.userData.r * (0.15 + 0.85 * Math.sqrt(k))); if (m.userData.life <= 0) m.visible = false; }
    let n = 0; this.segs = this.segs.filter((s) => { if (n < 600) { const k = clamp(s.life / s.max, 0, 1) * 2; this.lp.set(s.a, n * 3); this.lp.set(s.b, n * 3 + 3); const c = s.c.map((v) => v * k); this.lc.set(c, n * 3); this.lc.set(c, n * 3 + 3); n += 2; } s.life -= dt; return s.life > 0; }); this.lines.geometry.setDrawRange(0, n); this.lines.geometry.attributes.position.needsUpdate = true; this.lines.geometry.attributes.color.needsUpdate = true;
    // nearest lights win the uniform slots
    this.lights = this.lights.filter((l) => (l.life -= dt) > 0); const c = this.cam.position, all = this.held ? [this.held, ...this.lights, ...(this.extra ?? [])] : [...this.lights, ...(this.extra ?? [])]; all.sort((a, b) => (a.x - c.x) ** 2 + (a.y - c.y) ** 2 + (a.z - c.z) ** 2 - (b.x - c.x) ** 2 - (b.y - c.y) ** 2 - (b.z - c.z) ** 2);
    for (let i = 0; i < NPL; i++) { const l = all[i], u = U.uPL.value[i], k = U.uPLc.value[i]; if (l) { const f = l.max ? clamp(l.life / l.max, 0, 1) ** 1.5 : 1; u.set(l.x, l.y, l.z, l.r); k.set(l.c[0] * f, l.c[1] * f, l.c[2] * f); } else { u.set(0, -999, 0, 1); k.set(0, 0, 0); } }
    this.nums = this.nums.filter((q) => { q.life -= dt; q.y += dt * 1.1; if (q.life <= 0) { q.el.remove(); return false; } P.set(q.x, q.y, q.z).project(this.cam); const vis = P.z < 1; q.el.style.display = vis ? '' : 'none'; if (vis) { q.el.style.transform = `translate(${(P.x * 0.5 + 0.5) * w}px,${(-P.y * 0.5 + 0.5) * h}px) translate(-50%,-50%) scale(${1 + Math.max(0, q.life - 0.7) * 3})`; q.el.style.opacity = Math.min(1, q.life * 2.5); } return true; });
  }
  ambience(b, dt, night) { // biome weather around the camera
    const c = this.cam.position, T = { 6: [[0.5, 0.55, 0.65], 26, -2.4, 0.055], 7: [[0.5, 0.55, 0.65], 22, -2.4, 0.055], 16: [[0.5, 0.55, 0.65], 40, -3.4, 0.06], 4: [[0.9, 0.35, 0.5], 9, -0.9, 0.09], 13: [[1, 0.28, 0.06], 12, 1.1, 0.07], 14: [[0.15, 0.8, 0.9], 9, 0.35, 0.09], 12: night ? [[0.6, 0.9, 0.15], 4, 0.15, 0.08] : null, 3: night ? [[0.6, 0.9, 0.15], 3, 0.15, 0.08] : null, 2: night ? [[0.6, 0.9, 0.15], 3, 0.15, 0.08] : null, 18: night ? [[0.6, 0.9, 0.15], 5, 0.15, 0.08] : [[1, 1, 0.9], 3, 0.1, 0.05],
      19: [[0.95, 0.4, 0.08], 10, -1, 0.1], 20: [[0.7, 0.5, 1], 5, 0.25, 0.06], 21: [[0.35, 0.9, 1], 6, 0.3, 0.07], 23: [[0.55, 0.5, 0.75], 7, 0.1, 0.3], 24: night ? [[0.6, 0.9, 0.15], 5, 0.15, 0.08] : [[1, 1, 0.8], 2, 0.1, 0.05], 25: [[0.6, 0.45, 0.25], 9, 0.1, 0.25], 28: [[0.3, 1, 0.6], 7, 0.3, 0.08], 29: [[0.8, 0.7, 1], 4, 0.2, 0.06],
      30: [[1, 0.35, 0.06], 16, 1.1, 0.08], 31: [[0.25, 0.85, 1], 9, 0.5, 0.11], 32: [[1, 0.15, 0.2], 13, 0.4, 0.09], 33: [[0.6, 0.6, 0.65], 14, -0.9, 0.08], 34: [[0.9, 0.7, 0.4], 7, 0.15, 0.09] }[b]; if (!T) return; const any = b >= 30;
    this.am = (this.am ?? 0) + T[1] * dt * this.scale; while (this.am > 1) { this.am--; const x = c.x + R(14), y = c.y + (T[2] < -1 ? 4 + Math.random() * 7 : R(5)), z = c.z + R(14); if (this.world.get(Math.floor(x), Math.floor(y), Math.floor(z)) === 0 && (any || this.world.light(x, y, z)[0] > 0.5)) this.glow(x, y, z, R(0.7), T[2], R(0.7), T[0], T[3], 3.5); }
  }
}
