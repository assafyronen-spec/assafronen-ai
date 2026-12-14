// Quantitative reasoning generator. Pure: no DOM access.
//
// Each family has variants. A variant builds its givens (meta.values) backwards
// from a clean answer, then one solver recomputes the answer from the givens;
// the stem, the explanation and the distractors are all written from those same
// givens, so they cannot disagree with the key. Distractors are the answers you
// get from named mistakes (skipping a step, the wrong operation, the wrong base,
// forgetting the late start), topped up with the answer moved by about 10%.
//
// Answer kinds: integer (a number), fraction ([num, den], shown in lowest terms),
// clock ('HH:MM' on 5-minute marks inside; shown as 12-hour '4:35 pm') and statement
// (number properties only).

import { SECTIONS } from './config.mjs';
import { TEMPLATES, NAMES, OBJECTS, PLACES } from './quant-templates.mjs';

const OPTIONS = SECTIONS[3].options;

export const FAMILIES = [
  { id: 'percent_of', levels: [1, 2] },
  { id: 'percent_change', levels: [2, 4] },
  { id: 'average', levels: [2, 4] },
  { id: 'ratio', levels: [2, 5] },
  { id: 'speed', levels: [2, 5] },
  { id: 'work', levels: [3, 5] },
  { id: 'number_props', levels: [1, 3] },
  { id: 'probability', levels: [2, 4] },
  { id: 'geometry', levels: [3, 4] },
];

/* ---------- small helpers ---------- */

const isInt = Number.isInteger;
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
const lcm = (a, b) => (a / gcd(a, b)) * b;
const mod = (x, m) => ((x % m) + m) % m;
const sum = arr => arr.reduce((s, x) => s + x, 0);
const range = (lo, hi, step = 1) => { const out = []; for (let x = lo; x <= hi; x += step) out.push(x); return out; };
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const listText = arr => `${arr.slice(0, -1).join(', ')} and ${arr[arr.length - 1]}`;
const answerLine = s => `So the answer is ${s}.`;
/** A count and its noun: plural(1, 'hour') is '1 hour', plural(3, 'hour') is '3 hours'. */
export const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const parts = n => plural(n, 'part');
const xTerm = c => (c === 1 ? 'x' : `${c}x`);
/** Hours as a short decimal (2.75) or, when that would repeat, a fraction (2/3). */
const hoursText = min => (isInt((min * 100) / 60) ? String(min / 60) : fracText([min, 60]));
/** Hours with their noun: '1 hour', '2.5 hours', '2/3 hours'. */
const hoursWords = min => (min === 60 ? '1 hour' : `${hoursText(min)} hours`);

