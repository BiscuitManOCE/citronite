// Home: the dock is playable. Power cells buy time, and the time left is how far the water stays away.
const CARDS = {
  start: ['Dry Harbour', 'Bright, open ground so threats stand out.'],
  cell: ['Yellow is never decoration', 'Players learn that yellow means pick this up.'],
  siren: ['Never flood without a warning', 'Siren and foam first, every time.'],
  wade: ['Rising tide, the plan', 'Rook moves at half speed in the water.'],
  wash: ['Rising tide, the plan', 'Pickups wash up on the nearest dry tile.'],
  walls: ['Container', 'Blocks movement and shots.'],
  cover: ['Crate', 'Waist high cover.'],
};
const FULL = 12, WALL = 62, DEEP = 2.9, PACE = 270; // seconds on a full clock, height of the dock's side, tiles covered when time is up, Rook's speed
const gain = (got) => (got < 8 ? 2 : got < 20 ? 1.5 : 1), drain = (got) => 1 + got / 50, onDock = (got) => (got < 5 ? 3 : got < 15 ? 2 : 1); // it gets harder as you collect
const scene = $('.scene'), hud = $('.hud'), KEYS = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };

// The dock is 9 by 7 tiles: u counts up and left from the front corner, v up and right. The props come from design/art/scene.py.
const NU = 9, NV = 7, spot = (u, v) => [704 + (v - u) * 64, 640 - (u + v) * 32];
const tile = (x, y) => { const a = (x - 704) / 64, b = (640 - y) / 32; return [(b - a) / 2, (b + a) / 2]; };
const inward = (u, v) => Math.min(u, v, NU - u, NV - v);
const PROPS = [...$$('.scene [data-area]')].map((el) => { const [a, b, c, d] = el.dataset.area.split(' ').map(Number); return { el, a, b, c, d, dry: el.getAttribute('src'), wet: el.getAttribute('src').replace('.webp', '-wet.webp') }; });
const hit = (u, v, r = 0.27) => PROPS.find((p) => u > p.a - r && u < p.c + r && v > p.b - r && v < p.d + r);
const free = (u, v) => inward(u, v) > 0.3 && !hit(u, v);
const straight = (a, b) => { const n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.15); for (let i = 1; i <= n; i++) if (!free(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };

/** Where to head next to get from a to b: straight there, or the farthest visible step of the shortest way round */
function route(a, b) {
  if (straight(a, b)) return b;
  const S = 0.5, key = (i, j) => i * 100 + j, start = [Math.round(b[0] / S), Math.round(b[1] / S)], from = new Map([[key(...start), null]]), queue = [start];
  for (const q of queue) {
    const p = [q[0] * S, q[1] * S];
    if (Math.hypot(p[0] - a[0], p[1] - a[1]) < 1.2 && straight(a, p)) { let best = p; for (let n = from.get(key(...q)); n && straight(a, [n[0] * S, n[1] * S]); n = from.get(key(...n))) best = [n[0] * S, n[1] * S]; return best; }
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [q[0] + i, q[1] + j]; if (!from.has(key(...n)) && free(n[0] * S, n[1] * S)) { from.set(key(...n), q); queue.push(n); } }
  }
  return b;
}

let run = null; // the game in progress
let best = 0; try { best = +localStorage.getItem('best') || 0; } catch {} // storage can be blocked
const say = (k) => { if (run.card === k) return; run.card = k; const [t, n] = CARDS[k]; $('#from').innerHTML = `<b>${t}.</b> ${n}`; };
const score = () => { $('#cells').textContent = run.got; $('#best').textContent = best || run.got ? `Best ${Math.max(best, run.got)}` : ''; };

/** Draws the water. 0 is low tide, 1 has everything but the middle under it. */
function flood(k) {
  const h = WALL * (1 - clamp(k / 0.3)), i = Math.min(NV / 2, Math.max(0, (k - 0.3) / 0.7) * DEEP), at = (u, v, d = 0) => { const [x, y] = spot(u, v); return [x, y + d]; };
  const low = [at(i, NV - i, h), at(i, i, h), at(NU - i, i, h)], line = i ? [at(NU - i, NV - i), ...low] : low;
  $('.dock').style.clipPath = k ? `polygon(${[at(NU - i, NV - i), at(i, NV - i), ...low, at(NU - i, i)].map(([x, y]) => `${x / 12.8}% ${y / 7.2}%`)})` : '';
  $('.foam path').setAttribute('d', `M${line.map((p) => p.join(' ')).join('L')}${i ? 'Z' : ''}`);
  for (const p of PROPS) { const wet = i > inward((p.a + p.c) / 2, (p.b + p.d) / 2); if (wet !== !!p.on) { p.on = wet; p.el.src = wet ? p.wet : p.dry; } }
  return i;
}

