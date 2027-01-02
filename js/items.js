// Items: rarities, enchantments, abilities, loot, recipes, pixel-art icons and 3D meshes.
import * as THREE from '../lib/three.module.min.js';
import { B, BLOCKS, SHAPE, CRATES } from './blocks.js';
import { blockIcon } from './textures.js';
import { sprite } from './sprites.js';
import { patch, entUniforms } from './render.js';
import { clamp } from './noise.js';

export const RAR = [
  { n: 'Common', c: '#b9bec9', w: 68, m: 1 }, { n: 'Uncommon', c: '#62d860', w: 21, m: 1.15 }, { n: 'Rare', c: '#3fa2ff', w: 8, m: 1.35 },
  { n: 'Epic', c: '#b665ff', w: 2.3, m: 1.6 }, { n: 'Legendary', c: '#ffb02e', w: 0.6, m: 1.9 }, { n: 'Mythic', c: '#ff3f70', w: 0.12, m: 2.3 },
];
const matCol = (m) => MATS[m]?.c;
export const rgb = (h) => { const n = parseInt(h.length === 4 ? h.slice(1).replace(/./g, "$&$&") : h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

/** What an item can be made of. d and rate only count for weapons that choose a material; the other perks also work on tools.
 *  raw is what it costs, t is the perk in plain words, arm the perk when it is armour. */
export const MATP = {
  wood: { n: 'Wooden', raw: '#planks', d: 0.75, rate: 0.72, t: 'Light: attacks 40% faster, hits softer' }, stone: { n: 'Stone', raw: 'cobble', d: 0.9, kb: 1.7, t: 'Heavy: knocks enemies back 70% further' }, iron: { n: 'Iron', raw: 'iron', d: 1, crit: 0.1, t: 'Precise: 10% more critical hits' },
  gold: { n: 'Golden', raw: 'gold', d: 0.95, room: 3, t: 'Magical: holds 3 more enchantment levels', arm: 'Magical: holds 3 more enchantment levels' }, emerald: { n: 'Emerald', raw: 'emerald', d: 1.1, t: 'Lucky: comes with one extra enchantment', arm: 'Lucky: comes with one extra enchantment' }, diamond: { n: 'Diamond', raw: 'diamond', d: 1.3, t: 'Sharp: 30% more damage' },
  crystal: { n: 'Crystal', raw: 'crystal', d: 1.05, cd: 0.6, t: 'Arcane: its ability is ready 40% sooner', arm: 'Arcane: abilities are ready 7% sooner per piece' }, ruby: { n: 'Ruby', raw: 'ruby', d: 1.15, burns: 1, t: 'Burning: sets enemies on fire', arm: 'Fireproof: 25% less fire and lava damage per piece' }, sapphire: { n: 'Sapphire', raw: 'sapphire', d: 1.15, chill: 1, t: 'Freezing: slows enemies down', arm: 'Cold: slows whoever hits you up close' },
  obsidian: { n: 'Obsidian', raw: 'obsidian', d: 1.45, rate: 1.15, t: 'Brutal: 45% more damage, a little slower', arm: 'Solid: 18% less fire, lava and explosion damage per piece' }, mythril: { n: 'Mythril', raw: 'mythril', d: 1.2, speed: 0.2, t: 'Swift: you move 20% faster while holding it', arm: 'Swift: you move 5% faster per piece' }, bone: { n: 'Dragonbone', raw: 'bone', d: 1.3, leech: 0.12, t: 'Hungry: heals you for 12% of the damage you deal', arm: 'Alive: 10 more health per piece' },
};
export const MATK = Object.keys(MATP);
/** t(level) says in plain words what the enchantment does. on: which items can have it. p: needs a real projectile. bar: armour that shows a meter on screen. */
export const ENCH = {
  // anything you hold
  quick: { n: 'Quicksilver', max: 3, on: 'held', t: (l) => `You run ${l * 20}% faster while holding this` },
  // every weapon
  flame: { n: 'Wildfire', max: 3, on: 'weapon', t: (l) => `Burns the target for ${(1 + l * 1.2).toFixed(1)} seconds, and the fire jumps to everyone close to them` }, frost: { n: 'Deep Freeze', max: 3, on: 'weapon', t: (l) => `Every ${['', '4th', '3rd', '2nd'][l]} hit freezes the target solid` }, storm: { n: 'Chain Lightning', max: 3, on: 'weapon', t: (l) => `Every hit arcs lightning to ${l + 1} more enemies` },
  leech: { n: 'Vampire', max: 3, on: 'weapon', t: (l) => `Heals you for ${5 + l * 10}% of the damage you deal` }, exec: { n: 'Executioner', max: 3, on: 'weapon', t: (l) => `Instantly finishes anyone left below ${6 + l * 6}% health` }, knock: { n: 'Skylauncher', max: 3, on: 'weapon', t: (l) => `Every hit throws the target ${['', '3', '5', '8'][l]} blocks into the air` }, corpse: { n: 'Corpse Bomb', max: 2, on: 'weapon', t: (l) => `Whoever you defeat explodes ${l > 1 ? 'in a huge blast' : ''} and hurts everyone around them`.replace('  ', ' ') },
  leapback: { n: 'Dodge', max: 3, on: 'weapon', t: (l) => `Walk backwards to leap back at high speed. Nothing can hit you during the leap. Ready again after ${(2.2 - l * 0.5).toFixed(1)} seconds` }, shatter: { n: 'Shatter', max: 2, on: 'weapon', t: (l) => `Hold hit and press the ability twice: the weapon breaks for good in a super explosion, ${5 + l * 2} blocks wide, with a last hit that sends enemies flying super far` },
  revenge: { n: 'Revenge', max: 1, on: 'weapon', t: () => 'If you die holding this, you keep it. It comes back Mythic and twice as good. Works once' }, mark: { n: 'Death Mark', max: 3, on: 'weapon', t: (l) => `Every third hit on the same enemy sets off a blast for ${80 + l * 60}% extra damage` }, chain: { n: 'Soul Chain', max: 2, on: 'weapon', t: (l) => `Chains everyone you hit together for 6 seconds. Hurting one hurts them all for ${25 + l * 20}%` },
  well: { n: 'Gravity Well', max: 2, on: 'weapon', t: (l) => `Every hit sucks everyone within ${3 + l * 2} blocks towards the target` }, bowl: { n: 'Bowling', max: 2, on: 'weapon', t: (l) => `Enemies you send flying knock over whoever they crash into for ${6 + l * 6} damage` }, combo: { n: 'Combo King', max: 3, on: 'weapon', t: (l) => `Each hit in a row adds ${4 + l * 4}% damage, up to 10 hits. Getting hurt or waiting 4 seconds resets it` },
  dizzy: { n: 'Dizzy', max: 2, on: 'weapon', t: (l) => `One in ${6 - l} hits makes the target walk the wrong way for ${1 + l} seconds` }, plague: { n: 'Plague', max: 2, on: 'weapon', t: (l) => `Leaves a poison cloud around whoever you hit, ${(1 + l * 0.7).toFixed(1)} blocks wide` }, disarm: { n: 'Disarm', max: 2, on: 'weapon', t: (l) => `Every ${['', '12th', '8th'][l]} hit knocks the weapon out of the enemy's hands` },
  fresh: { n: 'Fresh Start', max: 2, on: 'weapon', t: (l) => `Defeating someone readies your ability at once, heals ${l * 20} and makes you fast` }, pinata: { n: 'Piñata', max: 2, on: 'weapon', t: (l) => `One in ${7 - l * 2} hits shakes coins out of the target` },
  // melee
  quake: { n: 'Earthshaker', max: 3, on: 'melee', t: (l) => `Hitting while you fall sends out a shockwave ${2 + l} blocks wide that throws everyone up` }, twister: { n: 'Twister', max: 2, on: 'melee', t: (l) => `Every ${['', '6th', '4th'][l]} swing lets loose a tornado` }, hurl: { n: 'Boomerang Blade', max: 2, on: 'melee', t: (l) => `Sneak and swing to throw the weapon. It flies out and comes back, for ${50 + l * 30}% damage each way` }, parry: { n: 'Parry', max: 2, on: 'melee', t: (l) => `Swing just before you get hit to block it completely and stun the attacker for ${(0.5 + l * 0.6).toFixed(1)} seconds` }, spirit: { n: 'Spirit Blades', max: 2, on: 'melee', t: (l) => `Every ${['', '5th', '3rd'][l]} hit summons blades that circle you for 3 seconds` },
  lunge: { n: 'Dash Strike', max: 3, on: 'melee', t: (l) => `Every swing dashes you forward${['', '', ', far', ', very far'][l]}` }, phase: { n: 'Phase Strike', max: 2, on: 'melee', t: (l) => `Swinging teleports you to the enemy you look at, up to ${5 + l * 4} blocks away` }, wave: { n: 'Blade Wave', max: 3, on: 'melee', t: (l) => `Every swing shoots ${l > 1 ? l + ' flying blades' : 'a flying blade'}` }, echo: { n: 'Echo', max: 3, on: 'melee', t: (l) => `Every hit strikes again a moment later for ${20 + l * 20}% damage` }, rage: { n: 'Berserk', max: 3, on: 'melee', t: (l) => `The more hurt you are, the faster you swing: up to ${l * 60}% faster` }, titan: { n: 'Titan Size', max: 3, on: 'melee', t: (l) => `The weapon grows: ${(l * 1.2).toFixed(1)} blocks more reach and wider swings` },
  // ranged
  auto: { n: 'Machine Gun', max: 3, on: 'ranged', t: (l) => `Hold to fire nonstop, ${(1 + l * 0.9).toFixed(1)}× as fast. Bows need no drawing. Each shot is a third weaker` }, tele: { n: 'Warp Shot', max: 2, on: 'ranged', p: 1, t: (l) => `Shots teleport right in front of the enemy you aim at, up to ${15 + l * 15} blocks away` }, home: { n: 'Seeker', max: 2, on: 'ranged', p: 1, t: (l) => (l > 1 ? 'Shots turn hard and chase enemies' : 'Shots curve after enemies') }, multi: { n: 'Multishot', max: 3, on: 'ranged', p: 1, t: (l) => `Fires ${l} more at once. Each extra shot deals 40% damage` },
  boom: { n: 'Explosive', max: 3, on: 'ranged', p: 1, t: (l) => `Every shot explodes, ${(1 + l * 0.8).toFixed(1)} blocks wide` }, bounce: { n: 'Ricochet', max: 3, on: 'ranged', p: 1, t: (l) => `Shots bounce ${l + 1} times off walls and from enemy to enemy` }, ghost: { n: 'Ghost Shot', max: 1, on: 'ranged', p: 1, t: () => 'Shots fly straight through walls' }, split: { n: 'Splinter', max: 2, on: 'ranged', p: 1, t: (l) => `Shots burst into ${2 + l * 3} splinters when they hit` }, rain: { n: 'Downpour', max: 2, on: 'ranged', p: 1, t: (l) => `Every hit calls ${l + 2} more shots down from the sky` }, swap: { n: 'Switcheroo', max: 1, on: 'ranged', p: 1, t: () => 'You swap places with whoever you hit (every 2 seconds)' },
  snipe: { n: 'Snipe', max: 3, on: 'ranged', p: 1, t: (l) => `Hold to zoom in, let go to shoot ${(1.6 + l * 0.6).toFixed(1)}× as fast and as straight as a laser. A full zoom hits ${30 + l * 20}% harder` }, reel: { n: 'Harpoon', max: 2, on: 'ranged', p: 1, t: (l) => `Shots drag whoever they hit ${l > 1 ? 'all the way' : 'halfway'} back to you` }, sentry: { n: 'Sentry', max: 2, on: 'ranged', p: 1, t: (l) => `A shot that hits a wall or the ground stays there and fires at enemies ${3 + l * 2} times` }, mines: { n: 'Mine Layer', max: 2, on: 'ranged', p: 1, t: (l) => `Missed shots turn into mines that wait ${4 + l * 6} seconds for someone to come near` },
  ride: { n: 'Rocket Ride', max: 2, on: 'ranged', p: 1, t: (l) => `Sneak while you shoot to fly off together with the shot${l > 1 ? ', much faster' : ''}` }, jackpot: { n: 'Jackpot', max: 2, on: 'ranged', p: 1, t: (l) => `One in ${14 - l * 4} shots is something crazy: a meteor, a black hole, a lightning strike or a giant fish` }, balloon: { n: 'Balloon', max: 2, on: 'ranged', p: 1, t: (l) => `Whoever you hit floats up helplessly for ${(0.8 + l * 0.7).toFixed(1)} seconds` },
  // tools
  tunnel: { n: 'Tunneler', max: 3, on: 'tool', t: (l) => `Every block you break opens a walkway ${2 + l * 2} blocks deep. Sneak to switch it off` }, treasure: { n: 'Treasure Hunter', max: 2, on: 'tool', t: (l) => `One in ${90 - l * 25} blocks you dig hides buried treasure` },
  // tools and armour
  soul: { n: 'Soulbound', max: 1, on: 'own', t: () => 'Stays with you when you die. Used up when it saves the item' },
  eff: { n: 'Overdrive', max: 3, on: 'tool', t: (l) => `Mines ${l + 1} times as fast` }, fort: { n: 'Fortune', max: 3, on: 'tool', t: (l) => `Ores give ${l + 1} times as much` }, ores: { n: 'Ore Magnet', max: 3, on: 'tool', t: (l) => `Breaking any block also rips out ores within ${1 + l * 2} blocks` }, blast: { n: 'Blast Mining', max: 2, on: 'tool', t: (l) => `Every block you break blows out a ball ${l * 2 + 3} blocks wide. Sneak to switch it off` }, midas: { n: 'Midas Touch', max: 2, on: 'tool', t: (l) => `${l * 6}% of the blocks you mine turn into coins` },
  // armour
  ward: { n: 'Force Field', max: 2, on: 'armour', bar: 1, t: (l) => `Swallows one whole hit every ${15 - l * 3} seconds, even a fall or an explosion` }, life: { n: 'Second Life', max: 2, on: 'armour', bar: 1, t: (l) => `A deadly hit leaves you alive and blasts enemies away, once every ${110 - l * 25} seconds` }, dodge: { n: 'Blink', max: 2, on: 'armour', t: (l) => `${l * 12}% chance to teleport out of an attack without a scratch` }, cloak: { n: 'Storm Cloak', max: 2, on: 'armour', t: (l) => `Lightning strikes back at whoever hits you for ${8 + l * 6} damage` }, thorn: { n: 'Thorns', max: 3, on: 'armour', t: (l) => `Whoever hurts you takes ${l * 30}% of the damage too, also from far away` }, aura: { n: 'Fire Aura', max: 2, on: 'armour', t: (l) => `Burns enemies within ${(3 + l * 0.8).toFixed(1)} blocks of you` },
  regen: { n: 'Troll Blood', max: 2, on: 'armour', t: (l) => `Heals ${(l * 2.4).toFixed(1)} health every second, even in a fight` }, trail: { n: 'Afterburner', max: 2, on: 'armour', t: (l) => `Sprint ${l * 12}% faster and leave a trail of fire` }, leap: { n: 'Air Walker', max: 2, on: 'armour', t: (l) => `${l} more jump${l > 1 ? 's' : ''} in mid-air` }, jet: { n: 'Jetpack', max: 3, on: 'armour', bar: 1, t: (l) => `Sneak to fly where you look for ${(2 + l * 1.5).toFixed(1)} seconds. Hold jump for a boost. Refuels on the ground. Look down to sneak normally` }, spider: { n: 'Spider Climb', max: 1, on: 'armour', t: () => 'Walk into a wall to climb it, as high as you like' }, feather: { n: 'Meteor Boots', max: 1, on: 'armour', t: () => 'No fall damage. Dropping 2 blocks or more sends out a shockwave instead' }, shade: { n: 'Shadow Step', max: 1, on: 'armour', t: () => 'Sneaking makes you invisible' }, magnet: { n: 'Magnet', max: 2, on: 'armour', t: (l) => `Pulls in items from ${4 + l * 4} blocks away` },
  mirror: { n: 'Mirror', max: 2, on: 'armour', bar: 1, t: (l) => `Sends a shot back at whoever fired it, every ${10 - l * 3} seconds` }, statue: { n: 'Statue', max: 2, on: 'armour', t: (l) => `Sneak on the ground to turn to stone: ${35 + l * 20}% less damage and nothing can push you` }, surf: { n: 'Water Walker', max: 1, on: 'armour', t: () => 'Run across water and lava. Sneak to sink' }, stomp: { n: 'Stomper', max: 2, on: 'armour', t: (l) => `Landing on someone deals ${8 + l * 8} damage and bounces you back up` }, volatile: { n: 'Last Laugh', max: 2, on: 'armour', t: (l) => `When you die you explode, ${3 + l * 1.5} blocks wide` },
  adrenal: { n: 'Adrenaline', max: 2, on: 'armour', t: (l) => `Below 40% health you run ${l * 25}% faster and take ${l * 15}% less damage` }, wisp: { n: 'Guardian Wisp', max: 2, on: 'armour', bar: 1, t: (l) => `A spirit follows you and shoots the nearest enemy every ${(3.4 - l * 0.8).toFixed(1)} seconds` }, feast: { n: 'Glutton', max: 1, on: 'armour', t: () => 'You eat and drink instantly, and food heals 50% more' }, decoy: { n: 'Decoy', max: 2, on: 'armour', bar: 1, t: (l) => `A hit that leaves you below half health turns you invisible for 3 seconds and leaves an exploding dummy behind. Ready again after ${40 - l * 10} seconds` },
};
const OLD = { sharp: 'echo', crit: 'rage', prot: 'ward', vital: 'life', swift: 'trail', smelt: 'midas' }; // enchantments from older saves
export const roman = (v) => ['', 'I', 'II', 'III', 'IV', 'V'][v] ?? v;

export const ITEMS = {};
const it = (id, d) => { ITEMS[id] = { id, max: 64, ...d }; };

const MATS = { wood: { n: 'Wooden', t: 0, c: ['#8a6236', '#b98a50', '#5c3f20'], sp: 2, d: 4 }, stone: { n: 'Stone', t: 1, c: ['#8c8f96', '#b9bcc4', '#5e6168'], sp: 3.6, d: 5 }, iron: { n: 'Iron', t: 2, c: ['#cfd6e0', '#ffffff', '#8b95a5'], sp: 5.5, d: 6.5 }, gold: { n: 'Golden', t: 2, c: ['#ffcf3f', '#fff2a8', '#c98a14'], sp: 8.5, d: 6 }, diamond: { n: 'Diamond', t: 3, c: ['#46e0e8', '#c8ffff', '#1f9fb0'], sp: 8, d: 8 }, emerald: { n: 'Emerald', t: 3, c: ['#2fc46a', '#b0ffd0', '#127a3c'], sp: 9.5, d: 7 }, obsidian: { n: 'Obsidian', t: 3, c: ['#4a3a78', '#a890e8', '#1e1634'], sp: 7, d: 9.5 }, crystal: { n: 'Crystal', t: 3, c: ['#b04aff', '#f0c8ff', '#6a1cb0'], sp: 9, d: 7.5 }, ruby: { n: 'Ruby', t: 3, c: ['#e0284a', '#ffb0bc', '#8a0f28'], sp: 8, d: 8.5 }, sapphire: { n: 'Sapphire', t: 3, c: ['#2f62e8', '#b8ccff', '#15308a'], sp: 8, d: 8.5 }, mythril: { n: 'Mythril', t: 3, c: ['#8fe0d0', '#ecfffa', '#4a8f88'], sp: 11, d: 9 }, bone: { n: 'Dragonbone', t: 3, c: ['#eadfc0', '#fffaf0', '#a8825a'], sp: 9, d: 10 } };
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
W('rapier', 'Duelist Rapier', 'melee', { dmg: 7.5, rate: 0.27, reach: 3.9, kb: 3, swing: 'stab', ab: 'flurry', crit: 0.15 });
W('mace', 'Morning Star', 'melee', { dmg: 14, rate: 0.85, reach: 3.4, kb: 11, swing: 'smash', ab: 'fissure', stagger: 1, big: 1 });
W('halberd', 'Dragon Halberd', 'melee', { dmg: 12, rate: 0.74, reach: 4.7, kb: 8, swing: 'slash', ab: 'breath', arc: 1, big: 1 });
W('whip', 'Viper Whip', 'melee', { dmg: 6, rate: 0.45, reach: 6.6, kb: 2, swing: 'slash', ab: 'yank', venom: 3 });
W('pan', 'Frying Pan', 'melee', { dmg: 8, rate: 0.6, reach: 3.1, kb: 18, swing: 'smash', ab: 'bonk' });
W('fish', 'Slap Fish', 'melee', { dmg: 4, rate: 0.3, reach: 3.3, kb: 20, swing: 'slash', ab: 'fishstorm', info: 'Barely hurts. Sends people flying anyway.' });
W('shield', 'Tower Shield', 'melee', { dmg: 6, rate: 0.6, reach: 2.9, kb: 10, swing: 'stab', ab: 'bash', guard: 0.5, info: 'Hold it and face your attacker to block.' });
W('crossbow', 'Siege Crossbow', 'ranged', { dmg: 26, rate: 1.25, proj: 'quarrel', speed: 80, kb: 9, pierce: 2, ab: 'snipe', gun: 1 });
W('rattler', 'Rattler', 'ranged', { dmg: 2.6, rate: 0.09, proj: 'pellet', speed: 75, spread: 0.035, kb: 1, ab: 'overdrive', gun: 1 });
W('boomerang', 'Ember Boomerang', 'ranged', { dmg: 11, rate: 0.9, proj: 'rang', speed: 27, kb: 7, ab: 'trirang', cast: 1, info: 'Comes back, and can hit again on the way.' });
W('phoenixbow', 'Phoenix Bow', 'ranged', { dmg: 16, rate: 0.3, proj: 'arrow', speed: 50, draw: 0.85, kb: 6, ab: 'firebird', burns: 2 });
W('venomstaff', 'Venom Staff', 'ranged', { dmg: 6, rate: 0.45, proj: 'venom', speed: 34, kb: 2, ab: 'cloud', cast: 1, venom: 3.5 });
W('petalstaff', 'Blossom Staff', 'ranged', { dmg: 7, rate: 0.42, proj: 'petal', speed: 38, kb: 2, ab: 'bloom', cast: 1, leech: 0.3 });
W('cometstaff', 'Comet Staff', 'ranged', { dmg: 10, rate: 0.7, proj: 'fire', speed: 32, kb: 5, aoe: 2.2, ab: 'meteor', cast: 1 });
W('greatsword', 'Colossus Greatsword', 'melee', { dmg: 13, rate: 0.85, reach: 4.5, kb: 9, swing: 'slash', ab: 'skycleave', arc: 1, big: 1, momentum: 1, info: 'The faster you move, the harder it hits: up to twice the damage.' });
W('claws', 'Beast Claws', 'melee', { dmg: 4.6, rate: 0.25, reach: 2.9, kb: 2, swing: 'slash', ab: 'pounce', dual: 1, frenzy: 1, info: 'Every hit in a row makes you attack faster, up to 75%. Stop hitting and you calm down.' });
W('chainsaw', 'Chainsaw', 'melee', { dmg: 3.1, rate: 0.12, reach: 3.1, kb: 0.6, swing: 'stab', ab: 'sawrush', saw: 1, gun: 1, tool: 'axe', tier: 2, speed: 9, info: 'Hold to keep sawing. Also cuts trees very fast.' });
W('flail', 'Chain Flail', 'melee', { dmg: 10, rate: 0.72, reach: 3.7, kb: 9, swing: 'smash', ab: 'wreckball', round: 1, info: 'Swings all the way around: hits everyone near you, also behind you.' });
W('gloves', 'Boxing Gloves', 'melee', { dmg: 5.6, rate: 0.28, reach: 2.8, kb: 3.5, swing: 'punch', ab: 'haymaker', dual: 1, boxer: 1, info: 'Every fourth punch in a row is an uppercut: double damage, and they fly.' });
W('trident', 'Tidal Trident', 'melee', { dmg: 9.5, rate: 0.52, reach: 5, kb: 6, swing: 'stab', ab: 'riptide', line: 1, big: 1, wet: 1, info: 'Goes through everyone in a line. Double damage when you or the target stand in water.' });
W('shuriken', 'Ninja Stars', 'ranged', { dmg: 4.2, rate: 0.5, proj: 'star', speed: 46, count: 3, spread: 0.05, kb: 2.5, bounces: 2, ab: 'starstorm', cast: 1, info: 'Throws three stars that bounce off walls and jump to the next enemy.' });
W('minigun', 'Storm Minigun', 'ranged', { dmg: 2.4, rate: 0.066, proj: 'pellet', speed: 78, spread: 0.055, kb: 0.8, ab: 'turret', gun: 1, big: 1, spin: 1, stream: 1, info: 'Hold to spin it up: it starts slow and ends up extremely fast. You walk slowly while firing.' });
W('railgun', 'Rail Rifle', 'ranged', { dmg: 29, rate: 0.45, draw: 1.1, kb: 10, reach: 60, ab: 'lockon', gun: 1, sp: 'rail', info: 'Hold to charge, let go to shoot. Goes through everyone and through walls (40% weaker behind a wall).' });
W('flamer', 'Flamethrower', 'ranged', { dmg: 2, rate: 0.1, kb: 0.5, reach: 7.5, ab: 'firewall', gun: 1, sp: 'flame', stream: 1, near: 1, burns: 0.5, info: 'Hold to spray fire over everyone close in front of you.' });
W('laser', 'Prism Laser', 'ranged', { dmg: 1.5, rate: 0.1, kb: 0.4, reach: 24, ab: 'deathray', gun: 1, sp: 'laser', stream: 1, info: 'Hold it on the same enemy: the beam gets hotter, up to 2.6× the damage after two seconds.' });
W('bubbler', 'Bubble Blaster', 'ranged', { dmg: 6, rate: 0.7, proj: 'bubble', speed: 21, kb: 1, ab: 'bigbubble', gun: 1, floats: 1.3, info: 'Traps enemies in a bubble that carries them up into the air.' });
W('tome', 'Chaos Tome', 'ranged', { dmg: 9, rate: 0.48, kb: 4, ab: 'wildmagic', cast: 1, sp: 'tome', info: 'Casts a random spell every time: fire, ice, poison, petals, stars or lightning.' });
W('yoyo', 'Razor Yo-yo', 'ranged', { dmg: 6.5, rate: 2.1, proj: 'yo', speed: 26, kb: 1.5, ab: 'triyo', cast: 1, info: 'Hangs in the air where you look and keeps cutting, then comes back.' });
W('guitar', 'Thunder Guitar', 'ranged', { dmg: 8.5, rate: 0.62, kb: 9, reach: 8, ab: 'solo', sp: 'riff', near: 1, cast: 1, big: 1, info: 'Sound waves hit everyone in front of you. Every third strum is a power chord that throws them.' });
W('orbital', 'Orbital Strike Cannon', 'ranged', { dmg: 34, rate: 2.4, orbital: 1, kb: 12, aoe: 5, ab: 'nuke', only: 1, rare: 1, gun: 1, info: 'Calls a giant beam down from the sky onto whatever you aim at, up to 90 blocks away. The blast also mines: you get the ores, the wood and a little of the dirt and stone.' });
W('glider', 'Sky Glider', 'gear', { rate: 0.4, glide: 1, dmg: 2, kb: 2, info: 'Hold it while falling to fly where you look. Sneak to drop.' });
W('radar', 'Crate Radar', 'gear', { rate: 0.4, radar: 1, dmg: 2, kb: 2, info: 'Hold it to see the nearest crates on your compass.' });
W('grapple', 'Grappling Hook', 'gear', { info: 'Pulls you to blocks, or players to you.',  rate: 0.5, grapple: 1, reach: 34, dmg: 2, kb: 2 });
W('wand', "Builder's Wand", 'gear', { info: 'Use it on a wall to extend the wall with matching blocks.', rate: 0.2, wand: 1, dmg: 2, kb: 2 });

const ARM = { leather: ['Leather', '#8a5a34', 1.2], iron: ['Iron', '#c8d0da', 2.2], gold: ['Golden', '#f4c542', 2], diamond: ['Diamond', '#4ddbe0', 3], emerald: ['Emerald', '#2fc46a', 2.7], obsidian: ['Obsidian', '#4a3a78', 3.3], crystal: ['Crystal', '#b04aff', 2.6], ruby: ['Ruby', '#e0284a', 2.9], sapphire: ['Sapphire', '#2f62e8', 2.9], mythril: ['Mythril', '#8fe0d0', 3.1], bone: ['Dragonbone', '#eadfc0', 3.4] };
['helmet', 'chest', 'legs', 'boots'].forEach((s, i) => { for (const [m, [n, c, a]] of Object.entries(ARM)) it(`${s}_${m}`, { n: `${n} ${['Helmet', 'Chestplate', 'Leggings', 'Boots'][i]}`, k: 'armour', slot: i, arm: a * [1, 1.9, 1.5, 0.9][i], color: c, mat: m, max: 1, loot: m === 'leather' ? 0 : 0.6 }); });

const food = (id, n, hp, o = {}) => it(id, { n, k: 'use', heal: hp, time: 0.9, max: 16, ...o, buffs: o.buffs ?? (o.buff ? [o.buff] : []), buff: o.buffs?.[0] ?? o.buff });
food('apple', 'Apple', 18); food('berries', 'Berries', 10, { max: 64 }); food('bread', 'Bread', 28); food('goldapple', 'Golden Apple', 60, { buff: ['regen', 8], max: 8 });
food('potion_heal', 'Health Potion', 50, { time: 0.45, max: 4 }); food('potion_speed', 'Speed Potion', 0, { buff: ['speed', 20], time: 0.45, max: 4 }); food('potion_power', 'Strength Potion', 0, { buff: ['power', 20], time: 0.45, max: 4 }); food('potion_jump', 'Leaping Potion', 0, { buff: ['jump', 20], time: 0.45, max: 4 });
food('cookie', 'Berry Cookie', 8, { time: 0.35, max: 64 }); food('stew', 'Mushroom Stew', 38, { max: 8 }); food('honeycake', 'Honey Cake', 30, { buff: ['speed', 10], max: 8 }); food('glowpie', 'Glowberry Pie', 42, { buff: ['regen', 6], max: 8 }); food('chili', 'Dragon Chili', 6, { buff: ['power', 12] });
food('megaapple', 'Enchanted Golden Apple', 100, { buffs: [['regen', 12], ['power', 12], ['stone', 12]], max: 4 });
for (const [id, n, b] of [['stone', 'Stoneskin Potion', 20], ['ghost', 'Invisibility Potion', 15], ['haste', 'Haste Potion', 40], ['ore', 'Ore Sight Potion', 40], ['feather', 'Feather Potion', 45]]) food('potion_' + id, n, 0, { buff: [id, b], time: 0.45, max: 4 });
const bomb = (id, n, info, o) => it(id, { n, k: 'throw', proj: id, speed: 21, max: 16, rate: 0.5, bomb: 1, info, ...o });
bomb('snowball', 'Snowball', 'Stings a little and slows for a moment.', { dmg: 3, rate: 0.2, speed: 27, max: 64 }); bomb('frostbomb', 'Frost Bomb', 'Freezes everyone nearby in place.', { dmg: 10, aoe: 4.5 }); bomb('firebomb', 'Fire Bomb', 'Bursts and leaves the ground burning for 5 seconds.', { dmg: 12, aoe: 3.2 });
bomb('voidbomb', 'Black Hole Bomb', 'Opens a black hole that sucks everyone in, then explodes.', { dmg: 9, aoe: 9, max: 4 }); bomb('stormbottle', 'Storm in a Bottle', 'Calls five lightning strikes where it lands.', { dmg: 12, aoe: 6, max: 8 }); bomb('boingbomb', 'Boing Bomb', 'No damage to you. Launches everyone sky-high, you included.', { dmg: 2, aoe: 5 });
it('grenade', { info: 'Bounces, then explodes and throws ragdolls around.',  n: 'Grenade', k: 'throw', proj: 'grenade', speed: 20, dmg: 24, aoe: 4.5, max: 16, rate: 0.5 }); it('pearl', { info: 'Teleports you to where it lands.', n: 'Warp Pearl', k: 'throw', proj: 'pearl', speed: 27, max: 8, rate: 0.5 });
it('bp_tower', { n: 'Instant Watchtower', k: 'bp', bp: 'tower', max: 4 }); it('bp_bridge', { n: 'Instant Bridge', k: 'bp', bp: 'bridge', max: 8 }); it('bp_fort', { n: 'Instant Fort', k: 'bp', bp: 'fort', max: 4 }); it('bp_house', { n: 'Instant House', k: 'bp', bp: 'house', max: 4 }); it('bp_stairs', { n: 'Instant Stairway', k: 'bp', bp: 'stairs', max: 8 }); it('bp_bunker', { n: 'Instant Bunker', k: 'bp', bp: 'bunker', max: 4 }); it('bp_pyramid', { n: 'Instant Pyramid', k: 'bp', bp: 'pyramid', max: 4 });
for (const [k, t] of Object.entries({ tower: 'an 11-block lookout tower you can climb', bridge: 'a 22-block bridge with torches', fort: 'a stone fort with walls and corner towers', house: 'a furnished house with a roof', stairs: 'a staircase 16 blocks up', bunker: 'a closed stone bunker around you with a workbench inside', pyramid: 'a hollow sandstone pyramid' })) ITEMS['bp_' + k].info = `Builds ${t}. You see its outline before you place it.`;
for (const [id, n] of [['coal', 'Coal'], ['iron', 'Iron'], ['gold', 'Gold'], ['emerald', 'Emerald'], ['diamond', 'Diamond'], ['crystal', 'Arcane Crystal'], ['stick', 'Stick'], ['ruby', 'Ruby'], ['sapphire', 'Sapphire'], ['mythril', 'Mythril Ingot'], ['bone', 'Dragon Bone']]) it(id, { n, k: 'mat', max: 99 });
it('coin', { n: 'Coins', k: 'mat', max: 9999, info: 'Spend them in the shop. You drop them when you die, like everything else.' });
for (const [k, t] of [['ruby', 'Sometimes found while mining any ore.'], ['sapphire', 'Sometimes found while mining any ore.'], ['mythril', 'Rarely found while mining deep ores.'], ['bone', 'Found in good crates, or buy it in the shop.']]) ITEMS[k].info = t;
for (const b of BLOCKS) if (b.cat) ITEMS[b.key] = { id: b.key, n: b.name, k: 'block', block: b.id, max: 99, info: { craft: 'Stand near it to craft gear with better odds of a high rarity.', enchant: 'Use it to add or reroll enchantments.', forge: 'Use it to raise an item to the next rarity.', tnt: 'Use it to light it, then run.' }[b.use] ?? { jumppad: 'Launches whoever steps on it into the air.', scaffold: 'You can climb it.', torch: 'Lights up the dark.', magma: 'Hot: burns your feet unless you sneak.', cactus: 'Hurts to touch.', ice: 'Slippery.' }[b.key] ?? (b.light > 8 ? 'Gives off light.' : undefined) };
export const CRATE_N = [1, 1, 1, 2, 2, 3], CRATE_O = [1, 2, 3, 3, 4, 5]; // gear and other things in a crate, by rarity
for (const [r, id] of CRATES.entries()) { const b = BLOCKS[id]; ITEMS[b.key] = { id: b.key, n: b.name, k: 'block', block: id, max: 99, info: `Holds ${CRATE_N[r]} piece${CRATE_N[r] > 1 ? 's' : ''} of gear, ${CRATE_O[r]} other things and coins. The first piece is always at least ${RAR[r].n}.` }; }

export const isBlock = (i) => ITEMS[i?.id]?.k === 'block';
export const rated = (id) => ITEMS[id]?.max === 1;
export const mk = (id, n = 1, r = 0, e = null) => ({ id, n, r, e });
/** Weapons that come in different materials. Tools and armour have one item per material instead. */
export const hasMat = (id) => ITEMS[id]?.loot === 1 && (ITEMS[id].k === 'melee' || ITEMS[id].k === 'ranged');
export const matOf = (i) => MATP[i?.m ?? ITEMS[i?.id]?.mat];
export const nameOf = (i) => (i.v ? 'Vengeful ' : '') + (i.m ? MATP[i.m].n + ' ' : '') + ITEMS[i.id].n;
/** Changes whenever an item has to be redrawn. */
export const itemKey = (i) => (i ? [i.id, i.r, i.m, i.a, i.v, JSON.stringify(i.e ?? 0)].join() : '');
export const roomOf = (i) => 2 + i.r * 2 + (matOf(i)?.room ?? 0);
const classOf = (d) => d.k === 'melee' ? ['held', 'weapon', 'melee'] : d.k === 'ranged' ? ['held', 'weapon', 'ranged'] : d.k === 'tool' ? ['held', 'own', 'tool', ...(d.tool === 'axe' ? ['melee'] : [])] : d.k === 'armour' ? ['own', 'armour'] : d.k === 'gear' ? ['held'] : [];
const pickOf = (a, rnd) => a[(rnd() * a.length) | 0];
/** Better rarities lean towards better materials. */
const rollMat = (r, rnd) => MATK[clamp(Math.floor(r * 1.5 + rnd() * 5), 0, MATK.length - 1)];
export const enchantsFor = (id) => { const d = ITEMS[id], c = classOf(d); return Object.keys(ENCH).filter((k) => c.includes(ENCH[k].on) && !(ENCH[k].p && !d.proj) && !((d.grab || d.orbital || d.stream || id === 'yoyo') && k === 'auto') && !(d.stream && k === 'snipe') && !(d.saw && ['lunge', 'phase', 'wave', 'twister', 'rage', 'hurl'].includes(k)) && !(id === 'yoyo' && ['snipe', 'tele', 'home'].includes(k)) && !(['boomerang', 'yoyo'].includes(id) && ['bounce', 'ghost', 'sentry', 'mines'].includes(k)) && !(d.grab && k === 'snipe')); };
export function rollRarity(luck = 0, rnd = Math.random) { const w = RAR.map((r, i) => r.w * (1 + luck * i * 0.8)); let x = rnd() * w.reduce((a, b) => a + b); for (let i = 0; i < 6; i++) if ((x -= w[i]) <= 0) return i; return 0; }
export function addEnchant(item, rnd = Math.random) { const o = enchantsFor(item.id).filter((k) => (item.e?.[k] ?? 0) < ENCH[k].max && !(k === 'revenge' && item.v)); if (!o.length) return null; const k = o[(rnd() * o.length) | 0]; item.e = { ...item.e, [k]: (item.e?.[k] ?? 0) + 1 }; return k; }
/** Make an item with a random (or fixed) rarity and matching enchantments. */
export function roll(id, luck = 0, r = null, rnd = Math.random, m = null) {
  const i = mk(id, 1, 0); if (!rated(id)) return i; i.r = r ?? rollRarity(luck, rnd); if (hasMat(id)) i.m = m ?? rollMat(i.r, rnd); rollAbility(i, rnd);
  let n = [0.3, 1, 2, 3, 4.5, 7][i.r]; n = (n | 0) + (rnd() < n % 1 ? 1 : 0) + ((i.m ?? ITEMS[id].mat) === 'emerald' ? 1 : 0); while (n-- > 0) addEnchant(i, rnd); return i;
}
export const ench = (i, k) => i?.e?.[k] ?? 0;
/** What is left of an item after its owner dies: null, or the item that stays. Revenge only works for what you hold. */
export function survives(i, held) { const v = held && ench(i, 'revenge') > 0 && !i.v, s = ench(i, 'soul') > 0; if (!v && !s) return null; const { [v ? 'revenge' : 'soul']: _, ...e } = i.e; return { ...i, e: Object.keys(e).length ? e : null, ...(v ? { r: 5, v: 1 } : null) }; }
/** Which abilities an item can get. About a third of the time it is the one it is known for. */
export function abilityPool(id) { const d = ITEMS[id]; if (!d?.ab) return []; if (d.only) return [d.ab]; return [...new Set([d.ab, ...(d.k === 'tool' ? POOL[d.tool] : d.k === 'ranged' ? [...POOL.ranged, ...(d.spread ? ['overdrive'] : [])] : POOL.melee)])]; }
export function rollAbility(i, rnd = Math.random, not = null) { const d = ITEMS[i.id], p = abilityPool(i.id).filter((k) => k !== not); if (!p.length) return; i.a = rnd() < 0.34 && d.ab !== not ? d.ab : pickOf(p, rnd); }
/** Combined numbers for an item instance. */
export function stat(i) {
  const d = ITEMS[i?.id] ?? { dmg: 2, rate: 0.35, reach: 3, kb: 3.5, swing: 'punch' }, r = i?.r ?? 0, m = RAR[r].m, P = d.k === 'armour' ? {} : matOf(i) ?? {}, own = i?.m ? P : {}, au = ench(i, 'auto'), le = ench(i, 'leech');
  return { ...d, dmg: (d.dmg ?? 2) * m * (own.d ?? 1) * (au ? 0.67 : 1) * (i?.v ? 2 : 1), ...(au ? { draw: 0 } : null), rate: (((d.rate ?? 0.4) + (au ? d.draw ?? 0 : 0)) * (own.rate ?? 1)) / (1 + r * 0.05) / (1 + au * 0.9), reach: (d.reach ?? 3) + r * 0.08 + ench(i, 'titan') * 1.2, kb: (d.kb ?? 3) * (P.kb ?? 1), crit: 0.05 + (d.crit ?? 0) + (P.crit ?? 0) + r * 0.02, leech: (d.leech ?? 0) + (P.leech ?? 0) + (le ? 0.05 + le * 0.1 : 0), burns: (d.burns ?? 0) + (P.burns ?? 0), chill: P.chill ?? 0 };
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
  flurry: { n: 'Hundred Stabs', min: 0, cd: 6, d: 'Eight lightning-fast stabs; the last one sends them flying' }, fissure: { n: 'Fissure', min: 0, cd: 8, d: 'Split the ground in a line and launch everyone on it' }, breath: { n: 'Dragon Breath', min: 0, cd: 9, d: 'Breathe a cone of fire that leaves the ground burning' }, yank: { n: 'Snake Snatch', min: 0, cd: 5, d: 'Grab an enemy from far away and pull them to you' }, bonk: { n: 'Bonk', min: 0, cd: 8, d: 'One huge hit that stuns. You will hear it' }, fishstorm: { n: 'Fish Storm', min: 0, cd: 7, d: 'Throw a whole shoal of fish' }, bash: { n: 'Shield Charge', min: 0, cd: 6, d: 'Charge ahead and bowl everyone over' },
  snipe: { n: 'Deadeye', min: 0, cd: 8, d: 'One extremely fast bolt that goes through everyone in line' }, overdrive: { n: 'Overdrive', min: 0, cd: 10, d: 'Empty the whole magazine in one burst' }, trirang: { n: 'Triple Throw', min: 0, cd: 6, d: 'Throw three boomerangs at once' }, firebird: { n: 'Firebirds', min: 0, cd: 9, d: 'Release burning birds that chase enemies' }, cloud: { n: 'Toxic Cloud', min: 0, cd: 9, d: 'Cover an area in poison gas' }, bloom: { n: 'Full Bloom', min: 0, cd: 14, d: 'Heal yourself, cure poison and fire, and push enemies away' }, meteor: { n: 'Meteor Shower', min: 0, cd: 12, d: 'Call down meteors where you aim' },
  skycleave: { n: 'Sky Cleaver', min: 0, cd: 8, d: 'A giant wave cuts through everyone in front of you, even behind walls' }, pounce: { n: 'Pounce', min: 0, cd: 6, d: 'Leap onto the enemy you look at and tear into them' }, sawrush: { n: 'Saw Rush', min: 0, cd: 9, d: 'The saw drags you forward and cuts up everyone in the way. You can steer' }, wreckball: { n: 'Wrecking Ball', min: 0, cd: 7, d: 'Throw a huge iron ball that knocks everyone over, and again on its way back' }, haymaker: { n: 'Rocket Punch', min: 0, cd: 8, d: 'Dash in with one giant punch. Your victim flies off and bowls over the others' }, riptide: { n: 'Riptide', min: 0, cd: 6, d: 'Shoot yourself through the air where you look and ram everyone on the way' },
  starstorm: { n: 'Star Storm', min: 0, cd: 9, d: 'Bouncing stars fly out in every direction' }, turret: { n: 'Turret', min: 0, cd: 16, d: 'Put down a turret that shoots at enemies for 11 seconds' }, lockon: { n: 'Lock-On', min: 0, cd: 10, d: 'Marks the enemies in front of you, then hits every one of them, even through walls' }, firewall: { n: 'Wall of Fire', min: 0, cd: 10, d: 'A wide wall of flames that burns for 5 seconds' }, deathray: { n: 'Death Ray', min: 0, cd: 13, d: 'A thick beam for a second and a half. Sweep it over everyone' }, bigbubble: { n: 'Big Bubble', min: 0, cd: 11, d: 'Traps everyone in an area, lifts them up, then pops and slams them down' }, wildmagic: { n: 'Wild Magic', min: 0, cd: 9, d: 'Casts a random big ability. Even you do not know which one' }, triyo: { n: 'Triple Yo-yo', min: 0, cd: 8, d: 'Three yo-yos at once, side by side' }, solo: { n: 'Guitar Solo', min: 0, cd: 14, d: 'Two seconds of music that heals you and hurts everyone around you' },
  nuke: { n: 'NUKE', min: 0, cd: 45, d: 'A whole swarm of sky beams comes down at once over a huge area. Slower than a normal shot, but every beam is much stronger, and they mine too' },
  orbit: { n: 'Blade Orbit', min: 0, cd: 11, d: 'Spinning blades circle you for 5 seconds and cut whoever comes close' }, timestop: { n: 'Time Stop', min: 0, cd: 15, d: 'Freeze everyone around you in place for 2 seconds' }, overload: { n: 'Overload', min: 0, cd: 16, d: 'Strength and speed for 7 seconds' }, tornado: { n: 'Tornado', min: 0, cd: 11, d: 'Send out a whirlwind that sucks people up' }, rewind: { n: 'Rewind', min: 0, cd: 13, d: 'Jump back to where you were 4 seconds ago, with the health you had then' }, bubble: { n: 'Bubble Shield', min: 0, cd: 17, d: 'Nothing can hurt you for 2.5 seconds' },
};
const POOL = {
  melee: ['whirl', 'leapchop', 'launch', 'dash', 'slam', 'reap', 'throw', 'blink', 'flurry', 'fissure', 'breath', 'yank', 'bonk', 'bash', 'orbit', 'timestop', 'overload', 'tornado', 'rewind', 'bubble', 'firering', 'thunder', 'pulse', 'skycleave', 'pounce', 'wreckball', 'haymaker', 'riptide'],
  ranged: ['volley', 'rocketjump', 'cluster', 'firering', 'icewall', 'thunder', 'vortex', 'pulse', 'snipe', 'trirang', 'firebird', 'cloud', 'bloom', 'meteor', 'blink', 'timestop', 'tornado', 'overload', 'rewind', 'bubble', 'orbit', 'starstorm', 'turret', 'lockon', 'firewall', 'deathray', 'bigbubble', 'wildmagic'],
  pick: ['drill', 'whirl', 'slam', 'fissure', 'rewind', 'rocketjump', 'bubble'], axe: ['leapchop', 'whirl', 'slam', 'fissure', 'throw', 'orbit', 'overload'], shovel: ['launch', 'fissure', 'tornado', 'whirl', 'drill', 'pulse', 'bash'],
};
/** Special weapons always have their ability. Plain tools and swords need to be Uncommon, or Rare for the strongest digging one. */
const unlock = (i, a) => (ITEMS[i.id].loot === 1 ? 0 : a === 'drill' ? 2 : 1);
export const abilityOf = (i) => { const a = i?.a ?? ITEMS[i?.id]?.ab; return a && i.r >= unlock(i, a) ? { id: a, ...ABIL[a], cd: ABIL[a].cd * (1 - i.r * 0.08) * (matOf(i)?.cd ?? 1) * (i.v ? 0.5 : 1) } : null; };

const BUFF = { regen: 'Regeneration', speed: 'Speed', power: 'Strength', jump: 'High jump', stone: 'Stoneskin', ghost: 'Invisibility', haste: 'Haste', ore: 'Ore sight', feather: 'Slow fall' };
const BUFFT = { regen: 'heals you over time', speed: 'you run 35% faster', power: 'you deal 35% more damage', jump: 'you jump much higher', stone: 'you take 35% less damage', ghost: 'nobody can see you until you hit someone', haste: 'you mine twice as fast', ore: 'ores glow through walls', feather: 'you float down and take no fall damage' };
export const buffName = (k) => BUFF[k] ?? k;
const TYPE = { melee: 'Melee weapon', ranged: 'Ranged weapon', tool: 'Tool', armour: 'Armour', gear: 'Gadget', use: 'Food', throw: 'Throwable', bp: 'Instant building', mat: 'Material', block: 'Block' };
const needName = (k) => (k === '#planks' ? 'Planks' : ITEMS[k].n), cap1 = (t) => t[0].toUpperCase() + t.slice(1);
/** Everything there is to say about an item, in parts, for the item card. */
export function details(i) {
  const d = ITEMS[i.id], s = stat(i), D = { type: d.id.startsWith('potion') ? 'Potion' : TYPE[d.k], stats: [], notes: [], ab: null, ench: [], room: 0, make: null, uses: null }, S = (k, v) => D.stats.push([k, v]), N = (t) => D.notes.push(t);
  if (['melee', 'ranged', 'tool'].includes(d.k)) { S('Damage', s.dmg.toFixed(1) + (d.count ? ' × ' + d.count : '')); S('Speed', `${(1 / (s.rate + (d.draw ?? 0))).toFixed(1)} a second`); S('Critical', Math.round(s.crit * 100) + '%'); if (d.k === 'melee') S('Reach', s.reach.toFixed(1) + ' blocks'); if (d.sp && d.reach) S('Range', Math.round(d.reach) + ' blocks'); }
  if (d.k === 'tool') { const g = DIG[i.r], w = g.r * 2 + 1; S('Mines', `${w}×${w}${g.d > 1 ? '×' + g.d : ''}`); S('Mining speed', (d.speed * g.s * (1 + ench(i, 'eff'))).toFixed(0) + '×'); if (d.tool === 'pick' && g.x) N(`X-ray: see ores through walls within ${g.x} blocks`); if (g.vein) N(d.tool === 'axe' ? 'Cuts down whole trees at once' : 'Mines whole ore veins at once'); else if (d.tool === 'axe' && i.r >= 1) N('Cuts down whole trees at once'); }
  if (i.v) N('Back from the dead: double damage, and its ability is ready twice as fast'); if (d.k === 'armour') { S('Armour', (d.arm * RAR[i.r].m).toFixed(1)); } { const P = matOf(i), plain = !i.m && P && !(P.room || P.burns || P.chill || P.cd || P.speed || P.leech || P.kb || P.crit || P === MATP.emerald), t = P && (d.k === 'armour' ? P.arm : plain ? null : P.t); if (t) D.mat = { n: P.n, t }; }
  if (d.heal) S('Heals', d.heal + ' health'); for (const [k, t] of d.buffs ?? []) { S(BUFF[k], t + ' seconds'); N(`${BUFF[k]}: ${BUFFT[k]}`); }
  if (d.aoe) S('Blast', (d.aoe * (d.k === 'ranged' ? 1 + i.r * 0.06 : 1)).toFixed(1) + ' blocks'); if (d.k === 'throw' && d.dmg) S('Damage', d.dmg); if (d.glide) { S('Glide speed', (9 + i.r * 1.3).toFixed(0) + ' blocks/s'); } if (d.radar) S('Range', 24 + i.r * 7 + ' blocks'); if (d.grapple) S('Range', 34 + i.r * 5 + ' blocks'); if (d.wand) S('Blocks at once', 'up to ' + [9, 16, 25, 49, 81, 169][i.r]); if (d.guard) S('Blocks', Math.round(Math.min(0.85, d.guard + i.r * 0.05) * 100) + '% from the front');
  if (d.back) N('Double damage from behind'); if (d.stagger) N('Heavy hits knock enemies off their feet'); if (d.rag) N('Every hit turns the target into a ragdoll'); if (d.grab) N('Hold to grab a player or block, let go to throw it'); if (d.venom) N('Poisons whoever it hits'); if (d.burns) N('Sets whoever it hits on fire'); if (d.pierce) N(`Goes through ${d.pierce + i.r} enemies`); if (d.leech) N(`Heals you for ${Math.round(d.leech * 100)}% of the damage`); if (d.info) N(d.info);
  if (d.k === 'block' && !d.info) N('Place it to build.');
  const a = i.a ?? d.ab; if (a) { const u = unlock(i, a); D.ab = { n: ABIL[a].n, d: ABIL[a].d, cd: ABIL[a].cd * (1 - i.r * 0.08) * (matOf(i)?.cd ?? 1) * (i.v ? 0.5 : 1), at: i.r >= u ? null : RAR[u].n }; }
  if (rated(i.id) && enchantsFor(i.id).length) { D.room = roomOf(i); for (const [k, v] of Object.entries(i.e ?? {})) if (ENCH[k]) D.ench.push({ n: ENCH[k].n, v, max: ENCH[k].max, t: ENCH[k].t(v) }); }
  const rc = RECIPES.find((r) => r.out === i.id); if (rc) D.make = Object.entries(needOf(rc, i.m)).map(([k, n]) => `${n} ${needName(k)}`).join(', ') + (rc.n > 1 ? ` (makes ${rc.n})` : ''); else if (d.loot) D.make = 'Only found in crates';
  if (!rated(i.id)) { const u = [...new Set(RECIPES.filter((r) => Object.keys(r.need).some((k) => k === i.id || (k === '#planks' && i.id.endsWith('_planks')))).map((r) => ITEMS[r.out].n))]; if (u.length) D.uses = u.slice(0, 6).join(', ') + (u.length > 6 ? ` and ${u.length - 6} more` : ''); }
  return D;
}
/** The same as short lines, for the mouse-over box. */
export function describe(i) {
  const D = details(i), L = []; if (D.stats.length) L.push(D.stats.map(([k, v]) => `${k} ${v}`).join(' · ')); if (D.mat) L.push(D.mat.t); L.push(...D.notes); if (!L.length) L.push(D.type);
  for (const e of D.ench) L.push(`✦ ${e.n} ${roman(e.v)}: ${e.t}`); if (D.ab) L.push(D.ab.at ? `◇ ${D.ab.n} unlocks at ${D.ab.at}` : `◆ ${D.ab.n}: ${cap1(D.ab.d)}`); return L;
}

export const armourLook = (i) => { if (!i) return null; const d = ITEMS[i.id]; return d?.k === 'armour' ? { color: rgb(d.color).map((v) => v ** 2.2), accent: rgb(RAR[i.r].c).map((v) => v ** 2.2), glow: i.r >= 2 ? 0.5 + i.r * 0.2 : 0 } : null; };

// ---- recipes ----
export const RECIPES = []; const rc = (out, n, need) => RECIPES.push({ out, n, need });
for (const w of ['oak', 'birch', 'pine', 'cherry']) rc(w + '_planks', 4, { [w + '_log']: 1 });
rc('stick', 4, { '#planks': 2 }); rc('torch', 6, { stick: 1, coal: 1 });
for (const [m, k] of [['wood', '#planks'], ['stone', 'cobble'], ['iron', 'iron'], ['gold', 'gold'], ['diamond', 'diamond'], ['emerald', 'emerald'], ['obsidian', 'obsidian'], ['crystal', 'crystal'], ['ruby', 'ruby'], ['sapphire', 'sapphire'], ['mythril', 'mythril'], ['bone', 'bone']]) { rc('sword_' + m, 1, { [k]: 2, stick: 1 }); rc('pick_' + m, 1, { [k]: 3, stick: 2 }); rc('axe_' + m, 1, { [k]: 3, stick: 2 }); rc('shovel_' + m, 1, { [k]: 1, stick: 2 }); }
['helmet', 'chest', 'legs', 'boots'].forEach((s, i) => { for (const m of ['iron', 'gold', 'diamond', 'emerald', 'obsidian', 'crystal', 'ruby', 'sapphire', 'mythril', 'bone']) rc(`${s}_${m}`, 1, { [m]: [5, 8, 7, 4][i] }); });
rc('katana', 1, { iron: 4, crystal: 2, stick: 1 }); rc('hammer', 1, { iron: 8, obsidian: 2, stick: 2 }); rc('scythe', 1, { iron: 4, emerald: 2, stick: 3 }); rc('spear', 1, { iron: 3, crystal: 1, stick: 4 }); rc('daggers', 1, { iron: 4, emerald: 1, stick: 2 });
rc('bow', 1, { stick: 5, iron: 1 }); rc('blunderbuss', 1, { iron: 6, '#planks': 4, coal: 3 }); rc('launcher', 1, { iron: 10, tnt: 3, crystal: 1 }); rc('firestaff', 1, { magma: 4, crystal: 2, stick: 3 }); rc('icestaff', 1, { ice: 6, crystal: 2, stick: 3 }); rc('stormstaff', 1, { gold: 4, crystal: 3, stick: 3 }); rc('ragcannon', 1, { iron: 8, emerald: 3, crystal: 2 }); rc('gauntlet', 1, { gold: 6, diamond: 2, crystal: 4 }); rc('grapple', 1, { iron: 3, stick: 3 }); rc('wand', 1, { gold: 2, crystal: 1, stick: 2 });
rc('rapier', 1, { iron: 4, gold: 2, stick: 1 }); rc('mace', 1, { iron: 7, cobble: 12, stick: 2 }); rc('halberd', 1, { iron: 6, emerald: 2, stick: 4 }); rc('whip', 1, { hay: 4, glowshroom: 2, stick: 2 }); rc('pan', 1, { iron: 6, stick: 1 }); rc('shield', 1, { '#planks': 6, iron: 5 }); rc('crossbow', 1, { iron: 5, stick: 6, crystal: 1 }); rc('rattler', 1, { iron: 12, gold: 4, coal: 8 }); rc('boomerang', 1, { '#planks': 4, gold: 3, magma: 1 }); rc('phoenixbow', 1, { gold: 6, magma: 3, stick: 5 }); rc('venomstaff', 1, { glowshroom: 4, crystal: 2, stick: 3 }); rc('petalstaff', 1, { flower_red: 4, crystal: 2, stick: 3 }); rc('cometstaff', 1, { magma: 6, crystal: 3, diamond: 1, stick: 3 }); rc('greatsword', 1, { iron: 8, cobble: 8, stick: 2 }); rc('claws', 1, { iron: 5, hay: 2, stick: 1 }); rc('chainsaw', 1, { iron: 9, coal: 6, gold: 2 }); rc('flail', 1, { iron: 7, cobble: 6, stick: 2 }); rc('gloves', 1, { iron: 3, hay: 6, flower_red: 2 }); rc('trident', 1, { iron: 4, sapphire: 2, stick: 4 }); rc('shuriken', 1, { iron: 6, coal: 2 }); rc('minigun', 1, { iron: 16, gold: 6, coal: 10, crystal: 1 }); rc('railgun', 1, { iron: 8, diamond: 3, crystal: 3 }); rc('flamer', 1, { iron: 8, magma: 5, coal: 6 }); rc('laser', 1, { iron: 5, glass: 4, ruby: 2, crystal: 2 }); rc('bubbler', 1, { iron: 5, glass: 6, flower_blue: 2 }); rc('tome', 1, { bookshelf: 2, crystal: 3, emerald: 1 }); rc('yoyo', 1, { '#planks': 4, iron: 3, stick: 1 }); rc('guitar', 1, { '#planks': 8, iron: 3, gold: 3 }); rc('orbital', 1, { iron: 14, diamond: 6, crystal: 8, obsidian: 6, mythril: 2 }); rc('glider', 1, { stick: 6, hay: 4, iron: 1 }); rc('radar', 1, { iron: 4, gold: 2, crystal: 1 });
rc('snowball', 8, { snow: 1 }); rc('frostbomb', 2, { ice: 2, coal: 2 }); rc('firebomb', 2, { glass: 1, magma: 1 }); rc('voidbomb', 1, { obsidian: 1, crystal: 2, coal: 2 }); rc('stormbottle', 2, { glass: 2, crystal: 1 }); rc('boingbomb', 3, { jumppad: 1, coal: 2 });
rc('cookie', 6, { hay: 1, berries: 2 }); rc('stew', 1, { mushroom: 2 }); rc('honeycake', 1, { hay: 1, flower_yellow: 2 }); rc('glowpie', 1, { hay: 1, glowshroom: 1, berries: 3 }); rc('chili', 2, { berries: 4, magma: 1 }); rc('megaapple', 1, { goldapple: 1, emerald: 4, crystal: 2 });
rc('potion_stone', 1, { glowshroom: 1, cobble: 8 }); rc('potion_ghost', 1, { glowshroom: 2, crystal: 1 }); rc('potion_haste', 1, { glowshroom: 1, gold: 1 }); rc('potion_ore', 1, { glowshroom: 1, coal: 4 }); rc('potion_feather', 1, { glowshroom: 1, flower_blue: 1, hay: 1 });
rc('bp_stairs', 1, { '#planks': 12 }); rc('bp_bunker', 1, { stonebrick: 20, torch: 2 }); rc('bp_pyramid', 1, { sandstone: 32 });
rc('workbench', 1, { '#planks': 4 }); rc('enchanter', 1, { obsidian: 4, diamond: 2, crystal: 1 }); rc('forge', 1, { cobble: 8, iron: 4, magma: 2 }); rc('tnt', 2, { sand: 4, coal: 3 }); rc('grenade', 3, { iron: 1, coal: 2 }); rc('pearl', 2, { crystal: 1, emerald: 1 }); rc('jumppad', 2, { iron: 3, crystal: 1 }); rc('scaffold', 8, { stick: 6 });
rc('goldapple', 1, { apple: 1, gold: 4 }); rc('bread', 2, { hay: 1 }); rc('potion_heal', 1, { mushroom: 1, berries: 2 }); rc('potion_speed', 1, { glowshroom: 1, flower_yellow: 1 }); rc('potion_power', 1, { glowshroom: 1, flower_red: 1 }); rc('potion_jump', 1, { glowshroom: 1, flower_blue: 1 });
rc('bp_bridge', 1, { '#planks': 12 }); rc('bp_tower', 1, { cobble: 24, '#planks': 8 }); rc('bp_fort', 1, { stonebrick: 24 }); rc('bp_house', 1, { '#planks': 24, glass: 2 });
rc('stonebrick', 4, { cobble: 4 }); rc('mossbrick', 4, { cobble: 4, moss: 1 }); rc('brick', 4, { terra_red: 2, dirt: 2 }); rc('marble_tile', 4, { marble: 4 }); rc('marble', 4, { stone: 4 }); rc('marble', 4, { cobble: 4, snow: 1 }); rc('rooftile', 4, { dirt: 4, coal: 1 }); rc('glass', 4, { sand: 4 }); rc('plate', 4, { iron: 2 }); rc('lamp', 2, { glass: 1, torch: 2 }); rc('bookshelf', 1, { '#planks': 4 }); rc('goldblock', 1, { gold: 6 }); rc('diamondblock', 1, { diamond: 6 });
for (const m of ['oak_planks', 'cobble', 'stonebrick', 'brick', 'marble', 'rooftile']) { rc(m + '_slab', 2, { [m]: 1 }); rc(m + '_stair0', 2, { [m]: 2 }); }
for (const c of ['white', 'gray', 'black', 'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink', 'brown']) rc('con_' + c, 8, { sand: 4, gravel: 4 });
for (const c of ['red', 'blue', 'green', 'purple']) rc('glass_' + c, 4, { glass: 4 }); for (const c of ['cyan', 'magenta', 'amber', 'lime']) rc('neon_' + c, 4, { glass: 2, coal: 1, iron: 1 });

/** What a recipe costs when the weapon is made from material m instead of iron. */
export function needOf(r, m) { if (!m || !hasMat(r.out)) return r.need; const raw = MATP[m].raw, { iron = 0, ...o } = r.need, n = Math.max(3, Math.min(8, iron)); return { [raw]: n + (o[raw] ?? 0), ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== raw)) }; }
/** Recipes that only differ in material become one entry: {key, n: name, v: [{out, n, m, need}]}. */
export const GROUPS = []; {
  const KIT = { sword: 'Sword', pick: 'Pickaxe', axe: 'Axe', shovel: 'Shovel', helmet: 'Helmet', chest: 'Chestplate', legs: 'Leggings', boots: 'Boots' }, by = new Map();
  for (const r of RECIPES) { const d = ITEMS[r.out], k = d.mat ? r.out.split('_')[0] : null; if (k && KIT[k]) { if (!by.has(k)) { const g = { key: k, n: KIT[k], v: [] }; by.set(k, g); GROUPS.push(g); } by.get(k).v.push({ ...r, mat: d.mat }); } else if (hasMat(r.out)) GROUPS.push({ key: r.out, n: d.n, v: MATK.map((m) => ({ ...r, m, mat: m, need: needOf(r, m) })) }); else GROUPS.push({ key: r.out + RECIPES.indexOf(r), n: d.n, v: [r] }); }
}