const toMin = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toClock = min => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
/** 'HH:MM' (or minutes after midnight) as a 12-hour time for a US reader: '16:35' is '4:35 pm'. */
export function clock12(t) {
  const min = typeof t === 'number' ? t : toMin(t);
  const h = Math.floor(min / 60) % 24, m = min % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
/** Minutes after midnight from a 12-hour time such as '4:35 pm'. */
function fromClock12(text) {
  const [, h, m, ap] = text.match(/^(\d{1,2}):(\d{2}) (am|pm)$/);
  return (Number(h) % 12) * 60 + Number(m) + (ap === 'pm' ? 12 * 60 : 0);
}
const randomClock = (rng, h0, h1) => rng.int(h0, h1) * 60 + rng.int(0, 11) * 5;

function durText(min) {
  const h = Math.floor(min / 60), m = min % 60;
  const hs = h === 0 ? '' : plural(h, 'hour');
  const ms = m === 0 ? '' : plural(m, 'minute');
  return [hs, ms].filter(Boolean).join(' ');
}

function retry(make, what) {
  for (let i = 0; i < 5000; i++) {
    const v = make();
    if (v) return v;
  }
  throw new Error(`could not build ${what}`);
}

/** One sentence that works out p% of n by mental steps. n is a multiple of 10. */
function pctOf(p, n) {
  const v = (n * p) / 100;
  if (p === 50) return `50% is one half, and half of ${n} is ${v}.`;
  if (p === 25) return `25% is one quarter, and ${n} ÷ 4 = ${v}.`;
  if (p === 75) return `75% is three quarters: ${n} ÷ 4 = ${n / 4}, and 3 × ${n / 4} = ${v}.`;
  if (p === 12.5) return `12.5% is one eighth, and ${n} ÷ 8 = ${v}.`;
  if (p === 10) return `10% of ${n} is ${n} ÷ 10 = ${v}.`;
  if (p === 5) return `10% of ${n} is ${n / 10}, so 5% is half of that: ${v}.`;
  if (p === 15) return `10% of ${n} is ${n / 10} and 5% is ${n / 20}, so 15% is ${n / 10} + ${n / 20} = ${v}.`;
  return `10% of ${n} is ${n / 10}, so ${p}% is ${p / 10} × ${n / 10} = ${v}.`;
}

function fracText([n, d]) {
  const g = gcd(n, d);
  return `${n / g}/${d / g}`;
}
/** "a/b" or "a/b = c/d" when the fraction reduces. */
function fracSteps(n, d) {
  const r = fracText([n, d]);
  return r === `${n}/${d}` ? r : `${n}/${d} = ${r}`;
}

/* ---------- percent of a quantity ---------- */

const PERCENT_OF = {
  kind: 'integer',
  variants: { 1: ['of'], 2: ['of', 'remaining', 'whole'] },
  build(variant, level, rng) {
    const ps = level === 1 ? [10, 20, 25, 50] : [5, 12.5, 15, 30, 40, 60, 75];
    return retry(() => {
      const p = rng.pick(ps);
      const n = rng.int(4, level === 1 ? 40 : 80) * 10;
      const part = (n * p) / 100;
      if (!isInt(part) || part < 2) return null;
      return variant === 'whole' ? { variant, p, part } : { variant, p, n };
    }, 'percent_of');
  },
  solve(v) {
    if (v.variant === 'whole') return (v.part * 100) / v.p;
    const part = (v.n * v.p) / 100;
    return v.variant === 'of' ? part : v.n - part;
  },
  fill: v => (v.variant === 'whole' ? { a: v.part, b: v.p } : { a: v.n, b: v.p }),
  mistakes(v) {
    if (v.variant === 'whole') {
      return [(v.part * v.p) / 100, (v.part * 100) / (100 - v.p), v.part + v.p, (v.part * (100 - v.p)) / v.p];
    }
    const part = (v.n * v.p) / 100;
    if (v.variant === 'of') return [v.n - part, part * 10, v.n / v.p, part * 2];
    return [part, v.n - v.p, v.n + part, part * 2];
  },
  explain(v, ans) {
    if (v.variant === 'whole') {
      return [`${v.part} is ${v.p}% of the whole, so the whole is ${v.part} × 100 ÷ ${v.p}.`,
        `${v.part} × 100 ÷ ${v.p} = ${ans}.`, answerLine(ans)];
    }
    if (v.variant === 'of') return [pctOf(v.p, v.n), answerLine(ans)];
    const part = (v.n * v.p) / 100;
    return [pctOf(v.p, v.n), `What is left: ${v.n} - ${part} = ${ans}.`, answerLine(ans)];
  },
};

/* ---------- percent change ---------- */

const PCT_EASY = [10, 20, 25, 50, 30, 40];
const PCT_ALL = [5, 10, 15, 20, 25, 30, 40, 50, 60, 75];

const PERCENT_CHANGE = {
  kind: 'integer',
  variants: {
    2: ['increase', 'decrease'],
    3: ['up_down', 'down_up', 'find_up', 'find_down'],
    4: ['up_down', 'down_up', 'original', 'find_down'],
  },
  build(variant, level, rng) {
    const ps = level === 2 ? PCT_EASY : PCT_ALL;
    return retry(() => {
      const price = rng.int(4, 60) * 10;
      const p1 = rng.pick(ps);
      if (variant === 'increase' || variant === 'decrease') {
        if (!isInt((price * p1) / 100)) return null;
        return { variant, price, p: p1 };
      }
      if (variant === 'up_down' || variant === 'down_up') {
        const p2 = rng.pick(level === 3 ? [10, 20, 25, 50] : PCT_ALL);
        const v = { variant, price, p1, p2 };
        const mid = price + ((variant === 'up_down' ? 1 : -1) * price * p1) / 100;
        if (!isInt(mid) || !isInt(PERCENT_CHANGE.solve(v))) return null;
        return v;
      }
      if (variant === 'find_up' || variant === 'find_down') {
        const now = (price * (100 + (variant === 'find_up' ? p1 : -p1))) / 100;
        if (!isInt(now)) return null;
        return { variant, old: price, now };
      }
      // original: build from the full price
      const sale = (price * (100 - p1)) / 100;
      if (!isInt(sale)) return null;
      return { variant, sale, p: p1 };
    }, 'percent_change');
  },
  solve(v) {
    switch (v.variant) {
      case 'increase': return v.price + (v.price * v.p) / 100;
      case 'decrease': return v.price - (v.price * v.p) / 100;
      case 'up_down': { const mid = v.price + (v.price * v.p1) / 100; return mid - (mid * v.p2) / 100; }
      case 'down_up': { const mid = v.price - (v.price * v.p1) / 100; return mid + (mid * v.p2) / 100; }
      case 'find_up': return ((v.now - v.old) * 100) / v.old;
      case 'find_down': return ((v.old - v.now) * 100) / v.old;
      case 'original': return (v.sale * 100) / (100 - v.p);
      default: throw new Error(`unknown variant ${v.variant}`);
    }
  },
  fill(v) {
    if (v.variant === 'increase' || v.variant === 'decrease') return { a: v.price, b: v.p };
    if (v.variant === 'up_down' || v.variant === 'down_up') return { a: v.price, b: v.p1, c: v.p2 };
    if (v.variant === 'original') return { a: v.sale, b: v.p };
    return { a: v.old, b: v.now };
  },
  mistakes(v) {
    switch (v.variant) {
      case 'increase': { const c = (v.price * v.p) / 100; return [c, v.price - c, v.price + v.p]; }
      case 'decrease': { const c = (v.price * v.p) / 100; return [c, v.price + c, v.price - v.p]; }
      case 'up_down': case 'down_up': {
        const s = v.variant === 'up_down' ? 1 : -1;
        const mid = v.price + (s * v.price * v.p1) / 100;
        return [(v.price * (100 + s * (v.p1 - v.p2))) / 100, mid, v.price, mid + (s * mid * v.p2) / 100];
      }
      case 'find_up': case 'find_down': {
        const diff = Math.abs(v.now - v.old);
        return [(diff * 100) / v.now, diff, (v.now * 100) / v.old];
      }
      case 'original': return [(v.sale * (100 + v.p)) / 100, v.sale + v.p, (v.sale * 100) / v.p];
      default: return [];
    }
  },
  explain(v, ans) {
    switch (v.variant) {
      case 'increase': case 'decrease': {
        const c = (v.price * v.p) / 100;
        const op = v.variant === 'increase' ? '+' : '-';
        return [pctOf(v.p, v.price), `New value: ${v.price} ${op} ${c} = ${ans}.`, answerLine(ans)];
      }
      case 'up_down': case 'down_up': {
        const up = v.variant === 'up_down';
        const c1 = (v.price * v.p1) / 100;
        const mid = v.price + (up ? c1 : -c1);
        const c2 = (mid * v.p2) / 100;
        return [
          `Step 1: ${v.p1}% of ${v.price} is ${c1}, so the price becomes ${v.price} ${up ? '+' : '-'} ${c1} = ${mid}.`,
          `Step 2: the second change is a percent of the new price. ${v.p2}% of ${mid} is ${c2}, so ${mid} ${up ? '-' : '+'} ${c2} = ${ans}.`,
          answerLine(ans),
        ];
      }
      case 'find_up': case 'find_down': {
        const diff = Math.abs(v.now - v.old);
        return [
          `The change is ${diff}, and a percent change is always out of the starting value, ${v.old}.`,
          `${diff} ÷ ${v.old} = ${fracText([diff, v.old])} = ${ans}%.`,
          answerLine(ans),
        ];
      }
      case 'original':
        return [
          `After ${v.p}% off, the price paid is ${100 - v.p}% of the full price.`,
          `Full price = ${v.sale} × 100 ÷ ${100 - v.p} = ${ans}.`,
          answerLine(ans),
        ];
      default: return [];
    }
  },
};

/* ---------- average ---------- */

/** Group sizes the combined average divides by. */
export const FRIENDLY_GROUPS = [4, 5, 6, 8, 10, 12];

const AVERAGE = {
  kind: 'integer',
  variants: { 2: ['mean'], 3: ['mean', 'missing'], 4: ['combined', 'removed', 'missing'] },
  build(variant, level, rng) {
    return retry(() => {
      if (variant === 'mean') {
        const n = level === 2 ? rng.int(3, 4) : rng.int(4, 5);
        const m = rng.int(70, 90);
        const list = Array.from({ length: n - 1 }, () => Math.min(100, m + rng.int(-15, 12)));
        const last = n * m - sum(list);
        if (last < 55 || last > 100) return null;
        list.push(last);
        return { variant, list };
      }
      if (variant === 'missing') {
        const n = rng.int(3, 6), avg = rng.int(70, 88), d = rng.int(1, 4);
        if (avg + d * (n + 1) > 100) return null;
        return { variant, n, avg, target: avg + d };
      }
      if (variant === 'combined') {
        // A friendly head count to divide by, and averages close enough to do in your head.
        // Each group has at least 2 and the groups differ in size, so a total of 4 is redrawn.
        const n = rng.pick(FRIENDLY_GROUPS), n1 = rng.int(2, n - 2), n2 = n - n1;
        const a1 = rng.int(60, 95), a2 = a1 + rng.pick([-12, -10, -8, -6, -5, -4, -3, -2, 2, 3, 4, 5, 6, 8, 10, 12]);
        if (n1 === n2 || a2 < 60 || a2 > 99 || !isInt((n1 * a1 + n2 * a2) / n)) return null;
        return { variant, n1, a1, n2, a2 };
      }
      const n = rng.int(4, 8), avg = rng.int(12, 40), d = rng.pick([-4, -3, -2, -1, 1, 2, 3, 4]);
      const removed = avg - (n - 1) * d;
      if (removed < 2) return null;
      return { variant, n, avg, after: avg + d };
    }, 'average');
  },
  solve(v) {
    switch (v.variant) {
      case 'mean': return sum(v.list) / v.list.length;
      case 'missing': return (v.n + 1) * v.target - v.n * v.avg;
      case 'combined': return (v.n1 * v.a1 + v.n2 * v.a2) / (v.n1 + v.n2);
      case 'removed': return v.n * v.avg - (v.n - 1) * v.after;
      default: throw new Error(`unknown variant ${v.variant}`);
    }
  },
  fill(v) {
    switch (v.variant) {
      case 'mean': return { a: listText(v.list), b: WORDS[v.list.length] };
      case 'missing': return { a: v.n, b: v.avg, c: v.target };
      case 'combined': return { a: v.n1, b: v.a1, c: v.n2, d: v.a2 };
      default: return { a: v.n, b: v.avg, c: v.after };
    }
  },
  mistakes(v, ans) {
    switch (v.variant) {
      case 'mean': {
        const s = sum(v.list), n = v.list.length;
        return [s / (n - 1), s / (n + 1), (Math.max(...v.list) + Math.min(...v.list)) / 2];
      }
      case 'missing': {
        const d = v.target - v.avg;
        return [v.target + d, v.target, v.avg + d * v.n, ans + d];
      }
      case 'combined':
        return [(v.a1 + v.a2) / 2, (v.n2 * v.a1 + v.n1 * v.a2) / (v.n1 + v.n2), v.a1, v.a2];
      default: {
        const d = v.avg - v.after;
        return [v.avg + v.n * d, v.avg + (v.n - 2) * d, Math.abs(v.n * d), v.avg - (v.n - 1) * d];
      }
    }
  },
  explain(v, ans) {
    switch (v.variant) {
      case 'mean': {
        const s = sum(v.list);
        return [`Add them up: ${v.list.join(' + ')} = ${s}.`, `Divide by how many there are: ${s} ÷ ${v.list.length} = ${ans}.`, answerLine(ans)];
      }
      case 'missing':
        return [
          `The total so far is ${v.n} × ${v.avg} = ${v.n * v.avg}.`,
          `An average of ${v.target} over ${v.n + 1} needs a total of ${v.n + 1} × ${v.target} = ${(v.n + 1) * v.target}.`,
          `The next one must be ${(v.n + 1) * v.target} - ${v.n * v.avg} = ${ans}.`,
          answerLine(ans),
        ];
      case 'combined': {
        const t1 = v.n1 * v.a1, t2 = v.n2 * v.a2;
        return [
          `Totals: ${v.n1} × ${v.a1} = ${t1} and ${v.n2} × ${v.a2} = ${t2}.`,
          `All together: (${t1} + ${t2}) ÷ (${v.n1} + ${v.n2}) = ${t1 + t2} ÷ ${v.n1 + v.n2} = ${ans}.`,
          answerLine(ans),
        ];
      }
      default:
        return [
          `The total of all ${v.n} is ${v.n} × ${v.avg} = ${v.n * v.avg}.`,
          `The total of the other ${v.n - 1} is ${v.n - 1} × ${v.after} = ${(v.n - 1) * v.after}.`,
          `The one removed is ${v.n * v.avg} - ${(v.n - 1) * v.after} = ${ans}.`,
          answerLine(ans),
        ];
    }
  },
};

/* ---------- ratio ---------- */

function coprimePair(rng, hi) {
  return retry(() => {
    const a = rng.int(1, hi), b = rng.int(1, hi);
    return a !== b && gcd(a, b) === 1 ? [a, b] : null;
  }, 'ratio pair');
}

const RATIO = {
  kind: 'integer',
  variants: {
    2: ['split'],
    3: ['split', 'from_part', 'ages'],
    4: ['from_part', 'difference', 'three_way', 'ages'],
    5: ['three_way', 'change', 'difference'],
  },
  build(variant, level, rng) {
    return retry(() => {
      const [a, b] = coprimePair(rng, level === 2 ? 5 : 7);
      if (variant === 'split') {
        const m = rng.int(2, Math.floor(300 / (a + b)));
        return { variant, a, b, total: m * (a + b) };
      }
      if (variant === 'from_part') return { variant, a, b, part: a * rng.int(2, 15) };
      if (variant === 'difference') {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        return { variant, a: lo, b: hi, more: (hi - lo) * rng.int(2, 12) };
      }
      if (variant === 'three_way') {
        const c = rng.int(1, 6);
        const parts = [a, b, c];
        if (gcd(gcd(a, b), c) !== 1 || new Set(parts).size < 2) return null;
        const m = rng.int(2, Math.floor(600 / sum(parts)));
        return { variant, a, b, c, total: m * sum(parts) };
      }
      if (variant === 'change') {
        const c = b + rng.int(1, 4);
        if (c > 9 || gcd(a, c) !== 1) return null;
        return { variant, a, b, c, added: (c - b) * rng.int(2, 10) };
      }
      // ages: build from the ages now, keep the later ratio small
      const [lo, hi] = a < b ? [a, b] : [b, a];
      const m = rng.int(2, 8), s = rng.int(2, 20);
      if (lo * m < 3 || hi * m > 60) return null;
      const g = gcd(lo * m + s, hi * m + s);
      const c = (lo * m + s) / g, d = (hi * m + s) / g;
      if (d > 15) return null;
      return { variant, a: lo, b: hi, s, c, d };
    }, 'ratio');
  },
  solve(v) {
    switch (v.variant) {
      case 'split': return (v.total * v.a) / (v.a + v.b);
      case 'from_part': return (v.part * (v.a + v.b)) / v.a;
      case 'difference': return (v.more * (v.a + v.b)) / (v.b - v.a);
      case 'three_way': return (v.total * v.c) / (v.a + v.b + v.c);
      case 'change': return (v.added * v.a) / (v.c - v.b);
      case 'ages': return (v.a * v.s * (v.c - v.d)) / (v.d * v.a - v.c * v.b);
      default: throw new Error(`unknown variant ${v.variant}`);
    }
  },
  fill(v) {
    switch (v.variant) {
      case 'split': return { a: v.a, b: v.b, c: v.total };
      case 'from_part': return { a: v.a, b: v.b, c: v.part };
      case 'difference': return { a: v.a, b: v.b, c: v.more };
      case 'three_way': return { a: v.a, b: v.b, c: v.c, d: v.total };
      case 'change': return { a: v.a, b: v.b, c: v.c, d: v.added };
      default: return { a: `${v.a}:${v.b}`, b: v.s, c: `${v.c}:${v.d}` };
    }
  },
  mistakes(v, ans) {
    switch (v.variant) {
      case 'split': { const m = v.total / (v.a + v.b); return [v.b * m, m, (v.total * v.a) / v.b, v.total / v.a]; }
      case 'from_part': { const m = v.part / v.a; return [v.b * m, (v.part * (v.a + v.b)) / v.b, v.part + v.b, v.part + v.a + v.b]; }
      case 'difference': { const m = v.more / (v.b - v.a); return [v.b * m, v.a * m, v.more * (v.a + v.b), v.more + v.a + v.b]; }
      case 'three_way': { const m = v.total / (v.a + v.b + v.c); return [v.a * m, v.b * m, (v.total * v.c) / (v.a + v.b), m]; }
      case 'change': { const m = v.added / (v.c - v.b); return [v.b * m, v.c * m, (v.added * v.a) / v.c, (v.a + v.b) * m]; }
      default: { const m = ans / v.a; return [v.b * m, ans + v.s, m, ans - v.s]; }
    }
  },
  explain(v, ans) {
    switch (v.variant) {
      case 'split': {
        const m = v.total / (v.a + v.b);
        return [`The ratio ${v.a}:${v.b} has ${v.a} + ${v.b} = ${v.a + v.b} equal parts, so one part is ${v.total} ÷ ${v.a + v.b} = ${m}.`,
          `The first amount is ${parts(v.a)}: ${v.a} × ${m} = ${ans}.`, answerLine(ans)];
      }
      case 'from_part': {
        const m = v.part / v.a;
        return [`${v.part} is ${parts(v.a)}, so one part is ${v.part} ÷ ${v.a} = ${m}.`,
          `The total is ${v.a} + ${v.b} = ${v.a + v.b} parts: ${v.a + v.b} × ${m} = ${ans}.`, answerLine(ans)];
      }
      case 'difference': {
        const m = v.more / (v.b - v.a);
        return [`The difference is ${v.b} - ${v.a} = ${parts(v.b - v.a)}, and that is ${v.more}, so one part is ${v.more} ÷ ${v.b - v.a} = ${m}.`,
          `The total is ${v.a} + ${v.b} = ${v.a + v.b} parts: ${v.a + v.b} × ${m} = ${ans}.`, answerLine(ans)];
      }
      case 'three_way': {
        const p = v.a + v.b + v.c, m = v.total / p;
        return [`There are ${v.a} + ${v.b} + ${v.c} = ${p} parts, so one part is ${v.total} ÷ ${p} = ${m}.`,
          `The last amount is ${parts(v.c)}: ${v.c} × ${m} = ${ans}.`, answerLine(ans)];
      }
      case 'change': {
        const m = v.added / (v.c - v.b);
        return [`The first group does not change, so the second group goes from ${parts(v.b)} to ${parts(v.c)}.`,
          `The ${v.added} added are ${parts(v.c - v.b)}, so one part is ${v.added} ÷ ${v.c - v.b} = ${m}.`,
          `The first group is ${parts(v.a)}: ${v.a} × ${m} = ${ans}.`, answerLine(ans)];
      }
      default: {
        const m = ans / v.a;
        const A = xTerm(v.a), B = xTerm(v.b);
        return [`Call the ages now ${A} and ${B}. In ${plural(v.s, 'year')} they are ${A} + ${v.s} and ${B} + ${v.s}, in the ratio ${v.c}:${v.d}.`,
          `So ${v.d} × (${A} + ${v.s}) = ${v.c} × (${B} + ${v.s}), which gives x = ${m}. Check: ${ans + v.s} and ${v.b * m + v.s} are in the ratio ${v.c}:${v.d}.`,
          `The first age now is ${v.a} × ${m} = ${ans}.`, answerLine(ans)];
      }
    }
  },
};

/* ---------- speed, distance and time ---------- */

const SPEEDS = [30, 40, 45, 50, 55, 60, 65, 70, 75, 80];
const HARMONIC = [[30, 60], [40, 60], [60, 90], [45, 90], [20, 30], [36, 45], [48, 80], [50, 75], [60, 120]];

/** Reads a decimal number of hours as hours and minutes the wrong way: 1.5 hours as 1:50. */
function decimalSlip(min) {
  const h = Math.floor(min / 60);
  const frac = Math.round(((min % 60) / 60) * 100);
  return h * 60 + frac;
}

const SPEED = {
  kind: v => (v.variant === 'arrival' || v.variant === 'catch_up_clock' ? 'clock' : 'integer'),
  variants: {
    2: ['distance', 'time'],
    3: ['arrival', 'opposite'],
    4: ['opposite', 'catch_up'],
    5: ['catch_up_clock', 'avg_speed'],
  },
  build(variant, level, rng) {
    const unit = rng.pick(['km', 'miles']);
    return retry(() => {
      if (variant === 'distance') return { variant, unit, v: rng.pick(SPEEDS), hours: rng.int(2, 6) };
      if (variant === 'time') { const v = rng.pick(SPEEDS); return { variant, unit, dist: v * rng.int(2, 7), v }; }
      if (variant === 'arrival') {
        const v = rng.pick([40, 48, 50, 60, 72, 80, 90]);
        const mins = rng.pick(range(45, 270, 15));
        const dist = (v * mins) / 60;
        if (!isInt(dist)) return null;
        return { variant, unit, start: toClock(randomClock(rng, 6, 14)), dist, v };
      }
      if (variant === 'opposite') {
        const v1 = rng.pick(SPEEDS), v2 = rng.pick(SPEEDS);
        const gap = (v1 + v2) * rng.int(2, 6);
        if (v1 === v2 || gap > 1000) return null;
        return { variant, unit, v1, v2, gap };
      }
      if (variant === 'catch_up') {
        const v1 = rng.pick([40, 45, 50, 60]), dv = rng.pick([10, 15, 20, 30]), h = rng.int(2, 3);
        const t = (v1 * h) / dv;
        if (!isInt(t) || t > 9) return null;
        return { variant, unit, v1, v2: v1 + dv, h };
      }
      if (variant === 'catch_up_clock') {
        const v1 = rng.pick([40, 45, 50, 60]), dv = rng.pick([10, 15, 20, 30]), delay = rng.pick([30, 60, 90, 120]);
        const lead = (v1 * delay) / 60, mins = (lead * 60) / dv;
        if (!isInt(lead) || !isInt(mins) || mins % 5 !== 0 || mins > 300) return null;
        const start1 = randomClock(rng, 6, 11);
        return { variant, unit, start1: toClock(start1), start2: toClock(start1 + delay), v1, v2: v1 + dv };
      }
      const [v1, v2] = rng.shuffle(rng.pick(HARMONIC));
      const base = lcm(v1, v2);
      const dist = base * rng.int(1, Math.max(1, Math.floor(360 / base)));
      return { variant, unit, dist, v1, v2 };
    }, 'speed');
  },
  solve(v) {
    switch (v.variant) {
      case 'distance': return v.v * v.hours;
      case 'time': return v.dist / v.v;
      case 'arrival': return toClock(toMin(v.start) + (v.dist * 60) / v.v);
      case 'opposite': return v.gap / (v.v1 + v.v2);
      case 'catch_up': return (v.v1 * v.h) / (v.v2 - v.v1);
      case 'catch_up_clock': {
        const delay = toMin(v.start2) - toMin(v.start1);
        return toClock(toMin(v.start2) + (v.v1 * delay) / (v.v2 - v.v1));
      }
      case 'avg_speed': return (2 * v.dist) / (v.dist / v.v1 + v.dist / v.v2);
      default: throw new Error(`unknown variant ${v.variant}`);
    }
  },
  fill(v) {
    switch (v.variant) {
      case 'distance': return { a: v.v, b: v.hours };
      case 'time': return { a: v.dist, b: v.v };
      case 'arrival': return { a: clock12(v.start), b: v.dist, c: v.v };
      case 'opposite': return { a: v.v1, b: v.v2, c: v.gap };
      case 'catch_up': return { a: v.v1, b: v.h, c: v.v2 };
      case 'catch_up_clock': return { a: clock12(v.start1), b: clock12(v.start2), c: v.v1, d: v.v2 };
      default: return { a: v.dist, b: v.v1, c: v.v2 };
    }
  },
  mistakes(v, ans) {
    switch (v.variant) {
      case 'distance': return [v.v + v.hours, v.v * (v.hours + 1), v.v * (v.hours - 1), v.v / v.hours];
      case 'time': return [v.dist / (v.v + 10), v.dist / (v.v - 10), ans + 1, ans - 1];
      case 'arrival': {
        const s = toMin(v.start), mins = (v.dist * 60) / v.v;
        return [s + decimalSlip(mins), s + mins + 60, s + mins - 30, s + Math.floor(mins / 60) * 60].map(toClock);
      }
      case 'opposite': return [v.gap / Math.abs(v.v1 - v.v2), v.gap / v.v1, v.gap / v.v2, ans * 2];
      case 'catch_up': return [ans + v.h, (v.v1 * v.h) / (v.v1 + v.v2), (v.v2 * v.h) / (v.v2 - v.v1), v.h];
      case 'catch_up_clock': {
        const s1 = toMin(v.start1), s2 = toMin(v.start2), delay = s2 - s1, lead = (v.v1 * delay) / 60;
        const mins = (lead * 60) / (v.v2 - v.v1);
        return [s1 + mins, s2 + (lead * 60) / v.v2, s2 + mins + delay, s2 + (lead * 60) / (v.v1 + v.v2)]
          .filter(m => isInt(m) && m % 5 === 0).map(toClock);
      }
      default: return [(v.v1 + v.v2) / 2, v.dist / v.v1 + v.dist / v.v2, Math.abs(v.v1 - v.v2), ans + 5];
    }
  },
  explain(v, ans) {
    const u = v.unit;
    switch (v.variant) {
      case 'distance': return [`Distance = speed × time.`, `${v.v} × ${v.hours} = ${ans} ${u}.`, answerLine(ans)];
      case 'time': return [`Time = distance ÷ speed.`, `${v.dist} ÷ ${v.v} = ${plural(ans, 'hour')}.`, answerLine(ans)];
      case 'arrival': {
        const mins = (v.dist * 60) / v.v;
        const said = hoursWords(mins) === durText(mins) ? '' : `, which is ${durText(mins)}`;
        return [`Time = distance ÷ speed = ${v.dist} ÷ ${v.v} = ${hoursWords(mins)}${said}.`,
          `${clock12(v.start)} + ${durText(mins)} = ${clock12(ans)}.`, answerLine(clock12(ans))];
      }
      case 'opposite':
        return [`Every hour the distance between them changes by ${v.v1} + ${v.v2} = ${v.v1 + v.v2} ${u}.`,
          `${v.gap} ÷ ${v.v1 + v.v2} = ${plural(ans, 'hour')}.`, answerLine(ans)];
      case 'catch_up': {
        const lead = v.v1 * v.h, dv = v.v2 - v.v1;
        return [`When the second one sets out, the first is already ${v.v1} × ${v.h} = ${lead} ${u} ahead.`,
          `The gap closes by ${v.v2} - ${v.v1} = ${dv} ${u} every hour, so it takes ${lead} ÷ ${dv} = ${plural(ans, 'hour')}.`, answerLine(ans)];
      }
      case 'catch_up_clock': {
        const delay = toMin(v.start2) - toMin(v.start1), lead = (v.v1 * delay) / 60, dv = v.v2 - v.v1;
        const mins = (lead * 60) / dv;
        return [`From ${clock12(v.start1)} to ${clock12(v.start2)} the first one goes ${v.v1} × ${hoursText(delay)} = ${lead} ${u}.`,
          `The gap closes by ${v.v2} - ${v.v1} = ${dv} ${u} every hour, so it takes ${lead} ÷ ${dv} = ${mins === 60 ? '1 hour' : mins < 60 ? `${hoursText(mins)} of an hour` : `${hoursText(mins)} hours`}${mins === 60 ? '' : ` (${durText(mins)})`}.`,
          `${clock12(v.start2)} + ${durText(mins)} = ${clock12(ans)}.`, answerLine(clock12(ans))];
      }
      default: {
        const t1 = v.dist / v.v1, t2 = v.dist / v.v2;
        return [`Going: ${v.dist} ÷ ${v.v1} = ${plural(t1, 'hour')}. Coming back: ${v.dist} ÷ ${v.v2} = ${plural(t2, 'hour')}.`,
          `Average speed = total distance ÷ total time = ${2 * v.dist} ÷ ${t1 + t2} = ${ans} ${u} per hour (not the average of the two speeds).`,
          answerLine(ans)];
      }
    }
  },
};

/* ---------- work and rate ---------- */

const WORK_PAIRS = [];
for (let x = 2; x <= 30; x++) for (let y = x + 1; y <= 30; y++) if (isInt((x * y) / (x + y))) WORK_PAIRS.push([x, y]);

/** Combined rates (r1 + r2) the work questions divide by. */
export const FRIENDLY_RATES = [10, 12, 15, 20, 24, 25, 30, 40, 50, 60];

/** Splits a friendly combined rate into two different whole rates, each at least lo. */
function splitRate(rng, lo, sums) {
  const s = rng.pick(sums), r1 = rng.int(lo, s - lo), r2 = s - r1;
  return r1 === r2 ? null : [r1, r2];
}

const WORK = {
  kind: v => (v.variant === 'late_start' ? 'clock' : 'integer'),
  variants: { 3: ['together', 'rate_time'], 4: ['together', 'late_start'], 5: ['late_start', 'remaining'] },
  build(variant, level, rng) {
    return retry(() => {
      if (variant === 'together') {
        const pairs = level === 3 ? WORK_PAIRS.filter(([, y]) => y <= 15) : WORK_PAIRS;
        const [x, y] = rng.shuffle(rng.pick(pairs));
        return { variant, x, y, unit: Math.max(x, y) <= 12 ? 'hours' : 'minutes' };
      }
      if (variant === 'rate_time') {
        const split = splitRate(rng, 4, FRIENDLY_RATES), mins = rng.int(3, 15);
        if (!split) return null;
        const [r1, r2] = split;
        if ((r1 + r2) * mins > 900) return null;
        return { variant, r1, r2, total: (r1 + r2) * mins };
      }
      if (variant === 'late_start') {
        const hard = level === 5;
        const split = splitRate(rng, hard ? 8 : 4, FRIENDLY_RATES.filter(s => (hard ? s >= 24 : s >= 15 && s <= 40)));
        if (!split) return null;
        const [r1, r2] = split;
        const lateMin = rng.pick(hard ? [5, 10, 15, 20] : [5, 10]);
        const together = rng.pick(hard ? range(10, 30, 5) : [5, 10, 15, 20]);
        return { variant, total: r1 * lateMin + (r1 + r2) * together, r1, r2, lateMin, startHHMM: toClock(randomClock(rng, 7, 14)) };
      }
      const x = rng.int(3, 24), y = rng.int(3, 24), k = rng.int(2, 6);
      if (x === y || k >= x) return null;
      const L = lcm(x, y), rem = L - (k * L) / x;
      if (L > 120 || !isInt(rem / (L / x + L / y))) return null;
      return { variant, x, y, k };
    }, 'work');
  },
  solve(v) {
    switch (v.variant) {
      case 'together': return (v.x * v.y) / (v.x + v.y);
      case 'rate_time': return v.total / (v.r1 + v.r2);
      case 'late_start': {
        const rest = v.total - v.r1 * v.lateMin;
        return toClock(toMin(v.startHHMM) + v.lateMin + rest / (v.r1 + v.r2));
      }
      case 'remaining': {
        const L = lcm(v.x, v.y);
        return (L - (v.k * L) / v.x) / (L / v.x + L / v.y);
      }
      default: throw new Error(`unknown variant ${v.variant}`);
    }
  },
  fill(v) {
    switch (v.variant) {
      case 'together': return { a: v.x, b: v.y };
      case 'rate_time': return { a: v.r1, b: v.r2, c: v.total };
      case 'late_start': return { a: clock12(v.startHHMM), b: `${v.r1} and ${v.r2}`, c: v.lateMin, d: v.total };
      default: return { a: v.x, b: v.y, c: v.k };
    }
  },
  mistakes(v, ans) {
    switch (v.variant) {
      case 'together': return [(v.x + v.y) / 2, v.x + v.y, Math.abs(v.x - v.y), Math.min(v.x, v.y) / 2];
      case 'rate_time': return [v.total / v.r1, v.total / v.r2, v.total / (2 * Math.max(v.r1, v.r2)), v.total / Math.abs(v.r1 - v.r2), ans * 2];
      case 'late_start': {
        const s = toMin(v.startHHMM), rest = v.total - v.r1 * v.lateMin, together = rest / (v.r1 + v.r2);
        return [s + together, s + v.total / (v.r1 + v.r2), s + 2 * v.lateMin + together, s + v.lateMin + v.total / (v.r1 + v.r2)]
          .filter(m => isInt(m) && m % 5 === 0).map(toClock);
      }
      default: {
        const L = lcm(v.x, v.y), rem = L - (v.k * L) / v.x;
        // the head start credited to the wrong one: the second does those first hours
        const wrong = (L - (v.k * L) / v.y) / (L / v.x + L / v.y);
        return [ans + v.k, rem / (L / v.y), (v.x * v.y) / (v.x + v.y), wrong, v.x - v.k];
      }
    }
  },
  explain(v, ans) {
    switch (v.variant) {
      case 'together': {
        const L = lcm(v.x, v.y), s = L / v.x + L / v.y, one = v.unit === 'hours' ? 'hour' : 'minute';
        return [`In one ${one}, the first does 1/${v.x} of the job and the second does 1/${v.y}.`,
          `Together: ${L / v.x}/${L} + ${L / v.y}/${L} = ${fracSteps(s, L)} of the job per ${one}, so the whole job takes ${plural(ans, one)}.`,
          answerLine(ans)];
      }
      case 'rate_time':
        return [`Together they do ${v.r1} + ${v.r2} = ${v.r1 + v.r2} per minute.`,
          `${v.total} ÷ ${v.r1 + v.r2} = ${plural(ans, 'minute')}.`, answerLine(ans)];
      case 'late_start': {
        const s = toMin(v.startHHMM), done = v.r1 * v.lateMin, rest = v.total - done, both = v.r1 + v.r2;
        const join = toClock(s + v.lateMin);
        return [`From ${clock12(v.startHHMM)} to ${clock12(join)} only the first one works: ${v.r1} × ${v.lateMin} = ${done}.`,
          `Still to do: ${v.total} - ${done} = ${rest}. Together they do ${v.r1} + ${v.r2} = ${both} per minute, so ${rest} ÷ ${both} = ${plural(rest / both, 'minute')}.`,
          `${clock12(join)} + ${plural(rest / both, 'minute')} = ${clock12(ans)}.`, answerLine(clock12(ans))];
      }
      default: {
        const L = lcm(v.x, v.y), ra = L / v.x, rb = L / v.y, rem = L - v.k * ra;
        return [`Think of the job as ${plural(L, 'unit')}: the first does ${plural(ra, 'unit')} an hour and the second does ${rb}.`,
          `In ${plural(v.k, 'hour')} the first does ${v.k} × ${ra} = ${plural(v.k * ra, 'unit')}, so ${L} - ${v.k * ra} = ${plural(rem, 'unit')} ${rem === 1 ? 'remains' : 'remain'}.`,
          `Together they do ${plural(ra + rb, 'unit')} an hour: ${rem} ÷ ${ra + rb} = ${plural(ans, 'hour')}.`, answerLine(ans)];
      }
    }
  },
};

/* ---------- number properties ---------- */

const isPrime = n => { if (n < 2 || !isInt(n)) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
const PROPS = {
  even: x => isInt(x) && mod(x, 2) === 0,
  odd: x => isInt(x) && mod(x, 2) === 1,
  positive: x => x > 0,
  negative: x => x < 0,
  prime: isPrime,
};

// Catalog variants: each expression, how to compute it, and why the true statement about it holds.
// An item may restrict which properties it is paired with. why: null marks an item that is only
// ever offered as a wrong statement (it would be true whatever the given says, or it can go either way).
const CATALOGS = {
  parity: {
    samples: () => { const out = []; for (const n of [1, 3, 5, 7, 9, 11, 13]) for (const m of [2, 4, 6, 8, 10, 12]) out.push([n, m]); return out; },
    example: [3, 4], exampleText: 'n = 3 and m = 4',
    props: ['even', 'odd'],
    items: {
      'n + m': { f: (n, m) => n + m, why: 'odd + even is always odd' },
      'n × m': { f: (n, m) => n * m, why: 'odd × even is always even' },
      'n + 1': { f: n => n + 1, why: 'odd + 1 is always even' },
      'm + 1': { f: (n, m) => m + 1, why: 'even + 1 is always odd' },
      'n × n': { f: n => n * n, why: 'odd × odd is always odd' },
      'm × m': { f: (n, m) => m * m, why: 'even × even is always even' },
      'n + n': { f: n => n + n, why: null }, // even for any n, so never the key
      '3 × n': { f: n => 3 * n, why: 'odd × odd is always odd' },
      'n × m + 1': { f: (n, m) => n * m + 1, why: 'n × m is even, and even + 1 is odd' },
      'n + m + 1': { f: (n, m) => n + m + 1, why: 'n + m is odd, and odd + 1 is even' },
      '2 × m + n': { f: (n, m) => 2 * m + n, why: '2 × m is even, and even + odd is odd' },
    },
  },
  sign: {
    samples: () => { const out = []; for (const a of [-1, -2, -3, -5, -10, -12]) for (const b of [1, 2, 3, 5, 10, 12]) out.push([a, b]); return out; },
    example: [-2, 3], exampleText: 'a = -2 and b = 3',
    props: ['positive', 'negative'],
    items: {
      'a × b': { f: (a, b) => a * b, why: 'negative × positive is always negative' },
      'a - b': { f: (a, b) => a - b, why: 'taking a positive number away from a negative number makes it even more negative' },
      'b - a': { f: (a, b) => b - a, why: 'subtracting a negative number is the same as adding a positive one' },
      'a × a': { f: a => a * a, why: 'negative × negative is always positive' },
      'b ÷ a': { f: (a, b) => b / a, why: 'positive ÷ negative is always negative' },
      'a × b × b': { f: (a, b) => a * b * b, why: 'b × b is positive, and negative × positive is negative' },
      '-a': { f: a => -a, why: 'the opposite of a negative number is positive' },
      'a + b': { f: (a, b) => a + b, why: null },
    },
  },
  prime: {
    samples: () => [3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37].map(p => [p]),
    example: [7], exampleText: 'p = 7',
    props: ['even', 'odd', 'prime'],
    items: {
      p: { f: p => p, why: 'every prime greater than 2 is odd, because an even number greater than 2 can be divided by 2', props: ['even', 'odd'] },
      'p + 1': { f: p => p + 1, why: 'p is odd, so p + 1 is even' },
      'p + 2': { f: p => p + 2, why: 'p is odd, so p + 2 is odd' },
      'p × p': { f: p => p * p, why: 'p is odd, and odd × odd is odd' },
      '2 × p': { f: p => 2 * p, why: null }, // even for any p, so never the key
      'p + p': { f: p => p + p, why: null },
      '3 × p': { f: p => 3 * p, why: 'p is odd, and odd × odd is odd' },
    },
  },
};

const modExpr = ({ mul, add }) => `${mul === 1 ? '' : mul}n${add > 0 ? ` + ${add}` : add < 0 ? ` - ${-add}` : ''}`;
const modTrue = (k, r, { mul, add, j }) => mod(mul * k, j) === 0 && mod(mul * r + add, j) === 0;
const isModVariant = v => v.variant === 'mod' || v.variant === 'mod0';

function statementText(v, s) {
  return isModVariant(v) ? `${modExpr(s)} is a multiple of ${s.j}` : `${s.e} is ${s.prop}`;
}

function statementTrue(v, s) {
  if (isModVariant(v)) return modTrue(v.k, v.r, s);
  const cat = CATALOGS[v.variant];
  const item = cat.items[s.e];
  return cat.samples().every(args => PROPS[s.prop](item.f(...args)));
}

function buildCatalogStatements(variant, rng) {
  const cat = CATALOGS[variant];
  const v = { variant };
  const pairings = e => (cat.items[e].props || cat.props).map(prop => ({ e, prop }));
  const exprs = rng.shuffle(Object.keys(cat.items));
  const keyExpr = exprs.find(e => cat.items[e].why && pairings(e).some(s => statementTrue(v, s)));
  const key = rng.pick(pairings(keyExpr).filter(s => statementTrue(v, s)));
  const falses = [];
  for (const e of exprs) {
    if (e === keyExpr || falses.length === OPTIONS - 1) continue;
    const f = pairings(e).filter(s => !statementTrue(v, s));
    if (f.length) falses.push(rng.pick(f));
  }
  return { variant, statements: rng.shuffle([key, ...falses]) };
}

const divisors = k => range(2, k - 1).filter(d => k % d === 0);
/** True for every n, whatever n is: "2n + 4 is a multiple of 2". Never offered. */
const trivial = ({ mul, add, j }) => mul % j === 0 && mod(add, j) === 0;

function buildModStatements(variant, rng) {
  return retry(() => {
    const k = variant === 'mod0' ? rng.pick([4, 6, 8, 9, 10, 12, 15]) : rng.int(3, 9);
    const r = variant === 'mod0' ? 0 : rng.int(1, k - 1);
    const v = { variant, k, r };
    // Candidate keys: statements that follow from the given in one step.
    const keys = (variant === 'mod0'
      ? [...divisors(k).map(d => ({ mul: 1, add: 0, j: d })), { mul: 2, add: 0, j: 2 * k }, { mul: 1, add: k, j: k }, { mul: 3, add: 0, j: 3 * k }]
      : [{ mul: 1, add: k - r, j: k }, { mul: 1, add: -r, j: k }, { mul: 1, add: 2 * k - r, j: k }, { mul: 2, add: mod(-2 * r, k), j: k }])
      .filter(s => modTrue(k, r, s) && !trivial(s));
    // Wrong ones in the same shapes: another remainder, a multiple of 2k, a number that does not divide k.
    const pool = [];
    for (const add of range(0, k)) pool.push({ mul: 1, add, j: k });
    for (const mul of [2, 3]) pool.push({ mul, add: 0, j: k }, { mul, add: 0, j: 2 * k });
    for (const j of range(2, 12)) pool.push({ mul: 1, add: 0, j });
    pool.push({ mul: 1, add: 0, j: 2 * k }, { mul: 2, add: 1, j: k });
    const falses = pool.filter(s => !modTrue(k, r, s) && !trivial(s));
    if (!keys.length) return null;
    const key = rng.pick(keys);
    // A tempting wrong one first: "n + r" for a remainder, "a multiple of 2k" for a multiple of k.
    const tempting = variant === 'mod' ? { mul: 1, add: r, j: k } : { mul: 1, add: 0, j: 2 * k };
    const chosen = [];
    const texts = new Set([statementText(v, key)]);
    const tryAdd = s => {
      const txt = statementText(v, s);
      if (chosen.length < OPTIONS - 1 && !texts.has(txt) && !modTrue(k, r, s)) { texts.add(txt); chosen.push(s); }
    };
    tryAdd(tempting);
    for (const s of rng.shuffle(falses)) tryAdd(s);
    if (chosen.length < OPTIONS - 1) return null;
    return { ...v, statements: rng.shuffle([key, ...chosen]) };
  }, 'number property');
}

const NUMBER_PROPS = {
  kind: 'statement',
  variants: { 1: ['parity'], 2: ['parity', 'mod0', 'prime'], 3: ['mod', 'sign', 'prime'] },
  build(variant, level, rng) {
    return variant === 'mod' || variant === 'mod0' ? buildModStatements(variant, rng) : buildCatalogStatements(variant, rng);
  },
  solve(v) {
    const trues = v.statements.filter(s => statementTrue(v, s));
    if (trues.length !== 1) throw new Error(`expected exactly one true statement, found ${trues.length}`);
    return statementText(v, trues[0]);
  },
  fill: v => (v.variant === 'mod0' ? { a: v.k } : v.variant === 'mod' ? { a: v.k, b: v.r } : {}),
  mistakes: v => v.statements.filter(s => !statementTrue(v, s)).map(s => statementText(v, s)),
  explain(v, ans) {
    const key = v.statements.find(s => statementTrue(v, s));
    if (isModVariant(v)) {
      const c = key.mul * v.r + key.add, km = key.mul * v.k;
      const form = `${km}t${c > 0 ? ` + ${c}` : c < 0 ? ` - ${-c}` : ''}`;
      const reason = c === 0 || c === km ? `${km} is a multiple of ${key.j}` : `both ${km} and ${c} are multiples of ${key.j}`;
      return [
        v.r === 0 ? `n is a multiple of ${v.k}, so n = ${v.k}t for some whole number t.` : `n = ${v.k}t + ${v.r} for some whole number t.`,
        `Then ${modExpr(key)} = ${form}, and ${reason}, so ${modExpr(key)} is always a multiple of ${key.j}. Each of the other statements fails for at least one n.`,
        `So the answer is: ${ans}.`,
      ];
    }
    const cat = CATALOGS[v.variant];
    const item = cat.items[key.e];
    return [
      `Try ${cat.exampleText}: ${key.e} = ${item.f(...cat.example)}, which is ${key.prop}.`,
      `This holds for every choice: ${item.why}. Each of the other statements fails for at least one choice.`,
      `So the answer is: ${ans}.`,
    ];
  },
};

/* ---------- probability ---------- */

const diceCount = s => 6 - Math.abs(s - 7);

const PROBABILITY = {
  kind: 'fraction',
  variants: { 2: ['single', 'not', 'numbers'], 3: ['not', 'numbers', 'replace', 'dice'], 4: ['replace', 'no_replace', 'dice'] },
  build(variant, level, rng) {
    return retry(() => {
      if (variant === 'single' || variant === 'not') {
        const want = rng.int(1, 8), b = rng.int(1, 8), c = rng.int(1, 8);
        if (want + b + c > 20) return null;
        return { variant, want, b, c };
      }
      if (variant === 'numbers') {
        const n = rng.int(10, level === 2 ? 30 : 40), k = rng.int(2, 9);
        if (Math.floor(n / k) < 2) return null;
        return { variant, n, k };
      }
      if (variant === 'replace' || variant === 'no_replace') {
        const want = rng.int(2, 6), other = rng.int(1, 6);
        if (want + other > 12) return null;
        return { variant, want, other };
      }
      return { variant, s: rng.int(2, 12) };
    }, 'probability');
  },
  solve(v) {
    let f;
    switch (v.variant) {
      case 'single': f = [v.want, v.want + v.b + v.c]; break;
      case 'not': f = [v.b + v.c, v.want + v.b + v.c]; break;
      case 'numbers': f = [Math.floor(v.n / v.k), v.n]; break;
      case 'replace': { const t = v.want + v.other; f = [v.want * v.want, t * t]; break; }
      case 'no_replace': { const t = v.want + v.other; f = [v.want * (v.want - 1), t * (t - 1)]; break; }
      case 'dice': f = [diceCount(v.s), 36]; break;
      default: throw new Error(`unknown variant ${v.variant}`);
    }
    const g = gcd(f[0], f[1]);
    return [f[0] / g, f[1] / g];
  },
  fill(v) {
    switch (v.variant) {
      case 'single': case 'not': return { a: v.want, b: v.b, c: v.c };
      case 'numbers': return { a: v.n, b: v.k };
      case 'replace': case 'no_replace': return { a: v.want, b: v.other };
      default: return { a: v.s };
    }
  },
  mistakes(v) {
    switch (v.variant) {
      case 'single': { const t = v.want + v.b + v.c; return [[v.want, t - v.want], [v.b, t], [v.c, t], [t - v.want, t], [1, 3]]; }
      case 'not': { const t = v.want + v.b + v.c; return [[v.want, t], [v.b + v.c, v.want], [v.b, t], [v.c, t], [2, 3]]; }
      case 'numbers': { const c = Math.floor(v.n / v.k); return [[1, v.k], [c + 1, v.n], [c - 1, v.n], [v.n - c, v.n], [c, v.n - 1]]; }
      case 'replace': {
        const w = v.want, t = w + v.other;
        return [[w * (w - 1), t * (t - 1)], [w, t], [2 * w, t], [w, t * t], [w * w, t * t * 2]];
      }
      case 'no_replace': {
        const w = v.want, t = w + v.other;
        return [[w * w, t * t], [w, t], [w - 1, t - 1], [w * (w - 1), t * t]];
      }
      default: {
        const c = diceCount(v.s);
        return [[1, 11], [c, 12], [Math.ceil(c / 2), 36], [1, 6], [c, 6]];
      }
    }
  },
  explain(v, ans) {
    const key = fracText(ans);
    switch (v.variant) {
      case 'single': case 'not': {
        const t = v.want + v.b + v.c, good = v.variant === 'single' ? v.want : v.b + v.c;
        const which = v.variant === 'single'
          ? `${v.want} of them ${v.want === 1 ? 'is' : 'are'} the kind asked about`
          : `${v.b} + ${v.c} = ${good} of them ${good === 1 ? 'is' : 'are'} not the kind named`;
        return [`There are ${v.want} + ${v.b} + ${v.c} = ${t} in all, and ${which}.`,
          `Probability = ${fracSteps(good, t)}.`, answerLine(key)];
      }
      case 'numbers': {
        const c = Math.floor(v.n / v.k);
        const list = c <= 6 ? listText(range(v.k, c * v.k, v.k)) : `${v.k}, ${2 * v.k}, ${3 * v.k}, ... , ${c * v.k}`;
        return [`The multiples of ${v.k} from 1 to ${v.n} are ${list}: that is ${c} numbers out of ${v.n}.`,
          `Probability = ${fracSteps(c, v.n)}.`, answerLine(key)];
      }
      case 'replace': {
        const w = v.want, t = w + v.other;
        return [`Each draw has a chance of ${w}/${t}, because the first one is put back before the second draw.`,
          `Both: ${w}/${t} × ${w}/${t} = ${fracSteps(w * w, t * t)}.`, answerLine(key)];
      }
      case 'no_replace': {
        const w = v.want, t = w + v.other;
        return [`First pick: ${w}/${t}. One is now gone, so the second pick: ${w - 1}/${t - 1}.`,
          `Both: ${w}/${t} × ${w - 1}/${t - 1} = ${fracSteps(w * (w - 1), t * (t - 1))}.`, answerLine(key)];
      }
      default: {
        const pairs = [];
        for (let x = 1; x <= 6; x++) { const y = v.s - x; if (y >= 1 && y <= 6) pairs.push(`${x}+${y}`); }
        return [`Two dice give 6 × 6 = 36 equally likely results. The ones that add up to ${v.s} are ${pairs.join(', ')}: ${pairs.length} of them.`,
          `Probability = ${fracSteps(pairs.length, 36)}.`, answerLine(key)];
      }
    }
  },
};

/* ---------- geometry ---------- */

const TRIPLES = [[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17], [9, 12, 15], [12, 16, 20], [15, 20, 25], [10, 24, 26], [20, 21, 29]];

const GEOMETRY = {
  kind: 'integer',
  variants: { 3: ['rect_area', 'square_area', 'triangle_angle'], 4: ['iso_base', 'iso_apex', 'hyp', 'leg', 'rect_perimeter', 'scale'] },
  build(variant, level, rng) {
    const unit = rng.pick(['meters', 'feet']);
    return retry(() => {
      switch (variant) {
        case 'rect_area': { const length = rng.int(4, 20), w = rng.int(2, length - 1); return { variant, unit, perimeter: 2 * (length + w), length }; }
        case 'square_area': return { variant, unit, perimeter: 4 * rng.int(3, 20) };
        case 'triangle_angle': {
          const a = rng.int(4, 22) * 5, b = rng.int(4, 22) * 5;
          return a + b <= 160 ? { variant, a, b } : null;
        }
        case 'iso_base': return { variant, apex: rng.int(2, 14) * 10 };
        case 'iso_apex': return { variant, base: rng.int(6, 17) * 5 };
        case 'hyp': { const [a, b] = rng.shuffle(rng.pick(TRIPLES).slice(0, 2)); return { variant, unit, a, b }; }
        case 'leg': { const [a, b, c] = rng.pick(TRIPLES); return { variant, unit, c, a: rng.pick([a, b]) }; }
        case 'rect_perimeter': { const length = rng.int(3, 15), w = rng.int(2, 15); return length === w ? null : { variant, unit, area: length * w, side: length }; }
        default: return { variant, unit, area: rng.int(10, 60), k1: rng.int(2, 4), k2: rng.int(2, 4) };
      }
    }, 'geometry');
  },
  solve(v) {
    switch (v.variant) {
      case 'rect_area': return v.length * (v.perimeter / 2 - v.length);
      case 'square_area': return (v.perimeter / 4) ** 2;
      case 'triangle_angle': return 180 - v.a - v.b;
      case 'iso_base': return (180 - v.apex) / 2;
      case 'iso_apex': return 180 - 2 * v.base;
      case 'hyp': return Math.sqrt(v.a * v.a + v.b * v.b);
      case 'leg': return Math.sqrt(v.c * v.c - v.a * v.a);
      case 'rect_perimeter': return 2 * (v.side + v.area / v.side);
      case 'scale': return v.area * v.k1 * v.k2;
      default: throw new Error(`unknown variant ${v.variant}`);
    }
  },
  fill(v) {
    switch (v.variant) {
      case 'rect_area': return { a: v.perimeter, b: v.length };
      case 'square_area': return { a: v.perimeter };
      case 'triangle_angle': return { a: v.a, b: v.b };
      case 'iso_base': return { a: v.apex };
      case 'iso_apex': return { a: v.base };
      case 'hyp': return { a: v.a, b: v.b };
      case 'leg': return { a: v.c, b: v.a };
      case 'rect_perimeter': return { a: v.area, b: v.side };
      default: return { a: v.area, b: v.k1, c: v.k2 };
    }
  },
  mistakes(v, ans) {
    switch (v.variant) {
      case 'rect_area': { const w = v.perimeter / 2 - v.length; return [2 * ans, (v.perimeter / 4) ** 2, (v.length * v.perimeter) / 2, v.length + w]; }
      case 'square_area': { const s = v.perimeter / 4; return [s, (v.perimeter / 2) ** 2, 2 * s, s * s * 2]; }
      case 'triangle_angle': return [360 - v.a - v.b, v.a + v.b, 180 - v.a, 180 - v.b];
      case 'iso_base': return [180 - v.apex, 180 - 2 * v.apex, v.apex, 90 - v.apex];
      case 'iso_apex': return [180 - v.base, v.base, 90 - v.base, 2 * v.base];
      case 'hyp': return [v.a + v.b, (v.a * v.b) / 2, v.a * v.a + v.b * v.b];
      case 'leg': return [v.c - v.a, v.c + v.a, v.c * v.c - v.a * v.a];
      case 'rect_perimeter': { const w = v.area / v.side; return [v.side + w, w, 4 * v.side, 2 * v.side + w]; }
      default: return [v.area * (v.k1 + v.k2), v.area * v.k1, v.area * v.k2, v.area + v.k1 * v.k2];
    }
  },
  explain(v, ans) {
    const u = v.unit;
    switch (v.variant) {
      case 'rect_area': {
        const half = v.perimeter / 2, w = half - v.length;
        return [`Length + width is half the perimeter: ${v.perimeter} ÷ 2 = ${half}, so the width is ${half} - ${v.length} = ${w}.`,
          `Area = ${v.length} × ${w} = ${ans} square ${u}.`, answerLine(ans)];
      }
      case 'square_area': {
        const s = v.perimeter / 4;
        return [`A square has four equal sides, so each side is ${v.perimeter} ÷ 4 = ${s}.`, `Area = ${s} × ${s} = ${ans} square ${u}.`, answerLine(ans)];
      }
      case 'triangle_angle':
        return [`The angles of a triangle add up to 180 degrees.`, `180 - ${v.a} - ${v.b} = ${ans}.`, answerLine(ans)];
      case 'iso_base':
        return [`The angles add up to 180, so the two equal angles together are 180 - ${v.apex} = ${180 - v.apex}.`,
          `Each one is ${180 - v.apex} ÷ 2 = ${ans}.`, answerLine(ans)];
      case 'iso_apex':
        return [`The two equal angles together are 2 × ${v.base} = ${2 * v.base}.`,
          `The angles add up to 180, so the third angle is 180 - ${2 * v.base} = ${ans}.`, answerLine(ans)];
      case 'hyp':
        return [`In a right triangle, leg² + leg² = (longest side)²: ${v.a}² + ${v.b}² = ${v.a * v.a} + ${v.b * v.b} = ${v.a * v.a + v.b * v.b}.`,
          `${ans} × ${ans} = ${ans * ans}, so the longest side is ${ans} ${u}.`, answerLine(ans)];
      case 'leg':
        return [`The ladder, the wall and the ground make a right triangle with the ladder as the longest side: ${v.c}² - ${v.a}² = ${v.c * v.c} - ${v.a * v.a} = ${v.c * v.c - v.a * v.a}.`,
          `${ans} × ${ans} = ${ans * ans}, so the ladder reaches ${ans} ${u} up the wall.`, answerLine(ans)];
      case 'rect_perimeter': {
        const w = v.area / v.side;
        return [`The other side is ${v.area} ÷ ${v.side} = ${w}.`, `Perimeter = 2 × (${v.side} + ${w}) = ${ans} ${u}.`, answerLine(ans)];
      }
      default:
        return [`Multiplying the length by ${v.k1} multiplies the area by ${v.k1}, and multiplying the width by ${v.k2} multiplies it by ${v.k2} again.`,
          `New area = ${v.area} × ${v.k1} × ${v.k2} = ${ans} square ${u}.`, answerLine(ans)];
    }
  },
};

/* ---------- registry ---------- */

const IMPL = {
  percent_of: PERCENT_OF, percent_change: PERCENT_CHANGE, average: AVERAGE, ratio: RATIO,
  speed: SPEED, work: WORK, number_props: NUMBER_PROPS, probability: PROBABILITY, geometry: GEOMETRY,
};

const kindOf = (impl, values) => (typeof impl.kind === 'function' ? impl.kind(values) : impl.kind);

/** Recomputes the answer from meta.family and meta.values. Fractions come back as [num, den], clock times as 'HH:MM'. */
export function solveQuant(meta) {
  const impl = IMPL[meta.family];
  if (!impl) throw new Error(`unknown family ${meta.family}`);
  return impl.solve(meta.values);
}

/** Prints an answer the way an option shows it. */
export function formatAnswer(value, kind) {
  switch (kind) {
    case 'integer': return String(value);
    case 'fraction': {
      const [n, d = 1] = Array.isArray(value) ? value : String(value).split('/').map(Number);
      const g = gcd(n, d);
      return d / g === 1 ? String(n / g) : `${n / g}/${d / g}`;
    }
    case 'clock': return clock12(value);
    case 'statement': return String(value);
    default: throw new Error(`unknown answer kind ${kind}`);
  }
}

/* ---------- options ---------- */

function validCandidate(kind, c) {
  switch (kind) {
    case 'integer': return isInt(c) && c >= 1;
    case 'fraction': return Array.isArray(c) && isInt(c[0]) && isInt(c[1]) && c[0] >= 1 && c[0] < c[1];
    case 'clock': {
      if (typeof c !== 'string' || !/^\d{2}:\d{2}$/.test(c)) return false;
      const m = toMin(c);
      return m % 5 === 0 && m >= 0 && m < 24 * 60;
    }
    case 'statement': return typeof c === 'string';
    default: return false;
  }
}

function* fallbacks(kind, key) {
  if (kind === 'integer') {
    const step = key % 10 === 0 ? 10 : key % 5 === 0 ? 5 : Math.max(1, Math.round(key / 10));
    yield Math.round(key * 1.1); yield Math.round(key * 0.9);
    for (let i = 1; i <= 6; i++) { yield key + i * step; yield key - i * step; }
    for (let i = 1; i <= 30; i++) { yield key + i; yield key - i; }
  } else if (kind === 'fraction') {
    const [n, d] = key;
    for (let i = 1; i <= 12; i++) { yield [n + i, d]; yield [n - i, d]; yield [n, d + i]; yield [n, d - i]; yield [n + i, d + i]; }
  } else if (kind === 'clock') {
    const m = toMin(key);
    for (let i = 1; i <= 24; i++) { yield toClock(m + 5 * i); if (m - 5 * i >= 0) yield toClock(m - 5 * i); }
  }
}

/** Size of an option on a number line, for balancing; null for statements. */
function optionValue(kind, text) {
  if (kind === 'integer') return Number(text);
  if (kind === 'fraction') { const [n, d = 1] = text.split('/').map(Number); return n / d; }
  if (kind === 'clock') return fromClock12(text);
  return null;
}

/**
 * Five options: the key and four distractors. For numbers the key's place in size
 * order is drawn at random, so it is not given away by always sitting in the middle
 * or never being the largest. On each side of the key the named mistakes come first;
 * the answer moved by about 10%, then by small steps, fills the rest.
 */
function buildOptions(kind, key, candidates, rng) {
  const keyText = formatAnswer(key, kind);
  const seen = new Set([keyText]);
  const pool = [];
  const add = c => {
    if (!validCandidate(kind, c)) return;
    const text = formatAnswer(c, kind);
    if (seen.has(text)) return;
    seen.add(text);
    pool.push(text);
  };
  candidates.forEach(add);
  // The answer give or take 10% (a slip in the last step) counts as a named mistake too.
  if (kind === 'integer') { add(Math.round(key * 1.1)); add(Math.round(key * 0.9)); }
  const named = pool.length;
  for (const c of fallbacks(kind, key)) add(c);
  if (pool.length < OPTIONS - 1) throw new Error('not enough distractors');
  let chosen;
  if (kind === 'statement' || named === 0) {
    chosen = pool.slice(0, OPTIONS - 1);
  } else {
    const kv = optionValue(kind, keyText);
    const below = pool.filter(t => optionValue(kind, t) < kv);
    const above = pool.filter(t => optionValue(kind, t) > kv);
    const need = OPTIONS - 1;
    const pick = lo => [...below.slice(0, lo), ...above.slice(0, need - lo)];
    // lo = how many options sit below the key. Keep at least one named mistake in.
    const feasible = range(0, need).filter(lo => lo <= below.length && need - lo <= above.length);
    const withNamed = feasible.filter(lo => pick(lo).some(t => pool.indexOf(t) < named));
    chosen = pick(rng.pick(withNamed.length ? withNamed : feasible));
  }
  return rng.shuffle([keyText, ...chosen]);
}

/* ---------- public ---------- */

// A slot is {a}, or {a:noun} / {a:noun:plural noun} for a count followed by its noun.
function fillTemplate(text, words) {
  return text.replace(/\{(\w+)(?::([^:}]+)(?::([^}]+))?)?\}/g, (m, k, one, many) => {
    if (words[k] === undefined) throw new Error(`no value for slot {${k}} in "${text}"`);
    return one ? plural(words[k], one, many) : String(words[k]);
  });
}

