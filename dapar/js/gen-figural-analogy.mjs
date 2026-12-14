// Figural analogies: A is to B as C is to ?  Pure: no DOM access.
import { SECTIONS } from './config.mjs';
import { ROTATIONS, SIZES, FILLS, MARKERS, MAX_MARKS, renderShape, shapeKey, isVisibleRotation, isVisibleReflection, randomShape, isWobblyTurn } from './shapes.mjs';

export const CHANGES = ['rotate', 'reflect', 'size', 'fill', 'marks', 'marker'];

const OPTIONS = SECTIONS[1].options;
const PX = 110;
const MAX_TRIES = 500;

// Changes are applied in this order so each step reads the same on screen as in words:
// the marker is placed while the shape is upright, then the shape is flipped, then turned.
const ORDER = ['marker', 'marks', 'fill', 'size', 'reflect', 'rotate'];

const FILL_WORDS = { none: 'empty', solid: 'black', hatch: 'striped', dots: 'dotted', gray: 'gray' };
const PLACE_WORDS = { N: 'top', NE: 'top-right', E: 'right', SE: 'bottom-right', S: 'bottom', SW: 'bottom-left', W: 'left', NW: 'top-left' };
const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four'];
const OPPOSITE_MARKER = { N: 'S', NE: 'SW', E: 'W', SE: 'NW', S: 'N', SW: 'NE', W: 'E', NW: 'SE' };

const mod360 = (x) => ((x % 360) + 360) % 360;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** Returns a new shape with one change applied. */
export function applyChange(shape, change) {
  switch (change.kind) {
    case 'rotate': {
      const r = mod360(shape.rotation + change.degrees);
      return { ...shape, rotation: ROTATIONS.reduce((best, x) => (Math.abs(x - r) < Math.abs(best - r) ? x : best), 0) };
    }
    case 'reflect':
      return { ...shape, reflection: shape.reflection === change.axis ? 'none' : change.axis };
    case 'size': {
      const i = clamp(SIZES.indexOf(shape.size) + change.delta, 0, SIZES.length - 1);
      return { ...shape, size: SIZES[i] };
    }
    case 'fill':
      return { ...shape, fill: change.to };
    case 'marks':
      return { ...shape, marks: clamp(shape.marks + change.delta, 0, MAX_MARKS) };
    case 'marker':
      return { ...shape, marker: change.to };
    default:
      throw new Error(`unknown change ${change.kind}`);
  }
}

/** Plain-English wording of a change. Positive degrees turn clockwise on screen (SVG rotate). */
export function describeChange(change) {
  switch (change.kind) {
    case 'rotate': {
      const d = Math.abs(change.degrees);
      if (d === 180) return 'rotated 180 degrees';
      return `rotated ${d} degrees ${change.degrees > 0 ? 'clockwise' : 'counter-clockwise'}`;
    }
    case 'reflect':
      return change.axis === 'h' ? 'flipped left to right' : 'flipped top to bottom';
    case 'size':
      return change.delta > 0 ? 'made larger' : 'made smaller';
    case 'fill':
      return `the fill changed to ${FILL_WORDS[change.to]}`;
    case 'marks': {
      const n = Math.abs(change.delta);
      const noun = n === 1 ? 'dot' : 'dots';
      return change.delta > 0 ? `${COUNT_WORDS[n]} ${noun} added inside` : `${COUNT_WORDS[n]} ${noun} removed from inside`;
    }
    case 'marker':
      return change.to ? `the outside dot moved to the ${PLACE_WORDS[change.to]}` : 'the outside dot removed';
    default:
      throw new Error(`unknown change ${change.kind}`);
  }
}

function changeCount(level) {
  return level <= 2 ? 1 : level <= 4 ? 2 : 3;
}

// Levels 1 and 3 turn by quarter and half turns only; 2, 4 and 5 add eighth turns.
function rotationPool(level) {
  return level === 1 || level === 3 ? [90, -90, 180] : [45, -45, 90, -90, 135, -135, 180];
}

