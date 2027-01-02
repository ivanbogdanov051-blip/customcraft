// Game core: actors, network events, damage, projectiles, drops, scores.
import * as THREE from '../lib/three.module.min.js';
import { World, moveBody } from './world.js';
import { B, BLOCKS, NB, SHAPE, SOLID, WH, SEA, CRATE, CRATES } from './blocks.js';
import { Character, EMOTES } from './character.js';
import { ITEMS, RAR, rgb, mk, roll, stat, ench, itemMesh, itemKey, matOf, nameOf, holdPose, armourLook, crateLoot, cleanItem, rated, survives } from './items.js';
import { presetSkin, randomSkin, PRESET_NAMES, loadSkin, safeSkinURL } from './skins.js';
import { mulberry, clamp, hash3, lerp } from './noise.js';
import { combat } from './combat.js';
import { bots } from './bots.js';
import { player } from './player.js';
import { arsenal } from './arsenal.js';
import { enchants } from './enchants.js'; import { weapons, rayFx } from './weapons.js'; import { supers } from './supers.js'; import { customs } from './customs.js'; import { shots, shotWarm } from './shots.js';
import { monsters, MOBS, mobSkin } from './monsters.js';
import { travel } from './travel.js'; import { DIM, dimOf, gravAt } from './biomes.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const num = (v, a, b, d = 0) => (Number.isFinite(v) ? clamp(v, a, b) : d);
const vec = (a, m = 1e5) => V(num(a?.[0], -m, m), num(a?.[1], -m, m), num(a?.[2], -m, m));
const r2 = (v) => Math.round(v * 100) / 100;
export const WIN = 25, MAXHP = 100, an = (n) => (/^[AEIOU]/.test(n) ? 'An ' : 'A ') + n;
const BOT_NAMES = ['Pixel', 'Grumble', 'Nova', 'Biscuit', 'Vex', 'Turnip', 'Echo', 'Maple', 'Rusty', 'Zigzag', 'Cobalt', 'Waffles', 'Sable', 'Pogo', 'Juno', 'Brick', 'Mango', 'Static'];
const F = { G: 1, SN: 2, SW: 4, CL: 8, RAG: 16, DEAD: 32, GHOST: 64, VENOM: 1024, FLY: 128, PROT: 256, STUN: 512, JET: 2048 };

/** Radius around the arena where players appear. Bots cannot hurt anyone in here. */
export const SPAWN_R = 42;

export class Actor {
  constructor(g, id, name, skin, o = {}) {
    Object.assign(this, { g, id, name, skin, owner: o.owner ?? id, bot: !!o.bot, mine: !!o.mine, pos: V(), vel: V(), yaw: 0, pitch: 0, r: 0.3, h: 1.8, ground: false, hp: MAXHP, maxHp: MAXHP, armour: [null, null, null, null], held: null, buffs: {}, burn: 0, venom: 0, slow: 0, stun: 0, ragT: 0, dead: false, protect: 2.5, kills: 0, deaths: 0, draw: 0, tgt: null, lastHit: null, lastHitT: 0, jumps: 0, stepD: 0, cds: {}, air: 0, E: {}, size: 1, sp: 1 }); if (o.mob) { const K = MOBS[o.mob]; Object.assign(this, { mob: o.mob, size: K.size, sp: K.sp, baseHp: K.hp, heavy: !!K.heavy, r: 0.3 * K.size, h: 1.8 * K.size }); }
    this.ch = this.makeChar(); this.hold = 'none';
  }
  makeChar() { const c = new Character(this.g.scene, this.skin, this.name, { noTag: this === this.g.me || this.local, scale: this.size }); return c; }
  get eye() { return V(this.pos.x, this.pos.y + (this.sneak ? 1.35 : 1.62) * this.size, this.pos.z); }
  get center() { const h = this.ch.rag?.hips; return h ? V(h.x, h.y, h.z) : V(this.pos.x, this.pos.y + 0.95 * this.size, this.pos.z); }
  get dir() { const c = Math.cos(this.pitch); return V(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }
  setHeld(i) {
    const k = itemKey(i); if (k === this.heldKey) return; this.heldKey = k; this.held = i; this.hold = holdPose(i); this.draw = 0;
    const mkm = () => { const m = itemMesh(i); m.userData.u.uEnt = this.ch.u.uEnt; return m; }; this.ch.setItem(i ? mkm() : null, i && ITEMS[i.id].dual ? mkm() : null);
  }
  setArmour(a) { this.armour = a; this.E = {}; for (const i of a) for (const k in i?.e ?? {}) this.E[k] = (this.E[k] ?? 0) + i.e[k]; this.ch.setArmour(a.map(armourLook)); const old = this.maxHp; this.maxHp = (this.baseHp ?? MAXHP) + a.reduce((s, i) => s + (ITEMS[i?.id]?.mat === 'bone' ? 10 : 0), 0); if (this.hp > this.maxHp || this.hp === old) this.hp = this.maxHp; }
  /** Levels of an enchantment on all worn armour together. Counts up to IV. */
  sumE(k) { return Math.min(4, this.E[k] ?? 0); }
  get defense() { let d = 0; for (const i of this.armour) if (i) d += ITEMS[i.id].arm * RAR[i.r].m; return 1 - (1 - 15 / (15 + d)); }
  get speed() { const h = this.held; return (1 + this.sumE('trail') * 0.12 + this.armour.reduce((n, i) => n + (ITEMS[i?.id]?.mat === 'mythril'), 0) * 0.05 + ench(h, 'quick') * 0.2 + (h && ITEMS[h.id].k !== 'armour' ? matOf(h)?.speed ?? 0 : 0) + (this.buffs.speed > 0 ? 0.35 : 0) + (this.E.adrenal && this.hp < this.maxHp * 0.4 ? this.sumE('adrenal') * 0.25 : 0)) * (this.buffs.rush > 0 ? 5 : 1) * this.sp * (this.slow > 0 ? 0.55 : 1); }
}

export class Game {
  constructor(o) {
    Object.assign(this, o); this.scene = this.R.scene; this.actors = new Map(); this.corpses = []; this.proj = []; this.drops = new Map(); this.timers = []; this.nid = 1; this.time = 0.3; this.sendT = 0; this.over = 0; this.supplyT = 170; this.crateT = 45; this.crates = []; this.beams = new Map(); this.haze = [0.6, 0.7, 0.8, 0];
  }
  get host() { return this.net.isHost; }
  /** cfg: {seed, name, skin, bots, diff, creative, save, welcome} */
  start(cfg) {
    this.cfg = cfg; this.creative = cfg.creative; this.world = new World(this.scene, this.mats, cfg.seed); this.fx.world = this.world; this.time = cfg.time ?? 0.3;
    if (cfg.edits) this.world.loadEdits(cfg.edits);
    const id = cfg.id ?? 1; this.me = { local: true }; const me = new Actor(this, id, cfg.name, cfg.skin, { mine: true }); this.me = me; if (me.ch.tag) me.ch.hideTag = true; this.actors.set(id, me);
    this.initPlayer(cfg.save); this.bindNet();
    if (cfg.save?.pos) { me.pos.set(...cfg.save.pos); if (dimOf(me.pos.x)) me.settle = 2; } else this.place(me);
    if (this.host) for (let i = 0; i < cfg.bots; i++) this.addBot();
    if (cfg.welcome) this.readWelcome(cfg.welcome); this.warmUp();
  }
  /** Draw one tiny copy of everything that can suddenly appear, while the world still loads. The graphics programs stay ready, so the first drop, beam or explosion does not freeze the game. */
  warmUp() {
    const g = new THREE.Group(), h = new THREE.Group(), is = (f) => Object.keys(ITEMS).find((k) => ITEMS[k].k === 'block' && f(BLOCKS[ITEMS[k].block])), cross = (b) => b.shape === SHAPE.CROSS || b.shape === SHAPE.TORCH, tiny = (to, m, l = 0) => { m.frustumCulled = false; m.scale.setScalar(1e-4); m.layers.set(l); to.add(m); };
    for (const id of ['cobble', 'pick_wood', 'torch', is((b) => b.pass === 'cut' && !cross(b)), is((b) => b.light > 8 && !cross(b))]) if (ITEMS[id]) { const i = { id, n: 1, r: 0, e: null }, m = itemMesh(i); m.castShadow = true; tiny(g, m); tiny(h, itemMesh(i)); }
    const box = new THREE.BoxGeometry(1, 1, 1); for (const k of ['solid', 'cut', 'trans', 'water']) if (this.mats[k]?.isMaterial) { const m = new THREE.Mesh(box, this.mats[k]); m.receiveShadow = k !== 'water'; tiny(g, m, k === 'water' || k === 'trans' ? 1 : 0); } tiny(g, new THREE.Mesh(this.fx.beamGeo, this.fx.beamMat([0, 0, 0], 0)), 1);
    for (const m of shotWarm()) tiny(g, m); g.position.copy(this.me.pos); h.position.z = -1; this.scene.add(g); this.R.vm.add(h); this.warm = [g, h]; this.after(4, () => { g.visible = h.visible = false; });
  }
  dispose() { this.disposed = true; if (this.warm) { this.scene.remove(this.warm[0]); this.R.vm.remove(this.warm[1]); this.warm.forEach((g) => g.traverse((o) => { if (o.userData.u) o.material.dispose(); })); } for (const a of this.actors.values()) a.ch.dispose(); this.corpses.forEach((c) => c.ch.dispose()); for (const d of this.drops.values()) this.freeDrop(d); this.freeShots(); this.beams.forEach((b) => this.scene.remove(b)); this.orbs?.forEach((o) => this.freeOrb(o)); this.sups?.forEach((s) => this.freeSup(s)); this.fx.nums.forEach((n) => n.el.remove()); this.fx.nums = []; this.ghost && this.scene.remove(this.ghost); this.crack && this.scene.remove(this.crack); this.outline && this.scene.remove(this.outline); this.endPlayer(); this.world.dispose(); this.net.on = {}; }
  after(t, f) { this.timers.push({ t, f }); }

