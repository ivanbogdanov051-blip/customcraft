// Block registry. Ids are assigned in declaration order, so every client agrees on them.

export const CH = 16, WH = 128, SEA = 40;
export const SHAPE = { CUBE: 0, CROSS: 1, SLAB: 2, SLABT: 3, ST0: 4, ST1: 5, ST2: 6, ST3: 7, TORCH: 8, LIQ: 9, FRAME: 10 };

export const BLOCKS = [];      // id -> definition
export const B = {};           // key -> id
export const TEX = [];         // texture layer index -> texture name
const texIdx = (n) => { let i = TEX.indexOf(n); if (i < 0) i = TEX.push(n) - 1; return i; };

// def: n name, t texture(s), h hardness (seconds by hand), tool, tier, drop, l light, snd, shape, pass: cut|trans|liq
function add(key, d) {
  const id = BLOCKS.length;
  const t = d.t ?? key;
  let f;
  if (Array.isArray(t)) f = t.length === 2 ? [t[1], t[1], t[0], t[0], t[1], t[1]] : [t[1], t[1], t[0], t[2], t[1], t[1]];
  else f = Array(6).fill(t);
  const def = {
    id, key, name: d.n ?? key, tex: key === 'air' ? [0, 0, 0, 0, 0, 0] : f.map(texIdx), hard: d.h ?? 1, tool: d.tool ?? null, tier: d.tier ?? 0,
    drop: d.drop === undefined ? key : d.drop, count: d.count ?? 1, light: d.l ?? 0, snd: d.snd ?? 'stone',
    shape: d.shape ?? 0, pass: d.pass ?? 'solid', solid: d.solid ?? true, tint: d.tint ?? null, xp: d.xp ?? 0,
    ore: d.ore ?? null, use: d.use ?? null, cat: d.cat ?? null, slip: d.slip ?? 0, climb: !!d.climb, hurt: d.hurt ?? 0, sway: d.sway ?? 0,
  };
  def.opaque = d.opaque ?? (def.shape === 0 && def.pass === 'solid' && key !== 'air');
  BLOCKS.push(def); B[key] = id;
  return id;
}

add('air', { solid: false, opaque: false, h: 0, drop: null });
add('stone', { n: 'Stone', h: 2.2, tool: 'pick', drop: 'cobble', cat: 'Natural' });
add('deepstone', { n: 'Deepstone', h: 3, tool: 'pick', cat: 'Natural' });
add('dirt', { n: 'Dirt', h: 0.6, tool: 'shovel', snd: 'dirt', cat: 'Natural' });
add('grass', { n: 'Grass Block', t: ['grass_top', 'grass_side', 'dirt'], h: 0.7, tool: 'shovel', snd: 'grass', drop: 'dirt', tint: 'grass', cat: 'Natural' });
add('snowgrass', { n: 'Snowy Grass', t: ['snow', 'snow_side', 'dirt'], h: 0.7, tool: 'shovel', snd: 'snow', drop: 'dirt' });
add('sand', { n: 'Sand', h: 0.6, tool: 'shovel', snd: 'sand', cat: 'Natural' });
add('redsand', { n: 'Red Sand', h: 0.6, tool: 'shovel', snd: 'sand', cat: 'Natural' });
add('gravel', { n: 'Gravel', h: 0.7, tool: 'shovel', snd: 'sand', cat: 'Natural' });
add('bedrock', { n: 'Bedrock', h: Infinity, drop: null });
add('water', { n: 'Water', shape: SHAPE.LIQ, pass: 'liq', solid: false, opaque: false, h: Infinity, drop: null });
add('lava', { n: 'Lava', shape: SHAPE.LIQ, pass: 'solid', solid: false, opaque: false, h: Infinity, l: 15, drop: null, hurt: 4 });
add('ice', { n: 'Ice', h: 0.7, tool: 'pick', snd: 'glass', slip: 1, cat: 'Natural' });
add('snow', { n: 'Snow', h: 0.4, tool: 'shovel', snd: 'snow', cat: 'Natural' });
add('sandstone', { n: 'Sandstone', t: ['sandstone_top', 'sandstone'], h: 1.4, tool: 'pick', cat: 'Natural' });
add('obsidian', { n: 'Obsidian', h: 14, tool: 'pick', tier: 3, cat: 'Natural' });
add('basalt', { n: 'Basalt', h: 2, tool: 'pick', cat: 'Natural' });
add('ash', { n: 'Volcanic Ash', h: 0.5, tool: 'shovel', snd: 'sand', cat: 'Natural' });
add('magma', { n: 'Magma Rock', h: 1.6, tool: 'pick', l: 9, hurt: 1, cat: 'Natural' });
add('moss', { n: 'Moss', h: 0.4, tool: 'shovel', snd: 'grass', cat: 'Natural' });
add('mud', { n: 'Mud', h: 0.6, tool: 'shovel', snd: 'dirt', cat: 'Natural' });
add('mycelium', { n: 'Glowmoss', t: ['mycelium_top', 'mycelium_side', 'dirt'], h: 0.7, tool: 'shovel', snd: 'grass', l: 3, cat: 'Natural' });
for (const [k, n] of [['terra_orange', 'Orange'], ['terra_red', 'Red'], ['terra_yellow', 'Yellow'], ['terra_white', 'White']])
  add(k, { n: n + ' Terracotta', h: 1.5, tool: 'pick', cat: 'Natural' });

