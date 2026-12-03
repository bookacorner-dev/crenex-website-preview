// Bounded behavioral checks for the production hero carousel; no browser or network.
// Run: node --test docs/check_strips_runtime.cjs
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'app.js'), 'utf8');
const start = app.indexOf('/* ---------- Hero: five scenes ---------- */');
const end = app.indexOf('/* ---------- Team week ---------- */', start);
assert.ok(start >= 0 && end > start, 'The production carousel block must be available');
const carouselCode = app.slice(start, end);

class Events {
  constructor() { this.handlers = new Map(); }
  addEventListener(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
  }
  emit(type, event = {}) {
    for (const fn of this.handlers.get(type) || []) fn(event);
  }
  count(type) { return this.handlers.get(type)?.size || 0; }
}

class Media extends Events {
  constructor(matches, legacy = false) {
    super(); this.matches = matches;
    if (legacy) this.addEventListener = undefined;
  }
  addListener(fn) { Events.prototype.addEventListener.call(this, 'change', fn); }
  change(matches) {
    if (this.matches === matches) return;
    this.matches = matches; this.emit('change', { matches });
  }
}

function fixture({ mobile = false, reduced = false, hidden = false, legacyMedia = false } = {}) {
  let now = 0, nextId = 0, scheduled = 0, maxPending = 0;
  const callbacks = new Map(), writes = [];
  const small = new Media(mobile, legacyMedia), motion = new Media(reduced);
  const button = {
    attrs: { 'aria-pressed': 'false' }, label: { textContent: 'Pause' },
    setAttribute(name, value) { this.attrs[name] = String(value); },
    querySelector(selector) { assert.equal(selector, 'span'); return this.label; }
  };
  const bar = { style: new Proxy({}, {
    set(target, property, value) { writes.push({ at: now, property, value }); target[property] = value; return true; }
  }) };
  const slides = Array.from({ length: 5 }, (_, index) => {
    const classes = new Set(index === 0 ? ['is-active'] : []);
    const hit = { attrs: { 'aria-pressed': String(index === 0) }, setAttribute(name, value) { this.attrs[name] = String(value); } };
    return {
      classList: {
        toggle(name, on) { if (on) classes.add(name); else classes.delete(name); },
        contains(name) { return classes.has(name); }
      },
      hit,
      querySelector(selector) { assert.equal(selector, '.strip-hit'); return hit; }
    };
  });
  const hero = new Events(); hero.connected = true;
  hero.querySelectorAll = selector => { assert.equal(selector, '.strip'); return slides; };
  hero.parentElement = { querySelector(selector) {
    if (selector === '.strips-pause') return button;
    assert.equal(selector, '.strips-progress i'); return bar;
  } };
  const document = new Events(); document.hidden = hidden;
  document.body = { contains: node => node === hero && hero.connected };
  const window = { matchMedia: query => query === '(max-width:640px)' ? small : motion };
  const context = {
    window, document, reduce: () => motion.matches, performance: { now: () => now },
    requestAnimationFrame(fn) {
      const id = nextId++; callbacks.set(id, fn); scheduled++;
      maxPending = Math.max(maxPending, callbacks.size); return id;
    },
    cancelAnimationFrame(id) { callbacks.delete(id); }
  };
  vm.createContext(context);
  vm.runInContext(carouselCode + '\nthis.carousel = { stripsMount, stripsPause, stripGo };', context);
  const api = context.carousel;
  api.stripsMount(hero);
  return {
    hero, document, small, motion, button, writes, slides,
    mount: () => api.stripsMount(hero),
    pause: value => api.stripsPause(hero, value),
    // This is the existing delegated .strip-hit sequence, unchanged in app.js.
    select: index => { api.stripsPause(hero, true); api.stripGo(hero, slides[index]); },
    hide: value => { document.hidden = value; document.emit('visibilitychange'); },
    frame(ms = 16) {
      now += ms;
      const due = [...callbacks];
      for (const [id, fn] of due) { callbacks.delete(id); fn(now); }
      return due.length;
    },
    pending: () => callbacks.size,
    scheduled: () => scheduled,
    maxPending: () => maxPending,
    active: () => slides.findIndex(slide => slide.classList.contains('is-active')),
    progress: () => parseFloat(bar.style.width || '0')
  };
}