  // ---- spawning ----
  place(a) {
    for (let k = 0; k < 40; k++) { const q = Math.random() * 6.283, d = 21 + Math.random() * 15, x = Math.cos(q) * d, z = Math.sin(q) * d, y = this.world.top(x, z); if (y <= SEA - 1 && k < 38) continue; if (this.world.loaded(x, z) && (this.world.get(Math.floor(x), y + 1, Math.floor(z)) === B.water)) continue; a.pos.set(Math.floor(x) + 0.5, y + 1.05, Math.floor(z) + 0.5); break; }
    a.vel.set(0, 0, 0); a.yaw = Math.atan2(a.pos.x, a.pos.z); a.fallV = 0;
  }
  /** The same column can be far away: keep helpers from crossing realms. */
  sameDim(a, b) { return dimOf(a.pos.x) === dimOf(b.pos.x); }
  inSpawn(a) { return Math.hypot(a.pos.x, a.pos.z) < SPAWN_R; }
  addBot() {
    if (!this.host) return; const used = new Set([...this.actors.values()].map((a) => a.name)), name = BOT_NAMES.filter((n) => !used.has(n))[(Math.random() * 99) % Math.max(1, BOT_NAMES.length - used.size) | 0] ?? 'Bot' + this.nid;
    const seed = (Math.random() * 1e9) | 0, id = 1000 + this.nid++, a = new Actor(this, id, name, this.botSkin(seed), { bot: true, owner: this.me.id, mine: true }); a.skinSeed = seed; this.actors.set(id, a); this.initBot(a); this.place(a); this.tell({ t: 'add', a: this.pack(a) }); return a;
  }
  botSkin(seed) { return seed % 3 ? randomSkin(seed) : presetSkin(PRESET_NAMES[seed % PRESET_NAMES.length]); }
  remove(id) { const a = this.actors.get(id); if (!a || a === this.me) return; if (a.mob && a.ch.rag) { if (a.ch.tag) a.ch.hideTag = true; this.corpses.push({ ch: a.ch, t: 4 }); while (this.corpses.length > 7) this.corpses.shift().ch.dispose(); } else a.ch.dispose(); this.actors.delete(id); if (!a.mob) this.ui.scores(); }
  pack(a) { return { id: a.id, n: a.name, b: a.bot ? 1 : 0, mb: a.mob, o: a.owner, s: a.bot ? a.skinSeed : a.skinURL ?? null, p: a.pos.toArray().map(r2), h: a.held, ar: a.armour, hp: a.hp, k: a.kills, d: a.deaths, x: a.dead ? 1 : 0 }; }
  async unpack(d) {
    if (!d || !Number.isInteger(d.id) || d.id === this.me.id || this.actors.has(d.id)) return; const seed = d.s | 0, mob = d.b && typeof d.mb === 'string' && Object.hasOwn(MOBS, d.mb) ? d.mb : null;
    const a = new Actor(this, d.id, mob ? MOBS[mob].n : String(d.n ?? 'Player').slice(0, 16), mob ? mobSkin(mob) : d.b ? this.botSkin(Math.abs(seed)) : presetSkin('Ranger'), { bot: !!d.b, owner: d.o, mob }); this.actors.set(d.id, a); a.pos.copy(vec(d.p)); a.skinSeed = seed; a.kills = d.k | 0; a.deaths = d.d | 0; a.hp = num(d.hp, 0, 900, 100); this.gear(a, d.h, d.ar); if (mob && !a.held && MOBS[mob].hold) a.hold = MOBS[mob].hold; if (d.x) a.dead = true; this.ui.scores();
    if (!d.b && safeSkinURL(d.s)) { a.skinURL = d.s; loadSkin(d.s).then((c) => { a.skin = c; a.ch.setSkin(c); }).catch(() => {}); } return a;
  }
  gear(a, h, ar) { a.setHeld(cleanItem(h)); a.setArmour([0, 1, 2, 3].map((i) => { const q = cleanItem(ar?.[i]); return q && ITEMS[q.id].slot === i ? q : null; })); }
  sendGear(a) { this.tell({ t: 'gear', id: a.id, h: a.held, ar: a.armour }); }

  // ---- network ----
  tell(m) { if (this.net.online) this.net.send(m); }
  hello() { return { t: 'hello', n: this.cfg.name, s: this.cfg.skinURL }; }
  bindNet() {
    this.net.on = {
      join: (pid, m) => { const d = { id: pid, n: String(m.n ?? 'Player').slice(0, 16), o: pid, s: safeSkinURL(m.s) ? m.s : null, p: [0, 60, 0], hp: 100 };
        this.net.send({ t: 'welcome', id: pid, hid: this.me.id, seed: this.world.seed, time: this.time, creative: this.creative, edits: this.world.packEdits(), a: [...this.actors.values()].map((a) => this.pack(a)), dr: [...this.drops.values()].map((q) => [q.id, q.item, q.pos.toArray()]) }, pid); this.net.send({ t: 'add', a: d }, null, pid); this.unpack(d); this.ui.feed([[d.n, '#9fe0ff'], [' joined the fight']]); },
      leave: (pid) => { const a = this.actors.get(pid); if (!a) return; this.ui.feed([[a.name, '#9fe0ff'], [' left']]); this.remove(pid); this.tell({ t: 'rm', id: pid }); },
      data: (m, from) => { try { this.recv(m, from); } catch (e) { console.warn('bad packet', m?.t, e); } },
      lost: () => this.migrate(),
    };
  }
  readWelcome(w) {
    this.hid = w.hid | 0;
    this.time = num(w.time, 0, 1, 0.3); for (const a of w.a ?? []) this.unpack(a); for (const [id, it, p] of w.dr ?? []) this.addDrop(id, cleanItem(it), vec(p), V()); this.sendGear(this.me);
  }
  /** Host left: the lowest id takes over the same room code, everyone else reconnects to it. */
  async migrate() {
    const code = this.net.code, old = [...this.actors.values()].filter((a) => !a.bot && a.id === this.hostId()); this.ui.toast('Host left. Moving the match to a new host…');
    const humans = [...this.actors.values()].filter((a) => !a.bot && a.id !== this.hostId()).map((a) => a.id).sort((a, b) => a - b), rank = humans.indexOf(this.me.id); old.forEach((a) => this.remove(a.id)); this.net.role = 'solo';
    const sleep = (t) => new Promise((r) => setTimeout(r, t));
    const takeOver = () => { for (const a of [...this.actors.values()]) { if (a.bot) { a.owner = this.me.id; a.mine = true; a.tgt = null; if (!a.ai) this.initBot(a, true); } else if (a !== this.me) this.remove(a.id); } this.net.nextId = Math.max(this.me.id, ...[...this.actors.keys()].filter((k) => k < 1000)) + 1; this.nid += 500; };
    await sleep(600 + rank * 3500);
    for (let k = 0; k < 6 && !this.disposed; k++) {
      if (rank > 0 || k > 2) try { const w = await this.net.join(code, this.hello(), 7000); for (const a of [...this.actors.values()]) if (a !== this.me) this.remove(a.id); for (const d of [...this.drops.values()]) this.gone(d.id); this.actors.delete(this.me.id); this.me.id = this.me.owner = w.id; this.actors.set(w.id, this.me); this.world.loadEdits(w.edits ?? []); this.readWelcome(w); this.ui.toast('Reconnected.'); return; } catch {}
      if (this.disposed) return; try { await this.net.hostRoom(code); takeOver(); this.ui.toast('You are now hosting this match.'); return; } catch {} await sleep(1500);
    }
    if (!this.disposed) { takeOver(); this.ui.toast('Could not reconnect. Continuing offline with the bots.'); }
  }
  hostId() { return this.hid ?? 1; }
  recv(m, from) {
    const host = this.net.role === 'host', A = (id) => this.actors.get(id), own = (id) => { const a = A(id); return a && !a.mine && (!host || a.owner === from) ? a : null; };
    const relay = () => { if (host) this.net.send(m, null, from); };
    switch (m.t) {
      case 'st': if (!host) return; if (Array.isArray(m.a) && own(m.a[0])) this.readState(m.a); return;
      case 'sn': if (host) return; this.time = num(m.tm, 0, 1, this.time); for (const s of m.a) if (A(s[0]) && !A(s[0]).mine) this.readState(s); return;
      case 'add': if (!host) this.unpack(m.a); return; case 'rm': if (!host) this.remove(m.id); return;
      case 'gear': { const a = own(m.id); if (a) { this.gear(a, m.h, m.ar); relay(); } return; }
      case 'ed': if (Array.isArray(m.l) && m.l.length <= 6000) { this.applyEdits(m.l, m.q); relay(); } return;
      case 'hit': { const a = A(m.id); if (!a) return; if (host) m.by = A(m.by)?.owner === from ? m.by : from; if (a.mine) this.hurt(a, A(m.by), num(m.d, 0, 160), vec(m.k, 70), m.o ?? {}); else if (host) this.net.send(m, a.owner); return; }
      case 'hurt': { const a = own(m.id); if (a) { a.hp = num(m.hp, 0, 900); this.hurtFx(a, A(m.by), num(m.d, 0, 900), vec(m.k, 70), m.c); relay(); } return; }
      case 'rag': { const a = own(m.id); if (a) { this.doRag(a, vec(m.k, 70), num(m.d, 0, 9), num(m.h, 0, 1, 0.7)); relay(); } return; }
      case 'die': { const a = own(m.id); if (a) { this.died(a, A(m.by), vec(m.k, 70), String(m.w ?? '').slice(0, 40)); relay(); } return; }
      case 'spawn': { const a = own(m.id); if (a) { this.revive(a, vec(m.p)); relay(); } return; }
      case 'sw': { const a = own(m.id); if (a) { a.ch.doSwing(String(m.k), num(m.d, 0.1, 2, 0.3)); if (m.s) this.slashFx(a, m.k); relay(); } return; }
      case 'em': { const a = own(m.id); if (a && Object.hasOwn(EMOTES, m.n)) { a.ch.playEmote(m.n); relay(); } return; }
      case 'proj': { const a = A(m.by); if (a && (!host || a.owner === from)) { this.addProj(m.k, a, vec(m.p), vec(m.v, 120), { c: m.c, look: m.y, it: typeof m.w === 'string' && Object.hasOwn(ITEMS, m.w) ? { id: m.w, r: num(m.r, 0, 4) | 0 } : undefined, pierce: num(m.e, 0, 99) | 0, quiet: m.q === 1, block: num(m.b, 0, NB - 1), aoe: num(m.o, 0, 12), ghost: m.g === 1, big: num(m.s, 0.3, 4, 1), g: num(m.h, 0, 2, 1), bounce: num(m.n, 0, 6) | 0, off: num(m.f, -2, 2) }, false); relay(); } return; }
      case 'boom': this.boomFx(vec(m.p), num(m.r, 0, 12), m.c); relay(); return;
      case 'fx': this.playFx(m); relay(); return;
      case 'imp': { const a = A(m.id); if (a?.mine) this.impulse(a, vec(m.k, 70), m.s); else if (host && a) this.net.send(m, a.owner); return; }
      case 'tp': { const a = A(m.id); if (a?.mine) this.warp(a, vec(m.p)); else if (host && a) this.net.send(m, a.owner); return; }
      case 'rdrop': if (host) { const i = cleanItem(m.i); if (i) this.spawnDrop(i, vec(m.p), vec(m.v, 20)); } return;
      case 'drop': if (!host) { const i = cleanItem(m.i); if (i) this.addDrop(m.id, i, vec(m.p), vec(m.v, 20)); } return;
      case 'take': if (host) this.grant(m.id, from); return;
      case 'gone': if (!host) this.gone(m.id, m.by); return;
      case 'open': if (host) this.openCrate(m.x | 0, m.y | 0, m.z | 0); return;
      case 'sc': if (!host) { for (const [id, k, d] of m.l) { const a = A(id); if (a) { a.kills = k | 0; a.deaths = d | 0; } } this.ui.scores(); } return;
      case 'win': if (!host) this.winFx(A(m.id)); return;
      case 'chat': { const a = host ? A(from) : A(m.id); if (a) { m.id = a.id; m.s = String(m.s).slice(0, 120); this.ui.chat(a.name, m.s); relay(); } return; }
      case 'supply': if (!host) this.supplyFx(m.x | 0, m.y | 0, m.z | 0); return;
      case 'boss': if (!host && Object.hasOwn(MOBS, m.k)) { this.ui.toast(`${an(MOBS[m.k].n)} has appeared!`); this.audio.play('horn'); } return;
      case 'dj': { const a = own(m.id); if (a) { this.airJump(a); relay(); } return; }
      case 'mine': { const a = own(m.id); if (a) { a.ch.doSwing('mine', 0.3); relay(); } return; }
    }
  }
  state(a) { const f = (a.ground ? F.G : 0) | (a.sneak ? F.SN : 0) | (a.swim ? F.SW : 0) | (a.climb ? F.CL : 0) | (a.ch.rag ? F.RAG : 0) | (a.dead ? F.DEAD : 0) | (a.fly ? F.FLY : 0) | (a.protect > 0 ? F.PROT : 0) | (a.stun > 0 ? F.STUN : 0) | (a.inv ? F.GHOST : 0) | (a.venom > 0 ? F.VENOM : 0) | (a.jetting ? F.JET : 0); return [a.id, r2(a.pos.x), r2(a.pos.y), r2(a.pos.z), r2(a.vel.x), r2(a.vel.y), r2(a.vel.z), r2(a.yaw), r2(a.pitch), f, Math.round(a.hp), a.maxHp, r2(a.draw)]; }
  readState(s) {
    const a = this.actors.get(s[0]); if (!a) return; for (let i = 0; i < 13; i++) if (!Number.isFinite(s[i])) return; const f = s[9]; a.raw = s;
    a.tgt = { p: V(s[1], s[2], s[3]), v: V(s[4], s[5], s[6]), yaw: s[7], pitch: s[8] }; a.ground = !!(f & F.G); a.sneak = !!(f & F.SN); a.swim = !!(f & F.SW); a.climb = !!(f & F.CL); a.fly = !!(f & F.FLY); a.protect = f & F.PROT ? 1 : 0; a.stun = f & F.STUN ? 0.3 : 0; a.inv = !!(f & F.GHOST); a.venom = f & F.VENOM ? 0.3 : 0; a.jetting = !!(f & F.JET); a.hp = s[10]; a.maxHp = s[11]; a.draw = s[12];
    if (a.pos.distanceTo(a.tgt.p) > 9) a.pos.copy(a.tgt.p); const now = performance.now();
    if (f & F.RAG && !a.ch.rag && now - (a.ragEnd ?? 0) > 400) this.doRag(a, V(), 3, 0.7); if (!(f & F.RAG) && a.ch.rag && !a.dead && now - (a.ragStart ?? 0) > 400) { a.ch.endRagdoll(); a.ragEnd = now; a.pos.copy(a.tgt.p); }
  }
  netTick(dt) {
    if (!this.net.online) return; if ((this.sendT -= dt) > 0) return; this.sendT = 1 / 15;
    if (this.net.role === 'host') this.net.send({ t: 'sn', tm: this.time, a: [...this.actors.values()].map((a) => (a.mine ? this.state(a) : a.raw)).filter(Boolean) }); else this.net.send({ t: 'st', a: this.state(this.me) });
    if ((this.pr = (this.pr ?? 0) + 1) % 30 === 0) this.net.prune();
  }

