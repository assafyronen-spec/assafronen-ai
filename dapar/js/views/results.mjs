// Results view: overall estimate, section cards, read-only review of every question.
import { SECTIONS } from '../config.mjs';
import { el, appendStem } from './question-dom.mjs';
import { personBar } from './person-bar.mjs';

const MAIL = 'ronen.assaf@outlook.com';

/** Id of the lowest-scoring section; ties go to the earliest in run.sections. Pure. */
export function weakestSection(run) {
  let best = null;
  for (const s of run.sections) {
    if (best === null || s.score < best.score) best = s;
  }
  return best ? best.id : null;
}

export function formatTime(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function button(label, className, hash, ctx) {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', () => ctx.navigate(hash));
  return b;
}

function renderEmpty(root, ctx) {
  const card = el('section', 'card');
  const h = el('h2', null, 'No result to show yet.');
  h.tabIndex = -1;
  card.append(h, button('Take a test', 'btn-primary', '#test', ctx));
  const p = el('p', 'meta');
  const a = el('a', null, 'See your history');
  a.href = '#history';
  p.append(a);
  card.append(p);
  root.append(card);
}

function titleOf(id) {
  const s = SECTIONS.find(x => x.id === id);
  return s ? s.title : id;
}

function renderSummary(run) {
  const box = el('section', 'results-summary');
  const h = el('h2', null, 'Your result');
  h.tabIndex = -1;
  const score = el('p', 'overall');
  score.append(el('span', 'overall-num', String(run.overall)), el('span', 'overall-of', ' / 90'));
  box.append(h, score, el('p', 'meta', 'Estimate on the Dapar 10 to 90 scale. The IDF does not publish its formula.'));

  const grid = el('div', 'section-cards');
  run.sections.forEach((s, i) => {
    const sec = SECTIONS.find(x => x.id === s.id) || SECTIONS[i];
    const c = el('div', 'section-card');
    c.append(
      el('h3', null, titleOf(s.id)),
      el('p', 'sc-score', `Score ${s.score} of 9`),
      el('p', 'sc-detail', `${s.correct} / ${sec ? sec.count : 15} correct`),
      el('p', 'sc-detail', `Time used ${formatTime(s.seconds)}`),
    );
    grid.append(c);
  });
  box.append(grid);
  return box;
}

function optionItem(q, i, r) {
  const isYours = r.selected === i;
  const isKey = q.correctIndex === i;
  const li = el('li', 'review-option');
  if (isYours) li.classList.add('is-yours');
  if (isKey) li.classList.add('is-correct');
  li.append(el('span', 'key', String(i + 1)));
  if (q.optionKind === 'svg') {
    const pic = el('span', 'pic');
    pic.innerHTML = q.options[i]; // trusted SVG markup from our own renderer
    li.append(pic);
  } else {
    li.append(el('span', 'text', q.options[i]));
  }
  if (isYours || isKey) {
    const tags = el('span', 'tags');
    if (isYours) tags.append(el('span', 'tag tag-yours', 'Your answer'));
    if (isKey) tags.append(el('span', 'tag tag-correct', 'Correct'));
    li.append(tags);
  }
  return li;
}

function renderReviewItem(r, number) {
  const q = r.question;
  const item = el('article', 'review-item');
  const head = el('div', 'review-head');
  head.append(
    el('strong', null, `Question ${number}`),
    el('span', 'meta', titleOf((SECTIONS[r.sectionIndex] || {}).id)),
    el('span', 'meta', `${Math.round(r.seconds)} s`),
  );
  if (r.selected === null || r.selected === undefined) head.append(el('span', 'tag tag-none', 'No answer'));
  else if (r.selected === q.correctIndex) head.append(el('span', 'tag tag-right', 'Right'));
  else head.append(el('span', 'tag tag-wrong', 'Wrong'));
  item.append(head);

  const body = el('div', 'review-body');
  appendStem(body, q);
  item.append(body);

  const list = el('ul', `review-options ${q.optionKind === 'svg' ? 'options-svg' : 'options-text'}`);
  q.options.forEach((_, i) => list.append(optionItem(q, i, r)));
  item.append(list);

  item.append(el('p', 'explanation', q.explanation));
  const code = r.code || q.code;
  const foot = el('p', 'meta review-foot');
  foot.append(document.createTextNode(`Code ${code}. Found a mistake? `));
  const a = el('a', null, 'Email it with this code');
  a.href = `mailto:${MAIL}?subject=Dapar%20question%20${encodeURIComponent(code)}`;
  foot.append(a);
  item.append(foot);
  return item;
}

export function render(root, ctx) {
  const bar = personBar(ctx);
  if (bar) root.append(bar);
  const run = ctx.lastResult;
  if (!run) { renderEmpty(root, ctx); return; }

  root.append(renderSummary(run));

  const actions = el('div', 'results-actions');
  actions.append(
    button('Take another test', 'btn-primary', '#test', ctx),
    button('Drill my weakest section', null, `#drill?section=${weakestSection(run)}`, ctx),
  );
  root.append(actions);

  root.append(el('h2', null, 'Review your answers'));
  const counts = {};
  const list = el('div', 'review-list');
  run.review.forEach(r => {
    counts[r.sectionIndex] = (counts[r.sectionIndex] || 0) + 1;
    list.append(renderReviewItem(r, counts[r.sectionIndex]));
  });
  root.append(list);
}

export function unmount() {}
