// Shape vocabulary, SVG rendering and picture identity. Pure: no DOM access.
//
// Frame conventions (shared by the renderer and the identity maths):
//  - A shape is drawn upright in its own frame, then mirrored ('h' flips left/right,
//    'v' flips top/bottom), then rotated clockwise by `rotation`.
//  - Marker and marks live in the shape frame, so they move with the shape.
//  - Compass angles run clockwise from N (up). Mirroring 'h' maps angle a to -a,
//    'v' maps a to 180 - a, rotation adds r.

export const FORMS = ['triangle', 'square', 'pentagon', 'hexagon', 'arrow', 'lshape', 'halfcircle', 'star', 'trapezoid', 'circle'];
export const ROTATIONS = [0, 45, 90, 135, 180, 225, 270, 315];
export const SIZES = ['s', 'm', 'l'];
export const FILLS = ['none', 'solid', 'hatch', 'dots', 'gray'];
export const MARKERS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const MAX_MARKS = 4;

const COMPASS = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SW: 225, W: 270, NW: 315 };
const RADIUS = { s: 28, m: 34, l: 40 }; // circumradius in the 100x100 viewBox
const MARKER_RADIUS = 46;

// Per-form symmetry facts for the upright drawing.
//  period: true rotational period in degrees (0 = any rotation).
//  axis:   true when the upright drawing has a vertical mirror axis.
const SYMMETRY = {
  triangle: { period: 120, axis: true },
  square: { period: 90, axis: true },
  pentagon: { period: 72, axis: true },
  hexagon: { period: 60, axis: true },
  arrow: { period: 360, axis: true },
  lshape: { period: 360, axis: false },
  halfcircle: { period: 360, axis: true },
  star: { period: 72, axis: true },
  trapezoid: { period: 360, axis: false }, // right trapezoid, so reflections are visible
  circle: { period: 0, axis: true },
};

// Smallest rotation on our 45-degree grid that maps the form onto itself
// (360 when none does). Not the true period: a triangle repeats every 120 degrees,
// but 120 is not on the grid. A hexagon repeats every 60, which first meets the grid at 180.
const GRID_PERIOD = { triangle: 360, square: 90, pentagon: 360, hexagon: 180, arrow: 360, lshape: 360, halfcircle: 360, star: 360, trapezoid: 360, circle: 0 };

export function rotationSymmetry(form) {
  return GRID_PERIOD[form];
}

export function isVisibleRotation(form, degrees) {
  const sym = rotationSymmetry(form);
  if (sym === 0) return false;
  return (((degrees % sym) + sym) % sym) !== 0;
}

// Odd-fold forms whose eighth and three-eighth turns land close to one of their own
// symmetries (a pentagon or star turned 45 degrees looks like a 27-degree tilt the
// other way; a triangle turned 135 looks like a 15-degree tilt), so the turn reads as a wobble.
const WOBBLE_FORMS = ['pentagon', 'star', 'triangle'];

/**
 * True when turning `shape` by `degrees` would look like a small wobble: an odd eighth turn
 * (45, 135, 225 or 315 either way) of a pentagon, star or triangle that carries fewer than
 * 2 dots inside and no outside dot to show which way it went.
 */
export function isWobblyTurn(shape, degrees) {
  const d = ((degrees % 360) + 360) % 360;
  if (d % 90 !== 45 || !WOBBLE_FORMS.includes(shape.form)) return false;
  return !shape.marker && shape.marks < 2;
}

const polar = (deg, r = 1) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)];
const regular = (n) => Array.from({ length: n }, (_, i) => polar((360 / n) * i));
function arc(n) {
  // Upright half disc, flat edge at the bottom, centred so the bounding box is centred.
  const pts = [];
  for (let i = 0; i <= n; i++) { const [x, y] = polar(-90 + (180 * i) / n, 0.9); pts.push([x, y + 0.45]); }
  return pts;
}

