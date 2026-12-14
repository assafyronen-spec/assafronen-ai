// Pure number-crunching for the progress page. No DOM, no storage.
import { SECTIONS } from './config.mjs';

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');

export function pct(correct, answered) {
  return answered > 0 ? Math.round((correct / answered) * 100) : null;
}

function mondayOf(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
}

function fmt(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function weekStart(ms) {
  return fmt(mondayOf(ms));
}

function trendOf(overall, recent, recentCount) {
  if (overall === null || recent === null || recentCount < 10) return overall === null ? null : 'flat';
  if (recent >= overall + 5) return 'up';
  if (recent <= overall - 5) return 'down';
  return 'flat';
}

export function summarize(person, now = Date.now()) {
  const raw = person && Array.isArray(person.log) ? person.log : [];
  const ids = new Set(SECTIONS.map((x) => x.id));
  const log = raw.filter((e) => e && typeof e === 'object' && ids.has(e.type)
    && typeof e.correct === 'boolean' && typeof e.t === 'number' && Number.isFinite(e.t));
  const cutoff = now - 7 * DAY;

  const sections = SECTIONS.map(({ id, title }) => {
    const mine = log.filter((a) => a.type === id);
    const recent = mine.filter((a) => a.t > cutoff);
    const right = mine.filter((a) => a.correct).length;
    const right7 = recent.filter((a) => a.correct).length;
    const p = pct(right, mine.length);
    const p7 = pct(right7, recent.length);
    return { id, title, answered: mine.length, recent: recent.length, pct: p, pct7: p7, trend: trendOf(p, p7, recent.length) };
  });

  const first = mondayOf(now);
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() - 7 * i);
    weeks.push({ start: fmt(d), count: 0 });
  }
  const byStart = new Map(weeks.map((w) => [w.start, w]));
  for (const a of log) {
    const w = byStart.get(weekStart(a.t));
    if (w) w.count++;
  }

  return {
    total: log.length,
    last7: log.filter((a) => a.t > cutoff).length,
    sections,
    weeks,
    tests: person && Array.isArray(person.tests) ? person.tests.slice() : [],
  };
}
