// Drill mode: settings bar, one question at a time, instant feedback. The driver is pure; this view owns the timer.
import { SECTIONS, LEVELS } from '../config.mjs';
import { createDrill } from '../drill.mjs';
import { el, appendStem } from './question-dom.mjs';
import { personBar, practicingName, ownerOf } from './person-bar.mjs';

let drill = null;
let rootEl = null;
let stageEl = null;
let sectionSel = null;
let levelSel = null;
let timerBox = null;
let timerEl = null;
let timerId = null;
let deadline = 0;
let frozenAt = null; // set when the answer is revealed, so the display keeps the time it stopped at
let optionButtons = [];
let checkButton = null;
let ended = false;
let ctxRef = null;
let ownerId = null; // person id captured when the drill view opened; null for a guest

/** One logged answer for a revealed drill question. Pure. */
export function answerFromDrill(state, now) {
  const q = state.question;
  return { t: now, type: q.type, level: q.level, correct: state.selected === q.correctIndex, mode: 'drill' };
}

/** Section id from `?section=` in the hash when it names a known section, else 'mixed'. */
function sectionFromHash() {
  const hash = typeof location !== 'undefined' ? location.hash : '';
  const q = hash.indexOf('?');
  if (q < 0) return 'mixed';
  const id = new URLSearchParams(hash.slice(q + 1)).get('section');
  return SECTIONS.some(s => s.id === id) ? id : 'mixed';
}

function labelled(text, control) {
  const l = el('label', 'drill-field');
  l.append(el('span', 'drill-field-label', text), control);
  return l;
}

function renderSettings(initialSection) {
  const bar = el('div', 'drill-settings');
  sectionSel = el('select');
  for (const s of SECTIONS) {
    const o = el('option', null, s.title);
    o.value = s.id;
    sectionSel.append(o);
  }
  const mixed = el('option', null, 'Mixed');
  mixed.value = 'mixed';
  sectionSel.append(mixed);
  sectionSel.value = initialSection;

  levelSel = el('select');
  const ad = el('option', null, 'Adaptive');
  ad.value = 'adaptive';
  levelSel.append(ad);
  for (let l = LEVELS.min; l <= LEVELS.max; l++) {
    const o = el('option', null, `Level ${l}`);
    o.value = String(l);
    levelSel.append(o);
  }
  levelSel.value = 'adaptive';

  timerBox = el('input');
  timerBox.type = 'checkbox';
  const timerLabel = el('label', 'drill-check');
  timerLabel.append(timerBox, el('span', null, 'Timer'));

  // Arrow keys on a closed select fire change on every step, so a settings change keeps focus on the select.
  sectionSel.addEventListener('change', () => startDrill(false));
  levelSel.addEventListener('change', () => startDrill(false));
  timerBox.addEventListener('change', () => {
    if (timerBox.checked) startTimer(); else stopTimer();
  });

  bar.append(labelled('Section', sectionSel), labelled('Difficulty', levelSel), timerLabel);
  return bar;
}

export function render(root, ctx) {
  if (practicingName(ctx) === null) {
    ctx.replace('#picker');
    return;
  }
  rootEl = root;
  ctxRef = ctx;
  // Answers go to whoever was practicing when the drill opened, even if another tab switches.
  ownerId = ownerOf(ctx);
  const bar = personBar(ctx);
  if (bar) root.append(bar);
  const h = el('h2', null, 'Drill');
  h.tabIndex = -1;
  // Questions rebuild only the stage below, so the bar and settings stay.
  root.append(h, renderSettings(sectionFromHash()));
  stageEl = el('div', 'drill-stage');
  root.append(stageEl);
  startDrill(true);
}

export function unmount() {
  stopTimer();
  drill = null;
  rootEl = null;
  ctxRef = null;
  ownerId = null;
  stageEl = null;
  sectionSel = null;
  levelSel = null;
  timerBox = null;
  timerEl = null;
  optionButtons = [];
  checkButton = null;
}

export function onKey(key, event) {
  if (!drill || ended) return;
  const target = event && event.target;
  const st = drill.state();
  if (!st.question) return;
  if (/^[1-9]$/.test(key)) {
    if (target && typeof target.closest === 'function' && target.closest('select, input')) return;
    if (st.revealed) return;
    const i = Number(key) - 1;
    if (i < st.question.options.length) choose(i);
    return;
  }
  if (key === 'Enter') {
    const onControl = target && typeof target.closest === 'function' && target.closest('button, a, select, input');
    if (onControl) return; // the control's own handler covers it
    if (!st.revealed && st.selected === null) return;
    // Focus moves to a new button while handling this key; without this its default action would click it too.
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    if (st.revealed) nextQuestion(true);
    else check();
  }
}

function startDrill(moveFocus) {
  const mode = levelSel.value === 'adaptive' ? 'adaptive' : Number(levelSel.value);
  drill = createDrill({ section: sectionSel.value, mode });
  ended = false;
  nextQuestion(moveFocus);
}

function nextQuestion(moveFocus) {
  drill.next();
  renderQuestion(moveFocus);
  if (timerBox && timerBox.checked) startTimer();
}

function choose(i) {
  drill.select(i);
  const sel = drill.state().selected;
  optionButtons.forEach((b, j) => {
    b.classList.toggle('selected', j === sel);
    b.setAttribute('aria-pressed', String(j === sel));
  });
  if (checkButton) {
    checkButton.disabled = sel === null;
    if (sel !== null) checkButton.focus({ preventScroll: true });
  }
}

function check() {
  // Already revealed: a second Check (double click, Enter plus click) must not record again.
  if (!drill || drill.state().revealed) return;
  drill.check();
  const st = drill.state();
  if (!st.revealed) return;
  // A no-op when that person was removed meanwhile.
  if (ownerId && ctxRef) ctxRef.profiles.record(ownerId, [answerFromDrill(st, Date.now())]);
  if (timerId !== null) frozenAt = Date.now();
  stopTimer(false);
  renderQuestion(true);
}

