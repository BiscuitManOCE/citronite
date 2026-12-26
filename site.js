const $ = (s) => document.querySelector(s), $$ = (s) => document.querySelectorAll(s);
const clamp = (v) => Math.min(1, Math.max(0, v)), out = (t) => 1 - (1 - t) ** 3;
const root = document.documentElement, motion = root.classList.contains('mo');
const small = matchMedia('(max-width:700px),(max-width:900px) and (orientation:portrait),(max-height:520px)'); // phones and upright tablets, same as in site.css
const INSTALLER = 'https://github.com/BiscuitManOCE/citronite/releases/latest/download/Citronite-Setup.exe';

/** On small screens a story takes one screen: Back, Next or a swipe instead of scrolling. set(n) shows step n. */
function stepper(host, count, set, last) {
  const nav = document.createElement('div'); let n = 0;
  nav.className = 'stepper'; nav.innerHTML = `<button>Back</button><span role="img"></span><button class="btn s">Next</button>`;
  const [back, dots, next] = nav.children; dots.innerHTML = '<i></i>'.repeat(count); host.insertBefore(nav, host.querySelector('.real'));
  const to = (i) => {
    n = Math.min(count - 1, Math.max(0, i)); set(n); back.style.visibility = n ? '' : 'hidden'; next.textContent = n < count - 1 ? 'Next' : last[0];
    dots.setAttribute('aria-label', `Step ${n + 1} of ${count}`); [...dots.children].forEach((d, j) => d.classList.toggle('on', j === n));
  };
  back.addEventListener('click', () => to(n - 1)); next.addEventListener('click', () => (n < count - 1 ? to(n + 1) : last[1](to)));
  let from = null;
  host.addEventListener('touchstart', (e) => { from = e.touches.length === 1 && !e.target.closest('input,.turn') ? e.touches[0] : null; }, { passive: true });
  host.addEventListener('touchend', (e) => { if (!from || !small.matches) return; const t = e.changedTouches[0], dx = t.clientX - from.clientX; if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(t.clientY - from.clientY)) to(n - Math.sign(dx)); });
  to(0);
}

// Home: hero drift, and the dock building itself. Both only follow the scroll position.
const world = $('.world'), runner = $('.runner');
const ROW = [2, 1, 0, 1, 2, 3, 4, 3];
/** Puts Rook's feet at x, y (the dock is 1280 by 720). dir: 0 = right, then clockwise. frame: 0 to 7 running, 8 standing. */
function place(x, y, dir, frame) {
  Object.assign(runner, { x, y }); runner.style.setProperty('--fx', x); runner.style.setProperty('--fy', y); runner.style.zIndex = Math.round(y);
  runner.firstChild.style.cssText = `background-position:${frame / 8 * 100}% ${ROW[dir] * 25}%;transform:scaleX(${dir > 2 && dir < 6 ? -1 : 1})`;
}
if (world && motion) {
  const pin = $('.pin'), cards = $$('.board .card');
  const steps = [['.walls', '#t1', 0.08], ['.scene .cover', '#t2', 0.2], ['.hazard', '#t3', 0.3], ['.post', null, 0.4]].flatMap(([a, b, at]) => [...$$(a), ...(b ? [$(b)] : [])].map((e, i) => [e, at + i * 0.012]));
  let rest, built = 0; // built: how much of the dock is up on small screens, where it builds itself instead of following the scroll
  const draw = () => {
    const y = scrollY, p = small.matches ? built : clamp((y - world.offsetTop) / (world.offsetHeight - pin.offsetHeight) / 0.85);
    cards.forEach((c) => { c.style.transform = `translateY(${-y * (c.dataset.d - 1) * 0.09}px)`; });
    $('.links').style.opacity = clamp(1 - y / 420);
    world.style.setProperty('--o', small.matches ? 1 : out(clamp(clamp((y - world.offsetTop + 500) / 500) * 0.35 + p * 2.6)));
    for (const [e, at] of steps) e.style.setProperty('--k', out(clamp((p - at) / 0.16)));
    world.style.setProperty('--c', small.matches ? 1 : clamp((p - 0.1) / 0.1));
    $('.water').style.transform = `translateY(${(p - 0.5) * -60}px)`;
    if (world.classList.contains('playing')) return;
    const from = 452, to = 740, x = from + (to - from) * clamp((p - 0.5) / 0.5);
    runner.style.setProperty('--s', clamp((p - 0.47) / 0.08));
    place(x, x / 2 + 15, 1, x >= to ? 8 : Math.floor(x / 13) % 8);
    clearTimeout(rest); rest = setTimeout(() => { if (!world.classList.contains('playing')) place(x, x / 2 + 15, 1, 8); }, 140); // stands when you stop scrolling
  };
  addEventListener('scroll', draw, { passive: true });
  addEventListener('resize', draw);
  draw();
  const seen = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    seen.disconnect(); const t0 = performance.now(), up = (now) => { built = clamp((now - t0) / 2600); draw(); if (built < 1) requestAnimationFrame(up); }; requestAnimationFrame(up);
  }, { threshold: 0.4 });
  seen.observe(world);
} else if (world) { const x = 740; place(x, x / 2 + 15, 1, 8); }
$$('.fig .seg button').forEach((b) => b.addEventListener('click', () => {
  b.closest('.fig').style.setProperty('--j', b.className === 'd' ? 0 : 1);
  for (const o of b.parentNode.children) o.setAttribute('aria-pressed', o === b);
}));

