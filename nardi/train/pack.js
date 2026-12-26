// Packs the trained networks into ../weights.js: node pack.js
const fs = require('fs'), E = require('../engine.js'), out = {};
for (const v of ['short', 'long']) {
  const b = fs.readFileSync(`${__dirname}/${v}.f32`), w = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  let H = 1; while (E.Net.size(H) < w.length) H++;
  const max = w.reduce((m, x) => Math.max(m, Math.abs(x)), 0), k = 32767 / max, q = Int16Array.from(w, x => Math.round(x * k));
  out[v] = { H, k, d: Buffer.from(q.buffer).toString('base64') };
}
fs.writeFileSync(`${__dirname}/../weights.js`, `// Trained by self-play with train/train.js, packed by train/pack.js.\nconst NardiWeights = {\n${Object.entries(out).map(([v, o]) => `${v}: ${JSON.stringify(o)}`).join(',\n')}\n};\nif (typeof module !== 'undefined') module.exports = NardiWeights;\n`);
console.log(fs.statSync(`${__dirname}/../weights.js`).size, 'bytes');
