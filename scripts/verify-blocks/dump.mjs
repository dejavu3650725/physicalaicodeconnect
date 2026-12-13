import { PLATFORMS } from '../../src/blocks/engine.js';
import fs from 'fs';
fs.mkdirSync(new URL('./out/', import.meta.url), { recursive: true });
const out = {};
for (const [k, p] of Object.entries(PLATFORMS)) out[k] = p.blocks.map((b) => ({ id: b.id, cat: b.cat, shape: b.shape, tpl: b.tpl, tplElse: b.tplElse, hw: b.hw, params: Object.fromEntries(Object.entries(b.params || {}).map(([n, d]) => [n, { kind: d.kind, def: d.def, options: d.options?.map((o) => [o[0], o[1]]) }])) }));
fs.writeFileSync(new URL('./out/mine.json', import.meta.url), JSON.stringify(out));
for (const k in out) console.log(k, out[k].length);
