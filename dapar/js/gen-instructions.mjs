// Following-instructions generator. Pure: no DOM access.
//
// A question is a small program over the givens. The same program is used to
// compute the key (solveInstructions), to write the stem, to write the
// explanation and to derive the distractors, so they can never disagree.
//
// Program format. Top-level steps are evaluated in order; step i produces value i.
//   Operand ops: sum, diff (args[0] - args[1]), larger, smaller, double.
//     An arg is a step index (number), { step:i } or { given:i }.
//   Parameter ops (args are plain numbers, never refs):
//     sum_first2, sum_last2, count_even, count_odd, max_minus_min work on the givens.
//     count_gt [t]: how many givens are larger than t.
//     filter_then_best [filterAttr, mode(0 <=, 1 >=), limit, bestAttr, dir(0 lowest, 1 highest), out(0, 1, 2 = sum)]
//       works on table rows { name, v:[x, y] }.
//   if: { op:'if', cond:{ kind, a:Ref, b:Ref|number }, then:Step[], else:Step[] }
//     kinds gt, lt, eq compare a with b (a number b is a literal);
//     count_gt is true when more than b givens are larger than a.
//     The value of an if is the value of the last step of the branch taken.

import { SECTIONS } from './config.mjs';

const OPTIONS = SECTIONS[0].options;
const ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];
const BIN_KINDS = ['sum', 'diff', 'larger', 'smaller'];
const GIVEN_OPS = [
  { op: 'sum_first2', args: [] },
  { op: 'sum_last2', args: [] },
  { op: 'max_minus_min', args: [] },
];
const FRAMES = [
  np => `mark ${np}`,
  np => `choose ${np}`,
  np => `write down ${np}`,
  np => `the answer is ${np}`,
];
const take = np => `take ${np}`;

/* ---------- evaluation ---------- */

function refValue(ref, givens, vals) {
  if (typeof ref === 'number') return vals[ref];
  if ('given' in ref) return givens[ref.given];
  return vals[ref.step];
}

function condValue(c, givens, vals) {
  const a = refValue(c.a, givens, vals);
  const b = typeof c.b === 'number' ? c.b : refValue(c.b, givens, vals);
  switch (c.kind) {
    case 'gt': return a > b;
    case 'lt': return a < b;
    case 'eq': return a === b;
    case 'count_gt': return givens.filter(g => g > a).length > b;
    default: throw new Error(`unknown condition ${c.kind}`);
  }
}

function tableRows(args, rows) {
  const [f, mode] = args;
  return rows.filter(r => (mode === 0 ? r.v[f] <= args[2] : r.v[f] >= args[2]));
}

function bestRow(rows, attr, dir) {
  let best = rows[0];
  for (const r of rows) if (dir === 0 ? r.v[attr] < best.v[attr] : r.v[attr] > best.v[attr]) best = r;
  return best;
}

function stepValue(s, givens, vals) {
  const g = givens;
  const arg = i => refValue(s.args[i], g, vals);
  switch (s.op) {
    case 'sum': return arg(0) + arg(1);
    case 'diff': return arg(0) - arg(1);
    case 'larger': return Math.max(arg(0), arg(1));
    case 'smaller': return Math.min(arg(0), arg(1));
    case 'double': return 2 * arg(0);
    case 'sum_first2': return g[0] + g[1];
    case 'sum_last2': return g[g.length - 2] + g[g.length - 1];
    case 'count_even': return g.filter(x => x % 2 === 0).length;
    case 'count_odd': return g.filter(x => x % 2 !== 0).length;
    case 'count_gt': return g.filter(x => x > s.args[0]).length;
    case 'max_minus_min': return Math.max(...g) - Math.min(...g);
    case 'filter_then_best': {
      const kept = tableRows(s.args, g);
      if (kept.length === 0) throw new Error('no row passes the filter');
      const best = bestRow(kept, s.args[3], s.args[4]);
      return s.args[5] === 2 ? best.v[0] + best.v[1] : best.v[s.args[5]];
    }
    case 'if': {
      const branch = condValue(s.cond, g, vals) ? s.then : s.else;
      return runSteps(branch, g, vals.slice());
    }
    default: throw new Error(`unknown op ${s.op}`);
  }
}

/** Runs steps, pushing each value onto vals; returns the last value. */
function runSteps(steps, givens, vals) {
  for (const s of steps) vals.push(stepValue(s, givens, vals));
  return vals[vals.length - 1];
}