// Home: switch between boards for other kinds of project
const kinds = [...$$('.kindof button')];
const showKind = (k, by) => kinds.forEach((b) => { const on = b.value === k, el = $(`#b-${b.value}`); b.setAttribute('aria-pressed', on); el.hidden = !on; el.classList.toggle('in', on && by); });
if (kinds.length) showKind(kinds[0].value);
kinds.forEach((b) => b.addEventListener('click', () => showKind(b.value, true)));

// Home: the example board gets built, one step per piece of text
const view = $('.view');
if (view) {
  const space = $('.space'), tale = [...$$('.tale article')], takes = [...$$('.take')], heavy = $('.fig'), clock = $('#clock');
  let step = 0, demo;
  const aim = () => {
    const [x, y, w, h] = (small.matches || view.clientHeight < 460 ? tale[step].dataset.m : tale[step].dataset.cam).split(' ').map(Number);
    const top = small.matches ? 44 : 56, k = Math.min(view.clientWidth / w, (view.clientHeight - top) / h, 1.5);
    space.style.transform = `translate(${(view.clientWidth - w * k) / 2 - x * k}px,${top + (view.clientHeight - top - h * k) / 2 - y * k}px) scale(${k})`;
  };
  const pick = (i, by) => {
    takes.forEach((c, n) => { c.classList.toggle('yes', n === i); c.classList.toggle('no', n !== i); c.setAttribute('aria-pressed', n === i); });
    if (by) $('.reply').textContent = i ? 'Approved. The example went with the first one, so the rest of the board follows that.' : "Approved. It's locked now, so your AI can't change it.";
  };
  const tide = (t) => { // seconds into the plan's 120-second tide, to one of the 12 drawn frames
    const f = t < 85 ? 0 : t < 95 ? 2 : t < 99 ? 3 + Math.min(2, Math.floor((t - 95) / 1.4)) : t < 112 ? 7 : 9 + Math.min(2, Math.floor((t - 112) / 2.7));
    clock.value = t; clock.nextElementSibling.value = `${Math.round(t)} s`;
    $('.space .tide').style.backgroundPosition = `${f / 11 * 100}% 0`;
    [...$('.times').children].forEach((li, i) => li.classList.toggle('on', i === (t < 85 ? 0 : t < 95 ? 1 : 2)));
  };
  const go = (n) => {
    step = n; clearInterval(demo); aim(); tale.forEach((a, i) => a.classList.toggle('now', i === n));
    for (const e of $$('.space [data-s]')) { const at = +e.dataset.s; e.classList.toggle('off', at > n + 1); if (e.matches('.card')) e.inert = at !== n + 1; }
    const count = $$('.space .card:not(.off)').length; $('#count').textContent = `${count} cards`;
    if (n > 0 && !$('.take.yes')) pick(0);
    if (n === 5 && motion && !clock.dataset.used) { let t = 66; demo = setInterval(() => { t += 1; tide(t); if (t >= 120) clearInterval(demo); }, 110); }
  };
  takes.forEach((c, i) => c.addEventListener('click', () => pick(i, true)));
  $$('.part').forEach((b) => b.addEventListener('click', () => {
    $$('.part').forEach((o) => { const on = o === b && o.getAttribute('aria-pressed') !== 'true'; o.setAttribute('aria-pressed', on); $('#' + o.dataset.h).classList.toggle('on', on); });
  }));
  clock.addEventListener('input', () => { clock.dataset.used = 1; clearInterval(demo); tide(+clock.value); });
  heavy.style.setProperty('--j', 0); $('.fig .d').setAttribute('aria-pressed', true); $('.fig .r').setAttribute('aria-pressed', false);
  tide(0);
  const follow = () => { // the text nearest the reading line decides the step
    if (small.matches) return;
    const line = innerHeight * 0.55, n = Math.max(0, tale.findLastIndex((a) => a.getBoundingClientRect().top < line));
    if (n !== step) go(n);
  };
  addEventListener('scroll', follow, { passive: true });
  new ResizeObserver(aim).observe(view);
  stepper($('.tour'), tale.length, go, ['Play it', () => world.scrollIntoView({ behavior: motion ? 'smooth' : 'auto' })]);
  follow(); small.addEventListener('change', () => { aim(); follow(); });
}