/** Unit-frame outline (circumradius about 1), upright. Circle is sampled at 32 points. */
export function outline(form) {
  switch (form) {
    case 'triangle': return regular(3);
    case 'square': return [[-0.707, -0.707], [0.707, -0.707], [0.707, 0.707], [-0.707, 0.707]];
    case 'pentagon': return regular(5);
    case 'hexagon': return regular(6);
    case 'arrow': return [[0, -1], [0.7, -0.2], [0.28, -0.2], [0.28, 0.95], [-0.28, 0.95], [-0.28, -0.2], [-0.7, -0.2]];
    case 'lshape': return [[-0.6, -0.8], [-0.1, -0.8], [-0.1, 0.3], [0.6, 0.3], [0.6, 0.8], [-0.6, 0.8]];
    case 'halfcircle': return arc(32);
    case 'star': return Array.from({ length: 10 }, (_, i) => polar(36 * i, i % 2 ? 0.4 : 1));
    case 'trapezoid': return [[-0.85, 0.5], [0.85, 0.5], [0.35, -0.5], [-0.85, -0.5]];
    case 'circle': return Array.from({ length: 32 }, (_, i) => polar(11.25 * i));
    default: throw new Error(`unknown form ${form}`);
  }
}

// Mark layouts (offsets from the centre, in viewBox units). The default layouts are unchanged by
// mirroring and a half turn; pairs and triples read differently after a quarter turn, the 2x2 grid
// after an eighth turn. Forms whose body does not hold the default layout get their own:
// lshape marks run down the vertical bar, arrow marks down the axis, star marks sit closer together.
// Marks are drawn as r=3 dots with a 1.5 halo (about 3.75 reach), clear of the 2 px outline.
export const MARK_LAYOUT = [
  [],
  [[0, 0]],
  [[-7, 0], [7, 0]],
  [[-9, 0], [0, 0], [9, 0]],
  [[-6, -6], [6, -6], [-6, 6], [6, 6]],
];
const VERTICAL_LAYOUT = [[], [[0, 0]], [[0, -5], [0, 5]], [[0, -9], [0, 0], [0, 9]], [[0, -12], [0, -4], [0, 4], [0, 12]]];
const STAR_LAYOUT = [[], [[0, 0]], [[-4.5, 0], [4.5, 0]], [[-8, 0], [0, 0], [8, 0]], [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]]];

/** Mark centres as offsets from the shape centre, in the shape frame. */
export function markPositions(shape) {
  const n = shape.marks;
  if (shape.form === 'star') return STAR_LAYOUT[n];
  if (shape.form === 'arrow') return VERTICAL_LAYOUT[n];
  if (shape.form === 'lshape') return VERTICAL_LAYOUT[n].map(([x, y]) => [x - 0.35 * RADIUS[shape.size], y]);
  return MARK_LAYOUT[n];
}

// ---------- picture identity ----------
// A shape's orientation is the dihedral element g = (f, R): mirror (f = 1) then rotate R.
// The element's effect on a compass angle a is  (f ? -a : a) + R.
// 'v' is 'h' followed by a half turn, so ('v', r) == (f = 1, R = r + 180).
function orientation(shape) {
  const r = ((shape.rotation % 360) + 360) % 360;
  if (shape.reflection === 'h') return [1, r];
  if (shape.reflection === 'v') return [1, (r + 180) % 360];
  return [0, r];
}
const mod360 = (x) => ((x % 360) + 360) % 360;

// Elements that leave the form and its marks unchanged, on the 45-degree grid.
function stabiliser(form, marks) {
  const { period, axis } = SYMMETRY[form];
  const out = [];
  for (const R of ROTATIONS) {
    if (period !== 0 && R % period !== 0) continue;
    if ((marks === 2 || marks === 3) && R % 180 !== 0) continue; // pairs and triples are only half-turn symmetric
    if (marks === 4 && R % 90 !== 0) continue; // the 2x2 grid is only quarter-turn symmetric
    out.push([0, R]);
    if (axis) out.push([1, R]);
  }
  return out;
}

/**
 * Canonical string of the picture: shapes with equal keys look identical, shapes that look
 * different never share one. Folds the form's own symmetry (square turned by 90 is the same
 * picture). The marker is keyed by where it appears on screen, not by its compass letter.
 */
export function shapeKey(shape) {
  const [f, R] = orientation(shape);
  let best = null;
  for (const [f2, R2] of stabiliser(shape.form, shape.marks)) {
    // apply s = (f2, R2) first, then g = (f, R)
    const cf = f ^ f2, cR = mod360(R + (f ? -R2 : R2));
    const cand = cf * 1000 + cR;
    if (best === null || cand < best) best = cand;
  }
  let screen = '-';
  if (shape.marker) {
    const m = COMPASS[shape.marker];
    screen = String(mod360((f ? -m : m) + R));
  }
  return [shape.form, shape.size, shape.fill, shape.marks, `o${best}`, `m${screen}`].join('|');
}