  // ---- world edits ----
  /** list: flat [x,y,z,id,...]. quiet: skip break particles. */
  applyEdits(l, quiet) {
    const few = l.length < 260; let snd = null;
    for (let i = 0; i + 3 < l.length; i += 4) { const x = l[i] | 0, y = l[i + 1] | 0, z = l[i + 2] | 0, id = l[i + 3] | 0, old = this.world.set(x, y, z, id); if (old < 0) continue;
      if (few && !quiet && old && !id && BLOCKS[old].hard < 1e9) { this.fx.blockBreak(x, y, z, old, l.length > 60 ? 4 : 12); snd = ['break:' + BLOCKS[old].snd, x, y, z]; } else if (id && !quiet && id !== B.water) snd = ['dig:' + BLOCKS[id].snd, x, y, z];
      if (this.beams.size && !id) this.dropBeam(`${x},${y},${z}`); }
    if (snd) this.audio.play(snd[0], { x: snd[1], y: snd[2], z: snd[3] });
  }
  edit(l, quiet = false) {
    if (!l.length) return; const wet = []; this.applyEdits(l, quiet); for (let i = 0; i < l.length; i += 4) if (!l[i + 3]) wet.push([l[i], l[i + 1], l[i + 2]], [l[i], l[i + 1] + 1, l[i + 2]]); if (wet.length < 300) for (const q of this.world.flood(wet)) l.push(...q); this.tell({ t: 'ed', l, q: quiet ? 1 : 0 });
  }

