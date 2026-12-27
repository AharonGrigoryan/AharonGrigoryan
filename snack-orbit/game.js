{
const $ = id => document.getElementById(id);
const { TAU, STEP, BITES, TOTAL, lerp, planetX, chiliX } = Core;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const cv = $('game'), g = cv.getContext('2d');

// ---- what this browser remembers ----
const KEY = 'snack-orbit-v1';
let kept = { best: 0, cherries: 0, skin: 'milk', mute: false, runs: 0, day: '', dayBest: 0 };
try { kept = { ...kept, ...JSON.parse(localStorage.getItem(KEY)) }; } catch {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch {} };
const skin = () => Art.SKINS.find(s => s.id === kept.skin && s.need <= kept.cherries) || Art.SKINS[0];

const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const dayName = () => new Date().toLocaleDateString('en', { day: 'numeric', month: 'short' });

// ---- sound, made on the spot ----
let audio, noise;
function wake() {
  if (kept.mute) return;
  try {
    audio ||= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    if (!noise) {
      noise = audio.createBuffer(1, audio.sampleRate * .2, audio.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
  } catch { audio = null; }
}
function tone(from, to, len, vol, type = 'triangle', wait = 0) {
  if (!audio || kept.mute) return;
  const t = audio.currentTime + wait, o = audio.createOscillator(), v = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(v).connect(audio.destination); o.start(t); o.stop(t + len);
}
function crunch(pitch) {
  if (!audio || kept.mute) return;
  const t = audio.currentTime, s = audio.createBufferSource(), f = audio.createBiquadFilter(), v = audio.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 1.2;
  v.gain.setValueAtTime(.3, t); v.gain.exponentialRampToValueAtTime(.001, t + .07);
  s.connect(f).connect(v).connect(audio.destination); s.start(t); s.stop(t + .08);
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = i => 330 * 2 ** (SCALE[Math.min(i, SCALE.length - 1)] / 12);
const buzz = ms => { try { navigator.vibrate?.(ms); } catch {} };

// ---- state ----
let W = 0, H = 0, dpr = 1, zoom = 1;         // zoom: screen pixels for one unit of the course
let mode = 'menu', kind = 'play', run = null, stopped = false;
let camY = 0, shake = 0, clock = 0, left = 0, last = 0, overAt = 0, streak = 0;
let trail = [], bits = [], words = [], sprites = new Map(), pop = 0, chomp = 0;
const show = { snack: null, food: 0, bites: [], a: -2, turned: 0, x: 0, y: 0, R: 0, orbit: 0 };

function resize() {
  W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  zoom = Math.min(W / 420, H / 720);
  sprites.clear(); show.snack = null;
  const s = $('stage').getBoundingClientRect();
  if (s.height) {
    show.R = Math.max(30, Math.min(s.height * .33, W * .27, 210)); show.orbit = show.R * 1.27;
    show.x = W / 2; show.y = s.top + s.height / 2;
  }
}

// ---- background: a candy sky that changes every ten snacks ----
const SKIES = [
  ['#0a5a68', '#2fb8a6', '#57cbb8', '#0f7f86'],
  ['#7d1040', '#e24a72', '#f27f98', '#a81d52'],
  ['#1a3590', '#4c8ae6', '#7fb0f2', '#2650b8'],
  ['#4d1860', '#b0459a', '#cf74b8', '#702a82'],
].map(sky => sky.map(hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))));
let sky = 0;
const mix = (i, k) => { const a = SKIES[Math.floor(sky) % 4][i], b = SKIES[(Math.floor(sky) + 1) % 4][i], f = sky % 1; return `rgb(${a.map((v, n) => Math.round(lerp(v, b[n], f)))})`; };
const SPRINKLES = Array.from({ length: 80 }, (_, i) => {
  const r = Core.hash('sprinkle' + i) >>> 0;
  return { x: (r % 997) / 997, y: (r % 1009) / 1009, a: r % 7, far: i % 3, c: ['#fff6e0', '#ffd23f', '#ff9dbb', '#fff6e0'][i % 4] };
});
const wrap = (v, n) => ((v % n) + n) % n;
function drawSky() {
  const fill = g.createLinearGradient(0, 0, 0, H); fill.addColorStop(0, mix(0)); fill.addColorStop(1, mix(1));
  g.fillStyle = fill; g.fillRect(0, 0, W, H);
  const drift = mode === 'menu' ? (calm.matches ? 0 : clock * 6) : -camY * zoom, u = Math.max(W, H * .7);
  // far candy moons
  const span = H + u * .9;
  [[.12, .1, .2], [.9, .52, .27], [.2, .86, .13]].forEach(([x, y, r], i) => {
    const px = x * W, py = wrap(y * span + drift * .12, span) - u * .3, q = r * u;
    Art.disc(g, px, py, q, mix(3));
    g.save(); g.beginPath(); g.arc(px, py, q, 0, TAU); g.clip();
    g.strokeStyle = mix(1); g.lineWidth = q * .22; g.globalAlpha = .5;
    for (let n = -1; n < 3; n++) { g.beginPath(); g.arc(px - q * .9, py + q * (i - 1) * .4, q * (.55 + n * .5), 0, TAU); g.stroke(); }
    g.restore();
  });
  // a stream of milk across the sky
  const my = wrap(H * .62 + drift * .22, H + u * .8) - u * .4;
  g.fillStyle = mix(2); g.beginPath(); g.moveTo(-10, my - u * .02);
  g.bezierCurveTo(W * .3, my - u * .2, W * .55, my + u * .13, W + 10, my - u * .12);
  g.lineTo(W + 10, my + u * .03);
  g.bezierCurveTo(W * .84, my - u * .02, W * .82, my + u * .13, W * .77, my + u * .14); g.bezierCurveTo(W * .71, my + u * .14, W * .74, my + u * .06, W * .66, my + u * .075);
  g.bezierCurveTo(W * .5, my + u * .09, W * .46, my + u * .2, W * .41, my + u * .2); g.bezierCurveTo(W * .35, my + u * .2, W * .38, my + u * .02, W * .28, my + u * .03);
  g.bezierCurveTo(W * .18, my + u * .02, W * .1, my + u * .1, -10, my + u * .1); g.fill();
  for (const s of SPRINKLES) {
    const size = 3 + s.far * 2.2;
    g.globalAlpha = .35 + s.far * .25;
    Art.pill(g, s.x * W, wrap(s.y * (H + 40) + drift * (.18 + s.far * .16), H + 40) - 20, size * 1.7, size * .75, s.a, s.c);
  }
  g.globalAlpha = 1;
}

// ---- play ----
function start(which, seed, saved) {
  kind = which; mode = 'play'; stopped = false;
  run = Core.newRun(seed, saved);
  camY = run.planets[run.at].y; sky = Math.floor(run.hops / 10); streak = 0; left = 0;
  trail = []; bits = []; words = []; sprites.clear();
  for (const id of ['menu', 'over', 'paused']) $(id).hidden = true;
  $('hud').hidden = false;
  document.activeElement?.blur();
  paintHud();
}
const newGame = which => { wake(); start(which, which === 'daily' ? Core.hash('snack ' + dayKey()) : (Math.random() * 2 ** 31) | 0); };

function paintHud() {
  $('score').textContent = run.score;
  $('cherries').textContent = kept.cherries;
  $('mult').hidden = run.mult < 2; $('mult').textContent = '×' + run.mult;
}
function say(text, x, y, size = 20, colour = '#fff6e0') { words.push({ text, x, y, size, colour, t: 0 }); }
function burst(x, y, colours, n, speed) {
  if (bits.length > 160) return;
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = speed * (.3 + Math.random()); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 1.5 + Math.random() * 2.8, c: colours[i % colours.length], t: 0 }); }
}

