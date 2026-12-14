// Figural reasoning: complete a 3 by 3 matrix or a row of five. Pure: no DOM access.
import { SECTIONS } from './config.mjs';
import { FORMS, ROTATIONS, SIZES, FILLS, MAX_MARKS, renderShape, shapeKey, rotationSymmetry, randomShape, isWobblyTurn } from './shapes.mjs';
import { applyChange } from './gen-figural-analogy.mjs';

/** @typedef {{ kind:'progress', attr:'rotation'|'marks'|'size', step:number } | { kind:'constant', attr:string, axis:'row'|'col' }
 *   | { kind:'distribute', attr:'form'|'fill', values:string[] } | { kind:'overlay', mode:'union'|'difference' }} Rule */

const OPTIONS = SECTIONS[2].options;
const PX = 90;
const MAX_TRIES = 300;
const ATTRS = ['form', 'rotation', 'reflection', 'size', 'fill', 'marks', 'marker'];
// Forms whose every 45-degree turn is visible, so a rotation progression shows in every cell.
const TURNING_FORMS = FORMS.filter((f) => rotationSymmetry(f) === 360);

const FORM_WORDS = { triangle: 'triangle', square: 'square', pentagon: 'pentagon', hexagon: 'hexagon', arrow: 'arrow', lshape: 'L shape', halfcircle: 'half circle', star: 'star', trapezoid: 'trapezoid', circle: 'circle' };
const FILL_WORDS = { none: 'empty', solid: 'black', hatch: 'striped', dots: 'dotted', gray: 'gray' };
const SIZE_WORDS = { s: 'small', m: 'medium', l: 'large' };
const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four'];
const ATTR_WORDS = { form: 'shape', fill: 'fill' }; // constant rules govern form or fill

const mod360 = (x) => ((x % 360) + 360) % 360;

// ---------- rule checking ----------

function lines(full, layout) {
  if (layout === 'row') return { rows: [full], cols: full.map((s) => [s]) };
  const rows = [0, 1, 2].map((r) => full.slice(r * 3, r * 3 + 3));
  return { rows, cols: [0, 1, 2].map((c) => rows.map((row) => row[c])) };
}

const same = (attr, a, b) => (attr === 'rotation' ? mod360(a.rotation) === mod360(b.rotation) : a[attr] === b[attr]);

/** True when one step of a progression on `attr` turns shape a into shape b. */
function progresses(attr, step, a, b) {
  if (attr === 'rotation') return mod360(a.rotation + step) === mod360(b.rotation);
  if (attr === 'marks') return a.marks + step === b.marks;
  if (attr === 'size') return SIZES.indexOf(a.size) + step === SIZES.indexOf(b.size);
  return false;
}

function ruleHolds(rule, rows, cols) {
  switch (rule.kind) {
    case 'progress':
      return rows.every((row) => row.every((s, i) => i === 0 || progresses(rule.attr, rule.step, row[i - 1], s)));
    case 'constant':
      return (rule.axis === 'row' ? rows : cols).every((line) => line.every((s) => same(rule.attr, s, line[0])));
    case 'distribute':
      return rows.every((row) => row.length === rule.values.length && rule.values.every((v) => row.filter((s) => s[rule.attr] === v).length === 1));
    case 'overlay':
      return rows.every((row) => row.length === 3
        && row[2].marks === (rule.mode === 'union' ? row[0].marks + row[1].marks : Math.abs(row[0].marks - row[1].marks)));
    default:
      throw new Error(`unknown rule ${rule.kind}`);
  }
}

const governed = (rule) => (rule.kind === 'overlay' ? 'marks' : rule.attr);

/**
 * True when the completed figure (the given cells plus the candidate in the missing last place)
 * obeys every rule, and every attribute no rule governs is the same in all cells.
 */
export function satisfies(cells, candidate, rules, layout) {
  const full = [...cells, candidate];
  if (full.length !== (layout === 'grid' ? 9 : 5)) return false;
  const { rows, cols } = lines(full, layout);
  if (!rules.every((rule) => ruleHolds(rule, rows, cols))) return false;
  const ruled = new Set(rules.map(governed));
  return ATTRS.filter((a) => !ruled.has(a)).every((a) => full.every((s) => same(a, s, full[0])));
}

