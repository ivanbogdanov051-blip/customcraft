// Boot, menu, wardrobe, settings and the main loop.
import * as THREE from '../lib/three.module.min.js';
import { Renderer, chunkMaterials, U } from './render.js';
import { buildTextures } from './textures.js';
import { setItemTex, ITEMS } from './items.js';
import { World } from './world.js';
import { Character, EMOTES } from './character.js';
import { PRESET_NAMES, presetSkin, randomSkin, loadSkin, REG, faceRect } from './skins.js';
import { Game } from './game.js';
import { Net, newCode, cleanCode } from './net.js';
import { Audio } from './audio.js';
import { FX } from './fx.js';
import { UI, $, el } from './ui.js';
import { touch } from './touch.js';
import { B, BLOCKS } from './blocks.js';
import { strSeed, clamp, lerp } from './noise.js';
import { BI, dimOf } from './biomes.js';

const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('cc.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('cc.' + k, JSON.stringify(v)); return true; } catch { return false; } } };
const set = Object.assign({ q: 'auto', rd: 0, fov: 80, sens: 1, vol: 0.7, mus: 0.5, autorun: false, bob: true, bright: 1 }, store.get('set', {}));
const pro = Object.assign({ name: 'Player' + ((Math.random() * 900 + 100) | 0), skin: null, bots: 7, diff: 1, mode: 0 }, store.get('pro', {}));
const Q = { low: { scale: 0.62, shadow: 1024, shadowR: 38, shadowSkip: 3, bloom: true, rays: false, ssr: false, rd: 5, fx: 0.55 }, medium: { scale: 0.8, shadow: 1536, shadowR: 48, shadowSkip: 2, bloom: true, rays: true, ssr: false, rd: 6, fx: 0.8 }, high: { scale: 1, shadow: 2048, shadowR: 60, shadowSkip: 2, bloom: true, rays: true, ssr: true, rd: 8, fx: 1 }, ultra: { scale: 1, shadow: 4096, shadowR: 76, shadowSkip: 1, bloom: true, rays: true, ssr: true, rd: 11, fx: 1 } };
const HAZE = { 12: [0.34, 0.42, 0.24, 0.32], 13: [0.5, 0.2, 0.12, 0.42], 14: [0.2, 0.5, 0.56, 0.22], 6: [0.8, 0.88, 0.98, 0.22], 7: [0.75, 0.84, 0.95, 0.16], 16: [0.8, 0.88, 0.98, 0.25], 8: [0.95, 0.78, 0.5, 0.16], 9: [0.95, 0.6, 0.36, 0.14], 10: [0.6, 0.76, 0.56, 0.14], 4: [1, 0.76, 0.84, 0.1],
  [BI.AUTUMN]: [1, 0.78, 0.5, 0.12], [BI.LAVENDER]: [0.82, 0.76, 1, 0.12], [BI.CRYSTAL]: [0.6, 0.9, 1, 0.14], [BI.SALT]: [1, 0.96, 0.9, 0.16], [BI.HAUNTED]: [0.34, 0.32, 0.46, 0.5], [BI.REDWOOD]: [0.66, 0.8, 0.66, 0.16], [BI.WASTE]: [0.78, 0.66, 0.42, 0.32],
  [BI.EMBER]: [0.24, 0.06, 0.02], [BI.SOUL]: [0.03, 0.1, 0.13], [BI.CRIMSON]: [0.2, 0.02, 0.05], [BI.SPIRES]: [0.1, 0.09, 0.12], [BI.BONE]: [0.17, 0.13, 0.09] };

let R, tex, mats, fx, audio, ui, game = null, menu = null, skin, busy = false, rd = 5, autoScale = 1;
const nextFrame = () => new Promise((r) => (document.hidden ? setTimeout(r, 0) : requestAnimationFrame(r)));
const boot = async (p, m) => { $('bootbar').style.width = p + '%'; $('bootmsg').textContent = m; await nextFrame(); await nextFrame(); };

function guess() { try { const g = R.r.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'), s = e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''; return /RTX|GTX 1[06-9]|RX \d{4}|Apple M|Arc\b/i.test(s) ? 'high' : /GTX|Radeon Pro|Iris.*Xe|7[68]0M|8[89]0M/i.test(s) ? 'medium' : 'low'; } catch { return 'low'; } }
function applyQ() { const n = set.q === 'auto' ? guess() : set.q, q = Q[n]; autoScale = 1; R.setQuality(q); rd = set.rd >= 3 ? set.rd : q.rd; fx.scale = q.fx; R.opt.bright = set.bright; }
function apply(k) { store.set('set', set); if (k === 'q' || k === 'rd') applyQ(); if (k === 'bright') R.opt.bright = set.bright; if (k === 'vol') audio.setVol(set.vol); if (k === 'mus') audio.music = set.mus; }

async function init() {
  await boot(5, 'Starting the renderer…');
  try { R = new Renderer($('view')); } catch (e) { $('bootmsg').textContent = 'This browser could not start WebGL 2. Turn on hardware acceleration, or try Chrome, Edge or Firefox.'; console.error(e); return; }
  await boot(20, 'Painting textures…'); const g = guess(); tex = buildTextures(g === 'low' ? 64 : 128, g === 'low' ? 4 : 8); setItemTex(tex); mats = chunkMaterials(tex);
  await boot(70, 'Loading your skin…'); audio = new Audio(); audio.vol = set.vol; audio.music = set.mus; ui = new UI(); ui.lock = lock; fx = new FX(R.scene, R.cam, tex, $('nums')); applyQ(); addEventListener('resize', () => R.resize());
  skin = presetSkin('Ranger'); if (pro.skin) try { skin = await loadSkin(pro.skin); } catch {}
  await document.fonts?.load('700 34px "Barlow Semi Condensed"').catch(() => {});
  await boot(85, 'Growing the world…'); openMenu(); bindMenu(); bindInput(); touch.init(ui); touch.pause = () => ui.pause(set, apply, leave); loop(); tickHidden(); for (let i = 0; i < 90 && menu.world.ready < 14; i++) await new Promise((r) => setTimeout(r, 60)); $('boot').hidden = true;
}

// ---- menu scene ----
function openMenu() { const w = new World(R.scene, mats, 42); menu = { world: w, t: 0, ch: new Character(R.scene, skin, ''), yaw: 0.35, a: { pos: new THREE.Vector3(0, 49, 7), vel: new THREE.Vector3(), yaw: 0, pitch: 0, ground: true, hold: 'none' }, em: 3 }; fx.world = w; $('menu').hidden = false; $('status').textContent = ''; $('cont').hidden = !store.get('solo', null); U.uUnder.value = 0; R.fx.hurt = R.fx.low = R.fx.flash = 0; }
function closeMenu() { menu.ch.dispose(); menu.world.dispose(); menu = null; $('menu').hidden = $('wardrobe').hidden = true; }
function menuFrame(dt) {
  const m = menu, w = !$('wardrobe').hidden, c = R.cam; m.t += dt; const a = m.a, d = w ? 3.1 : 4.6; a.yaw = PIy(m.yaw); m.ch.bodyYaw = a.yaw; if (!w && (m.em -= dt) < 0) { m.em = 6 + Math.random() * 5; m.ch.playEmote(['Wave', 'Dance', 'Dab', 'Cheer', 'Floss', 'Backflip', 'Salute'][(Math.random() * 7) | 0]); } if (m.ch.emote && m.ch.et > 4) m.ch.emote = null; if (w) m.ch.emote = null;
  m.ch.update(dt, a, m.world); const s = innerWidth > 760 ? (w ? 0.62 : 0.85) : 0, sw = Math.sin(m.t * 0.13) * 0.16 * (w ? 0 : 1); c.fov = 52; c.updateProjectionMatrix(); const ta = new THREE.Vector3(0 - s, 50.05, 7); c.position.set(0 - s + Math.sin(sw) * d, 50.5, 7 + Math.cos(sw) * d); c.lookAt(ta); m.world.rd = Math.min(rd, 7); U.uFar.value = m.world.rd * 16; m.world.update(c.position); fx.ambience(4, dt, false); fx.update(dt, innerWidth, innerHeight); U.uCave.value = 0; R.setTime(0.35, [1, 0.8, 0.84, 0.08], dt, 0); R.render(dt, a.pos, mats.water, false);
}
const PIy = (y) => Math.PI + y;

// ---- starting a match ----
const skinURL = () => { const u = skin.toDataURL('image/png'); return u.length < 40000 ? u : null; };
const say = (t) => { $('status').textContent = t; };
const base = () => ({ name: pro.name, skin, skinURL: skinURL(), bots: pro.bots, diff: pro.diff, creative: !!pro.mode, seed: $('seed').value.trim() ? strSeed($('seed').value.trim()) : (Math.random() * 4294967295) >>> 0 });
function launch(net, cfg) { closeMenu(); R.fx.hurt = 0; game = new Game({ R, tex, mats, audio, net, ui, fx, set, active: () => ui.locked && !ui.modal && $('wheel').hidden && $('chatin').hidden }); ui.g = game; game.start(cfg); game.me.skinURL = cfg.skinURL; ui.attach(game); game.saveT = 15; window.__game = game; touch.start(game); lock(); }
async function online(kind) {
  if (busy) return; busy = true; audio.init(); const net = new Net(), cfg = base(), hello = { t: 'hello', n: cfg.name, s: cfg.skinURL };
  try {
    if (kind === 'quick') { const r = await net.quick(hello, say); Object.assign(cfg, r.hosted ? { creative: false } : fromWelcome(r.welcome)); } else if (kind === 'host') { say('Opening a room…'); for (let i = 0; ; i++) try { await net.hostRoom(newCode()); break; } catch (e) { if (e.type !== 'unavailable-id' || i > 3) throw e; } }
    else { const c = cleanCode($('code').value); if (!c) { say('Type the room code first.'); return; } say('Joining ' + c + '…'); Object.assign(cfg, fromWelcome(await net.join(c, hello))); }
    launch(net, cfg); if (net.role === 'host' && kind === 'host') ui.toast(`Room code: ${net.code}. Share it with friends.`);
  } catch (e) { net.close(); say(e.message); } finally { busy = false; }
}
const fromWelcome = (w) => ({ id: w.id | 0, seed: w.seed >>> 0, time: +w.time || 0.3, creative: !!w.creative, edits: Array.isArray(w.edits) ? w.edits : [], welcome: w, bots: 0 });
function solo(cont) { if (busy) return; audio.init(); const s = cont ? store.get('solo', null) : null; launch(new Net(), s ? { ...base(), seed: s.seed, creative: s.creative, edits: s.edits, time: s.time, save: s } : base()); }
function save() { const g = game; if (!g || g.net.online || g.me.dead) return; const s = { seed: g.world.seed, creative: g.creative, time: g.time, edits: g.world.packEdits(), inv: g.inv, arm: g.arm, xp: g.xp, pos: g.me.pos.toArray(), spots: g.spots }; if (!store.set('solo', s) && !g.warned) { g.warned = true; ui.toast('This world is too big to save in the browser.'); } }
function leave() { save(); const g = game; touch.stop(); ui.detach(); ui.locked = false; game = null; g.net.close(); g.dispose(); document.exitPointerLock?.(); openMenu(); }

function bindMenu() {
  const n = $('name'); n.value = pro.name; n.oninput = () => { pro.name = n.value.trim().slice(0, 16) || 'Player'; store.set('pro', pro); }; $('bots').value = pro.bots; $('botsv').textContent = pro.bots; $('bots').oninput = (e) => { pro.bots = +e.target.value; $('botsv').textContent = pro.bots; store.set('pro', pro); }; for (const k of ['diff', 'mode']) { $(k).value = pro[k]; $(k).onchange = (e) => { pro[k] = +e.target.value; store.set('pro', pro); }; }
  $('quick').onclick = () => online('quick'); $('host').onclick = () => online('host'); $('join').onclick = () => online('join'); $('code').onkeydown = (e) => { if (e.key === 'Enter') online('join'); }; $('solo').onclick = () => solo(false); $('cont').onclick = () => solo(true); $('ward').onclick = () => { $('menu').hidden = true; $('wardrobe').hidden = false; menu.yaw = 0.25; };
  $('sett').onclick = () => ui.show(el('div', { className: 'panel sm' }, el('h2', { textContent: 'Settings' }), ...ui.settings(set, apply), el('button', { className: 'big', textContent: 'Done', onclick: () => ui.close(true) }))); const q = new URLSearchParams(location.search).get('room'); if (q) $('code').value = cleanCode(q); wardrobe();
}

// ---- wardrobe ----
function wardrobe() {
  let tool = 'brush', color = '#e8721a', painting = 0, last = null; const undo = [], ray = new THREE.Raycaster(); ray.layers.enableAll();
  const own = () => { const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d', { willReadFrequently: true }).drawImage(skin, 0, 0); return c; }, use = (c, keep = true) => { if (keep) { undo.push(own()); if (undo.length > 30) undo.shift(); } skin = c; menu?.ch.setSkin(c); }, face = (c) => { const q = document.createElement('canvas'); q.width = q.height = 8; const g = q.getContext('2d'); g.drawImage(c, 8, 8, 8, 8, 0, 0, 8, 8); g.drawImage(c, 40, 8, 8, 8, 0, 0, 8, 8); return q.toDataURL(); };
  $('presets').append(...PRESET_NAMES.map((n) => el('button', { title: n, ariaLabel: n + ' skin', onclick: () => { use(presetSkin(n)); use(own(), false); } }, el('img', { src: face(presetSkin(n)), alt: '' })))); $('rnd').onclick = () => use(randomSkin((Math.random() * 1e9) | 0)); $('upl').onclick = () => $('file').click(); const load = async (f) => { const u = URL.createObjectURL(f); try { use(await loadSkin(u)); $('wmsg').textContent = 'Skin loaded.'; } catch (e) { $('wmsg').textContent = e.message; } URL.revokeObjectURL(u); }; $('file').onchange = (e) => { if (e.target.files[0]) load(e.target.files[0]); e.target.value = ''; }; addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); if (menu && !$('wardrobe').hidden && e.dataTransfer.files[0]) load(e.dataTransfer.files[0]); });
  $('dl').onclick = () => el('a', { href: skin.toDataURL(), download: 'customcraft-skin.png' }).click(); $('undo').onclick = () => { const c = undo.pop(); if (c) use(c, false); }; $('wdone').onclick = () => { pro.skin = skin.toDataURL(); store.set('pro', pro); $('wardrobe').hidden = true; $('menu').hidden = false; }; $('col').oninput = (e) => (color = e.target.value); $('sw').append(...['#ffffff', '#a7b0bd', '#4a5462', '#14171d', '#8a5a3c', '#d9a066', '#f0c8a0', '#b5302c', '#e8721a', '#f2b91f', '#4f8f2f', '#1b93a0', '#2f4fb0', '#7333a8', '#ee86ac', '#6f4526', '#37c46a', '#35f0ff', '#ff3f70', '#ffcf3a', '#1c1e28', '#3d3a78', '#6b9a5a', '#c9a13a'].map((c) => el('button', { style: `background:${c}`, ariaLabel: c, onclick: () => { color = c; $('col').value = c; } })));
  $('tools').onclick = (e) => { const t = e.target.dataset.t; if (t) { tool = t; for (const b of $('tools').children) b.classList.toggle('on', b === e.target); } };
  const at = (e) => { const m = menu.ch.mesh; m.boundingSphere = null; m.boundingBox = null; R.cam.layers.enableAll(); ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), R.cam); R.cam.layers.set(0); const ov = $('over').checked, over = new Set(Object.keys(REG).filter((_, i) => i % 2)); for (const h of ray.intersectObject(m, false)) { const x = Math.min(63, (h.uv.x * 64) | 0), y = Math.min(63, (h.uv.y * 64) | 0); for (const n in REG) for (const f of ['right', 'front', 'left', 'back', 'top', 'bottom']) { const r = faceRect(REG[n], f); if (x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3] && over.has(n) === ov) return { x, y, n }; } } return null; };
  const paint = (p) => { if (!p) return; const g = skin.getContext('2d', { willReadFrequently: true }); if (tool === 'pick') { const d = g.getImageData(p.x, p.y, 1, 1).data; if (d[3]) { color = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join(''); $('col').value = color; } return; } if (tool === 'erase') { if ($('over').checked) g.clearRect(p.x, p.y, 1, 1); } else if (tool === 'fill') { g.fillStyle = color; for (const f of ['right', 'front', 'left', 'back', 'top', 'bottom']) g.fillRect(...faceRect(REG[p.n], f)); } else if (tool === 'noise') { const d = g.getImageData(p.x, p.y, 1, 1); if (!d.data[3]) return; const k = 0.9 + Math.random() * 0.16; for (let i = 0; i < 3; i++) d.data[i] *= k; g.putImageData(d, p.x, p.y); } else { g.fillStyle = color; g.fillRect(p.x, p.y, 1, 1); } menu.ch.tex.needsUpdate = true; };
  $('wardrobe').addEventListener('pointerdown', (e) => { if (e.target !== $('wardrobe')) return; const p = at(e); if (p) { use(own()); painting = 1; paint(p); } else painting = 2; last = e.clientX; }); addEventListener('pointermove', (e) => { if (!menu || !painting) return; if (painting === 1) paint(at(e)); else { menu.yaw += (e.clientX - last) * 0.011; last = e.clientX; } }); addEventListener('pointerup', () => (painting = 0));
}