// Features: the plan arrives a step at a time, once. Clicking a step shows the board at that point.
const plan = $('.plan');
if (plan) {
  const steps = [...$$('.ask button')];
  let timer;
  const show = (n) => {
    $$('.sheet [data-s]').forEach((e) => e.classList.toggle('off', e.dataset.s > n));
    $$('.sheet .card').forEach((c) => c.classList.toggle('now', +c.dataset.s === n || !!c.querySelector(`[data-s="${n}"]`)));
    steps.forEach((b, i) => (i === n - 1 ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  };
  const play = (n) => { show(n); if (n < steps.length) timer = setTimeout(play, 1500, n + 1); };
  steps.forEach((b, i) => b.addEventListener('click', () => { clearTimeout(timer); seen.disconnect(); show(i + 1); }));
  const seen = new IntersectionObserver(([e]) => { if (e.isIntersecting) { seen.disconnect(); timer = setTimeout(play, 700, 2); } }, { rootMargin: '0px 0px -45% 0px' });
  if (motion || small.matches) { stepper(plan, steps.length, (i) => { clearTimeout(timer); show(i + 1); }, ['Again', (to) => to(0)]); if (!small.matches) seen.observe($('.sheet')); }
}

// Rook faces the cursor, or turns under a dragging finger
const rook = $('.turn i');
if (rook) {
  let angle = 34, from = null;
  const face = (a) => { angle = a; const n = Math.round((((a % 360) + 360) % 360) / 11.25) % 32; rook.style.backgroundPosition = `${(n % 8) / 7 * 100}% ${Math.floor(n / 8) / 3 * 100}%`; };
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') { if (from) face(from.a + (e.clientX - from.x) * 0.9); return; }
    const r = rook.getBoundingClientRect();
    face((Math.atan2(e.clientX - r.x - r.width / 2, (e.clientY - r.y - r.height * 0.43) / 0.62) * 180) / Math.PI);
  });
  rook.parentNode.addEventListener('pointerdown', (e) => { from = { x: e.clientX, a: angle }; });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { from = null; });
  const speed = $('#fps');
  speed.addEventListener('input', () => { $('.anim .run').style.animationDuration = `${8 / speed.value}s`; speed.nextElementSibling.value = `${speed.value} fps`; });
}
$$('.pal button').forEach((b) => b.addEventListener('click', async () => {
  const s = b.querySelector('span');
  try { await navigator.clipboard.writeText(b.value); s.textContent = 'Copied'; } catch { s.textContent = "Couldn't copy"; }
  setTimeout(() => { s.textContent = b.value; }, 1200);
}));

// Every page: a button back to the top, once you're a screen down. It steps aside for the game and for anything clickable it would cover.
const up = document.createElement('button');
up.className = 'up'; up.title = 'Back to top'; up.setAttribute('aria-label', 'Back to top');
up.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
up.addEventListener('click', () => { $('.logo').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: motion ? 'smooth' : 'auto' }); });
document.body.append(up);
const showUp = () => {
  const u = up.getBoundingClientRect(), covers = (e) => {
    const r = e.getBoundingClientRect();
    return r.width && r.right > u.left - 8 && r.left < u.right + 8 && r.bottom > u.top - 8 && r.top < u.bottom + 8;
  };
  up.classList.toggle('on', scrollY > innerHeight && !$('.playing') && ![...$$('.stepper,.cap,main :is(a,button,input),footer a')].some(covers));
};
for (const t of ['scroll', 'resize']) addEventListener(t, showUp, { passive: true });
if (world) new MutationObserver(showUp).observe(world, { attributeFilter: ['class'] }); // the game starts and stops without a scroll
showUp();

// Download. A phone can't run the installer, so there the button shares the page instead.
const phone = matchMedia('(pointer:coarse)').matches && !/Windows/.test(navigator.userAgent), page = new URL('download.html', location.href).href;
if (phone) {
  $$('.get').forEach((b) => {
    b.textContent = 'Send the link to your PC';
    b.href = `mailto:?subject=Citronite&body=${encodeURIComponent(page)}`; // used if this browser has no share sheet
    if (navigator.share) b.addEventListener('click', (e) => { e.preventDefault(); navigator.share({ title: 'Citronite for Windows', url: page }).catch(() => {}); });
  });
} else if ($('.dl')) {
  const started = () => {
    $('#note').innerHTML = `Your download has started. If it hasn't, <a href="${INSTALLER}">use this link</a>.`;
    $('.steps').scrollIntoView({ behavior: motion ? 'smooth' : 'auto' });
  };
  $('.dl .get').addEventListener('click', started);
  if (new URLSearchParams(location.search).has('start')) {
    history.replaceState(null, '', location.pathname); // so a refresh doesn't download it again
    location.href = INSTALLER;
    started();
  }
}