function hear() {
  for (const e of run.events) {
    const p = run.planets[run.at], x = planetX(p, run.t);
    if (e.k === 'bite') {
      chomp = 1; crunch(900 + e.n * 45);
      const a = run.a, d = e.n > BITES ? p.R * .55 : p.R * .95;
      burst(x + Math.cos(a) * d, p.y + Math.sin(a) * d, Art.FOOD[p.food].crumbs, 4, 70);
      if (e.n === TOTAL - 5 && mode === 'play') { say('Go!', x, p.y - p.orbit - 12, 24, '#ffd23f'); tone(880, 880, .08, .1, 'square'); }
    } else if (e.k === 'jump') { tone(300, 760, .16, .13); }
    else if (e.k === 'clean') { say(`Clean plate +${e.pts}`, x, p.y, 22, '#ffd23f'); [4, 6, 8].forEach((n, i) => tone(note(n), note(n), .16, .1, 'triangle', i * .06)); }
    else if (e.k === 'land') {
      pop = 1; buzz(12);
      streak = e.perfect || e.skipped ? streak + 1 : 0;
      tone(note(streak), note(streak), .22, .2); tone(note(streak) * 1.5, note(streak) * 1.5, .3, .07, 'sine', .04);
      say(e.skipped ? `Long jump +${e.pts}` : e.perfect ? `Perfect +${e.pts}` : `+${e.pts}`, x, p.y - p.orbit - 14, e.perfect || e.skipped ? 24 : 18, e.perfect || e.skipped ? '#ffd23f' : '#fff6e0');
      if (e.perfect || e.skipped) burst(run.x, run.y, ['#ffd23f', '#fff6e0', '#ff9dbb'], 14, 170);
    } else if (e.k === 'cherry') { kept.cherries++; keep(); burst(e.x, e.y, ['#e2224b', '#ffc2cc'], 8, 90); tone(1040, 1560, .14, .13, 'sine'); }
    else if (e.k === 'gone') { burst(x, p.y, Art.FOOD[p.food].crumbs, 22, 150); say('All gone!', x, p.y, 24); tone(420, 160, .25, .15, 'square'); }
    else if (e.k === 'over') {
      mode = 'ending'; overAt = clock + .75; shake = calm.matches ? 0 : 1; buzz(60);
      if (e.why === 'chili') { say('Too hot!', run.x, run.y - 24, 28, '#ffd23f'); burst(run.x, run.y, ['#f0301f', '#ffd23f', '#ff9d2e'], 34, 230); }
      tone(400, 70, .5, .2, 'sawtooth');
    }
    paintHud();
  }
  run.events.length = 0;
}