// ---- input ----
function lock() { if (touch.on) { ui.locked = true; return; } const c = $('view'); try { c.requestPointerLock()?.catch?.(() => {}); } catch {} }
function bindInput() {
  const c = $('view'); document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === c; ui.locked = on; if (!on && game) { game.keys.clear(); game.btn = [0, 0, 0]; if (!ui.modal && $('wheel').hidden && $('chatin').hidden && !document.hidden) ui.pause(set, apply, leave); } });
  addEventListener('pointerdown', () => audio.init()); c.addEventListener('mousedown', () => { if (touch.on) return; if (game && !ui.locked && !ui.modal) lock(); }); addEventListener('mousedown', (e) => { if (game && ui.locked && !touch.on) { e.preventDefault(); if (e.button < 3) game.btn[e.button] = 1; } }); addEventListener('mouseup', (e) => { if (game && !touch.on && e.button < 3) game.btn[e.button] = 0; }); addEventListener('contextmenu', (e) => { if (game) e.preventDefault(); });
  addEventListener('mousemove', (e) => { if (game && ui.locked && !touch.on) game.look(clamp(e.movementX, -400, 400), clamp(e.movementY, -400, 400)); }); addEventListener('wheel', (e) => { if (game && ui.locked) game.select((game.sel + (e.deltaY > 0 ? 1 : 8)) % 9); }, { passive: true });
  addEventListener('keydown', (e) => {
    if (!game) return; const t = e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT'; if (!$('chatin').hidden) { if (e.key === 'Enter' || e.key === 'Escape') { const i = $('chatin'), s = i.value.trim(); i.hidden = true; i.value = ''; if (e.key === 'Enter' && s) { ui.chat(game.me.name, s); game.tell({ t: 'chat', id: game.me.id, s }); } lock(); } return; }
    if (ui.modal) { if (e.code === 'Escape' || ((e.code === 'KeyE' || (e.code === 'KeyP' && ui.market)) && !t)) { e.preventDefault(); ui.close(); } else if (e.code === 'KeyQ' && !t) { e.preventDefault(); ui.throwAway(); } return; } if (!$('wheel').hidden) { if (['KeyG', 'Escape'].includes(e.code)) ui.wheel(false); return; } if (!ui.locked) return; if (['Tab', 'Space', 'F5', 'KeyS', 'KeyD', 'KeyW', 'KeyF', 'KeyA', 'KeyE', 'KeyR', 'KeyQ', 'KeyC', 'KeyB', 'KeyU', 'KeyZ', 'KeyX', 'KeyI', 'KeyJ'].includes(e.code) || (e.ctrlKey && e.code !== 'KeyW')) e.preventDefault(); if (e.repeat) return;
    if (e.code === 'Tab') return ui.board(true); if (e.code === 'KeyE') return ui.open('inv'); if (e.code === 'KeyG') return ui.wheel(true); if (e.code === 'KeyP') return ui.open('shop'); if (e.code === 'KeyT' || e.code === 'Enter') { e.preventDefault(); $('chatin').hidden = false; document.exitPointerLock?.(); $('chatin').focus(); return; } game.key(e.code, true);
  });
  addEventListener('keyup', (e) => { if (!game) return; if (e.code === 'Tab') ui.board(false); game.key(e.code, false); }); addEventListener('blur', () => { if (game) { game.keys.clear(); game.btn = [0, 0, 0]; } }); addEventListener('beforeunload', save);
}

