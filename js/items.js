// Items: rarities, enchantments, abilities, loot, recipes, pixel-art icons and 3D meshes.
import * as THREE from '../lib/three.module.min.js';
import { B, BLOCKS, SHAPE } from './blocks.js';
import { blockIcon } from './textures.js';
import { patch, entUniforms } from './render.js';
import { clamp } from './noise.js';

export const RAR = [
  { n: 'Common', c: '#b9bec9', w: 50, m: 1 }, { n: 'Uncommon', c: '#62d860', w: 27, m: 1.15 }, { n: 'Rare', c: '#3fa2ff', w: 14, m: 1.35 },
  { n: 'Epic', c: '#b665ff', w: 6, m: 1.6 }, { n: 'Legendary', c: '#ffb02e', w: 2.4, m: 1.9 }, { n: 'Mythic', c: '#ff3f70', w: 0.6, m: 2.3 },
];
export const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

export const ENCH = {
  sharp: { n: 'Sharpness', max: 5, on: 'melee', d: '+12% damage per level' }, flame: { n: 'Flame', max: 3, on: 'weapon', d: 'Sets targets on fire' }, knock: { n: 'Knockback', max: 3, on: 'weapon', d: 'Sends ragdolls flying' },
  leech: { n: 'Lifesteal', max: 3, on: 'weapon', d: 'Heals 7% of damage per level' }, storm: { n: 'Thunder', max: 3, on: 'weapon', d: 'Chance to chain lightning' }, frost: { n: 'Frostbite', max: 3, on: 'weapon', d: 'Slows targets' },
  crit: { n: 'Precision', max: 4, on: 'weapon', d: '+6% critical chance per level' }, boom: { n: 'Explosive', max: 3, on: 'ranged', d: 'Shots explode' }, multi: { n: 'Multishot', max: 3, on: 'ranged', d: '+1 projectile per level' }, home: { n: 'Seeker', max: 2, on: 'ranged', d: 'Shots curve to enemies' },
  eff: { n: 'Efficiency', max: 5, on: 'tool', d: '+25% mining speed per level' }, fort: { n: 'Fortune', max: 3, on: 'tool', d: 'Chance for extra drops' }, smelt: { n: 'Molten Touch', max: 1, on: 'tool', d: 'Bonus XP and glowing sparks from ores' },
  prot: { n: 'Protection', max: 4, on: 'armour', d: '-4% damage taken per level' }, thorn: { n: 'Thorns', max: 3, on: 'armour', d: 'Reflects damage' }, vital: { n: 'Vitality', max: 4, on: 'armour', d: '+5 max health per level' }, regen: { n: 'Regeneration', max: 2, on: 'armour', d: 'Heal over time' },
  swift: { n: 'Swiftness', max: 3, on: 'armour', d: '+6% speed per level' }, leap: { n: 'Leaping', max: 2, on: 'armour', d: 'Extra mid-air jumps' }, feather: { n: 'Feather Fall', max: 3, on: 'armour', d: '-30% fall damage per level' },
};

export const ITEMS = {};
const it = (id, d) => { ITEMS[id] = { id, max: 64, ...d }; };

const MATS = { wood: { n: 'Wooden', t: 0, c: ['#8a6236', '#b98a50', '#5c3f20'], sp: 2, d: 4 }, stone: { n: 'Stone', t: 1, c: ['#8c8f96', '#b9bcc4', '#5e6168'], sp: 3.6, d: 5 }, iron: { n: 'Iron', t: 2, c: ['#cfd6e0', '#ffffff', '#8b95a5'], sp: 5.5, d: 6.5 }, gold: { n: 'Golden', t: 2, c: ['#ffcf3f', '#fff2a8', '#c98a14'], sp: 8.5, d: 6 }, diamond: { n: 'Diamond', t: 3, c: ['#46e0e8', '#c8ffff', '#1f9fb0'], sp: 8, d: 8 } };
export const TIER_MATS = MATS;
for (const [m, M] of Object.entries(MATS)) {
  it('sword_' + m, { n: M.n + ' Sword', k: 'melee', kit: 'sword', mat: m, dmg: M.d + 2, rate: 0.42, reach: 3.3, kb: 5, swing: 'slash', ab: 'whirl', max: 1 });
  it('pick_' + m, { n: M.n + ' Pickaxe', k: 'tool', tool: 'pick', kit: 'pick', mat: m, tier: M.t, speed: M.sp, dmg: M.d - 1, rate: 0.5, reach: 3, kb: 3.5, swing: 'mine', ab: 'drill', max: 1 });
  it('axe_' + m, { n: M.n + ' Axe', k: 'tool', tool: 'axe', kit: 'axe', mat: m, tier: M.t, speed: M.sp, dmg: M.d + 3.5, rate: 0.85, reach: 3.1, kb: 7, swing: 'smash', ab: 'leapchop', max: 1 });
  it('shovel_' + m, { n: M.n + ' Shovel', k: 'tool', tool: 'shovel', kit: 'shovel', mat: m, tier: M.t, speed: M.sp, dmg: M.d - 1, rate: 0.55, reach: 3.2, kb: 9, swing: 'slash', ab: 'launch', max: 1 });
}
const W = (id, n, k, d) => it(id, { n, k, max: 1, loot: 1, ...d });
W('katana', 'Moonlit Katana', 'melee', { dmg: 9, rate: 0.34, reach: 3.7, kb: 4, swing: 'slash', ab: 'dash' });
W('hammer', 'Titan Hammer', 'melee', { dmg: 17, rate: 1.05, reach: 3.5, kb: 16, swing: 'smash', ab: 'slam', stagger: 1 });
W('scythe', 'Soul Scythe', 'melee', { dmg: 11, rate: 0.68, reach: 4.2, kb: 5, swing: 'slash', ab: 'reap', arc: 1, leech: 0.1 });
W('spear', 'Storm Spear', 'melee', { dmg: 9, rate: 0.5, reach: 5.2, kb: 7, swing: 'stab', ab: 'throw' });
W('daggers', 'Shadow Daggers', 'melee', { dmg: 5.5, rate: 0.19, reach: 2.9, kb: 2, swing: 'slash', ab: 'blink', dual: 1, back: 2 });
W('bow', 'Hunter Bow', 'ranged', { dmg: 15, rate: 0.3, proj: 'arrow', speed: 52, draw: 0.75, kb: 6, ab: 'volley' });
W('blunderbuss', 'Blunderbuss', 'ranged', { dmg: 3.6, rate: 1, proj: 'pellet', speed: 70, count: 8, spread: 0.085, kb: 3.4, recoil: 5, ab: 'rocketjump' });
W('launcher', 'Boom Launcher', 'ranged', { dmg: 20, rate: 1.5, proj: 'rocket', speed: 30, kb: 15, aoe: 4, ab: 'cluster' });
W('firestaff', 'Ember Staff', 'ranged', { dmg: 9, rate: 0.5, proj: 'fire', speed: 30, kb: 4, aoe: 1.8, ab: 'firering', cast: 1 });
W('icestaff', 'Glacier Staff', 'ranged', { dmg: 7, rate: 0.36, proj: 'ice', speed: 44, kb: 2, ab: 'icewall', cast: 1 });
W('stormstaff', 'Tempest Staff', 'ranged', { dmg: 8, rate: 0.55, beam: 1, reach: 26, kb: 4, ab: 'thunder', cast: 1 });
W('ragcannon', 'Ragdoll Cannon', 'ranged', { dmg: 4, rate: 0.9, proj: 'flop', speed: 40, kb: 22, rag: 1, ab: 'vortex' });
W('gauntlet', 'Gravity Gauntlet', 'ranged', { dmg: 6, rate: 0.5, grab: 1, reach: 18, kb: 30, ab: 'pulse', cast: 1 });
W('grapple', 'Grappling Hook', 'gear', { rate: 0.5, grapple: 1, reach: 34, dmg: 2, kb: 2 });
W('wand', "Builder's Wand", 'gear', { rate: 0.2, wand: 1, dmg: 2, kb: 2 });