// Draws A or C so the chosen kinds can read truthfully on screen:
// a marker move is named by screen position, so the shape stays upright and already has a marker;
// a flip of the stored reflection equals a screen flip only at 0 or 180 degrees.
function drawShape(rng, kinds, avoidForm) {
  const constraints = {};
  if (kinds.includes('marker')) { constraints.rotation = 0; constraints.marker = rng.pick(MARKERS); }
  else if (kinds.includes('reflect')) constraints.rotation = rng.pick([0, 180]);
  let s;
  do { s = randomShape(rng, constraints); } while (s.form === avoidForm);
  return s;
}

// Picks the change's parameter so it stays in range and differs from the current value on both shapes.
function pickChange(rng, kind, level, a, c) {
  const pickOrNull = (arr) => (arr.length ? rng.pick(arr) : null);
  switch (kind) {
    case 'rotate': {
      const d = pickOrNull(rotationPool(level).filter((x) => isVisibleRotation(a.form, x) && isVisibleRotation(c.form, x)));
      return d === null ? null : { kind, degrees: d };
    }
    case 'reflect': {
      const axis = pickOrNull(['h', 'v'].filter((x) => isVisibleReflection(a, x) && isVisibleReflection(c, x)));
      return axis === null ? null : { kind, axis };
    }
    case 'size': {
      const ok = (s, d) => { const i = SIZES.indexOf(s.size) + d; return i >= 0 && i < SIZES.length; };
      const d = pickOrNull([1, -1].filter((x) => ok(a, x) && ok(c, x)));
      return d === null ? null : { kind, delta: d };
    }
    case 'fill': {
      const to = pickOrNull(FILLS.filter((f) => f !== a.fill && f !== c.fill));
      return to === null ? null : { kind, to };
    }
    case 'marks': {
      const ok = (s, d) => s.marks + d >= 0 && s.marks + d <= MAX_MARKS;
      const d = pickOrNull([-2, -1, 1, 2].filter((x) => ok(a, x) && ok(c, x)));
      return d === null ? null : { kind, delta: d };
    }
    case 'marker': {
      const choices = [...MARKERS.filter((m) => m !== a.marker && m !== c.marker), null];
      return { kind, to: rng.pick(choices) };
    }
    default:
      throw new Error(`unknown change ${kind}`);
  }
}

// Every step changes the picture, and the whole chain does too.
function visibleChain(shape, changes) {
  let cur = shape;
  for (const ch of changes) {
    if (ch.kind === 'rotate' && !isVisibleRotation(cur.form, ch.degrees)) return false;
    const next = applyChange(cur, ch);
    if (shapeKey(next) === shapeKey(cur)) return false;
    cur = next;
  }
  return shapeKey(cur) !== shapeKey(shape);
}

function opposite(rng, ch) {
  switch (ch.kind) {
    case 'rotate': return Math.abs(ch.degrees) === 180 ? null : { ...ch, degrees: -ch.degrees };
    case 'reflect': return { ...ch, axis: ch.axis === 'h' ? 'v' : 'h' };
    case 'size': return { ...ch, delta: -ch.delta };
    case 'marks': return { ...ch, delta: -ch.delta };
    case 'fill': return { ...ch, to: rng.pick(FILLS.filter((f) => f !== ch.to)) };
    case 'marker': return { ...ch, to: ch.to ? OPPOSITE_MARKER[ch.to] : rng.pick(MARKERS) };
    default: return null;
  }
}

// Each recipe yields candidate shapes in order; the first one that is new is used.
function distractorRecipes(rng, level, c, changes, key) {
  const run = (list) => list.reduce(applyChange, c);
  const recipes = [];
  // (1) only the first change applied
  recipes.push(changes.length >= 2 ? [run(changes.slice(0, 1))] : []);
  // (2) rotation swapped for reflection or the reverse, else the last change reversed
  const swaps = [];
  changes.forEach((ch, i) => {
    const subs = ch.kind === 'rotate'
      ? [{ kind: 'reflect', axis: 'h' }, { kind: 'reflect', axis: 'v' }]
      : ch.kind === 'reflect'
        ? [{ kind: 'rotate', degrees: 90 }, { kind: 'rotate', degrees: -90 }, { kind: 'rotate', degrees: 180 }]
        : [];
    for (const sub of subs) swaps.push(run(changes.map((x, j) => (j === i ? sub : x))));
  });
  if (!swaps.length) {
    const last = changes.length - 1, rev = opposite(rng, changes[last]);
    if (rev) swaps.push(run(changes.map((x, j) => (j === last ? rev : x))));
  }
  recipes.push(swaps);
  // (3) key plus one extra change of an unused kind
  const used = new Set(changes.map((x) => x.kind));
  const extras = [];
  for (const kind of rng.shuffle(CHANGES.filter((k) => !used.has(k)))) {
    const extra = pickChange(rng, kind, level, key, key);
    if (extra) extras.push(applyChange(key, extra));
  }
  recipes.push(extras);
  // (4) C unchanged
  recipes.push([c]);
  return recipes;
}

