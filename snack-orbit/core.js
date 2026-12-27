// Snack Orbit rules. No drawing and no DOM here, so test.js can play it in Node.
const Core = (() => {
  const TAU = Math.PI * 2;
  const STEP = 1 / 120;          // fixed step: the same run on every screen
  const BITES = 12;              // bites in one lap
  const TOTAL = BITES * 2;       // a snack is gone after two laps
  const CLEAN = 18;              // leaving this late earns the clean plate bonus
  const MAX_MULT = 5;
  const FOODS = ['donut', 'melon', 'orange', 'cookie', 'kiwi', 'pizza', 'maki', 'egg'];

  const lerp = (a, b, k) => a + (b - a) * k;

  // mulberry32, with its state kept on the run so a run can be copied
  function rand(run) {
    run.s = (run.s + 0x6D2B79F5) | 0;
    let t = Math.imul(run.s ^ (run.s >>> 15), 1 | run.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function hash(text) {
    let h = 2166136261;
    for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h | 0;
  }

  const planetX = (p, t) => p.x + (p.amp ? p.amp * Math.sin(p.w * t + p.ph) : 0);
  const chiliX = (c, t) => c.x + c.amp * Math.sin(c.w * t + c.ph);

  function addPlanet(run) {
    const i = run.planets.length, prev = run.planets[i - 1], r = () => rand(run);
    const k = Math.min(1, i / 40);
    const R = lerp(46, 33, k) * (.92 + .16 * r());
    const orbit = R + lerp(25, 21, k);
    const p = {
      i, R, orbit, cap: orbit + lerp(18, 11, k),
      om: TAU / lerp(2.3, 1.6, k), v: lerp(560, 680, k),
      x: 0, y: 0, amp: 0, w: 0, ph: 0, grace: i ? 0 : TAU * 2, bites: [], gone: false,
    };
    do p.food = FOODS[Math.floor(r() * FOODS.length)]; while (prev && p.food === prev.food);
    if (prev) {
      const d = lerp(205, 250, k) * (.95 + .12 * r());
      const want = (r() * 2 - 1) * 112, limit = d * .58;
      p.x = prev.x + Math.max(-limit, Math.min(limit, want - prev.x));
      p.y = prev.y - Math.sqrt(d * d - (p.x - prev.x) ** 2);
      const mx = (p.x + prev.x) / 2, my = (p.y + prev.y) / 2;
      const hot = i >= 12 && r() < lerp(.25, .45, k);
      const moves = !hot && i >= 6 && r() < lerp(.3, .6, k);
      if (hot) {
        run.chilies.push({ i, x: mx, y: my, amp: 85 + 25 * r(), w: 1.4 + .8 * r(), ph: r() * TAU });
      } else if (r() < .55) {
        const row = r() < .3 ? 3 : 1, side = (r() < .5 ? -1 : 1) * (8 + 20 * r());
        const ux = (p.x - prev.x) / d, uy = (p.y - prev.y) / d;
        for (let n = 0; n < row; n++) {
          const along = (n - (row - 1) / 2) * 24;
          run.cherries.push({ i, x: mx + ux * along - uy * side, y: my + uy * along + ux * side, got: false });
        }
      }
      if (moves) {
        p.amp = 25 + 35 * r(); p.w = 1 + .7 * r(); p.ph = r() * TAU;
        p.x = Math.max(-150 + p.amp, Math.min(150 - p.amp, p.x));
      }
    }
    run.planets.push(p);
  }

  function place(run) {
    const p = run.planets[run.at];
    run.x = planetX(p, run.t) + Math.cos(run.a) * run.rad;
    run.y = p.y + Math.sin(run.a) * run.rad;
    run.vx = -Math.sin(run.a) * run.dir;
    run.vy = Math.cos(run.a) * run.dir;
  }

  // saved: what save() returned, to go on with a run after a reload
  function newRun(seed, saved) {
    const run = {
      seed, s: seed | 0, t: 0, planets: [], cherries: [], chilies: [], events: [],
      state: 'orbit', at: 0, a: Math.PI / 2, dir: 1, rad: 0, turned: 0, air: 0,
      x: 0, y: 0, vx: 0, vy: 0, score: 0, mult: 1, hops: 0, best: 1, cherry: 0, tally: {}, order: [],
    };
    if (saved) for (const key of ['score', 'mult', 'hops', 'best', 'cherry', 'tally', 'order', 'at']) run[key] = saved[key];
    while (run.planets.length < run.at + 7) addPlanet(run);
    const p = run.planets[run.at];
    if (saved) p.grace = TAU * 2; else visit(run, p);
    run.rad = p.orbit;
    place(run);
    return run;
  }
  const save = ({ seed, score, mult, hops, best, cherry, tally, order, at }) =>
    ({ seed, score, mult, hops, best, cherry, tally, order, at });

  function visit(run, p) {
    (run.tally[p.food] ||= { n: 0, pts: 0 }).n++;
    run.order.push(p.food);
  }
  function earn(run, p, pts) {
    run.score += pts * run.mult;
    run.tally[p.food].pts += pts * run.mult;
    return pts * run.mult;
  }

  function launch(run) {
    run.state = 'fly'; run.air = 0;
    run.speed = run.planets[run.at].v;
  }
  function jump(run) {
    if (run.state !== 'orbit') return false;
    const p = run.planets[run.at];
    if (p.bites.length >= CLEAN) run.events.push({ k: 'clean', pts: earn(run, p, 15) });
    launch(run);
    run.events.push({ k: 'jump' });
    return true;
  }

  function land(run, p) {
    const px = planetX(p, run.t), rx = run.x - px, ry = run.y - p.y;
    const turn = rx * run.vy - ry * run.vx;          // signed miss distance from the centre
    const perfect = Math.abs(turn) < p.orbit * .33;
    const skipped = p.i - run.at - 1;
    run.mult = perfect || skipped ? Math.min(MAX_MULT, run.mult + 1) : 1;
    run.best = Math.max(run.best, run.mult);
    run.at = p.i; run.hops++;
    run.dir = turn >= 0 ? 1 : -1;
    run.a = Math.atan2(ry, rx); run.rad = Math.hypot(rx, ry);
    run.turned = 0; run.state = 'orbit';
    visit(run, p);
    const pts = earn(run, p, 5 + 10 * skipped);
    run.cherries = run.cherries.filter(c => c.i >= run.at);   // forget what is behind
    run.chilies = run.chilies.filter(c => c.i >= run.at);
    while (run.planets.length < run.at + 7) addPlanet(run);
    run.events.push({ k: 'land', perfect, skipped, pts });
  }

  function end(run, why) {
    run.state = 'over'; run.why = why;
    run.events.push({ k: 'over', why });
  }

  // What a comet flying at x, y at time t touches: a chili, a planet, or nothing
  function touch(run, x, y, t) {
    for (const c of run.chilies) if (c.i > run.at && Math.hypot(chiliX(c, t) - x, c.y - y) < 18) return c;
    for (let i = run.at + 1; i < run.at + 5; i++) {
      const p = run.planets[i];
      if (Math.hypot(planetX(p, t) - x, p.y - y) < p.cap) return p;
    }
    return null;
  }

  function step(run) {
    run.t += STEP;
    if (run.state === 'orbit') {
      const p = run.planets[run.at];
      run.a += run.dir * p.om * STEP;
      run.turned += p.om * STEP;
      run.rad += (p.orbit - run.rad) * STEP * 9;
      place(run);
      const n = Math.min(TOTAL, Math.floor((run.turned - p.grace) / (TAU / BITES)));
      while (p.bites.length < n) {
        p.bites.push(run.a);
        run.events.push({ k: 'bite', n: p.bites.length, pts: earn(run, p, 1) });
      }
      if (n >= TOTAL) { p.gone = true; run.events.push({ k: 'gone' }); launch(run); }
    } else if (run.state === 'fly') {
      run.air += STEP;
      run.x += run.vx * run.speed * STEP;
      run.y += run.vy * run.speed * STEP;
      for (const c of run.cherries) {
        if (!c.got && c.i > run.at && Math.hypot(c.x - run.x, c.y - run.y) < 26) {
          c.got = true; run.cherry++; run.events.push({ k: 'cherry', x: c.x, y: c.y });
        }
      }
      const hit = touch(run, run.x, run.y, run.t);
      if (hit) return hit.food ? land(run, hit) : end(run, 'chili');
      if (run.air > 1.5 || Math.abs(run.x) > 330 || run.y > run.planets[run.at].y + 330) end(run, 'lost');
    }
  }

  return { TAU, STEP, BITES, TOTAL, CLEAN, FOODS, lerp, rand, hash, planetX, chiliX, newRun, save, touch, jump, step };
})();
if (typeof module !== 'undefined') module.exports = Core;