  // ---- damage ----
  hit(by, a, d, k, o = {}) {
    if (!a || a.dead || a === by) return; if (by === this.me) this.fightT = this.now; k.x = num(k.x, -70, 70); if (a.mine) this.hurt(a, by, d, k, o); else this.tell({ t: 'hit', id: a.id, by: by?.id ?? 0, d: r2(d), k: k.toArray().map(r2), o });
  }
  hurt(a, by, d, k, o) {
    if (a.dead || a.protect > 0 || (by?.mob && a.mob)) return; if (a.mob && MOBS[a.mob].realm === -1 && (o.w === 'lava' || o.w === 'fire')) { a.burn = 0; return; } if (by?.bot && (this.inSpawn(a) || this.inSpawn(by))) return; if (by && by !== a && (a === this.me || by === this.me)) this.fightT = this.now; if (this.armourSaves(a, by, d, o) || (a === this.me && this.creative && by)) return; const st = a.sneak && a.ground ? a.sumE('statue') : 0; if (st && !o.true) { d *= 1 - Math.min(0.85, 0.15 + st * 0.2); k = V(); o = { ...o, rag: 0 }; this.proc(a, 'statue'); } if (a.E.adrenal && a.hp < a.maxHp * 0.4) d *= 1 - a.sumE('adrenal') * 0.15; if (o.far) a.farT = this.now + (o.far > 1 ? 7 : 3.5); if (o.far) a.farK = o.far > 1 ? 2 : 1; if (a.heavy && !o.grav) { k = k.clone().multiplyScalar(0.3); o = { ...o, rag: k.length() > 9 ? 1 : 0 }; } a.comboN = 0; if (by?.buffs.power > 0) d *= 1.35; if (by && a.curseT > this.now) d *= 1 + a.curseK; if (a.E.lavask && (o.w === 'fire' || o.w === 'lava')) { a.burn = 0; return; } if (!o.true) d *= a.defense; if (by?.bot) d *= [0.5, 0.75, 1][this.cfg.diff]; if (a.buffs.stone > 0) d *= 0.65;
    const ob = a.armour.reduce((n, i) => n + (ITEMS[i?.id]?.mat === 'obsidian'), 0); const rb = o.w === 'fire' || o.w === 'lava' ? a.armour.reduce((n, i) => n + ['ruby', 'hellsteel'].includes(ITEMS[i?.id]?.mat), 0) : 0; if (rb) { d *= 1 - rb * 0.25; if (d <= 0) return; } if (ob && (o.blast || o.w === 'boom' || o.w === 'fire' || o.w === 'lava')) d *= 1 - ob * 0.18; const gd = o.true ? 0 : this.guarded(a, by); if (gd && !o.thorn) { d *= 1 - gd; k.multiplyScalar(1 - gd * 0.7); if (o.rag) o = { ...o, rag: 0 }; this.audio.play('stick', a.center); const e = a.eye.addScaledVector(a.dir, 0.6); this.fxAll({ k: 'ring', p: [e.x, e.y - 0.4, e.z], s: 0.8, c: [0.7, 0.85, 1] }); }
    a.hp -= d; if (by && by !== a) { a.lastHit = by.id; a.lastHitT = 8; if (a.ai) { a.ai.angry = 6; a.ai.calm = 0; if (a.ai.target !== by && !this.inSpawn(a)) { a.ai.target = by; a.ai.react = 0.3 + Math.random() * 0.7; } } }
    if (o.fire) a.burn = Math.max(a.burn, o.fire); if (o.frost) { a.slow = Math.max(a.slow, o.frost); } if (o.venom) a.venom = Math.max(a.venom, o.venom); if (o.stun) a.stun = Math.max(a.stun, o.stun); if (o.dizzy || o.float || o.disarm || o.curse) this.suffer(a, k, o); { const l = a.sumE('decoy'); if (l && by && by !== a && a.hp > 0 && a.hp < a.maxHp * 0.5 && !(a.decoyT > this.now)) { a.decoyT = this.now + Math.max(12, 40 - l * 10); this.decoy(a, l); } }
    if (a.hp <= 0 && this.cheatDeath(a, o.w)) k = V(); const big = k.length(); this.tell({ t: 'hurt', id: a.id, by: by?.id ?? 0, d: r2(d), k: k.toArray().map(r2), hp: r2(Math.max(0, a.hp)), c: o.crit ? 1 : 0 }); this.hurtFx(a, by, d, k, o.crit);
    if (a === this.me) { this.R.fx.hurt = Math.min(1, this.R.fx.hurt + 0.25 + d * 0.02); this.fx.shake = Math.max(this.fx.shake, Math.min(0.5, d * 0.02)); this.hurtDir = by ? Math.atan2(by.pos.x - a.pos.x, by.pos.z - a.pos.z) : null; }
    if (a.hp <= 0) return this.kill(a, by ?? (a.lastHitT > 0 ? this.actors.get(a.lastHit) : null), k, o.w ?? '');
    if (o.rag || big > 15 || (d > 26 && big > 5)) this.rag(a, k, o.rag || clamp(big * 0.07, 0.9, 2.6), o.at); else this.impulse(a, k);
  }
  impulse(a, k, set) { if (a.ch.rag) { if (set) { const v = a.ch.rag.velocity(V()); a.ch.rag.push(k.x - v.x * 0.35, k.y - v.y * 0.35, k.z - v.z * 0.35); } else a.ch.rag.push(k.x, k.y, k.z); } else { a.vel.add(k); if (k.y > 1) { a.ground = false; } a.kbT = 0.25; } }
  hurtFx(a, by, d, k, crit) {
    const c = a.center; if (d >= 0.5) { this.fx.hit(c.x, c.y + 0.3, c.z, k.x, k.z, crit); this.fx.number(c.x, c.y + 1, c.z, Math.round(d * 10) / 10 + (crit ? '!' : ''), (crit ? 'crit' : '') + (a === this.me ? ' me' : by === this.me ? ' mine' : '')); a.ch.flash(1, 0.08, 0.05, 0.7); this.audio.play(crit ? 'crit' : 'hit', c); if (a === this.me) this.audio.play('hurt'); if (by === this.me) this.ui.hitmark(crit); }
    a.ch.flinch(k.x, k.z, clamp(0.5 + d * 0.05, 0.4, 2.2)); if (a.ch.rag && !a.mine) a.ch.rag.push(k.x * 0.7, k.y * 0.7, k.z * 0.7); if (by === this.me && by.held) { const s = stat(by.held); if (s.leech > 0 && !by.dead && d > 0) this.heal(by, d * s.leech); }
    if (by?.ai && by.held) { const s = stat(by.held); if (s.leech) this.heal(by, d * s.leech); }
  }
  heal(a, n) { if (a.dead || n <= 0) return; a.hp = Math.min(a.maxHp, a.hp + n); }
  rag(a, k, dur, at = 0.7) { if (a.dead) return; this.tell({ t: 'rag', id: a.id, k: k.toArray().map(r2), d: r2(dur), h: at }); this.doRag(a, k, dur, at); }
  doRag(a, k, dur, at) { a.ragT = Math.max(a.ragT, dur); a.ragStart = performance.now(); if (a.ch.rag) a.ch.rag.push(k.x * 0.8, k.y * 0.8, k.z * 0.8); else a.ch.startRagdoll(a.vel, k, at); }
  kill(a, by, k, w) { if (a.dead) return; if (by === a) by = null; const s = V().copy(k).multiplyScalar(1.5); s.y = Math.max(s.y, 3.5); this.tell({ t: 'die', id: a.id, by: by?.id ?? 0, k: s.toArray().map(r2), w }); const vo = a.sumE('volatile'), c = a.center; this.lootDeath(a, by); this.died(a, by, s, w); if (vo) this.after(0.2, () => this.explode(a.center ?? c, 3 + vo * 1.5, 30 + vo * 20, a, { self: false, w: 'boom' })); }
  died(a, by, k, w) {
    a.dead = true; a.hp = 0; a.ragT = 1e9; a.respawn = a.mob ? 0.5 : a.bot ? 3.5 + Math.random() * 3 : 4; a.burn = a.venom = 0; a.inv = false; this.doRag(a, k, 1e9, 0.75); a.ch.tint[3] = 0; const c = a.center; this.audio.play('die', c); this.fx.hit(c.x, c.y, c.z, k.x, k.z, true); if (a.ch.tag) a.ch.hideTag = true;
    const wn = ITEMS[w]?.n, rc = by?.held && by.held.id === w ? RAR[by.held.r].c : '#c9d0dc'; if (!a.mob || a.heavy || MOBS[a.mob].boss) this.ui.feed(by ? [[by.name, by === this.me ? '#ffd257' : '#fff'], [' ✕ ', '#ff6a5a'], [a.name, a === this.me ? '#ffd257' : '#fff'], ...(wn ? [[' · ' + wn, rc]] : [])] : [[a.name, a === this.me ? '#ffd257' : '#fff'], [' ' + (w === 'fall' ? 'hit the ground too hard' : w === 'lava' ? 'tried to swim in lava' : w === 'void' ? 'fell out of the world' : w === 'boom' ? 'blew up' : w === 'venom' ? 'was poisoned' : 'died')]]);
    if (by === this.me && a !== this.me) { this.audio.play('kill'); this.ui.killed(a.name); this.gainXp(a.mob ? MOBS[a.mob].xp : a.bot ? 30 : 60); if (!a.mob) this.streak = (this.streak ?? 0) + 1; if (!a.mob && this.streak > 1) this.ui.toast(`${this.streak} kill streak`); } if (a === this.me) { this.streak = 0; this.onDeath(by); }
    { const l = by?.mine && by !== a && !by.dead ? ench(by.held, 'fresh') : 0; if (l) { by.cds = {}; this.heal(by, l * 20); by.buffs.speed = Math.max(by.buffs.speed ?? 0, 5); this.fxAll({ k: 'ring', p: by.pos.toArray(), s: 2, c: [0.4, 1, 0.6], a: 'ench' }); } } if (by?.mine && by !== a && ench(by.held, 'corpse')) { const l = ench(by.held, 'corpse'), it = by.held; this.after(0.35, () => this.explode(a.center, 2.6 + l, 16 + l * 10, by, { w: it.id, self: false })); } if (by === this.me && a !== this.me && !this.creative) { const n = Math.round((a.mob ? MOBS[a.mob].coin : a.bot ? 5 : 15) * (1 + Math.min(1.5, (by.E.bounty ?? 0) * 0.5))); this.give(mk('coin', n)); this.ui.pick('coin', n); }
    if (this.host && !a.mob) { a.deaths++; if (by && by !== a && !by.mob) by.kills++; this.tell({ t: 'sc', l: [...this.actors.values()].filter((q) => !q.mob).map((q) => [q.id, q.kills, q.deaths]) }); if (by && !by.mob && by.kills >= WIN && !this.over && !this.creative) { this.tell({ t: 'win', id: by.id }); this.winFx(by); } } this.ui.scores();
    if (by?.ai && !by.mob && !a.mob && Math.random() < 0.55) this.after(0.6, () => { if (!by.dead) this.emote(by, ['Dance', 'Floss', 'Dab', 'Cheer', 'Laugh', 'Wave', 'T-Pose'][(Math.random() * 7) | 0]); });
  }
  /** Whoever dies drops everything: every stack, every weapon and the armour they wore. Only Revenge and Soulbound save an item. */
  lootDeath(a, by) {
    if (this.creative) return; const p = a.center; let out = [];
    if (a.mob) { if (!by || by.mob) return; out = this.mobLoot(a); if (!out.length) return; } else if (a.ai) { const q = a.ai; const all = [...q.bag, ...q.armour].filter(Boolean); a.kept = []; out = all.filter((i) => { const s = survives(i, i === a.held); if (s) a.kept.push(s); return !s; }); q.bag = []; q.armour = [null, null, null, null]; } else if (a === this.me) { out = this.deathLoot(); this.deathAt = { x: p.x, z: p.z, n: out.length, t: 90 }; } else return;
    if (!a.mob) { a.setHeld(null); a.setArmour([null, null, null, null]); a.hp = 0; this.sendGear(a); }
    out.forEach((i, k) => { const q = (k / Math.max(1, out.length)) * 6.28 + Math.random(), v = 1.5 + Math.random() * 3.5; this.dropItem(i, V(p.x + Math.cos(q) * 0.2, p.y + 0.2, p.z + Math.sin(q) * 0.2), V(Math.cos(q) * v, 4 + Math.random() * 4, Math.sin(q) * v)); });
  }
  winFx(a) { this.over = 10; this.ui.win(a?.name ?? 'Nobody', a === this.me); this.audio.play('level'); if (a) { for (let i = 0; i < 8; i++) this.after(i * 0.5, () => { const c = a.center, h = [[1, 0.3, 0.2], [0.3, 0.9, 1], [1, 0.85, 0.2], [0.7, 0.3, 1]][i % 4]; for (let k = 0; k < 40; k++) { const q = Math.random() * 6.28, p = Math.random() * 3.14; this.fx.glow(c.x, c.y + 7, c.z, Math.sin(p) * Math.cos(q) * 8, Math.cos(p) * 8, Math.sin(p) * Math.sin(q) * 8, h, 0.4, 1.3, -6, 0.95); } this.fx.light(c.x, c.y + 7, c.z, h.map((v) => v * 6), 20, 0.5); this.audio.play('boom', { x: c.x, y: c.y + 20, z: c.z }, 0.4); }); if (a.mine && !a.dead) this.emote(a, 'Dance'); } }
  revive(a, p) {
    if (a.ch.rag) this.corpses.push({ ch: a.ch, t: 9 }); else a.ch.dispose(); while (this.corpses.length > 7) this.corpses.shift().ch.dispose(); a.ch.setItem(null); if (a.ch.tag) { this.scene.remove(a.ch.tag); a.ch.tag = null; }
    a.ch = a.makeChar(); if (a === this.me && a.ch.tag) a.ch.hideTag = true; a.heldKey = null; a.dead = false; a.ragT = 0; a.hp = a.maxHp; a.protect = 2.5; a.burn = a.venom = a.slow = a.stun = 0; a.hist = []; a.buffs = {}; a.pos.copy(p); a.vel.set(0, 0, 0); if (a.tgt) a.tgt.p.copy(p); const h = a.held, ar = a.armour; a.held = null; a.setHeld(h); a.setArmour(ar);
    this.fx.ring(p.x, p.y + 0.1, p.z, 2.4, [0.4, 0.9, 1]); for (let i = 0; i < 24; i++) { const q = Math.random() * 6.28; this.fx.glow(p.x + Math.cos(q) * 0.6, p.y, p.z + Math.sin(q) * 0.6, 0, 2 + Math.random() * 3, 0, [0.3, 0.8, 1], 0.14, 0.8); } this.audio.play('warp', p);
  }
  respawn(a) { this.place(a); if (a.ai) this.initBot(a); else if (a === this.me && !this.creative) { this.kit(); a.setArmour([...this.arm]); this.curKey = '?'; this.select(0); } const p = a.pos.clone(); this.tell({ t: 'spawn', id: a.id, p: p.toArray().map(r2) }); this.revive(a, p); this.sendGear(a); }
  emote(a, n) { if (a.dead || a.ch.rag) return; this.tell({ t: 'em', id: a.id, n }); if (EMOTES[n].ragdoll) return this.rag(a, V(a.dir.x * 3, 2.5, a.dir.z * 3), 1.6); a.ch.playEmote(n); }
  swing(a, k, d, s = true) { a.ch.doSwing(k, d); if (s) this.slashFx(a, k); this.tell({ t: 'sw', id: a.id, k, d: r2(d), s: s ? 1 : 0 }); }
  slashFx(a, k) { const c = a.held ? rgb(RAR[a.held.r].c).map((v) => v * v) : [0.5, 0.5, 0.5], e = a.eye; this.audio.play(k === 'smash' || k === 'over' || k === 'sweep' ? 'heavy' : 'swing', e, 0.7); if (!a.held || ['mine', 'punch', 'jab', 'stab', 'thrust'].includes(k)) { if (k === 'thrust') { const d = a.dir; for (let i = 0; i < 7; i++) this.fx.glow(e.x + d.x * i * 0.5, e.y - 0.3 + d.y * i * 0.5, e.z + d.z * i * 0.5, d.x * 4, d.y * 4, d.z * 4, c, 0.2, 0.22); } return; } const d = a.dir; this.fx.slash(V(e.x + d.x * 0.5, e.y - 0.35 + d.y * 0.4, e.z + d.z * 0.5), a.yaw, a.pitch, c, k, stat(a.held).reach * 0.72); }

