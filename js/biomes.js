// Biome list and the three realms. Realms are far-apart stretches of one world: Space at x = +DIM, the Underworld at x = -DIM.
export const BIOMES = [
  'Ocean', 'Beach', 'Plains', 'Forest', 'Cherry Grove', 'Birch Woods', 'Snowy Tundra', 'Frozen Taiga', 'Desert',
  'Badlands', 'Jungle', 'Savanna', 'Swamp', 'Volcanic Wastes', 'Glowshroom Glade', 'Mountains', 'Frozen Peaks', 'The Arena', 'Calm Meadows',
  'Autumn Forest', 'Lavender Fields', 'Crystal Fields', 'Salt Flats', 'Haunted Woods', 'Giant Redwoods', 'Scrap Wasteland',
  'Deep Space', 'Silver Moon', 'Alien Wilds', 'Shattered Moon',
  'Ember Wastes', 'Soul Fields', 'Crimson Grove', 'Basalt Spires', 'Bone Desert',
];
const K = 'OCEAN BEACH PLAINS FOREST CHERRY BIRCH TUNDRA TAIGA DESERT BADLANDS JUNGLE SAVANNA SWAMP VOLCANO GLADE MOUNTAIN PEAKS ARENA MEADOW AUTUMN LAVENDER CRYSTAL SALT HAUNTED REDWOOD WASTE VOID MOON ALIEN SHATTER EMBER SOUL CRIMSON SPIRES BONE'.split(' ');
export const BI = Object.fromEntries(K.map((k, i) => [k, i]));

export const DIM = 12288, EDGE = 8192, BORDER = 8000, LAVA_Y = 20;
/** 1 Space, 0 the normal world, -1 the Underworld. */
export const dimOf = (x) => (x >= EDGE ? 1 : x < -EDGE ? -1 : 0);
export const DIMS = { 1: 'Space', 0: 'Overworld', [-1]: 'Underworld' };
/** The same spot in another realm. */
export const toDim = (x, d) => x - dimOf(x) * DIM + d * DIM;
/** How strong gravity is here. */
export const gravAt = (x) => (x >= EDGE ? 0.32 : 1);