/** Evaluates a program against its givens and returns the number to mark. */
export function solveInstructions(meta) {
  return runSteps(meta.program, meta.givens, []);
}

/* ---------- program helpers ---------- */

const clone = x => JSON.parse(JSON.stringify(x));

function allSteps(program) {
  const out = [];
  (function walk(list) {
    for (const s of list) {
      out.push(s);
      if (s.op === 'if') { walk(s.then); walk(s.else); }
    }
  })(program);
  return out;
}

function makeOrders(kind, x, y) {
  // Which operand is the bigger one on each side of "if x kind y".
  return kind === 'gt'
    ? { then: { big: x, small: y }, else: { big: y, small: x } }
    : { then: { big: y, small: x }, else: { big: x, small: y } };
}

function opStep(kind, x, y, order) {
  if (kind === 'diff') return { op: 'diff', args: [order.big, order.small] };
  return { op: kind, args: [x, y] };
}

function simpleIf(kind, x, y, kindThen, kindElse) {
  const o = makeOrders(kind, x, y);
  return {
    op: 'if', cond: { kind, a: x, b: y },
    then: [opStep(kindThen, x, y, o.then)], else: [opStep(kindElse, x, y, o.else)],
  };
}

function pickTwo(rng, arr) {
  const [a, b] = rng.shuffle(arr);
  return [a, b];
}

/** The generated question must have a positive key, no tied comparisons and a usable other-branch distractor. */
function isGood(meta) {
  const key = solveInstructions(meta);
  if (!(key >= 1)) return false;
  const vals = [];
  for (const s of meta.program) if (s.op !== 'if') vals.push(stepValue(s, meta.givens, vals)); else vals.push(0);
  const ifs = allSteps(meta.program).filter(s => s.op === 'if');
  for (const s of ifs) {
    if (typeof s.cond.b === 'object') {
      if (refValue(s.cond.a, meta.givens, vals) === refValue(s.cond.b, meta.givens, vals)) return false;
    }
  }
  if (ifs.length > 0) {
    const c = clone(meta);
    const f = allSteps(c.program).find(s => s.op === 'if');
    [f.then, f.else] = [f.else, f.then];
    const v = solveInstructions(c);
    if (!(v >= 0) || v === key) return false;
  }
  return true;
}

function retry(make) {
  for (let t = 0; t < 3000; t++) {
    const m = make();
    if (m && isGood(m)) return m;
  }
  throw new Error('could not build an instructions question');
}

const randomGivens = (rng, n, lo, hi) => Array.from({ length: n }, () => rng.int(lo, hi));

/* ---------- levels 1 to 4 ---------- */

function buildLevel1(rng) {
  return retry(() => {
    const givens = randomGivens(rng, 2, 1, 20);
    const [kT, kE] = pickTwo(rng, BIN_KINDS);
    if (kT === 'diff' && kE === 'diff') return null;
    return { givens, program: [simpleIf(rng.pick(['gt', 'lt']), { given: 0 }, { given: 1 }, kT, kE)] };
  });
}

function buildLevel2(rng) {
  return retry(() => {
    const three = rng.int(0, 1) === 1;
    const givens = randomGivens(rng, three ? 3 : 2, 1, 15);
    const [kT, kE] = pickTwo(rng, BIN_KINDS);
    const first = simpleIf(rng.pick(['gt', 'lt']), { given: 0 }, { given: 1 }, kT, kE);
    const second = three
      ? { op: 'sum', args: [{ step: 0 }, { given: 2 }] }
      : { op: 'double', args: [{ step: 0 }] };
    return { givens, program: [first, second] };
  });
}

function buildLevel3(rng) {
  return retry(() => {
    const givens = randomGivens(rng, rng.int(4, 6), 1, 15);
    const kind = rng.pick(['gt', 'lt']);
    const x = { step: 0 }, y = { step: 1 };
    const variant = rng.int(0, 2);
    if (variant === 2) {
      const [t, e] = pickTwo(rng, GIVEN_OPS);
      return { givens, program: [
        { op: 'count_even', args: [] }, { op: 'count_odd', args: [] },
        { op: 'if', cond: { kind, a: x, b: y }, then: [clone(t)], else: [clone(e)] },
      ] };
    }
    const head = variant === 0
      ? [{ op: 'sum_first2', args: [] }, { op: 'sum_last2', args: [] }]
      : [{ op: 'max_minus_min', args: [] }, { op: rng.pick(['sum_first2', 'sum_last2']), args: [] }];
    const [kT, kE] = pickTwo(rng, BIN_KINDS);
    return { givens, program: [...head, simpleIf(kind, x, y, kT, kE)] };
  });
}