for (const [k, n] of [['oak', 'Oak'], ['birch', 'Birch'], ['pine', 'Pine'], ['cherry', 'Cherry']]) {
  add(k + '_log', { n: n + ' Log', t: [k + '_logtop', k + '_log'], h: 1.4, tool: 'axe', snd: 'wood', cat: 'Natural' });
  add(k + '_leaves', { n: n + ' Leaves', h: 0.25, tool: 'axe', snd: 'grass', pass: 'cut', opaque: false, tint: k === 'oak' ? 'leaf' : null, cat: 'Natural', sway: 1 });
  add(k + '_planks', { n: n + ' Planks', h: 1.3, tool: 'axe', snd: 'wood', cat: 'Building' });
}
add('cactus', { n: 'Cactus', t: ['cactus_top', 'cactus'], h: 0.5, tool: 'axe', snd: 'grass', hurt: 1, cat: 'Natural' });
add('shroom_stem', { n: 'Shroom Stem', h: 0.6, tool: 'axe', snd: 'wood', l: 4, cat: 'Natural' });
add('shroom_cap', { n: 'Glowshroom Cap', h: 0.6, tool: 'axe', snd: 'wood', l: 11, cat: 'Natural' });

// ores
const ore = (k, n, tier, drop, xp, color, l = 0, h = 3) => add(k, { n, h, tool: 'pick', tier, drop, xp, ore: color, l, cat: 'Natural' });
ore('coal_ore', 'Coal Ore', 0, 'coal', 2, 0x9aa4b5);
ore('iron_ore', 'Iron Ore', 1, 'iron', 4, 0xffb58a);
ore('gold_ore', 'Gold Ore', 2, 'gold', 7, 0xffd23e);
ore('emerald_ore', 'Emerald Ore', 2, 'emerald', 10, 0x2dff84);
ore('diamond_ore', 'Diamond Ore', 2, 'diamond', 14, 0x5cf2ff);
ore('crystal_ore', 'Arcane Crystal Ore', 2, 'crystal', 18, 0xd56bff, 6);

