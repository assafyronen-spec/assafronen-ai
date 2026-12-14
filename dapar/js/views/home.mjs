import { SECTIONS } from '../config.mjs';

export const DRILL_SUB = 'pick a section or mix them, see the answer after each question, optional timer';

/** Pure: "Past runs: 3 · last estimate 60" from runs listed newest first. */
export function pastRunsSummary(runs) {
  const last = runs[0] && runs[0].overall;
  return `Past runs: ${runs.length} · last estimate ${last === undefined || last === null ? '–' : last}`;
}

export function render(root, ctx) {
  const minutes = SECTIONS.reduce((n, s) => n + s.minutes, 0);
  const questions = SECTIONS.reduce((n, s) => n + s.count, 0);
  const runs = ctx.history.list();

  const lead = document.createElement('p');
  lead.className = 'lead';
  lead.textContent = 'Free, unofficial practice for the Dapar in English. Every question is generated fresh, so no two runs repeat.';

  const modes = document.createElement('div');
  modes.className = 'modes';
  modes.append(
    modeButton('Full test', `${SECTIONS.length} sections, ${questions} questions, ${minutes} minutes, adaptive`, '#test'),
    modeButton('Drill', DRILL_SUB, '#drill'),
  );

  const links = document.createElement('div');
  links.className = 'links';
  links.append(link('About the test and the score estimate', '#about'), link('History', '#history'));

  root.append(lead, modes);
  if (runs.length > 0) {
    const p = document.createElement('p');
    p.className = 'meta';
    p.append(pastRunsSummary(runs) + ' (', link('view history', '#history'), ')');
    root.append(p);
  }
  root.append(links);

  function modeButton(title, sub, hash) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mode btn-primary';
    const t = document.createElement('span');
    t.className = 'title';
    t.textContent = title;
    const s = document.createElement('span');
    s.className = 'sub';
    s.textContent = sub;
    b.append(t, s);
    b.addEventListener('click', () => ctx.navigate(hash));
    return b;
  }
  function link(text, href) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    return a;
  }
}
