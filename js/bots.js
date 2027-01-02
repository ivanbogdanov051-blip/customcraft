// Bot players: they loot, fight, build cover, dig through walls and taunt. Mixed into Game.
import * as THREE from '../lib/three.module.min.js';
import { B, BLOCKS, SOLID, CRATE } from './blocks.js';
import { ITEMS, RAR, stat, ench, mk, starterKit, abilityOf, rated } from './items.js';
import { SPAWN_R } from './game.js';
import { EMOTE_NAMES } from './character.js';
import { clamp } from './noise.js'; import { dimOf } from './biomes.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = Math.random, rnd = (a = 1) => (R() - 0.5) * 2 * a;
const LINES = ['gg', 'nice shot', 'who wants a 1v1', 'i need better loot', 'that ragdoll though', 'lol', 'found a legendary crate', 'run', 'my pickaxe is rare btw', 'skill issue', 'why is everyone on me', 'oops', 'wait i missed', 'lost all my stuff', 'brb mining', 'watch the sky, supply drop soon'];

const power = (i) => { if (!i) return 0; const s = stat(i); return ((s.dmg ?? 0) * (s.count ?? 1)) / (s.rate + (s.draw ?? 0)); }, tough = (i) => (i ? ITEMS[i.id].arm * RAR[i.r].m : 0);