test('desktop mounts one frame chain and repeated mount or resume events do not duplicate it', () => {
  const c = fixture();
  assert.equal(c.pending(), 1);
  c.mount(); c.document.emit('visibilitychange'); c.hero.emit('mouseleave');
  assert.equal(c.pending(), 1);
  assert.equal(c.document.count('visibilitychange'), 1);
  assert.equal(c.small.count('change'), 1);
  c.frame(3500);
  assert.equal(c.progress(), 50);
  assert.equal(c.pending(), 1);
  assert.equal(c.maxPending(), 1);
});

test('mobile mount schedules no frames and starts one period when the breakpoint changes', () => {
  const c = fixture({ mobile: true });
  assert.equal(c.pending(), 0);
  assert.equal(c.scheduled(), 0);
  assert.equal(c.frame(60000), 0);
  assert.equal(c.writes.length, 0);
  c.small.change(false);
  assert.equal(c.pending(), 1);
  c.frame(3500);
  assert.equal(c.progress(), 50);
});

test('entering mobile cancels the queued frame and returning preserves progress', () => {
  const c = fixture(); c.frame(2000);
  const progress = c.progress(), scheduled = c.scheduled();
  c.small.change(true);
  assert.equal(c.pending(), 0);
  assert.equal(c.frame(60000), 0);
  assert.equal(c.scheduled(), scheduled);
  assert.equal(c.progress(), progress);
  c.small.change(false); c.frame(4999);
  assert.equal(c.active(), 0);
  c.frame(1);
  assert.equal(c.active(), 1);
  assert.equal(c.maxPending(), 1);
});

test('explicit pause cancels even RAF id zero; Play restarts the existing seven-second period', () => {
  const c = fixture(); c.pause(true);
  assert.equal(c.pending(), 0);
  assert.equal(c.button.attrs['aria-pressed'], 'true');
  assert.equal(c.button.label.textContent, 'Play');
  c.frame(10000); c.pause(false); c.frame(3000);
  const progress = c.progress();
  c.pause(true); const scheduled = c.scheduled();
  assert.equal(c.frame(20000), 0);
  assert.equal(c.progress(), progress);
  assert.equal(c.scheduled(), scheduled);
  c.pause(false);
  assert.equal(c.button.attrs['aria-pressed'], 'false');
  assert.equal(c.button.label.textContent, 'Pause');
  assert.equal(c.pending(), 1);
  c.frame(3500); assert.equal(c.progress(), 50); assert.equal(c.active(), 0);
  c.frame(3500); assert.equal(c.active(), 1);
  assert.equal(c.maxPending(), 1);
});

for (const [enter, leave] of [['mouseenter', 'mouseleave'], ['focusin', 'focusout']]) {
  test(`${enter}/${leave} suspend without callbacks and preserve progress`, () => {
    const c = fixture(); c.frame(2000); const progress = c.progress();
    c.hero.emit(enter); const scheduled = c.scheduled();
    assert.equal(c.pending(), 0);
    assert.equal(c.frame(30000), 0);
    assert.equal(c.scheduled(), scheduled);
    assert.equal(c.progress(), progress);
    c.hero.emit(leave); c.hero.emit(leave);
    assert.equal(c.pending(), 1);
    c.frame(4999); assert.equal(c.active(), 0);
    c.frame(1); assert.equal(c.active(), 1);
    assert.equal(c.maxPending(), 1);
  });
}

test('page visibility stops the chain and resumes from the same progress', () => {
  const c = fixture(); c.frame(1000); const progress = c.progress();
  c.hide(true);
  assert.equal(c.pending(), 0);
  c.frame(60000); assert.equal(c.progress(), progress);
  c.hide(false); c.hide(false);
  assert.equal(c.pending(), 1);
  c.frame(5999); assert.equal(c.active(), 0);
  c.frame(1); assert.equal(c.active(), 1);
  const initiallyHidden = fixture({ hidden: true });
  assert.equal(initiallyHidden.pending(), 0);
  initiallyHidden.frame(30000); initiallyHidden.hide(false); initiallyHidden.frame(3500);
  assert.equal(initiallyHidden.progress(), 50);
});