/** Narrow screens show part of the dock and follow Rook */
function follow() {
  const w = scene.offsetWidth, room = Math.max(0, (w * 0.84 - innerWidth) / 2);
  run.cam = clamp((w * (0.5 - run.x / 1280) + room) / (2 * room || 1)) * 2 * room - room; scene.style.setProperty('--cam', `${run.cam}px`);
}
function put(c, u, v) { [c.x, c.y] = spot(u, v); c.u = u; c.v = v; c.el.style.setProperty('--fx', c.x); c.el.style.setProperty('--fy', c.y); c.el.style.zIndex = Math.round(c.y); }
/** A cell must be easy to see: on dry ground, not behind anything, and near enough to be on a narrow screen */
function spawn(c) {
  const reach = innerWidth / scene.offsetWidth * 1280 * 0.42, edge = run.level + 0.55;
  let pick = [0, 4.5, 2.5];
  for (let i = 0; i < 200 && pick[0] < 190; i++) {
    const u = edge + Math.random() * (NU - 2 * edge), v = edge + Math.random() * (NV - 2 * edge), [x, y] = spot(u, v), far = Math.hypot(x - run.x, (y - run.y) * 2);
    if (!free(u, v) || far < pick[0] || Math.abs(x - run.x) > reach || run.cells.some((o) => o !== c && Math.hypot(x - o.x, (y - o.y) * 2) < 150)) continue;
    if (PROPS.some((p) => { const [px, py] = spot(p.a, p.b); return p.a < 8 && p.b < 5 && Math.abs(x - px) < 75 && y < py && y > py - 105; })) continue;
    pick = [far, u, v]; // the first one a good run away, or else the farthest
  }
  put(c, pick[1], pick[2]);
}
function add() { const el = new Image(); el.src = 'a/cell.webp'; el.alt = ''; el.className = 'cell'; scene.append(el); const c = { el }; spawn(c); run.cells.push(c); }

function start() {
  stop();
  PROPS.forEach((p) => { new Image().src = p.wet; });
  $$('.drop,.tag').forEach((e) => e.style.setProperty('--k', 1)); runner.style.setProperty('--s', 1);
  world.classList.add('playing'); $('.ready').hidden = true; $('.live').hidden = hud.hidden = false;
  if (Math.abs(world.getBoundingClientRect().bottom - innerHeight) > innerHeight * 0.1) scrollTo({ top: world.offsetTop + world.offsetHeight - innerHeight, behavior: 'instant' });
  const [x, y] = spot(4.5, 2.2), now = performance.now();
  run = { x, y, dir: 1, dist: 0, left: FULL, shown: 0, level: 0, got: 0, held: new Set(), to: null, cells: [], last: now };
  follow(); for (let i = 0; i < onDock(0); i++) add();
  say('start'); score(); scene.tabIndex = -1; scene.focus({ preventScroll: true });
  run.id = requestAnimationFrame(tick);
}
function stop(lost) {
  if (!run) return;
  const { got } = run, record = got > best; cancelAnimationFrame(run.id); run.cells.forEach((c) => c.el.remove());
  if (record) { best = got; try { localStorage.setItem('best', best); } catch {} }
  flood(0); $('.foam').classList.remove('on'); runner.classList.remove('wet'); place(run.x, run.y, run.dir, 8);
  if (lost) { $('#over').textContent = `${got} ${got === 1 ? 'cell' : 'cells'}`; $('#result').textContent = record && got ? "That's your best so far. Change a rule on the board, ask again, and the game changes with it." : `The tide got you. Your best is ${best}.`; }
  scene.style.removeProperty('--cam'); $('#start').textContent = 'Play again'; $('.ready').hidden = false; $('.live').hidden = hud.hidden = true; world.classList.remove('playing'); run = null;
  if (lost) $('#start').focus({ preventScroll: true });
}

