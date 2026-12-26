// Rule checks: node test.js
const E = require('../engine.js'), assert = require('assert');
const P = (a, b) => { const s = new Int8Array(52); for (const [p, n] of Object.entries(a)) s[p] = n; for (const [p, n] of Object.entries(b)) s[26 + +p] = n; return s; };
const pl = (s, a, b, long) => E.plays(s, E.diceOf(a, b), long, E.headAllowance(s, a, b, long));
const has = (list, m) => list.some(p => JSON.stringify(p.m.slice().sort()) === JSON.stringify(m.slice().sort()));

// Known counts of distinct positions after each opening roll in backgammon (perft 1 over 21 rolls)
{ const s = E.start('short'); let n = 0; for (const [a, b] of E.ROLLS) n += pl(s, a, b, false).length; console.log('opening plays, 21 rolls:', n); }
assert.equal(E.pips(E.start('short')), 167); assert.equal(E.pips(E.start('long')), 360);
// Independent brute force: every order, no pruning, compared with plays()
function brute(s, dice, long, head) {
  let best = 0, res = new Map(); const ok = t => !long || E.primeOk(t);
  const go = (t, d, k, h, first) => {
    if (ok(t)) { if (k > best) { best = k; res = new Map(); } if (k === best) { const q = [...t].join(); if (!res.has(q)) res.set(q, new Set()); res.get(q).add(first); } }
    d.forEach((x, i) => { if (d.indexOf(x) !== i) return; for (let f = 1; f < 26; f++) { const u = t[f] && E.step(t, f, x, long, h); if (u) go(u, d.filter((_, j) => j !== i), k + 1, f === 24 ? h - 1 : h, first || x); } });
  };
  go(s, dice, 0, head, 0);
  if (best === 1 && dice.length === 2 && dice[0] !== dice[1]) { const hi = Math.max(...dice), f = [...res].filter(([, v]) => v.has(hi)); if (f.length) return new Set(f.map(x => x[0])); }
  return new Set(res.keys());
}
const rnd = n => Math.random() * n | 0; let checked = 0;
for (const v of ['short', 'long']) for (let g = 0; g < 60; g++) {
  const long = v === 'long'; let s = E.start(v);
  for (let i = 0; i < 300; i++) {
    const a = 1 + rnd(6), b = 1 + rnd(6), list = pl(s, a, b, long);
    if (a !== b || i % 7 === 0) {
      const x = brute(s, E.diceOf(a, b), long, E.headAllowance(s, a, b, long)), y = new Set(list.map(p => [...p.s].join()));
      assert.deepEqual([...x].sort(), [...y].sort(), v + ' ' + a + b + ' ' + [...s]); checked++;
      // legalSteps must allow exactly the plays that plays() finds
      const reach = new Set(), hd = E.headAllowance(s, a, b, long);
      const walk = (t, d, h) => { const L = d.length ? E.legalSteps(t, d, long, h) : []; if (!L.length) return reach.add([...t].join()); for (const q of L) { const r = d.slice(); r.splice(r.indexOf(q.die), 1); walk(q.s, r, q.from === 24 ? h - 1 : h); } };
      if (a !== b) { walk(s, [a, b], hd); assert.deepEqual([...reach].sort(), [...y].sort(), 'steps ' + v + a + b); }
    }
    const t = list[rnd(list.length)].s;
    for (const o of [0, 26]) assert.equal(t.slice(o, o + 26).reduce((p, c) => p + c, 0), 15);
    if (long) for (let p = 1; p < 25; p++) assert(!(t[p] && t[26 + E.mirror('long', p)]), 'two sides on one point');
    if (E.over(t)) break; s = E.swap(t);
  }
}
console.log('positions compared with brute force:', checked);
// Long: one checker from the head, two on the first 6-6, 4-4, 3-3
const L = E.start('long');
assert.equal(pl(L, 6, 5, true).every(p => p.s[24] === 14), true);
assert.deepEqual(pl(L, 6, 6, true).map(p => [p.s[24], p.s[18]]), [[13, 2]]);
assert.deepEqual(pl(L, 4, 4, true).map(p => [p.s[24], p.s[16]]), [[13, 2]]);
assert.equal(pl(L, 5, 5, true).every(p => p.s[24] === 14 && p.s[4] === 1), true);
// Long: a six-block with nobody past it is not allowed; with one checker past it, it is
const block = o => P({ 23: 2, 22: 2, 21: 2, 20: 2, 19: 2, 24: 5 }, o);
assert.equal(E.primeOk(block({ 24: 15 })), false);
assert.equal(E.primeOk(block({ 24: 14, 3: 1 })), true);
// Short: the bar comes first; bearing off with a larger die only from the highest point
assert.equal(pl(P({ 25: 1, 6: 14 }, { 6: 2, 5: 2, 13: 11 }), 6, 5, false)[0].m.length, 0);
assert(has(pl(P({ 3: 2, 0: 13 }, { 1: 15 }), 6, 5, false), [[3, 6], [3, 5]]));
assert(!pl(P({ 6: 1, 3: 2, 0: 12 }, { 1: 15 }), 5, 4, false).some(p => p.m[0][0] === 3 && p.m[0][1] === 5));
console.log('all rule checks passed');