function finish() {
  if (!run.hops && run.why === 'lost') {              // a miss on the very first jump costs nothing
    start(kind, run.seed); say('Try again', run.x, run.y - 90, 24); return;
  }
  mode = 'over'; kept.runs++;
  const daily = kind === 'daily', key = dayKey();
  if (kept.day !== key) { kept.day = key; kept.dayBest = 0; }
  const old = daily ? kept.dayBest : kept.best, record = run.score > old;
  if (daily) kept.dayBest = Math.max(old, run.score); else kept.best = Math.max(old, run.score);
  keep();
  $('slipinfo').textContent = `${daily ? 'Daily' : 'Endless'}, ${dayName()}`;
  $('lines').replaceChildren(...Object.entries(run.tally).sort((a, b) => b[1].pts - a[1].pts).map(([food, f]) => {
    const tr = document.createElement('tr');
    for (const text of [Art.FOOD[food].name, '×' + f.n, f.pts]) tr.appendChild(document.createElement('td')).textContent = text;
    return tr;
  }));
  $('total').textContent = run.score;
  $('record').textContent = record ? (daily ? 'New best today!' : 'New best!') : `Best ${daily ? 'today ' : ''}${old}`;
  $('copy').textContent = 'Copy result';
  $('over').hidden = false; $('over').scrollTop = 0; $('hud').hidden = true;
  if (record) [0, 2, 3, 5].forEach((n, i) => tone(note(n + 2), note(n + 2), .25, .14, 'triangle', i * .09));
}

function pause(on) {
  if (mode !== 'play') return;
  stopped = on; $('paused').hidden = !on; $('hud').hidden = on;
  if (on) $('resume').focus({ preventScroll: true }); else { document.activeElement?.blur(); wake(); }
}

