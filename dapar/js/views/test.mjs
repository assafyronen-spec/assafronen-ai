// Test mode: intro card, timed question screens, break cards. The session is pure; this view owns the timer.
import { SECTIONS } from '../config.mjs';
import { randomSeed } from '../rng.mjs';
import { createSession } from '../test-session.mjs';
import { el, appendStem } from './question-dom.mjs';
import { personBar, practicingName, ownerOf } from './person-bar.mjs';

const EXAMPLES = {
  instructions: 'You get a few numbers and a rule. Work out what the rule tells you to mark.',
  'figural-analogy': 'Shape A changes into shape B. Pick the option that changes shape C the same way.',
  matrix: 'Find the rule across the grid and pick the missing cell.',
  quant: 'Short word problems. No calculator: the numbers are chosen so you can do them in your head.',
};

const UNLOAD_TEXT = 'Your test is still running. If you go now, this run is not saved.';

let session = null;
let rootEl = null;
let ctxRef = null;
let timerId = null;
let timerEl = null;
let screen = null; // { phase, sectionIndex, questionIndex } last rendered
let optionButtons = [];
let nextButton = null;
let finished = false;
let ownerId = null; // person id captured when the test view opened; null for a guest

/** Whether the person saw this question: answered, or on screen when time ran out. */
function wasShown(r) {
  if (r.selected !== null && r.selected !== undefined) return true;
  return typeof r.shown === 'boolean' ? r.shown : r.seconds > 0;
}

/**
 * One logged answer per question the person saw (expired ones as wrong), oldest first.
 * Each gets its own timestamp, ending at now, so an import can tell them apart. Pure.
 */
export function answersFromRun(run, now) {
  const seen = run.review.filter(wasShown);
  const n = seen.length;
  return seen.map((r, i) => ({ t: now - (n - 1 - i), type: r.question.type, level: r.question.level, correct: r.correct === true, mode: 'test' }));
}

function onBeforeUnload(event) {
  event.preventDefault();
  event.returnValue = UNLOAD_TEXT;
  return UNLOAD_TEXT;
}
function guardUnload(on) {
  window.removeEventListener('beforeunload', onBeforeUnload);
  if (on) window.addEventListener('beforeunload', onBeforeUnload);
}

export function render(root, ctx) {
  if (practicingName(ctx) === null) {
    ctx.replace('#picker');
    return;
  }
  // Answers go to whoever was practicing when the test started, even if another tab switches.
  ownerId = ownerOf(ctx);
  const bar = personBar(ctx);
  if (bar) root.append(bar);
  // Question screens rebuild only this stage, so the bar above stays.
  rootEl = el('div', 'test-stage');
  root.append(rootEl);
  ctxRef = ctx;
  finished = false;
  session = createSession(randomSeed());
  screen = null;
  update();
  timerId = setInterval(onTick, 250);
}

/** False while a run is in progress (a question or a break card is showing). */
export function canLeave() {
  if (!session || finished) return true;
  const phase = session.state().phase;
  return phase !== 'question' && phase !== 'break';
}

export function unmount() {
  if (timerId !== null) clearInterval(timerId);
  timerId = null;
  guardUnload(false);
  session = null;
  rootEl = null;
  ownerId = null;
  timerEl = null;
  optionButtons = [];
  nextButton = null;
}

export function onKey(key, event) {
  if (!session || finished) return;
  const target = event && event.target;
  const onControl = target && typeof target.closest === 'function' && target.closest('button, a');
  const st = session.state();
  if (/^[1-9]$/.test(key)) {
    if (st.phase !== 'question') return;
    const i = Number(key) - 1;
    if (i < st.question.options.length) choose(i);
    return;
  }
  if (key === 'Enter') {
    if (onControl) return; // the button's own click handles it
    if (st.phase === 'question') { if (st.selected !== null) advance(); }
    else if (st.phase === 'intro' || st.phase === 'break') start();
  }
}

function onTick() {
  if (!session) return;
  const before = session.state();
  if (before.phase !== 'question') return;
  session.tick();
  if (session.state().phase !== before.phase) update();
  else renderTimer();
}

function start() { session.startSection(); update(); }
function advance() { session.confirm(); update(); }
function choose(i) {
  session.select(i);
  const sel = session.state().selected;
  optionButtons.forEach((b, j) => {
    b.classList.toggle('selected', j === sel);
    b.setAttribute('aria-pressed', String(j === sel));
  });
  if (nextButton) {
    nextButton.disabled = sel === null;
    if (sel !== null) nextButton.focus({ preventScroll: true });
  }
}