function targetSeconds() {
  const type = drill && drill.state().question ? drill.state().question.type : null;
  const sec = SECTIONS.find(s => s.id === type);
  return sec ? sec.targetSeconds : 32;
}

function startTimer() {
  stopTimer();
  if (!drill || ended || drill.state().revealed) return;
  frozenAt = null;
  deadline = Date.now() + targetSeconds() * 1000;
  renderTimer();
  timerId = setInterval(renderTimer, 250);
}

/** Stops the countdown; with clear=true (default) also removes the display. */
function stopTimer(clear = true) {
  if (timerId !== null) clearInterval(timerId);
  timerId = null;
  if (clear) frozenAt = null;
  if (clear && timerEl) {
    timerEl.replaceChildren();
    timerEl.classList.remove('low');
    delete timerEl.dataset.text;
  }
}

function renderTimer() {
  if (!timerEl) return;
  const now = frozenAt !== null ? frozenAt : Date.now();
  const total = Math.max(0, Math.ceil((deadline - now) / 1000));
  const text = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  const low = total === 0;
  timerEl.classList.toggle('low', low);
  if (timerEl.dataset.text === text) return;
  timerEl.dataset.text = text;
  timerEl.replaceChildren(document.createTextNode(text));
  if (low) timerEl.append(el('span', 'visually-hidden', ' time is up'));
}

function titleOf(type) {
  const s = SECTIONS.find(x => x.id === type);
  return s ? s.title : type;
}

function tallyText(st) {
  return `Answered ${st.answered} · Correct ${st.correct} · Level ${st.level}`;
}

function renderQuestion(moveFocus) {
  const st = drill.state();
  const q = st.question;
  stageEl.replaceChildren();
  optionButtons = [];
  checkButton = null;

  const head = el('div', 'test-head');
  head.append(el('span', 'section-title', titleOf(q.type)), el('span', 'progress', `Level ${q.level}`));
  timerEl = el('span', 'timer');
  timerEl.setAttribute('role', 'timer');
  head.append(timerEl);
  if (st.revealed && frozenAt !== null) renderTimer();

  const body = el('div', 'question');
  body.tabIndex = -1;
  body.setAttribute('aria-label', `Drill question, level ${q.level}`);
  appendStem(body, q);

  const opts = el('div', `options ${q.optionKind === 'svg' ? 'options-svg' : 'options-text'}`);
  opts.setAttribute('role', 'group');
  opts.setAttribute('aria-label', 'Options');
  q.options.forEach((o, i) => {
    const b = el('button', 'option');
    b.type = 'button';
    const isYours = st.selected === i;
    b.setAttribute('aria-pressed', String(isYours));
    if (isYours && !st.revealed) b.classList.add('selected');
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
    if (st.revealed) {
      b.disabled = true;
      b.classList.add('revealed');
      const isKey = q.correctIndex === i;
      if (isYours) b.classList.add('is-yours');
      if (isKey) b.classList.add('is-correct');
      if (isYours || isKey) {
        const tags = el('span', 'tags');
        if (isYours) tags.append(el('span', 'tag tag-yours', 'Your answer'));
        if (isKey) tags.append(el('span', 'tag tag-correct', 'Correct'));
        b.append(tags);
      }
    } else {
      b.addEventListener('click', () => choose(i));
    }
    optionButtons.push(b);
    opts.append(b);
  });
  body.append(opts);
  stageEl.append(head, body);

  let focusTarget = body;
  if (!st.revealed) {
    checkButton = el('button', 'btn-primary next', 'Check');
    checkButton.type = 'button';
    checkButton.disabled = st.selected === null;
    checkButton.addEventListener('click', check);
    stageEl.append(checkButton);
  } else {
    const right = st.selected === q.correctIndex;
    const verdict = el('p', `drill-verdict ${right ? 'is-right' : 'is-wrong'}`,
      right ? '✓ Correct' : `✗ Wrong, the answer is ${q.correctIndex + 1}`);
    verdict.setAttribute('role', 'status');
    const foot = el('p', 'meta', `Code ${st.code}`);
    const next = el('button', 'btn-primary next', 'Next');
    next.type = 'button';
    next.addEventListener('click', () => nextQuestion(true));
    stageEl.append(verdict, el('p', 'explanation', q.explanation), el('p', 'drill-tally', tallyText(st)), foot, next);
    focusTarget = next;
  }

  const end = el('button', 'drill-end', 'End drill');
  end.type = 'button';
  end.addEventListener('click', endDrill);
  stageEl.append(end);
  if (moveFocus) focusTarget.focus({ preventScroll: true });
}

function endDrill() {
  const st = drill.state();
  ended = true;
  stopTimer();
  timerEl = null;
  optionButtons = [];
  checkButton = null;
  stageEl.replaceChildren();
  const card = el('section', 'card');
  const h = el('h2', null, 'Drill finished');
  h.tabIndex = -1;
  const again = el('button', 'btn-primary', 'Start a new drill');
  again.type = 'button';
  again.addEventListener('click', () => startDrill(true));
  const back = el('a', 'btn', 'Back to home');
  back.href = '#home';
  const actions = el('div', 'results-actions');
  actions.append(again, back);
  card.append(
    h,
    el('p', null, `You answered ${st.answered} ${st.answered === 1 ? 'question' : 'questions'} and got ${st.correct} right.`),
    el('p', 'meta', 'Change the section or difficulty above, or start a new drill with the same settings.'),
    actions,
  );
  stageEl.append(card);
  h.focus({ preventScroll: true });
}
