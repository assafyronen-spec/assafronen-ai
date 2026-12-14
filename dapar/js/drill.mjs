// Drill mode driver: one question at a time, instant feedback, a level per question type. Pure, no DOM.
import { LEVELS, TYPES } from './config.mjs';
import { nextLevel } from './adaptive.mjs';
import { randomSeed } from './rng.mjs';
import { generateDrill } from './generators.mjs';

function clampLevel(n) {
  return Math.min(LEVELS.max, Math.max(LEVELS.min, Math.round(n)));
}

/**
 * @param {{ section:'instructions'|'figural-analogy'|'matrix'|'quant'|'mixed', mode:'adaptive'|number,
 *   rng?:()=>number }} opts  rng returns a fresh 32-bit seed per question (tests only); defaults to randomSeed.
 */
export function createDrill({ section, mode, rng } = {}) {
  const seedFn = typeof rng === 'function' ? rng : randomSeed;
  const adaptive = mode === 'adaptive';
  const startLevel = adaptive ? LEVELS.start : clampLevel(Number.isFinite(Number(mode)) ? Number(mode) : LEVELS.start);
  const mixed = section === 'mixed';
  const fixedType = mixed ? null : TYPES.indexOf(section);
  if (!mixed && fixedType < 0) throw new Error(`Unknown drill section: ${section}`);

  const levels = {};
  for (const t of TYPES) levels[t] = startLevel;

  let question = null;
  let typeIndex = mixed ? 0 : fixedType;
  let selected = null;
  let revealed = false;
  let answered = 0;
  let correct = 0;

  return {
    state() {
      return {
        question,
        selected,
        revealed,
        answered,
        correct,
        level: levels[TYPES[typeIndex]],
        levels: { ...levels },
        code: question ? question.code : null,
      };
    },
    next() {
      typeIndex = mixed ? Math.floor(Math.random() * TYPES.length) : fixedType;
      question = generateDrill(seedFn() >>> 0, typeIndex, levels[TYPES[typeIndex]]);
      selected = null;
      revealed = false;
    },
    select(i) {
      if (!question || revealed) return;
      if (!Number.isInteger(i) || i < 0 || i >= question.options.length) return;
      selected = i;
    },
    check() {
      if (!question || revealed || selected === null) return;
      revealed = true;
      const right = selected === question.correctIndex;
      answered += 1;
      if (right) correct += 1;
      if (adaptive) {
        const t = TYPES[typeIndex];
        levels[t] = nextLevel(levels[t], right);
      }
    },
  };
}