function tick(now) {
  const dt = Math.min(0.05, (now - run.last) / 1000), r = run; r.last = now;
  // the clock is the tide
  r.left -= dt * drain(r.got); r.over = r.left <= 0 ? (r.over || 0) + dt : 0;
  if (r.over > 1.1) return stop(true);
  const want = r.over ? 1.5 : 1 - clamp(r.left / FULL); r.shown += (want - r.shown) * Math.min(1, dt * 5);
  r.level = flood(r.shown); $('.foam').classList.toggle('on', r.shown > 0.02);
  const low = r.left < 5; $('#tide').textContent = `${Math.max(0, r.left).toFixed(1)} s`; hud.classList.toggle('soon', low); hud.style.setProperty('--left', clamp(r.left / FULL)); if (low) say('siren');
  // Rook
  let [u, v] = tile(r.x, r.y); const wet = inward(u, v) < r.level;
  let gx = 0, gy = 0; for (const k of r.held) { gx += KEYS[k][0]; gy += KEYS[k][1]; }
  if (gx || gy) r.to = null; else if (r.to) { const [x, y] = spot(...route([u, v], r.to)); gx = x - r.x; gy = (y - r.y) * 2; if (Math.hypot(gx, gy) < 7) { gx = gy = 0; if (Math.hypot(u - r.to[0], v - r.to[1]) < 0.1) r.to = null; } }
  const len = Math.hypot(gx, gy), pace = PACE * (wet ? 0.5 : 1) * dt;
  if (len && !r.over) {
    const [nu, nv] = tile(r.x + gx / len * pace, r.y + gy / len * pace / 2), step = [[nu, nv], [nu, v], [u, nv]].find(([a, b]) => free(a, b)); // slides along whatever is in the way
    r.dir = (Math.round(Math.atan2(gy, gx) / (Math.PI / 4)) + 8) % 8;
    if (step) { [r.x, r.y] = spot(...step); r.dist += pace; } else { const p = hit(nu, nv); if (p) say(p.el.classList.contains('walls') ? 'walls' : 'cover'); }
  }
  runner.classList.toggle('wet', wet); if (wet) say('wade');
  place(r.x, r.y, r.dir, len && !r.over ? Math.floor(r.dist / 17) % 8 : 8); follow();
  if (!r.over) for (const c of [...r.cells]) {
    if (inward(c.u, c.v) < r.level + 0.1) { // washed inward by the water
      const e = r.level + 0.5, nu = Math.min(NU - e, Math.max(e, c.u)), nv = Math.min(NV - e, Math.max(e, c.v)); if (free(nu, nv)) put(c, nu, nv); else spawn(c); say('wash');
    }
    if (Math.hypot(c.x - r.x, (c.y - r.y) * 2) > 48) continue;
    const s = gain(r.got), plus = document.createElement('b'); plus.className = 'plus'; plus.textContent = `+${s} s`; plus.style.cssText = `left:${c.x / 12.8}%;top:${(c.y - 70) / 7.2}%`; scene.append(plus); setTimeout(() => plus.remove(), 800);
    r.got++; r.left = Math.min(FULL, r.left + s); score(); say('cell');
    if (r.cells.length > onDock(r.got)) { c.el.remove(); r.cells.splice(r.cells.indexOf(c), 1); } else { c.el.style.transition = 'none'; spawn(c); c.el.offsetWidth; c.el.style.transition = ''; }
  }
  const b = world.getBoundingClientRect(); if (b.bottom < innerHeight * 0.6 || b.top > innerHeight * 0.4) return stop(); // scrolled away
  r.id = requestAnimationFrame(tick);
}

/** Go where the pointer is. On or near a cell means the cell itself. */
function aimAt(e) {
  if (!run) return;
  const s = scene.getBoundingClientRect(), k = 1280 / s.width, x = (e.clientX - s.x) * k, y = (e.clientY - s.y) * k;
  const c = run.cells.find((c) => Math.abs(c.x - x) < 34 && y > c.y - 78 && y < c.y + 24); let [u, v] = c ? [c.u, c.v] : tile(x, y);
  u = Math.min(NU - 0.35, Math.max(0.35, u)); v = Math.min(NV - 0.35, Math.max(0.35, v));
  const p = hit(u, v); if (p) [u, v] = [[p.a - 0.3, v], [p.c + 0.3, v], [u, p.b - 0.3], [u, p.d + 0.3]].filter((q) => free(...q)).sort((a, b) => Math.hypot(a[0] - u, a[1] - v) - Math.hypot(b[0] - u, b[1] - v))[0] || tile(run.x, run.y);
  run.to = [u, v];
}
$('#start').addEventListener('click', start);
$('#stop').addEventListener('click', () => stop());
scene.addEventListener('pointerdown', aimAt);
scene.addEventListener('pointermove', (e) => { if (e.buttons) aimAt(e); });
addEventListener('keydown', (e) => {
  if (!run || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') stop(); else if (KEYS[k]) { e.preventDefault(); run.held.add(k); }
});
addEventListener('keyup', (e) => run?.held.delete(e.key.toLowerCase()));
addEventListener('blur', () => run?.held.clear());