function buildLevel4(rng) {
  return retry(() => {
    const n = rng.int(5, 7);
    const givens = randomGivens(rng, n, 1, 15);
    if (rng.int(0, 1) === 0) {
      const head = rng.pick([
        { op: 'count_odd', args: [] }, { op: 'count_even', args: [] }, { op: 'count_gt', args: [8] },
      ]);
      const k = Math.max(1, Math.floor(n / 2) - rng.int(0, 1));
      const [t, e] = pickTwo(rng, GIVEN_OPS);
      return { givens, program: [
        { ...head },
        { op: 'if', cond: { kind: 'gt', a: { step: 0 }, b: k }, then: [clone(t)], else: [clone(e)] },
      ] };
    }
    const x = { step: 0 }, y = { step: 1 };
    const kind = rng.pick(['gt', 'lt']);
    const o = makeOrders(kind, x, y);
    const nestedInThen = rng.int(0, 1) === 0;
    const side = nestedInThen ? o.then : o.else;
    const [k1, k2] = pickTwo(rng, BIN_KINDS);
    const k3 = rng.pick(BIN_KINDS);
    const inner = {
      op: 'if', cond: { kind: rng.pick(['gt', 'lt']), a: { given: 0 }, b: { given: n - 1 } },
      then: [opStep(k1, x, y, side)], else: [opStep(k2, x, y, side)],
    };
    const plain = opStep(k3, x, y, nestedInThen ? o.else : o.then);
    return { givens, program: [
      { op: 'sum_first2', args: [] }, { op: 'sum_last2', args: [] },
      { op: 'if', cond: { kind, a: x, b: y }, then: [nestedInThen ? inner : plain], else: [nestedInThen ? plain : inner] },
    ] };
  });
}

/* ---------- level 5: tables ---------- */

const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

const DOMAINS = {
  routes: {
    name: 'Route', ranges: [[10, 60], [15, 60]],
    attr: [v => `cost ${v}`, v => `${v} minutes`],
    outs: ['its cost', 'its time in minutes', 'the sum of the two numbers in its row'],
    combos: [
      { f: 1, mode: 0, b: 0, dir: 0, filter: L => `Only look at routes that take at most ${L} minutes.`, best: 'Of those, find the cheapest one.', bestWord: 'the cheapest' },
      { f: 0, mode: 0, b: 1, dir: 0, filter: L => `Only look at routes that cost at most ${L}.`, best: 'Of those, find the fastest one.', bestWord: 'the fastest' },
    ],
  },
  parcels: {
    name: 'Parcel', ranges: [[1, 9], [10, 90]],
    attr: [v => `${v} kg`, v => `price ${v}`],
    outs: ['its weight in kg', 'its price', 'the sum of the two numbers in its row'],
    combos: [
      { f: 0, mode: 0, b: 1, dir: 0, filter: L => `Only look at parcels that weigh at most ${L} kg.`, best: 'Of those, find the cheapest one.', bestWord: 'the cheapest' },
      { f: 1, mode: 0, b: 0, dir: 1, filter: L => `Only look at parcels that cost at most ${L}.`, best: 'Of those, find the heaviest one.', bestWord: 'the heaviest' },
    ],
  },
  plans: {
    name: 'Plan', ranges: [[10, 50], [2, 20]],
    attr: [v => `price ${v}`, v => `${v} GB data`],
    outs: ['its price', 'its data in GB', 'the sum of the two numbers in its row'],
    combos: [
      { f: 1, mode: 1, b: 0, dir: 0, filter: L => `Only look at plans with at least ${L} GB of data.`, best: 'Of those, find the cheapest one.', bestWord: 'the cheapest' },
      { f: 0, mode: 0, b: 1, dir: 1, filter: L => `Only look at plans that cost at most ${L}.`, best: 'Of those, find the one with the most data.', bestWord: 'the one with the most data' },
    ],
  },
};

