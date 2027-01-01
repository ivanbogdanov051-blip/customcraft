// Bot players: they loot, fight, build cover, dig through walls and taunt. Mixed into Game.
import * as THREE from '../lib/three.module.min.js';
import { B, BLOCKS, SOLID } from './blocks.js';
import { ITEMS, RAR, stat, botKit, abilityOf, rated } from './items.js';
import { EMOTE_NAMES } from './character.js';
import { clamp } from './noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random, rnd = (a = 1) => (R() - 0.5) * 2 * a;
const LINES = ['gg', 'nice shot', 'who wants a 1v1', 'i need better loot', 'that ragdoll though', 'lol', 'found a golden crate', 'run', 'my pickaxe is rare btw', 'skill issue', 'why is everyone on me', 'brb mining', 'watch the sky, supply drop soon'];

export const bots = {
  initBot(a, keep) {
    const lvl = clamp((this.cfg.diff - 1) * 0.5 + this.time * 0 + Math.min(1.5, a.kills * 0.15), 0, 3); a.ai = { kit: botKit(lvl), goal: null, goalT: 0, target: null, think: R(), atk: 0, strafe: 1, strafeT: 0, stuck: 0, dig: 0, lx: 0, lz: 0, angry: 0, eat: 0, heals: 2, use: 0, react: 0, ab: 2 + R() * 4, wall: 0, skill: [0.45, 0.72, 0.95][this.cfg.diff] * (0.85 + R() * 0.3) };
    if (keep && a.held) a.ai.kit.weapons[0] = a.held; a.setHeld(a.ai.kit.weapons[0]); a.setArmour(a.ai.kit.armour); a.hp = a.maxHp; this.sendGear(a);
  },
  botWield(a, i) { const w = a.ai.kit.weapons[i]; if (a.held !== w) { a.setHeld(w); this.sendGear(a); a.ai.atk = Math.max(a.ai.atk, 0.35); } },
  updateBot(a, dt) {
    const q = a.ai, w = this.world, p = a.pos, input = { x: 0, z: 0, jump: false, sprint: false, sneak: false }; if (!q) return;
    if (!w.loaded(p.x, p.z)) { a.vel.set(0, 0, 0); if ((q.lost = (q.lost ?? 0) + dt) > 4) { q.lost = 0; const h = this.pickHuman(), an = R() * 6.28; if (h) { const x = h.pos.x + Math.cos(an) * 26, z = h.pos.z + Math.sin(an) * 26; if (w.loaded(x, z)) p.set(x, w.top(x, z) + 1.1, z); } } return; } q.lost = 0;
    for (const k of ['atk', 'eat', 'angry', 'goalT', 'strafeT', 'ab', 'wall', 'react']) q[k] -= dt;
    if ((q.think -= dt) <= 0) { q.think = 0.35 + R() * 0.25; this.botThink(a, q); }
    let t = q.target; if (t && (t.dead || !this.actors.has(t.id))) t = q.target = null; let goal = null, look = null;
    if (q.eat > 0) { if (q.eat < 0.15 && q.eating) { q.eating = false; this.heal(a, 38); this.audio.play('eat', p); } }
    if (t) {
      const c = t.center, d = c.distanceTo(a.center), sees = q.sees, W0 = q.kit.weapons[0], rw = q.kit.weapons[1], s0 = stat(W0), low = a.hp < a.maxHp * 0.3; look = c.clone().add(V(0, 0.35, 0)); input.sprint = true;
      if (q.strafeT <= 0) { q.strafeT = 0.5 + R(); q.strafe = R() < 0.5 ? 1 : -1; if (d < 6 && R() < 0.4 * q.skill + 0.15) input.jump = true; }
      const ranged = rw && d > s0.reach + 2.2 && sees, dir = c.clone().sub(a.center); dir.y = 0; dir.normalize(); const side = V(-dir.z, 0, dir.x).multiplyScalar(q.strafe * (d < 5 ? 0.6 : 0.45));
      if (low && q.heals > 0 && q.eat <= 0) { q.heals--; q.eat = 1.3; q.eating = true; if (sees && q.wall <= 0) { q.wall = 9; this.botWall(a, dir); } } const flee = q.eat > 0;
      if (flee) { goal = p.clone().addScaledVector(dir, -7).add(side); } else if (ranged && d < 20) { goal = p.clone().addScaledVector(dir, d > 12 ? 3 : 0.4).addScaledVector(side, 4); input.sprint = false; } else if (d > s0.reach * 0.75) goal = c.clone().add(side); else { goal = p.clone().addScaledVector(side, 3).addScaledVector(dir, d < 1.4 ? -1.5 : 0.1); input.sprint = false; }
      if (!flee) { this.botWield(a, ranged ? 1 : 0); const it = a.held, s = stat(it); if (ranged && s.proj) { const tt = d / (s.speed || 40); look.addScaledVector(t.vel, tt * 0.8); look.y += 0.5 * ({ arrow: 16, rocket: 1, fire: 3, ice: 2, flop: 7 }[s.proj] ?? 5) * tt * tt; }
        const e = look.clone().sub(a.eye), wy = Math.atan2(-e.x, -e.z), wp = Math.atan2(e.y, Math.hypot(e.x, e.z)), er = Math.abs(ang(wy - a.yaw)); if (q.atk <= 0 && q.react <= 0 && sees && er < 0.35) { if (ranged) { const sp = (1 - q.skill) * 0.13 + 0.015, cp = Math.cos(wp), D = V(-Math.sin(wy) * cp, Math.sin(wp), -Math.cos(wy) * cp).add(V(rnd(sp), rnd(sp), rnd(sp))).normalize(); if (s.grab) q.atk = 1; else q.atk = this.shoot(a, it, 0.55 + R() * 0.45, D) * (2.1 - q.skill * 0.7) + (s.draw ?? 0) + R() * 0.35; } else if (d < s.reach + 0.5) q.atk = this.melee(a, it) * (1.75 - q.skill * 0.6) + R() * 0.15; }
        if (q.ab <= 0 && sees && d < 11 && er < 0.4 && abilityOf(it)) { q.ab = 4 + R() * 6; this.ability(a, it, look.clone().sub(a.eye).normalize()); } }
    } else {
      if (q.goalT <= 0 || (q.goal && Math.hypot(q.goal.x - p.x, q.goal.z - p.z) < 1.1)) { if (q.crate) { const [x, y, z] = q.crate, id = w.get(x, y, z); if ((id === B.crate || id === B.goldcrate) && Math.hypot(x + 0.5 - p.x, y - p.y, z + 0.5 - p.z) < 3.4) { this.swing(a, 'punch', 0.3, false); this.openCrate(x, y, z); } q.crate = null; } this.botGoal(a, q); }
      goal = q.idle > 0 ? null : q.goal; if (q.idle > 0) q.idle -= dt; if (goal) { look = V(goal.x, p.y + 1.5, goal.z); input.sprint = Math.hypot(goal.x - p.x, goal.z - p.z) > 9; }
    }
    if (look) { const e = look.clone().sub(a.eye), k = 1 - Math.exp(-dt * (t ? 6 + q.skill * 9 : 5)); a.yaw += ang(Math.atan2(-e.x, -e.z) - a.yaw) * k; a.pitch += (clamp(Math.atan2(e.y, Math.hypot(e.x, e.z)), -1.4, 1.4) - a.pitch) * k; }
    if (goal) this.botSteer(a, q, goal, input, dt); this.move(a, input, dt); this.botGrab(a, q);
  },
  botSteer(a, q, goal, input, dt) {
    const w = this.world, p = a.pos; let dx = goal.x - p.x, dz = goal.z - p.z; const d = Math.hypot(dx, dz); if (d < 0.3) return; dx /= d; dz /= d;
    const fx = Math.floor(p.x + dx * 0.75), fz = Math.floor(p.z + dz * 0.75), fy = Math.floor(p.y + 0.1), S = (x, y, z) => SOLID[w.get(x, y, z)], foot = S(fx, fy, fz), head = S(fx, fy + 1, fz), top = S(fx, fy + 2, fz);
    const id = w.get(Math.floor(p.x), Math.floor(p.y + 0.4), Math.floor(p.z)); if (id === B.water || id === B.lava || a.climb) input.jump = true; if (foot && !head) input.jump = true;
    const mv = Math.hypot(p.x - q.lx, p.z - q.lz); q.lx = p.x; q.lz = p.z; if (mv < dt * 1.1 && d > 1) q.stuck += dt; else q.stuck = Math.max(0, q.stuck - dt * 2);
    if ((head || (foot && top)) && a.ground && q.stuck > 0.25) { q.dig -= dt; if (q.dig <= 0) { q.dig = 0.32; const l = []; for (const y of head ? [fy + 1, fy] : [fy + 2]) { const b = w.get(fx, y, fz); if (b && BLOCKS[b].hard < 6) { l.push(fx, y, fz, 0); break; } } if (l.length) { a.ch.doSwing('mine', 0.3); this.tell({ t: 'mine', id: a.id }); this.edit(l); } else if (!q.target) q.goalT = 0; } }
    if (q.stuck > 2.2) { q.stuck = 0; input.jump = true; if (!q.target) q.goalT = 0; else q.strafe *= -1; }
    if (a.ground && !foot) { let drop = 0; while (drop < 6 && !S(fx, fy - 1 - drop, fz)) { const u = w.get(fx, fy - 1 - drop, fz); if (u === B.water) { drop = 0; break; } if (u === B.lava) { drop = 9; break; } drop++; } if (drop > 4) { if (!S(fx, fy - 1, fz) && (q.target || R() < 0.7)) this.edit([fx, fy - 1, fz, B.cobble]); else { q.goalT = 0; return; } } } // bridge over gaps
    input.x = dx; input.z = dz;
  },
  botThink(a, q) {
    const old = q.target; let best = null, bs = 1e9; for (const b of this.actors.values()) { if (b === a || b.dead || b.protect > 0 || (b === this.me && this.creative)) continue; const d = b.pos.distanceTo(a.pos); if (d > 30) continue; let s = d + (b === old ? -6 : 0) + (b.id === a.lastHit && a.lastHitT > 0 ? -9 : 0) + (b.ai?.target && b.ai.target !== a ? 5 : 0); if (!b.bot) s += 3 * [...this.actors.values()].filter((o) => o.ai?.target === b && o !== a).length; if (s > 26 && b !== old) continue; if (s < bs && (d < 6 || b === old || this.sees(a, b))) { bs = s; best = b; } }
    if (best !== old && best) q.react = (1 - q.skill) * 0.7 + 0.12; q.target = best; q.sees = best ? this.sees(a, best) : false; if (best) { q.goal = null; if (q.sees) q.seen = this.now; else if (this.now - (q.seen ?? 0) > 6 && q.angry <= 0) q.target = null; } else if (a.hp < a.maxHp * 0.6 && q.heals > 0 && q.eat <= 0) { q.heals--; q.eat = 1.3; q.eating = true; }
    if (!best && R() < 0.004) { const s = LINES[(R() * LINES.length) | 0]; this.ui.chat(a.name, s); this.tell({ t: 'chat', id: a.id, s }); }
  },
  botGoal(a, q) {
    const p = a.pos, w = this.world; q.goalT = 7 + R() * 5; q.goal = null; let bd = 15;
    for (const d of this.drops.values()) { const l = d.pos.distanceTo(p); if (l < bd && rated(d.item.id) && !(q.skip ??= new Set()).has(d.id)) { bd = l; q.goal = d.pos.clone(); } } if (q.goal) return;
    for (const k of this.beams.keys()) { const [x, y, z] = k.split(',').map(Number); if (Math.hypot(x - p.x, z - p.z) < 70 && R() < 0.5) { q.goal = V(x + 0.5, y, z + 0.5); q.crate = [x, y, z]; q.goalT = 16; return; } }
    if (R() < 0.6) { const X = Math.floor(p.x), Y = Math.floor(p.y), Z = Math.floor(p.z); let b = 99; for (let y = -2; y <= 3; y++) for (let z = -12; z <= 12; z++) for (let x = -12; x <= 12; x++) { const id = w.get(X + x, Y + y, Z + z); if (id === B.crate || id === B.goldcrate) { const l = Math.hypot(x, y * 2, z); if (l < b) { b = l; q.crate = [X + x, Y + y, Z + z]; } } } if (b < 99) { q.goal = V(q.crate[0] + 0.5, q.crate[1], q.crate[2] + 0.5); return; } }
    if (R() < 0.13) { q.idle = 2.5 + R() * 2; this.emote(a, EMOTE_NAMES[(R() * (EMOTE_NAMES.length - 1)) | 0]); return; }
    const h = this.pickHuman(), far = h && p.distanceTo(h.pos) > 34, c = far || R() < 0.3 ? h?.pos ?? p : p, an = R() * 6.28, d = 8 + R() * 17, x = c.x + Math.cos(an) * d, z = c.z + Math.sin(an) * d; q.goal = V(x, p.y, z);
  },
  pickHuman() { const l = [...this.actors.values()].filter((a) => !a.bot && !a.dead); return l[(R() * l.length) | 0]; },
  botGrab(a, q) { // equip better gear from the floor
    for (const d of this.drops.values()) { if (d.t < 0.9 || d.pos.distanceTo(a.pos) > 1.5) continue; const i = d.item, D = ITEMS[i.id]; if (!rated(i.id)) continue; let take = false; if (D.k === 'melee' && i.r > q.kit.weapons[0].r) { q.kit.weapons[0] = i; take = true; } else if (D.k === 'ranged' && !D.grab && i.r > (q.kit.weapons[1]?.r ?? -1)) { q.kit.weapons[1] = i; take = true; } else if (D.k === 'armour') { const c = q.kit.armour[D.slot]; if (!c || D.arm * RAR[i.r].m > ITEMS[c.id].arm * RAR[c.r].m) { q.kit.armour[D.slot] = i; take = true; } } if (!take) { (q.skip ??= new Set()).add(d.id); continue; } this.tell({ t: 'gone', id: d.id, by: a.id }); this.gone(d.id, a.id); this.audio.play('pickup', a.pos); a.held = null; a.heldKey = null; a.setHeld(D.k === 'armour' ? q.kit.weapons[0] : i); a.setArmour([...q.kit.armour]); this.sendGear(a); return; }
  },
  botWall(a, dir) { const l = [], p = a.pos, sx = -dir.z, sz = dir.x; for (let i = -1; i <= 1; i++) for (let y = 0; y < 2; y++) { const x = Math.floor(p.x + dir.x * 1.6 + sx * i), z = Math.floor(p.z + dir.z * 1.6 + sz * i), Y = Math.floor(p.y + 0.1) + y; if (!this.world.get(x, Y, z)) l.push(x, Y, z, B.cobble); } if (l.length) { this.edit(l); } },
};
const ang = (v) => { v = (v + Math.PI) % (2 * Math.PI); return (v < 0 ? v + 2 * Math.PI : v) - Math.PI; };
