// What things are worth, and what the shop has today.
import { ITEMS, RECIPES, RAR, MATP, mk, roll, rated, needOf, hasMat } from './items.js';
import { mulberry } from './noise.js';

// worth of raw things, in coins
const RAW = { coin: 1, coal: 2, stick: 0.3, iron: 4, gold: 7, emerald: 14, diamond: 18, crystal: 16, ruby: 20, sapphire: 20, mythril: 30, bone: 36, obsidian: 8, apple: 4, berries: 0.8, mushroom: 2, glowshroom: 3, flower_red: 1, flower_yellow: 1, flower_blue: 1, magma: 2, ice: 0.4, snow: 0.2, hay: 2, geode: 3, lamp: 2, moss: 0.2, cactus: 0.3, '#planks': 0.12, scrap: 3, titanium: 13, star: 34, hellsteel: 34, voidite: 60, alienbulb: 5, lavender: 1, moonrock: 0.3, moondust: 0.1, hellstone: 0.2, soulsand: 0.5, scrapheap: 6, prism: 4 };
const MULT = [1, 1.4, 2.1, 3.6, 7, 14], memo = new Map();
/** Worth of one plain item. */
function base(id, deep = 0) {
  if (id in RAW) return RAW[id]; if (memo.has(id)) return memo.get(id); const d = ITEMS[id]; if (!d) return 0; if (/_log$/.test(id)) return 0.5; if (/_planks$/.test(id)) return RAW['#planks'];
  memo.set(id, 0.1); const r = deep < 6 && RECIPES.find((q) => q.out === id), v = r ? Object.entries(r.need).reduce((s, [k, n]) => s + base(k, deep + 1) * n, 0) / r.n : d.k === 'block' ? 0.1 : d.loot ? 40 : d.k === 'armour' ? 12 : 3; memo.set(id, v); return v;
}
export function worth(i) {
  if (!rated(i.id)) return base(i.id); let v = base(i.id); if (i.m && hasMat(i.id)) { const r = RECIPES.find((q) => q.out === i.id); v = r ? Object.entries(needOf(r, i.m)).reduce((s, [k, n]) => s + base(k) * n, 0) : 30 + base(MATP[i.m].raw) * 3; }
  return Math.max(0.5, v) * MULT[i.r] * (i.v ? 0.15 : 1) * (1 + Object.values(i.e ?? {}).reduce((a, b) => a + b, 0) * 0.08);
}
export const sellPrice = (i) => (i.id === 'coin' ? 0 : Math.max(rated(i.id) ? 1 : 0, Math.floor(worth(i) * 0.25 * i.n + 1e-6)));
const LEAST = { use: 9, throw: 6, bp: 25 }; // ready-made things cost at least this much each
export const buyPrice = (i) => { const d = ITEMS[i.id]; return Math.max(1, Math.ceil(Math.max(worth(i) * (rated(i.id) ? 3 : 2), d.max < 64 ? LEAST[d.k] ?? 0 : 0) * i.n)); };

// ---- what is for sale ----
export const REFRESH = 180;
export const bucket = () => Math.floor(Date.now() / 1000 / REFRESH);
export const refreshIn = () => REFRESH - (Math.floor(Date.now() / 1000) % REFRESH);
const GEAR = Object.values(ITEMS).filter((d) => d.max === 1 && !d.rare && d.mat !== 'wood' && d.mat !== 'stone' && d.mat !== 'leather').map((d) => d.id), SPECIAL = GEAR.filter((id) => ITEMS[id].loot === 1);
/** Ten pieces of gear that change every few minutes. Everyone in a world sees the same ones. */
export function deals(seed, b = bucket()) {
  const rnd = mulberry((seed ^ Math.imul(b, 2654435761)) >>> 0), out = [], seen = new Set(); while (out.length < 10) { const k = out.length, l = k < 6 ? SPECIAL : GEAR, id = l[(rnd() * l.length) | 0]; if (seen.has(id)) continue; seen.add(id); const q = rnd(), r = [0, 1, 1, 2, 2, 3, 0, 1, 1, 2][k] + (q < 0.08 ? 1 : 0); out.push({ key: `${b}:${k}`, i: roll(id, 0, Math.min(5, r), rnd) }); } return out;
}
const S = (l) => l.map(([id, n]) => ({ i: mk(id, n) }));
export const STOCK = {
  mat: S([['coal', 8], ['iron', 5], ['gold', 5], ['crystal', 3], ['emerald', 3], ['diamond', 3], ['ruby', 3], ['sapphire', 3], ['obsidian', 4], ['mythril', 3], ['bone', 3], ['titanium', 3], ['scrap', 6], ['star', 2], ['hellsteel', 2], ['glowshroom', 2], ['magma', 4], ['hay', 4]]),
  use: S([['bread', 2], ['stew', 1], ['honeycake', 1], ['glowpie', 1], ['goldapple', 1], ['megaapple', 1], ['potion_heal', 1], ['potion_speed', 1], ['potion_power', 1], ['potion_jump', 1], ['potion_stone', 1], ['potion_ghost', 1], ['potion_haste', 1], ['potion_ore', 1], ['potion_feather', 1], ['grenade', 3], ['frostbomb', 2], ['firebomb', 2], ['boingbomb', 2], ['stormbottle', 1], ['voidbomb', 1], ['snowball', 16], ['pearl', 2], ['alienjelly', 1], ['lavatea', 2], ['skyrocket', 1]]),
  build: S([['oak_planks', 64], ['cobble', 64], ['stonebrick', 64], ['marble', 32], ['glass', 32], ['lamp', 8], ['torch', 24], ['tnt', 2], ['jumppad', 2], ['scaffold', 32], ['workbench', 1], ['enchanter', 1], ['forge', 1], ['bp_bridge', 1], ['bp_stairs', 1], ['bp_tower', 1], ['bp_bunker', 1], ['bp_house', 1], ['bp_fort', 1], ['bp_pyramid', 1], ['bp_trap', 1], ['bp_treehouse', 1], ['bp_mill', 1], ['bp_light', 1], ['bp_ship', 1], ['bp_dome', 1], ['bp_castle', 1], ['bp_lift', 1], ['bp_portal', 1], ['riftstone', 1], ['moonbrick', 32], ['hull', 32], ['hellbrick', 32], ['alienlight', 8]]),
};
export const CRATE_PRICE = [60, 140, 380, 1300, 3600, 10000], CRATE_ID = ['crate', 'crate_uncommon', 'crate_rare', 'crate_epic', 'goldcrate', 'crate_mythic'];
export { RAR };