  // ---- drops ----
  dropItem(item, p, v) { if (this.host) this.spawnDrop(item, p, v); else this.tell({ t: 'rdrop', i: item, p: p.toArray().map(r2), v: v.toArray().map(r2) }); }
  spawnDrop(item, p, v) { const id = this.nid++; this.tell({ t: 'drop', id, i: item, p: p.toArray().map(r2), v: v.toArray().map(r2) }); this.addDrop(id, item, p, v); }
  addDrop(id, item, p, v) {
    if (!item) return; const m = itemMesh(item), rare = rated(item.id) && item.r > 0; m.scale.setScalar(m.userData.size); this.scene.add(m); m.castShadow = true; if (m.userData.sprite) m.geometry.boundingSphere ?? m.geometry.computeBoundingSphere();
    const d = { id, item, m, pos: p.clone(), vel: v.clone(), r: 0.14, h: 0.3, ground: false, t: 0, beam: null, rare, worth: rated(item.id) ? item.r + 1 : 0 }; if (rare) { const c = rgb(RAR[item.r].c).map((q) => q * q); d.beam = this.fx.beam(p.x, p.y, p.z, c, 2 + item.r * 2.2, 0.07 + item.r * 0.025, 0.35 + item.r * 0.13); d.c = c; } this.drops.set(id, d); if (this.drops.size > 220 && this.host) { let o = null; for (const q of this.drops.values()) if (q !== d && (!o || q.worth < o.worth)) o = q; if (o) { this.tell({ t: 'gone', id: o.id }); this.gone(o.id); } }
  }
  freeDrop(d) { this.scene.remove(d.m); d.m.material.dispose(); if (d.beam) { this.scene.remove(d.beam); d.beam.material.dispose(); } }
  gone(id, by) { const d = this.drops.get(id); if (!d) return; this.drops.delete(id); this.freeDrop(d); if (by === this.me.id) { const left = this.give(d.item); this.audio.play(d.rare ? 'loot' : 'pickup', null, d.rare ? d.item.r / 2 : 1); if (d.rare) this.ui.got(d.item); if (left) this.dropItem(left, this.me.center, V(0, 3, 0)); } }
  grant(id, by) { const d = this.drops.get(id); if (!d) return; const a = this.actors.get(by); if (!a || a.pos.distanceTo(d.pos) > 7) return; this.tell({ t: 'gone', id, by }); this.gone(id, by); }
  updateDrops(dt) {
    const me = this.me; this.magR = me.E.magnet ? 4 + me.sumE('magnet') * 4 : 2.6; for (const d of this.drops.values()) {
      d.t += dt; const far = d.pos.distanceToSquared(me.pos) > 2200; d.m.visible = !far; if (d.beam) d.beam.visible = !far || d.item.r > 2; if (d.rest > 0) d.rest -= dt; else { if (d.rest !== undefined) { d.rest = undefined; d.still = 0; } d.vel.y -= 20 * gravAt(d.pos.x) * dt; if (!this.world.loaded(d.pos.x, d.pos.z)) d.vel.y = 0; const wet = this.world.get(Math.floor(d.pos.x), Math.floor(d.pos.y), Math.floor(d.pos.z)) === B.water; if (wet) { d.vel.y += 26 * dt; d.vel.multiplyScalar(0.96); } moveBody(this.world, d, dt, 0); if (d.ground) { d.vel.x *= 0.8; d.vel.z *= 0.8; if ((d.still = (d.still ?? 0) + dt) > 0.6) d.rest = 0.5 + Math.random() * 0.3; } }
      const mg = this.magR ??= 2.6, c = V(me.pos.x, me.pos.y + 0.8, me.pos.z), D = c.distanceTo(d.pos); if (!me.dead && d.t > 0.7 && D < mg && !(d.t < 3 && this.tossed?.some((q) => q.until > this.now && q.id === d.item.id && q.r === d.item.r)) && this.canTake(d.item)) { d.rest = undefined; d.still = 0; d.vel.add(c.sub(d.pos).normalize().multiplyScalar(dt * 60)); if (D < 1.15 && !(d.ask > this.now)) { d.ask = this.now + 1; if (this.host) this.grant(d.id, me.id); else this.tell({ t: 'take', id: d.id }); } }
      const b = Math.sin(d.t * 2.4) * 0.06 + 0.16, l = this.world.light(d.pos.x, d.pos.y + 0.3, d.pos.z), s = d.m.userData.size; d.m.userData.u.uEnt.value.set(l[0], l[1]); if (d.m.userData.sprite) { const a = d.t * 1.6; d.m.rotation.set(0, a, 0); d.m.position.set(d.pos.x - Math.cos(a) * s / 2, d.pos.y + b, d.pos.z + Math.sin(a) * s / 2); } else { d.m.rotation.set(0, d.t * 1.6, 0); d.m.position.set(d.pos.x, d.pos.y + b + 0.1, d.pos.z); }
      if (d.beam) { d.beam.position.set(d.pos.x, d.pos.y, d.pos.z); if (Math.random() < dt * (2 + d.item.r * 3)) this.fx.glow(d.pos.x + (Math.random() - 0.5) * 0.6, d.pos.y, d.pos.z + (Math.random() - 0.5) * 0.6, 0, 0.8 + Math.random(), 0, d.c, 0.09, 1); }
      if (this.host && (d.t > (d.worth > 1 ? 180 : 80) || d.pos.y < -5)) { this.tell({ t: 'gone', id: d.id }); this.gone(d.id); }
    }
  }
  openCrate(x, y, z) {
    if (!this.host) { this.tell({ t: 'open', x, y, z }); return; } const r = CRATE[this.world.get(x, y, z)]; if (r < 0) return; this.edit([x, y, z, 0]);
    const o = crateLoot(r); for (const i of o) { const a = Math.random() * 6.28; this.spawnDrop(i, V(x + 0.5, y + 0.6, z + 0.5), V(Math.cos(a) * 2.4, 5 + Math.random() * 2, Math.sin(a) * 2.4)); } const m = { t: 'fx', k: 'crate', p: [x + 0.5, y + 0.5, z + 0.5], r }; this.tell(m); this.playFx(m);
  }
  playFx(m) {
    const p = vec(m.p), c = rgb(RAR[num(m.r, 0, 5) | 0].c).map((v) => v * v); switch (m.k) {
      case 'crate': this.fx.sparks(p.x, p.y, p.z, c, 40, 6, 0.16); this.fx.ring(p.x, p.y, p.z, 3, c); this.fx.light(p.x, p.y + 1, p.z, c.map((v) => v * 6), 12, 0.9); this.audio.play('crate', p); this.audio.play('loot', p, (m.r | 0) / 2.5); break;
      case 'cspawn': this.fx.ring(p.x, p.y - 0.4, p.z, 2.2 + m.r * 0.4, c, 0.6); this.fx.sparks(p.x, p.y, p.z, c, 16 + m.r * 8, 4, 0.13); this.fx.light(p.x, p.y + 1, p.z, c.map((v) => v * 4), 8, 0.7); this.audio.play('pad', p, 0.5); break;
      case 'ring': this.fx.ring(p.x, p.y, p.z, num(m.s, 0, 20, 4), Array.isArray(m.c) ? m.c.slice(0, 3).map((v) => num(v, 0, 9)) : c, 0.55); if (m.a) this.audio.play(String(m.a), p); break;
      case 'bolt': { const q = vec(m.q); this.fx.bolt(p, q, m.c === 1 ? [0.75, 0.3, 1] : [0.55, 0.78, 1], num(m.l, 0, 1, 0.2)); this.audio.play(m.a === 'thunder' ? 'thunder' : 'zap', q); if (m.a === 'thunder') { this.fx.shake = Math.max(this.fx.shake, 0.4 / (1 + q.distanceTo(this.me.pos) * 0.05)); this.R.fx.flash = Math.max(this.R.fx.flash, 0.22 / (1 + q.distanceTo(this.me.pos) * 0.05)); } break; }
      case 'dash': for (let i = 0; i < 16; i++) { const q = vec(m.q), t = i / 16; this.fx.glow(lerp(p.x, q.x, t), lerp(p.y, q.y, t) + Math.random(), lerp(p.z, q.z, t), 0, 0.5, 0, c, 0.3, 0.45); } this.audio.play('swing', p); break;
      case 'warp': for (let i = 0; i < 30; i++) this.fx.glow(p.x, p.y + Math.random() * 1.8, p.z, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 5, [0.2, 1, 0.75], 0.18, 0.6); this.audio.play('warp', p); break;
      case 'zone': this.addZone(String(m.z), p, num(m.s, 0, 12, 3), num(m.d, 0, 12, 4), null, null, { v: Array.isArray(m.v) ? [num(m.v[0], -20, 20), num(m.v[1], -20, 20)] : null, id: m.id | 0 }); break;
      case 'breath': { const q = vec(m.v, 1); for (let i = 0; i < 60; i++) { const s = 8 + Math.random() * 14; this.fx.glow(p.x, p.y - 0.2, p.z, q.x * s + (Math.random() - 0.5) * 7, q.y * s + (Math.random() - 0.5) * 4, q.z * s + (Math.random() - 0.5) * 7, [1, 0.3 + Math.random() * 0.4, 0.06], 0.5, 0.5, 0, 0.95); } this.fx.light(p.x + q.x * 3, p.y, p.z + q.z * 3, [9, 3.5, 0.8], 13, 0.6); this.audio.play('fire', p); break; }
      case 'ray': rayFx(this, p, vec(m.q), m, num); if (m.a) this.audio.play(String(m.a), p, 0.7); break;
      case 'flame': { const q = vec(m.v, 1); for (let i = 0; i < 11; i++) { const s = 9 + Math.random() * 7; this.fx.glow(p.x, p.y, p.z, q.x * s + (Math.random() - 0.5) * 3.4, q.y * s + (Math.random() - 0.5) * 2.4 + 0.6, q.z * s + (Math.random() - 0.5) * 3.4, [1, 0.28 + Math.random() * 0.4, 0.06], 0.34, 0.5, 2, 0.95); } this.fx.light(p.x + q.x * 3, p.y, p.z + q.z * 3, [6, 2.4, 0.5], 9, 0.25); if (m.a) this.audio.play('fire', p, 0.7); break; }
      case 'pop': { const s = num(m.s, 0.3, 8, 1); this.fx.ring(p.x, p.y, p.z, s, [0.4, 0.9, 1.2], 0.4); for (let i = 0; i < 14 + s * 6; i++) { const a = Math.random() * 6.28, b = Math.random() * 2 - 1, r = Math.sqrt(1 - b * b) * s * 0.5; this.fx.glow(p.x + Math.cos(a) * r, p.y + b * s * 0.5, p.z + Math.sin(a) * r, Math.cos(a) * 1.5, 0.8, Math.sin(a) * 1.5, [0.5, 0.9, 1], 0.14, 0.7); } this.audio.play('bubble', p); break; }
      case 'petals': for (let i = 0; i < 50; i++) { const a = Math.random() * 6.28, r = Math.random() * 4; this.fx.glow(p.x + Math.cos(a) * r, p.y + Math.random() * 0.4, p.z + Math.sin(a) * r, Math.cos(a + 1.6) * 2, 1.5 + Math.random() * 2, Math.sin(a + 1.6) * 2, i % 4 ? [1, 0.4, 0.72] : [1, 0.85, 0.4], 0.16, 1.3); } break;
      case 'sup': { const v = vec(m.v, 30); this.addSup(String(m.z), p, null, null, { v: v.toArray(), r: num(m.s, 1, 60, 10), who: this.actors.get(m.id) }); break; }
      case 'carry': this.carrySeen(m, p); break;
      case 'orb': this.addOrb(p, num(m.s, 1, 12, 5), num(m.d, 0.1, 5, 0.4)); break; case 'decoy': this.decoyFx(m.id | 0); break; case 'zend': for (const z of this.zones ?? []) if (!z.by && (z.k === 'mine' || z.k === 'sentry') && z.p.distanceTo(p) < 0.1) z.t = z.dur; break;
      case 'mob': for (let i = 0; i < 26; i++) this.fx.glow(p.x + (Math.random() - 0.5), p.y + Math.random() * 1.8, p.z + (Math.random() - 0.5), 0, 1 + Math.random(), 0, [0.35, 0.1, 0.5], 0.3, 0.9); this.audio.play(m.b ? 'thunder' : 'groan', p); break;
      case 'vortex': this.addVortex(p, null); break; case 'flare': for (let i = 0; i < 46; i++) { const a = (i / 46) * 6.28; this.fx.glow(p.x + Math.cos(a) * 0.5, p.y + 0.4, p.z + Math.sin(a) * 0.5, Math.cos(a) * 11, Math.random() * 3, Math.sin(a) * 11, [1, 0.4 + Math.random() * 0.3, 0.08], 0.5, 0.55, 0, 0.94); } this.fx.light(p.x, p.y + 1, p.z, [9, 3.5, 0.8], 14, 0.6); this.audio.play('fire', p); break;
    }
  }
  fxAll(m) { m.t = 'fx'; this.tell(m); this.playFx(m); }