// ---- loot ----
const LOOTW = Object.values(ITEMS).filter((d) => d.loot === 1 && !d.rare).map((d) => d.id), LOOTA = Object.values(ITEMS).filter((d) => d.loot === 0.6).map((d) => d.id), TOOLS = ['iron', 'gold', 'diamond', 'emerald', 'obsidian', 'crystal', 'ruby', 'sapphire', 'mythril', 'bone'].flatMap((m) => ['sword_', 'pick_', 'axe_'].map((t) => t + m));
const BASIC = [['apple', 4], ['bread', 3], ['torch', 12], ['iron', 5], ['grenade', 2], ['oak_planks', 32], ['cobble', 32], ['cookie', 6], ['snowball', 16]], GOOD = [['gold', 5], ['crystal', 2], ['pearl', 2], ['potion_heal', 1], ['potion_speed', 1], ['potion_jump', 1], ['grenade', 4], ['tnt', 2], ['bp_bridge', 1], ['bp_tower', 1], ['bp_stairs', 1], ['stew', 1], ['honeycake', 1], ['chili', 2], ['frostbomb', 2], ['firebomb', 2], ['boingbomb', 2], ['stormbottle', 1], ['potion_haste', 1], ['potion_ore', 1], ['potion_feather', 1], ['potion_stone', 1]], BEST = [['diamond', 4], ['crystal', 5], ['goldapple', 2], ['potion_power', 1], ['emerald', 3], ['bp_fort', 1], ['bp_house', 1], ['tnt', 4], ['ruby', 3], ['sapphire', 3], ['mythril', 3], ['bone', 2], ['bp_bunker', 1], ['bp_pyramid', 1], ['voidbomb', 1], ['stormbottle', 3], ['megaapple', 1], ['glowpie', 2], ['potion_ghost', 1]];
/** What a crate of rarity r (0-5) holds. The first item always matches the crate or beats it by one. */
export function crateLoot(r, rnd = Math.random) {
  const pick = (a) => a[(rnd() * a.length) | 0], out = [], top = (t) => r > 1 || /iron|gold/.test(t), tools = TOOLS.filter(top), armour = LOOTA.filter(top);
  for (let k = 0; k < CRATE_N[r]; k++) { const q = rnd(), g = Math.min(5, Math.max(0, k ? r - (q < 0.45 ? 1 : 0) : r + (q < 0.08 ? 1 : 0))); out.push(roll(r > 2 && !k && rnd() < 0.1 ? 'orbital' : pick(k % 2 ? armour : rnd() < 0.55 ? LOOTW : tools), 0, g, rnd)); }
  for (let k = 0; k < CRATE_O[r]; k++) { const [id, n] = pick(rnd() < 0.5 - r * 0.1 ? BASIC : rnd() < r * 0.2 ? BEST : r || rnd() < 0.3 ? GOOD : BASIC); out.push(mk(id, 1 + ((rnd() * n) | 0))); }
  out.push(mk('coin', Math.round([8, 18, 40, 90, 200, 480][r] * (0.6 + rnd() * 0.8)))); return out;
}
export const starterKit = () => [mk('sword_wood'), mk('pick_wood'), mk('axe_wood'), mk('oak_planks', 16), mk('torch', 6), mk('apple', 3)];
/** What the Treasure Hunter enchantment digs up. */
export function treasure(rnd = Math.random) { const q = rnd(), p = (a) => a[(rnd() * a.length) | 0]; if (q < 0.6) return mk('coin', 3 + ((rnd() * 8) | 0)); if (q > 0.96) return roll(p(TOOLS.filter((t) => /iron|gold/.test(t))), 0, null, rnd); const [id, n] = p(GOOD); return mk(id, 1 + ((rnd() * n) | 0)); }
/** Validate an item received from the network. */
export function cleanItem(i) {
  if (!i || typeof i !== 'object' || !Object.hasOwn(ITEMS, i.id)) return null; const d = ITEMS[i.id], o = mk(i.id, clamp(i.n | 0, 1, d.max), d.max === 1 ? clamp(i.r | 0, 0, 5) : 0);
  if (d.max === 1) { if (hasMat(d.id) && typeof i.m === 'string' && Object.hasOwn(MATP, i.m)) o.m = i.m; if (typeof i.a === 'string' && abilityPool(d.id).includes(i.a)) o.a = i.a; if (i.v) o.v = 1; }
  if (i.e && typeof i.e === 'object') { for (const k in OLD) if (i.e[k] > 0 && ENCH[OLD[k]] && !(i.e[OLD[k]] > 0)) i.e[OLD[k]] = i.e[k]; for (const k of Object.keys(ENCH)) if (i.e[k] > 0) (o.e ??= {})[k] = clamp(i.e[k] | 0, 1, ENCH[k].max); } return o;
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
  if (sprite(P, id, A)) return P.d;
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
/** Repaint the metal (or the wood, if there is hardly any metal) in the colours of a material. */
function repaint(src, m) {
  if (!m || m === 'iron') return src; const [c, hi, lo] = matCol(m).map(rgb), q = src.map((p) => p && rgb(p)), A = (t) => q.map((p) => p && t(p)), metal = A((p) => Math.max(...p) - Math.min(...p) < 0.17 && Math.max(...p) > 0.28), wood = A((p) => p[0] > p[1] && p[1] > p[2] && p[0] - p[2] > 0.18 && p[0] < 0.8), n = q.filter(Boolean).length, few = (a) => a.filter(Boolean).length < n * 0.14, use = !few(metal) ? metal : !few(wood) ? wood : A((p) => Math.max(...p) > 0.25), hex = (p) => '#' + p.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
  return src.map((p, i) => { if (!use[i]) return p; const L = (q[i][0] + q[i][1] + q[i][2]) / 3, t = use === metal ? L : L * 1.5, a = t < 0.65 ? lo : c, b = t < 0.65 ? c : hi, f = t < 0.65 ? clamp((t - 0.3) / 0.35, 0, 1) : clamp((t - 0.65) / 0.35, 0, 1); return hex(a.map((v, j) => v + (b[j] - v) * f)); });
}
function pixels(id, r, m = '') {
  const k = id + r + m; if (grid.has(k)) return grid.get(k); const src = repaint(draw(id, r), m), out = new Array(SZ * SZ).fill(null);
  for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) { const c = src[y * SZ + x]; if (!c) continue; const e = (a, b) => a < 0 || b < 0 || a >= SZ || b >= SZ || !src[b * SZ + a]; let q = rgb(c); const dk = e(x + 1, y) || e(x, y + 1) ? 0.62 : e(x - 1, y) || e(x, y - 1) ? 1.12 : 0.96 + ((x * 7 + y * 13) % 5) * 0.02; out[y * SZ + x] = q.map((v) => clamp(v * dk, 0, 1)); }
  grid.set(k, out); return out;
}
const urls = new Map(); let texRef = null; export const setItemTex = (t) => { texRef = t; };
export function icon(i) {
  const d = ITEMS[i.id]; if (d.k === 'block') return blockIcon(d.block, texRef); const k = i.id + i.r + (i.m ?? ''); if (urls.has(k)) return urls.get(k);
  const c = document.createElement('canvas'); c.width = c.height = SZ; const g = c.getContext('2d'), im = g.createImageData(SZ, SZ); pixels(i.id, i.r, i.m).forEach((q, j) => { if (q) im.data.set([q[0] * 255, q[1] * 255, q[2] * 255, 255], j * 4); }); g.putImageData(im, 0, 0); const u = c.toDataURL(); urls.set(k, u); return u;
}
const geos = new Map();
function spriteGeo(id, r, mt = '') { // extrude the sprite, one box face per exposed pixel side
  const key = id + r + mt; if (geos.has(key)) return geos.get(key); const px = pixels(id, r, mt), pos = [], nor = [], col = [], gl = [], ix = [], u = 1 / SZ, t = 1.15 * u, acc = rgb(RAR[r].c);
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
  rot = [-0.15, Math.PI / 2, 0]; if ((d.big && !d.gun) || ['hammer', 'scythe', 'spear'].includes(k)) { size = 1.25; gx = gy = 0.28; } if (k === 'spear') size = 1.6; if (k === 'katana') size = 1.05; if (k === 'daggers') size = 0.62; if (/staff$/.test(k)) { size = 1.15; gx = gy = 0.3; }
  if (k === 'shield') { size = 1.1; gx = gy = 0.5; rot = [0, 0, 0]; off = [0, -0.3, -0.2]; } if (k === 'boomerang' || k === 'shuriken') size = 0.6; if (k === 'yoyo') size = 0.5; if (k === 'claws' || k === 'gloves') size = 0.6; if (k === 'tome') size = 0.7; if (k === 'glider') { size = 1.9; gx = 0.5; gy = 0.15; rot = [0.35, 0, 0]; }
  const bow = d.draw && !d.gun; if (bow) { size = 0.95; gx = 0.36; gy = 0.64; rot = [0, Math.PI / 2, 0]; }
  const gun = d.gun || ['blunderbuss', 'launcher', 'ragcannon', 'grapple'].includes(k); if (gun) { size = k === 'grapple' ? 0.6 : 0.95; gx = 0.38; gy = 0.22; }
  if (!['melee', 'ranged', 'tool', 'gear'].includes(d.k)) { size = 0.42; gx = gy = 0.5; off = [0, -0.36, -0.1]; }
  const aim = gun || bow ? -Math.PI / 2 : 0; // guns point along the forearm
  m.multiply(T(...off)).multiply(new THREE.Matrix4().makeRotationX(aim + rot[0])).multiply(new THREE.Matrix4().makeRotationY(rot[1])).multiply(new THREE.Matrix4().makeRotationZ(bow ? -Math.PI * 0.75 : k === 'glider' || k === 'shield' ? 0 : -Math.PI / 4)).multiply(new THREE.Matrix4().makeScale(size, size, size)).multiply(T(-gx, -gy, 0));
  gripM.set(k, m); return m;
}
/** A 3D mesh of an item. Every mesh has its own light uniforms in userData.u */
export function itemMesh(i) {
  const d = ITEMS[i.id], u = entUniforms(); let m;
  if (d.k === 'block') { const b = BLOCKS[d.block]; if (b.shape === SHAPE.CROSS || b.shape === SHAPE.TORCH) { const t = new THREE.TextureLoader().load(icon(i)); t.colorSpace = THREE.SRGBColorSpace; m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), patch(new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }), 'entity', u)); } else m = new THREE.Mesh(blockGeo(d.block), patch(new THREE.MeshStandardMaterial({ map: blockTex(d.block), roughness: 0.8, alphaTest: b.pass === 'cut' ? 0.5 : 0, emissive: b.light > 8 ? 0xffffff : 0, emissiveMap: b.light > 8 ? blockTex(d.block) : null, emissiveIntensity: 0.9 }), 'entity', u)); m.userData.size = 0.34; }
  else { m = new THREE.Mesh(spriteGeo(i.id, i.r, i.m), patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.3 }), 'entity', u)); if (i.e && Object.keys(i.e).length) { const c = rgb(RAR[Math.max(1, i.r)].c); u.uGlowC.value.set(c[0], c[1], c[2]).multiplyScalar(0.55); } m.userData.size = 0.6; m.userData.sprite = true; }
  m.userData.u = u; m.userData.grip = grip(d); const big = ench(i, 'titan'); if (big) m.userData.grip = m.userData.grip.clone().multiply(new THREE.Matrix4().makeScale(1 + big * 0.28, 1 + big * 0.28, 1 + big * 0.28)); return m;
}
export const holdPose = (i) => { const d = ITEMS[i?.id]; return !d ? 'none' : d.gun || ['blunderbuss', 'launcher', 'ragcannon'].includes(d.id) ? 'gun' : 'item'; };
