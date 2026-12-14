// History view: the active person's saved test runs in a table, newest first.
import { el } from './question-dom.mjs';
import { personBar } from './person-bar.mjs';
import * as picker from './picker.mjs';

const COLUMNS = [
  { id: 'overall', full: 'Estimate', short: 'Est' },
  { id: 'instructions', full: 'Instructions', short: 'Instr' },
  { id: 'figural-analogy', full: 'Figural analogies', short: 'Anlg' },
  { id: 'matrix', full: 'Figural reasoning', short: 'Reas' },
  { id: 'quant', full: 'Math', short: 'Math' },
];

const DATE_FORMAT = { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' };

export function formatDate(iso) {
  if (iso === null || iso === undefined || iso === '') return '–';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return d.toLocaleString('en-GB', DATE_FORMAT);
}

/** Pure: turn runs into display rows [date, estimate, ...four section scores]. Runs without a sections list are skipped. */
export function historyRows(runs) {
  return runs.filter(run => run && typeof run === 'object' && Array.isArray(run.sections)).map(run => {
    const bySection = new Map(run.sections.filter(s => s && typeof s === 'object').map(s => [s.id, s.score]));
    return [
      formatDate(run.date),
      ...COLUMNS.map(col => {
        const v = col.id === 'overall' ? run.overall : bySection.get(col.id);
        return v === undefined || v === null ? '–' : String(v);
      }),
    ];
  });
}

function headerCell(col) {
  const th = el('th', null);
  th.scope = 'col';
  const abbr = el('abbr', 'th-short', col.short);
  abbr.title = col.full;
  th.append(el('span', 'th-full', col.full), abbr);
  return th;
}

/** Table of runs (newest first) with full and short column headers. */
export function renderTable(runs) {
  const table = el('table', 'history-table');
  table.setAttribute('aria-label', 'Saved test results');
  const head = el('tr');
  const dateTh = el('th', null, 'Date');
  dateTh.scope = 'col';
  head.append(dateTh, ...COLUMNS.map(headerCell));
  const thead = el('thead');
  thead.append(head);
  table.append(thead);
  const tbody = el('tbody');
  historyRows(runs).forEach(cells => {
    const tr = el('tr');
    cells.forEach((text, i) => tr.append(el(i === 0 ? 'th' : 'td', i === 0 ? 'h-date' : null, text)));
    tr.firstChild.scope = 'row';
    tbody.append(tr);
  });
  table.append(tbody);
  return table;
}

export function render(root, ctx) {
  root.textContent = '';
  const bar = personBar(ctx);
  if (!bar) {
    picker.render(root, ctx);
    return;
  }
  const person = ctx.guest ? null : ctx.profiles.active();
  const runs = person ? person.tests : [];
  root.append(bar);
  const h = el('h2', null, 'History');
  h.tabIndex = -1;

  if (runs.length === 0) {
    const card = el('section', 'card');
    const t = el('h2', null, 'No tests yet');
    t.tabIndex = -1;
    const b = el('button', 'btn-primary', 'Take a test');
    b.type = 'button';
    b.addEventListener('click', () => ctx.navigate('#test'));
    card.append(t, b);
    root.append(card, backLink());
    return;
  }

  root.append(h, el('p', 'meta', 'Scores are on a 1 to 9 scale per section; Estimate is on the 10 to 90 scale.'));
  const wrap = el('div', 'history-wrap');
  wrap.append(renderTable(runs));
  root.append(wrap, backLink());
}

function backLink() {
  const p = el('p');
  const a = el('a', null, 'Back to home');
  a.href = '#home';
  p.append(a);
  return p;
}

export function unmount() {}