  // ---- supply drops ----
  supply() { const hs = [...this.actors.values()].filter((a) => !a.bot && !dimOf(a.pos.x)); if (!hs.length) return; const h = hs[(Math.random() * hs.length) | 0]; for (let k = 0; k < 12; k++) { const a = Math.random() * 6.28, d = 14 + Math.random() * 24, x = Math.floor(h.pos.x + Math.cos(a) * d), z = Math.floor(h.pos.z + Math.sin(a) * d); if (!this.world.loaded(x, z)) continue; const y = this.world.top(x, z) + 1; if (y < SEA || y > WH - 4) continue; this.tell({ t: 'supply', x, y, z }); const q = Math.random(); this.supplyFx(x, y, z, q < 0.25 ? 2 : q < 0.8 ? 3 : q < 0.97 ? 4 : 5); return; } }
  /** Now and then a new crate appears, far from anyone and mostly down in the caves. */
  spawnCrate() {
    this.crates = this.crates.filter(([x, y, z]) => !this.world.loaded(x, z) || CRATE[this.world.get(x, y, z)] >= 0); const w = this.world; let x, y, z, odds = [0.5, 0.28, 0.14, 0.06, 0.016, 0.004];
    { if (this.crates.length > 8) return; const l = [...this.actors.values()].filter((a) => !a.dead && !a.mob && !dimOf(a.pos.x)), h = l[(Math.random() * l.length) | 0]; if (!h) return; const cave = Math.random() < 0.85; for (let k = 0; ; k++) { if (k > 30) return; const a = Math.random() * 6.28, d = 34 + Math.random() * 46; x = Math.floor(h.pos.x + Math.cos(a) * d); z = Math.floor(h.pos.z + Math.sin(a) * d); if (!w.loaded(x, z)) continue; y = w.top(x, z) + 1; if (cave) { const t = y; y = 12 + ((Math.random() * 40) | 0); let n = 0; while (n++ < 12 && !(SOLID[w.get(x, y - 1, z)] && !w.get(x, y, z))) y--; if (n >= 12 || y < 11 || y > t - 6 || w.get(x, y, z)) continue; odds = [0, 0.3, 0.36, 0.21, 0.1, 0.03]; break; } if (y > SEA && y < WH - 4 && !SOLID[w.get(x, y, z)] && w.get(x, y, z) !== B.water && CRATE[w.get(x, y - 1, z)] < 0) break; } }
    let q = Math.random(), r = 0; for (const c of odds) { if ((q -= c) < 0) break; r = Math.min(5, r + 1); } this.edit([x, y, z, CRATES[r]], true); this.crates.push([x, y, z]); this.fxAll({ k: 'cspawn', p: [x + 0.5, y + 0.5, z + 0.5], r });
  }
  supplyFx(x, y, z, r = 4) { this.ui.toast('Supply drop incoming. Follow the golden beam!'); this.audio.play('horn'); const k = `${x},${y},${z}`; this.beams.set(k, this.fx.beam(x + 0.5, y, z + 0.5, [1, 0.72, 0.15], 90, 0.6, 1)); const n = 50; for (let i = 0; i < n; i++) this.after(i * 0.05, () => { const t = i / n, py = lerp(y + 70, y, t * t); for (let j = 0; j < 3; j++) this.fx.glow(x + 0.5 + Math.random() * 0.5, py, z + 0.5, 0, 3, 0, [1, 0.6, 0.15], 0.7, 0.7); }); this.after(n * 0.05, () => { if (this.host) this.edit([x, y, z, CRATES[r]]); this.boomFx(V(x + 0.5, y, z + 0.5), 2); }); this.after(160, () => this.dropBeam(k)); }
  dropBeam(k) { const b = this.beams.get(k); if (b) { this.scene.remove(b); b.material.dispose(); this.beams.delete(k); } }