// building
add('cobble', { n: 'Cobblestone', h: 2, tool: 'pick', cat: 'Building' });
add('stonebrick', { n: 'Stone Bricks', h: 2, tool: 'pick', cat: 'Building' });
add('mossbrick', { n: 'Mossy Bricks', h: 2, tool: 'pick', cat: 'Building' });
add('brick', { n: 'Bricks', h: 2, tool: 'pick', cat: 'Building' });
add('marble', { n: 'Marble', h: 1.8, tool: 'pick', cat: 'Building' });
add('marble_tile', { n: 'Marble Tiles', h: 1.8, tool: 'pick', cat: 'Building' });
add('rooftile', { n: 'Roof Tiles', h: 1.5, tool: 'pick', cat: 'Building' });
add('plate', { n: 'Metal Plate', h: 3, tool: 'pick', snd: 'metal', cat: 'Building' });
add('goldblock', { n: 'Gold Block', h: 2.5, tool: 'pick', snd: 'metal', cat: 'Building' });
add('diamondblock', { n: 'Diamond Block', h: 3.5, tool: 'pick', snd: 'metal', cat: 'Building' });
add('bookshelf', { n: 'Bookshelf', t: ['oak_planks', 'bookshelf'], h: 1, tool: 'axe', snd: 'wood', cat: 'Building' });
add('hay', { n: 'Hay Bale', h: 0.5, tool: 'axe', snd: 'grass', cat: 'Building' });
for (const [k, n] of [['white', 'White'], ['gray', 'Gray'], ['black', 'Black'], ['red', 'Red'], ['orange', 'Orange'], ['yellow', 'Yellow'], ['green', 'Green'], ['cyan', 'Cyan'], ['blue', 'Blue'], ['purple', 'Purple'], ['pink', 'Pink'], ['brown', 'Brown']])
  add('con_' + k, { n: n + ' Concrete', h: 1.6, tool: 'pick', cat: 'Colour' });
add('glass', { n: 'Glass', h: 0.3, snd: 'glass', pass: 'trans', opaque: false, cat: 'Building' });
for (const [k, n] of [['red', 'Red'], ['blue', 'Blue'], ['green', 'Green'], ['purple', 'Purple']])
  add('glass_' + k, { n: n + ' Glass', h: 0.3, snd: 'glass', pass: 'trans', opaque: false, cat: 'Colour' });
for (const [k, n] of [['cyan', 'Cyan'], ['magenta', 'Magenta'], ['amber', 'Amber'], ['lime', 'Lime']])
  add('neon_' + k, { n: n + ' Neon', h: 0.6, snd: 'glass', l: 13, cat: 'Colour' });
add('lamp', { n: 'Glowstone Lamp', h: 0.5, snd: 'glass', l: 15, cat: 'Building' });
add('geode', { n: 'Geode Block', h: 1.5, tool: 'pick', snd: 'glass', l: 5, cat: 'Building' });

// functional
add('workbench', { n: 'Workbench', t: ['workbench_top', 'workbench_side', 'oak_planks'], h: 1.5, tool: 'axe', snd: 'wood', use: 'craft', cat: 'Utility' });
add('enchanter', { n: 'Enchanting Altar', t: ['enchanter_top', 'enchanter_side', 'obsidian'], h: 4, tool: 'pick', l: 9, use: 'enchant', cat: 'Utility' });
add('forge', { n: 'Rarity Forge', t: ['forge_top', 'forge_side', 'basalt'], h: 4, tool: 'pick', l: 11, use: 'forge', cat: 'Utility' });
add('crate', { n: 'Common Crate', t: ['crate_top', 'crate_side'], h: 1, tool: 'axe', snd: 'wood', drop: null, use: 'crate' });
add('goldcrate', { n: 'Legendary Crate', t: ['goldcrate_top', 'goldcrate_side'], h: 1, tool: 'axe', snd: 'wood', drop: null, use: 'crate', l: 10 });
add('tnt', { n: 'TNT', t: ['tnt_top', 'tnt_side'], h: 0.3, snd: 'grass', use: 'tnt', cat: 'Utility' });
add('jumppad', { n: 'Launch Pad', t: ['jumppad_top', 'plate'], h: 1, snd: 'metal', l: 7, cat: 'Utility' });
add('scaffold', { n: 'Scaffold', h: 0.3, tool: 'axe', snd: 'wood', pass: 'cut', shape: SHAPE.FRAME, solid: false, climb: true, cat: 'Utility' });
add('torch', { n: 'Torch', h: 0, snd: 'wood', shape: SHAPE.TORCH, solid: false, l: 14, cat: 'Utility' });