const ARM = { leather: ['Leather', '#8a5a34', 1.2], iron: ['Iron', '#c8d0da', 2.2], gold: ['Golden', '#f4c542', 2], diamond: ['Diamond', '#4ddbe0', 3] };
['helmet', 'chest', 'legs', 'boots'].forEach((s, i) => { for (const [m, [n, c, a]] of Object.entries(ARM)) it(`${s}_${m}`, { n: `${n} ${['Helmet', 'Chestplate', 'Leggings', 'Boots'][i]}`, k: 'armour', slot: i, arm: a * [1, 1.9, 1.5, 0.9][i], color: c, mat: m, max: 1, loot: m === 'leather' ? 0 : 0.6 }); });

const food = (id, n, hp, o = {}) => it(id, { n, k: 'use', heal: hp, time: 0.9, max: 16, ...o });
food('apple', 'Apple', 18); food('berries', 'Berries', 10, { max: 64 }); food('bread', 'Bread', 28); food('goldapple', 'Golden Apple', 60, { buff: ['regen', 8], max: 8 });
food('potion_heal', 'Health Potion', 50, { time: 0.45, max: 4 }); food('potion_speed', 'Speed Potion', 0, { buff: ['speed', 20], time: 0.45, max: 4 }); food('potion_power', 'Strength Potion', 0, { buff: ['power', 20], time: 0.45, max: 4 }); food('potion_jump', 'Leaping Potion', 0, { buff: ['jump', 20], time: 0.45, max: 4 });
it('grenade', { n: 'Grenade', k: 'throw', proj: 'grenade', speed: 20, dmg: 24, aoe: 4.5, max: 16, rate: 0.5 }); it('pearl', { n: 'Warp Pearl', k: 'throw', proj: 'pearl', speed: 27, max: 8, rate: 0.5 });
it('bp_tower', { n: 'Instant Watchtower', k: 'bp', bp: 'tower', max: 4 }); it('bp_bridge', { n: 'Instant Bridge', k: 'bp', bp: 'bridge', max: 8 }); it('bp_fort', { n: 'Instant Fort', k: 'bp', bp: 'fort', max: 4 }); it('bp_house', { n: 'Instant House', k: 'bp', bp: 'house', max: 4 });
for (const [id, n] of [['coal', 'Coal'], ['iron', 'Iron'], ['gold', 'Gold'], ['emerald', 'Emerald'], ['diamond', 'Diamond'], ['crystal', 'Arcane Crystal'], ['stick', 'Stick']]) it(id, { n, k: 'mat', max: 99 });
for (const b of BLOCKS) if (b.cat) ITEMS[b.key] = { id: b.key, n: b.name, k: 'block', block: b.id, max: 99 };

export const isBlock = (i) => ITEMS[i?.id]?.k === 'block';
export const rated = (id) => ITEMS[id]?.max === 1;
export const mk = (id, n = 1, r = 0, e = null) => ({ id, n, r, e });
const classOf = (d) => d.k === 'melee' ? ['weapon', 'melee'] : d.k === 'ranged' ? ['weapon', 'ranged'] : d.k === 'tool' ? ['tool', 'melee'] : d.k === 'armour' ? ['armour'] : [];
export const enchantsFor = (id) => { const c = classOf(ITEMS[id]); return Object.keys(ENCH).filter((k) => c.includes(ENCH[k].on) || (ENCH[k].on === 'weapon' && c.includes('weapon'))); };
export function rollRarity(luck = 0, rnd = Math.random) { const w = RAR.map((r, i) => r.w * (1 + luck * i * 0.8)); let x = rnd() * w.reduce((a, b) => a + b); for (let i = 0; i < 6; i++) if ((x -= w[i]) <= 0) return i; return 0; }
export function addEnchant(item, rnd = Math.random) { const o = enchantsFor(item.id).filter((k) => (item.e?.[k] ?? 0) < ENCH[k].max); if (!o.length) return null; const k = o[(rnd() * o.length) | 0]; item.e = { ...item.e, [k]: (item.e?.[k] ?? 0) + 1 }; return k; }
/** Make an item with a random (or fixed) rarity and matching enchantments. */
export function roll(id, luck = 0, r = null, rnd = Math.random) {
  const i = mk(id, 1, 0); if (!rated(id)) return i; i.r = r ?? rollRarity(luck, rnd);
  let n = [0, 0.6, 1.5, 2.5, 4, 6][i.r]; n = (n | 0) + (rnd() < n % 1 ? 1 : 0); while (n-- > 0) addEnchant(i, rnd); return i;
}
export const ench = (i, k) => i?.e?.[k] ?? 0;
/** Combined numbers for an item instance. */
export function stat(i) {
  const d = ITEMS[i?.id] ?? { dmg: 2, rate: 0.35, reach: 3, kb: 3.5, swing: 'punch' }, m = RAR[i?.r ?? 0].m;
  return { ...d, dmg: (d.dmg ?? 2) * m * (1 + ench(i, 'sharp') * 0.12), rate: (d.rate ?? 0.4) / (1 + (i?.r ?? 0) * 0.05), reach: (d.reach ?? 3) + (i?.r ?? 0) * 0.08, kb: (d.kb ?? 3) * (1 + ench(i, 'knock') * 0.4), crit: 0.05 + (i?.r ?? 0) * 0.02 + ench(i, 'crit') * 0.06, leech: (d.leech ?? 0) + ench(i, 'leech') * 0.07 };
}
/** What a tool digs: Common 1 block, Rare 3x3 + X-ray, Mythic 5x5x3 ... */
export const DIG = [{ r: 0, d: 1, s: 1 }, { r: 0, d: 1, s: 1.6 }, { r: 1, d: 1, s: 4.5, x: 12 }, { r: 1, d: 2, s: 6, x: 17, vein: 1 }, { r: 2, d: 2, s: 8, x: 22, vein: 1 }, { r: 2, d: 3, s: 12, x: 30, vein: 1 }];
export const digOf = (i) => (ITEMS[i?.id]?.tool ? DIG[i.r] : DIG[0]);

