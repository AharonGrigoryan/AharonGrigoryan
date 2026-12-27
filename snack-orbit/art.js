// All pictures are drawn here with canvas shapes; the game loads no images.
const Art = (() => {
  const TAU = Math.PI * 2;
  const disc = (c, x, y, r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  const ring = (c, r, w, stroke) => { c.strokeStyle = stroke; c.lineWidth = w; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); };
  // a round shape with a soft uneven edge
  function wobble(c, r, amp, waves, fill, turn = 0) {
    c.fillStyle = fill; c.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = i / 72 * TAU, q = r + amp * Math.sin(a * waves + turn) + amp * .5 * Math.sin(a * (waves + 3) + 1);
      c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    c.closePath(); c.fill();
  }
  function around(n, turn, draw, c) {
    for (let i = 0; i < n; i++) { c.save(); c.rotate(turn + i / n * TAU); draw(i); c.restore(); }
  }
  function pill(c, x, y, len, w, a, fill) {
    c.strokeStyle = fill; c.lineWidth = w; c.lineCap = 'round'; c.beginPath();
    c.moveTo(x - Math.cos(a) * len / 2, y - Math.sin(a) * len / 2);
    c.lineTo(x + Math.cos(a) * len / 2, y + Math.sin(a) * len / 2); c.stroke();
  }

  // Each food is drawn at radius 1. inside: colour of a fresh bite edge; crumbs: colours of the bits; eyes: where the face goes.
  const FOOD = {
    donut: { name: 'Donut', icon: '🍩', inside: '#f6d08c', crumbs: ['#ff86ad', '#dfa354', '#fff3d6'], eyes: [.6, -.02], draw(c) {
      disc(c, 0, 0, 1, '#d99a4e');
      wobble(c, .87, .035, 7, '#ff7fa9');
      const tint = ['#fff6e0', '#ffd23f', '#38c6c0', '#8a1c4a'];
      for (let i = 0; i < 26; i++) { const a = i * 2.4, r = .46 + (i * .37 % 1) * .34; pill(c, Math.cos(a) * r, Math.sin(a) * r, .1, .05, i * 1.7, tint[i % 4]); }
      disc(c, 0, 0, .36, '#c98540');
      c.globalCompositeOperation = 'destination-out'; disc(c, 0, .02, .28, '#000'); c.globalCompositeOperation = 'source-over';
    } },
    melon: { name: 'Watermelon', icon: '🍉', inside: '#ff8b8f', crumbs: ['#f23d52', '#ff8b8f', '#2f8a45'], eyes: [.27, -.05], draw(c) {
      disc(c, 0, 0, 1, '#1d6b38'); disc(c, 0, 0, .92, '#7cc870'); disc(c, 0, 0, .87, '#f3f6d8'); disc(c, 0, 0, .79, '#f23d52');
      around(9, .2, () => { c.fillStyle = '#3a1720'; c.beginPath(); c.ellipse(.58, 0, .085, .045, 0, 0, TAU); c.fill(); }, c);
      around(5, .5, () => { c.fillStyle = '#3a1720'; c.beginPath(); c.ellipse(.3, .16, .07, .04, 0, 0, TAU); c.fill(); }, c);
    } },
    orange: { name: 'Orange', icon: '🍊', inside: '#ffd694', crumbs: ['#ff9d2e', '#ffc46b', '#fff0cf'], eyes: [.27, -.05], draw(c) {
      disc(c, 0, 0, 1, '#ef7a16'); disc(c, 0, 0, .89, '#ffeecb');
      around(9, 0, () => {
        c.fillStyle = '#ff9f2a'; c.strokeStyle = '#ff9f2a'; c.lineWidth = .08; c.lineJoin = 'round'; c.beginPath();
        c.moveTo(.16, 0); c.arc(0, 0, .77, -.26, .26); c.closePath(); c.fill(); c.stroke();
        pill(c, .56, .05, .18, .03, .1, '#ffbf62');
      }, c);
    } },
    cookie: { name: 'Cookie', icon: '🍪', inside: '#f0c98a', crumbs: ['#c98440', '#e3a964', '#4a2818'], eyes: [.3, -.05], draw(c) {
      wobble(c, .96, .02, 11, '#b8712f'); wobble(c, .88, .02, 9, '#d59550');
      for (const [x, y, r] of [[-.5, -.48, .13], [.12, -.66, .12], [.62, -.3, .14], [.68, .3, .11], [.22, .62, .14], [-.4, .5, .12], [-.74, .06, .11], [-.02, .3, .09], [0, -.34, .08]]) {
        disc(c, x, y, r, '#4a2818'); disc(c, x - r * .25, y - r * .3, r * .35, '#7a4a30');
      }
      pill(c, .42, -.02, .16, .03, .8, '#b8712f'); pill(c, -.3, -.14, .14, .03, -.6, '#b8712f');
    } },
    kiwi: { name: 'Kiwi', icon: '🥝', inside: '#c3e07a', crumbs: ['#84bd36', '#c3e07a', '#70522c'], eyes: [.29, -.05], draw(c) {
      wobble(c, .98, .012, 19, '#6f5129'); disc(c, 0, 0, .91, '#79b62e'); disc(c, 0, 0, .72, '#93cb45');
      around(20, 0, () => pill(c, .56, 0, .5, .025, 0, '#bfe07c'), c);
      wobble(c, .3, .03, 8, '#f3f5d2');
      around(18, .17, i => { c.fillStyle = '#22200f'; c.beginPath(); c.ellipse(.46 + (i % 2) * .09, 0, .06, .03, 0, 0, TAU); c.fill(); }, c);
    } },
    pizza: { name: 'Pizza', icon: '🍕', inside: '#ffe6a6', crumbs: ['#ffce57', '#d0341f', '#e0a052'], eyes: [.29, -.06], draw(c) {
      wobble(c, .97, .018, 9, '#cf8636'); wobble(c, .87, .015, 8, '#c8371d'); wobble(c, .81, .03, 9, '#ffcc52');
      for (const [x, y] of [[-.45, -.4], [.4, -.5], [.56, .16], [.06, .56], [-.52, .26]]) { disc(c, x, y, .185, '#a92418'); disc(c, x, y, .15, '#d94530'); disc(c, x - .05, y - .04, .03, '#f0836d'); }
      for (const [x, y, a] of [[-.05, -.62, .4], [.32, .46, 2.2], [-.68, -.08, 1.2]]) { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#2f7d3a'; c.beginPath(); c.moveTo(-.13, 0); c.quadraticCurveTo(0, -.11, .13, 0); c.quadraticCurveTo(0, .11, -.13, 0); c.fill(); c.restore(); }
    } },
    maki: { name: 'Sushi roll', icon: '🍣', inside: '#fffdf4', crumbs: ['#fbf7ea', '#ff8757', '#20332b'], eyes: [.31, -.05], draw(c) {
      disc(c, 0, 0, 1, '#1c2f27'); wobble(c, .87, .015, 13, '#fbf7ea');
      around(16, .1, i => pill(c, .68 + (i % 3) * .05, 0, .1, .055, i, '#e6dfc9'), c);
      disc(c, 0, 0, .52, '#e6dfc9');
      c.save(); c.beginPath(); c.arc(0, 0, .48, 0, TAU); c.clip();
      disc(c, 0, 0, .5, '#ff8757'); for (let i = -3; i < 4; i++) pill(c, i * .17 - .1, -.1, .8, .035, 1.1, '#ffb595');
      c.fillStyle = '#a5cf55'; c.beginPath(); c.moveTo(-.5, .12); c.quadraticCurveTo(0, .3, .5, .06); c.lineTo(.5, .5); c.lineTo(-.5, .5); c.fill();
      c.restore();
    } },
    egg: { name: 'Fried egg', icon: '🍳', inside: '#fff1c4', crumbs: ['#fffaf0', '#ffb51c', '#ecd9b4'], eyes: [.22, -.02], draw(c) {
      wobble(c, .93, .055, 5, '#e2c796', .4); wobble(c, .88, .055, 5, '#fffaf0', .4);
      disc(c, .02, .05, .47, '#f39a12'); disc(c, 0, 0, .46, '#ffb921');
    } },
  };

  // A snack on its own canvas, so bites can be cut out of it
  function snack(food, px) {
    const cv = document.createElement('canvas'), size = Math.ceil(px * 2.12), c = cv.getContext('2d');
    cv.width = cv.height = size;
    c.translate(size / 2, size / 2); c.scale(px, px);
    FOOD[food].draw(c);
    c.globalCompositeOperation = 'source-atop';                 // light from the top left, shade at the bottom right
    c.fillStyle = 'rgba(60,10,40,.2)'; c.beginPath(); c.arc(0, 0, 1.2, 0, TAU); c.arc(-.16, -.18, 1.02, 0, TAU, true); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = .07; c.lineCap = 'round';
    c.beginPath(); c.arc(0, 0, .84, Math.PI * 1.08, Math.PI * 1.36); c.stroke();
    c.beginPath(); c.arc(0, 0, .84, Math.PI * 1.42, Math.PI * 1.46); c.stroke();
    return { cv, c, px, food, done: 0 };
  }
  // Cut the bites the snack does not have yet
  function chew(s, bites, perLap) {
    for (; s.done < bites.length; s.done++) {
      const a = bites[s.done], deep = s.done >= perLap;
      const at = deep ? .36 : .92, r = deep ? .46 : .33, x = Math.cos(a) * at, y = Math.sin(a) * at;
      s.c.globalCompositeOperation = 'source-atop'; disc(s.c, x, y, r + .06, FOOD[s.food].inside);
      s.c.globalCompositeOperation = 'destination-out';
      disc(s.c, x, y, r, '#000');
      for (let i = -1; i < 2; i++) disc(s.c, Math.cos(a + i * .3) * (at - r * .82), Math.sin(a + i * .3) * (at - r * .82), .1, '#000');   // tooth marks
    }
  }

  // The worried face of a snack. fear 0..1, look: direction of the comet
  function face(c, x, y, R, food, fear, look, blink) {
    const [ex, ey] = FOOD[food].eyes, r = R * (.13 + .05 * fear);
    for (const s of [-1, 1]) {
      const px = x + s * ex * R, py = y + ey * R;
      if (blink) { c.strokeStyle = '#2b1420'; c.lineWidth = R * .05; c.lineCap = 'round'; c.beginPath(); c.moveTo(px - r * .8, py); c.lineTo(px + r * .8, py); c.stroke(); continue; }
      disc(c, px, py, r * 1.14, '#2b1420'); disc(c, px, py, r, '#fff');
      disc(c, px + Math.cos(look) * r * .42, py + Math.sin(look) * r * .42, r * (.58 - .16 * fear), '#2b1420');
    }
    if (food === 'donut') return;
    c.fillStyle = '#2b1420'; c.strokeStyle = '#2b1420'; c.lineWidth = R * .05; c.lineCap = 'round'; c.beginPath();
    if (fear > .12) { c.ellipse(x, y + R * (.24 + .03 * fear), R * .08, R * (.05 + .1 * fear), 0, 0, TAU); c.fill(); }
    else { c.arc(x, y + R * .15, R * .1, .25, Math.PI - .25); c.stroke(); }
  }

  const SKINS = [
    { id: 'milk', name: 'Milk', need: 0, head: '#fff3d4', shade: '#f0cf98', tail: ['#ffd23f', '#fff3d4'] },
    { id: 'mint', name: 'Mint', need: 10, head: '#c5f5dd', shade: '#7fd6b4', tail: ['#fff6e0', '#4fc9a4'] },
    { id: 'berry', name: 'Blueberry', need: 30, head: '#a9b8ff', shade: '#6f7fe0', tail: ['#ff86ad', '#a9b8ff'] },
    { id: 'chili', name: 'Chili', need: 60, head: '#ff6a4d', shade: '#cf3a2a', tail: ['#ffd23f', '#ff6a4d'] },
    { id: 'choco', name: 'Chocolate', need: 120, head: '#a8683f', shade: '#7a4526', tail: ['#ff86ad', '#ffe6b0'] },
  ];

  // heading: direction of flight; side: 1 or -1, the side its mouth is on; mouth 0..1
  function comet(c, x, y, r, heading, side, mouth, skin) {
    c.save(); c.translate(x, y); c.rotate(heading); c.scale(r, r * side);
    c.fillStyle = skin.tail[0]; c.beginPath(); c.moveTo(-.2, -1.02);
    c.quadraticCurveTo(-1.1, -1.05, -1.75, -.62); c.quadraticCurveTo(-1.3, -.55, -1.2, -.35);
    c.quadraticCurveTo(-1.8, -.2, -2.15, .1); c.quadraticCurveTo(-1.5, .15, -1.2, .35);
    c.quadraticCurveTo(-1.4, .6, -1.7, .8); c.quadraticCurveTo(-1, 1.05, -.2, 1.02); c.fill();
    disc(c, 0, 0, 1, skin.shade);
    c.save(); c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.clip(); disc(c, .1, -.14, .98, skin.head); c.restore();
    c.fillStyle = 'rgba(255,90,110,.45)'; c.beginPath(); c.ellipse(-.22, .3, .2, .13, 0, 0, TAU); c.fill();
    for (const ex of [.12, .66]) { disc(c, ex, -.26, .25, '#fff'); disc(c, ex + .08, -.2, .15, '#2b1420'); disc(c, ex + .03, -.27, .05, '#fff'); }
    const m = .1 + mouth * .34;
    c.save(); c.translate(.38, .42); c.rotate(-.25);
    c.fillStyle = '#7a1230'; c.beginPath(); c.ellipse(0, 0, .3, m, 0, 0, TAU); c.fill();
    if (mouth > .3) {
      c.beginPath(); c.ellipse(0, 0, .3, m, 0, 0, TAU); c.clip();
      c.fillStyle = '#fff'; c.fillRect(-.3, -m, .6, m * .45); disc(c, 0, m * .95, .2, '#ff6b81');
    }
    c.restore(); c.restore();
  }

  function cherry(c, x, y, r, t) {
    c.save(); c.translate(x, y + Math.sin(t * 3 + x) * 2); c.rotate(Math.sin(t * 2 + y) * .12);
    c.strokeStyle = '#3f7a2f'; c.lineWidth = r * .22; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-r * .55, r * .3); c.quadraticCurveTo(-r * .3, -r * .8, r * .3, -r * 1.25); c.quadraticCurveTo(r * .55, -r * .6, r * .65, r * .35); c.stroke();
    c.fillStyle = '#5da03f'; c.beginPath(); c.moveTo(r * .3, -r * 1.25); c.quadraticCurveTo(r * 1.2, -r * 1.7, r * 1.4, -r * .9); c.quadraticCurveTo(r * .8, -r * .75, r * .3, -r * 1.25); c.fill();
    for (const [px, py] of [[-.6, .45], [.65, .55]]) { disc(c, px * r, py * r, r * .66, '#a90f33'); disc(c, (px - .06) * r, (py - .08) * r, r * .56, '#e2224b'); disc(c, (px - .22) * r, (py - .26) * r, r * .14, '#ffc2cc'); }
    c.restore();
  }

  function chili(c, x, y, r, t) {
    c.save(); c.translate(x, y); c.rotate(Math.sin(t * 5) * .25); c.scale(r, r);
    c.fillStyle = '#a3120f'; c.strokeStyle = '#fff6e0'; c.lineWidth = .62; c.lineJoin = 'round';   // pale rim: seen on every sky
    c.beginPath(); c.moveTo(-1.1, -.55); c.bezierCurveTo(-.9, .75, .45, 1.15, 1.75, .3); c.bezierCurveTo(.75, .35, .15, -.05, -.1, -.65); c.closePath(); c.stroke(); c.fill();
    c.fillStyle = '#f0301f'; c.beginPath(); c.moveTo(-1.02, -.55); c.bezierCurveTo(-.75, .45, .4, .85, 1.75, .3); c.bezierCurveTo(.75, .3, .15, -.1, -.14, -.65); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,220,200,.75)'; c.lineWidth = .13; c.lineCap = 'round'; c.beginPath(); c.moveTo(-.68, -.25); c.quadraticCurveTo(-.45, .2, .02, .4); c.stroke();
    c.fillStyle = '#4f9a3a'; c.beginPath(); c.ellipse(-.6, -.62, .56, .24, .05, 0, TAU); c.fill();
    c.strokeStyle = '#4f9a3a'; c.lineWidth = .22; c.beginPath(); c.moveTo(-.6, -.7); c.quadraticCurveTo(-.75, -1.05, -.4, -1.3); c.stroke();
    c.strokeStyle = '#3a0a0a'; c.lineWidth = .13; c.beginPath(); c.moveTo(-.52, -.1); c.lineTo(-.2, .08); c.moveTo(.28, .18); c.lineTo(.02, .14); c.stroke();
    c.restore();
  }

  return { FOOD, SKINS, snack, chew, face, comet, cherry, chili, disc, pill };
})();
