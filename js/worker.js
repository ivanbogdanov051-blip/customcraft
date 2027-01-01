import { Gen } from './worldgen.js';
import { meshChunk } from './mesher.js';
let gen;
onmessage = ({ data: m }) => {
  if (m.t === 'init') gen = new Gen(m.seed);
  else if (m.t === 'gen') {
    const c = gen.chunk(m.cx, m.cz);
    postMessage({ t: 'gen', w: m.w, cx: m.cx, cz: m.cz, ...c }, [c.data.buffer, c.tint.buffer, c.bio.buffer]);
  } else if (m.t === 'mesh') {
    const r = meshChunk(m.blocks, m.tint);
    postMessage({ t: 'mesh', w: m.w, cx: m.cx, cz: m.cz, ver: m.ver, res: r.res, light: r.light }, r.tr);
  }
};