  // ---- movement of owned actors ----
  /** i: {x, z (wish direction), jump, sprint, sneak, up, down} */
  move(a, i, dt) {
    if (!Number.isFinite(i.x + i.z)) i.x = i.z = 0;
    const w = this.world, p = a.pos, v = a.vel; if (!w.loaded(p.x, p.z)) { v.set(0, 0, 0); return; }
    const G = a.G = gravAt(p.x) * (a.E.astro ? 1 - a.sumE('astro') * 0.2 : 1), S = a.size, at = (y) => w.get(Math.floor(p.x), Math.floor(y), Math.floor(p.z)), feet = at(p.y + 0.1), mid = at(p.y + 0.9), wet = feet === B.water || mid === B.water, lava = feet === B.lava || mid === B.lava; a.jetting = this.jetOn(a, i, wet || lava, dt); a.sneak = i.sneak && !a.fly && !wet && !a.jetting; a.h = (a.sneak ? 1.5 : 1.8) * S;
    if (!a.sneak && !a.mob && !w.free(p.x, p.y + 0.02, p.z, 0.29, 1.75) && w.free(p.x, p.y + 0.02, p.z, 0.29, 1.45)) { a.sneak = true; a.h = 1.5; }
    a.climb = BLOCKS[feet]?.climb || BLOCKS[mid]?.climb || (a.hitWall && (i.x || i.z) && !a.fly && (a.E.spider > 0 || (a.mob && MOBS[a.mob].climb))); a.swim = (wet || lava) && mid !== 0 && !a.ground; if (wet && !a.wasWet && v.y < -4) { this.audio.play('splash', p); this.fx.sparks(p.x, p.y + 0.5, p.z, [0.3, 0.5, 0.7], 20, 4, 0.12); } a.wasWet = wet;
    let sp = (a.sneak ? 1.9 : i.sprint ? 6.7 : 4.7) * a.speed; if (wet || lava) sp *= lava && !a.E.lavask ? 0.4 : 0.72; if (a.spinT > this.now - 0.25) sp *= 0.55; if (a.fly) sp = a.mob ? 5.6 * a.speed : i.sprint ? 22 : 11; if (a.stun > 0) sp = 0;
    const gs = BLOCKS[at(p.y - 0.3)], ac = (a.fly ? 9 : a.ground ? (gs?.slip ? 2.2 : 13) : wet ? 5 : 2.6) * (a.kbT > 0 ? 0.25 : 1), l = Math.hypot(i.x, i.z) || 1, k = 1 - Math.exp(-ac * dt), wx = l > 0.01 ? (i.x / Math.max(1, l)) * sp : 0, wz = l > 0.01 ? (i.z / Math.max(1, l)) * sp : 0;
    if (!a.jetting && (a.ground || a.fly || wet || i.x || i.z)) { const fast = !a.ground && Math.hypot(v.x, v.z) > sp * 1.15 ? 0.25 : 1; v.x += (wx - v.x) * k * fast; v.z += (wz - v.z) * k * fast; } a.kbT = Math.max(0, (a.kbT ?? 0) - dt);
    if (a.fly) { const u = a.mob ? 4.5 : a === this.me && this.gfly ? 17 : 10; v.y += ((i.jump ? u : i.sneak ? -u : 0) - v.y) * k; } else if (a.climb) { v.y = i.jump || a.hitWall ? 4 : i.sneak ? -3.4 : Math.max(v.y - 20 * G * dt, -1.2); } else if (wet || lava) { v.y += (i.jump ? 15 : i.sneak ? -12 : -4) * dt; v.y *= Math.exp(-2.6 * dt); if (i.jump && a.hitWall) v.y = 6; } else v.y -= 27 * G * dt;
    v.y = Math.max(v.y, -58); const jv = 8.8 + (a.buffs.jump > 0 ? 3.6 : 0);
    if (a.ground) a.jumps = 0; if (i.jump && !a.fly && !a.jetting && a.stun <= 0) { if (a.ground && !wet) { v.y = jv; a.ground = false; if (i.sprint) { v.x *= 1.12; v.z *= 1.12; } a.jl = 0.1; } else if (!a.jh && !wet && !a.climb && a.jl <= 0 && !(a === this.me && this.creative) && a.jumps < 1 + a.sumE('leap')) { a.jumps++; v.y = jv * 0.95; if (i.x || i.z) { v.x += (wx - v.x) * 0.6; v.z += (wz - v.z) * 0.6; } this.airJump(a); this.tell({ t: 'dj', id: a.id }); } } a.jh = i.jump; a.jl = Math.max(0, (a.jl ?? 0) - dt);
    if (a.buffs.feather > 0 && !a.fly && v.y < -6 && !a.slamming) v.y = -6; if (a.floatT > this.now && !a.fly) { v.y += 27 * G * dt + (3.4 - v.y) * Math.min(1, dt * 7); a.ground = false; a.noFall = 1; if (Math.random() < dt * 25) this.fx.glow(p.x, p.y + 0.2, p.z, 0, -1, 0, [1, 0.5, 0.8], 0.25, 0.5); } this.glide(a, i, dt); this.jet(a, i, dt); if (a.E.pound) this.poundOn(a, i, wet || lava); if (a.E.stomp && !a.ground && v.y < -4) this.stomp(a, a.sumE('stomp'));
    const was = a.ground, fall = v.y, ox = p.x, oz = p.z; a.stepped = 0;
    moveBody(w, a, dt); if (a.sneak && was && !a.ground && v.y <= 0) { const nx = p.x, nz = p.z, sup = (x, z) => !w.free(x, p.y - 0.6, z, 0.28, 0.5); if (!sup(nx, nz)) { if (sup(nx, oz)) p.z = oz; else if (sup(ox, nz)) p.x = ox; else { p.x = ox; p.z = oz; } v.x = v.z = 0; } }
    a.surfing = false; if (a.E.surf && !i.sneak && v.y <= 0.5) { const u = at(p.y - 0.12), up = at(p.y + 0.35); if ((u === B.water || u === B.lava) && up === 0) { p.y = Math.max(p.y, Math.floor(p.y - 0.12) + 1); v.y = 0; a.ground = a.surfing = true; if (Math.hypot(v.x, v.z) > 2 && Math.random() < dt * 30) this.fx.glow(p.x, p.y, p.z, (Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2, u === B.lava ? [1, 0.4, 0.1] : [0.5, 0.8, 1], 0.2, 0.4); } else if (feet === B.water && mid === 0) v.y = 5; }
    if (a === this.me && a.stepped) this.stepY = (this.stepY ?? 0) - a.stepped;
    if (!w.free(p.x, p.y + 0.01, p.z, 0.25, a.h - 0.05)) { for (let q = 0.1; q < 3; q += 0.1) if (w.free(p.x, p.y + q, p.z, 0.29, a.h)) { p.y += q; v.y = 0; break; } }
    if (a.ground && !was) { const f = -fall; if (f > 6) { a.ch.land(f); this.audio.play('step:' + (gs?.snd ?? 'stone'), p); } if (a.pounding) this.poundLand(a); if (f > (a.E.feather ? 9.5 : 15.5) && !wet && at(p.y - 0.3) !== B.jumppad && at(p.y - 0.3) !== B.hellgate) this.landed(a, f); if (a.fallSafe) { a.fallSafe = false; a.noFall = Math.min(a.noFall, 0.3); } }
    if (a.ground && at(p.y - 0.2) === B.jumppad) { v.y = 19; const d = a.dir; v.x += d.x * 5; v.z += d.z * 5; a.ground = false; a.noFall = 2.5; this.fx.ring(p.x, p.y + 0.1, p.z, 2, [0.3, 1, 0.65]); this.audio.play('pad', p); } a.noFall = Math.max(0, (a.noFall ?? 0) - dt);
    if (a.ground && !wet) { a.stepD += Math.hypot(p.x - ox, p.z - oz); if (a.stepD > 2.1) { a.stepD = 0; if (!a.sneak) { this.audio.play('step:' + (gs?.snd ?? 'stone'), p, a === this.me ? 0.6 : 0.8); if (i.sprint && gs?.id) for (let q = 0; q < 2; q++) this.fx.cube(p.x, p.y + 0.05, p.z, (Math.random() - 0.5) * 2, 1.4, (Math.random() - 0.5) * 2, this.fx.color(gs.id), 0.05, 0.5); } } }
  }
  airJump(a) { const p = a.pos; a.ch.fl = 0; this.fx.ring(p.x, p.y, p.z, 1.3, [0.5, 0.9, 1], 0.3); for (let k = 0; k < 10; k++) { const q = k * 0.628; this.fx.glow(p.x, p.y + 0.05, p.z, Math.cos(q) * 3, -1, Math.sin(q) * 3, [0.6, 0.85, 1], 0.16, 0.35); } this.audio.play('pad', p, 0.4); }
  landed(a, f) { const m = a.slamming; if (m) return; if (a.mob && !this.actors.has(a.id)) return; if (a.sumE('feather')) { if (f > 9.5) { this.proc(a, 'feather'); const r = Math.min(6, 2 + f * 0.13); for (const [b] of this.actorsNear(a.pos, r + 1, a)) { const v = b.center.sub(a.center).setY(0).normalize().multiplyScalar(9); v.y = 8; this.hit(a, b, Math.min(45, 4 + f * 1.3), v, { rag: 1, w: a.held?.id ?? '', proj: 1 }); } this.fxAll({ k: 'ring', p: [a.pos.x, a.pos.y + 0.1, a.pos.z], s: r, c: [1, 0.6, 0.25], a: 'boom' }); if (a === this.me) this.fx.shake = 0.6; } return; } const d = (f - 15) * 3.6 * (1 - a.armour.reduce((n, i) => n + (ITEMS[i?.id]?.mat === 'titanium'), 0) * 0.25); if (a.noFall > 0 || d < 1 || (a === this.me && this.creative)) return; this.hurt(a, null, d, V(0, 0, 0), { true: 1, w: 'fall' }); this.audio.play('thud', a.pos); if (f > 21 && !a.dead) this.rag(a, V(a.vel.x, 2, a.vel.z), 1.3, 0.1); }
  hazards(a, dt) {
    const w = this.world, p = a.pos, c = a.center, id = w.get(Math.floor(c.x), Math.floor(c.y), Math.floor(c.z)), un = w.get(Math.floor(p.x), Math.floor(p.y - 0.1), Math.floor(p.z)); a.hz = (a.hz ?? 0) - dt; if (id === B.water) a.burn = 0;
    if (a.hz <= 0) { a.hz = 0.5; if (id === B.lava && !a.E.lavask) { a.burn = 4; this.hurt(a, null, 9, V(), { true: 1, w: 'lava' }); } else if (BLOCKS[un]?.hurt && !a.sneak && !a.E.lavask && un !== B.lava) this.hurt(a, null, BLOCKS[un].hurt * 2, V(), { true: 1 }); if (a.burn > 0 && !a.dead) this.hurt(a, this.actors.get(a.lastHitT > 0 ? a.lastHit : -1), 2.2, V(), { true: 1, w: 'fire', thorn: 1, proj: 1 }); if (p.y < (a === this.me && dimOf(p.x) > 0 ? -60 : -12)) { a.protect = 0; this.hurt(a, null, 999, V(), { true: 1, w: 'void' }); } if (a.venom > 0 && !a.dead) this.hurt(a, this.actors.get(a.lastHitT > 0 ? a.lastHit : -1), 1.9, V(), { true: 1, w: 'venom', thorn: 1, proj: 1 }); if (!a.dead) this.armourTick(a); const rg = a.sumE('regen') * 2 + (a.buffs.regen > 0 ? 5 : 0); if (rg) this.heal(a, rg * 0.6); { const st = a.armour.reduce((n, i) => n + (ITEMS[i?.id]?.mat === 'star'), 0); if (st && !a.dead) this.heal(a, st * 0.3); } if (a.lastHitT <= 0) this.heal(a, 1.1); }
  }

  /** Simulation tick for everything in the world. */
  update(dt) {
    this.now = performance.now() / 1000; this.time = (this.time + dt / 720) % 1;
    for (const t of this.timers) t.t -= dt; const due = this.timers.filter((t) => t.t <= 0); if (due.length) { this.timers = this.timers.filter((t) => t.t > 0); for (const t of due) t.f(); } if (this.disposed) return;
    for (const a of [...this.actors.values()]) this.updateActor(a, dt);
    this.updateProj(dt); this.updateDrops(dt); this.updateVortex(dt); this.updateZones(dt); this.updateOrbs(dt); this.updateSups(dt);
    for (const c of this.corpses) { c.t -= dt; c.ch.rag?.update(dt, this.world, { corpse: true, gravity: 25 * gravAt(c.ch.rag.hips.x) }); c.ch.update(dt, { pos: c.ch.P[0] }, this.world); if (c.t < 0) { const h = c.ch.P[1]; for (let i = 0; i < 18; i++) this.fx.glow(h.x, h.y, h.z, (Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3, [0.5, 0.55, 0.65], 0.2, 0.7); c.ch.dispose(); } } this.corpses = this.corpses.filter((c) => c.t >= 0);
    if (this.host) { if ((this.supplyT -= dt) < 0) { this.supplyT = 260; this.supply(); } if ((this.crateT -= dt) < 0) { this.crateT = 60 + Math.random() * 50; this.spawnCrate(); } this.spawnMobs(dt); } if (this.over > 0 && (this.over -= dt) <= 0) { this.over = 0; for (const a of this.actors.values()) a.kills = a.deaths = 0; this.ui.scores(); this.ui.toast('New round. First to ' + WIN + ' kills wins.'); }
    this.netTick(dt);
  }
  updateActor(a, dt) {
    a.lastHitT = Math.max(0, a.lastHitT - dt); for (const k of ['burn', 'venom', 'slow', 'stun']) if (a[k] > 0) a[k] -= dt; for (const k in a.buffs) if (a.buffs[k] > 0) a.buffs[k] -= dt; for (const k in a.cds) if (a.cds[k] > 0) a.cds[k] -= dt; if (a.mine && a.protect > 0) a.protect -= dt; if (a.mine) a.inv = (a.buffs.ghost > 0 || ((a.sneak || a.jetting) && a.E.shade > 0)) && !a.dead; if (a !== this.me) a.ch.visible = !a.inv; else { this.travelTick(a, dt); this.rocketTick(a, dt); }
    const rg = a.ch.rag, wl = this.world.loaded(a.pos.x, a.pos.z);
    if (rg) {
      if (wl) rg.update(dt, this.world, { corpse: a.dead, gravity: 25 * gravAt(a.pos.x) * (a.farT > this.now && !rg.contact ? (a.farK > 1 ? 0.35 : 0.5) : 1), max: a.farT > this.now ? (a.farK > 1 ? 1.1 : 0.72) : 0, flail: !a.dead && !rg.contact && rg.age > 0.25, thud: (x, y, z, v) => { this.audio.play('thud', { x, y, z }, clamp(v / 22, 0.1, 0.8)); if (v > 12 && a.mine && !a.dead) { a.thud = Math.max(a.thud ?? 0, v); } } });
      else if (a.mine && !a.dead && a !== this.me && (a.awayT = (a.awayT ?? 0) + dt) > 1.5) { a.awayT = 0; return this.kill(a, this.actors.get(a.lastHit) ?? null, V(), 'gravgun'); } // thrown out of the world
      for (const b of this.actors.values()) if (b !== a && !b.ch.rag && !b.dead) { const h = rg.hips, dx = h.x - b.pos.x, dz = h.z - b.pos.z, d = Math.hypot(dx, dz); if (d < 0.75 && Math.abs(h.y - b.pos.y) < 1) rg.push((dx / (d || 1)) * 9 * dt, 0, (dz / (d || 1)) * 9 * dt); } // bodies get kicked around
      if (a.mine) {
        const h = rg.hips; a.pos.set(h.x, h.y - 0.25, h.z); rg.velocity(a.vel); if (!a.dead) { this.hazards(a, dt); if (a.thud > 16) { const t = a.thud; a.thud = 0; if (!(a.noFall > 0) && !(a === this.me && this.creative)) this.hurt(a, null, (t - 15) * 1.4, V(), { true: 1, w: 'fall', thorn: 1 }); } else a.thud = 0; } a.noFall = Math.max(0, (a.noFall ?? 0) - dt); if (rg.contact || rg.age > 6 || this.world.get(Math.floor(h.x), Math.floor(h.y), Math.floor(h.z)) === B.water) a.ragT -= dt;
        if (!a.dead && a.ragT <= 0 && a.ch.rag) { const x = h.x, z = h.z; let y = h.y - 0.3; for (let q = -0.9; q < 2.5; q += 0.1) if (this.world.free(x, h.y + q, z, 0.28, 1.75)) { y = h.y + q; break; } a.ch.endRagdoll(); a.ragEnd = performance.now(); a.pos.set(x, y + 0.02, z); a.vel.multiplyScalar(0.3); a.vel.y = 0; }
      } else { if (a.tgt) { rg.pull(V(a.tgt.p.x, a.tgt.p.y + 0.25, a.tgt.p.z), 0.06); a.pos.copy(a.tgt.p); } }
      if (a.mob && a.dead) { if (a.mine && (a.respawn -= dt) <= 0) this.dropMob(a); } else if (a.dead && a.mine && (a.respawn -= dt) <= 0 && (a.bot || this.wantRespawn)) return this.respawn(a);
    } else if (a.mine) { if (a.dead && !a.mob && (a.respawn -= dt) <= 0 && (a.bot || this.wantRespawn)) return this.respawn(a); if (a === this.me) this.controlMe(a, dt); else if (this.host) this.updateBot(a, dt); if (!a.dead && wl) this.hazards(a, dt); }
    else if (a.tgt) { const k = 1 - Math.exp(-dt * 13), t = a.tgt; t.p.addScaledVector(t.v, dt * 0.85); if (a.ground) t.p.y = t.p.y; a.pos.lerp(t.p, k); a.vel.lerp(t.v, k); let dy = (t.yaw - a.yaw) % 6.28318; if (dy > Math.PI) dy -= 6.28318; if (dy < -Math.PI) dy += 6.28318; a.yaw += dy * k; a.pitch += (t.pitch - a.pitch) * k; a.stepD += Math.hypot(a.vel.x, a.vel.z) * dt; if (a.stepD > 2.1 && a.ground) { a.stepD = 0; const g = BLOCKS[this.world.get(Math.floor(a.pos.x), Math.floor(a.pos.y - 0.3), Math.floor(a.pos.z))]; if (g?.id) this.audio.play('step:' + g.snd, a.pos, 0.8); } }
    const t = a.ch.tint; if (a.slow > 0) { t[0] = 0.35; t[1] = 0.7; t[2] = 1; t[3] = 0.4; } else if (a.protect > 0) { t[0] = 0.6; t[1] = 0.95; t[2] = 1; t[3] = 0.25; } else if (a.venom > 0) { t[0] = 0.35; t[1] = 1; t[2] = 0.2; t[3] = 0.35; } else t[3] = 0;
    if (a.burn > 0 && Math.random() < dt * 40) { const c = a.center; this.fx.glow(c.x + (Math.random() - 0.5) * 0.6, c.y + (Math.random() - 0.5) * 1.3, c.z + (Math.random() - 0.5) * 0.6, 0, 2, 0, [1, 0.42, 0.08], 0.32, 0.5); }
    if (a.jetting && !rg) { const c = a.center, d = a.vel.clone().normalize(); for (let q = 0; q < 2; q++) this.fx.glow(c.x - d.x * 0.5 + (Math.random() - 0.5) * 0.3, c.y - d.y * 0.5 + (Math.random() - 0.5) * 0.3, c.z - d.z * 0.5 + (Math.random() - 0.5) * 0.3, -d.x * 7, -d.y * 7 - 1, -d.z * 7, [1, 0.45 + Math.random() * 0.35, 0.1], 0.3, 0.35); if (Math.random() < dt * 8) this.audio.play('fire', a.pos, 0.35); }
    if (a.E.wisp && !a.dead && !a.inv) { const g = this.now * 2.2; this.fx.glow(a.pos.x + Math.cos(g) * 0.8, a.pos.y + 1.9 * a.size + Math.sin(g * 1.7) * 0.15, a.pos.z + Math.sin(g) * 0.8, 0, 0.2, 0, [1, 0.6, 0.9], 0.24, 0.16); }
    a.ch.update(dt, a, this.world); a.ch.setTag(a.hp / a.maxHp);
  }
  actorsNear(p, r, not) { const o = []; for (const a of this.actors.values()) if (a !== not && !a.dead) { const d = a.center.distanceTo(p); if (d < r) o.push([a, d]); } return o.sort((x, y) => x[1] - y[1]); }
  sees(a, b) { const e = a.eye, c = b.center, d = c.sub(e), l = d.length(); return !this.world.raycast(e, d.divideScalar(l || 1), l - 0.4); }
}
for (const m of [travel, combat, shots, arsenal, weapons, supers, customs, enchants, monsters, bots, player]) Object.defineProperties(Game.prototype, Object.getOwnPropertyDescriptors(m));