export const bots = {
  /** Bots begin with the same kit as players and only get better gear by finding it. Skill is a personality that also drifts while they play. */
  initBot(a, keep) {
    if (a.mob) return this.initMob(a);
    const D = this.cfg.diff ?? 1; a.persona ??= { base: [0.05, 0.18, 0.45][D] + R() * [0.25, 0.37, 0.45][D], brave: 0.2 + R() * 0.8, seed: R() * 100 };
    a.ai = { bag: [...starterKit(), mk('coin', 3 + ((R() * 9) | 0)), ...(a.kept ?? [])], armour: [null, null, null, null], weapons: [null, null], goal: null, goalT: 0, target: null, think: R(), atk: 0, strafe: 1, strafeT: 0, stuck: 0, dig: 0, lx: 0, lz: 0, angry: 0, eat: 0, react: 0, ab: 8 + R() * 8, wall: 0, calm: 5 + R() * 12, formT: 0, lapse: 0, drift: R() * 6.28, lapseT: 4 + R() * 6, equipT: 0, skill: a.persona.base };
    a.kept = null; if (keep) { if (a.held) a.ai.bag.push(a.held); a.ai.armour = [...a.armour]; } this.botEquip(a); a.hp = a.maxHp;
  },
  /** Put on the best things in the bag. */
  botEquip(a) {
    const q = a.ai, best = (f) => q.bag.reduce((b, i) => (i && f(ITEMS[i.id]) && power(i) > power(b) ? i : b), null); q.weapons = [best((d) => d.k === 'melee' || d.tool === 'axe'), best((d) => d.k === 'ranged' && !d.grab && !d.near)];
    for (const i of [...q.bag]) { const d = ITEMS[i.id]; if (d.k === 'armour' && tough(i) > tough(q.armour[d.slot])) { q.bag.splice(q.bag.indexOf(i), 1); if (q.armour[d.slot]) q.bag.push(q.armour[d.slot]); q.armour[d.slot] = i; } }
    a.setArmour([...q.armour]); a.setHeld(q.weapons[0]); this.sendGear(a);
  },
  botHas(q, f) { return q.bag.find((i) => f(ITEMS[i.id])); },
  botUse(q, i) { if (--i.n <= 0) q.bag.splice(q.bag.indexOf(i), 1); },
  botEat(a, q) { const f = this.botHas(q, (d) => d.heal && !d.buff) ?? this.botHas(q, (d) => d.heal); if (!f) return false; q.eat = 1.6; q.food = ITEMS[f.id].heal; this.botUse(q, f); return true; },
  botWield(a, i) { const w = a.ai.weapons[i]; if (a.held !== w) { a.setHeld(w); this.sendGear(a); a.ai.atk = Math.max(a.ai.atk, 0.45); } },
  updateBot(a, dt) {
    const q = a.ai, w = this.world, p = a.pos, input = { x: 0, z: 0, jump: false, sprint: false, sneak: false }; if (!q) return; if (a.mob) return this.updateMob(a, dt);
    if (!w.loaded(p.x, p.z)) { a.vel.set(0, 0, 0); if ((q.lost = (q.lost ?? 0) + dt) > 4) { q.lost = 0; const h = this.pickHuman(), an = R() * 6.28; if (h) { const x = h.pos.x + Math.cos(an) * 26, z = h.pos.z + Math.sin(an) * 26; if (w.loaded(x, z)) p.set(x, w.top(x, z) + 1.1, z); } } return; } q.lost = 0;
    for (const k of ['atk', 'eat', 'angry', 'goalT', 'strafeT', 'ab', 'wall', 'react', 'calm', 'formT', 'lapse', 'lapseT']) q[k] -= dt;
    if (q.formT <= 0) { q.formT = 8 + R() * 16; q.skill = clamp(a.persona.base * (0.5 + R() * 0.75), 0.04, 0.95); } // good and bad spells
    if (q.lapseT <= 0) { q.lapseT = 3 + R() * 7; if (R() > q.skill) { q.lapse = 0.4 + R() * (1 - q.skill) * 2.2; q.drift = R() * 6.28; } } // sometimes they just lose the plot
    if ((q.think -= dt) <= 0) { q.think = 0.35 + R() * 0.3; this.botThink(a, q); } if (q.equipT > 0 && (q.equipT -= dt) <= 0) this.botEquip(a);
    const home = this.inSpawn(a); let t = q.target; if (t && (t.dead || (t.inv && t.pos.distanceTo(p) > 3.5) || home || this.inSpawn(t) || !this.actors.has(t.id))) t = q.target = null; let goal = null, look = null; const clumsy = 1 - q.skill, tm = this.now + a.persona.seed;
    if (q.food && q.eat < 0.15) { this.heal(a, q.food); q.food = 0; this.audio.play('eat', p); }
    if (t) {
      const c = t.center, d = c.distanceTo(a.center), sees = q.sees, rw = q.weapons[1], s0 = stat(q.weapons[0]), low = a.hp < a.maxHp * 0.3; look = c.clone().add(V(0, 0.35, 0)); input.sprint = d > 4 && q.skill > 0.15;
      if (q.strafeT <= 0) { q.strafeT = 0.6 + R() * 1.3; q.strafe = R() < 0.25 ? 0 : R() < 0.5 ? 1 : -1; q.back = R() < 0.2; if (d < 6 && R() < 0.35 * q.skill + 0.08) input.jump = true; }
      const ranged = rw && d > s0.reach + 2.5 && sees, dir = c.clone().sub(a.center); dir.y = 0; dir.normalize(); const side = V(-dir.z, 0, dir.x).multiplyScalar(q.strafe * (d < 5 ? 0.6 : 0.45));
      if (low && q.eat <= 0 && !q.food && R() < dt * 2 && this.botEat(a, q) && sees && q.wall <= 0 && q.skill > 0.5) { q.wall = 9; this.botWall(a, dir); } const flee = q.food > 0 || (low && a.persona.brave < 0.5);
      if (q.lapse > 0) { goal = p.clone().add(V(Math.cos(q.drift) * 4, 0, Math.sin(q.drift) * 4)); input.sprint = false; } else if (flee) { goal = p.clone().addScaledVector(dir, -7).add(side); input.sprint = true; } else if (ranged && d < 20) { goal = p.clone().addScaledVector(dir, d > 12 ? 3 : 0.4).addScaledVector(side, 4); input.sprint = false; } else if (d > s0.reach * 0.75) goal = c.clone().add(side); else { goal = p.clone().addScaledVector(side, 3).addScaledVector(dir, d < 1.4 || q.back ? -1.5 : 0.1); input.sprint = false; }
      if (!flee && q.lapse <= 0) { this.botWield(a, ranged ? 1 : 0); const it = a.held, s = stat(it); if (ranged && s.proj) { const tt = d / (s.speed || 40); look.addScaledVector(t.vel, tt * (0.25 + q.skill * 0.65)); look.y += 0.5 * ({ arrow: 16, rocket: 1, fire: 3, ice: 2, flop: 7, quarrel: 5, rang: 0, venom: 6, petal: 1, bubble: -1.5, yo: 0, plasma: 0, soul: 0, nail: 6, holeshot: 2, sunball: 9, water: 9 }[s.proj] ?? 5) * tt * tt; }
        const e = look.clone().sub(a.eye), er = Math.abs(ang(Math.atan2(-e.x, -e.z) - a.yaw)); if (q.atk <= 0 && q.react <= 0 && sees && er < 0.5) { if (ranged) { const sp = clumsy * 0.12 + 0.02, D = a.dir.add(V(rnd(sp), rnd(sp * 0.7), rnd(sp))).normalize(); q.atk = (s.stream ? this.burst(a, it, s, D) : this.shoot(a, it, 0.5 + R() * 0.5, D)) * (2.8 - q.skill * 1.2) + (s.draw ?? 0) + 0.2 + R() * 0.9; } else if (d < s.reach + 0.4 + clumsy * R()) q.atk = this.melee(a, it) * (2.5 - q.skill * 1.2) + R() * 0.45; }
        { const lb = ench(it, 'leapback'); if (lb && d < 3 && (low || q.back) && R() < dt * 2) this.leapBack(a, lb); if (low && d < 5 && sees && ench(it, 'shatter') && R() < dt * 0.5) { this.shatter(a, it); return; } }
        if (q.ab <= 0 && sees && d < 11 && er < 0.5) { q.ab = 8 + R() * 12; if (R() < q.skill + 0.15 && abilityOf(it)) this.ability(a, it, a.dir); else if (d > 6 && R() < 0.5) { const g = this.botHas(q, (i) => i.id === 'grenade' || (i.bomb && i.id !== 'boingbomb')); if (g) { const G = ITEMS[g.id]; this.botUse(q, g); this.swing(a, 'punch', 0.3, false); this.fire(a, G.proj, a.eye.addScaledVector(a.dir, 0.5), a.dir.multiplyScalar(G.speed * (0.7 + R() * 0.4)).add(V(0, 3, 0)), { aoe: G.aoe, dmg: G.dmg, c: '#ffffff' }); } } } }
    } else {
      if (home && q.angry > 0 && !(q.goal && q.run)) { const o = this.actors.get(a.lastHit), v = p.clone().sub(o?.pos ?? V()); v.y = 0; v.add(p.clone().setY(0).normalize().multiplyScalar(2)).normalize(); q.goal = p.clone().addScaledVector(v, 22); q.goalT = 5; q.idle = 0; q.run = true; q.crate = null; } else if (q.angry <= 0) q.run = false; // no fighting at spawn: run for it
      if (q.goalT <= 0 || (q.goal && Math.hypot(q.goal.x - p.x, q.goal.z - p.z) < 1.1)) { if (q.crate) { const [x, y, z] = q.crate; if (CRATE[w.get(x, y, z)] >= 0 && Math.hypot(x + 0.5 - p.x, y - p.y, z + 0.5 - p.z) < 3.4) { this.swing(a, 'punch', 0.3, false); this.openCrate(x, y, z); } q.crate = null; } this.botGoal(a, q); }
      goal = q.idle > 0 ? null : q.goal; if (q.idle > 0) q.idle -= dt; if (goal) { look = V(goal.x, p.y + 1.5, goal.z); input.sprint = q.run || Math.hypot(goal.x - p.x, goal.z - p.z) > 12; }
    }
    if (look) { const e = look.clone().sub(a.eye), k = 1 - Math.exp(-dt * (t ? 2.5 + q.skill * 8 : 4)), wob = t ? clumsy * (q.lapse > 0 ? 0.9 : 0.3) : 0.12; a.yaw += ang(Math.atan2(-e.x, -e.z) + (Math.sin(tm * 1.7) * 0.7 + Math.sin(tm * 3.9) * 0.3) * wob - a.yaw) * k; a.pitch += (clamp(Math.atan2(e.y, Math.hypot(e.x, e.z)) + Math.sin(tm * 2.3) * wob * 0.35, -1.4, 1.4) - a.pitch) * k; }
    if (goal) this.botSteer(a, q, goal, input, dt); if (!a.ground && a.vel.y < 1 && goal && R() < dt * (0.3 + q.skill)) input.jump = true; this.move(a, input, dt); this.botGrab(a, q);
  },
  botSteer(a, q, goal, input, dt) {
    const w = this.world, p = a.pos; let dx = goal.x - p.x, dz = goal.z - p.z; const d = Math.hypot(dx, dz); if (d < 0.3) return; dx /= d; dz /= d;
    const fx = Math.floor(p.x + dx * 0.75), fz = Math.floor(p.z + dz * 0.75), fy = Math.floor(p.y + 0.1), S = (x, y, z) => SOLID[w.get(x, y, z)], foot = S(fx, fy, fz), head = S(fx, fy + 1, fz), top = S(fx, fy + 2, fz);
    const id = w.get(Math.floor(p.x), Math.floor(p.y + 0.4), Math.floor(p.z)); if (id === B.water || id === B.lava || a.climb) input.jump = true; if (foot && !head) input.jump = true;
    const mv = Math.hypot(p.x - q.lx, p.z - q.lz); q.lx = p.x; q.lz = p.z; if (mv < dt * 1.1 && d > 1) q.stuck += dt; else q.stuck = Math.max(0, q.stuck - dt * 2);
    if (a.mob) { if (q.stuck > 1.2) { q.stuck = 0; input.jump = true; q.goalT = 0; } if (!a.fly && a.ground && !foot && dimOf(p.x) > 0) { let n = 0; while (n < 16 && !S(fx, fy - 1 - n, fz)) n++; if (n > 15) { q.goalT = 0; q.strafe *= -1; return; } } input.x = dx; input.z = dz; return; } // monsters cannot dig or build
    if ((head || (foot && top)) && a.ground && q.stuck > 0.5 && this.inSpawn(a)) { q.goalT = Math.min(q.goalT, 0.3); } else if ((head || (foot && top)) && a.ground && q.stuck > 0.25) { q.dig -= dt; if (q.dig <= 0) { q.dig = 0.45 + R() * 0.3; const l = []; for (const y of head ? [fy + 1, fy] : [fy + 2]) { const b = w.get(fx, y, fz); if (b && BLOCKS[b].hard < 6) { l.push(fx, y, fz, 0); break; } } if (l.length) { a.ch.doSwing('mine', 0.3); this.tell({ t: 'mine', id: a.id }); this.edit(l); } else if (!q.target) q.goalT = 0; } }
    if (q.stuck > 2.2) { q.stuck = 0; input.jump = true; if (!q.target) q.goalT = 0; else q.strafe *= -1; }
    if (a.ground && !foot) { let drop = 0; while (drop < 6 && !S(fx, fy - 1 - drop, fz)) { const u = w.get(fx, fy - 1 - drop, fz); if (u === B.water) { drop = 0; break; } if (u === B.lava) { drop = 9; break; } drop++; } if (drop > 4) { if (!S(fx, fy - 1, fz) && (q.target || R() < 0.7)) this.edit([fx, fy - 1, fz, B.cobble]); else { q.goalT = 0; return; } } } // bridge over gaps
    input.x = dx; input.z = dz;
  },
  botThink(a, q) {
    const old = q.target, hurt = (b) => b.id === a.lastHit && a.lastHitT > 0, cap = [1, 2, 3][this.cfg.diff ?? 1], range = 9 + q.skill * 18; let best = null, bs = 1e9;
    if (!this.inSpawn(a)) for (const b of this.actors.values()) {
      if (b === a || b.dead || b.protect > 0 || this.inSpawn(b) || (b === this.me && this.creative) || (b.inv && b.pos.distanceTo(a.pos) > 3.5)) continue; const d = b.pos.distanceTo(a.pos), mad = hurt(b); if (d > (b === old || mad ? 30 : range)) continue;
      if (b !== old && !mad) { if (q.calm > 0 || R() > 0.2 + a.persona.brave * 0.5) continue; const v = b.pos.clone().sub(a.pos).setY(0).normalize(), f = a.dir.setY(0).normalize(); if (d > 4 && v.dot(f) < 0.25) continue; if ([...this.actors.values()].filter((o) => o !== a && !o.mob && o.ai?.target === b).length >= cap) continue; } // they have to notice you, and do not gang up
      const s = d + (b === old ? -6 : 0) + (mad ? -9 : 0); if (s < bs && (b === old || this.sees(a, b))) { bs = s; best = b; }
    }
    if (best !== old && best) q.react = (1 - q.skill) * 0.9 + 0.2 + R() * 0.3; q.target = best; q.sees = best ? this.sees(a, best) : false; if (best) { q.goal = null; if (q.sees) q.seen = this.now; else if (this.now - (q.seen ?? 0) > 2.5 + q.skill * 3 && q.angry <= 0) q.target = null; } else if (a.hp < a.maxHp * 0.6 && q.eat <= 0 && !q.food && R() < 0.3) this.botEat(a, q);
    if (!best && R() < 0.004) { const s = LINES[(R() * LINES.length) | 0]; this.ui.chat(a.name, s); this.tell({ t: 'chat', id: a.id, s }); }
  },
  botWants(q, i) { const d = ITEMS[i.id]; if (d.k === 'armour') return tough(i) > tough(q.armour[d.slot]); if (d.k === 'melee' || d.tool === 'axe') return power(i) > power(q.weapons[0]); if (d.k === 'ranged' && !d.grab && !d.near) return power(i) > power(q.weapons[1]); return i.r > 1; },
  botGoal(a, q) {
    const p = a.pos, w = this.world; q.goalT = 7 + R() * 5; q.goal = null; let bd = 15;
    for (const d of this.drops.values()) { const l = d.pos.distanceTo(p); if (l < bd && rated(d.item.id) && this.botWants(q, d.item)) { bd = l; q.goal = d.pos.clone(); } } if (q.goal) return;
    for (const k of this.beams.keys()) { const [x, y, z] = k.split(',').map(Number); if (Math.hypot(x - p.x, z - p.z) < 70 && R() < 0.35) { q.goal = V(x + 0.5, y, z + 0.5); q.crate = [x, y, z]; q.goalT = 16; return; } }
    if (!this.inSpawn(a) && R() < 0.85) { const X = Math.floor(p.x), Y = Math.floor(p.y), Z = Math.floor(p.z); let b = 99; for (let y = -2; y <= 3; y++) for (let z = -18; z <= 18; z++) for (let x = -18; x <= 18; x++) { if (CRATE[w.get(X + x, Y + y, Z + z)] >= 0) { const l = Math.hypot(x, y * 2, z); if (l < b) { b = l; q.crate = [X + x, Y + y, Z + z]; } } } if (b < 99) { q.goal = V(q.crate[0] + 0.5, q.crate[1], q.crate[2] + 0.5); q.goalT = 13; return; } }
    if (R() < 0.13) { q.idle = 2.5 + R() * 2; this.emote(a, EMOTE_NAMES[(R() * (EMOTE_NAMES.length - 1)) | 0]); return; }
    const h = this.pickHuman(), far = h && p.distanceTo(h.pos) > 34, c = far || R() < 0.3 ? h?.pos ?? p : p, an = R() * 6.28, d = 8 + R() * 17, g = V(c.x + Math.cos(an) * d, p.y, c.z + Math.sin(an) * d), l = Math.hypot(g.x, g.z); if (l < SPAWN_R + 6) { const o = Math.hypot(p.x, p.z) > 4 ? Math.atan2(p.z, p.x) + rnd(0.5) : an, e = SPAWN_R + 8 + R() * 22; g.x = Math.cos(o) * e; g.z = Math.sin(o) * e; if (this.inSpawn(a)) q.goalT = 16; } q.goal = g;
  },
  pickHuman() { const l = [...this.actors.values()].filter((a) => !a.bot && !a.dead && !dimOf(a.pos.x)); /* bots stay in the normal world */ return l[(R() * l.length) | 0]; },
  botGrab(a, q) { // pick things up by walking over them, like everyone else
    for (const d of this.drops.values()) {
      if (d.t < 1.2 || d.pos.distanceToSquared(a.pos) > 2) continue; const i = d.item, D = ITEMS[i.id], s = rated(i.id) ? null : q.bag.find((o) => o.id === i.id && o.n + i.n <= D.max); if (!s && q.bag.length >= 24) continue; const want = rated(i.id) && this.botWants(q, i);
      if (s) s.n += i.n; else q.bag.push({ ...i }); this.tell({ t: 'gone', id: d.id, by: a.id }); this.gone(d.id, a.id); this.audio.play('pickup', a.pos); if (want) q.equipT = 0.8 + R() * 2; return;
    }
  },
  botWall(a, dir) { const l = [], p = a.pos, sx = -dir.z, sz = dir.x; for (let i = -1; i <= 1; i++) for (let y = 0; y < 2; y++) { const x = Math.floor(p.x + dir.x * 1.6 + sx * i), z = Math.floor(p.z + dir.z * 1.6 + sz * i), Y = Math.floor(p.y + 0.1) + y; if (!this.world.get(x, Y, z)) l.push(x, Y, z, B.cobble); } if (l.length) { this.edit(l); } },
};
const ang = (v) => { v = (v + Math.PI) % (2 * Math.PI); return (v < 0 ? v + 2 * Math.PI : v) - Math.PI; };