const rowText = (dom, r) => `${r.name}: ${dom.attr[0](r.v[0])}, ${dom.attr[1](r.v[1])}`;

function buildLevel5(rng) {
  return retry(() => {
    const key = rng.pick(Object.keys(DOMAINS));
    const dom = DOMAINS[key];
    const combo = rng.pick(dom.combos);
    const n = rng.int(3, 4);
    const cols = dom.ranges.map(([lo, hi]) => rng.shuffle(range(lo, hi)).slice(0, n));
    const givens = Array.from({ length: n }, (_, i) => ({ name: `${dom.name} ${'ABCD'[i]}`, v: [cols[0][i], cols[1][i]] }));
    const sorted = givens.map(r => r.v[combo.f]).sort((p, q) => p - q);
    const keep = rng.int(2, n - 1);
    const limit = combo.mode === 0 ? sorted[keep - 1] : sorted[n - keep];
    const out = rng.int(0, 2);
    const args = [combo.f, combo.mode, limit, combo.b, combo.dir, out];
    const kept = tableRows(args, givens);
    if (bestRow(kept, combo.b, combo.dir) === bestRow(givens, combo.b, combo.dir)) return null;
    return { givens, domain: key, combo: dom.combos.indexOf(combo), program: [{ op: 'filter_then_best', args }] };
  });
}

/* ---------- wording ---------- */

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

function refOf(a) { return typeof a === 'number' ? { step: a } : a; }

function refName(ref, meta) {
  const r = refOf(ref);
  const n = meta.givens.length;
  if ('given' in r) return r.given === n - 1 && n > 2 ? 'the last number' : `the ${ORD[r.given]} number`;
  return meta.program[r.step].op === 'if' ? 'the result' : String.fromCharCode(65 + r.step);
}

function describeStep(s, meta) {
  const n = meta.givens.length;
  const nm = i => refName(s.args[i], meta);
  const bothGiven = s.args.length === 2 && s.args.every(a => 'given' in refOf(a));
  switch (s.op) {
    case 'sum':
      if (bothGiven && n === 2) return 'the sum of the two numbers';
      if (nm(0) === 'the result') return `the result plus ${nm(1)}`;
      return `the sum of ${nm(0)} and ${nm(1)}`;
    case 'diff': return `${nm(0)} minus ${nm(1)}`;
    case 'larger': return bothGiven && n === 2 ? 'the larger number' : `the larger of ${nm(0)} and ${nm(1)}`;
    case 'smaller': return bothGiven && n === 2 ? 'the smaller number' : `the smaller of ${nm(0)} and ${nm(1)}`;
    case 'double': return `double ${nm(0)}`;
    case 'sum_first2': return 'the sum of the first two numbers';
    case 'sum_last2': return 'the sum of the last two numbers';
    case 'count_even': return 'the number of even numbers';
    case 'count_odd': return 'the number of odd numbers';
    case 'count_gt': return `the number of numbers greater than ${s.args[0]}`;
    case 'max_minus_min': return 'the largest number minus the smallest number';
    default: throw new Error(`cannot describe ${s.op}`);
  }
}

/** The arithmetic behind a step with real values, for the explanation, or null. */
function calcText(s, meta, vals) {
  const g = meta.givens;
  const a = i => refValue(s.args[i], g, vals);
  switch (s.op) {
    case 'sum': return `${a(0)} + ${a(1)}`;
    case 'diff': return `${a(0)} - ${a(1)}`;
    case 'double': return `2 x ${a(0)}`;
    case 'sum_first2': return `${g[0]} + ${g[1]}`;
    case 'sum_last2': return `${g[g.length - 2]} + ${g[g.length - 1]}`;
    case 'max_minus_min': return `${Math.max(...g)} - ${Math.min(...g)}`;
    default: return null;
  }
}

const COND_WORDS = {
  gt: ['is larger than', 'is not larger than'],
  lt: ['is smaller than', 'is not smaller than'],
  eq: ['is equal to', 'is not equal to'],
};

function condText(c, meta, negate) {
  const na = refName(c.a, meta);
  const nb = typeof c.b === 'number' ? String(c.b) : refName(c.b, meta);
  if (c.kind === 'count_gt') {
    return negate
      ? `${c.b} or fewer numbers are larger than ${na}`
      : `more than ${c.b} numbers are larger than ${na}`;
  }
  return `${na} ${COND_WORDS[c.kind][negate ? 1 : 0]} ${nb}`;
}