// Abilities (right mouse). min = lowest rarity that unlocks it.
export const ABIL = {
  whirl: { n: 'Whirlwind', min: 1, cd: 6, d: 'Spin and hit everyone around you' }, drill: { n: 'Quake Drill', min: 3, cd: 8, d: 'Blast a long tunnel in front of you' }, leapchop: { n: 'Leaping Chop', min: 1, cd: 6, d: 'Jump and crash down axe-first' }, launch: { n: 'Dirt Launch', min: 1, cd: 7, d: 'Scoop enemies into the sky' },
  dash: { n: 'Flash Step', min: 0, cd: 4, d: 'Dash forward, cutting everything in the way' }, slam: { n: 'Meteor Slam', min: 0, cd: 8, d: 'Leap, then shatter the ground' }, reap: { n: 'Soul Reap', min: 0, cd: 9, d: 'Drag enemies in and steal their health' }, throw: { n: 'Storm Throw', min: 0, cd: 5, d: 'Hurl the spear; lightning strikes where it lands' }, blink: { n: 'Shadow Step', min: 0, cd: 6, d: 'Teleport behind your target' },
  volley: { n: 'Arrow Volley', min: 1, cd: 7, d: 'Fire a fan of arrows' }, rocketjump: { n: 'Recoil Jump', min: 0, cd: 5, d: 'Blast yourself through the air' }, cluster: { n: 'Cluster Bomb', min: 1, cd: 10, d: 'Rocket that splits into grenades' }, firering: { n: 'Inferno Ring', min: 0, cd: 8, d: 'A burst of fire around you' }, icewall: { n: 'Ice Wall', min: 0, cd: 8, d: 'Raise a wall of ice and chill nearby enemies' },
  thunder: { n: 'Thunderstorm', min: 0, cd: 9, d: 'Call lightning where you aim' }, vortex: { n: 'Black Hole', min: 1, cd: 12, d: 'Pulls in and ragdolls everyone nearby' }, pulse: { n: 'Shockwave', min: 0, cd: 6, d: 'Hurl away everything in front of you' },
};
export const abilityOf = (i) => { const a = ITEMS[i?.id]?.ab; return a && i.r >= ABIL[a].min ? { id: a, ...ABIL[a], cd: ABIL[a].cd * (1 - i.r * 0.08) } : null; };

export function describe(i) {
  const d = ITEMS[i.id], s = stat(i), L = [];
  if (d.k === 'block') return ['Building block'];
  if (d.k === 'melee' || d.k === 'ranged' || d.k === 'tool') L.push(`${s.dmg.toFixed(1)}${d.count ? ' × ' + d.count : ''} damage · ${(1 / s.rate).toFixed(1)}/s · ${Math.round(s.crit * 100)}% crit`);
  if (d.tool) { const g = DIG[i.r], w = g.r * 2 + 1; L.push(`Mines ${w}×${w}${g.d > 1 ? '×' + g.d : ''} at ${(d.speed * g.s * (1 + ench(i, 'eff') * 0.25)).toFixed(0)}× speed`); if (d.tool === 'pick' && g.x) L.push(`X-ray: see ores within ${g.x} blocks`); if (g.vein) L.push(d.tool === 'axe' ? 'Fells whole trees' : 'Mines whole ore veins'); }
  if (d.k === 'armour') L.push(`${(d.arm * RAR[i.r].m).toFixed(1)} armour`);
  if (d.heal) L.push(`Restores ${d.heal} health`); if (d.buff) L.push(`${{ regen: 'Regeneration', speed: 'Speed', power: 'Strength', jump: 'High jump' }[d.buff[0]]} for ${d.buff[1]}s`);
  if (d.back) L.push('Double damage from behind'); if (d.stagger) L.push('Heavy hits ragdoll enemies'); if (d.rag) L.push('Every hit ragdolls'); if (d.grapple) L.push('Pulls you to blocks, or players to you'); if (d.wand) L.push('Right-click a wall to extend it with matching blocks'); if (d.grab) L.push('Hold to grab a player or block, release to throw');
  if (d.k === 'throw') L.push(d.proj === 'pearl' ? 'Teleports you where it lands' : 'Explodes and launches ragdolls'); if (d.k === 'bp') L.push('Right-click to build it instantly'); if (d.k === 'mat') L.push('Crafting material');
  for (const [k, v] of Object.entries(i.e ?? {})) if (ENCH[k]) L.push(`✦ ${ENCH[k].n} ${['', 'I', 'II', 'III', 'IV', 'V'][v] ?? v} — ${ENCH[k].d}`);
  const a = d.ab && ABIL[d.ab]; if (a) L.push(i.r >= a.min ? `◆ ${a.n}: ${a.d} (right-click)` : `◇ ${a.n} unlocks at ${RAR[a.min].n}`); return L;
}