// ---- loop ----
let last = performance.now(), acc = 0, cnt = 0, slow = 0;
let warm = 8, before = 0, hold = 0;
/** Automatic resolution. Ignores loading hitches, and takes a drop back if it did not buy any speed (then the CPU is the limit). */
function adapt(dt) {
  if (set.q !== 'auto') return; if (!game) { warm = 8; return; } if ((warm -= dt) > 0 || dt > 0.08) return;
  acc += dt; hold -= dt; if (++cnt < 20 || acc < 1.6) return; const ms = (acc / cnt) * 1000; acc = cnt = 0; let s = autoScale;
  if (before) { if (ms > before * 0.96) { s = Math.min(1, s + 0.18); hold = 20; } before = 0; }
  else if (ms > 23 && hold <= 0 && s > 0.64) { before = ms; s = Math.max(0.64, s - 0.18); slow = 0; }
  else if (ms < 17.6 && s < 1) { if (++slow > 1) { s = Math.min(1, s + 0.08); slow = 0; } } else slow = 0;
  if (s !== autoScale) { autoScale = s; R.opt.scale = Q[guess()].scale * s; R.resize(); }
}
function step(dt) { // simulation only, also used while the tab is hidden
  const g = game; let t = dt; while (t > 0.0001 && game === g) { const h = Math.min(t, 1 / 50); g.update(h); t -= h; } return game === g;
}
function frame(dt) {
  const g = game, p = g.me.pos; if (!step(dt)) return; g.camera(dt); const c = R.cam.position, l = g.world.light(c.x, c.y, c.z), id = g.world.get(Math.floor(c.x), Math.floor(c.y), Math.floor(c.z)), dm = dimOf(c.x), under = dm < 0 ? 2 : dm ? 0 : l[0] < 0.08 && c.y < 90;
  R.eyes = !g.me.dead && g.me.E.eyes > 0 ? 1 : 0; U.uTime.value += dt; U.uUnder.value = id === B.water ? 1 : id === B.lava ? 2 : 0; U.uFar.value = rd * 16; U.uFeet.value.copy(p); U.uFlick.value = 0.94 + Math.sin(U.uTime.value * 11) * 0.03 + Math.sin(U.uTime.value * 23) * 0.03; U.uCave.value = dm ? 0 : lerp(U.uCave.value, under ? 1 : clamp(1 - l[0] * 1.6, 0, 1) * 0.8, 1 - Math.exp(-dt * 2));
  const hb = ITEMS[g.cur?.id], lt = hb?.k === 'block' ? BLOCKS[hb.block].light : g.cur?.r >= 4 ? 7 : 0; fx.held = lt > 3 && !g.me.dead ? { x: p.x, y: p.y + 1.4, z: p.z, c: [1.3, 0.8, 0.42].map((v) => (v * lt) / 10), r: 5 + lt * 0.55 } : null;
  const d = !g.me.dead && hb?.tool === 'pick' ? [0, 0, 12, 17, 22, 30][g.cur.r] : 0; fx.xray(p, Math.max(d, !g.me.dead && g.me.buffs.ore > 0 ? 20 : 0), dt); const bi = g.world.biome(c.x, c.z); fx.ambience(bi, dt, U.uNight.value > 0.5); fx.update(dt, innerWidth, innerHeight);
  g.world.rd = rd; g.world.update(p, g.host ? [...g.actors.values()].filter((a) => !a.bot && a !== g.me).map((a) => a.pos) : [], under);
  const F = R.fx, hp = g.me.hp / g.me.maxHp; F.hurt = Math.max(0, F.hurt - dt * 1.7); F.flash = Math.max(0, F.flash - dt * 2.5); F.low = lerp(F.low, hp < 0.3 && !g.me.dead ? 1 - hp / 0.3 : g.me.dead ? 0.8 : 0, 0.06); F.chroma = F.hurt * 0.5 + fx.shake * 0.2; F.frost = lerp(F.frost, g.me.slow > 0 ? 1 : 0, 0.08);
  audio.pos = c; audio.yaw = g.me.yaw; audio.ambient(!!under || dm > 0, p.y, g.me.vel.length()); R.setTime(g.time, HAZE[bi] ?? [0.65, 0.76, 0.88, 0.02], dt, dm); ui.hud(dt); touch.update(g); R.render(dt, p, mats.water, g.fp); if ((g.saveT -= dt) < 0) { g.saveT = 20; save(); }
}
function loop() { requestAnimationFrame(loop); const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000); last = n; if (document.hidden) return; adapt(dt); if (game) frame(dt); else if (menu) { U.uTime.value += dt; menuFrame(dt); } }
function tickHidden() { // browsers freeze background tabs; a worker timer keeps a hosted match alive
  const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); let lt = performance.now(); w.onmessage = () => { const n = performance.now(), dt = Math.min(0.25, (n - lt) / 1000); lt = n; if (!document.hidden || !game) return; last = n; step(dt); if (game?.host) game.world.update(game.me.pos, [...game.actors.values()].filter((a) => !a.bot && a !== game.me).map((a) => a.pos)); };
}
init().catch((e) => { console.error(e); $('bootmsg').textContent = 'Something went wrong while starting: ' + e.message; });