test('automatic rotation advances at seven seconds, preserves ARIA and wraps after the fifth scene', () => {
  const c = fixture();
  c.frame(6999); assert.equal(c.active(), 0);
  c.frame(1); assert.equal(c.active(), 1);
  assert.equal(c.progress(), 100);
  assert.deepEqual(c.slides.map(slide => slide.hit.attrs['aria-pressed']), ['false', 'true', 'false', 'false', 'false']);
  c.frame(3500); assert.equal(c.progress(), 50);
  c.frame(3500); assert.equal(c.active(), 2);
  c.frame(7000); c.frame(7000); assert.equal(c.active(), 4);
  c.frame(7000); assert.equal(c.active(), 0);
  assert.equal(c.maxPending(), 1);
});

test('manual selection stays paused and explicit Play starts a fresh period for the selected scene', () => {
  const c = fixture(); c.frame(2000); const progress = c.progress();
  c.select(3);
  assert.equal(c.active(), 3); assert.equal(c.pending(), 0);
  assert.equal(c.button.attrs['aria-pressed'], 'true');
  assert.equal(c.progress(), progress);
  c.frame(30000); assert.equal(c.active(), 3);
  c.pause(false); c.frame(6999); assert.equal(c.active(), 3);
  c.frame(1); assert.equal(c.active(), 4);
});

test('reduced motion retains the existing initial pause and explicit Play behavior', () => {
  const c = fixture({ reduced: true });
  assert.equal(c.pending(), 0); assert.equal(c.scheduled(), 0);
  assert.equal(c.button.label.textContent, 'Play');
  c.motion.change(false); c.motion.change(true); c.frame(30000);
  assert.equal(c.pending(), 0); assert.equal(c.writes.length, 0);
  c.pause(false); assert.equal(c.pending(), 1);
  c.frame(7000); assert.equal(c.active(), 1);
  // The production carousel only reads this preference at mount; preserve that scope.
  const running = fixture(); running.motion.change(true);
  assert.equal(running.pending(), 1);
  running.frame(7000); assert.equal(running.active(), 1);
});

test('clearing one blocker does not override explicit pause or another active blocker', () => {
  const c = fixture(); c.frame(1000); c.pause(true);
  c.small.change(true); c.hero.emit('mouseenter'); c.hide(true);
  c.small.change(false); c.hero.emit('mouseleave'); c.hide(false);
  assert.equal(c.pending(), 0);
  c.pause(false); assert.equal(c.pending(), 1);
  c.small.change(true); c.pause(true); c.pause(false);
  assert.equal(c.pending(), 0);
  c.small.change(false); assert.equal(c.pending(), 1);
  assert.equal(c.maxPending(), 1);
});

for (const blocker of ['mobile', 'hover']) {
  test(`Play while blocked by ${blocker} keeps the previous progress until unblocked`, () => {
    const c = fixture(); c.frame(2000); const progress = c.progress();
    if (blocker === 'mobile') c.small.change(true); else c.hero.emit('mouseenter');
    c.pause(true); c.pause(false);
    assert.equal(c.pending(), 0);
    c.frame(30000); assert.equal(c.progress(), progress);
    if (blocker === 'mobile') c.small.change(false); else c.hero.emit('mouseleave');
    assert.equal(c.pending(), 1);
    c.frame(4999); assert.equal(c.active(), 0);
    c.frame(1); assert.equal(c.active(), 1);
    assert.equal(c.maxPending(), 1);
  });
}

test('legacy MediaQueryList change listeners resume the carousel without polling', () => {
  const c = fixture({ mobile: true, legacyMedia: true });
  assert.equal(c.pending(), 0); assert.equal(c.small.count('change'), 1);
  c.small.change(false); assert.equal(c.pending(), 1);
  c.frame(7000); assert.equal(c.active(), 1);
  c.small.change(true); assert.equal(c.pending(), 0);
});

test('a detached carousel stops its chain and cannot be restarted by visibility events', () => {
  const c = fixture(); c.hero.connected = false;
  c.frame(16);
  assert.equal(c.pending(), 0); assert.equal(c.writes.length, 0);
  c.hide(true); c.hide(false); c.small.change(true); c.small.change(false);
  assert.equal(c.pending(), 0);
});