// plants
const plant = (k, n, o = {}) => add(k, { n, h: 0, snd: 'grass', shape: SHAPE.CROSS, pass: 'cut', solid: false, drop: null, sway: 2, cat: 'Natural', ...o });
plant('tallgrass', 'Tall Grass', { tint: 'grass' });
plant('fern', 'Fern', { tint: 'grass' });
plant('flower_red', 'Poppy', { drop: 'flower_red' });
plant('flower_yellow', 'Sunbloom', { drop: 'flower_yellow' });
plant('flower_blue', 'Bluebell', { drop: 'flower_blue' });
plant('deadbush', 'Dead Bush', {});
plant('reeds', 'Reeds', {});
plant('mushroom', 'Mushroom', { drop: 'mushroom', sway: 0 });
plant('glowshroom', 'Glowshroom', { drop: 'glowshroom', l: 9, sway: 0 });
plant('crystal_bud', 'Crystal Cluster', { drop: 'crystal', l: 8, h: 0.4, tool: 'pick', snd: 'glass', sway: 0, xp: 6 });
plant('berrybush', 'Berry Bush', { drop: 'berries', count: 3 });

// slabs + stairs
for (const [m, n] of [['oak_planks', 'Oak'], ['cobble', 'Cobble'], ['stonebrick', 'Stone Brick'], ['brick', 'Brick'], ['marble', 'Marble'], ['rooftile', 'Roof']]) {
  const s = BLOCKS[B[m]], o = { t: m, h: s.hard, tool: s.tool, snd: s.snd };
  add(m + '_slab', { ...o, n: n + ' Slab', shape: SHAPE.SLAB, cat: 'Building' });
  add(m + '_slabt', { ...o, n: n + ' Slab', shape: SHAPE.SLABT, drop: m + '_slab' });
  for (let i = 0; i < 4; i++) add(m + '_stair' + i, { ...o, n: n + ' Stairs', shape: SHAPE.ST0 + i, drop: m + '_stair0', cat: i ? null : 'Building' });
}

// more crates (kept last so block ids in saved worlds stay the same)
for (const [k, n, l] of [['uncommon', 'Uncommon', 4], ['rare', 'Rare', 7], ['epic', 'Epic', 9], ['mythic', 'Mythic', 13]])
  add('crate_' + k, { n: n + ' Crate', t: ['crate_' + k, 'crate_' + k], h: 1, tool: 'axe', snd: 'wood', drop: null, use: 'crate', l });

export const NB = BLOCKS.length;
if (NB > 255) throw new Error('too many blocks');
const u8 = (f) => Uint8Array.from({ length: 256 }, (_, i) => (i < NB ? +f(BLOCKS[i]) : 0));
export const OPAQUE = u8((b) => b.opaque), SOLID = u8((b) => b.solid), LIGHT = u8((b) => b.light), SHP = u8((b) => b.shape);
// Light lost when passing through. 15 = blocked.
export const ATTEN = u8((b) => (b.opaque ? 15 : b.key === 'water' ? 2 : b.pass === 'cut' && b.shape === 0 ? 2 : 1));
/** Crate blocks by rarity, and the reverse: block id -> rarity, or -1 when it is not a crate. */
export const CRATES = [B.crate, B.crate_uncommon, B.crate_rare, B.crate_epic, B.goldcrate, B.crate_mythic];
export const CRATE = new Int8Array(256).fill(-1); CRATES.forEach((id, r) => (CRATE[id] = r));
export const ISORE = u8((b) => b.ore !== null);

// Collision boxes per shape, in block-local space.
const FULL = [[0, 0, 0, 1, 1, 1]], LOW = [0, 0, 0, 1, 0.5, 1];
export const BOXES = {
  0: FULL, 1: [], 2: [LOW], 3: [[0, 0.5, 0, 1, 1, 1]],
  4: [LOW, [0, 0.5, 0, 1, 1, 0.5]], 5: [LOW, [0.5, 0.5, 0, 1, 1, 1]], 6: [LOW, [0, 0.5, 0.5, 1, 1, 1]], 7: [LOW, [0, 0.5, 0, 0.5, 1, 1]],
  8: [], 9: [], 10: [],
};
// Boxes used when aiming at a block.
export const PICKBOX = { ...BOXES, 1: [[0.15, 0, 0.15, 0.85, 0.85, 0.85]], 8: [[0.38, 0, 0.38, 0.62, 0.7, 0.62]], 10: FULL };