function branchText(steps, meta, frame) {
  const s = steps[0];
  if (s.op === 'if') {
    return `if ${condText(s.cond, meta, false)}, ${branchText(s.then, meta, frame)}; otherwise, ${branchText(s.else, meta, frame)}`;
  }
  return frame(describeStep(s, meta));
}

function ifSentence(s, meta, frame) {
  const nested = s.then[0].op === 'if' || s.else[0].op === 'if';
  const c = condText(s.cond, meta, false);
  if (!nested) return `If ${c}, ${branchText(s.then, meta, frame)}. Otherwise, ${branchText(s.else, meta, frame)}.`;
  return `If ${c}: ${branchText(s.then, meta, frame)}. If ${condText(s.cond, meta, true)}: ${branchText(s.else, meta, frame)}.`;
}

function renderText(meta, frame) {
  const P = meta.program;
  const last = P.length - 1;
  const lines = P.map((s, i) => {
    if (i < last) {
      return s.op === 'if'
        ? ifSentence(s, meta, take)
        : `Let ${String.fromCharCode(65 + i)} be ${describeStep(s, meta)}.`;
    }
    if (s.op === 'if') return ifSentence(s, meta, frame);
    const body = frame(describeStep(s, meta));
    return P[i - 1] && P[i - 1].op === 'if' ? `Then ${body}.` : `${cap(body)}.`;
  });
  return lines.join('\n');
}

/* ---------- explanation ---------- */

function valueOfRef(ref, meta, vals) { return refValue(ref, meta.givens, vals); }

function explainSteps(steps, meta, vals, lines, topLevel) {
  steps.forEach((s, i) => {
    if (s.op === 'if') {
      const c = condValue(s.cond, meta.givens, vals);
      const va = valueOfRef(s.cond.a, meta, vals);
      const na = refName(s.cond.a, meta);
      let facts = `${na} is ${va}`;
      if (typeof s.cond.b === 'object') facts += ` and ${refName(s.cond.b, meta)} is ${valueOfRef(s.cond.b, meta, vals)}`;
      lines.push(`Condition: ${condText(s.cond, meta, false)}. Here ${facts}, so the condition is ${c ? 'true' : 'false'}.`);
      lines.push(c ? 'So the first rule applies.' : 'So the second rule (the "otherwise" part) applies.');
      const local = vals.slice();
      explainSteps(c ? s.then : s.else, meta, local, lines, false);
      vals.push(local[local.length - 1]);
      return;
    }
    const v = stepValue(s, meta.givens, vals);
    const calc = calcText(s, meta, vals);
    const final = !topLevel || i === steps.length - 1;
    const np = describeStep(s, meta);
    if (final) lines.push(`${cap(np)}${calc ? ` = ${calc}` : ''} = ${v}.`);
    else lines.push(`${String.fromCharCode(65 + i)} = ${np}${calc ? ` = ${calc}` : ''} = ${v}.`);
    vals.push(v);
  });
}

function explain(meta, key) {
  const lines = [];
  explainSteps(meta.program, meta, [], lines, true);
  lines.push(`So the answer is ${key}.`);
  return lines.join(' ');
}

function explainTable(meta, key) {
  const dom = DOMAINS[meta.domain];
  const combo = dom.combos[meta.combo];
  const args = meta.program[0].args;
  const kept = tableRows(args, meta.givens);
  const dropped = meta.givens.filter(r => !kept.includes(r));
  const best = bestRow(kept, args[3], args[4]);
  const out = args[5];
  const outText = out === 2
    ? `${best.v[0]} + ${best.v[1]} = ${key}`
    : `${key}`;
  return [
    `Step 1, filter: ${combo.filter(args[2])} These rows pass: ${kept.map(r => r.name).join(', ')}. These do not: ${dropped.map(r => r.name).join(', ')}.`,
    `Step 2, best: among ${kept.map(r => r.name).join(', ')}, ${combo.bestWord} is ${best.name} (${dom.attr[args[3]](best.v[args[3]])}).`,
    `Step 3, look at ${best.name}: ${dom.outs[out]} is ${outText}.`,
    `So the answer is ${key}.`,
  ].join(' ');
}

/* ---------- distractors ---------- */