// ---------- alternative readings (generator guard) ----------
// Predicts the missing value of one attribute under every simple rule that fits the given cells.
// A question is kept only when all fitting rules agree, so no option is right under another reading.

const NUMERIC = {
  rotation: { get: (s) => s.rotation, steps: [45, 90, 135, 180, 225, 270, 315], wrap: true },
  marks: { get: (s) => s.marks, steps: [-2, -1, 1, 2], lo: 0, hi: MAX_MARKS },
  size: { get: (s) => SIZES.indexOf(s.size), steps: [-1, 1], lo: 0, hi: SIZES.length - 1 },
};

function numericPredictions(attr, v, layout) {
  const n = NUMERIC[attr], out = [];
  const add = (x, k) => (n.wrap ? mod360(x + k) : x + k);
  const eq = (a, b) => (n.wrap ? mod360(a) === mod360(b) : a === b);
  const keep = (x) => { if (n.wrap || (x >= n.lo && x <= n.hi)) out.push(n.wrap ? mod360(x) : x); };
  for (const k of n.steps) {
    const step = (pairs) => pairs.every(([a, b]) => eq(add(v[a], k), v[b]));
    if (layout === 'row') { if (step([[0, 1], [1, 2], [2, 3]])) keep(add(v[3], k)); continue; }
    if (step([[0, 1], [1, 2], [3, 4], [4, 5], [6, 7]])) keep(add(v[7], k));
    if (step([[0, 3], [3, 6], [1, 4], [4, 7], [2, 5]])) keep(add(v[5], k));
  }
  if (attr === 'marks') {
    const ops = [(a, b) => a + b, (a, b) => Math.abs(a - b)];
    for (const op of ops) {
      if (layout === 'row') { if (v[2] === op(v[0], v[1]) && v[3] === op(v[1], v[2])) keep(op(v[2], v[3])); continue; }
      if (v[2] === op(v[0], v[1]) && v[5] === op(v[3], v[4])) keep(op(v[6], v[7]));
      if (v[6] === op(v[0], v[3]) && v[7] === op(v[1], v[4])) keep(op(v[2], v[5]));
    }
  }
  return out;
}

function predictions(attr, given, layout) {
  const num = NUMERIC[attr];
  const v = given.map(num ? num.get : (s) => s[attr]);
  const out = [];
  const eqAll = (idx) => idx.every((i) => v[i] === v[idx[0]]);
  if (layout === 'row') {
    if (eqAll([0, 1, 2, 3])) out.push(v[3]);
    if (v[2] === v[0] && v[3] === v[1]) out.push(v[2]);
    if (v[3] === v[0]) out.push(v[1]);
  } else {
    if (eqAll([0, 1, 2, 3, 4, 5, 6, 7])) out.push(v[0]);
    if (eqAll([0, 1, 2]) && eqAll([3, 4, 5]) && v[6] === v[7]) out.push(v[6]);
    if (eqAll([0, 3, 6]) && eqAll([1, 4, 7]) && v[2] === v[5]) out.push(v[2]);
    if (v[6] === v[0] && v[7] === v[1]) out.push(v[2]);
    if (v[6] === v[3] && v[7] === v[4]) out.push(v[5]);
    if (v[2] === v[0] && v[5] === v[3]) out.push(v[6]);
    if (v[2] === v[1] && v[5] === v[4]) out.push(v[7]);
    const latin = (a, b, partial) => {
      const s = new Set(a);
      if (s.size !== 3 || new Set(b).size !== 3 || !b.every((x) => s.has(x))) return;
      if (partial[0] === partial[1] || !partial.every((x) => s.has(x))) return;
      out.push([...s].find((x) => !partial.includes(x)));
    };
    latin([v[0], v[1], v[2]], [v[3], v[4], v[5]], [v[6], v[7]]);
    latin([v[0], v[3], v[6]], [v[1], v[4], v[7]], [v[2], v[5]]);
  }
  if (num) out.push(...numericPredictions(attr, v, layout));
  return out;
}

