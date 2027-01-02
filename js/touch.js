// On-screen controls for phones and tablets: floating stick, drag to look, buttons.
import { $, el } from './ui.js';
import { ITEMS, abilityOf, isBlock } from './items.js';
import { BLOCKS } from './blocks.js';

export const touch = {
  on: false, game: null, ui: null,
  init(ui) {
    this.ui = ui; this.build(); const coarse = matchMedia('(pointer:coarse)').matches; this.set(coarse);
    // laptops with a touch screen: follow whichever input was used last
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') { if (this.on && !coarse) this.set(false); } else if (!this.on) this.set(true); }, true);
    for (const id of ['quick', 'join', 'host', 'solo', 'cont']) $(id).addEventListener('click', () => this.full());
    // item slots answer to taps: tap = pick up or place, long press = half a stack
    const m = $('modal'); let s = null; m.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; s = { x: t.clientX, y: t.clientY, t: performance.now() }; }, { passive: true });
    m.addEventListener('touchend', (e) => {
      const t = e.changedTouches[0]; if (!s || Math.hypot(t.clientX - s.x, t.clientY - s.y) > 12) return; const n = e.target.closest?.('.slot,.bin') ?? (e.target === m ? m : null); if (!n?.onmousedown) return; e.preventDefault(); ui.mx = t.clientX; ui.my = t.clientY;
      const held = performance.now() - s.t > 380; n.onmousedown({ button: held ? 2 : 0, shiftKey: false, target: n, clientX: t.clientX, clientY: t.clientY, preventDefault() {} }); if (n !== m && !ui.cursor) n.onmouseenter?.();
    }, { passive: false });
  },
  set(on) { this.on = on; document.body.classList.toggle('touch', on); this.reset(); if (this.game) this.ui.locked = on || document.pointerLockElement === $('view'); },
  full() { if (!this.on || document.fullscreenElement) return; document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.then(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch(() => {}); },
  start(g) { this.game = g; this.reset(); }, stop() { this.reset(); this.game = null; },
  reset() { const g = this.game; if (g) { g.stick = null; g.keys.clear(); g.btn = [0, 0, 0]; } this.look = this.move = null; $('stick')?.classList.remove('on'); $('tsneak')?.classList.remove('on'); $('tmore')?.setAttribute('hidden', ''); },

  build() {
    const B = (id, t, down, up, look) => { const b = el('button', { id, textContent: t, type: 'button' }); let p = null; b.addEventListener('pointerdown', (e) => { if (!this.game) return; e.preventDefault(); b.setPointerCapture?.(e.pointerId); p = { x: e.clientX, y: e.clientY }; b.classList.add('dn'); down?.(this.game, b); }); b.addEventListener('pointermove', (e) => { if (!p || !look) return; this.turn(e.clientX - p.x, e.clientY - p.y); p = { x: e.clientX, y: e.clientY }; });
      const end = () => { if (!p) return; p = null; b.classList.remove('dn'); if (this.game) up?.(this.game); }; for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, end); return b; };
    const press = (k) => [(g) => { if (g !== this.game) return; g.btn[k] = 1; g.tDown = performance.now(); }, (g) => { const w = Math.max(0, 70 - (performance.now() - g.tDown)); setTimeout(() => { g.btn[k] = 0; }, w); }]; // short taps still last a frame or two
    const key = (c) => [(g) => g.key(c, true), (g) => g.key(c, false)], tap = (c) => (g) => { g.key(c, true); g.key(c, false); }, more = (f) => (g, b) => { $('tmore').hidden = true; f(g, b); };
    const t = el('div', { id: 'touch' }, el('div', { id: 'tpad' }), el('div', { id: 'stick' }, el('i')),
      B('thit', 'Hit', ...press(0), true), B('tuse', 'Use', ...press(2), true), B('tjump', 'Jump', ...key('Space')), B('tskill', 'Skill', (g) => g.key('KeyF', true), (g) => g.key('KeyF', false)), B('tsneak', 'Sneak', (g, b) => { const n = !g.keys.has('KeyC'); g.key('KeyC', n); b.classList.toggle('on', n); }),
      el('div', { id: 'ttop' }, B('tdrop', 'Drop', ...key('KeyQ')), B('tbag', 'Bag', () => this.open(() => this.ui.open('inv'))), B('tchat', 'Chat', null, () => this.open(() => { $('chatin').hidden = false; $('chatin').focus(); })), B('tdots', 'More', () => { $('tmore').hidden = !$('tmore').hidden; }), B('tmenu', 'Menu', () => this.open(() => this.pause()))),
      el('div', { id: 'tmore', hidden: true }, B('', 'Shop', more(() => this.open(() => this.ui.open('shop')))), B('', 'To spawn', more((g) => g.goHome())), B('', 'Teleporter', more((g) => { if (g.hasTele()) this.open(() => this.ui.tele()); else g.key('KeyJ', true); })), B('', 'Emotes', more(() => this.open(() => this.ui.wheel(true)))), B('', 'Camera', more(tap('KeyV'))), B('', 'Flop', more(tap('KeyR'))), B('', 'Scores', more(() => { const b = $('board'); this.ui.board(b.hidden); setTimeout(() => this.ui.board(false), 4000); }))),
      el('div', { id: 'tbuild' }, B('', 'Shape', tap('KeyB')), B('', 'Smaller', tap('KeyZ')), B('', 'Bigger', tap('KeyX')), B('', 'Undo', tap('KeyU'))));
    $('hud').prepend(t); t.addEventListener('contextmenu', (e) => e.preventDefault()); t.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    [...$('hotbar').children].forEach((s, k) => s.addEventListener('pointerdown', (e) => { if (this.on && this.game) { e.preventDefault(); if (k === this.game.sel) this.ui.readHeld(); else { this.ui.read(null); this.game.select(k); } } })); $('held').addEventListener('pointerdown', () => { if (this.on && this.game) this.ui.readHeld(); }); $('chatin').addEventListener('blur', () => { if (this.on) setTimeout(() => ($('chatin').hidden = true), 120); });
    const pad = $('tpad'); pad.addEventListener('pointerdown', (e) => {
      if (!this.game) return; this.ui.read(null); if (!$('wheel').hidden) { this.ui.wheel(false); return; } pad.setPointerCapture?.(e.pointerId); $('tmore').hidden = true; const o = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), far: 0 };
      if (!this.move && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.3) { this.move = o; const s = $('stick'); s.style.left = o.x0 + 'px'; s.style.top = o.y0 + 'px'; s.classList.add('on'); } else if (!this.look) this.look = o;
    });
    pad.addEventListener('pointermove', (e) => {
      const g = this.game; if (!g) return; if (this.move?.id === e.pointerId) { const R = 52; let x = (e.clientX - this.move.x0) / R, y = (e.clientY - this.move.y0) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } $('stick').firstChild.style.transform = `translate(${x * 40}px,${y * 40}px)`; g.stick = l < 0.15 ? null : { x, y, run: l > 0.95 && y < -0.5 }; }
      else if (this.look?.id === e.pointerId) { const o = this.look, dx = e.clientX - o.x, dy = e.clientY - o.y; o.x = e.clientX; o.y = e.clientY; o.far += Math.abs(dx) + Math.abs(dy); this.turn(dx, dy); }
    });
    const end = (e) => { const g = this.game; if (this.move?.id === e.pointerId) { this.move = null; if (g) g.stick = null; $('stick').classList.remove('on'); $('stick').firstChild.style.transform = ''; $('stick').style.left = $('stick').style.top = ''; } else if (this.look?.id === e.pointerId) { const o = this.look; this.look = null; if (g && o.far < 9 && performance.now() - o.t < 220) { g.btn[0] = 1; setTimeout(() => (g.btn[0] = 0), 80); } } }; // a quick tap on the world is a hit
    for (const k of ['pointerup', 'pointercancel']) pad.addEventListener(k, end);
  },
  turn(dx, dy) { this.game?.look(dx * 2.5, dy * 2.5); },
  open(f) { const g = this.game; if (!g) return; this.reset(); f(); },
  /** Button labels follow what you are holding and looking at. */
  update(g) {
    if (!this.on) return; const i = g.cur, d = ITEMS[i?.id], A = i && abilityOf(i), c = A ? Math.max(0, g.me.cds[A.id] ?? 0) : 0, u = g.aim && BLOCKS[g.aim.id]?.use, put = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
    put('tuse', u === 'crate' ? 'Open' : u ? 'Use' : d?.k === 'block' || d?.k === 'bp' ? 'Build' : d?.k === 'use' ? 'Eat' : d?.k === 'throw' ? 'Throw' : d?.k === 'armour' ? 'Wear' : 'Use'); put('tsneak', g.me.E.jet ? 'Fly' : 'Sneak'); put('thit', d?.draw ? 'Shoot' : d?.k === 'ranged' ? 'Fire' : 'Hit'); put('tskill', c > 0 ? c.toFixed(0) + 's' : 'Skill'); $('tskill').classList.toggle('off', !A || c > 0); $('tbuild').style.display = isBlock(i) ? '' : 'none';
  },
};
