// Player skins: 64x64 layout compatible with standard player skin PNGs.
import { mulberry } from './noise.js';

const mkCanvas = (w = 64, h = 64) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// Box regions: [u, v, w, h, d] for base and overlay layers.
export const REG = {
  head: [0, 0, 8, 8, 8], hat: [32, 0, 8, 8, 8], body: [16, 16, 8, 12, 4], jacket: [16, 32, 8, 12, 4],
  armR: [40, 16, 4, 12, 4], sleeveR: [40, 32, 4, 12, 4], armL: [32, 48, 4, 12, 4], sleeveL: [48, 48, 4, 12, 4],
  legR: [0, 16, 4, 12, 4], pantR: [0, 32, 4, 12, 4], legL: [16, 48, 4, 12, 4], pantL: [0, 48, 4, 12, 4],
};
// pixel rect of a face: px +x(char right) nx top bottom front back
export const faceRect = ([u, v, w, h, d], f) => f === 'right' ? [u, v + d, d, h] : f === 'front' ? [u + d, v + d, w, h] : f === 'left' ? [u + d + w, v + d, d, h] : f === 'back' ? [u + 2 * d + w, v + d, w, h] : f === 'top' ? [u + d, v, w, d] : [u + d + w, v, w, d];

const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, v * k)) | 0); return `rgb(${c})`; };

/** Paint a skin from a small style description. */
export function makeSkin(o) {
  const c = mkCanvas(), g = c.getContext('2d'), r = mulberry(o.seed ?? 7);
  const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  const fill = (reg, col, y0 = 0, y1 = 99, noise = 0.1) => { for (const f of ['right', 'front', 'left', 'back', 'top', 'bottom']) { const [x, y, w, h] = faceRect(REG[reg], f), side = f !== 'top' && f !== 'bottom'; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if (side ? j < y0 || j >= y1 : (f === 'top' ? y0 > 0 : y1 < 12)) continue; px(x + i, y + j, shade(col, 1 - noise / 2 + r() * noise - (side ? j * 0.012 : 0) - (f === 'back' ? 0.05 : 0))); } } };
  const at = (reg, f, x, y, col) => { const q = faceRect(REG[reg], f); px(q[0] + x, q[1] + y, col); };
  const { skin = '#d9a066', hair = '#4a3020', shirt = '#3f7fbf', pants = '#39415e', shoe = '#2b2b30', eye = '#3b6ea5' } = o;
  fill('head', skin); fill('body', shirt); fill('armR', shirt, 0, o.sleeve ?? 5); fill('armL', shirt, 0, o.sleeve ?? 5); fill('armR', skin, o.sleeve ?? 5, 12); fill('armL', skin, o.sleeve ?? 5, 12);
  fill('legR', pants, 0, 10); fill('legL', pants, 0, 10); fill('legR', shoe, 9, 12); fill('legL', shoe, 9, 12);
  if (o.hairStyle !== 'none') {
    for (let x = 0; x < 8; x++) { for (let y = 0; y < 8; y++) { at('head', 'top', x, y, shade(hair, 0.9 + r() * 0.25)); if (y < 6 || o.hairStyle === 'long') at('head', 'back', x, y, shade(hair, 0.85 + r() * 0.2)); } for (let y = 0; y < (x < 4 ? 4 : 3); y++) { at('head', 'right', x, y, shade(hair, 0.85 + r() * 0.2)); at('head', 'left', 7 - x, y, shade(hair, 0.85 + r() * 0.2)); } at('head', 'front', x, 0, shade(hair, 1)); if (x < 2 || x > 5 || r() < 0.5) at('head', 'front', x, 1, shade(hair, 0.95)); }
  }
  for (const [x, w, e] of [[1, 1, 2], [6, 6, 5]]) { at('head', 'front', w, 4, '#f4f4f4'); at('head', 'front', e, 4, eye); at('head', 'front', x, 3, shade(hair, 0.8)); }
  at('head', 'front', 3, 6, shade(skin, 0.72)); at('head', 'front', 4, 6, shade(skin, 0.72)); at('head', 'front', 3, 5, shade(skin, 0.9)); at('head', 'front', 4, 5, shade(skin, 0.9));
  for (let i = 0; i < 8; i++) { at('body', 'front', i, 11, shade(shoe, 1.2)); at('body', 'back', i, 11, shade(shoe, 1.2)); }
  o.draw?.({ fill, at, px, shade, g, r });
  return c;
}