function openMenu() {
  mode = 'menu'; run = null; sky = 0; bits = []; words = []; trail = [];
  for (const id of ['over', 'paused', 'hud']) $(id).hidden = true;
  $('menu').hidden = false;
  $('top').textContent = kept.best ? 'Best ' + kept.best : 'Endless';
  $('today').textContent = kept.day === dayKey() && kept.dayBest ? `${dayName()}: ${kept.dayBest}` : dayName();
  const chosen = skin();
  $('skins').replaceChildren(...Art.SKINS.map(s => {
    const b = document.createElement('button'), c = document.createElement('canvas'), open = s.need <= kept.cherries;
    b.id = 'skin-' + s.id; b.className = open ? '' : 'shut'; b.setAttribute('aria-pressed', s === chosen);
    b.setAttribute('aria-label', open ? s.name : `${s.name}, needs ${s.need} cherries`);
    c.width = 96; c.height = 76; const q = c.getContext('2d'); q.scale(2, 2); Art.comet(q, 29, 19, 13, 0, 1, .5, s);
    b.append(c, open ? s.name.slice(0, 9) : '');
    if (!open) { const i = document.createElement('canvas'); i.width = i.height = 30; i.style.cssText = 'width:15px;height:15px;opacity:1;vertical-align:-2px'; const k = i.getContext('2d'); k.scale(2, 2); Art.cherry(k, 6, 9, 5, 0); const t = document.createElement('span'); t.append(i, ` ${s.need}`); b.append(t); }
    b.onclick = () => { if (open) { kept.skin = s.id; keep(); openMenu(); $('skin-' + s.id).focus({ preventScroll: true }); wake(); tone(note(4), note(6), .12, .12); } };
    return b;
  }));
  resize();
}

// ---- drawing ----
function drawBits(dt) {
  bits = bits.filter(b => (b.t += dt) < .6);
  for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= .96; b.vy *= .96; Art.disc(g, b.x, b.y, b.r * (1 - b.t / .6), b.c); }
}
function drawTrail(points, r) {
  const s = skin(); g.lineCap = 'round';
  for (const [c, w] of [[s.tail[0], 1.5], [s.tail[1], .8]]) {
    g.strokeStyle = c;
    for (let i = 1; i < points.length; i++) { g.lineWidth = r * w * i / points.length; g.beginPath(); g.moveTo(...points[i - 1]); g.lineTo(...points[i]); g.stroke(); }
  }
}
const HINT = ['Tap when the dots reach the next snack', 'Tap when the dots turn yellow'];
const blinking = seed => (clock + seed * 1.7) % 3.4 < .12;

function drawMenu(dt) {
  const s = show;
  if (!s.R || !$('stage').offsetHeight) return;
  if (!s.snack) { s.snack = Art.snack(Core.FOODS[s.food % 8], s.R * dpr); trail = []; }
  const slow = calm.matches ? .35 : 1;
  s.a += dt * 1.9 * slow; s.turned += dt * 1.9 * slow;
  if (Math.floor(s.turned / (TAU / BITES)) > s.bites.length) {
    s.bites.push(s.a); chomp = 1;
    burst(s.x + Math.cos(s.a) * s.R, s.y + Math.sin(s.a) * s.R, Art.FOOD[Core.FOODS[s.food % 8]].crumbs, 5, 110);
    if (s.bites.length >= 16) { s.food++; s.bites = []; s.turned = 0; s.snack = Art.snack(Core.FOODS[s.food % 8], s.R * dpr); pop = 1; }
  }
  Art.chew(s.snack, s.bites, BITES);
  const size = s.snack.cv.width / dpr * (1 + .08 * pop), x = s.x + Math.cos(s.a) * s.orbit, y = s.y + Math.sin(s.a) * s.orbit, r = s.R * .24;
  g.drawImage(s.snack.cv, s.x - size / 2, s.y - size / 2, size, size);
  if (s.bites.length < 13) Art.face(g, s.x, s.y, s.R, Core.FOODS[s.food % 8], Math.min(1, s.bites.length / 12), s.a, blinking(1));
  trail.push([x, y]); if (trail.length > 34) trail.shift();
  drawTrail(trail, r); drawBits(dt);
  Art.comet(g, x, y, r, s.a + Math.PI / 2, 1, chomp, skin());
}