const MUTATORS = [
  // other branch
  s => { if (s.op !== 'if') return false; [s.then, s.else] = [s.else, s.then]; return true; },
  // difference in the wrong order
  s => { if (s.op !== 'diff') return false; s.args.reverse(); return true; },
  // sum when the difference was asked
  s => { if (s.op !== 'diff') return false; s.op = 'sum'; return true; },
  // difference when the sum was asked
  s => { if (s.op !== 'sum') return false; s.op = 'diff'; return true; },
  s => { if (s.op !== 'larger' && s.op !== 'smaller') return false; s.op = s.op === 'larger' ? 'smaller' : 'larger'; return true; },
  // counts: the other parity, or an off-by-one threshold
  s => { if (s.op !== 'count_even' && s.op !== 'count_odd') return false; s.op = s.op === 'count_even' ? 'count_odd' : 'count_even'; return true; },
  s => { if (s.op !== 'count_gt') return false; s.args[0] += 1; return true; },
  s => { if (s.op !== 'count_gt') return false; s.args[0] -= 1; return true; },
  s => { if (s.op !== 'if' || typeof s.cond.b !== 'number') return false; s.cond.b += 1; return true; },
  s => { if (s.op !== 'if' || typeof s.cond.b !== 'number') return false; s.cond.b -= 1; return true; },
  // the wrong pair of numbers
  s => { if (s.op !== 'sum_first2' && s.op !== 'sum_last2') return false; s.op = s.op === 'sum_first2' ? 'sum_last2' : 'sum_first2'; return true; },
  // tables: ignore the filter, mark the other value, take the worst row
  s => { if (s.op !== 'filter_then_best') return false; s.args[2] = s.args[1] === 0 ? 1e9 : -1e9; return true; },
  s => { if (s.op !== 'filter_then_best') return false; s.args[5] = (s.args[5] + 1) % 3; return true; },
  s => { if (s.op !== 'filter_then_best') return false; s.args[5] = (s.args[5] + 2) % 3; return true; },
  s => { if (s.op !== 'filter_then_best') return false; s.args[4] = 1 - s.args[4]; return true; },
];

function mutatedAnswers(meta) {
  const out = [];
  const count = allSteps(meta.program).length;
  for (const mutate of MUTATORS) {
    for (let i = 0; i < count; i++) {
      const c = clone(meta);
      if (!mutate(allSteps(c.program)[i])) continue;
      try { out.push(solveInstructions(c)); } catch { /* mutation made no sense for this data */ }
    }
  }
  return out;
}

function pickOptions(key, candidates, rng) {
  const chosen = [];
  const seen = new Set([key]);
  const add = v => {
    if (Number.isInteger(v) && v >= 0 && !seen.has(v) && chosen.length < OPTIONS - 1) { seen.add(v); chosen.push(v); }
  };
  candidates.forEach(add);
  for (let d = 1; chosen.length < OPTIONS - 1; d++) { add(key + d); add(key - d); }
  return rng.shuffle([key, ...chosen]).map(String);
}

/* ---------- public ---------- */

const BUILDERS = { 1: buildLevel1, 2: buildLevel2, 3: buildLevel3, 4: buildLevel4, 5: buildLevel5 };

/** Builds one following-instructions question. level is 1 to 5. */
export function generateInstructions(level, rng) {
  if (!BUILDERS[level]) throw new Error(`level must be 1 to 5, got ${level}`);
  const meta = BUILDERS[level](rng);
  const key = solveInstructions(meta);
  const frame = rng.pick(FRAMES);
  const options = pickOptions(key, mutatedAnswers(meta), rng);
  let text, givens, explanation;
  if (level === 5) {
    const dom = DOMAINS[meta.domain];
    const combo = dom.combos[meta.combo];
    const args = meta.program[0].args;
    text = `${combo.filter(args[2])}\n${combo.best}\n${cap(frame(dom.outs[args[5]]))}.`;
    givens = meta.givens.map(r => rowText(dom, r)).join('\n');
    explanation = explainTable(meta, key);
  } else {
    text = renderText(meta, frame);
    givens = meta.givens.join('  ');
    explanation = explain(meta, key);
  }
  return {
    type: 'instructions', level,
    stem: { text, givens },
    options, optionKind: 'text',
    correctIndex: options.indexOf(String(key)),
    explanation,
    meta: { givens: meta.givens, program: meta.program, ...(meta.domain ? { domain: meta.domain, combo: meta.combo } : {}) },
  };
}