/**
 * True when setting `reflection` to `axis` changes the picture. Decided by picture identity
 * (shapeKey), so it covers: circle (always unchanged), square and hexagon (every mirror is a
 * symmetry), a shape lying on its own axis (halfcircle 'h' upright, triangle 'h' pointing up),
 * and a circle with a marker only when the marker moves.
 */
export function isVisibleReflection(shape, axis) {
  return shapeKey({ ...shape, reflection: axis }) !== shapeKey(shape);
}

export function randomShape(rng, constraints = {}) {
  const marker = rng.next() < 0.5 ? null : rng.pick(MARKERS);
  return {
    form: rng.pick(FORMS),
    rotation: rng.pick(ROTATIONS),
    reflection: 'none',
    size: rng.pick(SIZES),
    fill: rng.pick(FILLS),
    marks: rng.int(0, MAX_MARKS),
    marker,
    ...constraints,
  };
}

// ---------- rendering ----------
let patternCounter = 0;
const fmt = (n) => String(Math.round(n * 100) / 100);

function pathFor(form, r) {
  if (form === 'circle') return null;
  return 'M' + outline(form).map(([x, y]) => `${fmt(50 + x * r)} ${fmt(50 + y * r)}`).join('L') + 'Z';
}

export function renderShape(shape, px) {
  const r = RADIUS[shape.size];
  const sx = shape.reflection === 'h' ? -1 : 1, sy = shape.reflection === 'v' ? -1 : 1;
  const transform = `translate(50 50) rotate(${shape.rotation}) scale(${sx} ${sy}) translate(-50 -50)`;
  const d = pathFor(shape.form, r);
  const geometry = (extra) => (d ? `<path d="${d}" ${extra}/>` : `<circle cx="50" cy="50" r="${r}" ${extra}/>`);
  const stroke = 'stroke="#000" stroke-width="2" stroke-linejoin="round"';
  const id = `dp${++patternCounter}`;
  let defs = '', body;
  if (shape.fill === 'hatch' || shape.fill === 'dots') {
    // clipPath may hold only shapes (no <g>), so the transform sits on the geometry itself.
    // Patterns and clip stay in screen space so the hatch angle never turns with the shape.
    defs = shape.fill === 'hatch'
      ? `<pattern id="${id}p" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#000" stroke-width="1"/></pattern>`
      : `<pattern id="${id}p" patternUnits="userSpaceOnUse" width="8" height="8"><circle cx="4" cy="4" r="1" fill="#000"/></pattern>`;
    defs += `<clipPath id="${id}c">${geometry(`transform="${transform}"`)}</clipPath>`;
    body = `<rect x="0" y="0" width="100" height="100" fill="url(#${id}p)" clip-path="url(#${id}c)"/>`
      + `<g transform="${transform}">${geometry(`fill="none" ${stroke}`)}</g>`;
    body = `<defs>${defs}</defs>` + body;
  } else {
    const fill = { none: '#fff', solid: '#000', gray: '#888' }[shape.fill];
    body = `<g transform="${transform}">${geometry(`fill="${fill}" ${stroke}`)}</g>`;
  }
  const dotFill = shape.fill === 'solid' ? '#fff' : '#000', dotLine = shape.fill === 'solid' ? '#000' : '#fff';
  let extras = markPositions(shape).map(([x, y]) => `<circle cx="${fmt(50 + x)}" cy="${fmt(50 + y)}" r="3" fill="${dotFill}" stroke="${dotLine}" stroke-width="1.5"/>`).join('');
  if (shape.marker) {
    const [mx, my] = (() => { const a = (COMPASS[shape.marker] * Math.PI) / 180; return [50 + MARKER_RADIUS * Math.sin(a), 50 - MARKER_RADIUS * Math.cos(a)]; })();
    extras += `<circle cx="${fmt(mx)}" cy="${fmt(my)}" r="3" fill="#000"/>`;
  }
  if (extras) body += `<g transform="${transform}">${extras}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${px}" height="${px}">${body}</svg>`;
}