function drawPlay(dt) {
  const here = run.planets[run.at], next = run.planets[run.at + 1];
  const goal = run.state === 'fly' ? lerp(here.y, next.y, .5) : here.y;
  camY += (goal - camY) * Math.min(1, dt * 5);
  sky += (Math.floor(run.hops / 10) - sky) * Math.min(1, dt * 1.5); if (Math.abs(sky - Math.round(sky)) < .002) sky = Math.round(sky);
  g.save();
  g.translate(W / 2 + Math.sin(clock * 70) * 7 * shake, H * .7 + Math.cos(clock * 83) * 6 * shake); g.scale(zoom, zoom); g.translate(0, -camY);

  // dots where the comet would fly; they grow when they lead to the next snack
  if (mode === 'play' && run.state === 'orbit') {
    const nx = planetX(next, run.t) - run.x, ny = next.y - run.y, along = nx * run.vx + ny * run.vy;
    const hit = along > 0 && Math.abs(nx * run.vy - ny * run.vx) < next.cap * .9, learn = run.at < 4 || kept.runs < 2 && run.at < 8;
    const reach = learn ? (hit ? along - next.R : 150) : 78;
    for (let d = 26; d < reach; d += 13) Art.disc(g, run.x + run.vx * d, run.y + run.vy * d, learn && hit ? 3.4 : 2, learn && hit ? '#ffd23f' : 'rgba(255,246,224,.7)');
  }
  for (let i = Math.max(0, run.at - 2); i < run.at + 6 && i < run.planets.length; i++) {
    const p = run.planets[i], x = planetX(p, run.t), y = p.y;
    if (i === run.at + 1) {
      g.strokeStyle = 'rgba(255,246,224,.55)'; g.lineWidth = 2; g.lineCap = 'round'; g.setLineDash([1, 9]); g.lineDashOffset = -clock * 12;
      g.beginPath(); g.arc(x, y, p.orbit, 0, TAU); g.stroke(); g.setLineDash([]);
    }
    if (p.gone) continue;
    let s = sprites.get(i);
    if (!s) sprites.set(i, s = Art.snack(p.food, p.R * zoom * dpr));
    Art.chew(s, p.bites, BITES);
    const now = i === run.at, size = p.R * 2.12 * (1 + (now ? .14 * pop : 0));
    g.drawImage(s.cv, x - size / 2, y - size / 2, size, size);
    if (p.bites.length < 15) Art.face(g, x, y, p.R, p.food, now ? Math.min(1, p.bites.length / 12) : 0, Math.atan2(run.y - y, run.x - x), blinking(i));
  }
  for (const i of sprites.keys()) if (i < run.at - 2) sprites.delete(i);
  for (const c of run.cherries) if (!c.got) Art.cherry(g, c.x, c.y, 9, clock);
  for (const c of run.chilies) {
    g.strokeStyle = 'rgba(43,20,32,.22)'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(c.x - c.amp, c.y); g.lineTo(c.x + c.amp, c.y); g.stroke();
    Art.chili(g, chiliX(c, run.t), c.y, 13, clock);
  }
  drawTrail(trail, 13); drawBits(dt);
  if (run.why !== 'chili') Art.comet(g, run.x, run.y, 14, Math.atan2(run.vy, run.vx), run.dir, run.state === 'fly' ? .8 : chomp, skin());

  g.textAlign = 'center'; g.lineJoin = 'round';
  words = words.filter(w => (w.t += dt) < 1);
  for (const w of words) {
    g.font = `700 ${w.size * Math.min(1, .5 + w.t * 5)}px Fredoka, sans-serif`; g.globalAlpha = Math.min(1, (1 - w.t) * 3);
    g.strokeStyle = 'rgba(43,20,32,.6)'; g.lineWidth = 4; g.strokeText(w.text, w.x, w.y - w.t * 26); g.fillStyle = w.colour; g.fillText(w.text, w.x, w.y - w.t * 26);
  }
  g.globalAlpha = 1;
  if (mode === 'play' && run.at < 3 && kept.runs < 3) {
    const x = 0, y = here.y + here.orbit + 62;
    g.font = '600 17px Fredoka, sans-serif'; g.fillStyle = '#fff6e0';
    g.strokeStyle = 'rgba(12,60,70,.75)'; g.lineWidth = 5; g.strokeText(run.at ? HINT[1] : HINT[0], x, y);
    g.fillText(run.at ? HINT[1] : HINT[0], x, y);
  }
  g.restore();
}

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (!stopped) {
    clock += dt; pop = Math.max(0, pop - dt * 4); chomp = Math.max(0, chomp - dt * 6); shake = Math.max(0, shake - dt * 2.5);
    if (mode === 'play') {
      left += dt;
      while (left >= STEP && mode === 'play') {
        left -= STEP; Core.step(run); if (run.events.length) hear();
      }
      trail.push([run.x, run.y]); if (trail.length > 20) trail.shift();
    } else if (mode === 'ending') {
      if (run.why === 'lost') { run.x += run.vx * run.speed * dt; run.y += run.vy * run.speed * dt; trail.push([run.x, run.y]); }
      if (trail.length > 20 || run.why === 'chili') trail.shift();
      if (clock > overAt) finish();
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawSky();
    if (mode === 'menu') drawMenu(dt); else drawPlay(dt);
  }
  requestAnimationFrame(frame);
}