/** Re-render when the phase or question changes; keep the DOM otherwise. */
function update() {
  const st = session.state();
  if (st.phase === 'done') { finish(); return; }
  guardUnload(st.phase === 'question' || st.phase === 'break');
  const same = screen && screen.phase === st.phase && screen.sectionIndex === st.sectionIndex && screen.questionIndex === st.questionIndex;
  if (same) return;
  screen = { phase: st.phase, sectionIndex: st.sectionIndex, questionIndex: st.questionIndex };
  rootEl.replaceChildren();
  timerEl = null;
  optionButtons = [];
  nextButton = null;
  if (st.phase === 'question') renderQuestion(st);
  else renderCard(st);
  window.scrollTo(0, 0);
}

function finish() {
  if (finished) return;
  finished = true;
  guardUnload(false);
  if (timerId !== null) clearInterval(timerId);
  timerId = null;
  const run = session.result();
  const { review, ...saved } = run;
  if (ownerId) {
    // A no-op when that person was removed meanwhile.
    ctxRef.profiles.addTest(ownerId, saved);
    ctxRef.profiles.record(ownerId, answersFromRun(run, Date.now()));
  } else if (ctxRef.guest) {
    ctxRef.history.add(saved);
  }
  ctxRef.lastResult = run;
  ctxRef.navigate('#results');
}

function renderCard(st) {
  const sec = SECTIONS[st.sectionIndex];
  const card = el('section', 'card');
  if (st.phase === 'break') {
    card.append(el('p', 'meta', `Section ${st.sectionIndex} of ${SECTIONS.length} is done. Take a breath before the next one.`));
  }
  const h = el('h2', null, `Section ${st.sectionIndex + 1} of ${SECTIONS.length}: ${sec.title}`);
  h.tabIndex = -1;
  card.append(
    h,
    el('p', null, `${sec.count} questions, ${sec.minutes} minutes.`),
    el('p', 'example', EXAMPLES[sec.id]),
    el('p', 'meta', `Keys: 1 to ${sec.options} pick an option, Enter goes to the next question.`),
  );
  const b = el('button', 'btn-primary', st.phase === 'intro' ? 'Start the test' : 'Start the section');
  b.type = 'button';
  b.addEventListener('click', start);
  card.append(b);
  rootEl.append(card);
  b.focus({ preventScroll: true });
}

function renderQuestion(st) {
  const sec = SECTIONS[st.sectionIndex];
  const q = st.question;

  const head = el('div', 'test-head');
  head.append(
    el('span', 'section-title', sec.title),
    el('span', 'progress', `${st.questionIndex + 1} / ${sec.count}`),
  );
  timerEl = el('span', 'timer');
  timerEl.setAttribute('role', 'timer');
  head.append(timerEl);
  renderTimer();

  const body = el('div', 'question');
  body.tabIndex = -1;
  body.setAttribute('aria-label', `Question ${st.questionIndex + 1} of ${sec.count}`);
  appendStem(body, q);

  const opts = el('div', `options ${q.optionKind === 'svg' ? 'options-svg' : 'options-text'}`);
  opts.setAttribute('role', 'group');
  opts.setAttribute('aria-label', 'Options');
  q.options.forEach((o, i) => {
    const b = el('button', 'option');
    b.type = 'button';
    b.setAttribute('aria-pressed', 'false');
    const key = el('span', 'key', String(i + 1));
    key.setAttribute('aria-hidden', 'true');
    b.append(key);
    if (q.optionKind === 'svg') {
      const pic = el('span', 'pic');
      pic.innerHTML = o; // trusted SVG markup from our own renderer
      b.append(pic, el('span', 'visually-hidden', `Option ${i + 1}`));
    } else {
      b.append(el('span', 'text', o));
    }
    b.addEventListener('click', () => choose(i));
    optionButtons.push(b);
    opts.append(b);
  });
  body.append(opts);

  nextButton = el('button', 'btn-primary next', st.questionIndex + 1 < sec.count ? 'Next' : 'Finish section');
  nextButton.type = 'button';
  nextButton.disabled = true;
  nextButton.addEventListener('click', () => { if (session && session.state().selected !== null) advance(); });

  rootEl.append(head, body, nextButton);
  body.focus({ preventScroll: true });
}

function renderTimer() {
  if (!timerEl || !session) return;
  const ms = session.state().remainingMs;
  const total = Math.max(0, Math.ceil(ms / 1000));
  const mm = String(Math.floor(total / 60)).padStart(2, '0');
  const ss = String(total % 60).padStart(2, '0');
  const low = ms < 60000;
  timerEl.classList.toggle('low', low);
  const text = `${mm}:${ss}`;
  if (timerEl.dataset.text === text) return;
  timerEl.dataset.text = text;
  timerEl.replaceChildren(document.createTextNode(text));
  if (low) timerEl.append(el('span', 'visually-hidden', ' under a minute'));
}
