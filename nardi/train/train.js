// Self-play training: node train.js short|long <seconds> [threads] [hidden]
const { Worker, isMainThread, workerData } = require('worker_threads');
const fs = require('fs'), path = require('path');
const E = require('../engine.js');

if (isMainThread) {
  const [variant, secs, threads = 2, H = 48] = [process.argv[2], +process.argv[3], +(process.argv[4] || 2), +(process.argv[5] || 48)];
  const file = path.join(__dirname, `${variant}.f32`);
  const sab = new SharedArrayBuffer(E.Net.size(H) * 4), w = new Float32Array(sab);
  if (fs.existsSync(file) && fs.statSync(file).size === sab.byteLength) { const b = fs.readFileSync(file); w.set(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))); console.log('resumed'); }
  else for (let i = 0; i < w.length; i++) w[i] = (Math.random() - .5) * .2;
  const cnt = new SharedArrayBuffer(8), c = new Int32Array(cnt), t0 = Date.now();
  let live = threads, last = w.slice();
  for (let i = 0; i < threads; i++) new Worker(__filename, { workerData: { variant, secs, H, sab, cnt } }).on('exit', () => { if (!--live) done(); });
  const report = () => {
    const now = w.slice(), r = duel(new E.Net(H, now), new E.Net(H, last), variant, 400);
    console.log(`${variant} ${((Date.now() - t0) / 1000) | 0}s games=${c[0]} avgPly=${(c[1] / c[0]).toFixed(1)} vsPrev=${r.toFixed(3)}`);
    last = now; fs.writeFileSync(file, Buffer.from(now.buffer));
  };
  const iv = setInterval(report, 60000);
  function done() { clearInterval(iv); report(); }
} else {
  const { variant, secs, H, sab, cnt } = workerData, long = variant === 'long';
  const w = new Float32Array(sab), net = new E.Net(H, w), c = new Int32Array(cnt), t0 = Date.now();
  const B = E.IN * H, d = () => 1 + (Math.random() * 6 | 0), LAMBDA = .6;
  for (let g = 0; ; g++) {
    const f = (Date.now() - t0) / 1000 / secs; if (f >= 1) break;
    const lr = .02 * Math.pow(.05, f);
    let s = E.start(variant); const hist = [], vals = []; let res = 0;
    for (;;) {
      const o = net.run(s); hist.push(s); vals.push([o[0], o[1], o[2]]);
      const a = d(), b = d();
      let bv = 1e9, bt = null;
      for (const p of E.plays(s, E.diceOf(a, b), long, E.headAllowance(s, a, b, long))) {
        const r = E.over(p.s); if (r) { bt = p.s; res = r; break; }
        const t = E.swap(p.s), v = net.equity(t); if (v < bv) { bv = v; bt = t; }
      }
      if (res) break;
      s = bt;
    }
    // lambda returns, seen by the side about to roll at each position
    let G = [1, res === 2 ? 1 : 0, 0];
    for (let i = hist.length - 1; i >= 0; i--) {
      if (i < hist.length - 1) { const n = vals[i + 1]; const m = [0, 1, 2].map(q => LAMBDA * G[q] + (1 - LAMBDA) * n[q]); G = [1 - m[0], m[2], m[1]]; }
      learn(hist[i], G, lr);
    }
    Atomics.add(c, 0, 1); Atomics.add(c, 1, hist.length);
  }
  function learn(s, G, lr) {
    const o = net.run(s), h = net.h, n = net.n, bk = new Float32Array(H);
    for (let q = 0; q < 3; q++) {
      if (q === 2 && s[0] > 0 || q === 1 && s[26] > 0) continue;
      const e = (G[q] - o[q]) * lr, r = B + H + q * H;
      for (let j = 0; j < H; j++) { bk[j] += e * w[r + j]; w[r + j] += e * h[j]; }
      w[B + H + 3 * H + q] += e;
    }
    for (let j = 0; j < H; j++) { const a = 1 - Math.abs(h[j]); bk[j] *= a * a; w[B + j] += bk[j]; }
    for (let k = 0; k < n; k++) { const v = net.val[k], r = net.idx[k] * H; for (let j = 0; j < H; j++) w[r + j] += v * bk[j]; }
  }
}
// Mean points per game of net A against net B.
function duel(A, B, variant, games) {
  const long = variant === 'long', d = () => 1 + (Math.random() * 6 | 0); let sum = 0;
  for (let g = 0; g < games; g++) {
    let s = E.start(variant), t = g & 1;
    for (;;) {
      const net = t ? B : A, a = d(), b = d(); let bv = 1e9, bs = null, r = 0;
      for (const p of E.plays(s, E.diceOf(a, b), long, E.headAllowance(s, a, b, long))) {
        if (r = E.over(p.s)) break;
        const u = E.swap(p.s), v = net ? net.equity(u) : Math.random(); if (v < bv) { bv = v; bs = u; }
      }
      if (r) { sum += t ? -r : r; break; }
      s = bs; t ^= 1;
    }
  }
  return sum / games;
}
module.exports = { duel };
