// Nardi rules, position network and search. Plain script: used by index.html and by train/train.js.
//
// A position is an Int8Array(52). s[0..25] is the side to move, s[26..51] the other side.
// Each side counts in its own direction: 24 is farthest from home, 1..6 is home, 0 is borne off, 25 is the bar.
const Nardi = (() => {
  const N = 52, IN = 200;

  function start(variant) {
    const s = new Int8Array(N);
    for (const o of [0, 26]) {
      if (variant === 'long') s[o + 24] = 15;
      else { s[o + 24] = 2; s[o + 13] = 5; s[o + 8] = 3; s[o + 6] = 5; }
    }
    return s;
  }
  function swap(s) {
    const t = new Int8Array(N);
    t.set(s.subarray(26), 0); t.set(s.subarray(0, 26), 26);
    return t;
  }
  // The same physical point as the other side counts it.
  const mirror = (variant, p) => variant === 'long' ? ((p + 11) % 24) + 1 : 25 - p;
  const pips = (s, o = 0) => { let n = 0; for (let i = 1; i < 26; i++) n += i * s[o + i]; return n; };

  // One checker, one die. Returns the new position or null. head = checkers that may still leave the head this turn (long).
  function step(s, from, die, long, head) {
    if (s[from] <= 0 || from < 1) return null;
    if (!long && s[25] > 0 && from !== 25) return null;
    if (long && from === 24 && head <= 0) return null;
    const to = from - die;
    let hit = 0;
    if (to >= 1) {
      if (long) { if (s[26 + ((to + 11) % 24) + 1] > 0) return null; }
      else { const c = s[51 - to]; if (c > 1) return null; hit = c; }
    } else {
      for (let i = 7; i < 26; i++) if (s[i]) return null;
      if (to < 0) for (let i = from + 1; i < 7; i++) if (s[i]) return null;
    }
    const t = s.slice();
    t[from]--; t[to < 0 ? 0 : to]++;
    if (hit) { t[51 - to] = 0; t[51]++; }
    return t;
  }

  // Long nardi: six blocked points in a row are allowed only if an opposing checker is already past them.
  function primeOk(s) {
    let past = s[26], run = 0;
    for (let q = 1; q < 25; q++) {
      if (s[((q + 11) % 24) + 1] > 0) { if (++run === 6 && past === 0) return false; }
      else { run = 0; }
      if (run === 0) past += s[26 + q];
    }
    return true;
  }
  const headAllowance = (s, d1, d2, long) =>
    !long ? 99 : (s[24] === 15 && d1 === d2 && (d1 === 6 || d1 === 4 || d1 === 3) ? 2 : 1);

  const Z = new Float64Array(N);
  { let x = 123456789; const r = () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x >>> 9; };
    for (let i = 0; i < N; i++) Z[i] = r() * 8388608 + r(); }
  const key = s => { let h = 0; for (let i = 0; i < N; i++) if (s[i]) h += s[i] * Z[i]; return h; };

  // All plays for the remaining dice: [{s, m:[[from,die],...]}], only those that use as many dice as possible.
  // Empty array: the position itself is not a legal place to stop and cannot be completed.
  function plays(s, dice, long, head) {
    let best = 0, out = [], seen = new Set();
    if (!long || primeOk(s)) { out.push({ s, m: [] }); seen.add(key(s)); }
    const add = (t, m) => {
      if (m.length < best) return;
      if (long && !primeOk(t)) return;
      const k = key(t);
      if (m.length > best) { best = m.length; out = []; seen = new Set(); }
      else if (seen.has(k)) return;
      seen.add(k); out.push({ s: t, m });
    };
    const same = dice.length > 1 && dice.every(d => d === dice[0]) || dice.length === 1;
    if (same) {
      const d = dice[0], n = dice.length;
      const go = (t, left, top, m, h) => {
        if (!left) return;
        for (let f = top; f > 0; f--) {
          if (!t[f]) continue;
          const u = step(t, f, d, long, h);
          if (!u) continue;
          const mm = m.concat([[f, d]]);
          add(u, mm); go(u, left - 1, f, mm, f === 24 ? h - 1 : h);
        }
      };
      go(s, n, 25, [], head);
      return out;
    }
    if (dice.length === 2) for (const [a, b] of [[dice[0], dice[1]], [dice[1], dice[0]]]) {
      for (let f = 25; f > 0; f--) {
        if (!s[f]) continue;
        const u = step(s, f, a, long, head);
        if (!u) continue;
        add(u, [[f, a]]);
        const h = f === 24 ? head - 1 : head;
        for (let g = 25; g > 0; g--) {
          if (!u[g]) continue;
          const w = step(u, g, b, long, h);
          if (w) add(w, [[f, a], [g, b]]);
        }
      }
    }
    if (best === 1) { // only one die can be used: it must be the larger one if that is possible
      const hi = Math.max(...dice), big = out.filter(p => p.m[0][1] === hi);
      if (big.length) out = big;
    }
    return out;
  }
  const diceOf = (a, b) => a === b ? [a, a, a, a] : [a, b];

  // Single steps the player may take now without losing the right number of dice.
  function legalSteps(s, dice, long, head) {
    const all = plays(s, dice, long, head);
    const need = all.length ? all[0].m.length : 0;
    if (!need) return [];
    const res = [];
    for (const d of new Set(dice)) for (let f = 25; f > 0; f--) {
      if (!s[f]) continue;
      const t = step(s, f, d, long, head);
      if (!t) continue;
      const rest = dice.slice(); rest.splice(rest.indexOf(d), 1);
      const after = rest.length ? plays(t, rest, long, f === 24 ? head - 1 : head) : (!long || primeOk(t) ? [{ m: [] }] : []);
      if (!after.length || after[0].m.length + 1 !== need) continue;
      if (need === 1 && dice.length === 2 && dice[0] !== dice[1] && !all.some(p => p.m[0][1] === d)) continue;
      res.push({ from: f, die: d, to: Math.max(0, f - d), s: t });
    }
    return res;
  }

  const over = s => s[0] === 15 ? (s[26] === 0 ? 2 : 1) : 0; // the side that just moved

  // ---- network: 200 inputs, H hidden (softsign), 3 outputs: win, win a mars, lose a mars, for the side about to roll
  class Net {
    constructor(H, w) { this.H = H; this.w = w; this.h = new Float32Array(H); this.idx = new Int32Array(IN); this.val = new Float32Array(IN); this.n = 0; this.o = new Float64Array(3); }
    static size(H) { return IN * H + H + H * 3 + 3; }
    encode(s) {
      const { idx, val } = this; let n = 0, pa = 0, pb = 0, backA = 0, backB = 0;
      const put = (i, v) => { idx[n] = i; val[n++] = v; };
      for (let side = 0; side < 2; side++) {
        const o = side * 26, b = side * 98;
        for (let p = 1; p < 25; p++) {
          const c = s[o + p]; if (!c) continue;
          const k = b + (p - 1) * 4;
          put(k, 1); if (c > 1) { put(k + 1, 1); if (c > 2) { put(k + 2, 1); if (c > 3) put(k + 3, (c - 3) / 2); } }
          if (side) { pb += p * c; backB = p; } else { pa += p * c; backA = p; }
        }
        if (s[o + 25]) { put(b + 96, s[o + 25] / 2); if (side) { pb += 25 * s[51]; backB = 25; } else { pa += 25 * s[25]; backA = 25; } }
        if (s[o]) put(b + 97, s[o] / 5);
      }
      put(196, pa / 100); put(197, pb / 100); put(198, (pb - pa) / 50);
      put(199, backA + backB > 24 ? 1 : 0);
      this.n = n;
    }
    run(s) {
      this.encode(s);
      const { H, w, h, idx, val, n, o } = this, B = IN * H;
      for (let j = 0; j < H; j++) h[j] = w[B + j];
      for (let k = 0; k < n; k++) { const v = val[k], r = idx[k] * H; for (let j = 0; j < H; j++) h[j] += v * w[r + j]; }
      for (let j = 0; j < H; j++) { const x = h[j]; h[j] = x / (1 + (x < 0 ? -x : x)); }
      for (let q = 0; q < 3; q++) { let a = w[B + H + H * 3 + q]; const r = B + H + q * H; for (let j = 0; j < H; j++) a += h[j] * w[r + j]; o[q] = 1 / (1 + Math.exp(-a)); }
      if (s[0] > 0) o[2] = 0;
      if (s[26] > 0) o[1] = 0;
      return o;
    }
    // Points expected by the side about to roll.
    equity(s) { const o = this.run(s); return 2 * o[0] - 1 + o[1] - o[2]; }
  }

  const ROLLS = []; for (let a = 1; a < 7; a++) for (let b = a; b < 7; b++) ROLLS.push([a, b, a === b ? 1 : 2]);

  // Value of a position for the side that just moved: [win, winMars, loseMars, equity]
  function after0(net, t) {
    const v = over(t); if (v) return [1, v === 2 ? 1 : 0, 0, v];
    const o = net.run(swap(t));
    return [1 - o[0], o[2], o[1], 1 - 2 * o[0] + o[2] - o[1]];
  }
  // The same, looking one opponent roll ahead.
  function after1(net, t, long) {
    if (over(t)) return after0(net, t);
    const u = swap(t), r = [0, 0, 0, 0];
    for (const [a, b, w] of ROLLS) {
      let bv = -9, bo = null;
      for (const p of plays(u, diceOf(a, b), long, headAllowance(u, a, b, long))) { const v = after0(net, p.s); if (v[3] > bv) { bv = v[3]; bo = v; } }
      r[0] += w * (1 - bo[0]); r[1] += w * bo[2]; r[2] += w * bo[1]; r[3] -= w * bo[3];
    }
    return r.map(x => x / 36);
  }
  // Every legal play, best first. The leading ones are searched one roll deeper.
  function rank(net, s, d1, d2, long, deep = 8) {
    const list = plays(s, diceOf(d1, d2), long, headAllowance(s, d1, d2, long)).map(p => ({ ...p, v: after0(net, p.s) }));
    list.sort((a, b) => b.v[3] - a.v[3]);
    if (list.length > 1 || deep > 90) {
      for (const p of list.slice(0, deep)) { p.v = after1(net, p.s, long); p.deep = true; }
      list.sort((a, b) => (b.deep ? 1 : 0) - (a.deep ? 1 : 0) || b.v[3] - a.v[3]);
    }
    return list;
  }

  return { N, IN, start, swap, mirror, pips, step, plays, legalSteps, primeOk, headAllowance, diceOf, key, over, Net, after0, after1, rank, ROLLS };
})();
if (typeof module !== 'undefined') module.exports = Nardi;