function hasOtherReading(given, answer, layout) {
  return ATTRS.some((attr) => {
    const num = NUMERIC[attr];
    const want = num ? (attr === 'rotation' ? mod360(answer.rotation) : num.get(answer)) : answer[attr];
    return predictions(attr, given, layout).some((p) => p !== want);
  });
}

// ---------- construction ----------

function progressStep(rng, attr) {
  return attr === 'rotation' ? rng.pick([45, 90, -45, -90]) : rng.pick([1, -1]);
}

function changeFor(rule) {
  if (rule.attr === 'rotation') return { kind: 'rotate', degrees: rule.step };
  if (rule.attr === 'marks') return { kind: 'marks', delta: rule.step };
  return { kind: 'size', delta: rule.step };
}

// Start value for a row of `len` cells so the progression stays in range.
function progressStart(rng, rule, len) {
  if (rule.attr === 'rotation') return rng.pick(ROTATIONS);
  const span = rule.step * (len - 1);
  const hi = rule.attr === 'marks' ? MAX_MARKS : SIZES.length - 1;
  const v = rng.int(Math.max(0, -span), Math.min(hi, hi - span));
  return rule.attr === 'size' ? SIZES[v] : v;
}

function chooseRules(level, layout, rng) {
  const P = (attr) => ({ kind: 'progress', attr, step: progressStep(rng, attr) });
  const D = (attr) => ({ kind: 'distribute', attr, values: [] });
  if (layout === 'row') {
    if (level === 1) return [P(rng.pick(['rotation', 'marks']))];
    return rng.shuffle([P('rotation'), P('marks')]);
  }
  const progAttr = rng.pick(['rotation', 'marks', 'size']);
  switch (level) {
    case 1: return [P(progAttr)];
    case 2: return [P(progAttr), { kind: 'constant', attr: rng.pick(['form', 'fill']), axis: 'col' }];
    case 3: return [P(progAttr), D(rng.pick(['form', 'fill']))];
    case 4: return [D('form'), D('fill'), P(progAttr)];
    default: {
      if (rng.next() < 1 / 3) return [{ kind: 'overlay', mode: rng.pick(['union', 'difference']) }];
      const [a, b] = rng.shuffle(['rotation', 'marks', 'size']);
      return [P(a), P(b), D(rng.pick(['form', 'fill']))];
    }
  }
}

function overlayRow(rng, mode) {
  if (mode === 'union') {
    const a = rng.int(1, MAX_MARKS - 1), b = rng.int(1, MAX_MARKS - a);
    return [a, b, a + b];
  }
  const a = rng.int(0, MAX_MARKS);
  let b; do { b = rng.int(0, MAX_MARKS); } while (b === a);
  return [a, b, Math.abs(a - b)];
}

function build(level, layout, rng) {
  const rules = chooseRules(level, layout, rng);
  const nRows = layout === 'grid' ? 3 : 1, nCols = layout === 'grid' ? 3 : 5;
  const turning = rules.some((r) => r.kind === 'progress' && r.attr === 'rotation');
  const formPool = turning ? TURNING_FORMS : FORMS;
  const frame = randomShape(rng, { form: rng.pick(formPool), reflection: 'none', marker: null });
  const grid = [];
  for (let r = 0; r < nRows; r++) {
    let row = Array.from({ length: nCols }, () => ({ ...frame }));
    for (const rule of rules.filter((x) => x.kind === 'progress')) {
      const start = { ...row[0], [rule.attr]: progressStart(rng, rule, nCols) };
      let cur = start;
      row = row.map((s, c) => { if (c > 0) cur = applyChange(cur, changeFor(rule)); return { ...s, [rule.attr]: cur[rule.attr] }; });
    }
    grid.push(row);
  }
  let shift = rng.pick([1, 2]);
  for (const rule of rules) {
    if (rule.kind === 'constant' || rule.kind === 'distribute') {
      const values = rng.shuffle(rule.attr === 'form' ? formPool : FILLS).slice(0, 3);
      if (rule.kind === 'distribute') {
        rule.values = values;
        const sh = shift; shift = 3 - shift; // a second distribute runs the other way, so every pair appears once
        grid.forEach((row, r) => row.forEach((s, c) => { s[rule.attr] = values[(c + sh * r) % 3]; }));
      } else {
        grid.forEach((row) => row.forEach((s, c) => { s[rule.attr] = values[c]; }));
      }
    } else if (rule.kind === 'overlay') {
      grid.forEach((row) => { overlayRow(rng, rule.mode).forEach((m, c) => { row[c].marks = m; }); });
    }
  }
  const full = grid.flat();
  return { rules, cells: full.slice(0, -1), answer: full[full.length - 1] };
}