/**
 * Builds one quantitative question. Without familyId, picks uniformly among the
 * families whose level range contains level. With familyId, a level outside the
 * family's range is clamped into it for building; q.level keeps the level asked for.
 */
export function generateQuant(level, rng, familyId) {
  const fam = familyId
    ? FAMILIES.find(f => f.id === familyId)
    : rng.pick(FAMILIES.filter(f => level >= f.levels[0] && level <= f.levels[1]));
  if (!fam) throw new Error(`no quant family ${familyId ?? `for level ${level}`}`);
  const lv = Math.min(fam.levels[1], Math.max(fam.levels[0], level));
  const impl = IMPL[fam.id];
  const variant = rng.pick(impl.variants[lv]);
  const values = impl.build(variant, lv, rng);
  const kind = kindOf(impl, values);
  const answer = impl.solve(values);
  const template = rng.pick(TEMPLATES[fam.id].filter(t => t.variant === variant));
  const words = { name: rng.pick(NAMES), object: rng.pick(OBJECTS), place: rng.pick(PLACES), ...impl.fill(values) };
  if (values.unit) words.unit = values.unit;
  const options = buildOptions(kind, answer, impl.mistakes(values, answer), rng);
  const keyText = formatAnswer(answer, kind);
  return {
    type: 'quant', level,
    stem: { text: fillTemplate(template.text, words) },
    options, optionKind: 'text',
    correctIndex: options.indexOf(keyText),
    explanation: impl.explain(values, answer).join('\n'),
    meta: { family: fam.id, values, answer: kind === 'fraction' ? keyText : answer, answerKind: kind },
  };
}