// ---- input ----
function tap() { if (mode === 'play' && !stopped) { wake(); if (Core.jump(run)) hear(); } }
cv.addEventListener('pointerdown', e => { if (e.button === 0) { e.preventDefault(); tap(); } });
addEventListener('keydown', e => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape' || e.key === 'p') return pause(!stopped);
  if (![' ', 'Enter', 'ArrowUp'].includes(e.key) || e.target.closest?.('button')) return;
  e.preventDefault();
  if (mode === 'play' && !stopped) tap(); else if (mode === 'over' && clock > overAt + .4) newGame(kind); else if (mode === 'menu') newGame('play');
});
$('play').onclick = () => newGame('play');
$('daily').onclick = () => newGame('daily');
$('again').onclick = () => newGame(kind);
$('home').onclick = $('quit').onclick = openMenu;
$('stop').onclick = () => pause(true);
$('resume').onclick = () => pause(false);
const paintSound = () => document.querySelectorAll('.sound').forEach(b => { b.classList.toggle('off', kept.mute); b.setAttribute('aria-pressed', !kept.mute); });
document.querySelectorAll('.sound').forEach(b => b.onclick = () => { kept.mute = !kept.mute; keep(); paintSound(); wake(); tone(note(4), note(4), .12, .12); b.blur(); });
$('copy').onclick = async () => {
  const icons = run.order.slice(0, 12).map(f => Art.FOOD[f].icon).join('') + (run.order.length > 12 ? '…' : '');
  const text = `Snack Orbit ${kind === 'daily' ? 'daily, ' + dayName() : ''}\n${run.score} points, ${run.order.length} snacks\n${icons}`.replace(' \n', '\n');
  try { await navigator.clipboard.writeText(text); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Copy blocked'; }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
addEventListener('resize', resize);
document.fonts?.ready.then(() => { if (mode === 'menu') resize(); });

// ---- start; after an update of the page, go on with the run that was open ----
{ const q = $('pip').getContext('2d'); q.scale(2, 2); Art.cherry(q, 14, 17, 9, 0); }
paintSound();
openMenu();
const hot = window.claude?.hot;
hot?.snapshot(() => mode === 'play' ? { kind, run: Core.save(run) } : {});
const back = data => { if (data?.run) { start(data.kind, data.run.seed, data.run); pause(true); } };
if (hot?.ready) hot.ready(back); else back(hot?.data);
requestAnimationFrame(frame);
}
