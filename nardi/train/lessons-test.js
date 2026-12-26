// Every lesson must be a legal position with a solution that is not automatic: node lessons-test.js
const E = require('../engine.js'), C = require('../coach.js'), assert = require('assert');
for (const v of ['short', 'long']) for (const l of C.lessons[v]) {
  const long = v === 'long', s = l.p;
  for (const o of [0, 26]) assert.equal(s.slice(o, o + 26).reduce((a, b) => a + b, 0), 15, l.t + ' checkers');
  for (let p = 1; p < 25; p++) assert(!(s[p] && s[26 + E.mirror(v, p)]), l.t + ' two sides on ' + p);
  const L = E.plays(s, l.d, long, E.headAllowance(s, l.d[0], l.d[1], long)), good = L.filter(p => l.ok(p.s, s));
  console.log(v, '|', l.t, '|', good.length, 'of', L.length, '|', good.slice(0, 2).map(p => C.moveText(p.m, long, 'you')).join(' ; '));
  assert(good.length);
}