export const armourLook = (i) => { if (!i) return null; const d = ITEMS[i.id]; return d?.k === 'armour' ? { color: rgb(d.color).map((v) => v ** 2.2), accent: rgb(RAR[i.r].c).map((v) => v ** 2.2), glow: i.r >= 2 ? 0.5 + i.r * 0.2 : 0 } : null; };

// ---- recipes ----
export const RECIPES = []; const rc = (out, n, need) => RECIPES.push({ out, n, need });
for (const w of ['oak', 'birch', 'pine', 'cherry']) rc(w + '_planks', 4, { [w + '_log']: 1 });
rc('stick', 4, { '#planks': 2 }); rc('torch', 6, { stick: 1, coal: 1 });
for (const [m, k] of [['wood', '#planks'], ['stone', 'cobble'], ['iron', 'iron'], ['gold', 'gold'], ['diamond', 'diamond']]) { rc('sword_' + m, 1, { [k]: 2, stick: 1 }); rc('pick_' + m, 1, { [k]: 3, stick: 2 }); rc('axe_' + m, 1, { [k]: 3, stick: 2 }); rc('shovel_' + m, 1, { [k]: 1, stick: 2 }); }
['helmet', 'chest', 'legs', 'boots'].forEach((s, i) => { for (const m of ['iron', 'gold', 'diamond']) rc(`${s}_${m}`, 1, { [m]: [5, 8, 7, 4][i] }); });
rc('katana', 1, { iron: 4, crystal: 2, stick: 1 }); rc('hammer', 1, { iron: 8, obsidian: 2, stick: 2 }); rc('scythe', 1, { iron: 4, emerald: 2, stick: 3 }); rc('spear', 1, { iron: 3, crystal: 1, stick: 4 }); rc('daggers', 1, { iron: 4, emerald: 1, stick: 2 });
rc('bow', 1, { stick: 5, iron: 1 }); rc('blunderbuss', 1, { iron: 6, '#planks': 4, coal: 3 }); rc('launcher', 1, { iron: 10, tnt: 3, crystal: 1 }); rc('firestaff', 1, { magma: 4, crystal: 2, stick: 3 }); rc('icestaff', 1, { ice: 6, crystal: 2, stick: 3 }); rc('stormstaff', 1, { gold: 4, crystal: 3, stick: 3 }); rc('ragcannon', 1, { iron: 8, emerald: 3, crystal: 2 }); rc('gauntlet', 1, { gold: 6, diamond: 2, crystal: 4 }); rc('grapple', 1, { iron: 3, stick: 3 }); rc('wand', 1, { gold: 2, crystal: 1, stick: 2 });
rc('workbench', 1, { '#planks': 4 }); rc('enchanter', 1, { obsidian: 4, diamond: 2, crystal: 1 }); rc('forge', 1, { cobble: 8, iron: 4, magma: 2 }); rc('tnt', 2, { sand: 4, coal: 3 }); rc('grenade', 3, { iron: 1, coal: 2 }); rc('pearl', 2, { crystal: 1, emerald: 1 }); rc('jumppad', 2, { iron: 3, crystal: 1 }); rc('scaffold', 8, { stick: 6 });
rc('goldapple', 1, { apple: 1, gold: 4 }); rc('bread', 2, { hay: 1 }); rc('potion_heal', 1, { mushroom: 1, berries: 2 }); rc('potion_speed', 1, { glowshroom: 1, flower_yellow: 1 }); rc('potion_power', 1, { glowshroom: 1, flower_red: 1 }); rc('potion_jump', 1, { glowshroom: 1, flower_blue: 1 });
rc('bp_bridge', 1, { '#planks': 12 }); rc('bp_tower', 1, { cobble: 24, '#planks': 8 }); rc('bp_fort', 1, { stonebrick: 24 }); rc('bp_house', 1, { '#planks': 24, glass: 2 });
rc('stonebrick', 4, { cobble: 4 }); rc('mossbrick', 4, { cobble: 4, moss: 1 }); rc('brick', 4, { terra_red: 2, dirt: 2 }); rc('marble_tile', 4, { marble: 4 }); rc('marble', 4, { stone: 4 }); rc('marble', 4, { cobble: 4, snow: 1 }); rc('rooftile', 4, { dirt: 4, coal: 1 }); rc('glass', 4, { sand: 4 }); rc('plate', 4, { iron: 2 }); rc('lamp', 2, { glass: 1, torch: 2 }); rc('bookshelf', 1, { '#planks': 4 }); rc('goldblock', 1, { gold: 6 }); rc('diamondblock', 1, { diamond: 6 });
for (const m of ['oak_planks', 'cobble', 'stonebrick', 'brick', 'marble', 'rooftile']) { rc(m + '_slab', 2, { [m]: 1 }); rc(m + '_stair0', 2, { [m]: 2 }); }
for (const c of ['white', 'gray', 'black', 'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink', 'brown']) rc('con_' + c, 8, { sand: 4, gravel: 4 });
for (const c of ['red', 'blue', 'green', 'purple']) rc('glass_' + c, 4, { glass: 4 }); for (const c of ['cyan', 'magenta', 'amber', 'lime']) rc('neon_' + c, 4, { glass: 2, coal: 1, iron: 1 });