const eyes = (a, col, y = 4) => { for (const x of [1, 2, 5, 6]) a.at('head', 'front', x, y, col); };
export const PRESETS = {
  Ranger: { skin: '#e0ac7c', hair: '#5a3a22', shirt: '#4f7a3a', pants: '#5a4630', draw: (a) => { a.fill('hat', '#3f6330', 0, 3); for (let y = 0; y < 12; y++) a.at('jacket', 'front', Math.min(7, (y * 0.6) | 0), y, '#6e4a2a'); } },
  Knight: { skin: '#caa07a', hairStyle: 'none', shirt: '#8d97a6', pants: '#5b6472', shoe: '#3c424c', sleeve: 12, draw: (a) => { a.fill('head', '#a3adbb'); for (let x = 1; x < 7; x++) a.at('head', 'front', x, 4, '#14161c'); eyes(a, '#7fd8ff'); for (let y = 0; y < 8; y++) a.at('hat', 'top', 4, y, '#c6283c'); for (let y = 0; y < 4; y++) a.at('hat', 'back', 4, y, '#c6283c'); for (let i = 2; i < 6; i++) { a.at('body', 'front', i, 4, '#c6283c'); a.at('body', 'front', i === 2 ? 3 : 4, i, '#c6283c'); } } },
  Ninja: { skin: '#e7b98f', hairStyle: 'none', shirt: '#1c1e28', pants: '#1c1e28', shoe: '#101116', sleeve: 11, draw: (a) => { a.fill('head', '#20222e'); for (let x = 0; x < 8; x++) { a.at('head', 'front', x, 3, '#e7b98f'); a.at('head', 'front', x, 4, '#e7b98f'); for (const f of ['front', 'back', 'left', 'right']) a.at('hat', f, x, 2, '#d8303c'); } eyes(a, '#f6f6f6'); a.at('head', 'front', 2, 4, '#111'); a.at('head', 'front', 5, 4, '#111'); for (let i = 0; i < 8; i++) a.at('body', 'front', i, 8, '#d8303c'); } },
  Robot: { skin: '#aab4c0', hairStyle: 'none', shirt: '#77818f', pants: '#525b68', shoe: '#ff8a1c', sleeve: 9, draw: (a) => { for (let x = 1; x < 7; x++) for (let y = 3; y < 6; y++) a.at('head', 'front', x, y, '#0c1a22'); a.at('head', 'front', 2, 4, '#35f0ff'); a.at('head', 'front', 5, 4, '#35f0ff'); for (let x = 2; x < 6; x++) a.at('body', 'front', x, 3, x % 2 ? '#35f0ff' : '#ff8a1c'); a.at('hat', 'top', 4, 4, '#ff3a3a'); } },
  Magma: { skin: '#2a1a18', hairStyle: 'none', shirt: '#2a1a18', pants: '#221413', shoe: '#ff6a10', draw: (a) => { for (const reg of ['head', 'body', 'armR', 'armL', 'legR', 'legL']) for (const f of ['front', 'back', 'left', 'right']) for (let y = 0; y < (reg === 'head' ? 8 : 12); y++) for (let x = 0; x < (reg === 'body' && (f === 'front' || f === 'back') || reg === 'head' ? 8 : 4); x++) if (a.r() < 0.2) a.at(reg, f, x, y, a.r() < 0.4 ? '#ffd23e' : '#ff6a10'); eyes(a, '#fff2a0'); } },
  Astronaut: { skin: '#e9edf2', hairStyle: 'none', shirt: '#e9edf2', pants: '#dfe4ea', shoe: '#8f98a6', sleeve: 10, draw: (a) => { for (let x = 1; x < 7; x++) for (let y = 2; y < 7; y++) a.at('head', 'front', x, y, x + y < 6 ? '#ffd98a' : '#d98a1f'); for (let x = 1; x < 7; x++) for (let y = 1; y < 9; y++) a.at('jacket', 'back', x, y, '#b7c0cc'); a.at('body', 'front', 2, 4, '#e0333c'); a.at('body', 'front', 3, 4, '#2f5fd0'); a.at('body', 'front', 5, 4, '#37c46a'); } },
  Shade: { skin: '#6b9a5a', hairStyle: 'none', shirt: '#2f8a8a', pants: '#3d3a78', draw: (a) => { eyes(a, '#16110f'); a.at('head', 'front', 3, 6, '#3d5c33'); a.at('head', 'front', 4, 6, '#3d5c33'); for (let i = 0; i < 14; i++) a.at('body', i % 2 ? 'front' : 'back', (a.r() * 8) | 0, 8 + ((a.r() * 4) | 0), '#6b9a5a'); } },
  Bones: { skin: '#d6d4c8', hairStyle: 'none', shirt: '#23232a', pants: '#23232a', shoe: '#d6d4c8', draw: (a) => { for (const x of [1, 2, 5, 6]) for (const y of [3, 4]) a.at('head', 'front', x, y, '#121216'); a.at('head', 'front', 1, 4, '#ff3a3a'); a.at('head', 'front', 6, 4, '#ff3a3a'); for (let x = 1; x < 7; x++) a.at('head', 'front', x, 6, x % 2 ? '#121216' : '#f4f2e8'); for (let y = 1; y < 9; y += 2) for (let x = 1; x < 7; x++) a.at('body', 'front', x, y, '#d6d4c8'); for (const l of ['legR', 'legL', 'armR', 'armL']) for (let y = 0; y < 12; y++) for (const x of [1, 2]) a.at(l, 'front', x, y, y === 6 ? '#8a887e' : '#d6d4c8'); } },
  Hoodie: { skin: '#8a5a3c', hair: '#1d1512', shirt: '#e8721a', pants: '#2c3446', shoe: '#f0f0f0', sleeve: 11, draw: (a) => { a.fill('hat', '#d2630f', 0, 2); for (const f of ['left', 'right', 'back']) for (let x = 0; x < 8; x++) for (let y = 2; y < 8; y++) if (f === 'back' || (f === 'left' ? x > 1 : x < 6)) a.at('hat', f, x, y, '#d2630f'); for (let x = 2; x < 6; x++) for (let y = 7; y < 10; y++) a.at('body', 'front', x, y, '#b9540c'); a.at('body', 'front', 3, 1, '#fff'); a.at('body', 'front', 4, 2, '#fff'); } },
  Royal: { skin: '#f0c8a0', hair: '#c9a13a', shirt: '#6a2a9a', pants: '#3b1f5c', shoe: '#d8a830', sleeve: 11, hairStyle: 'long', draw: (a) => { for (const f of ['front', 'back', 'left', 'right']) for (let x = 0; x < 8; x++) { a.at('hat', f, x, 1, '#ffcf3a'); if (x % 2) a.at('hat', f, x, 0, '#ffcf3a'); } a.at('hat', 'front', 4, 1, '#ff3a5a'); for (let y = 0; y < 12; y++) { a.at('body', 'front', 3, y, '#ffcf3a'); a.at('body', 'front', 4, y, '#ffcf3a'); } } },
};
export const PRESET_NAMES = Object.keys(PRESETS);
const pcache = {};
export const presetSkin = (n) => (pcache[n] ??= makeSkin({ seed: n.length * 31, ...PRESETS[n] }));
export const randomSkin = (seed) => { const r = mulberry(seed), p = (a) => a[(r() * a.length) | 0]; return makeSkin({ seed, skin: p(['#f0c8a0', '#e0ac7c', '#c68a5a', '#8a5a3c', '#5c3a28', '#9fd08a', '#9ab8e8']), hair: p(['#2a1c14', '#5a3a22', '#c9a13a', '#a8452a', '#e8e8f0', '#4a90d8', '#d85a9a']), shirt: p(['#bf3f3f', '#3f7fbf', '#3f9f5f', '#cf9f2f', '#7f4fbf', '#2f3038', '#e0e4ea', '#df6fa0']), pants: p(['#39415e', '#4a3a2a', '#26262c', '#5e6a78', '#3e5a3a']), eye: p(['#3b6ea5', '#4a8a4a', '#6a4a2a', '#8a3a8a']), sleeve: p([4, 5, 11]), hairStyle: p(['short', 'short', 'long']) }); };

