// PeerJS star network. The host relays everything and owns bots, drops and scores.
const PREFIX = 'customcraft-v2-', MAX = 12;
const opts = () => { const h = new URLSearchParams(location.search).get('peer'); if (!h) return undefined; const [host, port] = h.split(':'); return { host, port: +port, path: '/', secure: false }; }; // ?peer=host:port for a self-hosted broker
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const newCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[(Math.random() * 32) | 0]).join('');
export const cleanCode = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

export class Net {
  constructor() { this.role = 'solo'; this.conns = new Map(); this.on = {}; this.code = ''; this.peer = null; this.nextId = 2; this.hide = () => this.bye(); addEventListener('pagehide', this.hide); }
  /** Tell everyone the host is going, so the match moves at once instead of after a timeout. */
  bye() { if (this.role === 'host') this.send({ t: 'bye' }); else if (this.role === 'client') this.host?.close(); }
  get online() { return this.role !== 'solo'; }
  get isHost() { return this.role !== 'client'; }
  close() { this.closing = true; removeEventListener('pagehide', this.hide); this.bye(); const cs = [...this.conns.values()], p = this.peer; this.conns.clear(); this.host?.close(); this.host = null; this.peer = null; this.role = 'solo'; p?.disconnect(); setTimeout(() => { cs.forEach((c) => c.close()); p?.destroy(); }, cs.length ? 300 : 0); }

  makePeer(id, ms = 12000) {
    return new Promise((ok, no) => {
      if (!window.Peer) return no(new Error('The networking library did not load.'));
      const p = id ? new window.Peer(id, opts()) : new window.Peer(opts()), t = setTimeout(() => { p.destroy(); no(new Error('The matchmaking server did not answer.')); }, ms);
      p.on('open', () => { clearTimeout(t); ok(p); }); p.on('error', (e) => { clearTimeout(t); if (!p.open) { p.destroy(); } no(Object.assign(new Error(e.type === 'network' || e.type === 'server-error' ? 'Could not reach the matchmaking server. Check your connection.' : e.message), { type: e.type })); });
    });
  }
  /** Become the host of `code`. Rejects with type 'unavailable-id' if the room is taken. */
  async hostRoom(code) {
    const p = await this.makePeer(PREFIX + code); this.closing = false; this.peer = p; this.role = 'host'; this.code = code;
    p.on('connection', (c) => {
      c.on('open', () => { if (this.conns.size >= MAX - 1) { c.send({ t: 'full' }); setTimeout(() => c.close(), 400); } });
      c.on('data', (m) => { if (!m || typeof m !== 'object' || typeof m.t !== 'string') return; if (m.t === 'hello') { if (c.pid || this.conns.size >= MAX - 1) return; c.pid = this.nextId++; this.conns.set(c.pid, c); c.seen = performance.now(); this.on.join?.(c.pid, m); } else if (c.pid) { c.seen = performance.now(); this.on.data?.(m, c.pid); } });
      const bye = () => { if (c.pid && this.conns.delete(c.pid)) this.on.leave?.(c.pid); }; c.on('close', bye); c.on('error', bye); c.bye = bye;
    });
    p.on('disconnected', () => { if (!this.closing && !p.destroyed) setTimeout(() => { if (!this.closing && !p.destroyed) p.reconnect(); }, 2000); });
  }
  /** Join `code`; resolves with the host's welcome message. */
  async join(code, hello, ms = 11000) {
    const p = await this.makePeer(null); this.closing = false;
    return new Promise((ok, no) => {
      const c = p.connect(PREFIX + code, { reliable: true }); let done = false; const fail = (msg, type) => { if (done) return; done = true; clearTimeout(t); p.destroy(); no(Object.assign(new Error(msg), { type })); }, t = setTimeout(() => fail('The room did not answer. A firewall may be blocking peer-to-peer connections.', 'timeout'), ms);
      p.on('error', (e) => fail(e.type === 'peer-unavailable' ? 'No room with that code is open right now.' : e.message, e.type)); c.on('open', () => c.send(hello)); c.on('error', (e) => fail(e.message, 'conn'));
      c.on('data', (m) => { if (!m || typeof m.t !== 'string') return; if (m.t === 'full') return fail('That room is full.', 'full'); if (!done && m.t === 'welcome') { done = true; clearTimeout(t); this.peer = p; this.host = c; this.role = 'client'; this.code = code; this.hostSeen = performance.now(); ok(m); return; } this.hostSeen = performance.now(); if (done && m.t === 'bye') return this.lost(c); if (done) this.on.data?.(m, 1); });
      c.on('close', () => { if (!done) return fail('The host closed the connection.', 'closed'); this.lost(c); });
    });
  }
  lost(c) { if (this.closing || this.host !== c) return; this.host = null; this.peer?.destroy(); this.peer = null; this.on.lost?.(); }
  /** Quick play: walk the public rooms, join the first that answers, otherwise open it. */
  async quick(hello, status) {
    for (let i = 1; i <= 8; i++) {
      const code = 'PUBLIC' + i; status(`Looking for a public match (${i}/8)…`);
      try { return { code, welcome: await this.join(code, hello, 8000) }; } catch (e) {
        if (e.type !== 'peer-unavailable') { if (['full', 'timeout', 'closed', 'conn'].includes(e.type)) continue; throw e; }
        try { await this.hostRoom(code); return { code, hosted: true }; } catch (e2) { if (e2.type !== 'unavailable-id') throw e2; await wait(900); i--; if ((this.tries = (this.tries ?? 0) + 1) > 5) { this.tries = 0; i++; } }
      }
    }
    throw new Error('Every public room is busy. Create your own room instead.');
  }
  send(m, to = null, except = null) { // host: to one / all. client: to host
    if (this.role === 'client') { if (this.host?.open) this.host.send(m); return; }
    if (this.role !== 'host') return; if (to) { const c = this.conns.get(to); if (c?.open) c.send(m); return; } for (const [id, c] of this.conns) if (id !== except && c.open) c.send(m);
  }
  /** Drop peers that went silent (closed laptop, lost wifi). */
  prune(ms = 15000) { const n = performance.now(); if (this.role === 'host') { for (const c of this.conns.values()) if (n - c.seen > ms) { c.close(); c.bye(); } } else if (this.role === 'client' && this.host && n - this.hostSeen > ms / 2) { const c = this.host; c.close(); this.lost(c); } }
}
