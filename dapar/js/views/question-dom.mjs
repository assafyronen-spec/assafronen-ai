// Shared DOM helpers for rendering a question's stem. DOM access happens only inside functions.

export function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function cell(svg, label) {
  const c = el('div', 'cell');
  c.innerHTML = svg; // trusted SVG markup from our own renderer
  if (label) c.append(el('span', 'cell-label', label));
  return c;
}
function missing() {
  const c = el('div', 'cell missing');
  c.append(el('span', 'q', '?'));
  c.append(el('span', 'visually-hidden', 'Missing cell'));
  return c;
}
function arrow() {
  const a = el('span', 'arrow', '→');
  a.setAttribute('aria-hidden', 'true');
  return a;
}

export function renderShapes(q) {
  const svgs = q.stem.svg;
  if (q.type === 'figural-analogy') {
    const w = el('div', 'stem-shapes analogy');
    w.append(cell(svgs[0], 'A'), arrow(), cell(svgs[1], 'B'), el('span', 'sep'), cell(svgs[2], 'C'), arrow(), missing());
    return w;
  }
  if (q.type === 'matrix') {
    const w = el('div', `stem-shapes matrix ${q.stem.layout === 'row' ? 'matrix-row' : 'matrix-grid'}`);
    svgs.forEach(s => w.append(cell(s)));
    w.append(missing());
    return w;
  }
  const w = el('div', 'stem-shapes');
  svgs.forEach(s => w.append(cell(s)));
  return w;
}

/** Stem text, givens and shape panels, appended to `body`. */
export function appendStem(body, q) {
  if (q.stem.text) body.append(el('p', 'stem', q.stem.text));
  if (q.stem.givens) body.append(el('p', 'givens', q.stem.givens));
  if (q.stem.svg && q.stem.svg.length) body.append(renderShapes(q));
}