/** Load any PNG (64x64 or legacy 64x32) into a clean 64x64 canvas. */
export function loadSkin(src) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => {
      const k = im.width / 64; if (!im.width || im.width % 64 || (im.height !== im.width && im.height !== im.width / 2) || im.width > 512) return no(new Error('Skins must be 64×64 (or 64×32) PNG images.'));
      const c = mkCanvas(), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0, im.width, im.height, 0, 0, 64, im.height / k);
      if (im.height !== im.width) { // old format: mirror the right limbs to the left
        const mir = (from, to) => { for (const [a, b] of [['right', 'left'], ['left', 'right'], ['front', 'front'], ['back', 'back'], ['top', 'top'], ['bottom', 'bottom']]) { const s = faceRect(REG[from], a), d = faceRect(REG[to], b); g.save(); g.translate(d[0] + d[2], d[1]); g.scale(-1, 1); g.drawImage(c, ...s, 0, 0, d[2], d[3]); g.restore(); } };
        mir('armR', 'armL'); mir('legR', 'legL');
      }
      const d = g.getImageData(0, 0, 64, 64), p = d.data; // base layer must be opaque
      for (const n of ['head', 'body', 'armR', 'armL', 'legR', 'legL']) for (const f of ['right', 'front', 'left', 'back', 'top', 'bottom']) { const [x, y, w, h] = faceRect(REG[n], f); for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) p[(j * 64 + i) * 4 + 3] = 255; }
      g.putImageData(d, 0, 0); ok(c);
    };
    im.onerror = () => no(new Error('That file could not be read as an image.')); im.src = src;
  });
}
/** Only accept small inline PNGs from other players. */
export const safeSkinURL = (s) => typeof s === 'string' && s.length < 40000 && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s);