// ---------- distractors ----------

function otherValues(rng, attr, answer, pool) {
  return rng.shuffle(pool.filter((v) => v !== answer[attr])).map((v) => ({ ...answer, [attr]: v }));
}

// Shapes that break one rule and keep everything else.
function ruleBreakers(rng, rule, answer, cells) {
  const prev = cells[cells.length - 1];
  switch (rule.kind) {
    case 'progress': {
      const ch = changeFor(rule);
      const by = (k) => applyChange(answer, { ...ch, [ch.kind === 'rotate' ? 'degrees' : 'delta']: k });
      if (rule.attr === 'rotation') return [{ ...answer, rotation: prev.rotation }, by(rule.step), by(180), by(-2 * rule.step), by(90 - rule.step)];
      if (rule.attr === 'marks') return [{ ...answer, marks: prev.marks }, by(rule.step), by(-2 * rule.step), by(2 * rule.step), ...otherValues(rng, 'marks', answer, [0, 1, 2, 3, 4])];
      return otherValues(rng, 'size', answer, SIZES);
    }
    case 'constant': {
      const neighbours = cells.slice(-2).map((s) => ({ ...answer, [rule.attr]: s[rule.attr] }));
      return [...rng.shuffle(neighbours), ...otherValues(rng, rule.attr, answer, rule.attr === 'form' ? FORMS : FILLS)];
    }
    case 'distribute': {
      const inRow = cells.slice(-2).map((s) => ({ ...answer, [rule.attr]: s[rule.attr] }));
      return [...rng.shuffle(inRow), ...otherValues(rng, rule.attr, answer, rule.attr === 'form' ? FORMS : FILLS)];
    }
    case 'overlay': {
      const [a, b] = cells.slice(-2).map((s) => s.marks);
      const other = rule.mode === 'union' ? Math.abs(a - b) : a + b;
      return [other, answer.marks + 1, answer.marks - 1, a, b, ...rng.shuffle([0, 1, 2, 3, 4])]
        .filter((m) => m >= 0 && m <= MAX_MARKS).map((m) => ({ ...answer, marks: m }));
    }
    default:
      throw new Error(`unknown rule ${rule.kind}`);
  }
}

// Shapes that change an attribute no rule governs.
function frameBreakers(rng, rules, answer) {
  const ruled = new Set(rules.map(governed));
  const out = [];
  if (!ruled.has('fill')) out.push(...otherValues(rng, 'fill', answer, FILLS).slice(0, 1));
  if (!ruled.has('form')) out.push(...otherValues(rng, 'form', answer, FORMS).slice(0, 1));
  if (!ruled.has('size')) out.push(...otherValues(rng, 'size', answer, SIZES).slice(0, 1));
  if (!ruled.has('marks')) out.push(...otherValues(rng, 'marks', answer, [0, 1, 2, 3, 4]).slice(0, 1));
  out.push({ ...answer, reflection: 'h' }, { ...answer, reflection: 'v' });
  return rng.shuffle(out);
}

function pickDistractors(rng, rules, cells, answer, layout) {
  const seen = new Set([shapeKey(answer)]);
  const chosen = [];
  const take = (s) => {
    if (chosen.length === OPTIONS - 1 || seen.has(shapeKey(s)) || satisfies(cells, s, rules, layout)) return false;
    seen.add(shapeKey(s)); chosen.push(s); return true;
  };
  const perRule = rules.map((rule) => ruleBreakers(rng, rule, answer, cells));
  for (const list of rng.shuffle(perRule)) list.find(take); // every rule is broken at least once
  for (const s of rng.shuffle(perRule.flat())) take(s);
  for (const s of frameBreakers(rng, rules, answer)) take(s);
  return chosen.length === OPTIONS - 1 ? chosen : null;
}