// ---- loot ----
const LOOTW = Object.values(ITEMS).filter((d) => d.loot === 1).map((d) => d.id), LOOTA = Object.values(ITEMS).filter((d) => d.loot === 0.6).map((d) => d.id), TOOLS = ['iron', 'gold', 'diamond'].flatMap((m) => ['sword_', 'pick_', 'axe_'].map((t) => t + m));
export function crateLoot(gold, rnd) {
  const pick = (a) => a[(rnd() * a.length) | 0], luck = gold ? 2.2 : 0.35, out = [];
  out.push(roll(rnd() < 0.55 ? pick(LOOTW) : rnd() < 0.6 ? pick(TOOLS) : pick(LOOTA), luck, gold ? Math.max(2, rollRarity(luck, rnd)) : null, rnd));
  if (gold || rnd() < 0.5) out.push(roll(rnd() < 0.5 ? pick(LOOTA) : pick(TOOLS), luck, null, rnd)); if (gold) out.push(roll(pick(LOOTW), luck, null, rnd));
  const ex = [['grenade', 3], ['pearl', 2], ['goldapple', 1], ['potion_heal', 1], ['potion_speed', 1], ['potion_power', 1], ['apple', 4], ['bread', 3], ['iron', 6], ['gold', 5], ['diamond', 3], ['crystal', 3], ['tnt', 3], ['torch', 12], ['bp_bridge', 1], ['bp_tower', 1], ['bp_fort', 1], ['bp_house', 1]];
  for (let k = gold ? 4 : 2; k > 0; k--) { const [id, n] = pick(ex); out.push(mk(id, 1 + ((rnd() * n) | 0))); } return out;
}
export const starterKit = () => [mk('sword_stone'), mk('pick_stone'), mk('axe_wood'), mk('bow'), mk('oak_planks', 48), mk('torch', 12), mk('apple', 4), mk('grenade', 2)];
export function botKit(level, rnd = Math.random) {
  const pick = (a) => a[(rnd() * a.length) | 0], l = level * 0.5, w = [rnd() < 0.5 ? roll(pick(['sword_stone', 'sword_iron', 'sword_gold', 'axe_iron']), l) : roll(pick(['katana', 'hammer', 'scythe', 'spear', 'daggers']), l)];
  w.push(roll(pick(['bow', 'bow', 'blunderbuss', 'firestaff', 'icestaff', 'stormstaff', 'ragcannon', 'launcher']), l)); const m = pick(['leather', 'leather', 'iron', 'iron', 'gold', 'diamond']);
  return { weapons: w, armour: ['helmet', 'chest', 'legs', 'boots'].map((s) => (rnd() < 0.3 + level * 0.15 ? roll(`${s}_${m}`, l) : null)) };
}
/** Validate an item received from the network. */
export function cleanItem(i) {
  if (!i || typeof i !== 'object' || !Object.hasOwn(ITEMS, i.id)) return null; const d = ITEMS[i.id], o = mk(i.id, clamp(i.n | 0, 1, d.max), d.max === 1 ? clamp(i.r | 0, 0, 5) : 0);
  if (i.e && typeof i.e === 'object') { for (const k of Object.keys(ENCH)) if (i.e[k] > 0) (o.e ??= {})[k] = clamp(i.e[k] | 0, 1, ENCH[k].max); } return o;
}