// A single turn or flip (or none) that could stand in for the rotate/reflect part of the rule.
const ORIENT_ALTERNATIVES = [null, ...ROTATIONS.filter((d) => d !== 0).map((degrees) => ({ kind: 'rotate', degrees })),
  { kind: 'reflect', axis: 'h' }, { kind: 'reflect', axis: 'v' }];

// True when another rule, no longer than the real one, also turns A into B but gives a different C.
// Example: on a circle with an outside dot, a flip and a quarter turn can look the same, while on C
// (a different form) they differ. Such a question has two defensible answers, so it is redrawn.
// Candidates keep any subset of the non-turn changes and swap the rotate/reflect part for one alternative.
function hasOtherReading(a, b, c, key, changes) {
  const rest = changes.filter((x) => x.kind !== 'rotate' && x.kind !== 'reflect');
  const keyB = shapeKey(b), keyC = shapeKey(key);
  for (let mask = 0; mask < 1 << rest.length; mask++) {
    const kept = rest.filter((_, i) => mask & (1 << i));
    for (const alt of ORIENT_ALTERNATIVES) {
      const seq = alt ? [...kept, alt] : kept;
      if (seq.length > changes.length) continue;
      if (shapeKey(seq.reduce(applyChange, a)) === keyB && shapeKey(seq.reduce(applyChange, c)) !== keyC) return true;
    }
  }
  return false;
}

function tryBuild(level, rng) {
  const kinds = rng.shuffle(CHANGES).slice(0, changeCount(level)).sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y));
  const a = drawShape(rng, kinds, null);
  const c = drawShape(rng, kinds, a.form);
  const changes = kinds.map((k) => pickChange(rng, k, level, a, c));
  if (changes.includes(null)) return null;
  if (!visibleChain(a, changes) || !visibleChain(c, changes)) return null;
  const b = changes.reduce(applyChange, a);
  const key = changes.reduce(applyChange, c);
  // Rotate is applied last, so B and the key carry the dots the turned shape shows.
  if (changes.some((ch) => ch.kind === 'rotate' && (isWobblyTurn(b, ch.degrees) || isWobblyTurn(key, ch.degrees)))) return null;
  if (hasOtherReading(a, b, c, key, changes)) return null;
  const seen = new Set([shapeKey(key)]);
  const distractors = [];
  for (const candidates of distractorRecipes(rng, level, c, changes, key)) {
    if (distractors.length === OPTIONS - 1) break;
    const hit = candidates.find((s) => !seen.has(shapeKey(s)));
    if (hit) { seen.add(shapeKey(hit)); distractors.push(hit); }
  }
  if (distractors.length < OPTIONS - 1) return null;
  return { a, b, c, changes, key, distractors };
}

/** A is to B as C is to which option? Level sets the number of changes (1, 1, 2, 2, 3). */
export function generateFiguralAnalogy(level, rng) {
  for (let t = 0; t < MAX_TRIES; t++) {
    const built = tryBuild(level, rng);
    if (!built) continue;
    const { a, b, c, changes, key, distractors } = built;
    const optionShapes = rng.shuffle([key, ...distractors]);
    const correctIndex = optionShapes.indexOf(key);
    const explanation = `A to B: ${changes.map(describeChange).join(' and ')}. The same applied to C gives option ${correctIndex + 1}.`;
    return {
      type: 'figural-analogy',
      level,
      stem: { svg: [a, b, c].map((s) => renderShape(s, PX)) },
      options: optionShapes.map((s) => renderShape(s, PX)),
      optionKind: 'svg',
      correctIndex,
      explanation,
      meta: { a, b, c, changes, optionShapes },
    };
  }
  throw new Error(`figural analogy: no fair question after ${MAX_TRIES} tries at level ${level}`);
}
