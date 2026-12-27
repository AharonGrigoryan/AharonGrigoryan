// node snack-orbit/test.js            everything, its parts at the same time
// node snack-orbit/test.js rules      one part: rules, reach 0..3, skill <ms>
const assert = require('assert');
const { spawn } = require('child_process');
const C = require('./core.js');

// Spans of ticks at which a jump lands on the next snack, over the time left on this one
function windows(run) {
  const spans = [], next = run.planets[run.at + 1], p = run.planets[run.at];
  const ghost = { ...run, events: [], planets: { [run.at]: { ...p, bites: p.bites.slice() } }, tally: { [p.food]: { pts: 0 } } };
  for (let tick = 0; ; tick++) {
    let hit = null, { x, y, t } = ghost;
    const rx = C.planetX(next, t) - x, ry = next.y - y, reach = next.cap + 2 * next.amp;
    const aimed = Math.abs(rx * ghost.vy - ry * ghost.vx) < reach && rx * ghost.vx + ry * ghost.vy > 0;
    for (let air = 0; aimed && air < .6 && !hit; air += C.STEP) {
      x += ghost.vx * p.v * C.STEP; y += ghost.vy * p.v * C.STEP; t += C.STEP;
      hit = C.touch(run, x, y, t);
    }
    if (hit === next) {
      const last = spans.at(-1);
      if (last && last[1] === tick - 1) last[1] = tick; else spans.push([tick, tick]);
    }
    C.step(ghost);
    if (ghost.state !== 'orbit') return spans;
  }
}
const width = s => s[1] - s[0] + 1;

function play(seed, sigmaMs, cap) {
  const run = C.newRun(seed);
  const noise = { s: seed ^ 0x5bd1e995 };
  const gauss = () => Math.sqrt(-2 * Math.log(1 - C.rand(noise))) * Math.cos(C.TAU * C.rand(noise));
  const best = [];                                  // per hop: widest window in ms, and what makes it hard
  while (run.state !== 'over' && run.hops < cap) {
    const spans = windows(run);
    if (!spans.length) return { run, stuck: true };
    const widest = Math.max(...spans.map(width));
    const n = run.planets[run.at + 1];
    best.push([Math.round(widest * C.STEP * 1000), run.at, run.chilies.some(c => c.i === n.i) ? 'chili' : n.amp || run.planets[run.at].amp ? 'moving' : 'still']);
    const reaction = 30;                            // a person needs a moment after landing
    const [a, b] = spans.find(s => s[0] > reaction && width(s) > widest * .6) || spans.at(-1);
    const at = Math.max(0, Math.round((a + b) / 2 + (sigmaMs ? gauss() * sigmaMs / 1000 / C.STEP : 0)));
    for (let i = 0; i < at && run.state === 'orbit'; i++) C.step(run);
    C.jump(run);
    while (run.state === 'fly') C.step(run);
  }
  return { run, best };
}

const parts = {
  rules() {
    assert.deepStrictEqual(C.newRun(7).planets, C.newRun(7).planets);       // same seed, same course

    const mid = play(11, 0, 9).run, back = C.newRun(11, JSON.parse(JSON.stringify(C.save(mid))));
    assert.strictEqual(back.score, mid.score);                              // a saved run comes back
    assert.strictEqual(back.planets[back.at].food, mid.planets[mid.at].food);

    const lazy = C.newRun(3);                                               // staying too long: the snack is gone
    while (lazy.state === 'orbit') C.step(lazy);
    assert(lazy.planets[0].gone && lazy.score === C.TOTAL);

    const sum = Object.values(mid.tally).reduce((n, f) => n + f.pts, 0);    // the receipt adds up
    assert.strictEqual(sum, mid.score);
    console.log('rules: ok');
  },
  // every snack can be reached with exact timing
  reach(part) {
    const all = [];
    for (let seed = 1 + +part; seed <= 40; seed += 4) {
      const { run, stuck, best } = play(seed * 977, 0, 80);
      assert(!stuck && run.hops === 80, `seed ${seed}: stopped at ${run.hops} (${run.why || 'no way on'})`);
      all.push(...best);
    }
    all.sort((a, b) => a[0] - b[0]);
    console.log(`reach ${part}: 10 courses of 80 snacks, best window median ${all[all.length >> 1][0]} ms, narrowest: ${all.slice(0, 5).map(w => w.join(' ')).join(', ')}`);
  },
  // how far players of different timing skill get
  skill(ms) {
    const runs = Array.from({ length: 80 }, (_, i) => play(i * 31 + 5, +ms, 120).run);
    const mid = key => runs.map(r => r[key]).sort((x, y) => x - y)[runs.length >> 1];
    console.log(`skill ±${ms} ms: median ${mid('hops')} snacks, ${mid('score')} points, ${Math.round(mid('t'))} s`);
  },
};

const [name, arg] = process.argv.slice(2);
if (name) parts[name](arg);
else for (const job of [['rules'], ['reach', 0], ['reach', 1], ['reach', 2], ['reach', 3], ['skill', 90], ['skill', 60], ['skill', 40], ['skill', 25]]) {
  spawn(process.execPath, [__filename, ...job], { stdio: 'inherit' }).on('exit', code => { if (code) process.exitCode = 1; });
}