// ---- pixel art (32x32) ----
const SZ = 32;
class Pix {
  constructor() { this.d = new Array(SZ * SZ).fill(null); }
  p(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < SZ && y < SZ) this.d[y * SZ + x] = c; return this; }
  ln(x0, y0, x1, y1, w, c, c2) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2 + 1, l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l; for (let i = 0; i <= n; i++) for (let k = -w / 2; k <= w / 2; k += 0.5) { const t = i / n; this.p(Math.round(x0 + (x1 - x0) * t + nx * k), Math.round(y0 + (y1 - y0) * t + ny * k), c2 && k < 0 ? c2 : c); } return this; }
  ci(x, y, r, c, c2) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 0.5) this.p(x + i, y + j, c2 && i + j < -r * 0.3 ? c2 : c); return this; }
  re(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p(x + i, y + j, c); return this; }
  poly(pts, c, c2) { for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) { let q = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [e, f] = pts[j]; if (b > y !== f > y && x < ((e - a) * (y - b)) / (f - b) + a) q = !q; } if (q) this.p(x, y, c2 && x + y < pts[0][0] + pts[0][1] ? c2 : c); } return this; }
}
const WD = ['#7a5430', '#a87a48'];
function draw(id, r) {
  const d = ITEMS[id], P = new Pix(), A = RAR[r].c, [c, hi, lo] = d.mat && MATS[d.mat] ? MATS[d.mat].c : ['#cfd6e0', '#ffffff', '#8b95a5'], stick = (x0, y0, x1, y1, w = 2) => P.ln(x0, y0, x1, y1, w, WD[0], WD[1]);
  switch (d.kit ?? id.replace(/_.*/, '')) {
    case 'sword': stick(4, 27, 9, 22, 2.5); P.ln(11, 20, 27, 4, 3.5, c, hi).p(28, 3, hi); P.ln(6, 17, 14, 25, 2, lo, c).ci(10, 21, 1, A).ci(4, 27, 1.5, A); break;
    case 'pick': stick(4, 28, 22, 10); P.ln(10, 5, 18, 5, 3, c, hi).ln(18, 5, 26, 13, 4, c, hi).ln(27, 13, 27, 21, 3, lo, c).ci(22, 9, 1.4, A); break;
    case 'axe': stick(5, 29, 22, 8); P.poly([[14, 3], [25, 5], [27, 14], [20, 18], [17, 12], [11, 11]], c, hi); P.ln(11, 4, 11, 12, 1.5, hi).ci(20, 9, 1.4, A); break;
    case 'shovel': stick(4, 28, 19, 13); P.poly([[18, 9], [24, 3], [29, 3], [29, 8], [23, 14]], c, hi); P.ci(18, 14, 1.4, A); break;
    case 'katana': P.ln(3, 29, 9, 22, 2.5, '#23202e', A).ln(10, 21, 20, 12, 2.5, '#dfe6f2', '#ffffff').ln(20, 12, 28, 2, 2, '#dfe6f2', '#ffffff').ln(8, 19, 12, 23, 2, A).ln(11, 19, 27, 3, 0.5, A); break;
    case 'hammer': stick(4, 28, 19, 13, 2.5); P.poly([[11, 9], [19, 1], [31, 13], [23, 21]], '#747d8c', '#a9b3c2').ln(15, 13, 25, 3, 1, '#4d5563').ln(19, 17, 29, 7, 1, '#4d5563').ci(21, 11, 2.2, A, '#ffffff'); break;
    case 'scythe': stick(5, 30, 20, 6, 2); P.ln(20, 5, 11, 4, 3, '#9aa6b8', '#e8eefa').ln(12, 4, 4, 9, 2.5, '#9aa6b8', '#e8eefa').ln(4, 9, 1, 15, 1.5, '#e8eefa').ci(20, 6, 2, A).ln(20, 8, 24, 3, 1.5, A); break;
    case 'spear': stick(2, 30, 21, 11, 1.5); P.poly([[20, 9], [30, 1], [23, 13], [19, 13]], '#d4dcea', '#ffffff').ln(17, 12, 20, 15, 2, A).ln(15, 17, 19, 20, 1, A); break;
    case 'daggers': P.ln(6, 26, 10, 22, 2.5, '#2a2436', A).ln(12, 20, 23, 9, 3, '#b8c2d6', '#f2f6ff').ln(9, 18, 14, 23, 1.5, A).p(24, 8, '#fff'); break;
    case 'bow': P.ln(7, 27, 9, 14, 2.5, WD[0], WD[1]).ln(9, 14, 15, 9, 2.5, WD[0], WD[1]).ln(15, 9, 27, 7, 2.5, WD[0], WD[1]).ln(7, 27, 27, 7, 0, '#e8e4da').ci(11, 11, 1.8, A).ci(7, 27, 1, A).ci(27, 7, 1, A); break;
    case 'blunderbuss': P.ln(3, 25, 11, 18, 4, WD[0], WD[1]).ln(10, 17, 24, 7, 3, '#767f8e', '#b6c0d0').ln(23, 3, 29, 9, 3, '#8f99a9', '#dfe6f2').ln(13, 18, 15, 22, 1, '#c9a13a').ci(12, 16, 1.4, A); break;
    case 'launcher': P.ln(3, 24, 27, 7, 6, '#4f6b3a', '#7f9c5c').ln(25, 3, 31, 12, 2, '#2f3a26').ln(12, 20, 15, 27, 2.5, '#2f3038').ln(4, 20, 8, 28, 2, '#2f3a26').ln(12, 14, 17, 21, 2, A).ci(18, 8, 1.5, '#ff5a2a'); break;
    case 'firestaff': case 'icestaff': case 'stormstaff': { const k = { firestaff: ['#ff7a1c', '#ffe07a'], icestaff: ['#58c8ff', '#eaffff'], stormstaff: ['#ffe23f', '#ffffff'] }[id]; stick(4, 29, 19, 13, 2); P.ln(17, 13, 15, 6, 1.5, A).ln(19, 15, 26, 16, 1.5, A).ln(15, 6, 19, 2, 1.5, A).ln(26, 16, 30, 12, 1.5, A).ci(23, 8, 4, k[0], k[1]); break; }
    case 'ragcannon': P.ln(4, 24, 24, 9, 7, '#d8487a', '#ff8ab0').ln(22, 3, 30, 14, 3, '#5b2a8a', A).ln(12, 21, 14, 28, 3, '#5b2a8a').ci(10, 18, 2, '#ffe27a').ci(16, 14, 2, '#7affd8'); break;
    case 'gauntlet': P.poly([[6, 22], [16, 10], [25, 17], [15, 29]], '#6a4b9a', '#9a78d0').ln(15, 10, 20, 3, 2.5, '#8a68c0', '#b89aec').ln(19, 12, 25, 5, 2.5, '#8a68c0', '#b89aec').ln(23, 15, 29, 9, 2.5, '#8a68c0', '#b89aec').ln(12, 15, 7, 12, 2.5, '#8a68c0').ci(16, 19, 3, A, '#fff'); break;
    case 'grapple': P.ln(4, 27, 14, 17, 4, '#5f6876', '#98a3b5').ln(10, 21, 9, 27, 2, WD[0]).ln(14, 17, 23, 8, 1.5, '#c9b28a').ln(23, 8, 29, 9, 1.5, A).ln(23, 8, 22, 2, 1.5, A).ln(23, 8, 29, 2, 2, '#dfe6f2'); break;
    case 'wand': stick(5, 28, 20, 12, 2); P.ci(23, 8, 3.5, A, '#ffffff').ln(16, 4, 19, 7, 0, '#ffe88a').ln(27, 14, 30, 17, 0, '#ffe88a').p(28, 3, '#fff').p(15, 9, '#fff'); break;
    case 'helmet': { const C = d.color; P.re(7, 8, 18, 14, C).re(9, 5, 14, 4, C).re(11, 15, 10, 8, null).re(9, 6, 5, 3, '#ffffff').re(15, 4, 2, 11, A); break; }
    case 'chest': { const C = d.color; P.re(8, 7, 16, 20, C).re(3, 7, 26, 8, C).re(12, 5, 8, 5, null).re(9, 11, 6, 6, '#ffffff').re(8, 21, 16, 2, '#3a3026').ci(16, 15, 2, A); break; }
    case 'legs': { const C = d.color; P.re(8, 5, 16, 8, C).re(8, 12, 6, 16, C).re(18, 12, 6, 16, C).re(8, 5, 16, 2, '#3a3026').re(9, 13, 2, 8, '#ffffff').re(8, 19, 6, 2, A).re(18, 19, 6, 2, A); break; }
    case 'boots': { const C = d.color; P.re(7, 8, 7, 15, C).re(18, 8, 7, 15, C).re(4, 18, 10, 6, C).re(18, 18, 10, 6, C).re(7, 9, 7, 2, A).re(18, 9, 7, 2, A).re(4, 23, 10, 2, '#3a3026').re(18, 23, 10, 2, '#3a3026'); break; }
    case 'apple': P.ci(16, 19, 8, '#d8322c', '#ff7a6a').ln(16, 11, 18, 5, 1, WD[0]).ln(18, 7, 23, 5, 2, '#5aa83a'); break;
    case 'goldapple': P.ci(16, 19, 8, '#f6b81f', '#fff0a0').ln(16, 11, 18, 5, 1, WD[0]).ln(18, 7, 23, 5, 2, '#5aa83a'); break;
    case 'berries': P.ci(11, 20, 5, '#b01c3c', '#f06a88').ci(21, 21, 5, '#b01c3c', '#f06a88').ci(16, 12, 5, '#c8264a', '#ff8aa4').ln(16, 8, 20, 3, 1.5, '#5aa83a'); break;
    case 'bread': P.ln(6, 23, 25, 10, 9, '#b87a34', '#e0a85a').ln(10, 14, 14, 20, 1, '#f2d08a').ln(15, 11, 19, 17, 1, '#f2d08a').ln(20, 8, 24, 13, 1, '#f2d08a'); break;
    case 'potion': { const k = { potion_heal: '#ff3f5a', potion_speed: '#4fd8ff', potion_power: '#ff8a2a', potion_jump: '#8aff5a' }[id]; P.ci(16, 20, 9, '#cfe2ee').ci(16, 21, 7, k, '#ffffff').re(13, 6, 6, 7, '#cfe2ee').re(12, 3, 8, 4, WD[0]).re(14, 9, 4, 5, k); break; }
    case 'grenade': P.ci(15, 19, 9, '#3d5230', '#6a8a52').re(12, 6, 7, 6, '#8b95a5').ln(18, 6, 26, 12, 1.5, '#c8d0da').ln(7, 19, 23, 19, 0, '#26331e').ln(15, 11, 15, 27, 0, '#26331e').ci(22, 5, 2, '#ff5a3a'); break;
    case 'pearl': P.ci(16, 16, 10, '#1f7a6a', '#7affda').ci(17, 17, 5, '#0d3a3a', '#35c8a8').ci(12, 11, 2, '#eafff8'); break;
    case 'bp': P.re(4, 5, 24, 22, '#2a62b8').re(4, 5, 24, 2, '#e6f0ff').re(4, 25, 24, 2, '#e6f0ff'); if (id === 'bp_tower') P.re(13, 9, 6, 14, '#dcebff').re(11, 9, 10, 3, '#dcebff'); else if (id === 'bp_bridge') P.re(7, 15, 18, 3, '#dcebff').re(9, 18, 2, 5, '#dcebff').re(21, 18, 2, 5, '#dcebff'); else if (id === 'bp_fort') P.re(8, 13, 16, 10, '#dcebff').re(8, 10, 3, 3, '#dcebff').re(14, 10, 3, 3, '#dcebff').re(21, 10, 3, 3, '#dcebff'); else P.re(10, 15, 12, 8, '#dcebff').poly([[7, 16], [16, 8], [25, 16]], '#dcebff'); break;
    case 'coal': P.ci(15, 17, 8, '#24262e', '#5a5f6e').ci(20, 14, 5, '#30333d', '#737989'); break;
    case 'iron': case 'gold': { const k = id === 'iron' ? ['#c6ccd6', '#ffffff', '#8a92a0'] : ['#ffc83a', '#fff4b0', '#c08010']; P.poly([[4, 22], [10, 12], [28, 12], [26, 22]], k[0]).poly([[10, 12], [14, 8], [29, 8], [28, 12]], k[1]).ln(4, 22, 26, 22, 1.5, k[2]); break; }
    case 'emerald': P.poly([[16, 3], [25, 9], [25, 22], [16, 29], [7, 22], [7, 9]], '#1fbf5a', '#8affb4').ln(16, 5, 16, 27, 0, '#0f8a3c'); break;
    case 'diamond': P.poly([[10, 6], [22, 6], [29, 13], [16, 28], [3, 13]], '#3fd8e8', '#d4ffff').ln(4, 13, 28, 13, 0, '#1f9fb8').ln(11, 13, 16, 26, 0, '#1f9fb8').ln(21, 13, 16, 26, 0, '#1f9fb8'); break;
    case 'crystal': P.poly([[15, 2], [20, 9], [18, 29], [12, 29], [10, 9]], '#b04aff', '#f0c8ff').poly([[24, 12], [28, 17], [23, 29], [18, 29]], '#8a2ae0', '#e0a0ff').poly([[6, 14], [10, 18], [13, 29], [8, 28], [4, 19]], '#8a2ae0', '#e0a0ff'); break;
    case 'stick': stick(7, 26, 24, 7, 2.5); break;
    default: P.ci(16, 16, 9, '#c0c0c0', '#fff');
  }
  return P.d;
}
const grid = new Map();
function pixels(id, r) {
  const k = id + r; if (grid.has(k)) return grid.get(k); const src = draw(id, r), out = new Array(SZ * SZ).fill(null);
  for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) { const c = src[y * SZ + x]; if (!c) continue; const e = (a, b) => a < 0 || b < 0 || a >= SZ || b >= SZ || !src[b * SZ + a]; let q = rgb(c); const dk = e(x + 1, y) || e(x, y + 1) ? 0.62 : e(x - 1, y) || e(x, y - 1) ? 1.12 : 0.96 + ((x * 7 + y * 13) % 5) * 0.02; out[y * SZ + x] = q.map((v) => clamp(v * dk, 0, 1)); }
  grid.set(k, out); return out;
}
const urls = new Map(); let texRef = null; export const setItemTex = (t) => { texRef = t; };
export function icon(i) {
  const d = ITEMS[i.id]; if (d.k === 'block') return blockIcon(d.block, texRef); const k = i.id + i.r; if (urls.has(k)) return urls.get(k);
  const c = document.createElement('canvas'); c.width = c.height = SZ; const g = c.getContext('2d'), im = g.createImageData(SZ, SZ); pixels(i.id, i.r).forEach((q, j) => { if (q) im.data.set([q[0] * 255, q[1] * 255, q[2] * 255, 255], j * 4); }); g.putImageData(im, 0, 0); const u = c.toDataURL(); urls.set(k, u); return u;
}
const geos = new Map();
function spriteGeo(id, r) { // extrude the sprite, one box face per exposed pixel side
  const key = id + r; if (geos.has(key)) return geos.get(key); const px = pixels(id, r), pos = [], nor = [], col = [], gl = [], ix = [], u = 1 / SZ, t = 1.15 * u, acc = rgb(RAR[r].c);
  const q = (a, b, c, d, n, cl, g) => { const k = pos.length / 3; pos.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) { nor.push(...n); col.push(cl[0] ** 2.2, cl[1] ** 2.2, cl[2] ** 2.2); gl.push(g); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
    const c = px[y * SZ + x]; if (!c) continue; const x0 = x * u, x1 = x0 + u, y1 = 1 - y * u, y0 = y1 - u, E = (a, b) => a < 0 || b < 0 || a >= SZ || b >= SZ || !px[b * SZ + a], g = r >= 2 && Math.abs(c[0] - acc[0]) + Math.abs(c[1] - acc[1]) + Math.abs(c[2] - acc[2]) < 0.5 ? 0.35 + r * 0.14 : 0;
    q([x0, y0, t], [x1, y0, t], [x1, y1, t], [x0, y1, t], [0, 0, 1], c, g); q([x1, y0, -t], [x0, y0, -t], [x0, y1, -t], [x1, y1, -t], [0, 0, -1], c, g);
    if (E(x + 1, y)) q([x1, y0, t], [x1, y0, -t], [x1, y1, -t], [x1, y1, t], [1, 0, 0], c, g); if (E(x - 1, y)) q([x0, y0, -t], [x0, y0, t], [x0, y1, t], [x0, y1, -t], [-1, 0, 0], c, g); if (E(x, y - 1)) q([x0, y1, t], [x1, y1, t], [x1, y1, -t], [x0, y1, -t], [0, 1, 0], c, g); if (E(x, y + 1)) q([x0, y0, -t], [x1, y0, -t], [x1, y0, t], [x0, y0, t], [0, -1, 0], c, g);
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); G.setAttribute('aGlow', new THREE.Float32BufferAttribute(gl, 1)); G.setIndex(ix); geos.set(key, G); return G;
}
const iconTex = new Map();
function blockGeo(id) { // small textured cube using the real texture layers baked to an atlas strip
  const k = 'b' + id; if (geos.has(k)) return geos.get(k); const b = BLOCKS[id], g = new THREE.BoxGeometry(1, [2, 3].includes(b.shape) ? 0.5 : 1, 1), uv = g.attributes.uv, map = [0, 1, 2, 3, 4, 5]; for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setX(i, (map[f] + 0.02 + uv.getX(i) * 0.96) / 6); } geos.set(k, g); return g;
}
function blockTex(id) {
  if (iconTex.has(id)) return iconTex.get(id); const b = BLOCKS[id], s = 32, S = texRef.size, st = S / s, c = document.createElement('canvas'); c.width = s * 6; c.height = s; const g = c.getContext('2d'), im = g.createImageData(s * 6, s), tint = b.tint ? [0.52, 0.72, 0.34] : null;
  for (let f = 0; f < 6; f++) for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const o = (b.tex[f] * S * S + y * st * S + x * st) * 4, q = (y * s * 6 + f * s + x) * 4, a = texRef.pixels[o + 3]; for (let k = 0; k < 3; k++) im.data[q + k] = texRef.pixels[o + k] * (tint && (b.pass !== 'solid' || a > 128) ? tint[k] : 1); im.data[q + 3] = b.pass === 'cut' ? a : 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; iconTex.set(id, t); return t;
}
const V = THREE.Vector3, gripM = new Map(), E = new THREE.Euler();
function grip(d) {
  const k = d.id; if (gripM.has(k)) return gripM.get(k); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), T = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  let size = 0.85, gx = 0.15, gy = 0.13, rot = [0, 0, 0], off = [0, -0.3, -0.02];
  if (d.k === 'block') { m.compose(new V(0, -0.38, -0.12), q.setFromEuler(E.set(0, 0.78, 0)), new V(0.26, 0.26, 0.26)); gripM.set(k, m); return m; }
  // sprite diagonal (45deg) becomes the item's forward axis (-Z of the hand)
  rot = [-0.15, Math.PI / 2, 0]; if (['hammer', 'scythe', 'spear'].includes(k)) { size = 1.25; gx = gy = 0.28; } if (k === 'spear') size = 1.6; if (k === 'katana') size = 1.05; if (k === 'daggers') size = 0.62; if (/staff$/.test(k)) { size = 1.15; gx = gy = 0.3; }
  if (k === 'bow') { size = 0.95; gx = 0.36; gy = 0.64; rot = [0, Math.PI / 2, 0]; }
  const gun = ['blunderbuss', 'launcher', 'ragcannon', 'grapple'].includes(k); if (gun) { size = k === 'grapple' ? 0.6 : 0.95; gx = 0.38; gy = 0.22; }
  if (!['melee', 'ranged', 'tool', 'gear'].includes(d.k)) { size = 0.42; gx = gy = 0.5; off = [0, -0.36, -0.1]; }
  const aim = gun || k === 'bow' ? -Math.PI / 2 : 0; // guns point along the forearm
  m.multiply(T(...off)).multiply(new THREE.Matrix4().makeRotationX(aim + rot[0])).multiply(new THREE.Matrix4().makeRotationY(rot[1])).multiply(new THREE.Matrix4().makeRotationZ(k === 'bow' ? -Math.PI * 0.75 : -Math.PI / 4)).multiply(new THREE.Matrix4().makeScale(size, size, size)).multiply(T(-gx, -gy, 0));
  gripM.set(k, m); return m;
}
/** A 3D mesh of an item. Every mesh has its own light uniforms in userData.u */
export function itemMesh(i) {
  const d = ITEMS[i.id], u = entUniforms(); let m;
  if (d.k === 'block') { const b = BLOCKS[d.block]; if (b.shape === SHAPE.CROSS || b.shape === SHAPE.TORCH) { const t = new THREE.TextureLoader().load(icon(i)); t.colorSpace = THREE.SRGBColorSpace; m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), patch(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }), 'entity', u)); } else m = new THREE.Mesh(blockGeo(d.block), patch(new THREE.MeshStandardMaterial({ map: blockTex(d.block), roughness: 0.8, alphaTest: b.pass === 'cut' ? 0.5 : 0, emissive: b.light > 8 ? 0xffffff : 0, emissiveMap: b.light > 8 ? blockTex(d.block) : null, emissiveIntensity: 0.9 }), 'entity', u)); m.userData.size = 0.34; }
  else { m = new THREE.Mesh(spriteGeo(i.id, i.r), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.3 }), 'entity', u)); if (i.e && Object.keys(i.e).length) { const c = rgb(RAR[Math.max(1, i.r)].c); u.uGlowC.value.set(c[0], c[1], c[2]).multiplyScalar(0.55); } m.userData.size = 0.6; m.userData.sprite = true; }
  m.userData.u = u; m.userData.grip = grip(d); return m;
}
export const holdPose = (i) => { const d = ITEMS[i?.id]; return !d ? 'none' : ['blunderbuss', 'launcher', 'ragcannon'].includes(d.id) ? 'gun' : 'item'; };