// ---------- wording ----------

const article = (phrase) => (/^([aeiou]|L )/i.test(phrase) ? `an ${phrase}` : `a ${phrase}`);

function list(words) {
  return words.length < 3 ? words.join(' and ') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

function turnWords(deg) {
  const d = mod360(deg);
  if (d === 180) return '180 degrees';
  return d < 180 ? `${d} degrees clockwise` : `${360 - d} degrees counter-clockwise`;
}

function describeRule(rule, layout) {
  const lead = layout === 'grid' ? 'Across each row' : 'Along the row';
  const tail = layout === 'grid' ? '' : ' at each step';
  switch (rule.kind) {
    case 'progress':
      if (rule.attr === 'rotation') return `${lead} the shape turns ${turnWords(rule.step)}${tail}.`;
      if (rule.attr === 'marks') return `${lead} the shape ${rule.step > 0 ? 'gains' : 'loses'} one dot inside${tail}.`;
      return `${lead} the shape ${rule.step > 0 ? 'grows' : 'shrinks'} by one size${tail}.`;
    case 'constant':
      return `${rule.axis === 'col' ? 'Down each column' : 'Across each row'} the ${ATTR_WORDS[rule.attr]} stays the same.`;
    case 'distribute':
      return rule.attr === 'form'
        ? `Each row has ${list(rule.values.map((f) => `one ${FORM_WORDS[f]}`))}.`
        : `Each row has ${list(rule.values.map((f) => `one ${FILL_WORDS[f]} shape`))}.`;
    case 'overlay':
      return rule.mode === 'union'
        ? 'In each row, the dots of the first two cells are put together in the third.'
        : 'In each row, the number of dots in the third cell is the difference between the first two.';
    default:
      throw new Error(`unknown rule ${rule.kind}`);
  }
}

function describeShape(s) {
  const dots = `with ${COUNT_WORDS[s.marks]} ${s.marks === 1 ? 'dot' : 'dots'} inside`;
  // Name a turn only when it shows: not for a circle, nor a whole number of the form's own symmetry turns.
  const sym = rotationSymmetry(s.form);
  const turn = sym === 0 || mod360(s.rotation) % sym === 0 ? '' : `, turned ${turnWords(s.rotation)}`;
  return `${article(`${SIZE_WORDS[s.size]} ${FILL_WORDS[s.fill]} ${FORM_WORDS[s.form]}`)} ${dots}${turn}`;
}

// ---------- generator ----------

/** Complete the pattern. Grid or row layout; level sets the number and kind of rules. */
export function generateMatrix(level, rng) {
  for (let t = 0; t < MAX_TRIES; t++) {
    const layout = level >= 4 || rng.next() < 2 / 3 ? 'grid' : 'row';
    const { rules, cells, answer } = build(level, layout, rng);
    if (!satisfies(cells, answer, rules, layout)) continue;
    if (rules.some((r) => r.kind === 'progress' && r.attr === 'rotation' && [...cells, answer].some((s) => isWobblyTurn(s, r.step)))) continue;
    if (hasOtherReading(cells, answer, layout)) continue;
    const distractors = pickDistractors(rng, rules, cells, answer, layout);
    if (!distractors) continue;
    const optionShapes = rng.shuffle([answer, ...distractors]);
    const correctIndex = optionShapes.indexOf(answer);
    const explanation = [...rules.map((r) => describeRule(r, layout)), `The missing cell is ${describeShape(answer)} (option ${correctIndex + 1}).`].join(' ');
    return {
      type: 'matrix',
      level,
      stem: { svg: cells.map((s) => renderShape(s, PX)), layout },
      options: optionShapes.map((s) => renderShape(s, PX)),
      optionKind: 'svg',
      correctIndex,
      explanation,
      meta: { layout, cells, rules, answer, optionShapes },
    };
  }
  throw new Error(`matrix: no fair question after ${MAX_TRIES} tries at level ${level}`);
}
