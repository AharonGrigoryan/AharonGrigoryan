{
  const E = Nardi, C = Coach, $ = id => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const nets = {};
  for (const v of ['short', 'long']) {
    const { H, k, d } = NardiWeights[v], b = Uint8Array.from(atob(d), c => c.charCodeAt(0));
    nets[v] = new E.Net(H, Float32Array.from(new Int16Array(b.buffer), x => x / k));
  }
  const DOUBLE = { 6: 'դու շեշ', 5: 'դու բեշ', 4: 'դորթ չար', 3: 'դու սե' };
  const diceName = d => { const a = Math.max(...d), b = Math.min(...d), n = a === b ? DOUBLE[a] : a === 6 && b === 5 ? 'շեշ ու բեշ' : ''; return `${a}-${b}` + (n ? ` (${n})` : ''); };

  // ---------- state. g.s is always seen by the learner: s[0..25] are the learner's checkers, s[26..51] Claude's.
  const newGame = first => ({ s: E.start('short'), turn: first || 'me', phase: 'roll', dice: null, rest: [], steps: [], last: null, before: null });
  const S = {
    variant: 'short', tab: 'game', level: 1, teach: true, lesson: null, done: {},
    score: { short: [0, 0], long: [0, 0] }, games: {}, log: [],
  };
  let G, sel = null, hintStep = 0, arrows = null, ranked = null, token = 0, busy = false, shown = null, sample = null, asking = false;
  let lifted = null, fake = null; // what the board shows while a checker flies or the dice tumble; G itself is always a real position
  const long = () => S.variant === 'long', net = () => nets[S.variant];
  const fresh = first => { const g = newGame(first); g.s = E.start(S.variant); return g; };

  // ---------- geometry
  const W = 990, H = 756, F = 40, PW = 68, BAR = 50, L = 26, R = L + 12 * PW + BAR, TRAY = R + 14, PH = 296, CR = 31;
  const X = p => p < 13 ? R - (p - .5) * PW - (p > 6 ? BAR : 0) : L + (p - 12.5) * PW + (p > 18 ? BAR : 0);
  const top = p => p > 12, MID = H / 2, BX = L + 6 * PW + BAR / 2;
  const slot = (p, i, n) => { const gap = n > 1 ? Math.min(61, (PH - 2 * CR - 6) / (n - 1)) : 0; return [X(p), top(p) ? F + CR + 3 + i * gap : H - F - CR - 3 - i * gap]; };
  const mir = q => E.mirror(S.variant, q);
  const place = (who, p, i, n) => p === 25 ? [BX, who === 'me' ? MID + 70 + i * 40 : MID - 70 - i * 40]
    : p === 0 ? [TRAY + 32, who === 'me' ? H - F - 14 - i * 19 : F + 14 + i * 19] : slot(who === 'me' ? p : mir(p), i, n);

  $('blades').innerHTML = [...Array(8)].map((_, k) => `<path transform="rotate(${k * 45})" d="M0 0C-9 -16 -4 -40 20 -44C34 -45 40 -36 38 -28C30 -36 14 -30 0 0Z"/>`).join('');
  {
    let h = `<rect width="${W}" height="${H}" rx="20" fill="url(#gW)"/><rect x="5" y="5" width="${W - 10}" height="${H - 10}" rx="16" fill="none" stroke="#c98a4b" stroke-width="2"/>`;
    for (const x of [L, L + 6 * PW + BAR]) {
      h += `<rect x="${x}" y="${F}" width="${6 * PW}" height="${H - 2 * F}" fill="url(#gF)"/>`;
      for (let i = 0; i < 17; i++) { const y = F + 18 + i * 39, a = 8 + (i * 37 % 11); h += `<path d="M${x} ${y}c${PW * 2} ${-a} ${PW * 4} ${a} ${PW * 6} ${i % 3 * 3 - 3}" fill="none" stroke="#5a2a12" stroke-opacity=".22" stroke-width="${1 + i % 3}"/>`; }
    }
    for (let p = 1; p < 25; p++) {
      const x = X(p), y0 = top(p) ? F : H - F, y1 = top(p) ? F + PH : H - F - PH, dark = p % 2, w = PW / 2 - 2, m = top(p) ? 1 : -1;
      h += `<path d="M${x - w} ${y0}L${x} ${y1}L${x + w} ${y0}Z" fill="${dark ? '#4a1c12' : '#f2d2a2'}"/><path d="M${x - w + 11} ${y0}L${x} ${y1 - m * 52}L${x + w - 11} ${y0}" fill="none" stroke="${dark ? '#a35a35' : '#b8743f'}" stroke-width="2"/>`;
    }
    h += `<rect x="${L}" y="${F}" width="${6 * PW}" height="${H - 2 * F}" fill="none" stroke="#2a0f07" stroke-width="4"/><rect x="${L + 6 * PW + BAR}" y="${F}" width="${6 * PW}" height="${H - 2 * F}" fill="none" stroke="#2a0f07" stroke-width="4"/>`;
    h += `<rect x="${L + 6 * PW}" y="8" width="${BAR}" height="${H - 16}" fill="#5d2c18"/><path d="M${BX} 8V${H - 8}" stroke="#2a0f07" stroke-width="3"/>`;
    for (const y of [F + 14, H - F - 14 - 15 * 19]) h += `<rect x="${TRAY}" y="${y - 14}" width="64" height="${15 * 19 + 9}" rx="6" fill="#2a0f07"/>`;
    h += `<use href="#sun" x="${TRAY + 4}" y="${MID - 28}" width="56" height="56" style="color:#e9b777"/>`;
    for (let y = F + 12; y < H - F; y += 24) h += `<path d="M13 ${y - 8}l6 8l-6 8l-6 -8z" fill="#c98a4b"/>`;
    for (let p = 1; p < 25; p++) h += `<text class="num" x="${X(p)}" y="${top(p) ? 21 : H - 19}" text-anchor="middle" dominant-baseline="central">${p}</text>`;
    $('wood').innerHTML = h;
  }
  const man = (who, x, y, extra = '') => `<g transform="translate(${x} ${y})"${extra}><circle cy="4" r="${CR}" fill="#1a0604" opacity=".45"/><circle r="${CR}" fill="url(#${who === 'me' ? 'gA' : 'gB'})" stroke="${who === 'me' ? '#8b5a30' : '#d39a5c'}" stroke-width="1.5"/><circle r="${CR - 7}" fill="none" stroke="${who === 'me' ? '#b98a57' : '#8d6a55'}" stroke-width="1.6"/><use href="#sun" x="-19" y="-19" width="38" height="38" style="color:${who === 'me' ? '#b0263f' : '#c98f5a'}"/></g>`;
  const slab = (who, x, y) => `<rect x="${x - 28}" y="${y - 8}" width="56" height="16" rx="5" fill="url(#${who === 'me' ? 'gA' : 'gB'})" stroke="${who === 'me' ? '#8b5a30' : '#d39a5c'}"/>`;

  // clickable zones: 1..24, 25 = bar, 0 = tray
  $('zones').innerHTML = [...Array(26)].map((_, p) => {
    const [x, y, w, h] = p === 0 ? [TRAY - 6, MID + 30, 76, MID - 34] : p === 25 ? [L + 6 * PW, MID + 34, BAR, MID - 40] : [X(p) - PW / 2, top(p) ? 6 : MID, PW, MID - 6];
    return `<rect class="hit" data-p="${p}" x="${x}" y="${y}" width="${w}" height="${h}" rx="6" role="button" tabindex="-1"/>`;
  }).join('');
  const zones = [...$('zones').children];

  // ---------- drawing
  const head = g => { const s = g.before ? Int8Array.from(g.before) : g.s; return E.headAllowance(s, g.dice[0], g.dice[1], long()) - (long() ? g.steps.filter(x => x.from === 24).length : 0); };
  const canMove = () => G.turn === 'me' && G.phase === 'move' && !busy;
  const steps = () => canMove() && G.rest.length ? E.legalSteps(G.s, G.rest, long(), head(G)) : [];

  // Where one checker can go from f, using one or more dice: Map(to -> list of steps)
  function targets(f) {
    const out = new Map();
    const walk = (s, rest, hd, at, path) => {
      for (const q of rest.length ? E.legalSteps(s, rest, long(), hd) : []) {
        if (q.from !== at) continue;
        const p = path.concat({ from: q.from, die: q.die, to: q.to });
        const old = out.get(q.to);
        if (old && old.length <= p.length) continue;
        out.set(q.to, p);
        const r = rest.slice(); r.splice(r.indexOf(q.die), 1);
        if (q.to > 0) walk(q.s, r, q.from === 24 ? hd - 1 : hd, q.to, p);
      }
    };
    walk(G.s, G.rest, head(G), f, []);
    return out;
  }

  function draw() {
    const s = lifted || G.s; let men = '';
    for (const who of ['me', 'ai']) {
      const o = who === 'me' ? 0 : 26;
      for (let p = 25; p >= 0; p--) {
        const n = s[o + p];
        for (let i = 0; i < n; i++) { const [x, y] = place(who, p, i, n); men += p ? man(who, x, y) : slab(who, x, y); }
        if (p && n > 5) { const [x, y] = place(who, p, n - 1, n); men += `<circle cx="${x}" cy="${y}" r="21" fill="${who === 'me' ? '#fff6e6' : '#1a0d11'}"/><text x="${x}" y="${y + 1}" text-anchor="middle" dominant-baseline="central" font-size="30" fill="${who === 'me' ? '#7c1428' : '#ffdca8'}">${n}</text>`; }
      }
    }
    $('men').innerHTML = men;

    // marks: movable checkers, the chosen one and its targets
    const L1 = steps(), src = new Set(L1.map(q => q.from));
    if (sel !== null && !src.has(sel)) sel = null;
    const tg = sel !== null ? targets(sel) : new Map(); let m = '', a = '';
    const under = p => p === 25 ? '' : `<path d="M${X(p) - 32} ${top(p) ? F : H - F}L${X(p)} ${top(p) ? F + PH : H - F - PH}L${X(p) + 32} ${top(p) ? F : H - F}Z" fill="#ffb957" opacity=".55"/>`;
    for (const f of src) if (sel === null) { const [x, y] = place('me', f, s[f] - 1, s[f]); a += `<circle cx="${x}" cy="${y}" r="${CR + 2}" fill="none" stroke="#ffb957" stroke-width="5"/>`; }
    if (sel !== null) {
      const [x, y] = place('me', sel, s[sel] - 1, s[sel]); a += `<circle cx="${x}" cy="${y}" r="${CR + 3}" fill="none" stroke="#fff" stroke-width="7"/>`;
      for (const t of tg.keys()) {
        if (t === 0) a += `<rect x="${TRAY - 3}" y="${H - F - 15 * 19 - 32}" width="70" height="${15 * 19 + 16}" rx="9" fill="none" stroke="#ffb957" stroke-width="6"/>`;
        else { m += under(t); const n = s[t], c = Math.min(n, 5); const [x2, y2] = n > 4 ? place('me', t, n - 1, n) : slot(t, c, c + 1); a += `<circle cx="${x2}" cy="${y2}" r="15" fill="#ffb957" stroke="#3a0b10" stroke-width="3"/>`; }
      }
    }
    // Claude's last move stays marked until the learner has moved
    if (G.last && G.turn === 'me' && !G.steps.length && !arrows) for (const c of C.chains(G.last)) for (const q of [c[c.length - 1]]) if (q) { const n = s[26 + q]; if (n) { const [x, y] = place('ai', q, n - 1, n); a += `<circle cx="${x}" cy="${y}" r="${CR + 1}" fill="none" stroke="#6fd3d0" stroke-width="4"/>`; } }
    $('marks').innerHTML = m;
    let ar = '';
    if (arrows) for (const c of arrows) {
      const f = c[0], t = c[c.length - 1], [x1, y1] = place('me', f, Math.max(0, s[f] - 1), Math.max(1, s[f])), n = s[t];
      const [x2, y2] = t ? place('me', t, Math.min(n, 4), n + 1) : [TRAY + 32, H - F - 120];
      const cy = top(f) && (t === 0 || !top(t)) ? (y1 + y2) / 2 : (top(f) ? Math.max(y1, y2) + 90 : Math.min(y1, y2) - 90);
      ar += `<path d="M${x1} ${y1}Q${(x1 + x2) / 2} ${cy} ${x2} ${y2}" fill="none" stroke="#3a0b10" stroke-width="15" stroke-linecap="round" opacity=".6"/><path d="M${x1} ${y1}Q${(x1 + x2) / 2} ${cy} ${x2} ${y2}" fill="none" stroke="#ffb957" stroke-width="8" stroke-linecap="round" marker-end="url(#tip)"/>`;
    }
    $('arrows').innerHTML = a + ar;

    // dice
    let d = '';
    if (fake || G.dice) {
      // Always two dice, as on a real board. A double is four moves: four dots beside the dice count the ones left.
      const all = fake || G.dice, rest = (fake || G.rest).slice(), twin = !fake && all[0] === all[1], left = rest.length;
      const cx = L + 3 * PW + (G.turn === 'me' ? 6 * PW + BAR : 0), w = all.length * 66;
      const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
      all.forEach((v, i) => {
        const k = rest.indexOf(v), used = twin ? left <= 2 * i : k < 0; if (!used) rest.splice(k, 1);
        d += `<g transform="translate(${cx - w / 2 + 33 + i * 66} ${MID}) rotate(${[-6, 5, -3, 7][i]})" opacity="${used ? .4 : 1}"><rect x="-27" y="-23" width="54" height="54" rx="11" fill="#1a0604" opacity=".5"/><rect x="-27" y="-27" width="54" height="54" rx="11" fill="${G.turn === 'me' ? '#fff8ea' : '#d9304a'}"/>${P[v].map(([x, y]) => `<circle cx="${x * 14}" cy="${y * 14}" r="5.500" fill="${G.turn === 'me' ? '#7c1428' : '#fff3e4'}"/>`).join('')}</g>`;
      });
    }
    if (fake || G.dice) { const all = fake || G.dice; if (!fake && all[0] === all[1]) { const cx = L + 3 * PW + (G.turn === 'me' ? 6 * PW + BAR : 0) + 88; for (let i = 0; i < 4; i++) d += `<circle cx="${cx + i % 2 * 25}" cy="${MID - 12 + (i >> 1) * 25}" r="9" fill="${i < G.rest.length ? '#ffb957' : '#4a1c12'}" stroke="#3a0b10" stroke-width="2.500"/>`; } }
    $('dice').innerHTML = d;

    zones.forEach(z => {
      const p = +z.dataset.p, on = src.has(p) || tg.has(p), mine = s[p], his = p && p < 25 ? s[26 + mir(p)] : p === 0 ? s[26] : s[51];
      z.classList.toggle('src', on); z.setAttribute('tabindex', on ? 0 : -1); z.setAttribute('aria-disabled', !on);
      z.setAttribute('aria-label', (p === 0 ? 'Հանված քարեր' : p === 25 ? 'Ձող' : `Դաշտ ${p}`) + (mine ? `, քո ${mine} քար` : '') + (his ? `, Claude-ի ${his} քար` : '') + (tg.has(p) ? ', կարող ես տանել այստեղ' : ''));
    });
    ui();
  }

  function ui() {
    const les = S.lesson !== null, me = G.turn === 'me', left = canMove() && steps().length > 0;
    let st = '', mainT = 'Գցել զառը', on = true;
    if (fake) { st = me ? 'Գցում ես…' : 'Գցում եմ…'; mainT = 'Սպասիր'; on = false; }
    else if (G.phase === 'over') { st = G.won > 0 ? (G.won > 1 ? 'Դու հաղթեցիր, մարս' : 'Դու հաղթեցիր') : (G.won < -1 ? 'Ես հաղթեցի, մարս' : 'Ես հաղթեցի'); mainT = 'Խաղալ նորից'; }
    else if (!me) { st = G.dice ? `Ես գցեցի ${diceName(G.dice)}` : 'Իմ հերթն է'; mainT = 'Սպասիր'; on = false; }
    else if (G.phase === 'roll') { st = 'Քո հերթն է'; on = !busy; }
    else if (G.phase === 'review') { st = 'Տես, թե ինչ եմ ասում'; mainT = 'Հաստատել'; on = false; }
    else {
      mainT = 'Հաստատել'; on = !busy && !left;
      const n = G.rest.length;
      st = left ? (sel !== null ? 'Ընտրիր, թե ուր տանես' : `Դու գցեցիր ${diceName(G.dice)}. ${G.dice[0] === G.dice[1] ? `մնաց ${n} քայլ` : 'ընտրիր քար'}`) : G.steps.length ? (n ? 'Ուրիշ քայլ չունես, հաստատիր' : 'Հաստատիր քայլդ') : `${diceName(G.dice)}. քայլ չունես`;
      if (!left && !G.steps.length) mainT = 'Շարունակել';
    }
    $('status').textContent = st; $('main').textContent = mainT; $('main').disabled = !on;
    $('undo').disabled = !(canMove() && G.steps.length); $('hint').disabled = !(canMove() && !G.steps.length && left);
    $('vshort').setAttribute('aria-pressed', !long()); $('vlong').setAttribute('aria-pressed', long());
    const [a, b] = S.score[S.variant]; $('score').textContent = `Դու ${a} : ${b} Claude`;
    $('fresh').hidden = les;
    if (!les) {
      const s = G.s; let w, mars;
      if (G.phase === 'over') { w = G.won > 0 ? 1 : 0; mars = 0; }
      else { const base = G.before && me ? Int8Array.from(G.before) : s, o = net().run(me ? base : E.swap(s)); w = me ? o[0] : 1 - o[0]; mars = me ? o[1] : o[2]; }
      const pc = Math.round(w * 100); $('mt').textContent = `Հաղթելու հավանականությունդ՝ ${pc}%`; $('mb').style.width = pc + '%';
      $('mars').textContent = mars > .03 ? `մարսով՝ ${Math.round(mars * 100)}%` : '';
    }
    for (const t of ['game', 'lessons', 'rules']) { $('tab-' + t).setAttribute('aria-selected', S.tab === t); $('p-' + t).hidden = S.tab !== t; }
    $('say').hidden = S.tab === 'rules';
  }

  // ---------- the coach's words
  function bubble(m) {
    const box = $('say'); box.textContent = '';
    if (m.q) { const q = document.createElement('p'); q.className = 'q'; q.textContent = 'Դու՝ ' + m.q; box.append(q); }
    const p = document.createElement('p'); p.textContent = m.t; box.append(p);
    if (m.acts) { const d = document.createElement('div'); d.className = 'acts'; for (const [t, f, go] of m.acts) { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (go) b.className = 'go'; b.onclick = f; d.append(b); } box.append(d); }
    return p;
  }
  function oldList() {
    const box = $('old'); box.textContent = '';
    for (const m of S.log.slice(0, -1).reverse()) { if (m.q) { const q = document.createElement('p'); q.className = 'q'; q.textContent = 'Դու՝ ' + m.q; box.append(q); } const p = document.createElement('p'); p.textContent = m.t; box.append(p); }
  }
  function say(t, acts, q) {
    t = t.replace(/ {2,}/g, ' ').trim();
    const m = { t, acts, q };
    if (S.lesson === null) { S.log.push({ t, q }); if (S.log.length > 40) S.log.shift(); oldList(); }
    shown = m; return bubble(m);
  }

  // ---------- motion
  async function flyMan(who, from, to, nFrom, nTo) {
    if (calm.matches) return;
    const [x1, y1] = place(who, from, nFrom - 1, nFrom), [x2, y2] = place(who, to, nTo, nTo + 1);
    $('fly').innerHTML = `<g>${man(who, 0, 0)}</g>`; const e = $('fly').firstChild;
    const a = e.animate([{ transform: `translate(${x1}px,${y1}px)` }, { transform: `translate(${(x1 + x2) / 2}px,${(y1 + y2) / 2 + (y1 < MID ? 26 : -26)}px)` }, { transform: `translate(${x2}px,${y2}px)` }], { duration: who === 'me' ? 230 : 460, easing: 'ease-in-out' });
    await Promise.race([a.finished.catch(() => {}), wait(900)]); $('fly').innerHTML = '';
  }
  // Plays one step on the board for either side.
  async function doStep(who, from, die) {
    const v = who === 'me' ? G.s : E.swap(G.s), t = E.step(v, from, die, long(), 99), to = Math.max(0, from - die);
    const nf = v[from], g = G;
    const lift = v.slice(); lift[from]--; lifted = who === 'me' ? lift : E.swap(lift); drawMen();
    await flyMan(who, from, to, nf, v[to]);
    if (g !== G || !lifted) return;
    lifted = null;
    G.s = who === 'me' ? t : E.swap(t);
  }
  const drawMen = () => { const b = busy; busy = true; sel = null; arrows = null; draw(); busy = b; };

  // ---------- the learner's turn
  const rollDie = () => { const b = new Uint8Array(1); do crypto.getRandomValues(b); while (b[0] > 251); return 1 + b[0] % 6; };
  async function tumble(g) {
    if (calm.matches) return;
    const k = token;
    for (let i = 0; i < 6; i++) { const a = 1 + Math.random() * 6 | 0; fake = [a, (a + (Math.random() * 5 | 0)) % 6 + 1]; draw(); await wait(65); if (g !== G || k !== token) return; }
    fake = null;
  }
  async function rollMine() {
    const g = G, k = token, d = [rollDie(), rollDie()]; busy = true; arrows = null; sel = null; G.last = null;
    Object.assign(G, { dice: d, rest: E.diceOf(...d), phase: 'move', before: Array.from(G.s), steps: [] }); save();
    await tumble(g); if (g !== G || k !== token) return;
    begin(d); save();
  }
  function begin(d) {
    G.dice = d; G.rest = E.diceOf(...d); G.phase = 'move'; G.steps = []; G.before = Array.from(G.s);
    busy = false; sel = null; hintStep = 0; arrows = null;
    ranked = E.rank(net(), G.s, d[0], d[1], long()); draw();
    if (S.lesson === null && !ranked[0].m.length) say(`Գցեցիր ${diceName(d)}, բայց խաղալու տեղ չկա։ Այս անգամ քայլդ կորչում է, պատահում է։`);
  }
  async function moveTo(path) {
    busy = true; sel = null; arrows = null; const g = G, k = token;
    for (const q of path) {
      const prev = Array.from(G.s); await doStep('me', q.from, q.die); if (g !== G || k !== token) return;
      G.steps.push({ from: q.from, die: q.die, prev }); G.rest.splice(G.rest.indexOf(q.die), 1);
    }
    busy = false; draw(); save();
  }
  function tap(p) {
    if (!canMove()) return;
    const src = new Set(steps().map(q => q.from));
    if (sel !== null) {
      const t = targets(sel); if (t.has(p)) return moveTo(t.get(p));
      if (p === sel) { sel = null; return draw(); }
    }
    if (src.has(p)) { sel = p; arrows = null; }
    else sel = null;
    draw();
  }
  function undo() { if (!canMove() || !G.steps.length) return; const q = G.steps.pop(); G.s = Int8Array.from(q.prev); G.rest.push(q.die); sel = null; draw(); save(); }
  function takeBack() { if (!G.before) return; G.s = Int8Array.from(G.before); G.steps = []; G.rest = E.diceOf(...G.dice); G.phase = 'move'; sel = null; arrows = null; }

  function hint() {
    if (!canMove() || G.steps.length) return;
    if (S.lesson !== null) { const l = C.lessons[S.variant][S.lesson], b = ranked.find(p => l.ok(p.s, Int8Array.from(G.before))); if (hintStep++) { arrows = C.chains(b.m); sel = null; draw(); say(`Լուծումը՝ ${C.moveText(b.m, long(), 'you')}։ Հիմա դու խաղա այն։`); } else say(l.n); return; }
    const b = ranked[0], m = C.measure(Int8Array.from(G.before), b.s, long());
    if (!hintStep++) return void say(C.nudge(m, long()) + '\nԵթե չգտնես, նորից սեղմիր «Հուշիր», և ցույց կտամ։');
    arrows = C.chains(b.m); sel = null; draw();
    say(`Ես կխաղայի ${C.moveText(b.m, long(), 'you')}։ ${advise(m)}`);
  }
  // The same reasons, told before the move is made.
  function advise(m) {
    if (m.off) return `Այդպես ${m.off} քար ես հանում։`;
    if (long()) return m.prime >= 4 ? `Այդպես ${m.prime} հարևան դաշտ ես փակում։` : m.headDown ? 'Այդպես գլուխդ թեթևանում է և նոր դաշտեր ես զբաղեցնում։' : 'Այդպես ինձ թողնում ես ամենաքիչ ազատ տեղը։';
    if (m.hit) return 'Այդպես խփում ես իմ քարը, և ես ժամանակ եմ կորցնում։' + (m.shots ? ` Ռիսկ կա. 36 գցվածքից ${m.shots}-ով կարող եմ պատասխանել, բայց արժե։` : '');
    if (m.race) return 'Մրցավազքում սա ամենաքիչ քայլն է կորցնում։';
    if (m.made.length) return `Այդպես փակում ես ${C.ord(C.bestPoint(m.made))} դաշտը։` + (m.shots ? '' : ' Մենակ քար էլ չի մնում։');
    return m.shots > 12 ? `Ռիսկ կա՝ 36 գցվածքից ${m.shots}-ով կարող եմ խփել, բայց մյուս քայլերն ավելի վատն են։` : m.shots ? `Ռիսկը մեծ չէ՝ 36 գցվածքից ${m.shots}-ը, իսկ քարերդ լավ տեղ են գրավում հաջորդ քայլի համար։` : 'Այդպես խփելու տեղ ինձ չես թողնում։';
  }

  async function confirm() {
    if (!canMove() || steps().length) return;
    if (S.lesson !== null) return checkLesson();
    const before = Int8Array.from(G.before), k = E.key(G.s), won = E.over(G.s), L0 = long();
    if (!G.steps.length) return passToClaude(500);
    const mine = ranked.find(p => E.key(p.s) === k) || { s: G.s, v: E.after1(net(), G.s, L0), deep: true };
    if (!mine.deep) { mine.v = E.after1(net(), mine.s, L0); mine.deep = true; }
    if (won) return finish(won);
    const best = ranked[0].v[3] >= mine.v[3] ? ranked[0] : mine, loss = best.v[3] - mine.v[3], m = C.measure(before, mine.s, L0);
    const words = C.praise(m, L0, 'you').slice(0, 2).join(' '), rk = C.risk(m, 'you');
    G.story = `${diceName(G.dice)}: ${C.moveText(G.steps.map(q => [q.from, q.die]), L0, 'you')}`;
    if (ranked.length === 1) { say(`Ուրիշ քայլ չկար, այնպես որ սա ճիշտն էր։ ${words}`); return passToClaude(900); }
    if (loss < .025) { say(`${loss < .004 ? 'Լավագույն քայլն էր։' : 'Լավ քայլ էր։'} ${words}${rk && !L0 && m.shots > 10 ? ' ' + rk + ' Բայց այստեղ ռիսկն արդարացված է։' : ''}`); return passToClaude(1300); }
    const bm = C.measure(before, best.s, L0), why = C.contrast(bm, m, L0), alt = C.moveText(best.m, L0, 'you'), pt = i => Math.round((best.v[i] - mine.v[i]) * 100), dw = pt(0);
    const cost = dw >= 3 ? ` Հաղթելու հավանականությունդ մոտ ${dw} տոկոսային կետով իջավ։` : -pt(2) >= 3 ? ` Մարս լինելու վտանգդ մոտ ${-pt(2)} տոկոսային կետով մեծացավ։` : pt(1) >= 3 ? ` Մարս անելու հավանականությունդ մոտ ${pt(1)} տոկոսային կետով իջավ։` : '';
    if (loss < .09 || !S.teach) { say(`${loss < .09 ? 'Նորմալ քայլ է, բայց մի քիչ ավելի լավն էլ կար՝' : 'Ավելի լավ էր'} ${alt}։ ${why}${loss < .09 ? '' : cost}`); return passToClaude(2200); }
    G.phase = 'review';
    const t = `${loss > .25 ? 'Սպասիր, այս քայլը թանկ կնստի քեզ վրա։' : 'Այստեղ ավելի լավ քայլ կար։'} ${why}${cost}`;
    const back = ['Հետ վերցնել և նորից փորձել', () => { takeBack(); hintStep = 1; draw(); save(); say('Լավ, նորից փորձիր։ Եթե չգտնես, սեղմիր «Հուշիր»։'); }, 1], keep = ['Թողնել այսպես', () => passToClaude(100)];
    say(t, [back, ['Ցույց տուր', () => { takeBack(); arrows = C.chains(best.m); hintStep = 1; draw(); save(); say(`Ահա՝ ${alt}։ ${why} Խաղա սա կամ քո ընտրածը։`); }], keep]);
    draw(); save();
  }

  // ---------- Claude's turn
  function passToClaude(ms) { if (G.turn !== 'me' || G.phase === 'over') return; $('say').querySelector('.acts')?.remove(); if (shown) shown.acts = null; G.turn = 'ai'; G.phase = 'ai'; G.dice = null; G.rest = []; G.steps = []; G.before = null; arrows = null; sel = null; draw(); save(); claude(ms); }
  async function claude(ms = 600) {
    const g = G, me = ++token, live = () => g === G && me === token && S.lesson === null;
    await wait(ms); if (!live()) return;
    const d = G.aiDice || [rollDie(), rollDie()]; G.aiDice = d; save(); await tumble(g); if (!live()) return;
    G.dice = d; G.rest = E.diceOf(...d); draw(); await wait(650); if (!live()) return;
    const v = E.swap(G.s), L0 = long(), list = E.rank(net(), v, d[0], d[1], L0, S.level === 2 ? 8 : 0); let pick = list[0];
    if (S.level < 2 && list.length > 1) { const T = S.level ? .025 : .11, w = list.map(p => Math.exp((p.v[3] - list[0].v[3]) / T)); let r = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while (i < w.length - 1 && (r -= w[i]) > 0) i++; pick = list[i]; }
    for (const [f, die] of pick.m) { await doStep('ai', f, die); if (!live()) { return; } G.rest.splice(G.rest.indexOf(die), 1); drawMen(); await wait(120); if (!live()) return; }
    const won = E.over(pick.s); G.aiDice = null; if (won) return finish(-won);
    const m = C.measure(v, pick.s, L0), txt = pick.m.length ? `Գցեցի ${diceName(d)} և խաղացի ${C.moveText(pick.m, L0, 'ai')}։ ${C.praise(m, L0, 'ai').slice(0, 1).join('')} ${C.risk(m, 'ai')}` : `Գցեցի ${diceName(d)}, բայց խաղալու տեղ չունեմ։ Լավ ես փակել։`;
    G.aiStory = pick.m.length ? `${d.join('-')}: ${C.moveText(pick.m, L0, 'ai')}` : `${d.join('-')}: no move`;
    G.turn = 'me'; G.phase = 'roll'; G.dice = null; G.rest = []; G.last = pick.m; G.before = null; busy = false;
    say(txt.trim()); draw(); save();
  }
  function finish(won) {
    G.phase = 'over'; G.won = won; G.back = null; G.dice = null; G.rest = []; G.before = null; busy = false; sel = null; arrows = null; S.score[S.variant][won > 0 ? 0 : 1] += Math.abs(won);
    say(won > 1 ? 'Մարս արեցիր ինձ, 2 միավոր քեզ։ Շատ լավ խաղ էր։ Հաջորդը դու ես սկսում։' : won > 0 ? 'Հաղթեցիր, շնորհավորում եմ։ Հաջորդ խաղը դու ես սկսում։' : won < -1 ? 'Այս անգամ մարս եղար։ Հաջորդ խաղում գոնե մեկ քար շուտ տուն հասցրու ու հանիր, որ մարս չլինի։ Սկսում եմ ես։' : 'Այս մեկը ես հաղթեցի։ Խաղանք նորից, հաջորդը ես եմ սկսում։');
    draw(); save();
  }

  // ---------- lessons
  function openLesson(i) {
    token++; lifted = null; fake = null; if (S.lesson === null) S.games[S.variant] = G;
    S.lesson = i; S.tab = 'lessons'; const l = C.lessons[S.variant][i];
    G = fresh(); G.s = Int8Array.from(l.p); begin(l.d); shown = { t: l.x + '\n\n' + l.q }; bubble(shown); lessonList();
  }
  function checkLesson() {
    const i = S.lesson, all = C.lessons[S.variant], l = all[i];
    if (!l.ok(G.s, Int8Array.from(G.before))) { takeBack(); hintStep = 1; draw(); return void say('Դեռ ոչ։ ' + l.n); }
    G.phase = 'review'; S.done[S.variant + i] = 1; draw(); lessonList(); save();
    say(l.y, i + 1 < all.length ? [['Հաջորդ դասը', () => openLesson(i + 1), 1], ['Վերադառնալ խաղին', () => show('game')]] : [['Խաղալ', () => show('game'), 1]]);
  }
  function lessonList() {
    $('p-lessons').innerHTML = C.lessons[S.variant].map((l, i) => `<button type="button" id="lesson-${i}" data-i="${i}" aria-current="${S.lesson === i}"><svg viewBox="0 0 22 22" aria-hidden="true"><circle cx="11" cy="11" r="9" fill="${S.done[S.variant + i] ? '#ffb957' : 'none'}" stroke="currentColor" stroke-width="2"/>${S.done[S.variant + i] ? '<path d="M6 11l4 4 7-8" fill="none" stroke="#3a0b10" stroke-width="2.500"/>' : ''}</svg>${l.t}</button>`).join('');
  }
  function show(tab) {
    if (tab === 'lessons') { if (S.lesson === null) { const n = C.lessons[S.variant].findIndex((_, i) => !S.done[S.variant + i]); return openLesson(Math.max(0, n)); } S.tab = tab; return ui(); }
    if (tab === 'game' && S.lesson !== null) { S.lesson = null; S.tab = tab; G = S.games[S.variant]; resume(); return; }
    S.tab = tab; ui();
  }

  // ---------- switching, saving, resuming
  function resume() {
    token++; busy = false; sel = null; arrows = null; hintStep = 0; lifted = null; fake = null;
    if (G.turn === 'me' && G.phase === 'review') takeBack();
    if (G.phase === 'move') { if (G.dice && G.before) ranked = E.rank(net(), Int8Array.from(G.before), G.dice[0], G.dice[1], long()); else G.phase = 'roll'; }
    rulesList(); lessonList(); oldList(); const m = S.log[S.log.length - 1]; if (m) { shown = m; bubble(m); }
    draw(); if (G.turn === 'ai' && G.phase !== 'over') { if (G.back) G.s = Int8Array.from(G.back); claude(500); }
  }
  function setVariant(v) {
    if (v === S.variant) return; token++;
    if (S.lesson === null) S.games[S.variant] = G;
    S.variant = v; const les = S.lesson !== null; S.lesson = null; G = S.games[v] || (S.games[v] = fresh());
    if (les) { rulesList(); return openLesson(0); }
    if (!G.met) { G.met = 1; S.log.push({ t: hello() }); }
    resume(); save();
  }
  const hello = () => long() ? 'Սա երկար նարդին է։ Խփել չկա, բայց մեկ քարն էլ է դաշտը փակում, և գլխից մեկ քայլին մեկ քար ես հանում։ Սկսիր դու։'
    : 'Բարև, արի խաղանք։ Սպիտակ քարերը քոնն են, գնում են 24-ից դեպի 1։ Ամեն քայլից հետո կասեմ՝ լա՞վ էր, թե ոչ, և ինչու։ Եթե առաջին անգամ ես խաղում, սկզբում բացիր «Դասեր» բաժինը։ Պատրա՞ստ ես, գցիր զառը։';
  function rulesList() { $('p-rules').innerHTML = C.rules[S.variant].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('') + '<div><dt>Այս խաղում</dt><dd>Առաջին խաղը դու ես սկսում, հետո՝ հաղթողը։ Ուրիշ տեղ կարող են մի քիչ այլ կանոններով խաղալ, այնպես որ նախապես պայմանավորվեք։</dd></div>'; }

  const pack = g => { if (!g) return g; const o = { ...g, s: Array.from(g.s) }; if (g.turn === 'ai' && g.back) o.s = g.back; return o; };
  function state() {
    const games = {}; for (const v of ['short', 'long']) { const g = S.lesson === null && v === S.variant ? G : S.games[v]; if (g) games[v] = pack(g); }
    return { v: 1, variant: S.variant, level: S.level, teach: S.teach, done: S.done, score: S.score, games, log: S.log };
  }
  function save() {
    if (G.turn === 'ai' && G.phase !== 'over' && !G.back) G.back = Array.from(G.s); // Claude's move restarts from here with the same dice
    if (G.turn === 'me') G.back = null;
    try { localStorage.setItem('nardi', JSON.stringify(state())); } catch { }
  }
  function start(d) {
    if (!d || !d.v) try { d = JSON.parse(localStorage.getItem('nardi')); } catch { }
    if (d && d.v === 1) { for (const k of ['variant', 'level', 'teach', 'done', 'score', 'log']) if (d[k] !== undefined) S[k] = d[k]; for (const v in d.games) S.games[v] = { ...d.games[v], s: Int8Array.from(d.games[v].s) }; }
    if (!S.log.length) S.log.push({ t: hello() });
    G = S.games[S.variant] || (S.games[S.variant] = fresh()); G.met = 1;
    $('level').value = S.level; $('teach').checked = S.teach; resume();
  }

  // ---------- asking Claude
  const board = () => {
    const s = G.s, a = [], b = []; for (let p = 24; p; p--) { if (s[p]) a.push(`${p}:${s[p]}`); if (s[26 + p]) b.push(`${mir(p)}:${s[26 + p]}`); }
    return `Learner's checkers (point:count) ${a.join(' ')}; on bar ${s[25]}; borne off ${s[0]}; pips ${E.pips(s)}.\nYour checkers ${b.join(' ')}; on bar ${s[51]}; borne off ${s[26]}; pips ${E.pips(s, 26)}.`;
  };
  function prompt(q) {
    const L0 = long(), rec = S.log.slice(-7).map(m => (m.q ? `Learner: ${m.q}\n` : '') + `You: ${m.t}`).join('\n');
    let now = G.phase === 'over' ? 'The game is over.' : G.turn === 'me' && G.phase === 'roll' ? 'The learner is about to roll.' : '';
    if (G.turn === 'me' && G.dice && ranked) now = `The learner rolled ${G.dice.join('-')} and has not confirmed a move${G.steps.length ? ` (so far: ${C.moveText(G.steps.map(x => [x.from, x.die]), L0, 'you')})` : ''}. Engine's best plays, with the learner's win chance: ${ranked.slice(0, 4).map(p => `${C.moveText(p.m, L0, 'you') || 'no move'} = ${Math.round(p.v[0] * 100)}%`).join('; ')}.`;
    else if (G.phase !== 'over') { const o = net().run(G.turn === 'me' ? G.s : E.swap(G.s)); now += ` The learner's win chance is about ${Math.round((G.turn === 'me' ? o[0] : 1 - o[0]) * 100)}%.`; }
    return `You are Claude, playing nardi with a learner and coaching them in the page's chat. Speak Armenian (Eastern, informal "դու"), warm and plain, 2 to 5 short sentences, no markdown, no lists, no emoji. If the learner writes in another language, answer in that one.
Rules of this game: ${C.rules[S.variant].map(r => r[1]).join(' ')}
Point numbers are the ones printed on the board, seen by the learner: the learner moves from 24 down to 1 and bears off from 1-6. ${L0 ? 'You start at 12 and move 12 down to 1, then 24 down to 13; your home is 13-18.' : 'You move from 1 up to 24; your home is 19-24.'}
Position now:
${board()}
${now}
Learner's last move: ${G.story || 'none yet'}. Your last move: ${G.aiStory || 'none yet'}.
Recent talk:
${rec}
Trust the engine's plays and numbers over your own calculation and do not invent others. If they ask what to play, first give the idea, then the move. Explain why in terms of this position.
The learner asks: ${q}`;
  }
  async function ask(q) {
    q = q.trim(); if (!q || asking || !sample) return; asking = true; $('ask').querySelector('button').disabled = true;
    const text = prompt(q), keep = shown && shown.acts, p = bubble({ t: 'Մտածում եմ…', q }); let out = '';
    try { const r = await sample(text, { cache: false, onText: ({ text }) => { if (p.isConnected) p.textContent = text; } }); out = r.text.trim(); }
    catch (e) { out = e && e.code === 'not_granted' ? 'Հարցերին պատասխանելու թույլտվություն չկա, բայց խաղի խորհուրդները կաշխատեն։' : e && e.code === 'rate_limited' ? 'Հիմա շատ հարցեր եղան։ Մի քիչ հետո նորից հարցրու։' : 'Չստացվեց պատասխանել։ Նորից փորձիր։'; if (e && e.code === 'not_granted') { sample = null; $('chat').hidden = true; } }
    asking = false; $('ask').querySelector('button').disabled = false; say(out, G.phase === 'review' ? keep : null, q); save();
  }

  // ---------- events
  $('zones').addEventListener('click', e => { const z = e.target.closest('.hit'); if (z && !dragged) tap(+z.dataset.p); });
  $('zones').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(+e.target.dataset.p); } });
  let drag = null, dragged = false; const svg = $('play');
  const at = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  svg.addEventListener('pointerdown', e => { dragged = false; if (e.pointerType !== 'mouse' || e.button || !canMove()) return; const z = e.target.closest('.hit'); if (z && steps().some(q => q.from === +z.dataset.p)) drag = { p: +z.dataset.p, x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', e => { if (!drag) return; if (!dragged && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return; if (!dragged) { dragged = true; sel = drag.p; arrows = null; draw(); $('fly').innerHTML = `<g>${man('me', 0, 0)}</g>`; } const [x, y] = at(e); $('fly').firstChild.setAttribute('transform', `translate(${x} ${y})`); });
  addEventListener('pointerup', e => {
    if (!drag) return; const was = dragged; drag = null; if (!was) return; $('fly').innerHTML = '';
    const z = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.hit'), path = z && sel !== null && targets(sel).get(+z.dataset.p);
    if (path) quick(path); else { sel = null; draw(); }
    setTimeout(() => { dragged = false; }, 0);
  });
  function quick(path) { for (const q of path) { G.steps.push({ from: q.from, die: q.die, prev: Array.from(G.s) }); G.s = E.step(G.s, q.from, q.die, long(), 99); G.rest.splice(G.rest.indexOf(q.die), 1); } sel = null; draw(); save(); }

  $('main').onclick = () => {
    if (busy) return;
    if (G.phase === 'over') { const first = G.won > 0 ? 'me' : 'ai'; G = fresh(first); G.met = 1; if (first === 'ai') G.phase = 'ai'; draw(); save(); if (first === 'ai') claude(500); else say('Նոր խաղ։ Գցիր զառը։'); return; }
    if (G.turn !== 'me') return;
    if (G.phase === 'roll') rollMine(); else confirm();
  };
  $('undo').onclick = undo; $('hint').onclick = hint;
  $('vshort').onclick = () => setVariant('short'); $('vlong').onclick = () => setVariant('long');
  for (const t of ['game', 'lessons', 'rules']) $('tab-' + t).onclick = () => show(t);
  $('p-lessons').onclick = e => { const b = e.target.closest('button'); if (b) openLesson(+b.dataset.i); };
  $('level').onchange = e => { S.level = +e.target.value; save(); }; $('teach').onchange = e => { S.teach = e.target.checked; save(); };
  let sure = 0; $('fresh').onclick = () => {
    const b = $('fresh'); if (!sure && G.phase !== 'over') { b.textContent = 'Սկսե՞մ նորից'; b.classList.add('go'); sure = setTimeout(() => { sure = 0; b.textContent = 'Նոր խաղ'; b.classList.remove('go'); }, 3000); return; }
    clearTimeout(sure); sure = 0; b.textContent = 'Նոր խաղ'; b.classList.remove('go'); token++; lifted = null; fake = null; G = fresh(); G.met = 1; busy = false; sel = null; arrows = null; S.tab = 'game'; say('Նոր խաղ։ Գցիր զառը։'); draw(); save();
  };
  $('chips').innerHTML = ['Ի՞նչ պլան ունենամ', 'Ինչո՞ւ այդպես խաղացիր', 'Բացատրիր դիրքը պարզ'].map((t, i) => `<button type="button" id="chip${i}">${t}</button>`).join('');
  $('chips').onclick = e => { const b = e.target.closest('button'); if (b) ask(b.textContent); };
  $('ask').onsubmit = e => { e.preventDefault(); const q = $('q').value; if (asking) return; $('q').value = ''; ask(q); };

  $('chat').hidden = true;
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(state);
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
  if (window.claude && window.claude.use) window.claude.use('sample').then(f => { if (f) { sample = f; $('chat').hidden = false; } }).catch(() => { });
}
