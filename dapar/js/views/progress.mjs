// Progress view: totals, percent right per section, tests, questions per week, export and import.
import { el } from './question-dom.mjs';
import { personBar } from './person-bar.mjs';
import { renderTable } from './history.mjs';
import { summarize } from '../stats.mjs';
import * as picker from './picker.mjs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TREND_TEXT = { up: 'improving', down: 'slipping', flat: 'steady' };
const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' to 'D Mon' without going through Date, so time zones cannot shift it. */
function shortDate(start) {
  const [, m, d] = String(start).split('-').map(Number);
  return `${d} ${MONTHS[m - 1] || ''}`.trim();
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Pure: '▲' improving, '▼' slipping, '−' steady, '' when there is no data. */
export function trendMark(trend) {
  if (trend === 'up') return '▲';
  if (trend === 'down') return '▼';
  if (trend === 'flat') return '−';
  return '';
}

/** Pure: the spoken trend for a section; under 10 answers in the last 7 days there is no trend to tell. */
export function trendText(section) {
  if (!section || !(section.recent >= 10)) return 'not enough recent answers';
  return TREND_TEXT[section.trend] || 'not enough recent answers';
}

/** Pure: the status line after an import. */
export function importMessage(res) {
  if (!res || typeof res.added !== 'number') return 'That file is not a Dapar export';
  const tests = typeof res.addedTests === 'number' ? res.addedTests : 0;
  if (res.added > 0 && tests > 0) return `Added ${plural(res.added, 'answer')} and ${plural(tests, 'test')}`;
  if (res.added > 0) return `Added ${plural(res.added, 'answer')}`;
  if (tests > 0) return `Added ${plural(tests, 'test')}`;
  return 'Nothing new to add';
}

/** Pure: download name 'dapar-<name>-<YYYY-MM-DD>.json' using the local date. */
export function exportFileName(name, date = new Date()) {
  const safe = String(name).replace(/[^\p{L}\p{N}_-]/gu, '-');
  return `dapar-${safe}-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`;
}

/**
 * Pure: SVG bar chart of questions per week (oldest first; the last week is the current one).
 * Bars scale to the busiest week; an empty week keeps a 2 px bar so its slot stays visible.
 */
export function barChartSvg(weeks) {
  const W = 320, H = 160, SLOT = W / 8, BAR = 26, TOP = 22, BASE = 128, MAXH = BASE - TOP;
  const max = Math.max(0, ...weeks.map((w) => w.count));
  const last = weeks.length - 1;
  const parts = [];
  weeks.forEach((w, i) => {
    const h = max > 0 ? Math.max(2, Math.round((w.count / max) * MAXH)) : 2;
    const x = Math.round(i * SLOT + (SLOT - BAR) / 2);
    const cx = Math.round(i * SLOT + SLOT / 2);
    const label = shortDate(w.start);
    const current = i === last;
    const title = `Week of ${label}: ${plural(w.count, 'question')}${current ? ' so far' : ''}`;
    parts.push(
      `<g><title>${title}</title>`
      + `<rect x="${x}" y="${BASE - h}" width="${BAR}" height="${h}" fill="${current ? 'url(#dapar-week-now)' : '#1a1a1a'}" stroke="#1a1a1a" stroke-width="1.5"/>`
      + `<text x="${cx}" y="${BASE - h - 5}" text-anchor="middle" font-size="11" font-weight="600" fill="#1a1a1a">${w.count}</text>`
      + `<text x="${cx}" y="${BASE + 15}" text-anchor="middle" font-size="10" fill="#1a1a1a"${current ? ' font-weight="700"' : ''}>${label}</text>`
      + (current ? `<text x="${cx}" y="${BASE + 28}" text-anchor="middle" font-size="9" fill="#5a5a5a">this week</text>` : '')
      + '</g>'
    );
  });
  const summary = weeks.length
    ? `Questions per week from ${shortDate(weeks[0].start)} to ${shortDate(weeks[last].start)}: `
      + weeks.map((w) => w.count).join(', ') + '. The last bar is this week so far.'
    : 'No weeks to show.';
  return `<svg role="img" aria-label="${summary}" viewBox="0 0 ${W} ${H}" width="100%" xmlns="http://www.w3.org/2000/svg">`
    + '<defs><pattern id="dapar-week-now" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">'
    + '<path d="M0 0V6" stroke="#1a1a1a" stroke-width="3"/></pattern></defs>'
    + `<line x1="0" y1="${BASE}" x2="${W}" y2="${BASE}" stroke="#5a5a5a" stroke-width="1"/>`
    + parts.join('')
    + '</svg>';
}

let flash = '';
let flashTimer = null;

function backLink() {
  const p = el('p');
  const a = el('a', null, 'Back to home');
  a.href = '#home';
  p.append(a);
  return p;
}

function headerCell(full, short) {
  const th = el('th', null);
  th.scope = 'col';
  if (!short) {
    th.textContent = full;
    return th;
  }
  const abbr = el('abbr', 'th-short', short);
  abbr.title = full;
  th.append(el('span', 'th-full', full), abbr);
  return th;
}

const pctText = (v) => (v === null || v === undefined ? '–' : `${v}%`);

function sectionsTable(sections) {
  const table = el('table', 'history-table progress-table');
  table.setAttribute('aria-label', 'Percent right per section');
  const head = el('tr');
  head.append(
    headerCell('Section'),
    headerCell('Answered', 'Done'),
    headerCell('Right'),
    headerCell('Last 7 days'),
    headerCell('Trend'),
  );
  const thead = el('thead');
  thead.append(head);
  const tbody = el('tbody');
  for (const s of sections) {
    const tr = el('tr');
    const name = el('th', 'h-date', s.title);
    name.scope = 'row';
    const trend = el('td', 'trend');
    if (s.trend) {
      const mark = el('span', null, trendMark(s.trend));
      mark.setAttribute('aria-hidden', 'true');
      trend.append(mark, el('span', 'visually-hidden', trendText(s)));
    }
    tr.append(name, el('td', null, String(s.answered)), el('td', null, pctText(s.pct)), el('td', null, pctText(s.pct7)), trend);
    tbody.append(tr);
  }
  table.append(thead, tbody);
  return table;
}

function exportPerson(ctx, person) {
  const json = ctx.profiles.exportPerson(person.id);
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = exportFileName(person.name);
  document.body.append(a);
  a.click();
  a.remove();
  // Revoke on the next turn so slower browsers still start the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function render(root, ctx) {
  root.textContent = '';
  const bar = personBar(ctx);
  if (!bar) {
    picker.render(root, ctx);
    return;
  }
  // A guest wins over a stored active person (a full store may not let that one be cleared).
  const person = ctx.guest ? null : ctx.profiles.active();
  if (!person) {
    const h = el('h2', null, `Progress for ${ctx.guest ? ctx.guest.name : ''}`.trim());
    h.tabIndex = -1;
    root.append(bar, h, el('p', null, 'Progress is not saved in this browser.'), backLink());
    return;
  }

  const s = summarize(person);
  const h = el('h2', null, `Progress for ${person.name}`);
  h.tabIndex = -1;
  root.append(bar, h, el('p', 'progress-totals', `Questions practiced: ${s.total} in total · ${s.last7} in the last 7 days`));

  const secWrap = el('div', 'history-wrap');
  secWrap.append(sectionsTable(s.sections));
  root.append(secWrap);

  root.append(el('h3', null, 'Tests'));
  if (s.tests.length === 0) {
    root.append(el('p', null, 'No tests yet'));
  } else {
    root.append(el('p', 'meta', 'Scores are on a 1 to 9 scale per section; Estimate is on the 10 to 90 scale.'));
    const wrap = el('div', 'history-wrap');
    wrap.append(renderTable(s.tests));
    root.append(wrap);
  }

  root.append(el('h3', null, 'Questions per week'));
  const chart = el('div', 'week-chart');
  chart.innerHTML = barChartSvg(s.weeks); // our own SVG markup, numbers and fixed text only
  root.append(chart, el('p', 'meta', 'The striped bar is this week so far.'));

  const actions = el('div', 'progress-actions');
  const exp = el('button', null, 'Export');
  exp.type = 'button';
  exp.addEventListener('click', () => exportPerson(ctx, person));
  const imp = el('button', null, 'Import');
  imp.type = 'button';
  const file = el('input', 'visually-hidden');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.tabIndex = -1;
  file.setAttribute('aria-hidden', 'true');
  imp.addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    if (!f) return;
    let text = '';
    try { text = await f.text(); } catch { text = ''; }
    const res = ctx.profiles.importInto(person.id, text);
    flash = importMessage(res);
    render(root, ctx);
    const again = root.querySelector('.progress-actions button:nth-of-type(2)');
    if (again) again.focus();
  });
  actions.append(exp, imp, file);
  const status = el('p', 'progress-status');
  status.setAttribute('aria-live', 'polite');
  root.append(actions, status, backLink());

  if (flash) {
    const msg = flash;
    flash = '';
    clearTimeout(flashTimer);
    // Set after insertion so screen readers announce the change.
    flashTimer = setTimeout(() => { status.textContent = msg; }, 50);
  }
}

export function unmount() {
  clearTimeout(flashTimer);
  flashTimer = null;
  flash = '';
}
